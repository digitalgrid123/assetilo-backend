// Default attributes configuration for all sites

export const DEFAULT_HEALTH_STATUS = [
  {
    name: 'Good',
    color: '#10B981',
    description: 'Asset is in good health',
    isDefault: true,
  },
  {
    name: 'Fair',
    color: '#F59E0B',
    description: 'Asset is in fair condition',
    isDefault: true,
  },
  {
    name: 'Bad',
    color: '#EF4444',
    description: 'Asset is in poor condition',
    isDefault: true,
  },
];

export const DEFAULT_CRITICALITY = [
  {
    name: 'Low',
    level: 1,
    description: 'Low criticality asset',
    isDefault: true,
  },
  {
    name: 'Medium',
    level: 2,
    description: 'Medium criticality asset',
    isDefault: true,
  },
  {
    name: 'High',
    level: 3,
    description: 'High criticality asset',
    isDefault: true,
  },
];

export const DEFAULT_ASSET_STATE = [
  {
    name: 'In use',
    description: 'Asset is currently in use',
    isDefault: true,
  },
  {
    name: 'Available',
    description: 'Asset is available for use',
    isDefault: true,
  },
  {
    name: 'Damaged',
    description: 'Asset is damaged',
    isDefault: true,
  },
  {
    name: 'Lost/Missing',
    description: 'Asset is lost or missing',
    isDefault: true,
  },
  {
    name: 'Under repair',
    description: 'Asset is under repair',
    isDefault: true,
  },
  {
    name: 'Leased',
    description: 'Asset is leased',
    isDefault: true,
  },
  {
    name: 'Retired',
    description: 'Asset has been retired from use',
    isDefault: true,
  },
];

export const DEFAULT_COMPLIANCE_STATUS = [
  {
    name: 'Compliant',
    description: 'Asset is compliant',
    isDefault: true,
  },
  {
    name: 'Warning',
    description: 'Asset has compliance warning',
    isDefault: true,
  },
  {
    name: 'Awaiting update',
    description: 'Asset awaiting compliance update',
    isDefault: true,
  },
  {
    name: 'Not compliant',
    description: 'Asset is not compliant',
    isDefault: true,
  },
];
