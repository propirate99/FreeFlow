import type { ReportCategory, ReportType } from "../src/core/types";

export interface CategoryMeta {
  id: ReportCategory;
  label: string;
  type: ReportType;
  department: string;
  severityWeight: number;
  icon: string;
  color: string;
}

export const CATEGORIES: Record<ReportCategory, CategoryMeta> = {
  drainage: {
    id: "drainage",
    label: "Drainage Overflow",
    type: "cleanliness",
    department: "Sanitation",
    severityWeight: 1.2,
    icon: "🌊",
    color: "#0284c7",
  },
  waste: {
    id: "waste",
    label: "Waste Dumping",
    type: "cleanliness",
    department: "Sanitation",
    severityWeight: 1.0,
    icon: "🗑️",
    color: "#ca8a04",
  },
  fallen_tree: {
    id: "fallen_tree",
    label: "Fallen Tree",
    type: "blockage",
    department: "Parks/Horticulture",
    severityWeight: 1.4,
    icon: "🌳",
    color: "#16a34a",
  },
  accident: {
    id: "accident",
    label: "Road Accident",
    type: "blockage",
    department: "Traffic police",
    severityWeight: 1.6,
    icon: "🚨",
    color: "#dc2626",
  },
  construction: {
    id: "construction",
    label: "Road Construction",
    type: "blockage",
    department: "Public works",
    severityWeight: 1.1,
    icon: "🚧",
    color: "#ea580c",
  },
  festival: {
    id: "festival",
    label: "Event / Festival",
    type: "blockage",
    department: "Police permissions",
    severityWeight: 1.0,
    icon: "🎪",
    color: "#9333ea",
  },
  property_damage: {
    id: "property_damage",
    label: "Property Damage",
    type: "blockage",
    department: "Civic maintenance",
    severityWeight: 1.1,
    icon: "🧱",
    color: "#475569",
  },
};

export function getDepartmentForCategory(category: ReportCategory): string {
  return CATEGORIES[category]?.department ?? "Civic maintenance";
}
