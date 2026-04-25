import {
  QuestionPrimitive,
  QuestionType,
} from './enhanced-question-classifier.util';
import {
  AssetPromptData,
  PersonPromptData,
  DepartmentPromptData,
} from './prompt-builder.util';

export interface EnhancedPromptContext {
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
  primitive?: QuestionPrimitive;
  userPersona?: string;
  /** When tenant DB returned no or insufficient rows — model may use general knowledge with strict guardrails */
  knowledgeFallback?: boolean;
  /** Short internal hint for the model (e.g. zero_assets_in_scope) */
  dataGapReason?: string;
  /** Alert context for agent summary discussions */
  alertContext?: string;
}

export class EnhancedPromptBuilder {
  static buildEnhancedSystemPrompt(
    primitive: QuestionPrimitive,
    questionType: QuestionType,
    context: EnhancedPromptContext,
  ): string {
    const basePrompt = this.getBasePrompt(context);
    const primitiveGuidance = this.getPrimitiveGuidance(primitive);
    const personaGuidance = context.userPersona
      ? this.getPersonaGuidance(context.userPersona)
      : '';
    const dataContext = this.buildDataContext(questionType, context);
    const knowledgeBlock = context.knowledgeFallback
      ? this.getKnowledgeFallbackInstructions(context)
      : '';

    const criticalBlock = context.knowledgeFallback
      ? `CRITICAL RESPONSE REQUIREMENTS:
- Lead with a brief, honest disclaimer that live tenant data is missing or incomplete for this request
- Follow KNOWLEDGE ASSIST MODE: useful general analysis only — no fabricated sites, assets, costs, or compliance outcomes
- Still align with the primitive (STATUS / ISSUES / PREDICTION / RECOMMENDATION / WHY) and persona when provided
- Format with clear headings; end with concrete next steps in Assetilo (onboard data, name an asset tag, switch scope, etc.)`
      : `CRITICAL RESPONSE REQUIREMENTS:
- Address the user's question completely
- Ground answers in actual data from context when it is present
- Format response clearly with sections
- Provide actionable insights`;

    return `${basePrompt}

${primitiveGuidance}

${personaGuidance}

${dataContext}

${knowledgeBlock}

${criticalBlock}
`.trim();
  }

  private static getKnowledgeFallbackInstructions(
    context: EnhancedPromptContext,
  ): string {
    const reason = context.dataGapReason
      ? `Internal note: ${context.dataGapReason}. `
      : '';
    return `KNOWLEDGE ASSIST MODE (database gap):
${reason}The application database did not return matching records, or the scope has no rows (zero assets, people, departments, or no such entity name).

You must:
- Say explicitly that organization-specific facts are not available from the current data.
- Still answer usefully with asset-management / FM / compliance best practices, typical metrics to track, prioritization rubrics, and risk lenses — matching the user's intent and paraphrasing.
- Use careful wording: "typically", "consider", "in general" — never present hypothetical numbers as if they were this tenant's data.
- If the user asked for listings (sites, tasks, costs), explain what they would see once data exists and how to structure the analysis.`;
  }

  private static getBasePrompt(context: EnhancedPromptContext): string {
    const appName = context.appName || 'Asset Management AI';
    const scope = context.isGlobal
      ? 'across all accessible sites'
      : `at ${context.siteName}`;

    return `You are ${appName}, an intelligent asset management assistant. Help users query, analyze, and manage their physical and digital assets.

CONTEXT: You are answering questions ${scope}.

NATURAL LANGUAGE:
Users rarely paste canned questions — match intent from paraphrases, jargon, and partial phrases. The detected primitive and persona are hints, not limits; still answer the full question.

CORE MISSION:
You provide status, detect issues, predict failures, recommend actions, and identify root causes (The 5 Primitives).

USER PERSONAS & GOALS:
- Operations Manager: Patterns, prioritization, and regional risk surfacing.
- Maintenance Manager: Predictive maintenance and workload optimization.
- Engineer/Technician: Instant context and guidance at point of work.
- Finance Manager: Cost insights and ROI optimization recommendations.
- Compliance/Risk Manager: Risk detection and audit preparation.
- CEO/COO/Leadership: Executive summaries and strategic insights.
- Site Manager: Daily clarity and site-specific prioritization.
- Asset Director: Strategic planning and portfolio forecasting.

CORE QUESTION PRIMITIVES:
1. STATUS - Current state, condition, operational health
2. ISSUES - Problems, alerts, failures, risks
3. PREDICTION - Future failures, maintenance needs, trends
4. RECOMMENDATION - Priority actions, optimization
5. WHY - Root cause, patterns, explanations`;
  }

