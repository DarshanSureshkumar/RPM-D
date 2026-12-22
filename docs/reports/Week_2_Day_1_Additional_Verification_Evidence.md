# Week 2 – Day 1: Additional Verification Evidence

**Milestone:** Week 2 – Day 1: Expert Onboarding & Verification Analysis  
**Verification Date:** 22 December 2026  
**Scope:** Read-only code inspection, read-only PostgreSQL 16 metadata/row-count inspection, and non-mutating runtime HTTP probes against `:8080` (Node) and `:8085` (Spring Boot). Zero application source files, configs, or database schemas were modified.

---

## 1. Backend Architecture Evidence (Node `:8080` vs. Spring Boot `:8085`)

### Frontend API Base URL Audit
All four applications currently point exclusively to port **`:8080`** (Node dual-sync server):
- `apps/admin-panel/src/services/apiClient.ts` (line 11): `` `http://${dynamicHost}:8080` ``
- `apps/booking-website/src/services/apiClient.js` (line 12): `` `http://${dynamicHost}:8080` ``
- `apps/customer-app/src/services/apiClient.ts` (lines 19, 24): `` `http://${match[1]}:8080` `` / fallback `http://192.168.1.41:8080`
- `apps/expertise-app/src/services/apiClient.ts` (lines 9, 14): `` `http://${match[1]}:8080` `` / fallback `http://192.168.1.41:8080`

### Backend Comparison Matrix

| Dimension | Node.js Backend (`backend/server.mjs` + `pgSync.mjs`) | Spring Boot Backend (`backend/spring-boot/`) |
|---|---|---|
| **Active Port** | `:8080` (actively used by all 4 apps) | `:8085` (parallel test instance; not wired to frontends) |
| **PostgreSQL Database** | `localhost:5432 / rpm_dscheduling` | `localhost:5432 / rpm_dscheduling` |
| **Tables Used** | `rpm_providers`, `rpm_customers`, `rpm_categories`, `rpm_expertise`, `rpm_services`, `rpm_bookings`, `rpm_service_requests`, `rpm_activity_logs`, `rpm_state_snapshot` + `backend/db.json` | `users`, `providers`, `provider_verification_history`, `service_listings`, `bookings`, `activity_logs` |
| **Cross-Backend Sync** | **None.** `pgSync.mjs` writes only to `rpm_*` tables; Spring Boot JPA reads/writes only to `users`/`providers`/etc. | **None.** No bridge or shared table mapping exists between the two table sets. |
| **Handles Expert Registration** | **Yes** (`POST /api/v1/auth/register` with `role: PROVIDER`) | **Partial** (`AuthController.register` writes `users` only; does NOT write `providers`) |
| **Handles Admin Approval/Rejection** | **Yes** (`PATCH /api/v1/providers/:id/verify` — **RBAC broken when unauth**) | **Yes** (`PATCH /api/v1/providers/{id}/verify` — **RBAC verified `403` unauth**) |

---

## 2. Detailed Security Re-Audit Evidence

