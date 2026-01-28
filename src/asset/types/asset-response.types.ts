import { Asset } from '../entities/asset.entity';
import { AssetUpdate } from '../entities/asset-update.entity';
import { AssetDocument } from '../entities/asset-document.entity';
import { AuditActionType } from '../entities/asset-audit-log.entity';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AssetListResponse {
  message: string;
  assets: Array<Partial<Asset> & { maintenanceUpToDate?: boolean }>;
  pagination: PaginationMeta;
}

export interface AssetUpdatesResponse {
  message: string;
  updates: AssetUpdate[];
  pagination: PaginationMeta;
}

export interface AssetDocumentsResponse {
  message: string;
  documents: AssetDocument[];
  pagination: PaginationMeta;
}

export interface AuditLogsResponse {
  message: string;
  logs: Array<{
    id: number;
    date: Date;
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

export interface SiteAuditLogsResponse {
  message: string;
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

export interface SiteUpdatesResponse {
  message: string;
  updates: Array<{
    id: number;
    assetId: number;
    assetName: string | undefined;
    content: string;
    createdAt: Date;
    creator: {
      id: number;
      name: string;
      email: string;
    };
  }>;
  pagination: PaginationMeta;
}

export interface AssetIssueResponse {
  id: number;
  name: string;
  description: string | null;
  imagePaths: string[];
  reportedDate: Date;
  status: string;
  asset: {
    id: number;
    name: string;
    assetTagId: string | null;
    criticality: any;
    department: any;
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
}

export interface AssetIssuesResponse {
  message: string;
  issues: AssetIssueResponse[];
  pagination: PaginationMeta;
}
