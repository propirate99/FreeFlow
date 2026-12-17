# Architecture Overview

FreeFlow uses a **modular, feature-registry React PWA architecture** backed by **Supabase (Postgres + PostGIS + Realtime + Storage + Edge Functions)**, **Gemini Vision**, and **OSRM + Nominatim**.

## Layer Boundaries

1. **`config/`**: Declarative domain tables (`categories.ts`, `priority.ts`, `features.ts`) shared by the frontend, scripts, and tests.
2. **`src/core/`**: Feature-agnostic platform primitives:
   - `supabase.ts`: Singleton Supabase client.
   - `auth/`: Auth context & demo role switcher (`citizen`, `officer`, `shop`).
   - `geo.ts`: Haversine, bounding box, bearing, and point-to-polyline distance helpers.
   - `eventBus.ts`: Typed pub/sub bus (`report:submitted`, `report:updated`, `route:selected`, `alert:nearby`, `toast:show`).
   - `registry.ts`: `registerFeature()` plugin registry loaded dynamically by `src/App.tsx`.
3. **`src/ui/`**: Reusable UI primitives (`Button`, `BottomSheet`, `Toast`, `MapView` Leaflet wrapper).
4. **`src/services/`**: Pluggable external adapters (`AIProvider` with `GeminiAIProvider` + `MockAIProvider` fallback; Nominatim throttled geocoding).
5. **`src/features/`**: Isolated vertical slices (`report`, `map`, `routing`, `alerts`, `ads`, `cleanliness`, `admin`).
6. **`supabase/`**: Versioned SQL migrations (`001`–`004`), Deno Edge Functions (`analyze-report`, `notify-nearby`), and demo `seed.sql`.

## Swapping External Providers

- **Routing:** `src/features/routing/providers/index.ts` exports `routingProvider`. Swap `OsrmRoutingProvider` for Google Maps or Mapbox without changing `routeScorer.ts` or UI components.
- **Vision AI:** `src/services/ai/index.ts` wraps `AIProvider`. If `GeminiAIProvider` fails or exceeds quota, `MockAIProvider` prevents demo breakage when `FEATURE_FLAGS.useMockAIOnError` is enabled.