| # | Security Issue | File Path | Method / Endpoint | Actual Weakness & Supporting Evidence | Severity | Recommended Correction |
|---|---|---|---|---|---|---|
| 1 | **RBAC Bypass on Node Approval/Status** | `backend/server.mjs` (lines 123–127, 1378–1406) | `hasPermission()`, `PATCH /api/v1/providers/:id/verify`, `PATCH /api/v1/providers/:id/status` | Line 124: `if (!user) return true;`. Runtime probe without `Authorization` header returned **HTTP `200`** on both `/verify` and `/status`. | **CRITICAL** | Change `if (!user) return true;` to `if (!user) return false;` and require valid JWT (`401`) + `provider.verify` (`403`). |
| 2 | **SUPER_ADMIN Self-Registration & Account Overwrite** | `backend/spring-boot/.../AuthController.java` (lines 27–39) | `AuthController.register()`, `POST /api/v1/auth/register` | Accepts arbitrary `role` from request body (`body.getOrDefault("role", "CUSTOMER").toUpperCase()`) on a `permitAll()` endpoint, and `userRepo.findByEmailIgnoreCase(email).orElseGet(UserEntity::new)` overwrites existing user password & role on duplicate email. | **CRITICAL** | Whitelist `CUSTOMER`/`PROVIDER` only; return `409 Conflict` if `userRepo.findByEmailIgnoreCase(email).isPresent()`. |
| 3 | **Unauthenticated Full State Endpoint** | `backend/server.mjs` (line 1316) | `GET /api/v1/state` | Returns entire `db` object (`200 OK`) with zero auth check, exposing provider documents, customer emails/phones, and internal admin data. Confirmed live: **HTTP `200`** unauthenticated. | **HIGH** | Require authenticated Admin/Provider JWT (`401`/`403`) or replace with role-scoped endpoints. |
| 4 | **Unauthenticated Document Upload / IDOR** | `backend/server.mjs` (lines 1411–1432) | `PATCH /api/v1/providers/:id/documents` | Zero `authUser` check and zero ownership check (`authUser.providerId === prvDocsMatch[1]`). Any caller can overwrite any provider's photo/documents. | **HIGH** | Require valid `PROVIDER` (matching `:id`) or `ADMIN` JWT before updating documents. |
| 5 | **Duplicate Provider Registration (Node)** | `backend/server.mjs` (lines 872–948) | `POST /api/v1/auth/register` (`role: PROVIDER`) | Does not check whether `body.email` already exists in `db.providers`, allowing duplicate expert accounts. | **MEDIUM** | Normalize email and return `409 Conflict` if an existing provider uses the same email. |
| 6 | **Admin-Only Approval Permissions (Spring Boot)** | `MarketplaceController.java` (lines 48–64), `SecurityConfig.java` (lines 34–38), `RolePermissions.java` | `GET /api/v1/providers`, `PATCH /api/v1/providers/{id}/verify` | Enforces `@PreAuthorize("hasAuthority('provider.verify')")` and `anyRequest().authenticated()`. Confirmed live: unauthenticated requests return **HTTP `403`**. | **INFO (Verified Secure)** | Keep as-is; add automated integration tests to prevent regression. |

---

## 3. PostgreSQL 16 Read-Only SQL Evidence

### SQL Queries Executed Against `rpm_dscheduling`
```sql
\d users
\d providers
\d provider_verification_history
\d rpm_providers
\d rpm_activity_logs

SELECT tc.table_name, kcu.column_name, ccu.table_name AS ref_table, ccu.column_name AS ref_col
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'public'
  AND tc.table_name IN ('providers','users','provider_verification_history','rpm_providers','rpm_activity_logs','rpm_services','rpm_bookings')
ORDER BY tc.table_name, kcu.column_name;
```

### Observed Live Row Counts (22 Dec 2026)
| Table (`public` schema) | Live Row Count | Primary Key | Foreign Keys |
|---|---:|---|---|
| `public.users` | `0` | `id (uuid)` (`UNIQUE email`) | None |
| `public.providers` | `0` | `id (uuid)` (`UNIQUE provider_code, email, phone`) | `category_id → service_categories(id)`, `expertise_area_id → areas_of_expertise(id)` |
| `public.provider_verification_history` | `0` | `id (uuid)` | `provider_id → providers(id) ON DELETE CASCADE` |
| `public.activity_logs` | `0` | `id (uuid)` | None |
| `public.rpm_providers` | `7` | `id (text)` | Referenced by `rpm_bookings(provider_id)`, `rpm_services(provider_id)` |
| `public.rpm_activity_logs` | `64` | `id (text)` | None |
| `public.rpm_customers` | `9` | `id (text)` | Referenced by `rpm_bookings(customer_id)`, `rpm_service_requests(customer_id)` |
| `public.rpm_bookings` | `11` | `id (text)` (`UNIQUE booking_id`) | `customer_id → rpm_customers(id)`, `provider_id → rpm_providers(id)`, `service_id → rpm_services(id)` |

