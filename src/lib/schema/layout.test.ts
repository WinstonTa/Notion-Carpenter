import ELK from "elkjs/lib/elk.bundled.js";
import { describe, expect, it } from "vitest";
import { sampleWorkspace } from "../sample-workspace";
import { getRelationships } from "./graph";
import { propertyNote, typeName } from "./labels";
import { CARD_WIDTH, cardHeight, layoutCards, lineSides, rankFromHubs, visibleProperties } from "./layout";

const { dataSources } = sampleWorkspace;
const relationships = getRelationships(dataSources);

describe("layoutCards", () => {
  it.each([true, false])("places every card without overlaps (showAll %s)", async (showAll) => {
    const positions = await layoutCards(new ELK(), dataSources, relationships, showAll);
    expect(positions.size).toBe(dataSources.length);
    const boxes = dataSources.map((d) => ({ ...positions.get(d.id)!, h: cardHeight(d, showAll) }));
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        const apart = a.x + CARD_WIDTH <= b.x || b.x + CARD_WIDTH <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }),
    );
  });

  it("handles an empty workspace and ignores lines to hidden cards", async () => {
    expect((await layoutCards(new ELK(), [], [], true)).size).toBe(0);
    expect((await layoutCards(new ELK(), dataSources.slice(0, 1), relationships, true)).size).toBe(1);
  });
});

describe("rankFromHubs", () => {
  const links: [string, string][] = [["a", "hub"], ["hub", "b"], ["c", "hub"], ["b", "far"]];
  const ids = ["a", "b", "c", "far", "hub", "alone"];

  it("counts steps away from the most connected card", () => {
    expect(Object.fromEntries(rankFromHubs(ids, links, false))).toEqual({ hub: 0, a: 1, b: 1, c: 1, far: 2, alone: 0 });
  });

  it("splits neighbours across both sides and keeps each branch on its side", () => {
    const ranks = rankFromHubs(ids, links, true);
    expect([ranks.get("a"), ranks.get("b"), ranks.get("c")].sort()).toEqual([-1, -1, 1]);
    expect(ranks.get("far")).toBe(ranks.get("b")! * 2);
  });
});

it("fits the sample workspace without stringing it into one long row", async () => {
  const positions = [...(await layoutCards(new ELK(), dataSources, relationships, true)).values()];
  const width = Math.max(...positions.map((p) => p.x)) + CARD_WIDTH;
  expect(width).toBeLessThan(2200);
});

it("keeps every relation visible when other properties are hidden", () => {
  for (const d of dataSources) {
    const visible = visibleProperties(d, false);
    expect(d.properties.filter((p) => p.relation).every((p) => visible.includes(p))).toBe(true);
  }
});

it("picks the facing sides, or loops round the right when cards share a column", () => {
  expect(lineSides(0, 500)).toEqual(["right", "left"]);
  expect(lineSides(500, 0)).toEqual(["left", "right"]);
  expect(lineSides(0, 20)).toEqual(["right", "right"]);
});

it("describes properties in plain words", () => {
  const projects = dataSources.find((d) => d.id === "projects")!;
  const note = (name: string) =>
    propertyNote(projects.properties.find((p) => p.name === name)!, (id) => dataSources.find((d) => d.id === id)?.title);
  expect(note("Client")).toBe("Companies");
  expect(note("Progress")).toBe("percent checked via Tasks");
  expect(typeName("brand_new_type")).toBe("brand new type");
});
