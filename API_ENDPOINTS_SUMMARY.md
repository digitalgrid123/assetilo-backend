# Asset Management System - Complete API Endpoints

## Summary
This document lists all 100+ API endpoints for the Asset Management System organized by module.

---

## 1. AUTHENTICATION (9 endpoints)
- `POST /auth/email` - Email Auth (Signup/Login)
- `POST /auth/verify` - Verify Code
- `POST /auth/google` - Google Authentication
- `POST /auth/resend-code` - Resend Verification Code
- `PUT /auth/user/update` - Update User Profile
- `POST /auth/logout` - Logout
- `POST /auth/refresh` - Refresh Token
- `POST /auth/complete-welcome` - Complete Welcome
- `POST /auth/complete-onboarding` - Complete Onboarding

---

## 2. ORGANIZATIONS (9 endpoints)
- `POST /organizations` - Create Organization
- `GET /organizations/my-organizations` - Get My Organizations
- `GET /organizations/check-slug` - Check Slug Availability
- `GET /organizations/slug/:slug` - Get Organization By Slug
- `GET /organizations/:id` - Get Organization Details
- `PUT /organizations/:id` - Update Organization
- `GET /organizations/:id/members` - Get Organization Members
- `DELETE /organizations/:id/members/:memberId` - Remove Organization Member
- `POST /organizations/:id/members/:memberId/resend-invite` - Resend Member Invite

---

## 3. SITES (11 endpoints)
- `POST /organizations/:organizationId/sites` - Create Site
- `GET /organizations/:organizationId/sites` - Get Sites
- `GET /organizations/:organizationId/sites/:siteId` - Get Site Details
- `PUT /organizations/:organizationId/sites/:siteId` - Update Site
- `DELETE /organizations/:organizationId/sites/:siteId` - Delete Site
- `POST /organizations/:organizationId/sites/:siteId/invite` - Invite Users to Site
- `GET /organizations/:organizationId/sites/:siteId/members` - Get Site Members
- `DELETE /organizations/:organizationId/sites/:siteId/members/:memberId` - Remove Site Member
- `POST /organizations/:organizationId/sites/:siteId/members/:memberId/resend-invite` - Resend Site Member Invite
- `PUT /organizations/:organizationId/sites/:siteId/members/:memberId/role` - Update Member Role
- `PUT /organizations/:organizationId/sites/:siteId/members/:memberId/status` - Update Member Status

---

## 4. INVITATIONS (5 endpoints)
- `GET /invite/:token` - Get Invitation Details
- `GET /invite/:token/verify` - Verify Invitation For User
- `POST /invite/:token/accept` - Accept Invitation
- `POST /invite/:token/reject` - Reject Invitation
- `GET /invite/:siteId/my-role` - Get My Site Role

---

## 5. ASSETS - CRUD (5 endpoints)
- `POST /organizations/:organizationId/sites/:siteId/assets` - Create Asset
- `GET /organizations/:organizationId/sites/:siteId/assets` - Get Assets
- `GET /organizations/:organizationId/sites/:siteId/assets/:assetId` - Get Asset Details
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId` - Update Asset
- `DELETE /organizations/:organizationId/sites/:siteId/assets/:assetId` - Delete Asset

---

## 6. ASSETS - MAINTENANCE (3 endpoints)
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/maintenance` - Update Maintenance Information
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/maintenance-schedule` - Update Maintenance Schedule
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/failure-probability` - Update Failure Probability

---

