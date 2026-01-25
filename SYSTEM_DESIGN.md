# Assetilo - Asset Management System
## Complete System Design & Architecture Documentation

---

## Table of Contents
1. [System Overview](#system-overview)
2. [Architecture](#architecture)
3. [Database Schema & Relationships](#database-schema--relationships)
4. [ER Diagrams](#er-diagrams)
5. [Entity Relationships](#entity-relationships)
6. [Data Flow](#data-flow)
7. [Module Structure](#module-structure)
8. [API Design](#api-design)
9. [Security & Authentication](#security--authentication)

---

## System Overview

**Assetilo** is a comprehensive asset management system built with NestJS that enables organizations to:
- Manage physical and digital assets
- Track asset lifecycle (purchase, maintenance, depreciation)
- Monitor asset health and compliance status
- Schedule preventive maintenance
- Generate audit logs and reports
- Handle multi-organization and multi-site deployments

### Key Features
- ✅ Multi-tenant architecture (Organizations & Sites)
- ✅ Role-based access control (RBAC)
- ✅ JWT-based authentication
- ✅ Real-time audit logging
- ✅ Asset health monitoring
- ✅ Maintenance scheduling
- ✅ Issue tracking and resolution
- ✅ Document management
- ✅ File upload & storage
- ✅ Activity tracking

---

## Architecture

### Tech Stack
```
Frontend: React/Next.js (Not included in backend)
Backend: NestJS + TypeORM
Database: PostgreSQL
Authentication: JWT (Email & Google OAuth)
File Storage: Local filesystem (/uploads)
Email: Nodemailer
```

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT LAYER                             │
│              (Web/Mobile Applications)                       │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       │ HTTP/REST
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                   API GATEWAY LAYER                          │
│         (NestJS Express Server on Port 3000)                │
└──────────────────────┬──────────────────────────────────────┘
                       │
        ┌──────────────┼──────────────┐
        │              │              │
        ▼              ▼              ▼
   ┌─────────┐  ┌──────────┐  ┌────────────┐
   │Auth     │  │Asset     │  │Organization│
   │Module   │  │Module    │  │Module      │
   └────┬────┘  └────┬─────┘  └────┬───────┘
        │            │             │
        └────────────┼─────────────┘
                     │
        ┌────────────┼────────────┐
        │            │            │
        ▼            ▼            ▼
   ┌──────────┐ ┌──────────┐ ┌──────────┐
   │TypeORM   │ │Business  │ │Guards &  │
   │Models    │ │Logic     │ │Middleware│
   └────┬─────┘ └────┬─────┘ └────┬─────┘
        │            │            │
        └────────────┼────────────┘
                     │
                     ▼
        ┌────────────────────────┐
        │   PostgreSQL Database  │
        │   (TypeORM ORM Layer)  │
        └────────────────────────┘
```

---

## Database Schema & Relationships

### Core Entity Overview

#### 1. **User Entity**
Core user account in the system
- Contains authentication info, profile data
- Relationships: Many-to-Many with Organization, One-to-Many with SiteMember

#### 2. **Organization Entity**
Top-level business entity
- One creator (User)
- Many Sites
- Many Users (through Many-to-Many)
- Global attributes for all sites

#### 3. **Site Entity**
Physical or logical location within an organization
- Belongs to one Organization
- Has many SiteMembers
- Contains all assets at that location
- Has specific global attributes

#### 4. **Asset Entity**
Main entity for tracked items
- Belongs to Organization and Site
- Has multiple relationships to attributes (Location, Health, Compliance, etc.)
- Has many related records (Updates, Documents, Issues, Audit Logs)
- Tracks assignment and maintenance responsibility

#### 5. **User-Organization Relationship**
- Users can be part of multiple Organizations
- Many-to-Many relationship
- Organization owner is a User

#### 6. **Site Membership**
- Users join Sites with specific roles and statuses
- Tracks invitations and acceptance
- Department assignment per site

#### 7. **Asset Attributes** (Global Attributes)
- Location
- Compliance Status
- Health Status
- Asset State
- Criticality
- Category
- Department

#### 8. **Asset Tracking**
- Updates (Activity feed)
- Audit Logs (Change tracking)
- Documents (Manuals, specs, etc.)
- Issues (Problems and resolutions)

#### 9. **People Management**
- User profiles with tasks and notes
- Activity logging
- Task assignment and tracking

---

## ER Diagrams

### Complete Entity-Relationship Diagram

```
                    ┌──────────────────┐
                    │      USER        │
                    ├──────────────────┤
                    │ id (PK)          │
                    │ email            │
                    │ firstName        │
                    │ lastName         │
                    │ profilePicture   │
                    │ isVerified       │
                    │ isOnboarded      │
                    │ createdAt        │
                    │ updatedAt        │
                    └────────┬─────────┘
                             │
                    ┌────────┴────────┐
                    │                 │
                    │ (Many-to-Many)  │ (One-to-Many)
                    │                 │
        ┌───────────▼────────┐    ┌───▼──────────────┐
        │  ORGANIZATION      │    │   SITE_MEMBER    │
        ├────────────────────┤    ├──────────────────┤
        │ id (PK)            │    │ id (PK)          │
        │ name               │    │ userId (FK)      │
        │ slug               │    │ siteId (FK)      │
        │ logo               │    │ role             │
        │ createdBy (FK)     │◄──┤ status           │
        │ createdAt          │    │ departmentId(FK) │
        │ updatedAt          │    │ invitationToken  │
        └────────┬───────────┘    │ invitedBy (FK)   │
                 │                 └──────────────────┘
                 │ (One-to-Many)            │
                 │                          │
        ┌────────▼─────────────┐            │ (Many-to-One)
        │       SITE           │            │
        ├──────────────────────┤            │
        │ id (PK)              │            │
        │ organizationId (FK)  │            │
        │ name                 │            │
        │ description          │            │
        │ country, state, city │            │
        │ iconColor            │            │
        │ createdAt            │            │
        └────────┬─────────────┘            │
                 │                          │
        ┌────────┴────────────────────────────┐
        │      (One-to-Many)                  │
        │                                     │
        ▼                                     ▼
    ┌─────────────────────┐         ┌──────────────────┐
    │      ASSET          │         │   DEPARTMENT     │
    ├─────────────────────┤         ├──────────────────┤
    │ id (PK)             │         │ id (PK)          │
    │ name                │         │ siteId (FK)      │
    │ assetTag            │         │ organizationId   │
    │ description         │         │ name             │
    │ purchaseDate        │         │ description      │
    │ purchaseCost        │         │ createdBy (FK)   │
    │ currentValue        │         │ createdAt        │
    │ brand, model        │         │ updatedAt        │
    │ serialNumber        │         └──────────────────┘
    │ warrantyExpiry      │
    │ locationId (FK)     │◄─────── LOCATION
    │ complianceStatusId  │◄─────── COMPLIANCE_STATUS
    │ assetHealthId       │◄─────── HEALTH_STATUS
    │ assetStateId        │◄─────── ASSET_STATE
    │ criticalityId       │◄─────── CRITICALITY
    │ categoryId          │◄─────── CATEGORY
    │ departmentId        │◄─────── DEPARTMENT
    │ assignedToId (FK)   │◄─────── USER
    │ maintainedById (FK) │◄─────── USER
    │ siteId (FK)         │
    │ organizationId (FK) │
    │ createdBy (FK)      │
    │ updatedAt           │
    └──┬────────────────┬─┘
       │                │
       │ (One-to-Many)  │ (One-to-Many)
       │                │
       ▼                ▼
    ┌──────────────────┐  ┌──────────────────┐
    │   ASSET_UPDATE   │  │  ASSET_DOCUMENT  │
    ├──────────────────┤  ├──────────────────┤
    │ id (PK)          │  │ id (PK)          │
    │ assetId (FK)     │  │ assetId (FK)     │
    │ content          │  │ name             │
    │ createdBy (FK)   │  │ type             │
    │ createdAt        │  │ url              │
    └──────────────────┘  │ description      │
                          │ mimeType         │
    ┌──────────────────┐  │ fileSize         │
    │   ASSET_ISSUE    │  │ createdBy (FK)   │
    ├──────────────────┤  │ createdAt        │
    │ id (PK)          │  └──────────────────┘
    │ assetId (FK)     │
    │ title            │  ┌──────────────────┐
    │ description      │  │ ASSET_AUDIT_LOG  │
    │ severity         │  ├──────────────────┤
    │ status           │  │ id (PK)          │
    │ reportedBy (FK)  │  │ assetId (FK)     │
    │ assignedTo (FK)  │  │ changedBy (FK)   │
    │ createdBy (FK)   │  │ actionType       │
    │ updatedBy (FK)   │  │ tableName        │
    └──────────────────┘  │ columnName       │
                          │ oldValue         │
                          │ newValue         │
                          │ createdAt        │
                          └──────────────────┘

GLOBAL ATTRIBUTES (One-to-Many from Site & Organization):
┌─────────────────┐ ┌──────────────────┐ ┌────────────────┐
│   LOCATION      │ │ COMPLIANCE_STATUS│ │ HEALTH_STATUS  │
├─────────────────┤ ├──────────────────┤ ├────────────────┤
│ id (PK)         │ │ id (PK)          │ │ id (PK)        │
│ siteId (FK)     │ │ siteId (FK)      │ │ siteId (FK)    │
│ name            │ │ organizationId   │ │ organizationId │
│ description     │ │ name             │ │ name           │
│ createdBy (FK)  │ │ createdBy (FK)   │ │ createdBy (FK) │
└─────────────────┘ └──────────────────┘ └────────────────┘

┌──────────────────┐ ┌─────────────────┐ ┌──────────────┐
│  ASSET_STATE     │ │  CRITICALITY    │ │  CATEGORY    │
├──────────────────┤ ├─────────────────┤ ├──────────────┤
│ id (PK)          │ │ id (PK)         │ │ id (PK)      │
│ siteId (FK)      │ │ siteId (FK)     │ │ siteId (FK)  │
│ organizationId   │ │ organizationId   │ │ organizationId│
│ name             │ │ name            │ │ name         │
│ createdBy (FK)   │ │ level           │ │ createdBy(FK)│
└──────────────────┘ └─────────────────┘ └──────────────┘
```

---

## Entity Relationships

### 1. **User Relationships**
```
User (1) ──── (Many) Organization (through many-to-many)
User (1) ──── (Many) SiteMember
User (1) ──── (Many) Asset (assignedTo)
User (1) ──── (Many) Asset (maintainedBy)
User (1) ──── (Many) AssetUpdate (createdBy)
User (1) ──── (Many) AssetIssue (reportedBy, assignedTo, createdBy, updatedBy)
User (1) ──── (Many) AssetDocument (createdBy)
User (1) ──── (Many) AssetAuditLog (changedBy)
User (1) ──── (1) Organization (createdBy)
User (1) ──── (Many) Location (createdBy)
User (1) ──── (Many) Task (createdFor)
User (1) ──── (Many) PersonNote (createdBy)
```

### 2. **Organization Relationships**
```
Organization (1) ──── (Many) Site
Organization (1) ──── (Many) User (through many-to-many)
Organization (1) ──── (Many) Asset
Organization (1) ──── (Many) Location
Organization (1) ──── (Many) ComplianceStatus
Organization (1) ──── (Many) HealthStatus
Organization (1) ──── (Many) AssetState
Organization (1) ──── (Many) Criticality
Organization (1) ──── (Many) Category
Organization (1) ──── (Many) Department
```

### 3. **Site Relationships**
```
Site (1) ──── (Many) Asset
Site (1) ──── (Many) SiteMember
Site (1) ──── (Many) Location
Site (1) ──── (Many) ComplianceStatus
Site (1) ──── (Many) HealthStatus
Site (1) ──── (Many) AssetState
Site (1) ──── (Many) Criticality
Site (1) ──── (Many) Category
Site (1) ──── (Many) Department
Site (1) ──── (Many) Task
```

### 4. **Asset Relationships**
```
Asset (1) ──── (Many) AssetUpdate
Asset (1) ──── (Many) AssetDocument
Asset (1) ──── (Many) AssetIssue
Asset (1) ──── (Many) AssetAuditLog

Asset (Many) ──── (1) Location
Asset (Many) ──── (1) ComplianceStatus
Asset (Many) ──── (1) HealthStatus
Asset (Many) ──── (1) AssetState
Asset (Many) ──── (1) Criticality
Asset (Many) ──── (1) Category
Asset (Many) ──── (1) Department
Asset (Many) ──── (1) User (assignedTo)
Asset (Many) ──── (1) User (maintainedBy)
Asset (Many) ──── (1) Site
Asset (Many) ──── (1) Organization
Asset (Many) ──── (1) User (createdBy)
```

### 5. **Department Relationships**
```
Department (1) ──── (Many) Asset
Department (1) ──── (Many) SiteMember
```

### 6. **SiteMember Relationships**
```
SiteMember (Many) ──── (1) Site
SiteMember (Many) ──── (1) User
SiteMember (Many) ──── (1) Department
SiteMember (Many) ──── (1) User (invitedBy)
```

---

## Data Flow

### 1. **Authentication Flow**
```
┌─────────────┐
│   Client    │
└──────┬──────┘
       │
       │ POST /auth/email
       ▼
┌──────────────────────────────────┐
│ Email Authentication Service     │
│ - Check if user exists          │
│ - Generate OTP code             │
│ - Send email with code          │
└──────┬───────────────────────────┘
       │
       ▼
┌──────────────────────────────────┐
│ Database (Create/Find User)      │
└──────┬───────────────────────────┘
       │
       │ Response: Email sent
       │
       │ POST /auth/verify
       ▼
┌──────────────────────────────────┐
│ Code Verification Service       │
│ - Verify OTP code               │
│ - Create JWT tokens             │
│ - Set refresh token in cookie   │
└──────┬───────────────────────────┘
       │
       ▼
┌──────────────────────────────────┐
│ Return: accessToken + User info  │
└──────────────────────────────────┘
```

### 2. **Asset Creation Flow**
```
┌─────────────┐
│   Client    │
└──────┬──────┘
       │
       │ POST /organizations/:orgId/sites/:siteId/assets
       │ Headers: Authorization: Bearer {token}
       │
       ▼
┌──────────────────────────────────┐
│ JWT Auth Guard                   │
│ - Verify token                   │
│ - Extract user ID                │
└──────┬───────────────────────────┘
       │
       ▼
┌──────────────────────────────────┐
│ Asset Controller                 │
│ - Validate request body          │
│ - Extract user from JWT          │
└──────┬───────────────────────────┘
       │
       ▼
┌──────────────────────────────────┐
│ Asset Service                    │
│ - Check user permissions         │
│ - Create asset record            │
│ - Log audit entry                │
│ - Return asset with metadata     │
└──────┬───────────────────────────┘
       │
       ▼
┌──────────────────────────────────┐
│ Database Transactions            │
│ 1. Insert into assets table      │
│ 2. Insert into audit_logs table  │
└──────┬───────────────────────────┘
       │
       ▼
┌──────────────────────────────────┐
│ Return: Created Asset + 201      │
└──────────────────────────────────┘
```

### 3. **Multi-Tenant Data Isolation**
```
┌────────────────────────┐
│   Organization A       │
│ - Site A1              │
│   - Assets             │
│   - Members            │
│ - Site A2              │
│   - Assets             │
│   - Members            │
└────────────────────────┘

┌────────────────────────┐
│   Organization B       │
│ - Site B1              │
│   - Assets             │
│   - Members            │
└────────────────────────┘

Data isolation enforced at:
1. JWT payload (organizationId, siteId)
2. Query filters (WHERE organizationId = ?)
3. Service layer validation
4. Database constraints
```

---

## Module Structure

### 1. **Auth Module**
```
auth/
├── auth.controller.ts          # Auth endpoints
├── auth.service.ts             # Auth business logic
├── auth.module.ts              # Module configuration
├── strategies/
│   └── jwt.strategy.ts         # JWT validation
├── guards/
│   └── jwt-auth.guard.ts       # JWT guard
├── dto/
│   ├── auth.dto.ts             # Email/verify DTOs
│   └── update-user.dto.ts      # User update DTO
└── entities/
    └── user.entity.ts          # User model
```

### 2. **Organization Module**
```
organization/
├── controllers/
│   ├── organization.controller.ts
│   └── site.controller.ts      # Includes invitation handler
├── services/
│   ├── organization.service.ts
│   └── site.service.ts
├── dto/
│   ├── create-organization.dto.ts
│   ├── update-organization.dto.ts
│   ├── create-site.dto.ts
│   ├── invite-users.dto.ts
│   ├── update-member-role.dto.ts
│   └── update-member-status.dto.ts
├── entities/
│   ├── organization.entity.ts
│   ├── site.entity.ts
│   ├── site-member.entity.ts
│   ├── invitation.entity.ts
│   └── organization-member.entity.ts
└── organization.module.ts
```

### 3. **Asset Module**
```
asset/
├── asset.controller.ts         # Asset CRUD + management
├── asset.service.ts            # Asset logic
├── asset.module.ts             # Module configuration
├── dto/
│   ├── create-asset.dto.ts
│   ├── update-asset.dto.ts
│   ├── asset-filter.dto.ts
│   ├── asset-document.dto.ts   # Compliance, health, etc.
│   ├── asset-issue.dto.ts
│   ├── asset-update.dto.ts
│   └── maintenance.dto.ts
└── entities/
    ├── asset.entity.ts
    ├── asset-update.entity.ts
    ├── asset-document.entity.ts
    ├── asset-issue.entity.ts
    └── asset-audit-log.entity.ts
```

### 4. **Global Attributes Module**
```
global-attributes/
├── global-attributes.controller.ts
├── global-attributes.service.ts
├── global-attributes.module.ts
├── dto/
│   └── global-attributes.dto.ts
├── entities/
│   ├── location.entity.ts
│   ├── compliance-status.entity.ts
│   ├── health-status.entity.ts
│   ├── asset-state.entity.ts
│   ├── criticality.entity.ts
│   ├── category.entity.ts
│   └── department.entity.ts
├── config/
│   └── default-attributes.config.ts
└── services/
    └── default-attributes.seeder.ts
```

### 5. **People Module**
```
people/
├── people.controller.ts
├── people.service.ts
├── people.module.ts
├── dto/
│   ├── people.dto.ts
│   ├── task.dto.ts
│   └── person-note.dto.ts
└── entities/
    ├── task.entity.ts
    ├── person-note.entity.ts
    └── person-activity-log.entity.ts
```

### 6. **Upload Module**
```
upload/
├── upload.controller.ts        # File upload endpoints
├── upload.service.ts
├── upload.module.ts
└── uploads/ (directory for stored files)
    ├── assets/
    ├── issues/
    └── organization-logos/
```

### 7. **Email Module**
```
email/
├── email.service.ts            # Email sending logic
└── email.module.ts             # Email configuration
```

### 8. **Location Module**
```
location/
├── location.controller.ts      # Country/State/City endpoints
├── location.service.ts
└── location.module.ts
```

---

## API Design

### RESTful Endpoint Structure

```
Authentication:
  POST   /auth/email                           - Email auth
  POST   /auth/verify                          - Verify code
  POST   /auth/google                          - Google OAuth
  POST   /auth/resend-code                     - Resend OTP
  PUT    /auth/user/update                     - Update profile
  POST   /auth/logout                          - Logout
  POST   /auth/refresh                         - Refresh token
  POST   /auth/complete-welcome                - Welcome completion
  POST   /auth/complete-onboarding             - Onboarding completion

Organizations:
  POST   /organizations                        - Create org
  GET    /organizations/my-organizations       - Get my orgs
  GET    /organizations/check-slug             - Check slug availability
  GET    /organizations/slug/:slug             - Get org by slug
  GET    /organizations/:id                    - Get org details
  PUT    /organizations/:id                    - Update org
  GET    /organizations/:id/members            - Get org members
  DELETE /organizations/:id/members/:memberId  - Remove member
  POST   /organizations/:id/members/:memberId/resend-invite

Sites:
  POST   /organizations/:orgId/sites           - Create site
  GET    /organizations/:orgId/sites           - Get sites
  GET    /organizations/:orgId/sites/:siteId   - Get site details
  PUT    /organizations/:orgId/sites/:siteId   - Update site
  DELETE /organizations/:orgId/sites/:siteId   - Delete site
  POST   /organizations/:orgId/sites/:siteId/invite
  GET    /organizations/:orgId/sites/:siteId/members
  DELETE /organizations/:orgId/sites/:siteId/members/:memberId
  POST   /organizations/:orgId/sites/:siteId/members/:memberId/resend-invite
  PUT    /organizations/:orgId/sites/:siteId/members/:memberId/role
  PUT    /organizations/:orgId/sites/:siteId/members/:memberId/status

Invitations:
  GET    /invite/:token                       - Get invitation
  GET    /invite/:token/verify                - Verify invitation
  POST   /invite/:token/accept                - Accept invitation
  POST   /invite/:token/reject                - Reject invitation
  GET    /invite/:siteId/my-role              - Get my role

Assets:
  POST   /organizations/:orgId/sites/:siteId/assets
  GET    /organizations/:orgId/sites/:siteId/assets
  GET    /organizations/:orgId/sites/:siteId/assets/:assetId
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId
  DELETE /organizations/:orgId/sites/:siteId/assets/:assetId
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/maintenance
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/maintenance-schedule
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/failure-probability
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/health
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/compliance-status
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/criticality
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/asset-state
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/assigned-to
  PUT    /organizations/:orgId/sites/:siteId/assets/:assetId/maintained-by

Asset Updates:
  POST   /organizations/:orgId/sites/:siteId/assets/:assetId/updates
  GET    /organizations/:orgId/sites/:siteId/assets/:assetId/updates
  DELETE /organizations/:orgId/sites/:siteId/assets/:assetId/updates/:updateId
  GET    /organizations/:orgId/sites/:siteId/assets/updates/all

Asset Documents:
  POST   /organizations/:orgId/sites/:siteId/assets/:assetId/documents
  GET    /organizations/:orgId/sites/:siteId/assets/:assetId/documents
  DELETE /organizations/:orgId/sites/:siteId/assets/:assetId/documents/:documentId

Asset Issues:
  POST   /organizations/:orgId/sites/:siteId/assets/issues
  GET    /organizations/:orgId/sites/:siteId/assets/issues
  GET    /organizations/:orgId/sites/:siteId/assets/issues/:issueId
  PUT    /organizations/:orgId/sites/:siteId/assets/issues/:issueId
  DELETE /organizations/:orgId/sites/:siteId/assets/issues/:issueId

Asset Audit Logs:
  GET    /organizations/:orgId/sites/:siteId/assets/:assetId/audit-logs
  GET    /organizations/:orgId/sites/:siteId/assets/audit-logs/all

Global Attributes:
  POST   /organizations/:orgId/attributes/locations
  GET    /organizations/:orgId/attributes/locations/site/:siteId
  PUT    /organizations/:orgId/attributes/locations/:locationId/site/:siteId
  DELETE /organizations/:orgId/attributes/locations/:locationId/site/:siteId
  [Similar CRUD for compliance-statuses, health-statuses, asset-states, criticalities, categories, departments]

People:
  GET    /organizations/:orgId/sites/:siteId/people
  GET    /organizations/:orgId/sites/:siteId/people/:personId
  GET    /organizations/:orgId/sites/:siteId/people/:personId/assets
  GET    /organizations/:orgId/sites/:siteId/people/:personId/tasks
  POST   /organizations/:orgId/sites/:siteId/people/:personId/tasks
  PUT    /organizations/:orgId/sites/:siteId/people/:personId/tasks/:taskId
  POST   /organizations/:orgId/sites/:siteId/people/:personId/tasks/:taskId/complete
  GET    /organizations/:orgId/sites/:siteId/people/:personId/activity-logs
  GET    /organizations/:orgId/sites/:siteId/people/:personId/notes
  POST   /organizations/:orgId/sites/:siteId/people/:personId/notes
  PUT    /organizations/:orgId/sites/:siteId/people/:personId/notes/:noteId
  DELETE /organizations/:orgId/sites/:siteId/people/:personId/notes/:noteId

Departments:
  GET    /departments
  GET    /departments/:departmentId
  GET    /departments/:departmentId/assets
  GET    /departments/:departmentId/assets/:assetId/audit-logs
  GET    /departments/:departmentId/assets/:assetId/issues
  GET    /departments/:departmentId/audit-logs
  GET    /departments/:departmentId/issues

Location:
  GET    /location/countries
  GET    /location/states?countryCode=US
  GET    /location/cities?countryCode=US&stateCode=CA

File Upload:
  POST   /upload/image
  POST   /upload/organization-logo
  POST   /upload/asset-image
  POST   /upload/issue-images
```

---

## Security & Authentication

### 1. **JWT Authentication**
```
Header: Authorization: Bearer {accessToken}

Token Payload:
{
  sub: userId,
  email: user@example.com,
  organizationSlug: org-slug,
  iat: issuedAt,
  exp: expiresAt
}

Token Expiry:
- accessToken: 24 hours
- refreshToken: 7 days (stored in secure HTTP-only cookie)
```

### 2. **Authorization Levels**
```
Level 1: Guest (unauthenticated)
- Can access public endpoints
- /auth/email, /auth/verify, /location/* endpoints

Level 2: Authenticated User
- Has valid JWT token
- Can create organizations
- Can manage owned organizations

Level 3: Organization Member
- Has active SiteMember record
- Can access site-specific resources
- Role-based permissions (admin, manager, operator)

Level 4: Organization Owner
- Created the organization
- Full control over org, sites, and members

Level 5: Site Admin
- Admin role in specific site
- Can manage site members and resources
```

### 3. **Data Access Control**
```
Multi-Tenant Isolation:
1. JWT validates user has access
2. Route parameters (orgId, siteId) validated
3. Database queries filtered by user's org/site
4. No cross-organization data exposure

Example Protected Query:
SELECT * FROM assets
WHERE 
  organizationId = JWT.organizationId
  AND siteId = request.params.siteId
  AND createdBy = JWT.userId
```

### 4. **Protection Mechanisms**
```
✓ JWT Auth Guard on all protected routes
✓ CORS enabled for allowed origins
✓ HTTPS required in production
✓ Password hashing (Bcrypt) - not visible in current version
✓ SQL injection prevention via TypeORM parameterized queries
✓ Input validation via DTOs and class-validator
✓ Rate limiting recommended for production
✓ Audit logging for sensitive operations
```

---

## Request/Response Format

### Standard Success Response
```json
{
  "statusCode": 200,
  "message": "Operation successful",
  "data": {
    "id": 1,
    "name": "Asset Name",
    ...
  }
}
```

### Standard Error Response
```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validation error",
  "details": {
    "field": ["Error message"]
  }
}
```

### Pagination Response
```json
{
  "statusCode": 200,
  "message": "Assets retrieved successfully",
  "data": {
    "items": [...],
    "total": 100,
    "page": 1,
    "limit": 10,
    "pages": 10
  }
}
```

---

## Database Relationships Summary Table

| Relationship | From | To | Type | Cascade |
|---|---|---|---|---|
| Organization Creator | Organization | User | Many-to-One | No |
| Organization Sites | Organization | Site | One-to-Many | CASCADE |
| Organization Users | Organization | User | Many-to-Many | No |
| Site Members | Site | SiteMember | One-to-Many | CASCADE |
| Asset Core | Asset | Site | Many-to-One | CASCADE |
| Asset Attributes | Asset | Location/Health/etc | Many-to-One | No |
| Asset Updates | Asset | AssetUpdate | One-to-Many | CASCADE |
| Asset Audit Logs | Asset | AssetAuditLog | One-to-Many | CASCADE |
| Asset Documents | Asset | AssetDocument | One-to-Many | CASCADE |
| Asset Issues | Asset | AssetIssue | One-to-Many | CASCADE |

---

## Performance Considerations

### 1. **Indexing Strategy**
```sql
-- Primary Keys (Auto-indexed)
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_organization_slug ON organizations(slug);
CREATE INDEX idx_asset_organization_site ON assets(organizationId, siteId);
CREATE INDEX idx_site_organization ON sites(organizationId);
```

### 2. **Query Optimization**
```
- Use pagination for large datasets
- Eager load related entities to avoid N+1 queries
- Create database views for frequently joined data
- Archive old audit logs periodically
```

### 3. **Caching Strategy**
```
- Cache organization/site data in Redis
- Cache global attributes (locations, categories, etc.)
- TTL: 1 hour for most data
- Invalidate on create/update operations
```

---

## Deployment Architecture

```
┌─────────────────────────────────────┐
│      Load Balancer (Nginx)          │
└──────────────┬──────────────────────┘
               │
       ┌───────┴────────┐
       │                │
       ▼                ▼
┌─────────────┐    ┌─────────────┐
│ NestJS App  │    │ NestJS App  │
│ Instance 1  │    │ Instance 2  │
└─────┬───────┘    └──────┬──────┘
      │                   │
      └───────┬───────────┘
              │
              ▼
      ┌──────────────────┐
      │  PostgreSQL DB   │
      │  (Master-Slave)  │
      └──────────────────┘
              │
      ┌───────┴──────────┐
      │                  │
      ▼                  ▼
   Files            Redis Cache
  Storage           (Session/Cache)
```

---

## Future Enhancements

1. **Real-time Updates** - WebSocket support for live asset status
2. **Advanced Analytics** - Dashboard with trends and insights
3. **Mobile App** - Native iOS/Android applications
4. **Machine Learning** - Predictive maintenance using ML
5. **IoT Integration** - Real-time sensor data integration
6. **Advanced Reporting** - PDF/Excel export with custom reports
7. **2FA/MFA** - Enhanced security with multi-factor authentication
8. **Blockchain** - Immutable audit trail for compliance

---

## Getting Started

### Prerequisites
```
Node.js >= 18
PostgreSQL >= 12
npm or yarn
```

### Installation
```bash
# Clone repository
git clone <repo-url>
cd assetilo_backend

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env

# Run migrations
npm run typeorm migration:run

# Start development server
npm run start:dev
```

### Environment Variables
```
NODE_ENV=development
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=password
DB_NAME=assetilo_db
JWT_SECRET=your_jwt_secret_key
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
```

---

**Last Updated:** January 21, 2026  
**Version:** 1.0.0  
**Framework:** NestJS  
**Database:** PostgreSQL  
**ORM:** TypeORM
