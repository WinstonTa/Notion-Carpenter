import type { ELK, ElkNode } from "elkjs/lib/elk-api";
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

/**
 * Orders cards outward from the most connected one in each group. Relations have no
 * natural direction, and following the order Notion lists them in tends to string the
 * cards into one long row. With `bothSides`, the hub's neighbours go left and right of it.
 */
export function rankFromHubs(ids: string[], links: [string, string][], bothSides: boolean): Map<string, number> {
  const neighbours = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const [a, b] of links) {
    neighbours.get(a)?.add(b);
    neighbours.get(b)?.add(a);
  }
  const degree = (id: string) => neighbours.get(id)!.size;
  const ranks = new Map<string, number>();

  for (const hub of [...ids].sort((a, b) => degree(b) - degree(a))) {
    if (ranks.has(hub)) continue;
    ranks.set(hub, 0);
    const queue = [hub];
    let side = 1;
    for (let i = 0; i < queue.length; i++) {
      const rank = ranks.get(queue[i])!;
      for (const next of neighbours.get(queue[i])!) {
        if (ranks.has(next)) continue;
        if (rank === 0 && bothSides) side = -side;
        ranks.set(next, rank === 0 ? side : rank + Math.sign(rank));
        queue.push(next);
      }
    }
  }
  return ranks;
}

/** Shape of a typical map area, used to compare layouts. */
const ASPECT_RATIO = 1.5;

/**
 * Lays the cards out a few ways and keeps the one that needs the least zooming out,
 * since readable text matters more here than any one arrangement.
 */
export async function layoutCards(
  elk: Pick<ELK, "layout">,
  dataSources: DataSource[],
  relationships: Relationship[],
  showAll: boolean,
): Promise<Map<string, Position>> {
  const ids = dataSources.map((d) => d.id);
  const known = new Set(ids);
  const links = relationships
    .filter((r) => r.sourceId !== r.targetId && known.has(r.sourceId) && known.has(r.targetId))
    .map((r): [string, string] => [r.sourceId, r.targetId]);

  const oriented = (bothSides: boolean) => {
    const ranks = rankFromHubs(ids, links, bothSides);
    const order = new Map(ids.map((id, i) => [id, i]));
    const before = (a: string, b: string) =>
      ranks.get(a)! - ranks.get(b)! || order.get(a)! - order.get(b)!;
    return links.map(([a, b]): [string, string] => (before(a, b) <= 0 ? [a, b] : [b, a]));
  };

  let best: { positions: Map<string, Position>; size: number } | null = null;
  for (const candidate of [links, oriented(false), oriented(true)]) {
    const graph: ElkNode = {
      id: "root",
      layoutOptions: {
        "elk.algorithm": "layered",
        "elk.direction": "RIGHT",
        "elk.aspectRatio": String(ASPECT_RATIO),
        "elk.spacing.nodeNode": "36",
        "elk.spacing.componentComponent": "64",
        "elk.layered.spacing.nodeNodeBetweenLayers": "110",
        "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      },
      children: dataSources.map((d) => ({ id: d.id, width: CARD_WIDTH, height: cardHeight(d, showAll) })),
      edges: candidate.map(([source, target], i) => ({ id: `e${i}`, sources: [source], targets: [target] })),
    };
    const result = await elk.layout(graph);
    const size = Math.max((result.width ?? 0) / ASPECT_RATIO, result.height ?? 0);
    if (!best || size < best.size) {
      best = {
        size,
        positions: new Map((result.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }])),
      };
    }
  }
  return best!.positions;
}

export type Side = "left" | "right";

/** Which card edges a line should leave from and arrive at, so it takes the short way round. */
export function lineSides(sourceX: number, targetX: number): [Side, Side] {
  if (targetX - sourceX >= CARD_WIDTH) return ["right", "left"];
  if (sourceX - targetX >= CARD_WIDTH) return ["left", "right"];
  return ["right", "right"];
}
