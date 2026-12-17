import { registerFeature } from '@core/registry';
import { LiveMapScreen } from './LiveMapScreen';

export function registerMapFeature() {
  registerFeature({
    id: 'map',
    label: 'Live Map',
    icon: '🗺️',
    order: 10,
    route: '/map',
    Panel: LiveMapScreen,
  });
}

export { LiveMapScreen };
export { LiveReportsLayer, ReportBottomSheet } from './LiveReportsLayer';
export { useRealtimeReports } from './useRealtimeReports';
