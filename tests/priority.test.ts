import { describe, expect, it } from "vitest";
import { getDepartmentForCategory } from "../config/categories";
import { computePriorityScore } from "../config/priority";

describe("computePriorityScore", () => {
  it("calculates baseline priority as severity * (1 + cluster_count) * road_factor", () => {
    const score = computePriorityScore({
      severity: 4,
      clusterCount: 2,
      roadFactor: 1.5,
      nearHospital: false,
    });
    expect(score).toBe(18);
  });

  it("applies 1.5x multiplier when incident is near a hospital", () => {
    const score = computePriorityScore({
      severity: 4,
      clusterCount: 2,
      roadFactor: 1.0,
      nearHospital: true,
    });
    expect(score).toBe(18); // 4 * 3 * 1.0 * 1.5
  });
});

describe("getDepartmentForCategory", () => {
  it("maps each civic category to the responsible municipal department", () => {
    expect(getDepartmentForCategory("drainage")).toBe("Sanitation");
    expect(getDepartmentForCategory("waste")).toBe("Sanitation");
    expect(getDepartmentForCategory("fallen_tree")).toBe("Parks/Horticulture");
    expect(getDepartmentForCategory("accident")).toBe("Traffic police");
    expect(getDepartmentForCategory("construction")).toBe("Public works");
    expect(getDepartmentForCategory("festival")).toBe("Police permissions");
    expect(getDepartmentForCategory("property_damage")).toBe("Civic maintenance");
  });
});
