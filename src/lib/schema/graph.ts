import type { DataSource, Property, Relationship } from "./types";

/**
 * Lists each relation once. Notion stores a two-way relation as two properties,
 * one per side, so drawing every property would double each line.
 */
export function getRelationships(dataSources: DataSource[]): Relationship[] {
  const byId = new Map(dataSources.map((d) => [d.id, d]));
  const relationships = new Map<string, Relationship>();

  for (const source of dataSources) {
    for (const property of source.properties) {
      if (!property.relation) continue;
      const target = byId.get(property.relation.targetId);
      if (!target) continue;

      const synced = target.properties.find(
        (p) => p.id === property.relation?.syncedPropertyId && p.relation,
      );
      const from = `${source.id}/${property.id}`;
      const id = synced
        ? [from, `${target.id}/${synced.id}`].sort().join("--")
        : `${from}--${target.id}`;

      if (!relationships.has(id)) {
        relationships.set(id, {
          id,
          sourceId: source.id,
          sourcePropertyId: property.id,
          targetId: target.id,
          targetPropertyId: synced?.id ?? null,
        });
      }
    }
  }
  return [...relationships.values()];
}

/** The given data source and everything one relation away from it. */
export function getNeighbourhood(id: string, relationships: Relationship[]): Set<string> {
  const ids = new Set([id]);
  for (const r of relationships) {
    if (r.sourceId === id) ids.add(r.targetId);
    if (r.targetId === id) ids.add(r.sourceId);
  }
  return ids;
}

export function countRelationships(relationships: Relationship[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of relationships) {
    for (const id of new Set([r.sourceId, r.targetId])) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

export type RollupUse = { dataSource: DataSource; property: Property; readsPropertyId: string };

/** Rollups elsewhere that read a property of this data source. */
export function getRollupsReading(id: string, dataSources: DataSource[]): RollupUse[] {
  return dataSources.flatMap((dataSource) =>
    dataSource.properties.flatMap((property) => {
      const { rollup } = property;
      if (!rollup) return [];
      const via = dataSource.properties.find((p) => p.id === rollup.relationPropertyId);
      return via?.relation?.targetId === id
        ? [{ dataSource, property, readsPropertyId: rollup.targetPropertyId }]
        : [];
    }),
  );
}

export function matchesSearch(dataSource: DataSource, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [dataSource.title, dataSource.location ?? "", ...dataSource.properties.map((p) => p.name)].some(
    (text) => text.toLowerCase().includes(q),
  );
}
