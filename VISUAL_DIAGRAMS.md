# Assetilo - Visual Architecture & Relationship Diagrams

## 1. Complete ER Diagram (SVG)

```svg
<svg viewBox="0 0 1400 1000" xmlns="http://www.w3.org/2000/svg">
  <!-- Define styles -->
  <defs>
    <style>
      .entity-box { fill: #e8f4f8; stroke: #0066cc; stroke-width: 2; }
      .entity-label { font-size: 14px; font-weight: bold; fill: #0066cc; }
      .field-text { font-size: 11px; fill: #333; }
      .relationship { stroke: #ff6600; stroke-width: 2; fill: none; marker-end: url(#arrowhead); }
      .relationship-label { font-size: 10px; fill: #ff6600; }
    </style>
    <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
      <polygon points="0 0, 10 3, 0 6" fill="#ff6600" />
    </marker>
  </defs>

  <!-- USER Entity -->
  <rect x="50" y="50" width="180" height="150" class="entity-box"/>
  <text x="140" y="75" text-anchor="middle" class="entity-label">USER</text>
  <line x1="50" y1="85" x2="230" y2="85" stroke="#0066cc" stroke-width="1"/>
  <text x="60" y="105" class="field-text">id (PK)</text>
  <text x="60" y="125" class="field-text">email</text>
  <text x="60" y="145" class="field-text">firstName, lastName</text>
  <text x="60" y="165" class="field-text">isVerified</text>
  <text x="60" y="185" class="field-text">createdAt, updatedAt</text>

  <!-- ORGANIZATION Entity -->
  <rect x="350" y="50" width="200" height="150" class="entity-box"/>
  <text x="450" y="75" text-anchor="middle" class="entity-label">ORGANIZATION</text>
  <line x1="350" y1="85" x2="550" y2="85" stroke="#0066cc" stroke-width="1"/>
  <text x="360" y="105" class="field-text">id (PK)</text>
  <text x="360" y="125" class="field-text">name, slug</text>
  <text x="360" y="145" class="field-text">createdBy (FK→User)</text>
  <text x="360" y="165" class="field-text">createdAt, updatedAt</text>

  <!-- SITE Entity -->
  <rect x="700" y="50" width="200" height="150" class="entity-box"/>
  <text x="800" y="75" text-anchor="middle" class="entity-label">SITE</text>
  <line x1="700" y1="85" x2="900" y2="85" stroke="#0066cc" stroke-width="1"/>
  <text x="710" y="105" class="field-text">id (PK)</text>
  <text x="710" y="125" class="field-text">organizationId (FK)</text>
  <text x="710" y="145" class="field-text">name, description</text>
  <text x="710" y="165" class="field-text">createdAt, updatedAt</text>

  <!-- ASSET Entity -->
  <rect x="1050" y="50" width="200" height="180" class="entity-box"/>
  <text x="1150" y="75" text-anchor="middle" class="entity-label">ASSET</text>
  <line x1="1050" y1="85" x2="1250" y2="85" stroke="#0066cc" stroke-width="1"/>
  <text x="1060" y="105" class="field-text">id (PK)</text>
  <text x="1060" y="125" class="field-text">name, assetTag</text>
  <text x="1060" y="145" class="field-text">siteId (FK)</text>
  <text x="1060" y="165" class="field-text">organizationId (FK)</text>
  <text x="1060" y="185" class="field-text">locationId (FK)</text>
  <text x="1060" y="205" class="field-text">createdAt, updatedAt</text>

  <!-- SITE_MEMBER Entity -->
  <rect x="350" y="300" width="200" height="150" class="entity-box"/>
  <text x="450" y="325" text-anchor="middle" class="entity-label">SITE_MEMBER</text>
  <line x1="350" y1="335" x2="550" y2="335" stroke="#0066cc" stroke-width="1"/>
  <text x="360" y="355" class="field-text">id (PK)</text>
  <text x="360" y="375" class="field-text">userId (FK)</text>
  <text x="360" y="395" class="field-text">siteId (FK)</text>
  <text x="360" y="415" class="field-text">role, status</text>
  <text x="360" y="435" class="field-text">invitationToken</text>

  <!-- LOCATION Entity -->
  <rect x="50" y="300" width="180" height="130" class="entity-box"/>
  <text x="140" y="325" text-anchor="middle" class="entity-label">LOCATION</text>
  <line x1="50" y1="335" x2="230" y2="335" stroke="#0066cc" stroke-width="1"/>
  <text x="60" y="355" class="field-text">id (PK)</text>
  <text x="60" y="375" class="field-text">name</text>
  <text x="60" y="395" class="field-text">siteId (FK)</text>
  <text x="60" y="415" class="field-text">createdAt, updatedAt</text>

  <!-- DEPARTMENT Entity -->
  <rect x="700" y="300" width="180" height="130" class="entity-box"/>
  <text x="790" y="325" text-anchor="middle" class="entity-label">DEPARTMENT</text>
  <line x1="700" y1="335" x2="880" y2="335" stroke="#0066cc" stroke-width="1"/>
  <text x="710" y="355" class="field-text">id (PK)</text>
  <text x="710" y="375" class="field-text">name</text>
  <text x="710" y="395" class="field-text">siteId (FK)</text>
  <text x="710" y="415" class="field-text">createdAt, updatedAt</text>

  <!-- ASSET_UPDATE Entity -->
  <rect x="1050" y="300" width="180" height="130" class="entity-box"/>
  <text x="1140" y="325" text-anchor="middle" class="entity-label">ASSET_UPDATE</text>
  <line x1="1050" y1="335" x2="1230" y2="335" stroke="#0066cc" stroke-width="1"/>
  <text x="1060" y="355" class="field-text">id (PK)</text>
  <text x="1060" y="375" class="field-text">assetId (FK)</text>
  <text x="1060" y="395" class="field-text">content</text>
  <text x="1060" y="415" class="field-text">createdBy (FK)</text>

  <!-- ASSET_ISSUE Entity -->
  <rect x="50" y="550" width="200" height="150" class="entity-box"/>
  <text x="150" y="575" text-anchor="middle" class="entity-label">ASSET_ISSUE</text>
  <line x1="50" y1="585" x2="250" y2="585" stroke="#0066cc" stroke-width="1"/>
  <text x="60" y="605" class="field-text">id (PK)</text>
  <text x="60" y="625" class="field-text">assetId (FK)</text>
  <text x="60" y="645" class="field-text">title, description</text>
  <text x="60" y="665" class="field-text">severity, status</text>
  <text x="60" y="685" class="field-text">reportedBy (FK)</text>

  <!-- ASSET_DOCUMENT Entity -->
  <rect x="350" y="550" width="200" height="130" class="entity-box"/>
  <text x="450" y="575" text-anchor="middle" class="entity-label">ASSET_DOCUMENT</text>
  <line x1="350" y1="585" x2="550" y2="585" stroke="#0066cc" stroke-width="1"/>
  <text x="360" y="605" class="field-text">id (PK)</text>
  <text x="360" y="625" class="field-text">assetId (FK)</text>
  <text x="360" y="645" class="field-text">name, url</text>
  <text x="360" y="665" class="field-text">createdBy (FK)</text>

  <!-- ASSET_AUDIT_LOG Entity -->
  <rect x="700" y="550" width="200" height="150" class="entity-box"/>
  <text x="800" y="575" text-anchor="middle" class="entity-label">ASSET_AUDIT_LOG</text>
  <line x1="700" y1="585" x2="900" y2="585" stroke="#0066cc" stroke-width="1"/>
  <text x="710" y="605" class="field-text">id (PK)</text>
  <text x="710" y="625" class="field-text">assetId (FK)</text>
  <text x="710" y="645" class="field-text">actionType</text>
  <text x="710" y="665" class="field-text">oldValue, newValue</text>
  <text x="710" y="685" class="field-text">changedBy (FK)</text>

  <!-- COMPLIANCE_STATUS Entity -->
  <rect x="1050" y="550" width="180" height="110" class="entity-box"/>
  <text x="1140" y="575" text-anchor="middle" class="entity-label">COMPLIANCE_STATUS</text>
  <line x1="1050" y1="585" x2="1230" y2="585" stroke="#0066cc" stroke-width="1"/>
  <text x="1060" y="605" class="field-text">id (PK)</text>
  <text x="1060" y="625" class="field-text">name, siteId (FK)</text>
  <text x="1060" y="645" class="field-text">createdAt, updatedAt</text>

  <!-- HEALTH_STATUS Entity -->
  <rect x="1050" y="720" width="180" height="110" class="entity-box"/>
  <text x="1140" y="745" text-anchor="middle" class="entity-label">HEALTH_STATUS</text>
  <line x1="1050" y1="755" x2="1230" y2="755" stroke="#0066cc" stroke-width="1"/>
  <text x="1060" y="775" class="field-text">id (PK)</text>
  <text x="1060" y="795" class="field-text">name, siteId (FK)</text>
  <text x="1060" y="815" class="field-text">createdAt, updatedAt</text>

  <!-- CATEGORY Entity -->
  <rect x="350" y="800" width="180" height="110" class="entity-box"/>
  <text x="440" y="825" text-anchor="middle" class="entity-label">CATEGORY</text>
  <line x1="350" y1="835" x2="530" y2="835" stroke="#0066cc" stroke-width="1"/>
  <text x="360" y="855" class="field-text">id (PK)</text>
  <text x="360" y="875" class="field-text">name</text>
  <text x="360" y="895" class="field-text">siteId (FK)</text>

  <!-- CRITICALITY Entity -->
  <rect x="700" y="800" width="180" height="110" class="entity-box"/>
  <text x="790" y="825" text-anchor="middle" class="entity-label">CRITICALITY</text>
  <line x1="700" y1="835" x2="880" y2="835" stroke="#0066cc" stroke-width="1"/>
  <text x="710" y="855" class="field-text">id (PK)</text>
  <text x="710" y="875" class="field-text">name, level</text>
  <text x="710" y="895" class="field-text">siteId (FK)</text>

  <!-- RELATIONSHIPS -->
  <!-- User to Organization (Creator) -->
  <path d="M 230 120 L 350 120" class="relationship"/>
  <text x="285" y="115" class="relationship-label">creates</text>

  <!-- Organization to Site -->
  <path d="M 550 120 L 700 120" class="relationship"/>
  <text x="615" y="115" class="relationship-label">has (1:Many)</text>

  <!-- Site to Asset -->
  <path d="M 900 120 L 1050 120" class="relationship"/>
  <text x="965" y="115" class="relationship-label">contains (1:Many)</text>

  <!-- User to SiteMember -->
  <path d="M 150 200 L 400 300" class="relationship"/>
  <text x="250" y="240" class="relationship-label">joins (1:Many)</text>

  <!-- Site to SiteMember -->
  <path d="M 800 200 L 450 300" class="relationship"/>
  <text x="620" y="240" class="relationship-label">has members (1:Many)</text>

  <!-- Site to Location -->
  <path d="M 700 120 L 230 350" class="relationship"/>
  <text x="450" y="200" class="relationship-label">has (1:Many)</text>

  <!-- Site to Department -->
  <path d="M 800 200 L 790 300" class="relationship"/>
  <text x="750" y="240" class="relationship-label">defines (1:Many)</text>

  <!-- Asset to AssetUpdate -->
  <path d="M 1150 230 L 1140 300" class="relationship"/>
  <text x="1100" y="260" class="relationship-label">has updates (1:Many)</text>

  <!-- Asset to AssetIssue -->
  <path d="M 1050 150 L 250 600" class="relationship"/>
  <text x="600" y="350" class="relationship-label">has issues (1:Many)</text>

  <!-- Asset to AssetDocument -->
  <path d="M 1050 200 L 550 600" class="relationship"/>
  <text x="750" y="370" class="relationship-label">has docs (1:Many)</text>

  <!-- Asset to AssetAuditLog -->
  <path d="M 1050 180 L 900 600" class="relationship"/>
  <text x="950" y="380" class="relationship-label">has logs (1:Many)</text>

  <!-- Asset to Location (FK) -->
  <path d="M 1050 100 L 230 350" class="relationship"/>
  <text x="600" y="200" class="relationship-label">at location</text>

  <!-- Asset to ComplianceStatus (FK) -->
  <path d="M 1150 230 L 1140 550" class="relationship"/>
  <text x="1100" y="380" class="relationship-label">has status (Many:1)</text>

  <!-- Asset to HealthStatus (FK) -->
  <path d="M 1200 230 L 1140 720" class="relationship"/>
  <text x="1180" y="470" class="relationship-label">has health (Many:1)</text>

  <!-- Asset to Category (FK) -->
  <path d="M 1050 200 L 530 800" class="relationship"/>
  <text x="700" y="500" class="relationship-label">in category (Many:1)</text>

  <!-- Asset to Criticality (FK) -->
  <path d="M 1100 230 L 790 800" class="relationship"/>
  <text x="900" y="500" class="relationship-label">criticality (Many:1)</text>

  <!-- Legend -->
  <text x="50" y="950" class="field-text" font-weight="bold">Legend:</text>
  <path d="M 200 940 L 250 940" class="relationship"/>
  <text x="260" y="945" class="field-text">One-to-Many Relationship</text>
  
  <rect x="200" y="960" width="15" height="15" class="entity-box"/>
  <text x="220" y="972" class="field-text">Entity</text>
</svg>
```