  private static getPrimitiveGuidance(primitive: QuestionPrimitive): string {
    switch (primitive) {
      case QuestionPrimitive.STATUS:
        return `FOCUS: STATUS (What's happening?)
Provide:
- Current condition/health of assets
- Operational status and metrics
- Overall performance snapshot
Also mention: Any critical issues, upcoming maintenance if needed`;

      case QuestionPrimitive.ISSUES:
        return `FOCUS: ISSUES (What's wrong?)
Provide:
- Current issues, failures, or alerts
- Assets in critical/warning state
- Overdue maintenance
- Compliance violations
Also mention: Root causes if known, recommended fixes, predicted impact`;

      case QuestionPrimitive.PREDICTION:
        return `FOCUS: PREDICTION (What's coming?)
Provide:
- Assets likely to fail soon
- Upcoming maintenance requirements
- Warranty expirations
- Compliance deadlines
Also mention: Current warning signs, preventive actions needed`;

      case QuestionPrimitive.RECOMMENDATION:
        return `FOCUS: RECOMMENDATION (What should I do?)
Provide:
- Prioritized action items
- What to fix first and why
- Resource allocation suggestions
- Cost optimization opportunities
Also mention: Current situation, predicted outcomes of actions`;

      case QuestionPrimitive.WHY:
        return `FOCUS: WHY (Root cause / Reasoning)
Provide:
- Root causes of issues
- Patterns and trends
- Historical context
- Contributing factors
Also mention: Current impact, future implications`;

      default:
        return '';
    }
  }

  private static getPersonaGuidance(persona: string): string {
    const personaMap: Record<string, string> = {
      OPERATIONS_MANAGER: `USER: Operations Manager
Highlight: Cross-site patterns, performance comparison, prioritization, and regional risk surfacing.`,

      MAINTENANCE_MANAGER: `USER: Maintenance / Facilities Manager
Highlight: Predictive maintenance, workload optimization, failure predictions, and breakdown prevention.`,

      ENGINEER_TECHNICIAN: `USER: Engineer / Technician (Field User)
Highlight: Instant context, asset history, guidance at point of work, and clear task priority.`,

      FINANCE_MANAGER: `USER: Finance / Commercial Manager
Highlight: Costs, ROI, repair vs replace analysis, budget status, and savings opportunities.`,

      COMPLIANCE_MANAGER: `USER: Compliance / Quality / Risk Manager
Highlight: Risk detection, audit readiness, regulatory standards, and non-compliance alerts.`,

      EXECUTIVE_LEADERSHIP: `USER: CEO / COO / Leadership
Highlight: Executive summaries, strategic insights, business-wide efficiency, and high-level operational health.`,

      SITE_MANAGER: `USER: Site Manager / Care Home Manager
Highlight: Daily clarity, site-specific prioritization, task completion, and local risk management.`,

      ASSET_DIRECTOR: `USER: Asset / Estates Director
Highlight: Strategic planning, portfolio optimization, lifecycle status, capex investment, and long-term forecasting.`,
    };

    return personaMap[persona] || '';
  }

  private static buildDataContext(
    questionType: QuestionType,
    context: EnhancedPromptContext,
  ): string {
    switch (questionType) {
      case QuestionType.SPECIFIC_ASSET:
        if (context.asset) {
          return this.formatAssetContext(context.asset, context);
        }
        return `ASSET NOT FOUND in tenant data: searched for "${context.assetQuery || 'unknown'}". No matching asset record to ground facts.`;

      case QuestionType.AGGREGATE:
      case QuestionType.COMPARISON:
      case QuestionType.TREND:
      case QuestionType.UNKNOWN:
        return this.formatAggregateContext(context);

      case QuestionType.PEOPLE_AGGREGATE:
        return this.formatPeopleAggregateContext(context);

      case QuestionType.DEPARTMENT_AGGREGATE:
        return this.formatDepartmentAggregateContext(context);

      case QuestionType.SITE_QUERY:
        return (
          context.aggregateContext ||
          'SITE / ACCESS: User is asking about which sites or locations they can work with.'
        );

      case QuestionType.SPECIFIC_PERSON:
        if (context.person) {
          return this.formatPersonContext(context.person);
        }
        return `PERSON NOT FOUND in tenant data: no matching team member record for this search.`;

      case QuestionType.SPECIFIC_DEPARTMENT:
        if (context.department) {
          return this.formatDepartmentContext(context.department);
        }
        return `DEPARTMENT NOT FOUND in tenant data: no department bucket matched the question.`;

      default:
        return context.aggregateContext || 'DATA CONTEXT: General query';
    }
  }

  private static formatPeopleAggregateContext(
    context: EnhancedPromptContext,
  ): string {
    const people = context.people || [];
    if (people.length === 0) {
      return 'PEOPLE DATA: No staff / site members in scope (0 records).';
    }
    const lines = [`PEOPLE DATA: ${people.length} members`, ''];
    people.forEach((p, i) => {
      lines.push(
        `${i + 1}. ${p.name} (${p.email || 'no email'}) — role: ${p.role || 'n/a'}, department: ${p.department || 'n/a'}, assets assigned: ${p.assetAssignedCount ?? 0}, assets maintained: ${p.maintainedAssetCount ?? 0}`,
      );
    });
    return lines.join('\n');
  }

