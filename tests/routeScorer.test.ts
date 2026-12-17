import { describe, expect, it } from "vitest";
import type {
  CivicReport,
  Report,
  RouteCandidate,
  RouteOption,
  TupleRouteOption,
} from "../src/core/types";
import { buildCachedDemoRoutes } from "../src/features/routing/providers/osrm";
import { pickBest, pickEmergency, scoreRoutes } from "../src/features/routing/routeScorer";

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

  it("scores OSRM RouteOptions by category weight and emergency multiplier", () => {
    const activeIncident: Report = {
      id: "rep-live-1",
      image_url: "",
      lat: 12.9716,
      lng: 77.5946,
      gps_accuracy: 10,
      category: "accident",
      type: "blockage",
      severity: 5,
      ai_description: "Major accident",
      cluster_count: 2,
      priority: 95,
      department: "Traffic Police",
      status: "open",
      created_at: new Date().toISOString(),
      assigned_at: null,
      resolved_at: null,
    };

    const routeThroughAccident: RouteOption = {
      id: "direct",
      distance: 1800,
      duration: 240,
      geometry: [
        { lat: 12.97, lng: 77.5946 },
        { lat: 12.973, lng: 77.5946 },
      ],
    };

    const cleanBypass: RouteOption = {
      id: "bypass",
      distance: 2400,
      duration: 320,
      geometry: [
        { lat: 12.97, lng: 77.605 },
        { lat: 12.973, lng: 77.605 },
      ],
    };

    const normalScored = scoreRoutes([routeThroughAccident, cleanBypass], [activeIncident], "normal");
    expect(normalScored[0].id).toBe("bypass");
    expect(normalScored[0].isBest).toBe(true);

    const emergencyScored = scoreRoutes([routeThroughAccident, cleanBypass], [activeIncident], "emergency");
    const blockedEmergency = emergencyScored.find((r) => r.id === "direct")!;
    expect(blockedEmergency.blockageCount).toBe(1);
    expect(blockedEmergency.cost).toBe(240 + 5 * 5 * 45 * 3);
  });

  it("builds deterministic cached demo fallback routes", () => {
    const fallback = buildCachedDemoRoutes(
      { lat: 12.9716, lng: 77.5946 },
      { lat: 12.978, lng: 77.605 },
    );
    expect(fallback).toHaveLength(2);
    expect(fallback[0].geometry.length).toBeGreaterThanOrEqual(2);
  });
});

describe("routeScorer tuple geometry & timeSavedVsFastest", () => {
  const DIRECT_TUPLE_ROUTE: TupleRouteOption = {
    id: "direct",
    geometry: [
      [12.9756, 77.6066],
      [12.9756, 77.612],
    ],
    duration: 300,
    distance: 600,
  };

  const ALT_TUPLE_ROUTE: TupleRouteOption = {
    id: "detour",
    geometry: [
      [12.9756, 77.6066],
      [12.978, 77.6093],
      [12.9756, 77.612],
    ],
    duration: 420,
    distance: 850,
  };

  it("penalises a route within 50 m of an active blockage so a clear alternative wins", () => {
    const blockage = {
      id: "rep-1",
      lat: 12.97578,
      lng: 77.6093,
      severity: 4,
      status: "open" as const,
    };

    const scored = scoreRoutes([DIRECT_TUPLE_ROUTE, ALT_TUPLE_ROUTE], [blockage], "normal");
    const best = pickBest(scored);

    expect(best?.id).toBe("detour");
    expect(best?.isBlocked).toBe(false);
    expect(best?.timeSavedVsFastest).toBe(120);

    const blocked = scored.find((r) => r.id === "direct");
    expect(blocked?.isBlocked).toBe(true);
    expect(blocked?.blockageCount).toBe(1);
    expect(blocked?.blockedReports).toEqual(["rep-1"]);
    expect(blocked?.penalty).toBe(240);
  });

  it("leaves a route 80 m away from a blockage unaffected", () => {
    const nearbyButOutside = {
      id: "rep-80m",
      lat: 12.97632,
      lng: 77.6093,
      severity: 5,
      status: "open" as const,
    };

    const scored = scoreRoutes([DIRECT_TUPLE_ROUTE, ALT_TUPLE_ROUTE], [nearbyButOutside], "normal");
    const best = pickBest(scored);

    expect(best?.id).toBe("direct");
    expect(best?.isBlocked).toBe(false);
    expect(best?.blockageCount).toBe(0);
    expect(best?.penalty).toBe(0);
  });

  it("weights tuple-route blockages 3x heavier in emergency mode and counts each active report once", () => {
    const minorBlockage = {
      id: "rep-minor",
      lat: 12.9757,
      lng: 77.6093,
      severity: 1,
      status: "open" as const,
    };

    const normalBest = pickBest(scoreRoutes([DIRECT_TUPLE_ROUTE, ALT_TUPLE_ROUTE], [minorBlockage], "normal"));
    const emergencyBest = pickEmergency([DIRECT_TUPLE_ROUTE, ALT_TUPLE_ROUTE], [minorBlockage]);

    expect(normalBest?.id).toBe("direct");
    expect(emergencyBest?.id).toBe("detour");
    expect(emergencyBest?.timeSavedVsFastest).toBe(60);

    const zigzagRoute: TupleRouteOption = {
      id: "zigzag",
      geometry: [
        [12.9756, 77.6066],
        [12.9756, 77.6093],
        [12.97565, 77.6093],
        [12.97565, 77.612],
      ],
      duration: 200,
      distance: 620,
    };
    const active = { id: "active-1", lat: 12.97562, lng: 77.6093, severity: 2, status: "open" as const };
    const resolved = { id: "resolved-1", lat: 12.97562, lng: 77.6093, severity: 5, status: "resolved" as const };

    const [scored] = scoreRoutes([zigzagRoute], [active, resolved], "normal");
    expect(scored.blockageCount).toBe(1);
    expect(scored.blockedReports).toEqual(["active-1"]);
    expect(scored.penalty).toBe(120);
  });
});
