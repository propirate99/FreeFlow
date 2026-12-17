import { registerFeature } from '@core/registry';
import { LiveMapScreen } from '@features/map/LiveMapScreen';
import { DestinationSearch } from './DestinationSearch';

export function registerRoutingFeature() {
  registerFeature({
    id: 'routing',
    label: 'Routes',
    icon: '🧭',
    order: 30,
    route: '/routes',
    Panel: LiveMapScreen,
  });
}

export { DestinationSearch };
export { EmergencyToggle } from './EmergencyToggle';
export { RouteLayer } from './RouteLayer';
export { RouteSummary } from './RouteSummary';
export { pickBest, pickEmergency, scoreRoutes } from './routeScorer';
