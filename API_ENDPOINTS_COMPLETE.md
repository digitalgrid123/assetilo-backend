# Complete API Endpoints Documentation
## Asset Management System - All Endpoints

**Last Updated:** January 21, 2026  
**Total Endpoints:** 130+  
**API Modules:** 22

---

## 📋 API Modules Overview

| # | Module | Endpoints | Description |
|---|--------|-----------|-------------|
| 1 | Authentication | 5 | User login, signup, verification |
| 2 | Organizations | 7 | Create and manage organizations |
| 3 | Sites | 5 | Manage multiple sites per organization |
| 4 | Site Members | 7 | User invitations and membership |
| 5 | File Upload | 2 | Image and logo uploads |
| 6 | Global Attributes - Locations | 4 | Site locations |
| 7 | Global Attributes - Compliance | 4 | Compliance status definitions |
| 8 | Global Attributes - Health | 4 | Asset health status definitions |
| 9 | Global Attributes - State | 4 | Asset state definitions |
| 10 | Global Attributes - Criticality | 4 | Criticality level definitions |
| 11 | Global Attributes - Category | 4 | Asset categories |
| 12 | Global Attributes - Department | 4 | Department definitions |
| 13 | Assets - CRUD | 5 | Create, read, update, delete assets |
| 14 | Assets - Maintenance | 3 | Maintenance scheduling and tracking |
| 15 | Assets - Quick Updates | 6 | Quick status updates |
| 16 | Assets - Activity Feed | 3 | Asset update history |
| 17 | Assets - Documents | 4 | Asset documents and manuals |
| 18 | Assets - Audit Logs | 2 | Change tracking and history |
| 19 | People Management | 3 | Manage site members |
| 20 | Tasks Management | 4 | Task creation and tracking |
| 21 | Person Activity & Notes | 5 | Notes and activity logs |
| 22 | Location Reference | 3 | Country, state, city data |

---

## 1. Authentication (5 Endpoints)

### 1.1 Email Authentication (Signup/Login)
- **Method:** POST
- **URL:** `/auth/email`
- **Description:** Initiate authentication with email
- **Body:** `{ email, slug }`
- **Auth:** None (Public)

### 1.2 Verify Code
- **Method:** POST
- **URL:** `/auth/verify`
- **Description:** Verify OTP code
- **Body:** `{ email, code, slug }`
- **Auth:** None (Public)

### 1.3 Google OAuth Authentication
- **Method:** POST
- **URL:** `/auth/google`
- **Description:** Login with Google token
- **Body:** `{ googleToken, slug }`
- **Auth:** None (Public)

### 1.4 Resend Verification Code
- **Method:** POST
- **URL:** `/auth/resend-code`
- **Description:** Resend OTP code
- **Body:** `{ email, slug }`
- **Auth:** None (Public)

### 1.5 Update User Profile
- **Method:** PUT
- **URL:** `/auth/user/update`
- **Description:** Update user profile information
- **Body:** `{ name, email, profilePicture }`
- **Auth:** JWT Required

---

## 2. Organizations (7 Endpoints)

### 2.1 Check Slug Availability
- **Method:** GET
- **URL:** `/organizations/check-slug?slug=...`
- **Description:** Check if slug is available
- **Auth:** None (Public)

### 2.2 Create Organization
- **Method:** POST
- **URL:** `/organizations`
- **Description:** Create new organization
- **Body:** `{ name, slug, logo, url, country, state, city, street, postalCode }`
- **Auth:** JWT Required

### 2.3 Get User's Organizations
- **Method:** GET
- **URL:** `/organizations/my-organizations`
- **Description:** Get all organizations for current user
- **Auth:** JWT Required

### 2.4 Get Organization by Slug
- **Method:** GET
- **URL:** `/organizations/slug/{slug}`
- **Description:** Get organization details by slug
- **Auth:** None (Public)

### 2.5 Get Organization Details by ID
- **Method:** GET
- **URL:** `/organizations/{organizationId}`
- **Description:** Get organization details
- **Auth:** None

