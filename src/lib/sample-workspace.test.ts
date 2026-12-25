import { expect, it } from "vitest";
import { sampleWorkspace } from "./sample-workspace";

it("only links to databases and properties that exist", () => {
  const byId = new Map(sampleWorkspace.dataSources.map((d) => [d.id, d]));
  for (const source of sampleWorkspace.dataSources) {
    for (const property of source.properties) {
      const label = `${source.title}.${property.name}`;
      if (property.relation) {
        const target = byId.get(property.relation.targetId);
        expect(target, label).toBeDefined();
        const synced = property.relation.syncedPropertyId;
        if (synced) {
          const back = target!.properties.find((p) => p.id === synced);
          expect(back?.relation, label).toEqual({ targetId: source.id, syncedPropertyId: property.id });
        }
      }
      if (property.rollup) {
        const via = source.properties.find((p) => p.id === property.rollup!.relationPropertyId);
        const target = byId.get(via?.relation?.targetId ?? "");
        expect(target?.properties.map((p) => p.id), label).toContain(property.rollup.targetPropertyId);
      }
    }
  }
});
