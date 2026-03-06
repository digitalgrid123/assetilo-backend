import { AlertSeverity } from '../entities/agent-alert.entity';

/** Typed metadata stored on every alert — avoids `as any` casts at save time */
export interface AlertMetadata {
  affectedAssets?: number[];
  metricValue?: number;
  threshold?: number;
  trend?: string;
  estimatedImpact?: string;
  /** Used for deduplication lookups via JSON_EXTRACT */
  deduplicationKey?: string;
  // Global-specific
  totalSites?: number;
  affectedSites?: number;
  siteSummaries?: Array<{
    siteId: number;
    siteName: string;
    value: number;
  }>;
}

export interface AgentAnalysisResult {
  severity: AlertSeverity;
  message: string;
  aiAnalysis: string;
  actionRequired: string;
  /** Deterministic hash key — prevents the same condition firing on every cron tick */
  deduplicationKey?: string;
  metadata: AlertMetadata;
}

export interface HealthMetrics {
  totalAssets: number;
  degradedAssets: number;
  criticalAssets: number;
  avgHealthScore: number;
  assetsNeedingRepair: number;
  degradationRate: number;
}

export interface FinanceMetrics {
  totalMaintenanceCost: number;
  budgetVariance: number;
  costPerAsset: number;
  unexpectedCosts: number;
  costTrend: 'increasing' | 'decreasing' | 'stable';
}

export interface UtilizationMetrics {
  totalAssets: number;
  utilizedAssets: number;
  utilizationRate: number;
  inactiveAssets: number;
  inactiveDuration: number;
  underutilizedAssets: string[];
}

export interface AgentThreshold {
  health: {
    minHealthScore: number;
    maxDegradationRate: number;
    maxCriticalAssets: number;
  };
  finance: {
    maxBudgetVariance: number;
    maxCostIncrease: number;
  };
  utilization: {
    minUtilizationRate: number;
    maxInactiveDays: number;
  };
}

export const DEFAULT_THRESHOLDS: AgentThreshold = {
  health: {
    minHealthScore: 70,
    maxDegradationRate: 0.15,
    maxCriticalAssets: 5,
  },
  finance: {
    maxBudgetVariance: 0.2,
    maxCostIncrease: 0.25,
  },
  utilization: {
    minUtilizationRate: 0.6,
    maxInactiveDays: 90,
  },
};