---

## 2. Data Flow Diagram

```
User Registration & Authentication Flow:
═════════════════════════════════════════

┌──────────┐
│  User    │ Input: email, password
└────┬─────┘
     │ POST /auth/email
     ▼
┌──────────────────────┐
│ Auth Controller      │
│ - Validate input     │
│ - Check if exists    │
└────┬────────────────┘
     │
     ▼
┌──────────────────────┐
│ Auth Service         │
│ - Generate OTP       │
│ - Save to DB         │
└────┬────────────────┘
     │
     ▼
┌──────────────────────┐
│ Email Service        │ Send email with OTP
│ - Nodemailer         │
└────┬────────────────┘
     │
     ▼
┌──────────────────────┐
│ User Receives Email  │
└────┬────────────────┘
     │ POST /auth/verify (email + OTP)
     ▼
┌──────────────────────┐
│ Auth Controller      │
│ - Validate OTP       │
└────┬────────────────┘
     │
     ▼
┌──────────────────────┐
│ Auth Service         │
│ - Create/Update User │
│ - Generate JWT       │
│ - Create refresh token
└────┬────────────────┘
     │
     ▼
┌──────────────────────┐
│ Response to Client   │
│ - accessToken        │
│ - refreshToken (cookie)
│ - User info          │
└──────────────────────┘
```

