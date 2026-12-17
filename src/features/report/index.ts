import { registerFeature } from '@core/registry';
import { ReportScreen } from './ReportScreen';

export function registerReportFeature() {
  registerFeature({
    id: 'report',
    label: 'Report',
    icon: '📷',
    order: 20,
    route: '/report',
    Panel: ReportScreen,
  });
}

export { ReportScreen };
export { CameraCapture } from './CameraCapture';
export { CategoryChips } from './CategoryChips';
export { useGeolocation } from './useGeolocation';
export { useReportSubmit } from './useReportSubmit';
