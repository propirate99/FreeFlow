import L from 'leaflet';

// Bind L onto globalThis before leaflet.markercluster evaluates in Vite ESM
const globalScope = globalThis as unknown as { L?: typeof L };
globalScope.L = L;

export default L;