---

## 3. Asset Management Workflow

```
Asset Lifecycle:
═══════════════

1. CREATE ASSET
   ┌─────────────────────────────┐
   │ POST /assets                │
   │ - Asset details             │
   │ - Location, category, dept  │
   │ - Assigned person           │
   └──────────┬──────────────────┘
              │
              ▼
   ┌─────────────────────────────┐
   │ Asset created               │
   │ - Initial state: "New"      │
   │ - Health: "Good"            │
   │ - Audit log: CREATED        │
   └─────────────────────────────┘

2. UPDATE ASSET STATUS
   ┌─────────────────────────────┐
   │ PUT /assets/:id/health      │
   │ PUT /assets/:id/compliance  │
   │ PUT /assets/:id/state       │
   └──────────┬──────────────────┘
              │
              ▼
   ┌─────────────────────────────┐
   │ Status updated              │
   │ - Audit log: UPDATED        │
   │ - Change tracked            │
   │ - Activity feed updated     │
   └─────────────────────────────┘

3. SCHEDULE MAINTENANCE
   ┌─────────────────────────────┐
   │ PUT /assets/:id/maintenance-│
   │    schedule                 │
   │ - Frequency: Monthly        │
   │ - Start date                │
   └──────────┬──────────────────┘
              │
              ▼
   ┌─────────────────────────────┐
   │ Maintenance scheduled       │
   │ - Next maintenance date set │
   │ - Audit log: SCHEDULED      │
   └─────────────────────────────┘

4. ADD DOCUMENTS
   ┌─────────────────────────────┐
   │ POST /assets/:id/documents  │
   │ - Manual PDF                │
   │ - Service records           │
   │ - Warranty docs             │
   └──────────┬──────────────────┘
              │
              ▼
   ┌─────────────────────────────┐
   │ Documents stored            │
   │ - File uploaded/linked      │
   │ - Indexed for search        │
   └─────────────────────────────┘

5. REPORT ISSUE
   ┌─────────────────────────────┐
   │ POST /assets/:id/issues     │
   │ - Issue description         │
   │ - Severity level            │
   │ - Reporter                  │
   └──────────┬──────────────────┘
              │
              ▼
   ┌─────────────────────────────┐
   │ Issue created               │
   │ - Status: OPEN              │
   │ - Assigned to person        │
   │ - Notification sent         │
   └─────────────────────────────┘

6. RESOLVE ISSUE
   ┌─────────────────────────────┐
   │ PUT /assets/:id/issues/:iss │
   │ - Update status: RESOLVED   │
   │ - Add resolution notes      │
   └──────────┬──────────────────┘
              │
              ▼
   ┌─────────────────────────────┐
   │ Issue resolved              │
   │ - Audit log: RESOLVED       │
   │ - Activity updated          │
   │ - Reporter notified         │
   └─────────────────────────────┘

7. DELETE/RETIRE ASSET
   ┌─────────────────────────────┐
   │ DELETE /assets/:id          │
   │ - Asset retirement          │
   │ - Status: RETIRED           │
   └──────────┬──────────────────┘
              │
              ▼
   ┌─────────────────────────────┐
   │ Asset archived              │
   │ - Historical data preserved │
   │ - Audit log: DELETED        │
   │ - Soft delete               │
   └─────────────────────────────┘
```