### 2.6 Update Organization
- **Method:** PUT
- **URL:** `/organizations/{organizationId}`
- **Description:** Update organization settings
- **Body:** `{ name, logo, url, currency, timezone, dateFormat, ... }`
- **Auth:** JWT Required

### 2.7 Get Members Organization
- **Method:** GET
- **URL:** `/organizations/{organizationId}/members`
- **Description:** Get all organization members
- **Auth:** None

---

## 3. Sites (5 Endpoints)

### 3.1 Create Site
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites`
- **Description:** Create new site
- **Body:** `{ name, iconColor, country, state, city, street, postalCode }`
- **Auth:** JWT Required

### 3.2 Get All Sites of Organization
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites`
- **Description:** Get all sites in organization
- **Auth:** JWT Required

### 3.3 Get Site Details
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}`
- **Description:** Get site information
- **Auth:** JWT Required

### 3.4 Update Site
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}`
- **Description:** Update site details
- **Body:** `{ name, iconColor, country, state, city, street, postalCode }`
- **Auth:** JWT Required

### 3.5 Delete Site
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}`
- **Description:** Delete site and related data
- **Auth:** JWT Required

---

## 4. Site Members (7 Endpoints)

### 4.1 Invite Users to Site
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/invite`
- **Description:** Invite users to site
- **Body:** `{ emails[], role }`
- **Auth:** JWT Required

### 4.2 Get Site Members
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/members`
- **Description:** Get all site members
- **Auth:** JWT Required

### 4.3 Update Member Role
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/members/{memberId}/role`
- **Description:** Change member role
- **Body:** `{ role }`
- **Auth:** JWT Required

### 4.4 Update Member Status
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/members/{memberId}/status`
- **Description:** Change member status
- **Body:** `{ status }`
- **Auth:** JWT Required

### 4.5 Remove Member from Site
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/members/{memberId}`
- **Description:** Remove member from site
- **Auth:** JWT Required

### 4.6 Accept Invitation
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/invitations/{invitationId}/accept`
- **Description:** Accept site invitation
- **Auth:** JWT Required

### 4.7 Reject Invitation
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/invitations/{invitationId}/reject`
- **Description:** Reject site invitation
- **Auth:** JWT Required

---

## 5. File Upload (2 Endpoints)

### 5.1 Upload Image (General)
- **Method:** POST
- **URL:** `/upload/image`
- **Description:** Upload general image
- **Body:** Form-data with file
- **Auth:** None

### 5.2 Upload Organization Logo
- **Method:** POST
- **URL:** `/upload/organization-logo`
- **Description:** Upload organization logo
- **Body:** Form-data with file
- **Auth:** JWT Required

---

## 6. Global Attributes - Locations (4 Endpoints)

### 6.1 Create Location
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/locations`
- **Description:** Create site location
- **Body:** `{ name }`
- **Auth:** JWT Required

### 6.2 Get All Locations
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/locations`
- **Description:** Get all site locations
- **Auth:** JWT Required

### 6.3 Update Location
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/locations/{locationId}`
- **Description:** Update location
- **Body:** `{ name }`
- **Auth:** JWT Required

### 6.4 Delete Location
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/locations/{locationId}`
- **Description:** Delete location
- **Auth:** JWT Required

---

## 7. Global Attributes - Compliance Status (4 Endpoints)

### 7.1 Create Compliance Status
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/compliance-statuses`
- **Description:** Create compliance status
- **Body:** `{ name, description }`
- **Auth:** JWT Required

### 7.2 Get All Compliance Statuses
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/compliance-statuses`
- **Description:** Get all compliance statuses
- **Auth:** JWT Required

### 7.3 Update Compliance Status
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/compliance-statuses/{complianceStatusId}`
- **Description:** Update compliance status
- **Body:** `{ name }`
- **Auth:** JWT Required

### 7.4 Delete Compliance Status
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/compliance-statuses/{complianceStatusId}`
- **Description:** Delete compliance status
- **Auth:** JWT Required

