# Contributing to FreeFlow

Thank you for building **FreeFlow** with **Team OG** (Tech Avishkar 3.0 — Team ID `OP46`)! This guide keeps parallel hackathon development fast, clean, and merge-conflict free.

---

## Team Ownership Split

To avoid stepping on each other's files during the 24-hour sprint:

- **Member A (Frontend Capture & Live Map):** Camera-only capture, GPS verification UI, storage upload, Realtime map pins, route UI integration.
- **Member B (Backend, AI & Geospatial Engine):** Supabase schema + PostGIS GiST indexes, Gemini Vision Edge Function + fallback JSON, spatial clustering, priority scoring, department routing, nearby alerts.
- **Member C (Admin Dashboard, Routing & Commerce):** Officer queue, assignment/resolution tracker, SLA metrics & CSV export, OSRM route penalty scorer, local shop proximity offers.

---

## Git Workflow

1. **Always branch from an up-to-date `main`:**
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feat/<short-topic>
   ```
2. **Branch naming conventions:**
   - `feat/<feature>` — new capability (e.g., `feat/gemini-edge-fn`, `feat/osrm-penalty`)
   - `fix/<bug>` — bug fixes (e.g., `fix/gps-accuracy-check`)
   - `docs/<topic>` — documentation updates
   - `chore/<task>` — tooling, dependencies, CI, or seed data
3. **Keep commits small and descriptive:**
   Use Conventional Commits style (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).
4. **Open a Pull Request:**
   Use the [Pull Request template](.github/PULL_REQUEST_TEMPLATE.md) and confirm the checklist before merging into `main`.

---

## Security & Hygiene Rules

- **Never commit `.env`, `.env.local`, API keys, or service-role tokens.** Only update `.env.example` with placeholder names.
- Keep `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` exclusively inside Supabase Edge Function secrets or server environments—never prefix them with `VITE_`.
- Throttle requests to public OSRM (`<= 1 req/sec`) and Nominatim APIs and provide cached/fallback demo responses.
- Keep existing comments and schemas consistent with [docs/DESIGN.md](docs/DESIGN.md).