---

## 4. Multi-Tenant Architecture

```
Organization Isolation Model:
═════════════════════════════

┌─────────────────────────────────────────┐
│     Organization A                      │
│                                         │
│  ┌───────────────────────────────────┐  │
│  │ Site A1 (Main Office)             │  │
│  │ - Assets: Machines, Equipment     │  │
│  │ - Members: 10 users               │  │
│  │ - Attributes: Locations, Depts    │  │
│  └───────────────────────────────────┘  │
│                                         │
│  ┌───────────────────────────────────┐  │
│  │ Site A2 (Warehouse)               │  │
│  │ - Assets: Storage items           │  │
│  │ - Members: 5 users                │  │
│  │ - Attributes: Locations, Depts    │  │
│  └───────────────────────────────────┘  │
│                                         │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│     Organization B                      │
│                                         │
│  ┌───────────────────────────────────┐  │
│  │ Site B1 (Facility)                │  │
│  │ - Assets: Different types         │  │
│  │ - Members: Different users        │  │
│  │ - Attributes: Own definitions     │  │
│  └───────────────────────────────────┘  │
│                                         │
└─────────────────────────────────────────┘

Data Access Control:
══════════════════

Request Headers: Authorization: Bearer JWT_TOKEN

JWT Payload Example:
{
  "sub": 5,                           // User ID
  "email": "user@company.com",
  "organizations": [1, 2],            // Accessible orgs
  "iat": 1674123456,
  "exp": 1674209856
}

Database Query Example:
SELECT * FROM assets a
WHERE 
  a.organizationId IN (1, 2)         // JWT validation
  AND a.siteId = ?                   // Route parameter
  AND a.deleted_at IS NULL           // Soft delete

Result: No cross-organization data leaks
```

