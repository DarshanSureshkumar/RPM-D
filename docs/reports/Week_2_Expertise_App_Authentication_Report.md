# Week 2 – Expertise App Authentication Implementation & Verification Report

**Date:** 23 December 2026  
**Scope:** Expertise App (`apps/expertise-app`), Shared REST API (`backend/server.mjs`), and PostgreSQL 16 Sync (`backend/pgSync.mjs`)  
**Restrictions Observed:** Customer App, Booking Website, and Admin Panel were not modified. Existing UI and onboarding workflows were preserved.

---

## 1. Existing Implementation Findings

| Area | Pre-Existing State | Gaps Identified | Status |
| :--- | :--- | :--- | :--- |
| **Expertise App Login & Register UI** (`apps/expertise-app/src/screens/ExpertiseAuth.tsx`) | Login and multi-step Registration UI existed with email, password, confirm password, category, expertise area, qualification, and document upload. | Frontend client worked, but `App.tsx` only cleared React state on logout without clearing `expertJwt` or revoking the backend token. | Partially Verified |
| **Expert Registration API** (`POST /api/v1/auth/register` in `backend/server.mjs`) | Created `prv-*` provider records with `verificationStatus: 'Pending'` and `accountStatus: 'Pending'`. | Did not check duplicate expert emails, did not validate required `name`/`email`/`password` fields, silently downgraded `ADMIN`/`SUPER_ADMIN` role requests to `CUSTOMER` instead of rejecting with `403`, and returned `passwordHash` inside `provider`. | Failed (Fixed) |
| **Expert Login API** (`POST /api/v1/auth/login` in `backend/server.mjs`) | Issued HS256 JWTs for `PROVIDER`. | `if (prov && prov.passwordHash && body.password && ...)` skipped password verification when `password` was empty; fell back to `db.providers[0]` when `email` was empty; seeded providers lacked `passwordHash`. | Failed (Fixed) |
| **Logout & Token Revocation** (`apps/expertise-app/App.tsx`, `apiClient.ts`, `backend/server.mjs`) | `App.tsx` only ran `setSession(null)`. | No `/api/v1/auth/logout` endpoint, no server-side token revocation list, and `apiClient.ts` retained `expertJwt` in memory after logout. | Not Implemented (Fixed) |
| **RBAC on Expert APIs** (`backend/server.mjs`) | `/api/v1/providers/:id/documents` enforced JWT + owner/admin check. | `POST /api/v1/services` and `PATCH /api/v1/providers/:id/availability` did not require JWT authentication or `PROVIDER` role/ownership. | Failed (Fixed) |
| **PostgreSQL Storage** (`backend/pgSync.mjs`) | `rpm_providers` synced `id`, `name`, `email`, `verification_status`, `account_status`. | `rpm_providers` lacked `password_hash` and `role` columns. | Partially Verified (Fixed) |

---

## 2. Changes Made

1. **`backend/server.mjs`**
   - Added salted scrypt password hashing (`hashPasswordScrypt`) and timing-safe verification (`verifyPassword`, preserving backward compatibility with legacy SHA-256 hashes for existing admin/customer accounts).
   - Added `revokedTokens` set checked inside `verifyJwt(token)` and implemented `POST /api/v1/auth/logout` to revoke active Bearer tokens.
   - Hardened `POST /api/v1/auth/register`:
     - Explicitly rejects administrative role self-assignment (`ADMIN`, `SUPER_ADMIN`, etc.) with `403 Forbidden`.
     - Normalises `EXPERT` / `PROVIDER` to `PROVIDER`.
     - Enforces non-empty `name`, valid `email` format, and `password` ≥ 6 characters (`400 Bad Request`).
     - Enforces duplicate email prevention across `db.providers` (`409 Conflict`).
     - Stores `passwordHash` using `hashPasswordScrypt`, sets `role: 'PROVIDER'`, `verificationStatus: 'Pending'`, `accountStatus: 'Pending'`, and strips `passwordHash` from the JSON response.
   - Hardened `POST /api/v1/auth/login` for `PROVIDER` / `EXPERT`:
     - Requires non-empty `email` and `password` (`400 Bad Request`).
     - Removes fallback to `db.providers[0]`; rejects unknown emails or mismatched passwords with `401 Unauthorized`.
     - Returns `role: 'PROVIDER'`, `roleLabel: 'Expert'`, `providerId`, `verificationStatus`, `accountStatus`, and `permissions`.
   - Updated `GET /api/v1/auth/me` to return live expert profile status (`providerId`, `verificationStatus`, `accountStatus`, `role: 'PROVIDER'`) for authenticated experts.
   - Enforced JWT + `PROVIDER` role + ownership RBAC on `POST /api/v1/services` (`service.create`) and `PATCH /api/v1/providers/:id/availability` (`availability.manage`).