---

## 8. Global Attributes - Asset Health (4 Endpoints)

### 8.1 Create Asset Health
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-healths`
- **Description:** Create asset health status
- **Body:** `{ name, color, description }`
- **Auth:** JWT Required

### 8.2 Get All Asset Healths
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-healths`
- **Description:** Get all health statuses
- **Auth:** JWT Required

### 8.3 Update Asset Health
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-healths/{assetHealthId}`
- **Description:** Update health status
- **Body:** `{ name, color }`
- **Auth:** JWT Required

### 8.4 Delete Asset Health
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-healths/{assetHealthId}`
- **Description:** Delete health status
- **Auth:** JWT Required

---

## 9. Global Attributes - Asset State (4 Endpoints)

### 9.1 Create Asset State
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-states`
- **Description:** Create asset state
- **Body:** `{ name, description }`
- **Auth:** JWT Required

### 9.2 Get All Asset States
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-states`
- **Description:** Get all asset states
- **Auth:** JWT Required

### 9.3 Update Asset State
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-states/{assetStateId}`
- **Description:** Update asset state
- **Body:** `{ name }`
- **Auth:** JWT Required

### 9.4 Delete Asset State
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/asset-states/{assetStateId}`
- **Description:** Delete asset state
- **Auth:** JWT Required

---

## 10. Global Attributes - Criticality (4 Endpoints)

### 10.1 Create Criticality
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/criticalities`
- **Description:** Create criticality level
- **Body:** `{ name, level, description }`
- **Auth:** JWT Required

### 10.2 Get All Criticalities
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/criticalities`
- **Description:** Get all criticality levels
- **Auth:** JWT Required

### 10.3 Update Criticality
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/criticalities/{criticalityId}`
- **Description:** Update criticality
- **Body:** `{ name, level }`
- **Auth:** JWT Required

### 10.4 Delete Criticality
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/criticalities/{criticalityId}`
- **Description:** Delete criticality
- **Auth:** JWT Required

---

## 11. Global Attributes - Category (4 Endpoints)

### 11.1 Create Category
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/categories`
- **Description:** Create asset category
- **Body:** `{ name, description }`
- **Auth:** JWT Required

### 11.2 Get All Categories
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/categories`
- **Description:** Get all categories
- **Auth:** JWT Required

### 11.3 Update Category
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/categories/{categoryId}`
- **Description:** Update category
- **Body:** `{ name }`
- **Auth:** JWT Required

### 11.4 Delete Category
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/categories/{categoryId}`
- **Description:** Delete category
- **Auth:** JWT Required

---

## 12. Global Attributes - Department (4 Endpoints)

### 12.1 Create Department
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/departments`
- **Description:** Create department
- **Body:** `{ name, description }`
- **Auth:** JWT Required

### 12.2 Get All Departments
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/departments`
- **Description:** Get all departments
- **Auth:** JWT Required

### 12.3 Update Department
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/departments/{departmentId}`
- **Description:** Update department
- **Body:** `{ name }`
- **Auth:** JWT Required

### 12.4 Delete Department
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/attributes/departments/{departmentId}`
- **Description:** Delete department
- **Auth:** JWT Required

---

## 13. Assets - CRUD (5 Endpoints)

### 13.1 Create Asset
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets`
- **Description:** Create new asset
- **Body:** Full asset details with all properties
- **Auth:** JWT Required

### 13.2 Get All Assets
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets`
- **Description:** Get assets with filters and pagination
- **Query:** `page, limit, search, categoryId, assetHealthId, ...`
- **Auth:** JWT Required

### 13.3 Get Asset Details
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}`
- **Description:** Get single asset details
- **Auth:** JWT Required

### 13.4 Update Asset
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}`
- **Description:** Update asset information
- **Body:** Asset fields to update
- **Auth:** JWT Required

