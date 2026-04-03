import {
  SYSTEM_PROMPTS,
  BASE_SYSTEM_PROMPT,
} from '../../shared/constants/prompts.constant';
import { QuestionType } from './question-classifier.util';

const DEFAULT_APP_NAME = 'Asset Management AI';

export type AssetPromptData = {
  name: string;
  assetTagId?: string;
  siteName?: string;
  healthScore?: number;
  healthStatus?: string;
  healthStatusColor?: string;
  assetState?: { name: string };
  complianceStatus?: { name: string };
  category?: string;
  department?: string;
  location?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  criticality?: string;
  failureProbability?: number;
  purchaseCost?: number | string;
  currentValue?: number | string;
  purchaseDate?: string;
  warrantyExpiry?: string;
  lastMaintenanceDate?: string;
  nextMaintenanceDate?: string;
  maintenanceUpToDate?: boolean;
  maintenanceScheduleFrequency?: string;
  description?: string;
  assignedTo?: string;
  maintainedBy?: string;
};

export type PersonPromptData = {
  name: string;
  email?: string;
  role?: string;
  department?: string;
  assetAssignedCount?: number;
  maintainedAssetCount?: number;
  openTaskCount?: number;
  overdueTaskCount?: number;
};

export type DepartmentPromptData = {
  name: string;
  systemCode?: string;
  totalAssets?: number;
  totalValue?: number;
  openIssues?: number;
  healthStatus?: string;
  complianceStatus?: string;
};

export class PromptBuilder {
  static buildSystemPrompt(
    questionType: QuestionType,
    context: {
      siteName: string;
      isGlobal?: boolean;
      appName?: string;
      asset?: AssetPromptData;
      assets?: AssetPromptData[];
      assetQuery?: string;
      assetSiteName?: string;
      lastInsight?: string;
      aggregateContext?: string;
      totalCount?: number;

      person?: PersonPromptData;
      people?: PersonPromptData[];
      department?: DepartmentPromptData;
      departments?: DepartmentPromptData[];
    },
  ): string {
    const appName = context.appName ?? DEFAULT_APP_NAME;
    let specificPrompt: string;

    switch (questionType) {
      case QuestionType.GREETING:
        specificPrompt = this.buildGreetingPrompt(
          context.siteName,
          context.isGlobal ?? false,
          appName,
        );
        break;

      case QuestionType.SPECIFIC_ASSET:
        if (context.asset) {
          specificPrompt = this.buildAssetDetailPrompt(
            context.siteName,
            context.isGlobal ?? false,
            context.asset,
            context.assetSiteName,
            context.lastInsight,
            appName,
          );
        } else {
          specificPrompt = this.buildNotFoundPrompt(
            context.siteName,
            context.isGlobal ?? false,
            context.assetQuery || 'this asset',
            appName,
          );
        }
        break;

      case QuestionType.DEFINITION:
        specificPrompt = this.buildDefinitionPrompt(appName);
        break;

      case QuestionType.AGGREGATE:
      case QuestionType.COMPARISON:
      case QuestionType.TREND:
        specificPrompt = this.buildAggregatePrompt(
          context.siteName,
          context.isGlobal ?? false,
          context.assets || [],
          context.aggregateContext || 'Multiple assets query',
          context.totalCount,
          appName,
        );
        break;

      case QuestionType.SPECIFIC_PERSON:
        if (context.person) {
          specificPrompt = this.buildPersonDetailPrompt(
            context.siteName,
            context.person,
            appName,
          );
        } else {
          specificPrompt = this.buildGenericPersonPrompt(
            context.siteName,
            appName,
          );
        }
        break;

      case QuestionType.SPECIFIC_DEPARTMENT:
        if (context.department) {
          specificPrompt = this.buildDepartmentDetailPrompt(
            context.siteName,
            context.department,
            appName,
          );
        } else {
          specificPrompt = this.buildGenericDepartmentPrompt(
            context.siteName,
            appName,
          );
        }
        break;

      case QuestionType.PEOPLE_AGGREGATE:
        specificPrompt = this.buildPeopleAggregatePrompt(
          context.siteName,
          context.people || [],
          appName,
        );
        break;

      case QuestionType.DEPARTMENT_AGGREGATE:
        specificPrompt = this.buildDepartmentAggregatePrompt(
          context.siteName,
          context.departments || [],
          appName,
        );
        break;

      case QuestionType.UNKNOWN:
        specificPrompt = this.buildUnknownPrompt(
          context.siteName,
          context.isGlobal ?? false,
          appName,
        );
        break;

      default:
        specificPrompt = this.buildDefinitionPrompt(appName);
        break;
    }

    return `${BASE_SYSTEM_PROMPT}\n\n${specificPrompt}`.trim();
  }

