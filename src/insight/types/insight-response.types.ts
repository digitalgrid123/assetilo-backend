// insight-response.types.ts

export interface HealthMetric {
  count: number;
  percentage: number;
  trend: 'up' | 'down' | 'stable';
}

export interface ComplianceMetric extends HealthMetric {
  count: number;
  percentage: number;
  trend: 'up' | 'down' | 'stable';
}

export interface AssetUtilization {
  count: number;
  percentage: number;
  trend: 'up' | 'down' | 'stable';
}

export interface AssetMetrics {
  total: HealthMetric;
  goodHealth: HealthMetric;
  needingRepair: HealthMetric;
  lostMissing: HealthMetric;
  complianceRate: ComplianceMetric;
  assetUtilization: AssetUtilization;
}

export interface CategoryData {
  name: string;
  count: number;
  percentage: number;
}

export interface MaintenanceIssueData {
  name: string;
  openCount: number;
  resolvedCount: number;
  totalCount: number;
}

export interface LifecycleStateData {
  name: string;
  count: number;
  percentage: number;
}

export interface SiteUtilization {
  siteId: number;
  siteName: string;
  utilizationPercentage: number;
  totalAssets: number;
  activeAssets: number;
}

export interface TrendDataPoint {
  date: string;
  value: number;
  count: number;
}

export interface HealthStatusBreakdown {
  name: string;
  count: number;
  percentage: number;
  color: string | null;
}

export interface AssetStateBreakdown {
  name: string;
  count: number;
  percentage: number;
}

export interface CriticalAsset {
  id: number;
  name: string;
  assetTagId: string | null;
  healthStatus: string;
  category: string;
}

export interface GlobalDashboard {
  organizationId: number;
  organizationName: string;
  totalSites: number;
  totalAssets: number;
  assetMetrics: AssetMetrics;
  topCategories: CategoryData[];
  overallHealthTrend: TrendDataPoint[];
  siteUtilization: SiteUtilization[];
  lastUpdated: Date;
}

export interface SiteDashboard {
  siteId: number;
  siteName: string;
  organizationId: number;
  organizationName: string;
  assetMetrics: AssetMetrics;
  lifecycleBreakdown: LifecycleStateData[];
  categoryBreakdown: CategoryData[];
  maintenanceIssues: MaintenanceIssueData[];
  healthTrend: TrendDataPoint[];
  criticalAssets: CriticalAsset[];
  overdueMaintenanceCount: number;
  lastUpdated: Date;
}

export interface MetricTrend {
  metric: string;
  data: TrendDataPoint[];
}