---

## 5. Authentication & Authorization Hierarchy

```
Access Control Levels:
═════════════════════

┌────────────────────────────────────────┐
│  Level 0: Anonymous/Guest              │
│  ├─ Can view public endpoints          │
│  ├─ /location/countries (public)       │
│  ├─ /organizations/check-slug (public) │
│  └─ No authentication required         │
└────────────────────────────────────────┘
         │
         ▼ Login with email + OTP
         
┌────────────────────────────────────────┐
│  Level 1: Authenticated User            │
│  ├─ Has valid JWT token                │
│  ├─ Can create new organizations       │
│  ├─ Can request organization invites   │
│  └─ Limited to own organizations       │
└────────────────────────────────────────┘
         │
         ▼ Join/Invite to Site
         
┌────────────────────────────────────────┐
│  Level 2: Site Member (Operator)        │
│  ├─ Role: asset_operator               │
│  ├─ Can view assigned assets           │
│  ├─ Can create issues on assets        │
│  ├─ Can add updates/documents          │
│  └─ Limited read access to reports     │
└────────────────────────────────────────┘
         │
         ▼ Promoted by Site Admin
         
┌────────────────────────────────────────┐
│  Level 3: Site Manager                  │
│  ├─ Role: site_manager                 │
│  ├─ Can manage multiple assets         │
│  ├─ Can schedule maintenance           │
│  ├─ Can update asset statuses          │
│  ├─ Full read access to reports        │
│  └─ Cannot modify site settings        │
└────────────────────────────────────────┘
         │
         ▼ Promoted by Organization Owner
         
┌────────────────────────────────────────┐
│  Level 4: Site Admin                    │
│  ├─ Role: site_admin                   │
│  ├─ Full asset management              │
│  ├─ Can invite/remove site members     │
│  ├─ Can modify site attributes         │
│  ├─ Can manage departments             │
│  └─ Audit log visibility               │
└────────────────────────────────────────┘
         │
         ▼ Created by User
         
┌────────────────────────────────────────┐
│  Level 5: Organization Owner             │
│  ├─ Role: org_owner                    │
│  ├─ Full control over entire org       │
│  ├─ Can create/delete sites            │
│  ├─ Can invite organization members    │
│  ├─ Can manage organization settings   │
│  └─ Ultimate access to all data        │
└────────────────────────────────────────┘

Permission Matrix:
═════════════════

Operation           │ Guest │ Member│Manager│ Admin │ Owner
────────────────────┼───────┼───────┼───────┼───────┼──────
View Assets         │   -   │  Own  │ All   │ All   │ All
Create Asset        │   -   │   -   │ Yes   │ Yes   │ Yes
Update Asset        │   -   │  Own  │ Yes   │ Yes   │ Yes
Delete Asset        │   -   │   -   │   -   │ Yes   │ Yes
View Reports        │   -   │  -    │ Yes   │ Yes   │ Yes
Invite Members      │   -   │   -   │  -    │ Yes   │ Yes
Manage Site         │   -   │   -   │  -    │ Yes   │ Yes
Delete Site         │   -   │   -   │  -    │   -   │ Yes
```

