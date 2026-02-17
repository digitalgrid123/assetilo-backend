export interface HealthMetric {
  count: number;
  percentage: number;
  trend: 'up' | 'down' | 'stable';
}

export interface AssetMetrics {
  total: HealthMetric;
  goodHealth: HealthMetric;
  needingRepair: HealthMetric;
  lostMissing: HealthMetric;
  complianceRate: HealthMetric;
  assetUtilization: HealthMetric;
}

export interface CategoryData {
  name: string;
  count: number;
  percentage: number;
  maintenanceIssues: number;
}

export interface LifecycleStateData {
  name: string;
  count: number;
  percentage: number;
}

export interface SiteUtilization {
  siteId: number;
  siteName: string;

  // Gross Utilization (Finance metric)
  grossUtilizationPercentage: number;
  totalAssets: number;
  inUseAssets: number;

  // Net Utilization (Operations metric)
  netUtilizationPercentage: number;
  workingAssets: number;
}

export interface TrendDataPoint {
  date: string;
  value: number;
  count: number;
}

export interface DepartmentHealthData {
  name: string;
  totalAssets: number;
  goodHealth: number;
  needingRepair: number;
  averageHealthPercentage: number;
}

export interface GlobalDashboard {
  organizationId: number;
  organizationName: string;
  totalSites: number;
  totalAssets: number;
  assetMetrics: AssetMetrics;
  lifecycleBreakdown: LifecycleStateData[];
  topCategories: CategoryData[];
  siteUtilization: SiteUtilization[];
  lastUpdated: Date;
  departmentHealth: DepartmentHealthData[];
}

export interface SiteDashboard {
  siteId: number;
  siteName: string;
  organizationId: number;
  organizationName: string;
  assetMetrics: AssetMetrics;
  lifecycleBreakdown: LifecycleStateData[];
  topCategories: CategoryData[];
  siteUtilization: SiteUtilization[];
  lastUpdated: Date;
  departmentHealth: DepartmentHealthData[];
}
