# Adding a Feature Module to FreeFlow

FreeFlow keeps hackathon features decoupled via `src/core/registry.ts` and `src/core/eventBus.ts` so teammates can build in parallel without merge conflicts.

## Steps

1. **Add a feature flag** in `config/features.ts` (re-exported via `src/config/features.ts`).
2. **Create your feature folder** under `src/features/<your-feature>/` with its hook(s), UI component(s), and an `index.ts`/`index.tsx` entry file.
3. **Register the module** using `registerFeature({ id, routes, navItem, mapLayers, onEvent })` (or `FeatureModule`) from `src/core/registry.ts`.
4. **Subscribe or emit cross-feature events** cleanly through `src/core/eventBus.ts` (`report:created`, `report:resolved`, `route:started`, `report:submitted`, `toast:show`) so features never import each other directly.
5. **Import your registration call** once in `src/core/bootstrapFeatures.ts` — `App.tsx` automatically mounts registered `routes`, nav items, and map layers.
6. **Add unit tests** in `tests/` and verify with `npm test` and `npm run build`.