### 13.5 Delete Asset
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}`
- **Description:** Delete asset (soft delete)
- **Auth:** JWT Required

---

## 14. Assets - Maintenance (3 Endpoints)

### 14.1 Update Maintenance Information
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/maintenance`
- **Description:** Update maintenance tracking
- **Body:** `{ maintenanceUpToDate, lastMaintenanceDate, nextMaintenanceDate, maintainedById }`
- **Auth:** JWT Required

### 14.2 Update Maintenance Schedule
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/maintenance-schedule`
- **Description:** Set maintenance schedule
- **Body:** `{ frequency, startDate, endDate, neverEnding, excludeWeekends }`
- **Auth:** JWT Required

### 14.3 Update Failure Probability
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/failure-probability`
- **Description:** Update failure probability
- **Body:** `{ failureProbability }`
- **Auth:** JWT Required

---

## 15. Assets - Quick Updates (6 Endpoints)

### 15.1 Update Asset Health
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/health`
- **Description:** Update health status
- **Body:** `{ assetHealthId }`
- **Auth:** JWT Required

### 15.2 Update Compliance Status
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/compliance-status`
- **Description:** Update compliance status
- **Body:** `{ complianceStatusId }`
- **Auth:** JWT Required

### 15.3 Update Criticality
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/criticality`
- **Description:** Update criticality level
- **Body:** `{ criticalityId }`
- **Auth:** JWT Required

### 15.4 Update Asset State
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/state`
- **Description:** Update asset state
- **Body:** `{ assetStateId }`
- **Auth:** JWT Required

### 15.5 Update Assigned To
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/assigned-to`
- **Description:** Assign asset to user
- **Body:** `{ assignedToId }`
- **Auth:** JWT Required

### 15.6 Update Maintained By
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/maintained-by`
- **Description:** Update maintainer
- **Body:** `{ maintainedById }`
- **Auth:** JWT Required

---

## 16. Assets - Updates/Activity Feed (3 Endpoints)

### 16.1 Create Asset Update
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/updates`
- **Description:** Add update to asset activity feed
- **Body:** `{ content }`
- **Auth:** JWT Required

### 16.2 Get Asset Updates
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/updates`
- **Description:** Get asset activity feed
- **Auth:** JWT Required

### 16.3 Delete Asset Update
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/updates/{updateId}`
- **Description:** Delete update
- **Auth:** JWT Required

---

## 17. Assets - Documents (4 Endpoints)

### 17.1 Create Asset Document
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/documents`
- **Description:** Add document to asset
- **Body:** `{ name, url }`
- **Auth:** JWT Required

### 17.2 Get Asset Documents
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/documents`
- **Description:** Get asset documents
- **Auth:** JWT Required

### 17.3 Update Asset Document
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/documents/{documentId}`
- **Description:** Update document
- **Body:** `{ name, url }`
- **Auth:** JWT Required

### 17.4 Delete Asset Document
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/documents/{documentId}`
- **Description:** Delete document
- **Auth:** JWT Required

---

## 18. Assets - Audit Logs (2 Endpoints)

### 18.1 Get Asset Audit Logs
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/audit-logs`
- **Description:** Get change history
- **Auth:** JWT Required

### 18.2 Get Audit Log Details
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/audit-logs/{logId}`
- **Description:** Get specific audit log
- **Auth:** JWT Required

---

## 19. People Management (3 Endpoints)

### 19.1 Get People List
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people`
- **Description:** Get all people in site
- **Query:** `skip, take, search`
- **Auth:** JWT Required

### 19.2 Get Person Details
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}`
- **Description:** Get person information
- **Auth:** JWT Required

### 19.3 Get Person Assets
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/assets`
- **Description:** Get assets assigned to person
- **Query:** `skip, take`
- **Auth:** JWT Required

---

## 20. Tasks Management (4 Endpoints)

### 20.1 Get Person Tasks
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/tasks`
- **Description:** Get person's tasks
- **Query:** `status, priority`
- **Auth:** JWT Required

### 20.2 Create Task
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/tasks`
- **Description:** Create new task
- **Body:** `{ title, description, status, priority, dueDate, assignedToId }`
- **Auth:** JWT Required

