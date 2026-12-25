"use client";

import { useState } from "react";
import { matchesSearch } from "@/lib/schema/graph";
import type { DataSource } from "@/lib/schema/types";

export function DatabaseList({
  dataSources, counts, selectedId, onSelect,
}: {
  dataSources: DataSource[];
  counts: Map<string, number>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const matches = dataSources.filter((d) => matchesSearch(d, query));

  return (
    <nav aria-label="Databases" className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-3">
        <label htmlFor="search" className="sr-only">Search databases and properties</label>
        <input
          id="search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search databases and properties"
          className="h-9 w-full rounded-[3px] border border-graphite/60 bg-sheet px-3 placeholder:text-graphite"
        />
      </div>
      <p aria-live="polite" className="sr-only">{`${matches.length} databases listed`}</p>
      {matches.length === 0 && (
        <p className="px-4 text-graphite">
          {query ? `Nothing matches “${query.trim()}”.` : "No databases found."}
        </p>
      )}
      <ul className="min-h-0 flex-1 overflow-y-auto pb-4">
        {matches.map((d) => {
          const count = counts.get(d.id) ?? 0;
          return (
            <li key={d.id}>
              <button
                type="button"
                aria-current={selectedId === d.id || undefined}
                onClick={() => onSelect(d.id)}
                className="flex w-full items-baseline justify-between gap-3 px-4 py-1.5 text-left -outline-offset-2 hover:bg-film aria-[current]:bg-blue-pencil aria-[current]:text-sheet"
              >
                <span className="truncate">
                  {d.emoji && <span aria-hidden>{d.emoji} </span>}
                  {d.title}
                </span>
                <span className="shrink-0 text-[13px] opacity-80">
                  {count === 0 ? "No relations" : `${count} ${count === 1 ? "relation" : "relations"}`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