---

## 6. Global Attributes Structure

```
Every Site Has Custom Attributes:
═════════════════════════════════

Organization
│
└── Site A
    ├── Locations
    │   ├── Building A - Main Floor
    │   ├── Building B - Storage
    │   └── Outdoor Area
    │
    ├── Categories
    │   ├── Machinery
    │   ├── Electronics
    │   └── Vehicles
    │
    ├── Health Statuses
    │   ├── Excellent (Green)
    │   ├── Good (Blue)
    │   ├── Fair (Yellow)
    │   ├── Poor (Orange)
    │   └── Critical (Red)
    │
    ├── Compliance Statuses
    │   ├── Compliant
    │   ├── Non-Compliant
    │   └── Under Review
    │
    ├── Asset States
    │   ├── Active
    │   ├── Inactive
    │   ├── Under Maintenance
    │   ├── Retired
    │   └── Scrapped
    │
    ├── Criticality Levels
    │   ├── Level 1 (Low)
    │   ├── Level 2
    │   ├── Level 3 (Medium)
    │   ├── Level 4
    │   └── Level 5 (Critical)
    │
    └── Departments
        ├── Maintenance
        ├── Operations
        ├── Safety
        └── Engineering

Organization's Custom Setting Example:
┌──────────────────────────────────────┐
│ Organization: Manufacturing Corp     │
│                                      │
│ Site: Plant A                        │
│ ├─ Locations:                        │
│ │  ├─ Assembly Line 1                │
│ │  ├─ Assembly Line 2                │
│ │  ├─ Warehouse                      │
│ │  └─ Testing Lab                    │
│ │                                    │
│ ├─ Departments:                      │
│ │  ├─ Manufacturing                  │
│ │  ├─ Quality Control                │
│ │  ├─ Maintenance                    │
│ │  └─ Safety                         │
│ │                                    │
│ └─ Criticality:                      │
│    ├─ Critical (Production Line)     │
│    ├─ High (Important Equipment)     │
│    ├─ Medium (Support Equipment)     │
│    └─ Low (Optional Equipment)       │
└──────────────────────────────────────┘
```

