import { describe, expect, it } from "vitest";
import { getCategoryMeta } from "../src/config/categories";
import { getSlaHours } from "../config/priority";
import { addDemoReport, getDemoReports, updateDemoDepartment, updateDemoStatus } from "../src/core/demoStore";
import { computeMetrics, formatDurationMs } from "../src/features/admin/Metrics";
import { isSlaBreached } from "../src/features/admin/ReportTable";
import { nearestShopInRadius, SEED_SHOPS } from "../src/features/ads/ShopOfferCard";
import { countWasteSpotsByRoute, getCleanestRouteIds } from "../src/features/cleanliness/CleanRouteTag";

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

describe("Task 2 metrics, shop offers, and clean route helpers", () => {
  it("computes clearance time, SLA breaches, and department breakdown", () => {
    const now = Date.parse("2026-12-17T12:00:00Z");
    const sample = getDemoReports().slice(0, 2);
    const openOverdue = {
      ...sample[0],
      id: "sla-1",
      severity: 5,
      department: "Traffic Police" as const,
      status: "open" as const,
      created_at: new Date(now - 3 * 3_600_000).toISOString(),
      resolved_at: null,
    };
    const resolvedFast = {
      ...sample[1],
      id: "res-1",
      severity: 3,
      department: "Parks" as const,
      status: "resolved" as const,
      created_at: new Date(now - 135 * 60_000).toISOString(),
      resolved_at: new Date(now).toISOString(),
    };

    expect(getSlaHours(5)).toBe(2);
    expect(formatDurationMs(135 * 60_000)).toBe("2h 15m");

    const computed = computeMetrics([openOverdue, resolvedFast], now);
    expect(computed.slaBreaches).toBe(1);
    expect(computed.avgClearanceFormatted).toBe("2h 15m");
    expect(computed.openCount).toBe(1);
    expect(computed.resolvedCount).toBe(1);
    expect(computed.byDepartment).toHaveLength(2);
  });

  it("picks nearest shop within radius and counts cleanliness spots per route", () => {
    const match = nearestShopInRadius({ lat: 12.972, lng: 77.5952 }, SEED_SHOPS);
    expect(match?.shop.id).toBe("shop-1");

    const routeClean = {
      id: "clean",
      geometry: [[12.98, 77.61], [12.982, 77.612]] as [number, number][],
      distance: 500,
      duration: 120,
      blockageCount: 0,
      blockingReportIds: [],
      blockedReports: [],
      penalty: 0,
      cost: 120,
      isBlocked: false,
      timeSavedVsFastest: 0,
      isBest: true,
    };
    const routeDirty = {
      ...routeClean,
      id: "dirty",
      geometry: [[12.971, 77.594], [12.973, 77.596]] as [number, number][],
      isBest: false,
    };

    const wasteReports = [
      { lat: 12.972, lng: 77.595, status: "open" as const, type: "cleanliness" as const },
    ];
    const wasteMap = countWasteSpotsByRoute([routeClean, routeDirty], wasteReports);
    expect(wasteMap.clean).toBe(0);
    expect(wasteMap.dirty).toBe(1);
    expect(Array.from(getCleanestRouteIds(wasteMap))).toEqual(["clean"]);
  });
});
