# RPM DHealth — Platform Architecture (Phase 1)

## 1. Ecosystem Overview
- **Patient Mobile App (`RPM-DHEALTH/patient-mobile/`):** React Native + Expo + TypeScript (Android & iOS).
- **Doctor Mobile App (`RPM-DHEALTH/doctor-mobile/`):** React Native + Expo + TypeScript (Android & iOS).
- **Professional Web Portal (`RPM-DHEALTH/professional-web/`):** React + TypeScript + Vite + Tailwind CSS.
- **Admin Panel (`RPM-DHEALTH/admin-web/`):** React + TypeScript + Vite + Tailwind CSS.
- **Shared Backend (`RPM-DHEALTH/backend-springboot/`):** Java 21 + Spring Boot + Spring Security (JWT) + Spring Data JPA + PostgreSQL + Swagger/OpenAPI.
- **Database (`RPM-DHEALTH/database/`):** PostgreSQL relational schema with foreign keys, indexes, and audit timestamps.

## 2. Design System
- **Palette:** White (`#FFFFFF`), Deep Green (`#0E4D3A`, `#135D47`), Light Mint (`#E8F5F0`, `#F4FBF8`).
- **Scope:** Strictly healthcare-only (Doctors across Allopathy, Ayurveda, Siddha, Homeopathy, Unani, Physiotherapy, Psychology, Nutrition; Appointments; Consultations; Diagnostics; Pharmacy; Programmes; Health Records; Family Accounts; Wallet & Payments).
