import type { ELK } from "elkjs/lib/elk-api";
import type { DataSource, Property, Relationship } from "./types";

export const CARD_WIDTH = 264;
export const HEADER_HEIGHT = 46;
export const ROW_HEIGHT = 26;
export const FOOTER_HEIGHT = 28;
const CARD_PADDING = 6;

export type Position = { x: number; y: number };

const isLink = (p: Property) => p.type === "title" || !!p.relation || !!p.rollup || p.formula !== undefined;

/** Relations always stay visible, because lines attach to their rows. */
export function visibleProperties(dataSource: DataSource, showAll: boolean): Property[] {
  return showAll ? dataSource.properties : dataSource.properties.filter(isLink);
}

/** Card heights are computed, not measured, so the layout can run before anything renders. */
export function cardHeight(dataSource: DataSource, showAll: boolean): number {
  const rows = visibleProperties(dataSource, showAll).length;
  const hasFooter = rows < dataSource.properties.length || !dataSource.accessible;
  return HEADER_HEIGHT + rows * ROW_HEIGHT + (hasFooter ? FOOTER_HEIGHT : 0) + CARD_PADDING;
}

export async function layoutCards(
  elk: Pick<ELK, "layout">,
  dataSources: DataSource[],
  relationships: Relationship[],
  showAll: boolean,
): Promise<Map<string, Position>> {
  const ids = new Set(dataSources.map((d) => d.id));
  const result = await elk.layout({
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.aspectRatio": "1.6",
      "elk.spacing.nodeNode": "36",
      "elk.spacing.componentComponent": "64",
      "elk.layered.spacing.nodeNodeBetweenLayers": "110",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
    },
    children: dataSources.map((d) => ({ id: d.id, width: CARD_WIDTH, height: cardHeight(d, showAll) })),
    edges: relationships
      .filter((r) => r.sourceId !== r.targetId && ids.has(r.sourceId) && ids.has(r.targetId))
      .map((r) => ({ id: r.id, sources: [r.sourceId], targets: [r.targetId] })),
  });
  return new Map((result.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }]));
}

export type Side = "left" | "right";

/** Which card edges a line should leave from and arrive at, so it takes the short way round. */
export function lineSides(sourceX: number, targetX: number): [Side, Side] {
  if (targetX - sourceX >= CARD_WIDTH) return ["right", "left"];
  if (sourceX - targetX >= CARD_WIDTH) return ["left", "right"];
  return ["right", "right"];
}
