import type { DataSourceObjectResponse } from "@notionhq/client";
import type { DataSource, Property } from "../schema/types";

type NotionProperty = DataSourceObjectResponse["properties"][string];
type NotionDataSource = Pick<
  DataSourceObjectResponse,
  "id" | "title" | "description" | "icon" | "url" | "parent" | "properties"
>;

const plainText = (parts: { plain_text: string }[]) => parts.map((p) => p.plain_text).join("").trim();

/** Notion accepts IDs with or without dashes; compare them in one form. */
export const normalizeId = (id: string) => id.replaceAll("-", "").toLowerCase();

/**
 * Notion percent-encodes a property's own ID ("IG%7Be") but not the IDs that
 * rollups point at ("IG{e"), so decode every property ID before comparing them.
 */
export function normalizePropertyId(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id; // Already decoded, with a literal "%" in it.
  }
}

function normalizeProperty(property: NotionProperty): Property {
  const base: Property = {
    id: normalizePropertyId(property.id),
    name: property.name,
    type: property.type,
    description: property.description || null,
  };

  switch (property.type) {
    case "relation":
      return {
        ...base,
        relation: {
          targetId: normalizeId(property.relation.data_source_id),
          syncedPropertyId:
            property.relation.type === "dual_property"
              ? normalizePropertyId(property.relation.dual_property.synced_property_id)
              : null,
        },
      };
    case "rollup":
      return {
        ...base,
        rollup: {
          relationPropertyId: normalizePropertyId(property.rollup.relation_property_id),
          relationName: property.rollup.relation_property_name,
          targetPropertyId: normalizePropertyId(property.rollup.rollup_property_id),
          targetName: property.rollup.rollup_property_name,
          calculation: property.rollup.function,
        },
      };
    case "formula":
      return { ...base, formula: property.formula.expression };
    case "select":
      return { ...base, options: property.select.options.map((o) => o.name) };
    case "multi_select":
      return { ...base, options: property.multi_select.options.map((o) => o.name) };
    case "status":
      return { ...base, options: property.status.options.map((o) => o.name) };
    default:
      return base;
  }
}

/** Title first, then the properties that link databases, then the rest by name. */
const rank = (p: Property) => (p.type === "title" ? 0 : p.relation ? 1 : p.rollup ? 2 : p.formula !== undefined ? 3 : 4);

export function normalizeDataSource(raw: NotionDataSource): DataSource {
  return {
    id: normalizeId(raw.id),
    databaseId: raw.parent.database_id ? normalizeId(raw.parent.database_id) : null,
    title: plainText(raw.title) || "Untitled database",
    emoji: raw.icon?.type === "emoji" ? raw.icon.emoji : null,
    description: plainText(raw.description) || null,
    url: raw.url,
    location: null,
    properties: Object.values(raw.properties)
      .map(normalizeProperty)
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
    accessible: true,
  };
}

export function inaccessibleDataSource(id: string): DataSource {
  return {
    id,
    databaseId: null,
    title: "Database without access",
    emoji: null,
    description: null,
    url: null,
    location: null,
    properties: [],
    accessible: false,
  };
}
