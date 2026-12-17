import { registerFeature } from "@core/registry";
import { CameraCapture } from "./CameraCapture";

export function registerReportFeature() {
  registerFeature({
    id: "report",
    label: "Report",
    icon: "📷",
    order: 20,
    route: "/report",
    Panel: CameraCapture,
  });
}

export { CameraCapture };
