import { SYSTEM_PROMPTS } from '../../shared/constants/prompts.constant';
import { QuestionType } from './question-classifier.util';

// Import AssetPromptData type from SYSTEM_PROMPTS definition file
type AssetPromptData = {
  name: string;
  siteName?: string; // ← ADDED: For global chat context
  healthScore?: number;
  assetState?: { name: string };
  complianceStatus?: { name: string };
};

export class PromptBuilder {
  /**
   * Build system prompt based on question type and context
   */
  static buildSystemPrompt(
    questionType: QuestionType,
    context: {
      siteName: string;
      isGlobal?: boolean; // ← ADDED: Flag for global vs site-specific
      asset?: AssetPromptData;
      assets?: AssetPromptData[];
      assetQuery?: string;
      assetSiteName?: string; // ← ADDED: Actual site name of found asset
      lastInsight?: string;
      aggregateContext?: string;
    },
  ): string {
    switch (questionType) {
      case QuestionType.SPECIFIC_ASSET:
        if (context.asset) {
          return SYSTEM_PROMPTS.DATABASE_MODE({
            siteName: context.siteName,
            isGlobal: context.isGlobal ?? false, // ← ADDED
            assetSiteName: context.assetSiteName, // ← ADDED
            asset: this.formatAssetData(context.asset),
            lastInsight: context.lastInsight,
          });
        } else {
          return SYSTEM_PROMPTS.NOT_FOUND_MODE({
            siteName: context.siteName,
            isGlobal: context.isGlobal ?? false, // ← ADDED
            assetQuery: context.assetQuery || 'this asset',
          });
        }

      case QuestionType.DEFINITION:
        return SYSTEM_PROMPTS.DEFINITION_MODE();

      case QuestionType.AGGREGATE:
      case QuestionType.COMPARISON:
        return SYSTEM_PROMPTS.AGGREGATE_MODE({
          siteName: context.siteName,
          isGlobal: context.isGlobal ?? false, // ← ADDED
          assets: (context.assets || []).map((asset) =>
            this.formatAssetData(asset),
          ),
          context: context.aggregateContext || 'Multiple assets query',
        });

      default:
        return SYSTEM_PROMPTS.DEFINITION_MODE();
    }
  }

  /**
   * Format asset data for inclusion in prompt
   * Only include relevant fields to minimize token usage
   */
  public static formatAssetData(
    asset: Partial<AssetPromptData>,
  ): AssetPromptData {
    return {
      name: typeof asset.name === 'string' ? asset.name : 'Unknown',
      siteName: typeof asset.siteName === 'string' ? asset.siteName : undefined, // ← ADDED
      healthScore:
        typeof asset.healthScore === 'number' ? asset.healthScore : undefined,
      assetState:
        asset.assetState && typeof asset.assetState.name === 'string'
          ? { name: asset.assetState.name }
          : undefined,
      complianceStatus:
        asset.complianceStatus &&
        typeof asset.complianceStatus.name === 'string'
          ? { name: asset.complianceStatus.name }
          : undefined,
    };
  }

  /**
   * Build agent analysis prompt
   */
  static buildAgentPrompt(data: {
    agentType: string;
    siteName: string;
    metrics: any;
    threshold: any;
  }): string {
    return SYSTEM_PROMPTS.AGENT_ANALYSIS(data);
  }

  /**
   * Create user message with context
   */
  static buildUserMessage(
    question: string,
    context?: { previousMessages?: string[] },
  ): string {
    if (context?.previousMessages && context.previousMessages.length > 0) {
      const conversationContext = context.previousMessages.slice(-3).join('\n');
      return `Previous context:\n${conversationContext}\n\nCurrent question: ${question}`;
    }
    return question;
  }

  /**
   * Build context-aware prompt for global chat
   * ← ADDED: New method for global chat
   */
  static buildGlobalChatContext(
    organizationName: string,
    accessibleSites: string[],
  ): string {
    const sitesList =
      accessibleSites.length > 0 ? accessibleSites.join(', ') : 'no sites';

    return `
You are answering questions about ${organizationName}'s assets across multiple sites.

Accessible sites: ${sitesList}

IMPORTANT:
- When showing assets, ALWAYS mention which site they belong to
- Group results by site when showing multiple assets
- Make it clear this is a global view across all sites
- If an asset is found, mention "at [Site Name]" in your response

Example: "Server-AC-01 at Main Office site has a health score of 85/100..."
`.trim();
  }

  /**
   * Build context-aware prompt for site-specific chat
   * ← ADDED: New method for site-specific chat
   */
  static buildSiteChatContext(siteName: string): string {
    return `
You are answering questions about assets at ${siteName}.

All queries are scoped to this specific site.
When showing assets, you don't need to mention the site name repeatedly since all assets are from the same site.
`.trim();
  }
}
