# FreeFlow — System Design Document

**Project:** FreeFlow: AI Road-Blockage & Cleanliness Response  
**Team:** OG (Team ID: `OP46`)  
**Event:** Tech Avishkar 3.0 — 24 Hours Hackathon, ATME College of Engineering, Mysuru  
**Repository:** https://github.com/propirate99/FreeFlow.git

---

## 1. Solution Statement

### Problem
Urban local bodies have no unified, real-time view of road blockages and cleanliness issues. Causes include drainage work, construction, festivals, fallen trees, accidents, and waste dumping. Each department finds out late and works in silos. Commuters and ambulances get stuck, and streets stay dirty.

### Solution
A lightweight mobile web app (PWA) that connects citizens, AI, the municipality, and local businesses:
- Citizens snap a photo in a live in-app camera, and GPS and a server timestamp are attached automatically.
- AI classifies the photo, scores severity, and checks that it is a real scene.
- Nearby reports are clustered, and the cluster priority rises as more reports arrive.
- Verified reports are routed to the right department's dashboard with a target resolution time (SLA).
- Travellers get live alerts and routes that avoid blockages, including an **Emergency Mode**.
- A resolution tracker closes the loop and measures clearance time.
- Local shops can push location-targeted offers.

### One-Line Summary
> A real-time city response system that detects, prioritizes, and clears road blockages while keeping streets clean, so the city stays safe, functional, and moving.

### Target Users
- Citizens and commuters
- Emergency drivers (e.g., ambulances)
- Municipal officers and field staff
- Local businesses

### Success Metrics
- Report-to-assignment time
- Average clearance time
- Reports verified
- Route minutes saved
- Repeat-dumping hotspots reduced

---

## 2. Architecture

```text
[ PWA client (React) ]
  Camera + GPS capture | Live map | Route UI | Alerts | Admin dashboard
        |  HTTPS / WebSocket (Realtime)
        v
[ Supabase ]
  Auth | Postgres + PostGIS | Storage (images) | Realtime | Edge Functions
        |                                   |
        v                                   v
[ Gemini Vision API ]              [ OSRM routing API ]
  classify, severity,               route alternatives
  real-scene check                  + Nominatim geocoding
        |
        v
[ Priority engine (SQL/Edge) ]
  cluster -> score -> department -> SLA timer
        |
        v
[ Alerts ]  in-app toast / push (stretch)
```

### Component Responsibilities

| Component | Responsibility |
| :--- | :--- |
| **Client PWA** | Capture, map, routing UI, alerts, installable |
| **Report service** | Validates GPS and timestamp, stores image, inserts row |
| **AI analyzer** | Returns category, severity, authenticity (`is_real`), description |
| **Cluster/priority engine** | Finds nearby reports and computes priority |
| **Router service** | Gets OSRM alternatives and penalizes routes near blockages |
| **Alert service** | Finds users within a radius of a new report |
| **Admin dashboard** | Shows queue, assigns work, tracks SLA, shows analytics |
| **Ads module** | Serves shop offers by proximity |

---

## 3. Data Model

All `geom` columns use **PostGIS** geometry/geography types with **GiST** spatial indexes.

- **`users`**: `id`, `role` (`citizen`, `officer`, `shop`), `home_area`
- **`reports`**: `id`, `user_id`, `image_url`, `geom`, `gps_accuracy`, `category`, `type` (`blockage` or `cleanliness`), `severity`, `is_real`, `ai_description`, `cluster_id`, `priority`, `department`, `status`, `created_at`, `assigned_at`, `resolved_at`, `resolution_image_url`
- **`shops`**: `id`, `name`, `geom`, `offer`, `radius_m`, `active`
- **`user_locations`**: `user_id`, `geom`, `updated_at` (used for nearby alerts)

---

## 4. Key Algorithms

### Anti-Fake Checks
1. Camera-only capture, with no file picker.
2. Server-side timestamp.
3. GPS accuracy of **100 m** or better.
4. AI authenticity flag (`is_real`) to detect screens and stock images.
5. Duplicate-photo hash check.

### Spatial Clustering
Count reports of the same `type` within **100 m** in the last **2 hours**. Assign them a shared `cluster_id`.

### Priority Score
```text
priority = severity × (1 + cluster_count) × road_factor × (1.5 if near hospital)
```

### Department Routing

| Category | Department |
| :--- | :--- |
| Drainage, waste | Sanitation |
| Fallen tree | Parks/Horticulture |
| Accident | Traffic police |
| Construction | Public works |
| Event/festival | Police permissions |
| Property damage | Civic maintenance |

### Route Penalty
Fetch up to **3** OSRM alternatives. For each route, count active blockages within about **50 m** and add a delay penalty weighted by severity. Pick the lowest total cost. **Emergency mode** weights blockages more heavily.

### Alerts
On insert, find users within **1 km** whose heading matches the report's road direction. Send them a toast or push message with an alternate route.

---

## 5. Implementation Plan & Scope

| Step | Task | Owner |
| :---: | :--- | :--- |
| 1 | Repo, Vercel, Supabase, PostGIS, schema | All, B leads |
| 2 | Camera and GPS capture, upload, insert | A |
| 3 | Gemini Edge Function with JSON schema and fallback | B |
| 4 | Live map with Realtime pins | A |
| 5 | Clustering, priority and department mapping | B |
| 6 | Admin dashboard (queue, assign, resolve, metrics) | C |
| 7 | OSRM route penalty and red/green route UI | C and A |
| 8 | Nearby alert toast | B |
| 9 | Shop offers and cleaner-route tag | C |
| 10 | Seed data, testing, demo video, slides | All |

### MVP, Mocked, and Roadmap

| Status | Items |
| :--- | :--- |
| **Built (MVP)** | Camera report, AI classification, live map, clustering, dashboard, route avoidance, resolution tracking |
| **Mocked** | Push notifications, shop ads, heading-based alert targeting |
| **Roadmap** | Native app with device attestation, notification-bar overlay, Google Maps integration, municipal ERP/311 integration, ML prediction of recurring hotspots, citizen reward points |

---

## 6. Risks and Mitigations

| Risk | Mitigation |
| :--- | :--- |
| AI API fails or hits its limit | Canned fallback JSON and cached responses |
| OSRM public server limits (~1 req/s) | Cache and throttle requests, and keep a saved demo route |
| Fake or spam reports | Camera-only capture, AI check, cluster confirmation, reputation score |
| Low GPS accuracy | Reject poor fixes and allow a map pin correction |
| Privacy | Blur faces and number plates, store minimal location data, and collect consent |
| Municipality adoption | Dashboard works standalone, with CSV export and later API integration |

---

## 7. Comparison with Existing Solutions

| Existing Option | What It Does Well | Gap FreeFlow Targets |
| :--- | :--- | :--- |
| **Google Maps** | Traffic, rerouting, incident reports | No civic department ownership or fix tracking |
| **Swachhata / FixMyStreet** | Photo complaints to local authorities | Not designed for live route avoidance |
| **Manual calls / helplines** | Familiar to citizens | No shared live map or priority queue |

---

## 8. Business Model & Sustainability

- Municipal SaaS subscription per city
- Hyperlocal ads and offers from shops
- Premium analytics for city planners
- Paid APIs for ambulance and logistics fleets

**UN Sustainable Development Goals:**
- **SDG 11:** Sustainable Cities and Communities (primary)
- **SDG 3:** Good Health and Well-Being
- **SDG 9:** Industry, Innovation and Infrastructure