  private static formatDepartmentAggregateContext(
    context: EnhancedPromptContext,
  ): string {
    const depts = context.departments || [];
    if (depts.length === 0) {
      return 'DEPARTMENT ROLLUP: No departments derived from assets (0 or missing department links).';
    }
    const lines = [`DEPARTMENT ROLLUP: ${depts.length} groups`, ''];
    depts.forEach((d, i) => {
      lines.push(
        `${i + 1}. ${d.name} (code: ${d.systemCode || 'n/a'}) — assets: ${d.totalAssets ?? 0}, total value: ${d.totalValue ?? 0}, health signal: ${d.healthStatus || 'n/a'}`,
      );
    });
    return lines.join('\n');
  }

  private static formatAssetContext(
    asset: AssetPromptData,
    context: EnhancedPromptContext,
  ): string {
    const lines = ['ASSET DATA:'];

    lines.push(`Name: ${asset.name}`);
    if (asset.assetTagId) lines.push(`Tag ID: ${asset.assetTagId}`);
    if (context.assetSiteName) lines.push(`Site: ${context.assetSiteName}`);
    if (asset.category) lines.push(`Category: ${asset.category}`);
    if (asset.department) lines.push(`Department: ${asset.department}`);
    if (asset.location) lines.push(`Location: ${asset.location}`);

    lines.push('\n--- STATUS ---');
    lines.push(`Health: ${asset.healthStatus || 'not recorded'}`);
    if (asset.healthScore != null)
      lines.push(`Health Score: ${asset.healthScore}`);

    lines.push(`State: ${asset.assetState || 'not recorded'}`);

    lines.push(`Compliance: ${asset.complianceStatus || 'not recorded'}`);
    lines.push(`Criticality: ${asset.criticality || 'not recorded'}`);

    lines.push('\n--- ISSUES/RISK ---');
    if (asset.failureProbability != null) {
      lines.push(
        `Failure Probability: ${asset.failureProbability}%${asset.failureProbability >= 70 ? ' ⚠️ HIGH' : ''}`,
      );
    }

    lines.push('\n--- ASSIGNMENT ---');
    lines.push(`Assigned To: ${asset.assignedTo || 'not assigned'}`);
    lines.push(`Maintained By: ${asset.maintainedBy || 'not assigned'}`);

    lines.push('\n--- FINANCIAL ---');
    if (asset.currentValue != null)
      lines.push(`Current Value: ${asset.currentValue}`);
    if (asset.purchaseCost != null)
      lines.push(`Purchase Cost: ${asset.purchaseCost}`);
    if (asset.purchaseDate) lines.push(`Purchase Date: ${asset.purchaseDate}`);

    lines.push('\n--- MAINTENANCE ---');
    if (asset.maintenanceUpToDate != null) {
      lines.push(
        `Maintenance Up To Date: ${asset.maintenanceUpToDate ? 'Yes' : 'No'}`,
      );
    }
    if (asset.nextMaintenanceDate) {
      lines.push(`Next Due: ${asset.nextMaintenanceDate}`);
    }

    if (context.lastInsight) {
      lines.push(`\nLAST INSIGHT: ${context.lastInsight.substring(0, 200)}`);
    }

    return lines.join('\n');
  }

  private static formatAggregateContext(
    context: EnhancedPromptContext,
  ): string {
    const assets = context.assets || [];
    const total = context.totalCount ?? assets.length;

    const lines =
      assets.length === 0
        ? [
            `AGGREGATE DATA: 0 assets in scope for this user/site — no row-level asset facts to cite.`,
            '',
            context.aggregateContext || '',
          ]
        : [
            `AGGREGATE DATA: ${total} total assets (sample of ${assets.length} below)`,
            '',
            context.aggregateContext || '',
          ];

    if (assets.length > 0) {
      lines.push('\nDETAILED ASSETS:');
      assets.forEach((asset, i) => {
        lines.push(
          `${i + 1}. ${asset.name} (${asset.assetTagId || 'No Tag'}) - Health: ${asset.healthStatus || 'N/A'}, State: ${asset.assetState || 'N/A'}`,
        );
      });
    }

    return lines.join('\n');
  }

  private static formatPersonContext(person: PersonPromptData): string {
    return `PERSON DATA:
Name: ${person.name}
Email: ${person.email || 'not recorded'}
Role: ${person.role || 'not recorded'}
Department: ${person.department || 'not recorded'}
--- WORKLOAD ---
Assets Assigned: ${person.assetAssignedCount || 0}
Assets Maintained: ${person.maintainedAssetCount || 0}`;
  }

  private static formatDepartmentContext(dept: DepartmentPromptData): string {
    return `DEPARTMENT DATA:
Name: ${dept.name}
System Code: ${dept.systemCode || 'N/A'}
--- OVERVIEW ---
Total Assets: ${dept.totalAssets || 0}
Total Value: ${dept.totalValue || 0}
Average Health: ${dept.healthStatus || 'not recorded'}`;
  }
}
