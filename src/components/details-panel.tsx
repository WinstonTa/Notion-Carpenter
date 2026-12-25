"use client";

import { getRollupsReading } from "@/lib/schema/graph";
import { calculationName, typeName } from "@/lib/schema/labels";
import type { DataSource, Property } from "@/lib/schema/types";

function PropertyDetail({ property, titleOf }: { property: Property; titleOf: (id: string) => string | undefined }) {
  const { relation, rollup, formula, options } = property;
  if (relation) {
    return (
      <p className="text-blue-pencil">
        {relation.syncedPropertyId ? "Two-way relation with " : "One-way relation to "}
        {titleOf(relation.targetId) ?? "an unknown database"}
      </p>
    );
  }
  if (rollup) {
    return (
      <p className="text-red-pencil">
        {`Rollup: ${calculationName(rollup.calculation)} of ${rollup.targetName} via ${rollup.relationName}`}
      </p>
    );
  }
  return (
    <>
      <p className="text-graphite">
        {typeName(property.type)}
        {options && options.length > 0 && `: ${options.join(", ")}`}
      </p>
      {formula !== undefined && (
        <pre className="mt-1 overflow-x-auto rounded-[3px] bg-film p-2 text-[13px] whitespace-pre-wrap">{formula}</pre>
      )}
    </>
  );
}

export function DetailsPanel({
  dataSource, dataSources, titleOf, shareUrl, isolated, onIsolate, onClose,
}: {
  dataSource: DataSource;
  dataSources: DataSource[];
  titleOf: (id: string) => string | undefined;
  /** Where a signed-in person can share more pages. Null when they can't. */
  shareUrl: string | null;
  isolated: boolean;
  onIsolate: (isolated: boolean) => void;
  onClose: () => void;
}) {
  const uses = getRollupsReading(dataSource.id, dataSources);
  const nameOf = (id: string) => dataSource.properties.find((p) => p.id === id)?.name ?? "a removed property";

  return (
    <aside
      aria-label={`${dataSource.title} details`}
      className="absolute inset-x-0 bottom-0 z-10 max-h-[55%] overflow-y-auto border-t border-graphite/60 bg-sheet p-4 md:static md:max-h-none md:w-80 md:shrink-0 md:border-t-0 md:border-l"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[22px] leading-tight font-semibold">
          {dataSource.emoji && <span aria-hidden>{dataSource.emoji} </span>}
          {dataSource.title}
        </h2>
        <button type="button" onClick={onClose} className="shrink-0 underline underline-offset-2">Close</button>
      </div>
      {dataSource.location && <p className="mt-1 text-graphite">In {dataSource.location}</p>}
      {dataSource.description && <p className="mt-2">{dataSource.description}</p>}
      {!dataSource.accessible && (
        <p className="mt-2">
          A relation points to this database, but the app can&apos;t open it.{" "}
          {shareUrl && (
            <>
              If it&apos;s yours, <a href={shareUrl} className="underline underline-offset-2">share more pages</a>.{" "}
            </>
          )}
          If someone else owns it, ask them for access, then scan again.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => onIsolate(!isolated)}
          className="h-9 rounded-[3px] bg-ink px-3 font-medium text-sheet"
        >
          {isolated ? "Show all databases" : "Show only related"}
        </button>
        {dataSource.url && (
          <a href={dataSource.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            Open in Notion
          </a>
        )}
      </div>

      {dataSource.properties.length > 0 && (
        <>
          <h3 className="mt-6 text-[17px] font-semibold">Properties</h3>
          <ul className="mt-1 divide-y divide-rule">
            {dataSource.properties.map((p) => (
              <li key={p.id} className="py-2">
                <p className="font-medium">{p.name}</p>
                <PropertyDetail property={p} titleOf={titleOf} />
                {p.description && <p className="mt-1">{p.description}</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      {uses.length > 0 && (
        <>
          <h3 className="mt-6 text-[17px] font-semibold">Rollups that read this</h3>
          <ul className="mt-1 divide-y divide-rule">
            {uses.map((use) => (
              <li key={`${use.dataSource.id}/${use.property.id}`} className="py-2">
                <p className="font-medium">{`${use.property.name} in ${use.dataSource.title}`}</p>
                <p className="text-red-pencil">Reads {nameOf(use.readsPropertyId)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
