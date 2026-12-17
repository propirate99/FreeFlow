# FreeFlow — AI Road-Blockage & Cleanliness Response

> **A real-time city response system that detects, prioritizes, and clears road blockages while keeping streets clean — so the city stays safe, functional, and moving.**

[![Hackathon](https://img.shields.io/badge/Hackathon-Tech%20Avishkar%203.0-1e3a8a.svg)](docs/HACKATHON_GUIDE.md)
[![Team](https://img.shields.io/badge/Team-OG%20(%23OP46)-0f766e.svg)](docs/HACKATHON_GUIDE.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![UN SDG 11](https://img.shields.io/badge/UN%20SDG-11%20%7C%203%20%7C%209-1d4ed8.svg)](https://sdgs.un.org/goals/goal11)
[![Stack](https://img.shields.io/badge/Stack-React%20PWA%20%7C%20Supabase%20PostGIS%20%7C%20Gemini%20Vision%20%7C%20OSRM-334155.svg)](#tech-stack--architecture)

---

## Hackathon Submission Details

| Field | Details |
| :--- | :--- |
| **Event** | Tech Avishkar 3.0 — 24 Hours Hackathon (ATME College of Engineering, Mysuru) |
| **Problem Statement** | FreeFlow: AI Road-Blockage & Cleanliness Response |
| **Theme / Category** | Open Innovation (AI/ML) · Software |
| **Team Name** | **OG** |
| **Team ID** | **OP46** |
| **Repository** | https://github.com/propirate99/FreeFlow.git |

---

## Problem & Solution

**The Problem.** Urban local bodies have no unified, real-time view of road blockages and cleanliness issues—such as drainage work, construction, festivals, fallen trees, accidents, and waste dumping. Each department discovers issues late and works in silos, causing commuters and ambulances to get stuck while streets stay dirty.

**The FreeFlow Solution.** A lightweight Progressive Web App (PWA) connecting citizens, AI verification, municipal departments, emergency/commuter routing, and local businesses in one closed loop:

```text
[ 1. Snap ] ──▶ [ 2. AI Verify ] ──▶ [ 3. Cluster ] ──▶ [ 4. Assign ] ──▶ [ 5. Reroute ] ──▶ [ 6. Resolved ]
Live camera      Gemini Vision        100m / 2h         Auto-route to      OSRM avoidance     Clearance photo
+ GPS + time     severity & real      spatial group     dept + SLA         + emergency mode   + SLA metrics
```

- **Citizens & Commuters:** Capture live in-app photos (camera-only) with GPS and server timestamp, view live incidents, and take safer routes.
- **Emergency Drivers:** Activate **Emergency Mode** for stronger blockage avoidance penalties near active incidents.
- **Municipal Officers & Field Staff:** Receive clustered, prioritized work queues auto-routed to the right department with SLA tracking and resolution verification.
- **Local Businesses:** Push proximity-targeted offers to nearby users.

---

## Tech Stack & Architecture

```mermaid
flowchart TD
    PWA["PWA Client (React)\nCamera + GPS Capture | Live Map | Route UI | Alerts | Admin Dashboard"]
    SB["Supabase\nAuth | Postgres + PostGIS | Storage | Realtime | Edge Functions"]
    AI["Gemini Vision API\nCategory | Severity | Authenticity (is_real) | Description"]
    OSRM["OSRM Routing + Nominatim\nAlternative Routes | Blockage Penalty | Geocoding"]
    PE["Priority Engine (SQL / Edge)\nCluster -> Priority Score -> Department -> SLA Timer"]
    AL["Alert Service\nNearby User Toast / Push"]

    PWA <-->|"HTTPS / WebSocket (Realtime)"| SB
    SB --> AI
    SB --> OSRM
    SB --> PE
    PE --> AL
```

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | React PWA (hosted on Vercel) | Installable mobile web app: camera + GPS capture, live Realtime map, routing UI, alerts, admin dashboard |
| **Backend & DB** | Supabase (Auth, Postgres + PostGIS, Storage, Realtime, Edge Functions) | Auth, GiST-indexed spatial data, photo storage, live subscriptions, serverless APIs |
| **AI Analysis** | Gemini Vision API | Classifies category/type, scores severity, verifies scene authenticity (`is_real`), generates summary with JSON schema + fallback |
| **Routing & Maps** | OSRM Routing API + Nominatim Geocoding | Fetches up to 3 route alternatives, scores blockage proximity penalties, resolves addresses |

---

## Core Algorithms & Routing

- **Anti-Fake Guardrails:**
  1. Live in-app camera capture only (no file picker).
  2. Server-side creation timestamp.
  3. GPS accuracy threshold (`<= 100 m`, with manual map pin correction option when GPS fix is weak).
  4. Gemini Vision authenticity flag (`is_real`) to reject screenshots, screens, or stock photos.
  5. Duplicate-photo hash detection.
- **Spatial Clustering:** Groups reports of the same `type` (`blockage` or `cleanliness`) within **100 m** over the last **2 hours** under a shared `cluster_id`.
- **Priority Scoring:**
  ```text
  priority = severity × (1 + cluster_count) × road_factor × (1.5 if near hospital)
  ```
- **Automated Department Routing:**

  | Category | Assigned Department |
  | :--- | :--- |
  | Drainage, Waste | Sanitation |
  | Fallen Tree | Parks / Horticulture |
  | Accident | Traffic Police |
  | Construction | Public Works |
  | Event / Festival | Police Permissions |
  | Property Damage | Civic Maintenance |

- **Blockage-Aware Route Penalty:** Fetches up to 3 OSRM route alternatives, counts active blockages within ~50 m of each geometry, adds severity-weighted delay penalties (heavier in **Emergency Mode**), and selects the lowest total cost.

Full schema, component responsibilities, risks, and business model are documented in [docs/DESIGN.md](docs/DESIGN.md).

---

## Repository Structure

```text
FreeFlow/
├── .github/                   # Issue forms, PR template, CODEOWNERS & CI workflow
├── config/                    # Categories, priority weights, SLA hours & feature flags
├── docs/                      # DESIGN.md, HACKATHON_GUIDE.md, architecture.md, adding-a-feature.md, pitch.md
├── scripts/                   # Demo seed.ts & simulate-reports.ts
├── src/
│   ├── core/                  # Supabase client, auth, geo helpers, types, eventBus & feature registry
│   ├── features/              # Modular vertical slices: report, map, routing, alerts, ads, cleanliness, admin
│   ├── pwa/                   # Web app manifest & service worker
│   ├── services/              # Pluggable AIProvider (Gemini + mock fallback) & Nominatim geocoder
│   ├── ui/                    # Reusable Button, BottomSheet, Toast & Leaflet MapView
│   ├── App.tsx                # Feature registry shell
│   └── main.tsx
├── supabase/
│   ├── migrations/            # 001..004 PostGIS extensions, schema, shops & clustering/priority RPCs
│   ├── functions/             # analyze-report, notify-nearby & _shared helpers
│   └── seed.sql               # Mysuru demo seed data
├── tests/                     # routeScorer.test.ts & priority.test.ts
├── .env.example               # Client & Edge Function environment variables template
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Getting Started (Local Setup)

### Prerequisites
- Node.js `>= 20` and `npm`
- A [Supabase](https://supabase.com) project with the **PostGIS** extension enabled
- A Google [Gemini API](https://ai.google.dev/gemini-api/docs) key
- [Supabase CLI](https://supabase.com/docs/guides/cli) (optional, for local Edge Functions & migrations)

### 1. Clone the repository
```bash
git clone https://github.com/propirate99/FreeFlow.git
cd FreeFlow
```

### 2. Configure environment variables
```bash
cp .env.example .env.local
```
Fill in your `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and configure `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` as Supabase Edge Function secrets (never expose server keys in `VITE_*` client variables).

### 3. Install, test & run
```bash
npm install
npm test
npm run build
npm run dev
```

Demo helper scripts (dry-run safely if Supabase env vars are not set):
```bash
npm run seed
npm run simulate
```

---

## Team OG — 10-Step Hackathon Plan

| Step | Deliverable | Owner |
| :---: | :--- | :--- |
| 1 | Repo setup, Vercel, Supabase, PostGIS, schema | All (B leads) |
| 2 | Camera & GPS capture, image upload, report insert | Member A |
| 3 | Gemini Vision Edge Function with JSON schema + fallback | Member B |
| 4 | Live map with Supabase Realtime pins | Member A |
| 5 | Spatial clustering, priority scoring & department mapping | Member B |
| 6 | Admin dashboard (queue, assign, resolve, metrics) | Member C |
| 7 | OSRM route penalty & red/green route UI | Member C & A |
| 8 | Nearby road-direction alert toast | Member B |
| 9 | Local shop offers & cleaner-route tag | Member C |
| 10 | Seed data, testing, demo video & pitch slides | All |

---

## Impact, Metrics & UN SDGs

- **Success Metrics:** Report-to-assignment time · Average clearance time · Reports verified · Route minutes saved · Repeat-dumping hotspots reduced
- **UN Sustainable Development Goals:**
  - **SDG 11 (Primary):** Sustainable Cities and Communities
  - **SDG 3:** Good Health and Well-Being (faster emergency routing & cleaner neighborhoods)
  - **SDG 9:** Industry, Innovation and Infrastructure

---

## Documentation & Governance

- [System Design Document](docs/DESIGN.md)
- [Hackathon Guide, Sprint Plan & 3-Min Pitch](docs/HACKATHON_GUIDE.md)
- [Contributing Guidelines](CONTRIBUTING.md)
- [Security & Privacy Policy](SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [MIT License](LICENSE)
