"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { countRelationships, getNeighbourhood, getRelationships } from "@/lib/schema/graph";
import type { Workspace } from "@/lib/schema/types";
import { DatabaseList } from "./database-list";
import { DetailsPanel } from "./details-panel";
import { SchemaMap } from "./schema-map";

/** Past this size, cards start out showing only the properties that link databases. */
const COMPACT_ABOVE = 25;

async function fetchWorkspace(): Promise<Workspace> {
  const response = await fetch("/api/workspace", { cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error ?? "The app didn't answer. Check that it's still running, then scan again.");
  return body;
}

export function CarpenterApp() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(true);
  const [showAll, setShowAll] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isolatedId, setIsolatedId] = useState<string | null>(null);
  const [centerOn, setCenterOn] = useState<{ id: string } | null>(null);

  const load = useCallback(
    (isFirst: boolean) =>
      fetchWorkspace()
        .then((next) => {
          const kept = (id: string | null) => (next.dataSources.some((d) => d.id === id) ? id : null);
          setWorkspace(next);
          setError(null);
          setSelectedId(kept);
          setIsolatedId(kept);
          setCenterOn(null);
          if (isFirst) setShowAll(next.dataSources.length <= COMPACT_ABOVE);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setScanning(false)),
    [],
  );
  useEffect(() => {
    void load(true);
  }, [load]);

  const scanAgain = () => {
    setScanning(true);
    void load(workspace === null);
  };

  const { dataSources, relationships, counts, titles } = useMemo(() => {
    const dataSources = workspace?.dataSources ?? [];
    const relationships = getRelationships(dataSources);
    return {
      dataSources,
      relationships,
      counts: countRelationships(relationships),
      titles: new Map(dataSources.map((d) => [d.id, d.title])),
    };
  }, [workspace]);
  const titleOf = useCallback((id: string) => titles.get(id), [titles]);

  const shown = useMemo(() => {
    if (!isolatedId) return dataSources;
    const ids = getNeighbourhood(isolatedId, relationships);
    return dataSources.filter((d) => ids.has(d.id));
  }, [dataSources, relationships, isolatedId]);

  const selected = dataSources.find((d) => d.id === selectedId);

  const selectFromList = (id: string) => {
    setSelectedId(id);
    if (shown.some((d) => d.id === id)) setCenterOn({ id });
    else {
      // The card is hidden by "Show only related", so move that view to it.
      setCenterOn(null);
      setIsolatedId(id);
    }
  };

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <div className="flex max-h-[38%] shrink-0 flex-col border-b border-graphite/60 bg-sheet md:max-h-none md:w-72 md:border-r md:border-b-0">
        <header className="px-4 pt-4 pb-3">
          <h1 className="text-[22px] leading-tight font-semibold">Notion Carpenter</h1>
          {workspace && (
            <p className="text-graphite">
              {`${workspace.name}: ${dataSources.length} ${dataSources.length === 1 ? "database" : "databases"}`}
            </p>
          )}
        </header>
        {workspace && (
          <DatabaseList dataSources={dataSources} counts={counts} selectedId={selectedId} onSelect={selectFromList} />
        )}
      </div>

      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-rule px-4 py-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-4 accent-blue-pencil" />
            Show every property
          </label>
          {isolatedId && (
            <button type="button" onClick={() => setIsolatedId(null)} className="underline underline-offset-2">
              Show all databases
            </button>
          )}
          <button type="button" onClick={scanAgain} disabled={scanning} className="underline underline-offset-2 disabled:text-graphite disabled:no-underline">
            {scanning ? "Scanning…" : "Scan again"}
          </button>
          <ul aria-label="Key" className="ml-auto hidden gap-5 lg:flex">
            <li className="flex items-center gap-2 text-blue-pencil"><span aria-hidden className="joint joint-right !transform-none" />Two-way relation</li>
            <li className="flex items-center gap-2 text-blue-pencil"><span aria-hidden className="joint joint-dowel" />One-way relation</li>
            <li className="text-red-pencil">Rollup</li>
          </ul>
        </div>

        {workspace?.source === "sample" && (
          <p className="border-b border-rule bg-sheet px-4 py-2">
            This is made-up data. To see your own databases, add NOTION_TOKEN to .env.local and restart the app.
          </p>
        )}
        {workspace && workspace.warnings.length > 0 && (
          <div role="status" className="border-b border-rule bg-sheet px-4 py-2">
            {workspace.warnings.map((w) => <p key={w}>{w}</p>)}
          </div>
        )}
        {error && <p role="alert" className="border-b border-rule bg-sheet px-4 py-2 text-red-pencil">{error}</p>}

        <div className="relative flex min-h-0 flex-1">
          <div className="min-w-0 flex-1">
          {!workspace && scanning && <p className="p-6 text-graphite">Reading your databases. A large workspace can take a minute or more.</p>}
          {workspace && dataSources.length === 0 && (
            <p className="p-6">No databases found. Check that your token belongs to the right workspace, then scan again.</p>
          )}
          {shown.length > 0 && (
            <SchemaMap
              dataSources={shown}
              relationships={relationships}
              titleOf={titleOf}
              showAll={showAll}
              selectedId={selectedId}
              onSelect={setSelectedId}
              centerOn={centerOn}
            />
          )}
          </div>
          {selected && (
            <DetailsPanel
              dataSource={selected}
              dataSources={dataSources}
              titleOf={titleOf}
              isolated={isolatedId === selected.id}
              onIsolate={(on) => {
                setCenterOn(null);
                setIsolatedId(on ? selected.id : null);
              }}
              onClose={() => setSelectedId(null)}
            />
          )}
        </div>
      </main>
    </div>
  );
}