2. **`backend/pgSync.mjs`**
   - Non-destructively added `password_hash TEXT` and `role TEXT DEFAULT 'PROVIDER'` columns to `rpm_providers` (`ALTER TABLE rpm_providers ADD COLUMN IF NOT EXISTS ...`).
   - Updated `syncDbToPostgres` `INSERT ... ON CONFLICT (id) DO UPDATE` on `rpm_providers` to persist `email`, `password_hash`, and `role`.

3. **`apps/expertise-app/src/services/apiClient.ts` & `apps/expertise-app/App.tsx`**
   - Added `getExpertJwt()` and `logoutExpertJwt()` in `apiClient.ts` to call `POST /api/v1/auth/logout` with the Bearer token and clear `expertJwt` from memory.
   - Updated `onLogout` in `apps/expertise-app/App.tsx` to invoke `logoutExpertJwt()` and clear `session`, redirecting immediately to `ExpertiseAuth`.

---

## 3. Frontend & Backend Integration

- **Login & Registration (`apps/expertise-app/src/screens/ExpertiseAuth.tsx`):**
  - Calls `loginExpertJwt({ email, password })` and `registerExpertJwt(...)` in `apps/expertise-app/src/services/apiClient.ts`, which force `role: 'PROVIDER'` and store the returned HS256 `accessToken` in `expertJwt`.
- **Protected Screens & Logout (`apps/expertise-app/App.tsx`, `ExpertiseAppShell.tsx`):**
  - `App.tsx` gates `ExpertiseAppShell` behind `session !== null`. On logout (`ExpertiseAppShell` Profile → Logout), `logoutExpertJwt()` revokes the JWT on the backend and clears `expertJwt` on the client, and `setSession(null)` unmounts `ExpertiseAppShell` and renders `ExpertiseAuth`.

---

## 4. API Endpoints

| Endpoint | Method | Auth / Role Required | Behaviour | Status |
| :--- | :--- | :--- | :--- | :--- |
| `/api/v1/auth/register` | `POST` | Public (blocks `ADMIN*` roles) | Validates fields, prevents duplicate email (`409`), hashes password with `scrypt`, assigns `PROVIDER`, sets `Pending` verification status, issues JWT (`201`). | Verified |
| `/api/v1/auth/login` | `POST` | Public | Verifies email & password against `db.providers`, rejects invalid credentials (`401`), issues `PROVIDER` JWT (`200`). | Verified |
| `/api/v1/auth/me` | `GET` | Bearer JWT | Returns current authenticated user & live expert verification/account status (`200`), or `401` if missing/revoked. | Verified |
| `/api/v1/auth/logout` | `POST` | Bearer JWT | Adds Bearer token to `revokedTokens` (`200`). | Verified |
| `/api/v1/services` | `POST` | `PROVIDER` (`service.create`) | Rejects unauthenticated (`401`), `CUSTOMER` (`403`), `ADMIN` (`403`), and `Pending`/`Rejected`/`Suspended` non-draft publishing (`403`). | Verified |
| `/api/v1/providers/:id/availability` | `PATCH` | `PROVIDER` owner (`availability.manage`) | Rejects unauthenticated (`401`) and non-owner / `CUSTOMER` / `ADMIN` (`403`). | Verified |
| `/api/v1/providers/:id/documents` | `GET`/`PATCH` | `PROVIDER` owner or `provider.verify` Admin | Rejects unauthenticated (`401`) and `CUSTOMER` (`403`). | Verified |

---

## 5. PostgreSQL Verification

Verified directly against PostgreSQL 16 (`database: rpm_dscheduling`, table: `rpm_providers`) after expert registration:
- **Record Created:** `id = prv-1798007464264`, `email = expert_auth_test_1798007464179@experts.in`, `role = PROVIDER`, `verification_status = Pending`, `account_status = Pending`.
- **Password Hash Storage:** `password_hash` populated with salted `scrypt$` hash (`scrypt$ea76509df13...`); `password_hash === plaintext` is `false`.
- **Schema Integrity:** Existing relational foreign keys (`rpm_services.provider_id → rpm_providers.id`, `rpm_bookings.provider_id → rpm_providers.id`, `rpm_provider_documents.provider_id → rpm_providers.id`) preserved without destructive changes.

---

## 6. Role-Based Access Control & Security Findings