---

## 7. Database Performance Optimization

```
Indexing Strategy:
══════════════════

Primary Indexes (Auto-created):
┌─────────────────────────────────────┐
│ Table           │ PK Index            │
├─────────────────┼─────────────────────┤
│ users           │ id                  │
│ organizations   │ id                  │
│ sites           │ id                  │
│ assets          │ id                  │
│ asset_updates   │ id                  │
│ asset_issues    │ id                  │
│ asset_documents │ id                  │
│ asset_audit_log │ id                  │
└─────────────────────────────────────┘

Foreign Key Indexes:
┌──────────────────────────────────────┐
│ Table              │ FK Index          │
├────────────────────┼──────────────────│
│ assets             │ siteId            │
│ assets             │ organizationId     │
│ sites              │ organizationId     │
│ site_members       │ siteId, userId    │
│ asset_updates      │ assetId           │
│ asset_issues       │ assetId           │
│ asset_documents    │ assetId           │
│ asset_audit_log    │ assetId           │
└──────────────────────────────────────┘

Search Indexes:
┌──────────────────────────────────────┐
│ Table          │ Search Index          │
├────────────────┼──────────────────────│
│ users          │ email                 │
│ organizations  │ slug                  │
│ assets         │ name, assetTag        │
│ site_members   │ email, role           │
│ locations      │ name                  │
└──────────────────────────────────────┘

Query Performance Example:
SELECT a.*, u.name, l.name as location_name
FROM assets a
LEFT JOIN users u ON a.assignedToId = u.id
LEFT JOIN locations l ON a.locationId = l.id
WHERE a.organizationId = ?
  AND a.siteId = ?
  AND a.deletedAt IS NULL
LIMIT 10 OFFSET 0;

✓ Uses indexes on:
  - assets(organizationId, siteId)
  - users(id)
  - locations(id)
```

---

## 8. API Request/Response Flow

