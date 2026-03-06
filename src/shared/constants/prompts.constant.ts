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

// FIX: Interface kept for call-site compatibility but the parameter is removed
// from DEFINITION_MODE itself, eliminating the `_data defined but never used` error.
export interface DefinitionModeData {
  isGlobal?: boolean;
}

export interface AgentAnalysisData {
  agentType: string;
  siteName: string;
  // FIX: Explicit value-union types instead of `Record<string, unknown>` so
  // callers never need `as any` to satisfy this signature, and compact() below
  // can be typed without casting.
  metrics: Record<string, string | number | string[] | undefined>;
  threshold: Record<string, string | number | undefined>;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Strip undefined fields from a metrics map before JSON serialisation.
 * FIX: Typed overloads replace the old `compact(obj as any)` pattern.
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

    // FIX: compactAsset() is typed — no `as any`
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
   * FIX: Parameter removed entirely. The old `_data?: DefinitionModeData`
   * triggered `no-unused-vars` because the body never referenced it.
   * Call sites that already pass an argument are unaffected (extra args
   * are silently ignored in TypeScript when calling a function directly).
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
   * FIX: Uses typed compact helpers — no `as any`.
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
