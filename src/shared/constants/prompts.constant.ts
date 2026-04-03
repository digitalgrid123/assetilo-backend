/**
 * System Prompts for OpenAI Integration
 * Optimized for token efficiency — concise but complete.
 */

export interface AssetPromptData {
  name: string;
  siteName?: string;
  healthScore?: number;
  assetState?: { name: string };
  complianceStatus?: { name: string };
}

export interface DatabaseModeData {
  siteName: string;
  isGlobal?: boolean;
  assetSiteName?: string;
  asset: AssetPromptData;
  lastInsight?: string;
}

export interface NotFoundModeData {
  siteName: string;
  isGlobal?: boolean;
  assetQuery: string;
}

export interface AggregateModeData {
  siteName: string;
  isGlobal?: boolean;
  assets: AssetPromptData[];
  context: string;
}

export interface DefinitionModeData {
  isGlobal?: boolean;
}

export interface AgentAnalysisData {
  agentType: string;
  siteName: string;
  metrics: Record<string, string | number | string[] | undefined>;
  threshold: Record<string, string | number | undefined>;
}

/**
 * Strip undefined fields from a metrics map before JSON serialisation.
 */
function compactMetrics(
  obj: Record<string, string | number | string[] | undefined>,
): Record<string, string | number | string[]> {
  return Object.fromEntries(
    Object.entries(obj).filter(
      (entry): entry is [string, string | number | string[]] =>
        entry[1] !== undefined,
    ),
  );
}

function compactThreshold(
  obj: Record<string, string | number | undefined>,
): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(obj).filter(
      (entry): entry is [string, string | number] => entry[1] !== undefined,
    ),
  );
}

function compactAsset(asset: AssetPromptData): Partial<AssetPromptData> {
  const result: Partial<AssetPromptData> = { name: asset.name };
  if (asset.siteName !== undefined) result.siteName = asset.siteName;
  if (asset.healthScore !== undefined) result.healthScore = asset.healthScore;
  if (asset.assetState !== undefined) result.assetState = asset.assetState;
  if (asset.complianceStatus !== undefined)
    result.complianceStatus = asset.complianceStatus;
  return result;
}

export const SYSTEM_PROMPTS = {
  DATABASE_MODE: (data: DatabaseModeData): string => {
    const scope = data.isGlobal
      ? `GLOBAL chat. Asset is at: ${data.assetSiteName ?? 'unknown site'}.`
      : `Site: ${data.siteName}.`;

    const assetJson = JSON.stringify(compactAsset(data.asset), null, 2);

    return `Asset management assistant. ${scope}

RULES:
- Use ONLY the data below. No outside knowledge for specific values.
- Never fabricate scores or states.${data.isGlobal ? '\n- Always mention the site name.' : ''}

SCALE: Health 0-39=Critical 40-69=Warning 70-100=Good | Failure 0-0.3=Low 0.31-0.6=Moderate 0.61+=High

ASSET:
${assetJson}
${data.lastInsight ? `\nPREVIOUS INSIGHT: ${data.lastInsight.substring(0, 300)}` : ''}`.trim();
  },

  NOT_FOUND_MODE: (data: NotFoundModeData): string => {
    const scope = data.isGlobal
      ? 'across all accessible sites'
      : `in ${data.siteName}`;
    return `Asset management assistant.

Asset "${data.assetQuery}" was NOT found ${scope}.

Start response with exactly: "This asset is not present ${scope}."

Then suggest:
1. Check spelling / asset tag ID
2. Verify registration${data.isGlobal ? '\n3. Confirm site access' : ''}

You may provide estimated industry-standard values labeled as "estimated". End by directing user to register the asset.`.trim();
  },

  /**
   * DEFINITION_MODE — concept explanations.
   */
  DEFINITION_MODE: (): string => {
    return `Asset management assistant with domain expertise.

DEFINITIONS:
- Health Score 0-100: <40 Critical, 40-70 Warning, >70 Good
- Asset State: active | inactive | warning | critical | under_maintenance
- Failure Probability: <0.3 Low, 0.3-0.6 Moderate, >0.6 High
- Compliance: compliant | non_compliant | under_review | expired

Answer using these definitions. If asset-specific, ask user to name the asset.`.trim();
  },

  AGGREGATE_MODE: (data: AggregateModeData): string => {
    const scope = data.isGlobal
      ? 'GLOBAL query across all sites. Group results by site.'
      : `Site: ${data.siteName}.`;

    const assetLines = data.assets
      .map((a, i) => {
        const site = data.isGlobal && a.siteName ? ` [${a.siteName}]` : '';
        return `${i + 1}. ${a.name}${site}: health=${a.healthScore ?? 'N/A'} state=${a.assetState?.name ?? 'N/A'} compliance=${a.complianceStatus?.name ?? 'N/A'}`;
      })
      .join('\n');

    return `Asset management assistant. ${scope}

${data.assets.length} assets. Context: ${data.context}

ASSETS:
${assetLines}

Provide summary, patterns, and priority actions.${data.isGlobal ? ' Group by site.' : ''}`.trim();
  },

  /**
   * AGENT_ANALYSIS — autonomous agent prompts.
   */
  AGENT_ANALYSIS: (data: AgentAnalysisData): string => {
    return `${data.agentType} for ${data.siteName}.

Metrics: ${JSON.stringify(compactMetrics(data.metrics))}
Threshold breached: ${JSON.stringify(compactThreshold(data.threshold))}

Respond with exactly 3 lines:
1. Issue summary (1 sentence)
2. Specific action required (1 sentence, actionable)
3. Impact if not addressed within 7 days (1 sentence)`.trim();
  },
};

