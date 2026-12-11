# RPM DHealth — Development Progress

## Completed
- **Web Prototype (Patient App):** Complete 13-module React + Vite + Tailwind CSS v4 interactive prototype in `src/` running at `http://localhost:5173/`.
- **Phase 1 — Architecture & Monorepo Setup:**
  - Created `RPM-DHEALTH/` directory structure (`patient-mobile/`, `shared-docs/`, `database/`).
  - Documented system architecture (`RPM-DHEALTH/shared-docs/ARCHITECTURE.md`) and PostgreSQL schema (`RPM-DHEALTH/database/schema.sql`).
- **Phase 3 (In Progress) — Patient Mobile App (`RPM-DHEALTH/patient-mobile/`):**
  - Scaffolding Expo React Native + TypeScript application for Android & iOS (Expo Go).

## Pending
- **Phase 2 — Spring Boot Backend (`backend-springboot/`):** Blocked from local execution until Maven (`mvn`), PostgreSQL (`psql`), and/or Docker (`docker`) are installed on the host machine.
- **Phase 4 — Doctor Mobile App (`doctor-mobile/`):** React Native + TypeScript app for clinicians.
- **Phase 5 — Professional Web Portal & Admin Panel (`professional-web/`, `admin-web/`):** React + TypeScript + Vite + Tailwind applications.
- **Phase 6–8 — Integration, E2E Testing & Deployment:** API integration, Razorpay test mode, full test suite, and Docker production setup.

## Known Environment Notes
- `JAVA_HOME` points to Microsoft OpenJDK 21 (`C:\Program Files\Microsoft\jdk-21.0.12.101-hotspot\`), while `C:\Program Files\Common Files\Oracle\Java\javapath\java.exe` on `PATH` hangs when invoked.
- `mvn`, `psql`, and `docker` are not currently installed on `PATH`.