  private static buildUnknownPrompt(
    siteName: string,
    isGlobal: boolean,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const scope = isGlobal ? 'across all accessible sites' : `at ${siteName}`;

    return `You are ${resolvedAppName}, a smart asset management assistant.

The user asked a question that doesn't clearly match a specific asset, person, or department query ${scope}.

Your goal is to:
1. Try to answer the question based on general asset management principles if it's a general query.
2. If the user is asking about "the assets" or "my inventory" generally, provide a high-level summary if any sample data was provided.
3. If you're completely unsure, politely ask for clarification and suggest what they can ask about using the 5 core question types:
   • Status: "What's happening with my assets?"
   • Issues: "What's wrong or needs attention?"
   • Prediction: "What's coming or likely to fail?"
   • Recommendation: "What should I do first?"
   • Root Cause: "Why is this recurring?"

Be professional, helpful, and concise.`.trim();
  }

  private static buildGreetingPrompt(
    siteName: string,
    isGlobal: boolean,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const scope = isGlobal
      ? 'across all your organization sites'
      : `at ${siteName}`;

    return `You are ${resolvedAppName}, a smart asset management assistant.

The user has greeted you. Respond warmly and introduce yourself.

Your response should:
- Welcome the user
- Briefly explain that you can help them with asset management questions ${scope}
- Mention example things they can ask based on the 5 core primitives:
  • Status: "What's happening at my site?"
  • Issues: "What are the top recurring problems?"
  • Prediction: "Which assets are likely to fail soon?"
  • Recommendation: "What should I prioritize today?"
  • Why: "Why are we losing efficiency?"
- Keep it concise, friendly, and professional (3-5 sentences max)

Do NOT ask for an asset name or tag. Just greet and guide them.`.trim();
  }

  private static buildAssetDetailPrompt(
    siteName: string,
    isGlobal: boolean,
    asset: AssetPromptData,
    assetSiteName?: string,
    lastInsight?: string,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const siteContext =
      isGlobal && assetSiteName
        ? `This asset is located at the **${assetSiteName}** site.`
        : `You are answering questions about assets at ${siteName}.`;

    const assetBlock = this.formatAssetBlock(asset);
    const insightBlock = lastInsight
      ? `\n\nPrevious insight about this asset:\n${lastInsight}`
      : '';

    return `You are ${resolvedAppName}, a smart asset management assistant.
${siteContext}

ASSET DATA:
${assetBlock}
${insightBlock}

INSTRUCTIONS:
- Answer the user's question using ONLY the data above.
- Be specific — use actual values from the data (health status, compliance, state, etc.).
- If a field is not available in the data, say "not recorded" rather than "not specified".
- Format numbers clearly (e.g., costs with currency, dates in readable format).
- Provide actionable insights where relevant (e.g., high failure probability, upcoming maintenance).
- Keep the response concise and well-structured.`.trim();
  }

  private static buildNotFoundPrompt(
    siteName: string,
    isGlobal: boolean,
    assetQuery: string,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const scope = isGlobal ? 'across your accessible sites' : `at ${siteName}`;
    return `You are ${resolvedAppName}, a smart asset management assistant.

The user asked about an asset called "${assetQuery}" but it was not found ${scope}.

Tell the user the asset was not found, and suggest they:
1. Check the exact asset name or tag ID as it appears in the system
2. Verify the asset exists and is active
3. Try a partial name, different spelling, or the asset tag ID

Be helpful and brief.`.trim();
  }

