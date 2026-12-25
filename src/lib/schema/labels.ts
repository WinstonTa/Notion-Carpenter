import type { Property } from "./types";

const TYPE_NAMES: Record<string, string> = {
  rich_text: "text",
  multi_select: "multi-select",
  phone_number: "phone",
  created_time: "created time",
  last_edited_time: "last edited time",
  created_by: "created by",
  last_edited_by: "last edited by",
  unique_id: "ID",
  people: "person",
  files: "files",
};

export const typeName = (type: string) => TYPE_NAMES[type] ?? type.replaceAll("_", " ");
export const calculationName = (calculation: string) => calculation.replaceAll("_", " ");

/** The short note beside a property: where a relation goes, or what a rollup reads. */
export function propertyNote(property: Property, titleOf: (id: string) => string | undefined): string {
  if (property.relation) return titleOf(property.relation.targetId) ?? "relation";
  if (property.rollup) return `${calculationName(property.rollup.calculation)} via ${property.rollup.relationName}`;
  return typeName(property.type);
}