- **Role Escalation Prevention:** Self-registration with `role: 'SUPER_ADMIN'` returned `403 Forbidden` (`Self-registration with administrative roles is not allowed.`).
- **Role Separation:**
  - `CUSTOMER` JWT attempting `POST /api/v1/services`, `PATCH /api/v1/providers/:id/availability`, and `GET /api/v1/providers/:id/documents` returned `403 Forbidden` on all three.
  - `SUPER_ADMIN` JWT attempting `POST /api/v1/services` returned `403 Forbidden` (Admin accounts do not receive `PROVIDER` `service.create` permission).
- **Note on `hasPermission` fallback:** In `backend/server.mjs`, `hasPermission(user, perm)` still returns `true` when `user` is `null` for legacy unauthenticated admin demo calls; however, all expert-protected routes (`POST /api/v1/services`, `PATCH /api/v1/providers/:id/availability`, `/api/v1/providers/:id/documents`, `/api/v1/auth/me`) now explicitly check `if (!authUser) return 401` before `hasPermission`.

---

## 7. Runtime Test Results

Executed live against `http://localhost:8080` and PostgreSQL 16 (`rpm_dscheduling`):

| # | Test Case | Endpoint / Query | Expected | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | Block `SUPER_ADMIN` self-registration | `POST /api/v1/auth/register` (`role: SUPER_ADMIN`) | `403` | `403` (`Self-registration with administrative roles is not allowed.`) | Verified |
| 1 | Register a new expert | `POST /api/v1/auth/register` (`role: PROVIDER`) | `201`, `Pending` status, no `passwordHash` leaked | `201`, `providerId=prv-1798007464264`, `role=PROVIDER`, `verificationStatus=Pending`, `hasPasswordHashInResp=false` | Verified |
| 2 | Verify account in PostgreSQL | `SELECT ... FROM rpm_providers WHERE id = $1` | Row exists with `PROVIDER` & `Pending` | Row returned: `role=PROVIDER`, `verification_status=Pending`, `account_status=Pending` | Verified |
| 3 | Verify password is hashed in PostgreSQL | Check `password_hash` column | Salted `scrypt$` hash, not plaintext | `exists=true`, `isScrypt=true`, `matchesPlaintext=false` (`scrypt$ea76509df13...`) | Verified |
| 4 | Log in with valid expert credentials | `POST /api/v1/auth/login` | `200`, `PROVIDER` JWT issued | `200`, `role=PROVIDER`, `tokenIssued=true` | Verified |
| 5 | Log in with incorrect password | `POST /api/v1/auth/login` (wrong password) | `401` | `401` (`Invalid email or password.`) | Verified |
| 6 | Attempt duplicate registration | `POST /api/v1/auth/register` (same email) | `409` | `409` (`An expert account with this email already exists. Please sign in.`) | Verified |
| 7 | Access expert APIs with Customer & Admin accounts | `POST /api/v1/services`, `PATCH /availability`, `GET /documents` | `403` for Customer & Admin | Customer: `403` / `403` / `403`; Admin (`SUPER_ADMIN`): `403` on `POST /services` | Verified |
| 8 | Access protected expert APIs without auth | Same endpoints with no `Authorization` header | `401` | `401` on `POST /services`, `PATCH /availability`, `GET /documents`, `GET /auth/me` | Verified |
| 9 | Log out | `POST /api/v1/auth/logout` with Bearer JWT | `200` | `200` (`{"ok":true,"message":"Logged out successfully."}`) | Verified |
| 10 | Access protected APIs after logout | `GET /auth/me`, `POST /services`, `PATCH /availability` with revoked JWT | `401` | `401` on all three endpoints | Verified |
| 10b | Post-logout UI redirect in Expo Go | Tap Logout in `ExpertiseAppShell` | Unmount shell, clear `expertJwt`, show `ExpertiseAuth` | Verified in code (`App.tsx`, `apiClient.ts`, `tsc --noEmit` exit `0`); live device tap not executed | Not Tested (Device UI) |

---

## 8. Remaining Issues & Notes

1. **In-Memory Token Revocation:** `revokedTokens` in `backend/server.mjs` is stored in memory; restarting the Node server clears the revocation list. For multi-instance or persistent revocation across restarts, move revoked tokens (or token `jti`) to PostgreSQL.
2. **Legacy Seeded Accounts:** Existing seeded demo experts (`prv-1`, `prv-2`, `prv-3`) continue to use the demo password `123456` if `passwordHash` is unset; newly registered experts always use salted `scrypt`.
3. **TypeScript Check:** `npx tsc --noEmit` in `apps/expertise-app` and `node --check` on `backend/server.mjs` and `backend/pgSync.mjs` exited with code `0`.
