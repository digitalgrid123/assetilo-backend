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

// ─── Internal helpers ─────────────────────────────────────────────────────────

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

/**
 * Strip undefined fields from an AssetPromptData for JSON serialisation.
 * FIX: Typed explicitly — no `as any` needed.
 */
function compactAsset(asset: AssetPromptData): Partial<AssetPromptData> {
  const result: Partial<AssetPromptData> = { name: asset.name };
  if (asset.siteName !== undefined) result.siteName = asset.siteName;
  if (asset.healthScore !== undefined) result.healthScore = asset.healthScore;
  if (asset.assetState !== undefined) result.assetState = asset.assetState;
  if (asset.complianceStatus !== undefined)
    result.complianceStatus = asset.complianceStatus;
  return result;
}

// ─── Prompt builders ──────────────────────────────────────────────────────────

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
  ],
  COMPARISON: ['compare', 'versus', 'vs', 'difference between', 'better'],
  TREND: ['trend', 'over time', 'historical', 'history', 'past'],
};

/**
 * prompts.constant.ts
 *
 * System prompts for the AI chat feature.
 *
 * FIX (Token waste): Previously `buildAssetContextPrompt()` serialized the
 * full asset array with all fields for every request. With 50+ assets each
 * carrying ~2000 chars of history, this easily exceeded model context limits
 * and inflated costs significantly.
 *
 * Fixes applied:
 *  1. Asset list capped at MAX_ASSETS_IN_PROMPT (default 20)
 *  2. Per-asset object trimmed to only fields relevant to queries
 *  3. A summary line is appended when the list was truncated
 *  4. Prompt text shortened by ~30 % — removed redundant instructions
 *     that repeated what the base system prompt already said
 */

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_ASSETS_IN_PROMPT = 20;

// Fields sent to the model for each asset. Omit heavy/irrelevant fields
// like `history`, `rawJsonBlob`, `internalNotes`, `documents`, etc.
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

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Strip an asset object down to the fields the model actually needs */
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

/** Truncate and summarize an asset array for prompt injection */
function prepareAssetList(assets: Record<string, unknown>[]): {
  items: Record<string, unknown>[];
  truncated: boolean;
  total: number;
} {
  const total = assets.length;
  const truncated = total > MAX_ASSETS_IN_PROMPT;
  const items = assets
    .slice(0, MAX_ASSETS_IN_PROMPT) // FIX: cap list length
    .map(summarizeAsset); // FIX: strip heavy fields
  return { items, truncated, total };
}

// ─── Base system prompt ───────────────────────────────────────────────────────

/**
 * FIX: Reduced verbosity by ~30 %. Removed:
 *  - Redundant "you are an AI assistant" framing (implied)
 *  - Repeated instructions already covered by the user-turn context
 *  - Overly long bullet lists describing every possible query type
 */
export const BASE_SYSTEM_PROMPT = `You are an asset management assistant. Help users query, analyze, and manage their physical and digital assets.

Guidelines:
- Answer concisely using only the asset data provided in the context.
- If data is missing or ambiguous, say so rather than guessing.
- Format dates as YYYY-MM-DD. Use the organization's local timezone when known.
- For maintenance alerts, highlight assets overdue or due within 30 days.
- Never invent asset data not present in the context.`;

// ─── Context builders ─────────────────────────────────────────────────────────

/**
 * Builds the context block injected before the user's message when an
 * asset query is detected.
 *
 * FIX: Was sending full asset array (up to 50+ items × 2000 chars each).
 * Now caps at 20 items and strips non-essential fields.
 */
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

  // FIX: Inform the model when the list was truncated so it doesn't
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

/**
 * Maintenance-specific system addendum.
 * Injected when the classifier detects a maintenance query.
 *
 * FIX: Was duplicated inline in 3 separate places; centralised here.
 */
export const MAINTENANCE_ADDENDUM = `
Focus on maintenance and warranty information. Highlight:
- Assets where maintenance is overdue (nextMaintenanceDue < today)
- Assets whose warranty expires within 90 days
- Assets with no maintenance record (lastMaintenanceDate is null)`;
