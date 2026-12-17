import { describe, expect, it } from "vitest";
import { getCategoryMeta } from "../src/config/categories";
import { addDemoReport, getDemoReports, updateDemoDepartment, updateDemoStatus } from "../src/core/demoStore";
import { isSlaBreached } from "../src/features/admin/ReportTable";

describe("getCategoryMeta", () => {
  it("resolves primary category IDs and legacy backend category aliases", () => {
    expect(getCategoryMeta("tree").department).toBe("Parks");
    expect(getCategoryMeta("fallen_tree").id).toBe("tree");
    expect(getCategoryMeta("festival").id).toBe("event");
    expect(getCategoryMeta("property_damage").id).toBe("damage");
  });
});

describe("admin SLA and demoStore workflows", () => {
  it("flags overdue open or high-severity reports as SLA breached", () => {
    const oldOpen = {
      ...getDemoReports()[0],
      status: "open" as const,
      severity: 5,
      created_at: new Date(Date.now() - 5 * 3_600_000).toISOString(),
    };
    const resolvedOld = { ...oldOpen, status: "resolved" as const };

    expect(isSlaBreached(oldOpen)).toBe(true);
    expect(isSlaBreached(resolvedOld)).toBe(false);
  });

  it("supports adding, assigning, and resolving reports in demo mode", () => {
    const id = `test-rep-${Date.now()}`;
    addDemoReport({
      id,
      image_url: "data:image/jpeg;base64,demo",
      lat: 12.97,
      lng: 77.59,
      gps_accuracy: 10,
      category: "waste",
      type: "cleanliness",
      severity: 4,
      ai_description: "Test waste report",
      cluster_count: 1,
      priority: 99,
      department: null,
      status: "open",
      created_at: new Date().toISOString(),
      assigned_at: null,
      resolved_at: null,
    });

    const assigned = updateDemoDepartment(id, "Sanitation");
    expect(assigned?.department).toBe("Sanitation");
    expect(assigned?.status).toBe("assigned");

    const resolved = updateDemoStatus(id, "resolved");
    expect(resolved?.status).toBe("resolved");
    expect(resolved?.resolved_at).toBeTruthy();
  });
});
