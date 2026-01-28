import { Asset } from '../../asset/entities/asset.entity';
import { IssueStatus } from '../../asset/entities/asset-issue.entity';
import { AuditActionType } from '../../asset/entities/asset-audit-log.entity';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface DepartmentSummary {
  id: number;
  name: string;
  systemCode: string;
  healthStatus: {
    name: string;
    color: string | null;
  } | null;
  totalAssets: number;
  totalValue: number;
  complianceStatus: {
    name: string;
    description: string | null;
  } | null;
  openIssues: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DepartmentDetailResponse {
  department: {
    id: number;
    name: string;
    systemCode: string;
    description: string | null;
    siteId: number;
    organizationId: number;
    createdAt: Date;
    updatedAt: Date;
  };
  analytics: {
    totalAssets: number;
    totalValue: number;
    healthStatusBreakdown: Array<{
      healthStatus: string;
      color: string | null;
      count: number;
    }>;
    complianceStatusBreakdown: Array<{
      complianceStatus: string;
      count: number;
    }>;
    openIssues: number;
    resolvedIssues: number;
    assetsByState: Array<{
      state: string;
      count: number;
    }>;
  };
}

export interface DepartmentAssetsResponse {
  message: string;
  department: {
    id: number;
    name: string;
    systemCode: string;
  };
  assets: Partial<Asset>[];
  pagination: PaginationMeta;
}

export interface DepartmentAuditLogsResponse {
  message: string;
  department: {
    id: number;
    name: string;
    systemCode: string;
  };
  logs: Array<{
    id: number;
    date: Date;
    assetId: number;
    assetName: string | undefined;
    user: {
      id: number;
      name: string;
      email: string;
      profilePicture: string | null;
    };
    actionType: AuditActionType;
    description: string;
    oldValue: string | null;
    newValue: string | null;
  }>;
  pagination: PaginationMeta;
}

export interface DepartmentAssetIssuesResponse {
  message: string;
  department: {
    id: number;
    name: string;
    systemCode: string;
  };
  asset: {
    id: number;
    name: string;
    assetTagId: string | null;
  };
  issues: Array<{
    id: number;
    name: string;
    description: string | null;
    imagePaths: string[];
    reportedDate: Date;
    status: IssueStatus;
    asset: {
      id: number;
      name: string;
      assetTagId: string | null;
      criticality: any;
      location: any;
      maintainedBy: {
        id: number;
        name: string;
        email: string;
        profilePicture: string | null;
      } | null;
    };
    reporter: {
      id: number;
      name: string;
      email: string;
      profilePicture: string | null;
    } | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  pagination: PaginationMeta;
}

export interface DepartmentIssuesResponse {
  message: string;
  department: {
    id: number;
    name: string;
    systemCode: string;
  };
  issues: Array<{
    id: number;
    name: string;
    description: string | null;
    imagePaths: string[];
    reportedDate: Date;
    status: IssueStatus;
    asset: {
      id: number;
      name: string;
      assetTagId: string | null;
      criticality: any;
      location: any;
      maintainedBy: {
        id: number;
        name: string;
        email: string;
        profilePicture: string | null;
      } | null;
    };
    reporter: {
      id: number;
      name: string;
      email: string;
      profilePicture: string | null;
    } | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
  pagination: PaginationMeta;
}

export interface DepartmentSummaryListResponse {
  message: string;
  departments: DepartmentSummary[];
  pagination: PaginationMeta;
}
