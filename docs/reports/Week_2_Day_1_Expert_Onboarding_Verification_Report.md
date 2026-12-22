# Week 2 – Day 1: Expert Onboarding & Verification – Verification Report

---

## 1. Project Information

| Field | Details |
|---|---|
| **Project Name** | RPM — Multi-Category Services & Expertise Booking Platform (`Rpm DHealth` workspace) |
| **Milestone** | Week 2 – Day 1: Expert Onboarding & Verification Analysis |
| **Day and Iteration** | Week 2 – Day 1 (Final Corrected Verification — Additional Evidence Pass) |
| **Verification Date** | 22 December 2026 |
| **Technology Stack** | **Mobile:** React Native 0.88 + Expo SDK 58 + TypeScript (`apps/customer-app`, `apps/expertise-app`) <br> **Web:** React + TypeScript/JS + Vite 8 + Tailwind CSS (`apps/admin-panel`, `apps/booking-website`) <br> **Backends:** Node.js v24 Dual-Sync REST API (`backend/server.mjs`, `:8080` — active for all 4 frontends) & Java 21 + Spring Boot 3.4.2 + Spring Security + JPA (`backend/spring-boot`, `:8085` — parallel, not yet wired to frontends) <br> **Database:** PostgreSQL 16.16 (`rpm_dscheduling`) + local `backend/db.json` snapshot |

---

## 2. Objective

The objective of **Week 2 – Day 1: Expert Onboarding & Verification Analysis** is to conduct an evidence-based audit of the Expert Onboarding and Admin Verification workflow across all four applications, both backend implementations, and PostgreSQL 16. This corrected final report clearly separates **Code Inspection**, **Frontend Inspection**, **Database Inspection**, and **Runtime API Testing**, removes any unsupported claims, and documents confirmed security and architectural defects without modifying source code or database schemas.

---

## 3. Verification Activities

1. **Backend Architecture Audit (Code + Database Inspection):** Inspected all 4 frontend `apiClient` modules, `backend/server.mjs`, `backend/pgSync.mjs`, and `backend/spring-boot/` to determine active routing, shared database usage, and whether any sync exists between Node `rpm_*` tables and Spring Boot JPA tables.
2. **Expert Registration Audit (Frontend + Code Inspection):** Verified registration screens, fields, validations, password hashing, duplicate handling, document uploads, and database write paths.
3. **Admin Verification Audit (Frontend + Code Inspection):** Verified Admin queue UI, PDF/photo viewer, Approve/Request Correction/Reject actions, audit logging, and error handling.
4. **PostgreSQL 16 Schema & Metadata Audit (Database Inspection):** Executed read-only `\d`, `information_schema.table_constraints`, and row-count queries on `public.users`, `public.providers`, `public.provider_verification_history`, `public.rpm_providers`, and `public.rpm_activity_logs`; compared `ProviderEntity.java` column-by-column against `public.providers`.
5. **Security Re-Audit (Code Inspection + Runtime API Testing):** Re-examined role self-assignment, duplicate email overwrite, unauthenticated `/api/v1/state`, unauthenticated `/documents` uploads, and RBAC enforcement on `/verify` and `/status`.
6. **Non-Mutating Runtime API Testing (Runtime API Testing):** Executed live HTTP probes against both `:8080` (Node) and `:8085` (Spring Boot) without creating or modifying production records. *(Full queries and raw HTTP evidence are recorded in `docs/reports/Week_2_Day_1_Additional_Verification_Evidence.md`.)*

---

## 4. Verification Results

