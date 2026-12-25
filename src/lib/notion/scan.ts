import type { DataSourceObjectResponse } from "@notionhq/client";
import type { DataSource, Workspace } from "../schema/types";
import { inaccessibleDataSource, normalizeDataSource } from "./normalize";

export type NotionParent = DataSourceObjectResponse["database_parent"];

/** The few read-only calls a scan needs. Tests pass a fake in place of Notion. */
export type NotionReader = {
  workspaceName(): Promise<string | null>;
  searchDataSources(cursor?: string): Promise<{
    dataSources: DataSourceObjectResponse[];
    nextCursor: string | null;
    incomplete: boolean;
  }>;
  /** Resolves to null when the token cannot open it. Other failures throw. */
  getDataSource(id: string): Promise<DataSourceObjectResponse | null>;
  getPageTitle(id: string): Promise<string | null>;
  getBlockParent(id: string): Promise<NotionParent | null>;
};

/** Low enough to share Notion's rate limit of 3 requests a second with its retries. */
const CONCURRENCY = 3;
/** A database can sit inside columns or toggles; stop climbing after this many. */
const MAX_BLOCK_DEPTH = 6;

async function mapLimited<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await run(items[index]);
      }
    }),
  );
  return results;
}

async function findLocation(reader: NotionReader, start: NotionParent): Promise<string | null> {
  let parent: NotionParent | null = start;
  for (let depth = 0; parent && depth <= MAX_BLOCK_DEPTH; depth++) {
    if (parent.type === "workspace") return "Top level";
    if (parent.type === "page_id") return reader.getPageTitle(parent.page_id);
    if (parent.type !== "block_id") return null;
    parent = await reader.getBlockParent(parent.block_id);
  }
  return null;
}

export async function scanWorkspace(reader: NotionReader, now = new Date()): Promise<Workspace> {
  const found = new Map<string, DataSource>();
  const parents = new Map<string, NotionParent>();
  const warnings: string[] = [];

  const add = (raw: DataSourceObjectResponse) => {
    const dataSource = normalizeDataSource(raw);
    found.set(dataSource.id, dataSource);
    parents.set(dataSource.id, raw.database_parent);
  };

  // The name is only a label. If the token is bad, the search below reports it.
  const namePromise = reader.workspaceName().catch(() => null);
  let cursor: string | undefined;
  do {
    const page = await reader.searchDataSources(cursor);
    page.dataSources.filter((d) => !d.in_trash).forEach(add);
    if (page.incomplete) {
      warnings.push("Notion stopped the search early, so some databases may be missing.");
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  // Notion's search doesn't promise a full list, so follow relations to databases it left out.
  for (;;) {
    const missing = new Set(
      [...found.values()]
        .flatMap((d) => d.properties.map((p) => p.relation?.targetId))
        .filter((id): id is string => id !== undefined && !found.has(id)),
    );
    if (missing.size === 0) break;
    await mapLimited([...missing], async (id) => {
      const raw = await reader.getDataSource(id);
      if (raw && !raw.in_trash) add(raw);
      // Keyed by the requested id, so a target is never asked for twice.
      if (!found.has(id)) found.set(id, inaccessibleDataSource(id));
    });
  }

  // Locations are a convenience, so a failure here must not lose the whole scan.
  const locations = new Map<string, Promise<string | null>>();
  let locationFailed = false;
  await mapLimited([...parents], async ([id, parent]) => {
    const key = JSON.stringify(parent);
    if (!locations.has(key)) {
      locations.set(
        key,
        findLocation(reader, parent).catch(() => {
          locationFailed = true;
          return null;
        }),
      );
    }
    found.get(id)!.location = await locations.get(key)!;
  });
  if (locationFailed) warnings.push("Some database locations could not be read.");

  const noAccess = [...found.values()].filter((d) => !d.accessible).length;
  if (noAccess > 0) {
    warnings.push(
      noAccess === 1
        ? "1 related database can't be opened with this token."
        : `${noAccess} related databases can't be opened with this token.`,
    );
  }

  return {
    name: (await namePromise) ?? "Notion workspace",
    source: "notion",
    scannedAt: now.toISOString(),
    dataSources: [...found.values()].sort((a, b) => a.title.localeCompare(b.title)),
    warnings,
  };
}

