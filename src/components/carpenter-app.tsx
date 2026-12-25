"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { countRelationships, getNeighbourhood, getRelationships } from "@/lib/schema/graph";
import type { Workspace } from "@/lib/schema/types";
import type { Connection, WorkspaceResponse } from "@/lib/workspace-response";
import { DatabaseList } from "./database-list";
import { DetailsPanel } from "./details-panel";
import { SchemaMap } from "./schema-map";

/** Past this size, cards start out showing only the properties that link databases. */
const COMPACT_ABOVE = 25;

/** Outcomes the sign-in routes put in the address, as `?connect=...`. */
const CONNECT_MESSAGES: Record<string, string> = {
  cancelled: "You cancelled in Notion, so nothing was connected.",
  expired: "That sign-in took too long or started in another browser. Connect again.",
  failed: "Notion couldn't finish the sign-in. Connect again.",
  off: "Sign-in isn't set up for this app yet.",
};

function takeConnectMessage(): string | null {
  const url = new URL(window.location.href);
  const outcome = url.searchParams.get("connect");
  if (outcome === null) return null;
  url.searchParams.delete("connect");
  window.history.replaceState(null, "", url);
  return Object.hasOwn(CONNECT_MESSAGES, outcome) ? CONNECT_MESSAGES[outcome] : null;
}

async function fetchWorkspace(): Promise<WorkspaceResponse> {
  const response = await fetch("/api/workspace", { cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!body?.connection) throw new Error("The app didn't answer. Check that it's still running, then scan again.");
  return body;
}

export function CarpenterApp() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [connectMessage, setConnectMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(true);
  const [showAll, setShowAll] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isolatedId, setIsolatedId] = useState<string | null>(null);
  const [centerOn, setCenterOn] = useState<{ id: string } | null>(null);

  const load = useCallback(
    (isFirst: boolean) =>
      fetchWorkspace()
        .then(({ workspace: next, connection, error }) => {
          setConnection(connection);
          setError(error);
          if (!next) return;
          const kept = (id: string | null) => (next.dataSources.some((d) => d.id === id) ? id : null);
          setWorkspace(next);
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
    void load(true).then(() => setConnectMessage((shown) => takeConnectMessage() ?? shown));
  }, [load]);

  const scanAgain = () => {
    setScanning(true);
    setConnectMessage(null);
    void load(workspace === null);
  };

  const disconnect = async () => {
    setScanning(true);
    const done = await fetch("/api/auth/disconnect", { method: "POST" }).then((r) => r.ok, () => false);
    if (!done) {
      setScanning(false);
      setError("Couldn't disconnect. Check that the app is still running, then try again.");
      return;
    }
    // Clear the old workspace first, so it can't stay on screen if the next load fails.
    setWorkspace(null);
    await load(true);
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
          {connection?.mode === "oauth" && connection.connectUrl && (
            <>
              <a href={connection.connectUrl} className="underline underline-offset-2">Share more pages</a>
              <button type="button" onClick={disconnect} disabled={scanning} className="underline underline-offset-2 disabled:text-graphite disabled:no-underline">
                Disconnect
              </button>
            </>
          )}
          {connection?.mode === "token" && connection.connectUrl && (
            <a href={connection.connectUrl} className="underline underline-offset-2">Connect Notion</a>
          )}
          <ul aria-label="Key" className="ml-auto hidden gap-5 lg:flex">
            <li className="flex items-center gap-2 text-blue-pencil"><span aria-hidden className="joint joint-right !transform-none" />Two-way relation</li>
            <li className="flex items-center gap-2 text-blue-pencil"><span aria-hidden className="joint joint-dowel" />One-way relation</li>
            <li className="text-red-pencil">Rollup</li>
          </ul>
        </div>

        {connectMessage && <p role="status" className="border-b border-rule bg-sheet px-4 py-2">{connectMessage}</p>}
        {workspace?.source === "sample" && connection && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-sheet px-4 py-2">
            <p>
              {connection.connectUrl
                ? "This is made-up data. Connect Notion to see your own databases. The app only reads, and you choose which pages to share."
                : "This is made-up data. To see your own databases, add NOTION_TOKEN to .env.local and restart the app."}
            </p>
            {connection.connectUrl && (
              <a href={connection.connectUrl} className="flex h-9 items-center rounded-[3px] bg-ink px-3 font-medium text-sheet">
                Connect Notion
              </a>
            )}
          </div>
        )}
        {workspace && workspace.warnings.length > 0 && (
          <div role="status" className="border-b border-rule bg-sheet px-4 py-2">
            {workspace.warnings.map((w) => <p key={w}>{w}</p>)}
          </div>
        )}
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-x-4 border-b border-rule bg-sheet px-4 py-2 text-red-pencil">
            <p>{error}</p>
            {connection?.mode === "oauth" && connection.connectUrl && (
              <a href={connection.connectUrl} className="underline underline-offset-2">Connect again</a>
            )}
          </div>
        )}

        <div className="relative flex min-h-0 flex-1">
          <div className="min-w-0 flex-1">
          {!workspace && scanning && <p className="p-6 text-graphite">Reading your databases. A large workspace can take a minute or more.</p>}
          {workspace && dataSources.length === 0 && (
            <p className="p-6">
              {connection?.mode === "oauth"
                ? "No databases found in the pages you shared. Choose Share more pages and tick your top-level pages, which includes everything inside them."
                : "No databases found. Check that your token belongs to the right workspace, then scan again."}
            </p>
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
              shareUrl={connection?.mode === "oauth" ? connection.connectUrl : null}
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
