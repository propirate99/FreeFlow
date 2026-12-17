## Summary

<!-- Describe what this PR changes and why. -->

Fixes #

## Component

- [ ] PWA Client (Camera / GPS / Live Map / Route UI)
- [ ] Supabase (SQL Schema / PostGIS / RLS / Edge Functions)
- [ ] Gemini Vision AI Integration & Fallback
- [ ] Clustering / Priority Engine / Department Routing
- [ ] OSRM Route Penalty / Emergency Mode
- [ ] Admin Dashboard / SLA Tracker / CSV Export
- [ ] Local Shop Offers / Alerts
- [ ] Documentation / Templates / CI

## Hackathon Demo & Quality Checklist

- [ ] Tested locally against the core loop (`Snap -> AI verify -> Cluster -> Assign -> Reroute -> Resolved`)
- [ ] No `.env` files, `GEMINI_API_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` secrets committed or exposed in `VITE_*` variables
- [ ] External API failures handled gracefully (Gemini fallback JSON / OSRM throttling <= 1 req/s & cached route)
- [ ] Screenshots or short screen recording attached (for UI changes)

## Screenshots / Verification Output

<!-- Paste screenshots or command output verifying your change. -->
