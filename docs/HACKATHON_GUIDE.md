# Tech Avishkar 3.0 — Hackathon Playbook & Pitch Guide

## Event & Registration Summary

- **Hackathon:** Tech Avishkar 3.0 (24 Hours Hackathon)
- **Host:** ATME College of Engineering, Mysuru
- **Partners & Societies:** Thaniya Technologies (Internship Partner), Silicon Garage / SIG (Sponsor), ATME IEEE, IEEE Bangalore Section, IEEE Mysore Subsection, IET, CEDA
- **Problem Statement Title:** FreeFlow: AI Road-Blockage & Cleanliness Response
- **Theme:** Open Innovation (AI/ML)
- **Category:** Software
- **Team Name:** OG
- **Team ID:** OP46

---

## 6-Phase Build Sequence

```text
[ 1. Database ] ──▶ [ 2. Capture ] ──▶ [ 3. AI analysis ] ──▶ [ 4. Map + priority ] ──▶ [ 5. Dashboard + routes ] ──▶ [ 6. Test + demo ]
```

1. **Database:** Supabase project + PostGIS extension + `users`, `reports`, `shops`, `user_locations` + GiST indexes.
2. **Capture:** React PWA live camera-only capture + GPS accuracy gate (`<= 100 m` or manual pin adjustment) + Supabase Storage upload.
3. **AI Analysis:** Supabase Edge Function invoking Gemini Vision API with strict JSON schema + fallback canned JSON.
4. **Map + Priority:** Live map with Supabase Realtime pins + 100 m / 2h spatial clustering + priority score + auto department assignment.
5. **Dashboard + Routes:** Officer queue (assign, resolve with proof photo, SLA metrics, CSV export) + OSRM 3-route comparison, penalty scoring, Emergency Mode, nearby toast alerts, and shop proximity offers.
6. **Test + Demo:** Seed realistic city reports, verify saved fallback OSRM route, record demo video, finalize pitch.

---

## Live Demo Loop (Judge Walkthrough)

Follow the 6-step product loop during the live presentation:

1. **Snap:** Citizen opens FreeFlow PWA, snaps a live blockage/waste photo (`camera-only`, GPS + server timestamp attached).
2. **AI Verify:** Gemini Vision classifies category/type, scores severity, confirms `is_real = true`, and adds description.
3. **Cluster:** A second nearby report (within `100 m` in `< 2 hours`) links into the same `cluster_id`, raising the priority score (especially near a hospital).
4. **Assign:** Municipal admin dashboard immediately displays the prioritized cluster auto-routed to the right department (e.g., Sanitation or Traffic Police) with SLA timer running.
5. **Reroute:** Commuter / Ambulance driver queries a route; OSRM returns alternatives, penalizes the blocked route (red), recommends the clear path (green), and triggers a nearby alert toast.
6. **Resolved:** Officer uploads a resolution photo, marks the incident resolved, records clearance time, and clears the blockage pin on the live map in real time.

---

## 3-Minute Pitch Outline

1. **Problem (30s):** Urban disruptions (drainage, fallen trees, waste dumping, accidents) are discovered late and handled in disconnected department silos—leaving commuters and ambulances stuck.
2. **Live Demo of the Loop (90s):** Walk cleanly through **Snap → AI verify → Cluster → Assign → Reroute → Resolved**.
3. **What Makes FreeFlow Different (25s):** Google Maps shows traffic; Swachhata/FixMyStreet collects static complaints. FreeFlow unites both—showing the **cause**, the **owning department**, and the **clearance time**, while actively steering vehicles and ambulances around blockages.
4. **Impact & Metrics (20s):** Tracks report-to-assignment time, average clearance time, reports verified, route minutes saved, and repeat-dumping hotspots reduced (supporting UN SDGs 11, 3, and 9).
5. **Business Model & Roadmap (15s):** Municipal SaaS, hyperlocal shop offers, city planner analytics, and fleet/ambulance routing APIs; roadmap adds native device attestation, municipal ERP/311 integration, and ML hotspot forecasting.

---

## Impact Summary (Slide 5 Reference)

- **Target Audience:** Fewer surprise blockages for commuters; obstruction-free routes for ambulance drivers; one prioritized work queue for officers.
- **Social Benefits:** Citizens take part and track action; departments become accountable; safer, more accessible streets.
- **Economic Benefits:** Less time and fuel lost in detours and jams; field staff dispatched where priority is highest; local shops reach nearby customers.
- **Environmental Benefits:** Less idling means lower emissions; faster waste clearance; repeat-dumping hotspots identified.

---

## References & Datasets for Future Tuning (Slide 6)

- **Gemini API docs:** https://ai.google.dev/gemini-api/docs
- **Supabase PostGIS guide:** https://supabase.com/docs/guides/database/extensions/postgis
- **OSRM routing engine:** https://project-osrm.org
- **Nominatim geocoding:** https://nominatim.org
- **RDD2022 road damage dataset:** https://arxiv.org/abs/2209.08538
- **TACO litter dataset:** https://arxiv.org/abs/2003.06975
- **FixMyStreet:** https://www.fixmystreet.com
- **UN SDG 11:** https://sdgs.un.org/goals/goal11

---

## Pre-Submission Repo Checklist

- [ ] GitHub Repository Description set (e.g., *Real-time AI civic road-blockage & cleanliness response PWA with PostGIS clustering, department SLA dashboard, and blockage-aware OSRM routing — Team OG (OP46), Tech Avishkar 3.0*)
- [ ] GitHub Topics added (`hackathon`, `civic-tech`, `pwa`, `react`, `supabase`, `postgis`, `gemini-ai`, `osrm`, `smart-city`, `sdg11`)
- [ ] `.env.example` kept up to date (zero secrets committed)
- [ ] Demo seed script and saved fallback OSRM route verified before judging
- [ ] Live Vercel URL added to README and GitHub "About" section
