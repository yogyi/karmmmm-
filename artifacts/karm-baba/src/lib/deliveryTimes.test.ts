import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { deliveryGroup, formatDays, formatWeeks, sampleDays, type CarDelivery } from "./deliveryTimes";

describe("delivery times", () => {
  it("groups listings the way the delivery guide does", () => {
    expect(deliveryGroup({ name: "TAJ Steam", tags: ["basmati"], categoryName: "Agriculture" })).toBe("rice");
    expect(deliveryGroup({ name: "Turmeric", categoryName: "Agriculture" })).toBe("agri");
    expect(deliveryGroup({ name: "Mink Blanket 33", categoryName: "Textiles" })).toBe("home");
    expect(deliveryGroup({ name: "Cotton Fabric", categoryName: "Textiles" })).toBe("textiles");
    expect(deliveryGroup({ name: "Brezza", categoryName: "Automotive" })).toBeNull();
    expect(deliveryGroup({ name: "LED Bulb", categoryName: "Electrical" })).toBeNull();
  });

  it("picks sample days by country", () => {
    const rice = { name: "Basmati Rice", categoryName: "Agriculture" };
    expect(sampleDays(rice, "India")).toEqual([5, 9]);
    expect(sampleDays(rice, "Qatar")).toEqual([7, 10]);
    expect(sampleDays(rice, "Japan")).toBeNull();
  });

  it("formats ranges, adding months to long waits", () => {
    expect(formatDays([7, 15])).toBe("7–15 days");
    expect(formatWeeks([4, 4])).toBe("4 weeks");
    expect(formatWeeks([1, 2])).toBe("1–2 weeks");
    expect(formatWeeks([26, 39])).toBe("26–39 weeks (about 6–9 months)");
  });

  it("has valid car data", () => {
    const file = path.resolve(__dirname, "../../public/car-delivery-times.json");
    const cars = Object.values(JSON.parse(readFileSync(file, "utf8")) as Record<string, CarDelivery>);
    expect(cars.length).toBe(306);
    for (const car of cars) {
      for (const range of [car.delhi, car.punjab]) {
        if (range) expect(range[0] > 0 && range[1] >= range[0]).toBe(true);
      }
    }
  });
});
