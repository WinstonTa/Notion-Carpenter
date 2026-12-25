import { describe, expect, it } from "vitest";
import { normalizeDataSource, normalizeId } from "./normalize";
import { rawDataSource, rawProperty, relationTo } from "@/test/notion-fixtures";

describe("normalizeDataSource", () => {
  it("reads relations, rollups, formulas and options", () => {
    const { properties } = normalizeDataSource(
      rawDataSource("aa-11", {
        Zeta: rawProperty("status", { options: [{ name: "Done" }], groups: [] }, "z"),
        Net: rawProperty("formula", { expression: 'prop("A") * 2' }, "f"),
        Sum: rawProperty("rollup", {
          function: "sum", relation_property_id: "r", relation_property_name: "Links",
          rollup_property_id: "p", rollup_property_name: "Price",
        }, "s"),
        Links: relationTo("BB-22", "back", "r"),
        Name: rawProperty("title", {}, "title"),
      }),
    );
    expect(properties.map((p) => p.name)).toEqual(["Name", "Links", "Sum", "Net", "Zeta"]);
    expect(properties[1].relation).toEqual({ targetId: "bb22", syncedPropertyId: "back" });
    expect(properties[2].rollup).toMatchObject({ targetName: "Price", calculation: "sum" });
    expect(properties[3].formula).toBe('prop("A") * 2');
    expect(properties[4].options).toEqual(["Done"]);
  });

  it("marks one-way relations as having no synced property", () => {
    const { properties } = normalizeDataSource(rawDataSource("a", { L: relationTo("b") }));
    expect(properties[0].relation?.syncedPropertyId).toBeNull();
  });

  it("names untitled databases and tolerates empty or unknown schemas", () => {
    const raw = rawDataSource("a", { New: rawProperty("some_future_type", {}) });
    raw.title = [];
    const result = normalizeDataSource(raw);
    expect(result.title).toBe("Untitled database");
    expect(result.properties[0].type).toBe("some_future_type");
    expect(normalizeDataSource(rawDataSource("b", {})).properties).toEqual([]);
  });
});

it("normalizeId ignores dashes and case", () => {
  expect(normalizeId("AB-cd-12")).toBe(normalizeId("abcd12"));
});