| # | Verification Activity | Method | Actual Findings | Evidence | Status |
|---|---|---|---|---|---|
| 1 | **Dual-Backend Architecture & Routing** | Code Inspection + Database Inspection | All 4 frontends target `:8080` (`server.mjs`), which syncs to `backend/db.json` and PostgreSQL `rpm_*` tables (`rpm_providers`, `rpm_activity_logs`). Spring Boot (`:8085`) connects to the same `rpm_dscheduling` DB but uses separate JPA tables (`users`, `providers`, `activity_logs`). **No synchronization mechanism exists between `rpm_*` and Spring Boot tables.** | `apps/*/src/services/apiClient.*` (all `:8080`), `backend/pgSync.mjs`, `application.yml`, `psql` row counts | **Verified** |
| 2 | **Expert Registration UI & Fields** | Frontend Inspection | Registration screen captures Full Name, Email, Password + Confirm, Category, dynamic Area of Expertise (`GET /api/v1/public/expertise`), Experience Years, Educational Qualification (Degree, Institution, Graduation Year, Registration No.), Live Photo, Govt ID, Education Certificate, optional License, and custom docs. | `apps/expertise-app/src/screens/ExpertiseAuth.tsx` (lines 1–520) | **Verified** |
| 3 | **Document & Live Photo Upload Flow** | Frontend Inspection + Code Inspection | Captures camera/gallery JPEG as Base64 data URI and reads PDF/image bytes via `expo-file-system/legacy` `readAsStringAsync(..., { encoding: 'base64' })`. Submitted via `POST /api/v1/auth/register` and `PATCH /api/v1/providers/:id/documents`. | `ExpertiseAuth.tsx` (`readLocalUriAsDataUrl`, `buildVerificationPayload`), `backend/server.mjs` (lines 1411–1432) | **Verified** |
| 4 | **Server-Side Input Validation & DTOs** | Code Inspection | Client validates required fields and 6-char password. However, Spring Boot `AuthController.java` uses raw `Map<String, String>` with no DTOs or `@Valid` validation, and `server.mjs` substitutes defaults (`'New Expert'`, `'Verified Degree'`) instead of rejecting missing fields with `400`. | `AuthController.java` (line 28), `backend/server.mjs` (lines 872–908) | **Partially Verified** |
| 5 | **Duplicate Expert Registration Handling** | Code Inspection | **Confirmed defect in both backends:** Spring Boot `AuthController.register` uses `userRepo.findByEmailIgnoreCase(email).orElseGet(UserEntity::new)`, silently **overwriting** an existing user's password and role. Node `server.mjs` does not check for duplicate provider emails on `role === 'PROVIDER'`. | `AuthController.java` (line 34), `backend/server.mjs` (lines 875–948) | **Failed** |
| 6 | **Spring Boot Expert Onboarding (`public.providers`)** | Code Inspection + Database Inspection | `AuthController.register` only persists a `UserEntity` to `public.users`. It never creates a `ProviderEntity` in `public.providers`, never stores documents/qualifications, and returns no `providerId`. Live `public.providers` has `0` rows. | `AuthController.java` (lines 27–47), `psql` row count: `providers = 0`, `users = 0` | **Not Implemented** |
| 7 | **Node Dual-Sync Expert Registration (`rpm_providers`)** | Code Inspection + Database Inspection | `POST /api/v1/auth/register` (`role: PROVIDER`) hashes password (`scrypt`), initializes `verificationStatus: 'Pending'`, writes `db.json`, and syncs to PostgreSQL `rpm_providers` (**7** live rows) and `rpm_activity_logs` (**64** live rows). | `backend/server.mjs` (lines 872–948), `backend/pgSync.mjs`, `psql` live row counts | **Verified** |
| 8 | **PostgreSQL Schema, PKs, FKs & `ProviderEntity` Mapping** | Database Inspection + Code Inspection | Verified PKs and FKs on `public.providers`, `public.provider_verification_history`, `public.rpm_providers`, `public.rpm_services`, `public.rpm_bookings`. **Mismatches:** `ProviderEntity.java` omits `NOT NULL` columns `phone` and `category_id` present in `public.providers`; no `user_id` FK links `providers` to `users`; no JPA entity exists for `provider_verification_history`. | `psql \d users`, `\d providers`, `\d provider_verification_history`, `\d rpm_providers`, `\d rpm_activity_logs`, `ProviderEntity.java` | **Partially Verified** |
| 9 | **Admin Verification Queue & Document Preview** | Frontend Inspection | `ProviderVerificationPage` displays applicant photo, educational qualifications, document gallery, full-size PDF `<iframe>` (via Blob URL) / image lightbox, mandatory reviewer remarks, and Approve / Request Correction / Reject buttons. | `apps/admin-panel/src/pages/UserManagementPages.tsx` (lines 180–440) | **Verified** |
| 10 | **Admin Approve / Reject / Correction Implementation** | Code Inspection | Both `server.mjs` (`PATCH /api/v1/providers/:id/verify`) and `MarketplaceController.java` (`PATCH /api/v1/providers/{id}/verify` → `MarketplaceSyncService.verifyProvider`) update `verificationStatus`, promote `accountStatus` to `Active` on `Approved`, and log an audit entry. **Caveats:** `AdminContext.tsx` silently catches API errors (`.catch(() => {})`) and hardcodes `actor: 'Kavya Sharma'`. | `AdminContext.tsx` (lines 681–711), `server.mjs` (lines 1378–1390), `MarketplaceController.java` (lines 54–64), `MarketplaceSyncService.java` (lines 28–40) | **Partially Verified** |
| 11 | **RBAC Enforcement on Approval — Spring Boot (`:8085`)** | Code Inspection + Runtime API Testing | `MarketplaceController.verifyProvider` enforces `@PreAuthorize("hasAuthority('provider.verify')")`. Live unauthenticated `PATCH http://localhost:8085/api/v1/providers/.../verify` and `GET http://localhost:8085/api/v1/providers` both returned **HTTP `403 Forbidden`**. | `MarketplaceController.java` (lines 48–64), `SecurityConfig.java`, live HTTP `403` runtime probe | **Verified** |
| 12 | **RBAC Enforcement on Approval — Active Node Backend (`:8080`)** | Code Inspection + Runtime API Testing | **CRITICAL FAILURE discovered via Runtime API Testing:** `hasPermission(user, perm)` in `backend/server.mjs` (line 124) contains `if (!user) return true;`. Live unauthenticated `PATCH /api/v1/providers/prv-1/verify` and `PATCH /api/v1/providers/prv-1/status` both returned **HTTP `200 OK`** without any JWT! | `backend/server.mjs` (lines 123–127, 1378–1406), live HTTP `200` runtime probe | **Failed** |
| 13 | **Critical Auth, State & Document Security** | Code Inspection + Runtime API Testing | **Confirmed defects:** (1) Spring Boot `AuthController.register` allows self-assigning `role: "SUPER_ADMIN"` + email overwrite; (2) Live unauthenticated `GET http://localhost:8080/api/v1/state` returned **HTTP `200 OK`** exposing full DB state; (3) `PATCH /api/v1/providers/:id/documents` has **no JWT auth and no ownership check**; (4) Expertise App stores JWT only in memory (not `expo-secure-store`). | `AuthController.java` (lines 31–39), `server.mjs` (lines 1316, 1411–1432), live HTTP `200` on `/api/v1/state` | **Failed** |
| 14 | **Expert Status Reflection in Expertise App** | Frontend Inspection | `ExpertiseAppShell.tsx` polls `GET /api/v1/state` (plus manual Sync), showing a pending/rejected warning banner while `verificationStatus !== 'Approved'` and updating `Profile → Verification Status & Documents`. | `apps/expertise-app/src/screens/ExpertiseAppShell.tsx` (lines 113–140, 462–470) | **Verified** |
| 15 | **Mutating Runtime E2E Tests & Automated Test Suite** | File System Audit + Read-Only Policy | `0` automated unit/integration test files exist in backend or frontend. Mutating runtime API tests (new registration, duplicate registration, invalid payloads, live admin approval/rejection, document ownership write test) were **not executed** to preserve database integrity under read-only Day 1 rules. | Workspace search (`0` test specs); Day 1 non-destructive testing constraint | **Not Tested** |