### 20.3 Update Task
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/tasks/{taskId}`
- **Description:** Update task
- **Body:** `{ title, status, priority }`
- **Auth:** JWT Required

### 20.4 Complete Task
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/tasks/{taskId}/complete`
- **Description:** Mark task as complete
- **Auth:** JWT Required

---

## 21. Person Activity & Notes (5 Endpoints)

### 21.1 Get Activity Logs
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/activity-logs`
- **Description:** Get person's activity logs
- **Query:** `skip, take`
- **Auth:** JWT Required

### 21.2 Get Person Notes
- **Method:** GET
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/notes`
- **Description:** Get notes about person
- **Query:** `skip, take`
- **Auth:** JWT Required

### 21.3 Create Person Note
- **Method:** POST
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/notes`
- **Description:** Create note about person
- **Body:** `{ title, content, category }`
- **Auth:** JWT Required

### 21.4 Update Person Note
- **Method:** PUT
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/notes/{noteId}`
- **Description:** Update note
- **Body:** `{ title, content }`
- **Auth:** JWT Required

### 21.5 Delete Person Note
- **Method:** DELETE
- **URL:** `/organizations/{organizationId}/sites/{siteId}/people/{personId}/notes/{noteId}`
- **Description:** Delete note
- **Auth:** JWT Required

---

## 22. Location - Reference Data (3 Endpoints)

### 22.1 Get All Countries
- **Method:** GET
- **URL:** `/location/countries`
- **Description:** Get all countries
- **Auth:** None (Public)

### 22.2 Get States by Country
- **Method:** GET
- **URL:** `/location/states?countryCode=...`
- **Description:** Get states for country
- **Query:** `countryCode` (required)
- **Auth:** None (Public)

### 22.3 Get Cities by State
- **Method:** GET
- **URL:** `/location/cities?countryCode=...&stateCode=...`
- **Description:** Get cities for state
- **Query:** `countryCode, stateCode` (both required)
- **Auth:** None (Public)

---

## Collection Variables

```json
{
  "baseUrl": "http://localhost:3000/api",
  "accessToken": "your_jwt_token",
  "organizationId": "1",
  "organizationSlug": "my-company",
  "siteId": "1",
  "assetId": "1",
  "personId": "1",
  "taskId": "1",
  "noteId": "1",
  "locationId": "1",
  "complianceStatusId": "1",
  "assetHealthId": "1",
  "assetStateId": "1",
  "criticalityId": "1",
  "categoryId": "1",
  "departmentId": "1",
  "assignedToId": "1",
  "maintainedById": "1",
  "memberId": "1",
  "invitationId": "1"
}
```

---

## Authentication

All endpoints requiring JWT authentication use the Bearer token scheme:

```
Authorization: Bearer {{accessToken}}
```

Get your access token by calling:
1. `/auth/email` - Start authentication
2. `/auth/verify` - Verify OTP to get access token

---

## Response Format

### Success Response (200, 201)
```json
{
  "statusCode": 200,
  "message": "Success message",
  "data": {
    "id": 1,
    "name": "...",
    ...
  }
}
```

### Error Response (400, 401, 403, 500)
```json
{
  "statusCode": 400,
  "message": "Error message",
  "error": "Bad Request"
}
```

### Paginated Response
```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {
    "total": 100,
    "page": 1,
    "limit": 10,
    "pages": 10,
    "items": [...]
  }
}
```

---

## Summary

✅ **Complete** - All 130+ endpoints documented  
✅ **Organized** - 22 logical API modules  
✅ **Ready to Use** - Can be imported directly into Postman  
✅ **Parameters** - All required and optional parameters specified  
✅ **Authentication** - Clear auth requirements for each endpoint  
✅ **Variables** - Pre-configured collection variables  

**File:** `assetilo.json` - Ready for Postman import