### `ProviderEntity.java` vs. Live `public.providers` Column Diff
| Column in `public.providers` | Nullable in DB | Mapped in `ProviderEntity.java`? | Impact |
|---|---|---|---|
| `phone (varchar(30) UNIQUE)` | `NOT NULL` | **Missing** | Saving a `ProviderEntity` via JPA will fail DB `NOT NULL` constraint. |
| `category_id (uuid FK)` | `NOT NULL` | **Missing** | Saving a `ProviderEntity` via JPA will fail DB `NOT NULL` constraint. |
| `expertise_area_id (uuid FK)` | Nullable | **Missing** | Cannot link JPA provider to `areas_of_expertise`. |
| `experience_years (integer)` | `NOT NULL DEFAULT 0` | **Missing** | Defaults to `0`; experience not persisted via JPA. |
| `restriction_reason (text)` | Nullable | **Missing** | Restriction remarks not persisted via JPA. |
| `user_id (uuid FK → users.id)` | **Missing in DB** | **Missing** | No relational link between `users` and `providers`. |

---

## 4. Runtime API Testing Results

### Executed Non-Mutating Runtime Probes (22 Dec 2026)

| Endpoint | Method | Backend | Test Scenario | Expected | Actual | HTTP Status | Final Status |
|---|---|---|---|---|---|---:|---|
| `/api/v1/health` | `GET` | Node `:8080` | Health & dual-DB check | `200 UP` | `Dual-Database Sync Active (PostgreSQL 16 + backend/db.json)` | `200` | **Verified** |
| `/api/v1/public/providers` | `GET` | Node `:8080` | Retrieve public approved experts | `200` JSON array | Returned approved provider list | `200` | **Verified** |
| `/api/v1/state` | `GET` | Node `:8080` | Unauthenticated access check | `401` or `403` | Returned full `db` payload unauthenticated | `200` | **Failed** |
| `/api/v1/providers/prv-1/verify` | `PATCH` | Node `:8080` | Unauthenticated approval attempt | `401` or `403` | Accepted unauthenticated request (`hasPermission` fallback) | `200` | **Failed** |
| `/api/v1/providers/prv-1/status` | `PATCH` | Node `:8080` | Unauthenticated suspend attempt | `401` or `403` | Accepted unauthenticated request (`hasPermission` fallback) | `200` | **Failed** |
| `/api/v1/health` | `GET` | Spring `:8085` | Spring Boot health check | `200 UP` | `Java Spring Boot 3.4 + PostgreSQL + JWT RBAC` | `200` | **Verified** |
| `/api/v1/public/providers` | `GET` | Spring `:8085` | Public approved experts (JPA) | `200` JSON array | Returned `[]` (0 rows in `public.providers`) | `200` | **Verified** |
| `/api/v1/providers` | `GET` | Spring `:8085` | Unauthenticated admin list attempt | `401` or `403` | Blocked by Spring Security | `403` | **Verified** |
| `/api/v1/providers/{uuid}/verify` | `PATCH` | Spring `:8085` | Unauthenticated approval attempt | `401` or `403` | Blocked by Spring Security (`@PreAuthorize`) | `403` | **Verified** |

### Mutating Scenarios Marked **Not Tested** (Read-Only Day 1 Policy)
The following mutating runtime tests were **intentionally not executed** to avoid creating or modifying database records during Day 1 read-only verification:
- Successful expert registration (`POST /api/v1/auth/register`) — **Not Tested**
- Missing mandatory registration fields (`POST /api/v1/auth/register`) — **Not Tested**
- Duplicate email registration (`POST /api/v1/auth/register`) — **Not Tested** *(defect confirmed by code inspection)*
- Invalid registration data (`POST /api/v1/auth/register`) — **Not Tested**
- Authenticated admin approval & rejection (`PATCH /api/v1/providers/{id}/verify`) — **Not Tested**
- Document upload ownership write check (`PATCH /api/v1/providers/:id/documents`) — **Not Tested** *(defect confirmed by code inspection)*

---

## 5. Unresolved Verification Gaps (Carry Forward to Week 2 – Day 2)

1. Execute isolated mutating integration tests (using a dedicated test DB or H2/Testcontainers profile) once the 3 critical security defects are patched.
2. Verify end-to-end Spring Boot registration → `public.providers` persistence → Admin approval → `provider_verification_history` audit write once Spring Boot onboarding is implemented.
3. Verify Expertise App `expo-secure-store` token persistence across cold app restarts.
