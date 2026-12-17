# Security & Privacy Policy

## Reporting a Vulnerability

If you discover a security vulnerability or accidental secret exposure in **FreeFlow**, please report it responsibly rather than opening a public issue with exploit details:

1. Use GitHub Private Vulnerability Reporting at:
   https://github.com/propirate99/FreeFlow/security/advisories/new
2. If private advisories are not enabled on the repository yet, open a minimal issue asking a maintainer from **Team OG** (`@propirate99`) for a private contact channel without posting sensitive details publicly.

We aim to acknowledge reports promptly and remediate confirmed issues as quickly as possible.

---

## Built-In Security & Privacy Principles

Because FreeFlow processes citizen camera captures and GPS coordinates in public spaces, contributors must preserve these safeguards:

1. **No Secret Leakage:**
   - `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` must **only** be stored in server-side / Supabase Edge Function secrets, never in client-side `VITE_*` variables or committed files.
   - Rotate any API key immediately if committed accidentally.
2. **Anti-Spoofing Controls:**
   - Citizen reporting uses live in-app camera capture (no arbitrary gallery file picker), server-side timestamps, GPS accuracy validation (`<= 100 m`), Gemini Vision authenticity checks (`is_real`), and duplicate-photo hash detection.
3. **Citizen Privacy:**
   - Commit to blurring faces and vehicle number plates before public/dashboard display where applicable.
   - Store minimal location data needed for incident clustering and active nearby alerts, and obtain explicit user consent for camera and GPS access.
4. **Row Level Security (RLS):**
   - Enable Postgres RLS on all Supabase tables (`users`, `reports`, `shops`, `user_locations`) so citizens can only modify their own submissions while department status updates and resolution assignments are restricted to authorized `officer` roles.
