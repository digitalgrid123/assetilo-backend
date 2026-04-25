import { AlertSeverity } from '../entities/agent-alert.entity';

export interface AlertMetadata {
  affectedAssets?: number[];
  metricValue?: number;
  threshold?: number;
  trend?: string;
  estimatedImpact?: string;

  deduplicationKey?: string;

  totalSites?: number;
  affectedSites?: number;
  siteSummaries?: Array<{
    siteId: number;
    siteName: string;
    value: number;
  }>;
  tasks?: Array<{
    id: string;
    title: string;
    info: string;
    assignee?: string;
    status: 'pending' | 'approved' | 'ignored';
    actionLabel?: string;
  }>;
}

export interface AgentAnalysisResult {
  severity: AlertSeverity;
  message: string;
  aiAnalysis: string;
  actionRequired: string;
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

export interface ComplianceMetrics {
  totalAssets: number;
  compliantAssets: number;
  nonCompliantAssets: number;
  complianceRate: number;
  expiringSoon: number;
  expiredAssets: number;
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
  compliance: {
    minComplianceRate: number;
    expiryWarningDays: number;
    criticalExpiryDays: number;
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
  compliance: {
    minComplianceRate: 0.8, // 80% minimum compliance
    expiryWarningDays: 30, // Warn 30 days before expiry
    criticalExpiryDays: 7, // Critical if <7 days to expiry
  },
};
