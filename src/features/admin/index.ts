import { registerFeature } from "@core/registry";
import { Dashboard } from "./Dashboard";

export function registerAdminFeature() {
  registerFeature({
    id: "admin",
    label: "Admin",
    icon: "🏛️",
    order: 70,
    route: "/admin",
    Panel: Dashboard,
  });
}

export { Dashboard };
