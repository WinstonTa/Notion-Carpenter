import type { DataSourceObjectResponse } from "@notionhq/client";

type RawProperty = DataSourceObjectResponse["properties"][string];

/** Builds only the response fields the app reads, so the casts stay in this file. */
export const rawProperty = (type: string, config: object, id = type) =>
  ({ id, name: "", type, description: null, [type]: config }) as unknown as RawProperty;

export const relationTo = (targetId: string, syncedId?: string, id = "rel") =>
  rawProperty(
    "relation",
    {
      data_source_id: targetId,
      ...(syncedId
        ? { type: "dual_property", dual_property: { synced_property_id: syncedId, synced_property_name: "" } }
        : { type: "single_property", single_property: {} }),
    },
    id,
  );

export function rawDataSource(id: string, properties: Record<string, RawProperty> = {}) {
  return {
    object: "data_source",
    id,
    title: [{ plain_text: `Source ${id}` }],
    description: [],
    icon: null,
    url: `https://www.notion.so/${id}`,
    parent: { type: "database_id", database_id: `db-${id}` },
    database_parent: { type: "workspace", workspace: true },
    in_trash: false,
    properties: Object.fromEntries(
      Object.entries(properties).map(([name, p]) => [name, { ...p, name }]),
    ),
  } as unknown as DataSourceObjectResponse;
}