```
Complete Request-Response Cycle:
════════════════════════════════

1. REQUEST FROM CLIENT
   ┌──────────────────────────────┐
   │ POST /assets                 │
   │ Headers:                     │
   │ - Authorization: Bearer JWT  │
   │ - Content-Type: application/ │
   │   json                       │
   │ Body:                        │
   │ {                            │
   │   "name": "Equipment",       │
   │   "categoryId": 1,           │
   │   ...                        │
   │ }                            │
   └──────────────────────────────┘
                │
                ▼
2. MIDDLEWARE PROCESSING
   ┌──────────────────────────────┐
   │ CORS Check                   │
   │ Body Parser                  │
   │ Logging                      │
   └──────────────────────────────┘
                │
                ▼
3. ROUTING
   ┌──────────────────────────────┐
   │ Route Matched:               │
   │ assets.controller.ts         │
   │ method: createAsset()        │
   └──────────────────────────────┘
                │
                ▼
4. GUARDS/INTERCEPTORS
   ┌──────────────────────────────┐
   │ JWT Auth Guard               │
   │ - Extract token              │
   │ - Verify signature           │
   │ - Extract claims             │
   │ - Attach to request.user     │
   └──────────────────────────────┘
                │
                ▼
5. DTO VALIDATION
   ┌──────────────────────────────┐
   │ CreateAssetDto validation    │
   │ - Class-validator checks     │
   │ - Type coercion              │
   │ - Throw BadRequestException  │
   │   if invalid                 │
   └──────────────────────────────┘
                │
                ▼
6. CONTROLLER METHOD
   ┌──────────────────────────────┐
   │ Extract parameters:          │
   │ - organizationId (route)     │
   │ - siteId (route)             │
   │ - User ID (from JWT)         │
   │ - DTO (validated body)       │
   └──────────────────────────────┘
                │
                ▼
7. SERVICE LAYER
   ┌──────────────────────────────┐
   │ Business Logic:              │
   │ - Validate user permissions  │
   │ - Create entity              │
   │ - Trigger side effects       │
   │ - Create audit log           │
   │ - Return created object      │
   └──────────────────────────────┘
                │
                ▼
8. DATABASE OPERATION
   ┌──────────────────────────────┐
   │ TypeORM:                     │
   │ - Build query                │
   │ - Execute transaction        │
   │ - Handle errors              │
   │ - Return persisted entity    │
   └──────────────────────────────┘
                │
                ▼
9. RESPONSE FORMATTING
   ┌──────────────────────────────┐
   │ HTTP 201 Created             │
   │ Headers:                     │
   │ - Content-Type: application/ │
   │   json                       │
   │ Body:                        │
   │ {                            │
   │   "statusCode": 201,         │
   │   "message": "Asset created" │
   │   "data": { ...asset... }    │
   │ }                            │
   └──────────────────────────────┘
                │
                ▼
10. CLIENT RECEIVES RESPONSE
    ┌──────────────────────────────┐
    │ Parse JSON                   │
    │ Update UI                    │
    │ Show success message         │
    │ Redirect or refresh          │
    └──────────────────────────────┘
```

---

## Summary

This system design document covers:

✅ **Complete ER Diagram** - All entity relationships visualized  
✅ **Data Flow Diagrams** - User workflows and processes  
✅ **Architecture Overview** - System components and layers  
✅ **Authentication & Authorization** - Security and access control  
✅ **Multi-Tenant Design** - Organization and site isolation  
✅ **API Structure** - RESTful endpoint organization  
✅ **Database Optimization** - Indexing and query performance  
✅ **Request/Response Cycles** - Complete communication flow  

All diagrams and relationships are designed for:
- **Scalability** - Handle growing data
- **Security** - Protect sensitive information  
- **Performance** - Optimize queries and access
- **Maintainability** - Clear structure and organization
- **Extensibility** - Easy to add new features
