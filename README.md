# RPM DScheduling — Multi-Category Expertise & Services Platform

Monorepo workspace for the **RPM DScheduling** platform (Chennai launch, services-only marketplace).

## Folder Structure

```text
.
├── .vscode/                  # VS Code workspace settings
├── apps/
│   ├── admin-panel/          # React + TypeScript + Vite + Tailwind Admin Panel (:5174)
│   ├── booking-website/      # Web prototype (React + Vite)
│   ├── customer-app/         # Expo React Native Customer App (:8081)
│   └── expertise-app/        # Expo React Native Expertise App (:8082)
├── backend/                  # Shared REST API sync server (:8080, Spring Boot contract-compatible)
├── database/                 # PostgreSQL schemas (marketplace_schema.sql)
├── documentation/            # Architecture & progress documentation
├── infrastructure/           # Docker Compose & deployment configs
├── scripts/                  # Local startup & helper scripts
├── .env                      # Local environment variables (gitignored)
├── .env.example              # Template environment variables
└── .gitignore
```

## Quick Start

Run all services together via PowerShell:

```powershell
.\scripts\start-all.ps1
```

Or individually:
- **Backend API:** `node backend/server.mjs` (`http://localhost:8080/api/v1/health`)
- **Admin Panel:** `cd apps/admin-panel; npm run dev -- --port 5174 --strictPort` (`http://localhost:5174`)
- **Customer App (Expo Go):** `cd apps/customer-app; npx expo start --host lan --port 8081`
- **Expertise App (Expo Go):** `cd apps/expertise-app; npx expo start --host lan --port 8082`
