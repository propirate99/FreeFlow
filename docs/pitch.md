# FreeFlow — 3-Minute Hackathon Pitch

**Team OG (ID: OP46) · Tech Avishkar 3.0 · ATME College of Engineering, Mysuru**

## 1. The Problem (30s)
Urban local bodies lack a unified, real-time view of road blockages and cleanliness issues—fallen trees, drainage overflows, construction, accidents, festivals, and waste dumping. Departments find out late and act in silos, leaving commuters and ambulances stuck while streets stay dirty.

## 2. Live Demo Loop (90s)
1. **Snap:** Citizen opens the FreeFlow PWA and captures a live camera photo (no gallery upload), attaching GPS (`<= 100 m`) and a server timestamp.
2. **AI Verify:** Gemini Vision classifies category/type, scores severity, and validates scene authenticity (`is_real`), with automatic fallback resilience.
3. **Cluster:** Nearby reports of the same type within `100 m` over `2 hours` merge into one spatial cluster, boosting priority—especially near hospitals (`1.5x`).
4. **Assign:** The Admin Dashboard displays the prioritized queue routed automatically to the owning department (`Sanitation`, `Parks/Horticulture`, `Traffic police`, `Public works`, etc.).
5. **Reroute:** Commuters and emergency drivers search routes via OSRM; blocked routes are penalized (3x in **Emergency Mode**), while clean, clear routes earn the **Cleaner Route** tag and trigger nearby alerts.
6. **Resolved:** Field officers mark the issue cleared, closing the SLA loop and updating the live map in real time.

## 3. Why FreeFlow Wins (25s)
- Google Maps shows traffic; Swachhata/FixMyStreet collects disconnected complaints.
- **FreeFlow connects both:** showing the **cause**, the **owning department**, and the **clearance time** while steering vehicles around obstructions.

## 4. Impact & Sustainability (35s)
- **Metrics:** Report-to-assignment time, average clearance time, verified reports, route minutes saved, repeat-dumping hotspots reduced.
- **UN SDGs:** SDG 11 (Sustainable Cities), SDG 3 (Health & Emergency Response), SDG 9 (Resilient Infrastructure).
- **Revenue Model:** Municipal SaaS, hyperlocal shop proximity offers, planner analytics, and fleet/ambulance routing APIs.
