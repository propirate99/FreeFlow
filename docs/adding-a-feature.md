# Adding a Feature Module

FreeFlow keeps hackathon features decoupled via `src/core/registry.ts` and `src/core/eventBus.ts` so teammates can build in parallel without merge conflicts.

## Steps

1. **Add a feature flag** in `config/features.ts` (e.g., `enableMyFeature: true`).
2. **Create a folder** under `src/features/<feature-name>/`:
   - UI component(s) and hooks
   - `index.ts` exporting `register<FeatureName>Feature()`
3. **Register the module** using `registerFeature()`:
   ```ts
   import { registerFeature } from "@core/registry";
   import { MyPanel } from "./MyPanel";

   export function registerMyFeature() {
     registerFeature({
       id: "my-feature",
       label: "My Feature",
       icon: "✨",
       order: 80,
       route: "/my-feature",
       Panel: MyPanel,
     });
   }
   ```
4. **Wire registration** inside `src/App.tsx` gated behind `FEATURE_FLAGS`.
5. **Communicate across features** via `eventBus` (`src/core/eventBus.ts`) instead of direct imports between feature folders.
6. **Add unit tests** in `tests/` and verify with `npm test` and `npm run build`.