## 7. ASSETS - QUICK UPDATES (6 endpoints)
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/health` - Update Asset Health
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/compliance-status` - Update Compliance Status
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/criticality` - Update Criticality
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/asset-state` - Update Asset State
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/assigned-to` - Update Assigned To
- `PUT /organizations/:organizationId/sites/:siteId/assets/:assetId/maintained-by` - Update Maintained By

---

## 8. ASSET UPDATES (4 endpoints)
- `POST /organizations/:organizationId/sites/:siteId/assets/:assetId/updates` - Create Asset Update
- `GET /organizations/:organizationId/sites/:siteId/assets/:assetId/updates` - Get Asset Updates
- `DELETE /organizations/:organizationId/sites/:siteId/assets/:assetId/updates/:updateId` - Delete Asset Update
- `GET /organizations/:organizationId/sites/:siteId/assets/updates/all` - Get All Asset Updates

---

## 9. ASSET DOCUMENTS (3 endpoints)
- `POST /organizations/:organizationId/sites/:siteId/assets/:assetId/documents` - Create Asset Document
- `GET /organizations/:organizationId/sites/:siteId/assets/:assetId/documents` - Get Asset Documents
- `DELETE /organizations/:organizationId/sites/:siteId/assets/:assetId/documents/:documentId` - Delete Asset Document

---

## 10. ASSET ISSUES (5 endpoints)
- `POST /organizations/:organizationId/sites/:siteId/assets/issues` - Create Asset Issue
- `GET /organizations/:organizationId/sites/:siteId/assets/issues` - Get Asset Issues
- `GET /organizations/:organizationId/sites/:siteId/assets/issues/:issueId` - Get Asset Issue Details
- `PUT /organizations/:organizationId/sites/:siteId/assets/issues/:issueId` - Update Asset Issue
- `DELETE /organizations/:organizationId/sites/:siteId/assets/issues/:issueId` - Delete Asset Issue

---

## 11. ASSET AUDIT LOGS (2 endpoints)
- `GET /organizations/:organizationId/sites/:siteId/assets/:assetId/audit-logs` - Get Asset Audit Logs
- `GET /organizations/:organizationId/sites/:siteId/assets/audit-logs/all` - Get All Audit Logs

---

## 12. GLOBAL ATTRIBUTES - LOCATIONS (4 endpoints)
- `POST /organizations/:organizationId/attributes/locations` - Create Location
- `GET /organizations/:organizationId/attributes/locations/site/:siteId` - Get Locations
- `PUT /organizations/:organizationId/attributes/locations/:locationId/site/:siteId` - Update Location
- `DELETE /organizations/:organizationId/attributes/locations/:locationId/site/:siteId` - Delete Location

---

## 13. GLOBAL ATTRIBUTES - COMPLIANCE STATUSES (4 endpoints)
- `POST /organizations/:organizationId/attributes/compliance-statuses` - Create Compliance Status
- `GET /organizations/:organizationId/attributes/compliance-statuses/site/:siteId` - Get Compliance Statuses
- `PUT /organizations/:organizationId/attributes/compliance-statuses/:statusId/site/:siteId` - Update Compliance Status
- `DELETE /organizations/:organizationId/attributes/compliance-statuses/:statusId/site/:siteId` - Delete Compliance Status

---

## 14. GLOBAL ATTRIBUTES - HEALTH STATUSES (4 endpoints)
- `POST /organizations/:organizationId/attributes/health-statuses` - Create Health Status
- `GET /organizations/:organizationId/attributes/health-statuses/site/:siteId` - Get Health Statuses
- `PUT /organizations/:organizationId/attributes/health-statuses/:statusId/site/:siteId` - Update Health Status
- `DELETE /organizations/:organizationId/attributes/health-statuses/:statusId/site/:siteId` - Delete Health Status

---

## 15. GLOBAL ATTRIBUTES - ASSET STATES (4 endpoints)
- `POST /organizations/:organizationId/attributes/asset-states` - Create Asset State
- `GET /organizations/:organizationId/attributes/asset-states/site/:siteId` - Get Asset States
- `PUT /organizations/:organizationId/attributes/asset-states/:stateId/site/:siteId` - Update Asset State
- `DELETE /organizations/:organizationId/attributes/asset-states/:stateId/site/:siteId` - Delete Asset State

---

## 16. GLOBAL ATTRIBUTES - CRITICALITIES (4 endpoints)
- `POST /organizations/:organizationId/attributes/criticalities` - Create Criticality
- `GET /organizations/:organizationId/attributes/criticalities/site/:siteId` - Get Criticalities
- `PUT /organizations/:organizationId/attributes/criticalities/:criticalityId/site/:siteId` - Update Criticality
- `DELETE /organizations/:organizationId/attributes/criticalities/:criticalityId/site/:siteId` - Delete Criticality

---

## 17. GLOBAL ATTRIBUTES - CATEGORIES (4 endpoints)
- `POST /organizations/:organizationId/attributes/categories` - Create Category
- `GET /organizations/:organizationId/attributes/categories/site/:siteId` - Get Categories
- `PUT /organizations/:organizationId/attributes/categories/:categoryId/site/:siteId` - Update Category
- `DELETE /organizations/:organizationId/attributes/categories/:categoryId/site/:siteId` - Delete Category

---

## 18. GLOBAL ATTRIBUTES - DEPARTMENTS (4 endpoints)
- `POST /organizations/:organizationId/attributes/departments` - Create Department
- `GET /organizations/:organizationId/attributes/departments/site/:siteId` - Get Departments
- `PUT /organizations/:organizationId/attributes/departments/:departmentId/site/:siteId` - Update Department
- `DELETE /organizations/:organizationId/attributes/departments/:departmentId/site/:siteId` - Delete Department

---

## 19. PEOPLE (12 endpoints)
- `GET /organizations/:organizationId/sites/:siteId/people` - Get People List
- `GET /organizations/:organizationId/sites/:siteId/people/:personId` - Get Person Details
- `GET /organizations/:organizationId/sites/:siteId/people/:personId/assets` - Get Person Assets
- `GET /organizations/:organizationId/sites/:siteId/people/:personId/tasks` - Get Person Tasks
- `POST /organizations/:organizationId/sites/:siteId/people/:personId/tasks` - Create Task
- `PUT /organizations/:organizationId/sites/:siteId/people/:personId/tasks/:taskId` - Update Task
- `POST /organizations/:organizationId/sites/:siteId/people/:personId/tasks/:taskId/complete` - Complete Task
- `GET /organizations/:organizationId/sites/:siteId/people/:personId/activity-logs` - Get Activity Logs
- `GET /organizations/:organizationId/sites/:siteId/people/:personId/notes` - Get Person Notes
- `POST /organizations/:organizationId/sites/:siteId/people/:personId/notes` - Create Person Note
- `PUT /organizations/:organizationId/sites/:siteId/people/:personId/notes/:noteId` - Update Person Note
- `DELETE /organizations/:organizationId/sites/:siteId/people/:personId/notes/:noteId` - Delete Person Note

---

## 20. DEPARTMENTS (7 endpoints)
- `GET /departments` - Get All Departments
- `GET /departments/:departmentId` - Get Department Details
- `GET /departments/:departmentId/assets` - Get Department Assets
- `GET /departments/:departmentId/assets/:assetId/audit-logs` - Get Asset Audit Logs
- `GET /departments/:departmentId/assets/:assetId/issues` - Get Asset Issues
- `GET /departments/:departmentId/audit-logs` - Get Department Audit Logs
- `GET /departments/:departmentId/issues` - Get Department Issues

---

## 21. LOCATION (3 endpoints)
- `GET /location/countries` - Get Countries
- `GET /location/states` - Get States (requires countryCode query param)
- `GET /location/cities` - Get Cities (requires countryCode and stateCode query params)

---

## 22. FILE UPLOADS (4 endpoints)
- `POST /upload/image` - Upload Image (General)
- `POST /upload/organization-logo` - Upload Organization Logo
- `POST /upload/asset-image` - Upload Asset Image
- `POST /upload/issue-images` - Upload Issue Images (Multiple)

---

## TOTAL ENDPOINTS: 113+

### Authentication: Required for most endpoints (marked with JwtAuthGuard)
- Headers: `Authorization: Bearer {accessToken}`

### Base URL:
- Default: `http://localhost:3000/api`

### Variables in assetilo.json:
- `baseUrl` - API Base URL
- `accessToken` - JWT Access Token
- `organizationId` - Organization ID
- `siteId` - Site ID
- `assetId` - Asset ID
- And other resource IDs

---

## Usage in Postman

1. Import the `assetilo.json` file into Postman
2. Set up the collection variables (especially `baseUrl` and `accessToken`)
3. Use the organized endpoints grouped by module
4. All request bodies have sample data ready to use
5. Responses are automatically captured for use in subsequent requests

---

**Last Updated:** January 21, 2026
**API Version:** 1.0.0
**Backend Framework:** NestJS