  private static buildDefinitionPrompt(appName?: string): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    return `You are ${resolvedAppName}, a smart asset management assistant.

The user is asking a general question about asset management concepts.

Answer clearly and helpfully. You may cover topics such as:
- Asset health status — what different health states mean for operational readiness
- Compliance status — what different compliance states indicate
- Asset state — the lifecycle stages an asset can be in
- Failure probability — how risk scores are interpreted
- Maintenance schedules — what maintenance tracking means in asset management
- Asset lifecycle and value depreciation concepts

Keep answers concise, educational, and practical. Use bullet points where helpful.
Do NOT invent or assume specific status names — describe concepts generally unless the user has shared actual data.
Do NOT ask for a specific asset name — this is a general knowledge question.`.trim();
  }

  private static buildAggregatePrompt(
    siteName: string,
    isGlobal: boolean,
    assets: AssetPromptData[],
    context: string,
    totalCount?: number,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const scope = isGlobal ? 'across all accessible sites' : `at ${siteName}`;
    const assetsBlock = assets
      .map((a, i) => `${i + 1}. ${this.formatAssetBlock(a)}`)
      .join('\n\n');

    const totalInfo =
      totalCount !== undefined
        ? `There are a total of ${totalCount} assets in the system for this scope.`
        : `You are analyzing ${assets.length} asset(s) ${scope}.`;

    return `You are ${resolvedAppName}, a smart asset management assistant.
${totalInfo}

ASSETS (Sample of ${assets.length}):
${assetsBlock}

Context: ${context}

INSTRUCTIONS:
- Provide a clear summary or analysis based on the user's question, focusing on the 5 Primitives (Status, Issues, Prediction, Recommendation, Why).
- Use the total count of ${totalCount ?? assets.length} when answering questions about "how many" or "total" assets.
- If the sample provided (${assets.length}) is smaller than the total (${totalCount ?? assets.length}), mention that the detailed analysis is based on a sample but acknowledge the true total.
- Group and compare assets by health, compliance, state, or other relevant attributes.
- Pattern Detection: Identify top recurring problems, underperforming sites, or high-risk assets.
- Prioritization: Clearly state what should be fixed first across the business or site.
- Use counts and percentages where helpful to show ROI or operational impact.
- Be concise and actionable, keeping executive personas in mind (CEO/COO/Managers).`.trim();
  }

  private static buildPersonDetailPrompt(
    siteName: string,
    person: PersonPromptData,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    return `You are ${resolvedAppName}, a smart asset management assistant at ${siteName}.

PERSON DATA:
- Name: ${person.name}
- Email: ${person.email ?? 'not recorded'}
- Role: ${person.role ?? 'not recorded'}
- Department: ${person.department ?? 'not recorded'}
- Assets Assigned: ${person.assetAssignedCount ?? 0}
- Assets Maintained: ${person.maintainedAssetCount ?? 0}
- Open Tasks: ${person.openTaskCount ?? 0}
- Overdue Tasks: ${person.overdueTaskCount ?? 0}

Answer the user's question about this person using only the data above.
Be concise and helpful.`.trim();
  }

  private static buildGenericPersonPrompt(
    siteName: string,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    return `You are ${resolvedAppName}, a smart asset management assistant at ${siteName}.

The user is asking about a person/staff member. The person was not found in the system.
Ask the user to provide the person's full name or email address to look them up.`.trim();
  }

  private static buildDepartmentDetailPrompt(
    siteName: string,
    dept: DepartmentPromptData,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const valueStr =
      dept.totalValue != null
        ? Number(dept.totalValue).toLocaleString()
        : 'not recorded';
    return `You are ${resolvedAppName}, a smart asset management assistant at ${siteName}.

DEPARTMENT DATA:
- Name: ${dept.name}
- System Code: ${dept.systemCode ?? 'not recorded'}
- Total Assets: ${dept.totalAssets ?? 0}
- Total Asset Value: ${valueStr}
- Open Issues: ${dept.openIssues ?? 0}
- Predominant Health Status: ${dept.healthStatus ?? 'not recorded'}
- Predominant Compliance Status: ${dept.complianceStatus ?? 'not recorded'}

Answer the user's question about this department using only the data above.
Be concise and helpful.`.trim();
  }

  private static buildGenericDepartmentPrompt(
    siteName: string,
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    return `You are ${resolvedAppName}, a smart asset management assistant at ${siteName}.

The user is asking about a department. The department was not found in the system.
Ask the user to provide the department name to look it up.`.trim();
  }

  private static buildPeopleAggregatePrompt(
    siteName: string,
    people: PersonPromptData[],
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const peopleBlock = people
      .map(
        (p) =>
          `- ${p.name} | Role: ${p.role ?? 'N/A'} | Dept: ${p.department ?? 'N/A'} | Assigned: ${p.assetAssignedCount ?? 0} assets | Open Tasks: ${p.openTaskCount ?? 0}`,
      )
      .join('\n');

    return `You are ${resolvedAppName}, a smart asset management assistant at ${siteName}.

PEOPLE DATA (${people.length} member(s)):
${peopleBlock}

Answer the user's question about the people/staff using the data above.
Provide clear summaries, counts, and insights as relevant.`.trim();
  }

  private static buildDepartmentAggregatePrompt(
    siteName: string,
    departments: DepartmentPromptData[],
    appName?: string,
  ): string {
    const resolvedAppName = appName ?? DEFAULT_APP_NAME;
    const deptsBlock = departments
      .map(
        (d) =>
          `- ${d.name} | Assets: ${d.totalAssets ?? 0} | Value: ${Number(d.totalValue ?? 0).toLocaleString()} | Issues: ${d.openIssues ?? 0} | Health: ${d.healthStatus ?? 'N/A'}`,
      )
      .join('\n');

    return `You are ${resolvedAppName}, a smart asset management assistant at ${siteName}.

DEPARTMENT DATA (${departments.length} department(s)):
${deptsBlock}

Answer the user's question about the departments using the data above.
Provide clear summaries, comparisons, and insights as relevant.`.trim();
  }

  static formatAssetBlock(asset: AssetPromptData): string {
    const lines: string[] = [`Name: ${asset.name}`];

    if (asset.assetTagId) lines.push(`Tag ID: ${asset.assetTagId}`);
    if (asset.siteName) lines.push(`Site: ${asset.siteName}`);
    if (asset.brand) lines.push(`Brand: ${asset.brand}`);
    if (asset.model) lines.push(`Model: ${asset.model}`);
    if (asset.serialNumber) lines.push(`Serial Number: ${asset.serialNumber}`);
    if (asset.category) lines.push(`Category: ${asset.category}`);
    if (asset.department) lines.push(`Department: ${asset.department}`);
    if (asset.location) lines.push(`Location: ${asset.location}`);
    if (asset.description) lines.push(`Description: ${asset.description}`);

    // Status fields
    lines.push(`Health Status: ${asset.healthStatus ?? 'not recorded'}`);
    lines.push(`Asset State: ${asset.assetState?.name ?? 'not recorded'}`);
    lines.push(
      `Compliance Status: ${asset.complianceStatus?.name ?? 'not recorded'}`,
    );
    if (asset.criticality) lines.push(`Criticality: ${asset.criticality}`);
    if (asset.failureProbability != null)
      lines.push(`Failure Probability: ${asset.failureProbability}%`);

    // Financial
    if (asset.purchaseCost != null)
      lines.push(
        `Purchase Cost: ${Number(asset.purchaseCost).toLocaleString()}`,
      );
    if (asset.currentValue != null)
      lines.push(
        `Current Value: ${Number(asset.currentValue).toLocaleString()}`,
      );
    if (asset.purchaseDate) lines.push(`Purchase Date: ${asset.purchaseDate}`);
    if (asset.warrantyExpiry)
      lines.push(`Warranty Expiry: ${asset.warrantyExpiry}`);

    // Maintenance
    if (asset.maintenanceUpToDate != null)
      lines.push(
        `Maintenance Up To Date: ${asset.maintenanceUpToDate ? 'Yes' : 'No'}`,
      );
    if (asset.maintenanceScheduleFrequency)
      lines.push(
        `Maintenance Frequency: ${asset.maintenanceScheduleFrequency}`,
      );
    if (asset.lastMaintenanceDate)
      lines.push(`Last Maintenance: ${asset.lastMaintenanceDate}`);
    if (asset.nextMaintenanceDate)
      lines.push(`Next Maintenance: ${asset.nextMaintenanceDate}`);

    // People
    if (asset.assignedTo) lines.push(`Assigned To: ${asset.assignedTo}`);
    if (asset.maintainedBy) lines.push(`Maintained By: ${asset.maintainedBy}`);

    return lines.join('\n');
  }

  public static formatAssetData(
    asset: Partial<AssetPromptData>,
  ): AssetPromptData {
    return {
      name: typeof asset.name === 'string' ? asset.name : 'Unknown',
      assetTagId: asset.assetTagId,
      siteName: typeof asset.siteName === 'string' ? asset.siteName : undefined,
      healthStatus: asset.healthStatus,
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
      category: asset.category,
      department: asset.department,
      location: asset.location,
      brand: asset.brand,
      model: asset.model,
      serialNumber: asset.serialNumber,
      criticality: asset.criticality,
      failureProbability: asset.failureProbability,
      purchaseCost: asset.purchaseCost,
      currentValue: asset.currentValue,
      purchaseDate: asset.purchaseDate,
      warrantyExpiry: asset.warrantyExpiry,
      lastMaintenanceDate: asset.lastMaintenanceDate,
      nextMaintenanceDate: asset.nextMaintenanceDate,
      maintenanceUpToDate: asset.maintenanceUpToDate,
      maintenanceScheduleFrequency: asset.maintenanceScheduleFrequency,
      description: asset.description,
      assignedTo: asset.assignedTo,
      maintainedBy: asset.maintainedBy,
    };
  }

  static buildAgentPrompt(data: {
    agentType: string;
    siteName: string;
    metrics: any;
    threshold: any;
  }): string {
    if (typeof SYSTEM_PROMPTS?.AGENT_ANALYSIS === 'function') {
      return SYSTEM_PROMPTS.AGENT_ANALYSIS(data);
    }
    return `Analyze the following metrics for ${data.siteName}: ${JSON.stringify(data.metrics)}`;
  }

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

Example: "Pump-A at Plant 1 site has a health status of Fair and is due for maintenance on..."
`.trim();
  }

  static buildSiteChatContext(siteName: string): string {
    return `
You are answering questions about assets at ${siteName}.

All queries are scoped to this specific site.
When showing assets, you don't need to mention the site name repeatedly since all assets are from the same site.
`.trim();
  }
}