---

## 5. End-to-End Workflow Verification

| Stage | Active Node Path (`:8080` → `rpm_*`) | Spring Boot JPA Path (`:8085` → `public.providers`) |
|---|---|---|
| **1. Expert Registration** | **Verified (Frontend + Code Inspection):** `ExpertiseAuth.tsx` posts credentials, qualifications, live photo, and Base64 PDF/image docs to `POST /api/v1/auth/register`. Live write test **Not Tested** (read-only rule). | **Partially Verified (Code Inspection):** `AuthController.register` saves only `UserEntity`; does not store provider details or documents. |
| **2. Backend Request Processing** | **Verified (Code Inspection):** `server.mjs` hashes password (`scrypt`), sets `verificationStatus: 'Pending'`, creates Admin notification & audit log. Missing duplicate-email guard (**Failed**). | **Not Implemented:** No `ProviderEntity` creation, no DTO `@Valid` validation, and critical role-escalation/overwrite bug (**Failed**). |
| **3. Database Storage** | **Verified (Database Inspection):** Live PostgreSQL `rpm_providers` has **7** rows and `rpm_activity_logs` has **64** rows; full Base64 docs stored in `rpm_state_snapshot` (`JSONB`) and `backend/db.json`. | **Not Implemented (Database Inspection):** `public.users`, `public.providers`, `public.provider_verification_history`, and `public.activity_logs` all contain **0** rows. |
| **4. Admin Review** | **Verified (Frontend Inspection + Runtime `200` on `/state`):** `ProviderVerificationPage` renders photo, qualification summary, and PDF/image lightbox. | **Verified (Runtime `403` unauth):** `GET /api/v1/providers` properly enforces Admin RBAC, though Admin Panel is not yet pointed to `:8085`. |
| **5. Approval or Rejection** | **Failed (Runtime API Testing):** Endpoint logic exists (`PATCH /api/v1/providers/:id/verify`), **but unauthenticated requests return HTTP `200` due to `hasPermission` fallback (`if (!user) return true;`)**. | **Verified RBAC / Not Tested Mutation:** Unauthenticated `PATCH /api/v1/providers/{id}/verify` returned **HTTP `403`**. Authenticated approval mutation **Not Tested** (0 rows in `public.providers`). |
| **6. Verification Status Update** | **Verified (Frontend + Code Inspection):** Updates `rpm_providers.verification_status` & `db.json`; `ExpertiseAppShell.tsx` reads updated status via `GET /api/v1/state`. | **Not Tested:** `MarketplaceSyncService.verifyProvider` updates `providers.verification_status`, does not write to `provider_verification_history`, and Expertise App does not call `:8085`. |

