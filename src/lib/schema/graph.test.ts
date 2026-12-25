import { describe, expect, it } from "vitest";
import {
  countRelationships,
  getNeighbourhood,
  getRelationships,
  getRollupsReading,
  matchesSearch,
} from "./graph";
import type { DataSource, Property } from "./types";

const prop = (id: string, extra: Partial<Property> = {}): Property => ({
  id, name: id, type: "rich_text", description: null, ...extra,
});
const relation = (id: string, targetId: string, syncedPropertyId: string | null = null) =>
  prop(id, { type: "relation", relation: { targetId, syncedPropertyId } });
const source = (id: string, properties: Property[] = []): DataSource => ({
  id, properties, databaseId: null, title: id, emoji: null, description: null, url: null, location: null, accessible: true,
});

describe("getRelationships", () => {
  it("merges both sides of a two-way relation", () => {
    const result = getRelationships([
      source("a", [relation("toB", "b", "toA")]),
      source("b", [relation("toA", "a", "toB")]),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ sourceId: "a", targetId: "b", targetPropertyId: "toA" });
  });

  it("keeps one-way relations and separate relations between the same pair", () => {
    const result = getRelationships([source("a", [relation("x", "b"), relation("y", "b")]), source("b")]);
    expect(result.map((r) => r.targetPropertyId)).toEqual([null, null]);
  });

  it("draws a self-relation such as parent and sub-item once", () => {
    const result = getRelationships([
      source("a", [relation("parent", "a", "child"), relation("child", "a", "parent")]),
    ]);
    expect(result).toHaveLength(1);
  });

  it("treats a two-way relation as one-way when the other side is unreadable", () => {
    const result = getRelationships([source("a", [relation("toB", "b", "gone")]), source("b")]);
    expect(result[0].targetPropertyId).toBeNull();
  });

  it("skips targets that are not in the workspace, and empty input", () => {
    expect(getRelationships([source("a", [relation("x", "missing")])])).toEqual([]);
    expect(getRelationships([])).toEqual([]);
  });
});

describe("neighbourhood and counts", () => {
  const relationships = getRelationships([
    source("a", [relation("x", "b"), relation("self", "a")]),
    source("b", [relation("y", "c")]),
    source("c"),
  ]);

  it("includes only direct neighbours", () => {
    expect([...getNeighbourhood("a", relationships)].sort()).toEqual(["a", "b"]);
    expect([...getNeighbourhood("alone", relationships)]).toEqual(["alone"]);
  });

  it("counts a self-relation once", () => {
    expect(countRelationships(relationships).get("a")).toBe(2);
    expect(countRelationships(relationships).get("alone")).toBeUndefined();
  });
});

describe("getRollupsReading", () => {
  const rollup = (relationPropertyId: string) =>
    prop("total", {
      type: "rollup",
      rollup: { relationPropertyId, relationName: "x", targetPropertyId: "price", targetName: "Price", calculation: "sum" },
    });

  it("finds rollups that reach the data source through a relation", () => {
    const uses = getRollupsReading("b", [source("a", [relation("x", "b"), rollup("x")]), source("b")]);
    expect(uses).toMatchObject([{ dataSource: { id: "a" }, readsPropertyId: "price" }]);
  });

  it("ignores rollups whose relation was deleted", () => {
    expect(getRollupsReading("b", [source("a", [rollup("gone")])])).toEqual([]);
  });
});

describe("matchesSearch", () => {
  const tasks = { ...source("Tasks", [prop("Due date")]), location: "Home" };
  it.each([["task", true], [" DUE ", true], ["home", true], ["", true], ["zebra", false]])(
    "%j -> %s",
    (query, expected) => expect(matchesSearch(tasks, query)).toBe(expected),
  );
});
