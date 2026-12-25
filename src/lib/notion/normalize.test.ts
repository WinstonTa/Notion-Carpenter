import { describe, expect, it } from "vitest";
import { normalizeDataSource, normalizeId, normalizePropertyId } from "./normalize";
import { getRelationships, getRollupsReading } from "../schema/graph";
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

describe("property IDs", () => {
  it("decodes encoded IDs and leaves decoded ones alone", () => {
    expect(normalizePropertyId("IG%7Be")).toBe("IG{e");
    expect(normalizePropertyId("IG{e")).toBe("IG{e");
    expect(normalizePropertyId("a%")).toBe("a%");
  });

  it("matches a rollup to its relation when Notion encodes only one of them", () => {
    const invoices = normalizeDataSource(
      rawDataSource("a", {
        Orders: relationTo("b", "x%7Cy", "IG%7Be"),
        Total: rawProperty("rollup", {
          function: "sum", relation_property_id: "IG{e", relation_property_name: "Orders",
          rollup_property_id: "p|q", rollup_property_name: "Price",
        }),
      }),
    );
    const orders = normalizeDataSource(
      rawDataSource("b", { Price: rawProperty("number", {}, "p%7Cq"), Invoice: relationTo("a", "IG%7Be", "x%7Cy") }),
    );
    const [use] = getRollupsReading("b", [invoices, orders]);
    expect(use.property.name).toBe("Total");
    expect(orders.properties.find((p) => p.id === use.readsPropertyId)?.name).toBe("Price");
    expect(getRelationships([invoices, orders])).toHaveLength(1);
  });
});