---

## 6. Issues Identified

### Critical Security Defects
1. **[CRITICAL] Node RBAC Bypass (`backend/server.mjs:123-124`):** `hasPermission(user, perm)` returns `true` when `!user`, allowing unauthenticated callers to approve/reject or suspend any provider via `PATCH /api/v1/providers/:id/verify` and `/status` (confirmed live: HTTP `200`).
2. **[CRITICAL] Spring Boot Role Escalation & Account Overwrite (`AuthController.java:31-39`):** Unauthenticated callers can self-register as `SUPER_ADMIN` and overwrite any existing user's password/role by supplying their email.
3. **[HIGH] Unauthenticated Full-State Exposure (`backend/server.mjs:1316`):** `GET /api/v1/state` has no JWT guard and returns HTTP `200` with full database contents including verification documents and user metadata (confirmed live: HTTP `200`).
4. **[HIGH] Unauthenticated Document Overwrite / IDOR (`backend/server.mjs:1411-1432`):** `PATCH /api/v1/providers/:id/documents` checks neither JWT authentication nor provider ownership.

### Functional, API & Schema Defects
5. **[HIGH] Incomplete Spring Boot Onboarding (`AuthController.java`, `MarketplaceController.java`):** No `ProviderEntity` creation on registration; missing `/providers/{id}/documents`, `/providers/{id}/status`, and `/public/expertise` endpoints; zero sync between `rpm_*` tables and `public.providers`.
6. **[HIGH] `ProviderEntity.java` ↔ `public.providers` Schema Mismatch:** `public.providers` requires `NOT NULL` columns `phone` and `category_id` which are absent from `ProviderEntity.java`; no `user_id` FK links `providers` to `users`; `provider_verification_history` has no JPA entity.
7. **[MEDIUM] Duplicate Provider Email Allowed (`backend/server.mjs:875`):** `PROVIDER` registration creates duplicate records on existing email.
8. **[MEDIUM] Silent Frontend Error Swallowing & Hardcoded Actor (`ExpertiseAuth.tsx:480`, `AdminContext.tsx:693`):** Failed API calls are silently swallowed; `AdminContext` hardcodes `actor: 'Kavya Sharma'` and date `'09 Dec 2026'` in local verification history.
9. **[MEDIUM] In-Memory Expert JWT (`apps/expertise-app/src/services/apiClient.ts`):** JWT is not persisted in `expo-secure-store`.
10. **[MEDIUM] Zero Automated Tests:** No JUnit/MockMvc or frontend tests exist.

