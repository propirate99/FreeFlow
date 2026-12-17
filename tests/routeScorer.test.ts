import { describe, expect, it } from "vitest";
import type { CivicReport, RouteCandidate } from "../src/core/types";
import { scoreRoutes } from "../src/features/routing/routeScorer";

const baseReport: CivicReport = {
  id: "r1",
  image_url: "",
  lat: 12.31,
  lng: 76.65,
  gps_accuracy: 12,
  category: "fallen_tree",
  type: "blockage",
  severity: 4,
  is_real: true,
  ai_description: "Tree blocking main road",
  priority: 12,
  department: "Parks/Horticulture",
  status: "open",
  created_at: new Date().toISOString(),
};

const blockedRoute: RouteCandidate = {
  id: "blocked",
  summary: "Direct Main Rd",
  durationSec: 300,
  distanceMeters: 2000,
  coordinates: [
    { lat: 12.305, lng: 76.65 },
    { lat: 12.315, lng: 76.65 },
  ],
};

const clearDetour: RouteCandidate = {
  id: "clear",
  summary: "Bypass Ave",
  durationSec: 420,
  distanceMeters: 2600,
  coordinates: [
    { lat: 12.305, lng: 76.655 },
    { lat: 12.315, lng: 76.655 },
  ],
};

describe("scoreRoutes", () => {
  it("penalizes routes passing within 50m of an active blockage and recommends the clear route", () => {
    const scored = scoreRoutes([blockedRoute, clearDetour], [baseReport]);
    const blocked = scored.find((r) => r.id === "blocked")!;
    const clear = scored.find((r) => r.id === "clear")!;

    expect(blocked.blockagesHit).toBe(1);
    expect(blocked.penaltySec).toBe(360); // severity 4 * 90s
    expect(blocked.totalCostSec).toBe(660);
    expect(clear.blockagesHit).toBe(0);
    expect(clear.isRecommended).toBe(true);
    expect(clear.isCleanerRoute).toBe(true);
  });

  it("applies 3x blockage penalty in emergency mode", () => {
    const scored = scoreRoutes([blockedRoute, clearDetour], [baseReport], {
      emergencyMode: true,
    });
    const blocked = scored.find((r) => r.id === "blocked")!;

    expect(blocked.penaltySec).toBe(1080); // severity 4 * 90s * 3
    expect(blocked.totalCostSec).toBe(1380);
  });

  it("ignores resolved and rejected reports when scoring routes", () => {
    const resolvedReport: CivicReport = { ...baseReport, status: "resolved" };
    const scored = scoreRoutes([blockedRoute, clearDetour], [resolvedReport]);
    const blocked = scored.find((r) => r.id === "blocked")!;

    expect(blocked.blockagesHit).toBe(0);
    expect(blocked.penaltySec).toBe(0);
    expect(blocked.isRecommended).toBe(true);
  });
});
