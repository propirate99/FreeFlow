import { lazy } from 'react';
import { registerFeature } from '@core/registry';

const LazyReportScreen = lazy(() =>
  import('./ReportScreen').then((m) => ({ default: m.ReportScreen })),
);

export function registerReportFeature() {
  registerFeature({
    id: 'report',
    label: 'Report',
    icon: '📷',
    order: 20,
    route: '/report',
    Panel: LazyReportScreen,
  });
}

export { CameraCapture } from './CameraCapture';
export { CategoryChips } from './CategoryChips';
export { useGeolocation } from './useGeolocation';
export { useReportSubmit } from './useReportSubmit';