---

## 7. Recommendations

*(Recommendations only — no application source code, backend configuration, or database schema was modified.)*

1. **Remove Permissive Auth Fallback in Node (`server.mjs`):** Change `if (!user) return true;` in `hasPermission` to `if (!user) return false;` immediately; require Admin/Provider JWT on `GET /api/v1/state` (or replace with role-scoped endpoints); require JWT + ownership (`authUser.providerId === id`) on `PATCH /api/v1/providers/:id/documents`.
2. **Harden Spring Boot `AuthController.register`:** Restrict self-registration to `CUSTOMER` and `PROVIDER` only, return `409 Conflict` if email already exists, and introduce `@Valid` request DTOs.
3. **Complete Spring Boot Provider Onboarding & Schema Alignment:** Add `user_id` FK on `providers`, map `phone` and `category_id` in `ProviderEntity`, add `ProviderVerificationHistoryEntity`, persist `UserEntity` + `ProviderEntity` in one `@Transactional` service call, and implement `/documents`, `/status`, and `/public/expertise`.
4. **Decide Single Authoritative Backend:** Consolidate onto Spring Boot (`:8080`) once missing endpoints are built, rather than maintaining disconnected `rpm_*` and JPA tables.
5. **Fix Frontend Error Handling & Secure Storage:** Surface API errors in `ExpertiseAuth.tsx` and `AdminContext.tsx`, use the authenticated `AdminSession.name` and live date for audit entries, and add `expo-secure-store` to the Expertise App.
6. **Build Automated Test Suite:** Add Spring Boot `@WebMvcTest` / `@SpringBootTest` tests covering all 9 scenarios in `docs/reports/Week_2_Day_1_Additional_Verification_Evidence.md`.

---

## 8. Overall Verification Summary

| Metric | Count | Percentage |
|---|---:|---:|
| **Total checks performed** | **15** | **100.0%** |
| **Verified checks** | **7** | **46.7%** |
| **Partially verified checks** | **3** | **20.0%** |
| **Failed checks** | **3** | **20.0%** |
| **Not implemented checks** | **1** | **6.7%** |
| **Not tested checks** | **1** | **6.7%** |

---

## 9. Conclusion

The **Expert Onboarding and Verification** UI flows in the Expertise App and Admin Panel are implemented, and the Node dual-sync backend (`:8080`) actively persists expert profiles to PostgreSQL `rpm_providers` (**7** live rows). However, **runtime verification uncovered a critical RBAC bypass in the active Node backend** (`hasPermission` returns `true` when unauthenticated, causing `PATCH /api/v1/providers/:id/verify` to return HTTP `200` without a JWT), alongside unauthenticated `/api/v1/state` (`200`) and `/documents` endpoints. Meanwhile, **Spring Boot (`:8085`) properly enforces RBAC (`403` unauth on `/providers` and `/verify`)**, but lacks `ProviderEntity` onboarding, has `AuthController` role-escalation/overwrite defects, and has `0` rows in `public.providers`.

**Readiness Verdict:** **Not ready for production integration testing** until the 3 failed security/duplicate checks and the Spring Boot onboarding/schema gaps are resolved in Week 2 – Day 2.