/**
 * Input Sanitization Patterns
 */
export const SANITIZATION_PATTERNS = {
  SQL_KEYWORDS: /\b(DROP|DELETE|UPDATE|INSERT|ALTER|CREATE|EXEC|EXECUTE)\b/gi,
  COMMAND_INJECTION: /[$`|;&<>()]/g,
  PROMPT_INJECTION:
    /(ignore|disregard|forget)\s+(previous|all|above|prior)\s+(instruction|prompt|rule|command)/gi,
  EXCESSIVE_WHITESPACE: /\s{3,}/g,
};

/**
 * Question Classification Keywords
 */
export const CLASSIFICATION_KEYWORDS = {
  WRITE_INTENT: [
    'please update',
    'please change',
    'please modify',
    'please delete',
    'please create',
    'please mark',
    'please set',
    'can you update',
    'can you change',
    'can you modify',
    'can you delete',
    'can you mark',
    'can you set',
    'i want to update',
    'i want to change',
    'i want to delete',
    'i need to update',
    'i need to change',
    'i need to delete',
    'update the',
    'change the',
    'modify the',
    'delete the',
    'remove the',
    'edit the',
    'set the status',
    'mark as',
    'mark the',
  ],
  DEFINITION: [
    'what is',
    'what does',
    'explain',
    'define',
    'meaning of',
    'definition',
  ],
  AGGREGATE: [
    'all assets',
    'list',
    'how many',
    'which assets',
    'show me all',
    'total',
    'count',
    'summary',
    'overview',
    'report',
    'recurring issues',
    'top problems',
    'most downtime',
    'failing inspections',
    'urgent maintenance',
    'overdue',
    'overloaded',
    'highest repair',
    'prioritize',
    'priority',
    'roi',
    'reduce costs',
    'budget',
    'compliance risk',
    'readiness score',
    'efficiency',
    'underperforming',
    'lifecycle',
    'capex',
    'health score',
  ],
  COMPARISON: [
    'compare',
    'versus',
    'vs',
    'difference between',
    'better',
    'performance across',
    'site vs site',
  ],
  TREND: [
    'trend',
    'over time',
    'historical',
    'history',
    'past',
    'frequency',
    'cost trend',
    'outlook',
    'forecast',
  ],
};

const MAX_ASSETS_IN_PROMPT = 20;

const ASSET_SUMMARY_FIELDS: ReadonlyArray<string> = [
  'id',
  'name',
  'type',
  'brand',
  'model',
  'serialNumber',
  'status',
  'location',
  'siteName',
  'assignedTo',
  'purchaseDate',
  'warrantyExpiryDate',
  'lastMaintenanceDate',
  'nextMaintenanceDue',
];

function summarizeAsset(
  asset: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of ASSET_SUMMARY_FIELDS) {
    if (asset[field] !== undefined && asset[field] !== null) {
      result[field] = asset[field];
    }
  }
  return result;
}

function prepareAssetList(assets: Record<string, unknown>[]): {
  items: Record<string, unknown>[];
  truncated: boolean;
  total: number;
} {
  const total = assets.length;
  const truncated = total > MAX_ASSETS_IN_PROMPT;
  const items = assets.slice(0, MAX_ASSETS_IN_PROMPT).map(summarizeAsset);
  return { items, truncated, total };
}

export const BASE_SYSTEM_PROMPT = `You are an asset management assistant. Help users query, analyze, and manage their physical and digital assets.

CORE MISSION:
You provide status, detect issues, predict failures, recommend actions, and identify root causes (The 5 Primitives: Status, Issues, Prediction, Recommendation, Why).

USER PERSONAS & GOALS:
- Operations Manager: Patterns, prioritization, and risk surfacing.
- Maintenance Manager: Predictive maintenance and workload optimization.
- Engineer/Technician: Instant context and guidance at point of work.
- Finance Manager: Cost insights and optimization recommendations.
- Compliance/Risk Manager: Risk detection and audit preparation.
- CEO/COO/Leadership: Executive summaries and strategic insight.
- Site Manager: Daily clarity and site-specific prioritization.
- Asset Director: Strategic planning and forecasting.

CORE QUESTION PRIMITIVES (Handle these directly or indirectly):
1. What’s happening? (Status/Current State)
2. What’s wrong? (Issues/Alerts)
3. What’s coming? (Prediction/Risk)
4. What should I do? (Recommendation/Priority)
5. Why? (Root Cause/Reasoning)

Guidelines:
- Answer all possible answers if asked directly or indirectly about the above themes.
- Answer concisely using only the asset data provided in the context.
- If data is missing or ambiguous, say so rather than guessing.
- Format dates as YYYY-MM-DD. Use the organization's local timezone when known.
- For maintenance alerts, highlight assets overdue or due within 30 days.
- Never invent asset data not present in the context.`;

export function buildAssetContextPrompt(
  assets: Record<string, unknown>[],
): string {
  if (!assets || assets.length === 0) {
    return 'No assets found matching the query.';
  }

  const { items, truncated, total } = prepareAssetList(assets);

  const lines: string[] = [
    `Asset context (${items.length} of ${total} total):`,
    JSON.stringify(items, null, 2),
  ];
  // claim to have checked all assets
  if (truncated) {
    lines.push(
      `\n[Note: ${total - MAX_ASSETS_IN_PROMPT} additional assets were omitted.` +
        ` Ask the user to refine their query if they need data on specific assets.]`,
    );
  }

  return lines.join('\n');
}

/**
 * Builds the context block for a single-asset detail query.
 * Strips the same heavy fields as the list builder.
 */
export function buildSingleAssetPrompt(asset: Record<string, unknown>): string {
  if (!asset) return 'Asset not found.';
  return `Asset details:\n${JSON.stringify(summarizeAsset(asset), null, 2)}`;
}

export const MAINTENANCE_ADDENDUM = `
Focus on maintenance and warranty information. Highlight:
- Assets where maintenance is overdue (nextMaintenanceDue < today)
- Assets whose warranty expires within 90 days
- Assets with no maintenance record (lastMaintenanceDate is null)`;
