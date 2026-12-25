import type { DataSourceObjectResponse } from "@notionhq/client";
import { describe, expect, it, vi } from "vitest";
import { rawDataSource, relationTo } from "@/test/notion-fixtures";
import { scanWorkspace, type NotionReader } from "./scan";

function fakeReader(overrides: Partial<NotionReader> = {}): NotionReader {
  return {
    workspaceName: async () => "Test workspace",
    searchDataSources: async () => ({ dataSources: [], nextCursor: null, incomplete: false }),
    getDataSource: async () => null,
    getPageTitle: async () => "Home",
    getBlockParent: async () => null,
    ...overrides,
  };
}
const searchReturns = (...dataSources: DataSourceObjectResponse[]) => ({
  searchDataSources: async () => ({ dataSources, nextCursor: null, incomplete: false }),
});

describe("scanWorkspace", () => {
  it("reads every search page and drops duplicates and trashed databases", async () => {
    const trashed = { ...rawDataSource("c"), in_trash: true };
    const search = vi.fn<NotionReader["searchDataSources"]>(async (cursor) =>
      cursor
        ? { dataSources: [rawDataSource("a"), rawDataSource("b"), trashed], nextCursor: null, incomplete: false }
        : { dataSources: [rawDataSource("a")], nextCursor: "next", incomplete: false },
    );
    const result = await scanWorkspace(fakeReader({ searchDataSources: search }));
    expect(search.mock.calls).toEqual([[undefined], ["next"]]);
    expect(result.dataSources.map((d) => d.id)).toEqual(["a", "b"]);
    expect(result).toMatchObject({ name: "Test workspace", source: "notion", warnings: [] });
  });

  it("follows relations to databases that search missed", async () => {
    const hidden: Record<string, DataSourceObjectResponse> = {
      b: rawDataSource("b", { Next: relationTo("c") }),
      c: rawDataSource("c", { Back: relationTo("b") }),
    };
    const getDataSource = vi.fn(async (id: string) => hidden[id] ?? null);
    const result = await scanWorkspace(
      fakeReader({ ...searchReturns(rawDataSource("a", { Next: relationTo("b") })), getDataSource }),
    );
    expect(result.dataSources.map((d) => d.id)).toEqual(["a", "b", "c"]);
    expect(getDataSource).toHaveBeenCalledTimes(2);
  });

  it("shows a placeholder when a related database can't be opened", async () => {
    const result = await scanWorkspace(
      fakeReader(searchReturns(rawDataSource("a", { Next: relationTo("secret") }))),
    );
    expect(result.dataSources.find((d) => d.id === "secret")?.accessible).toBe(false);
    expect(result.warnings).toEqual(["1 related database can't be opened with this token."]);
  });

  it("warns when Notion cuts the search short", async () => {
    const result = await scanWorkspace(
      fakeReader({ searchDataSources: async () => ({ dataSources: [], nextCursor: null, incomplete: true }) }),
    );
    expect(result.dataSources).toEqual([]);
    expect(result.warnings[0]).toMatch(/some databases may be missing/);
  });

  it("finds the page around a nested database and asks once per parent", async () => {
    const nested = (id: string) => ({
      ...rawDataSource(id),
      database_parent: { type: "block_id", block_id: "column" } as const,
    });
    const getPageTitle = vi.fn(async () => "Studio");
    const result = await scanWorkspace(
      fakeReader({
        ...searchReturns(nested("a"), nested("b")),
        getBlockParent: async () => ({ type: "page_id", page_id: "p" }),
        getPageTitle,
      }),
    );
    expect(result.dataSources.map((d) => d.location)).toEqual(["Studio", "Studio"]);
    expect(getPageTitle).toHaveBeenCalledTimes(1);
  });

  it("stops climbing when blocks never reach a page", async () => {
    const looping = { ...rawDataSource("a"), database_parent: { type: "block_id", block_id: "x" } as const };
    const result = await scanWorkspace(
      fakeReader({ ...searchReturns(looping), getBlockParent: async () => ({ type: "block_id", block_id: "x" }) }),
    );
    expect(result.dataSources[0].location).toBeNull();
  });

  it("keeps the scan when a location lookup fails, but not when the search fails", async () => {
    const onPage = { ...rawDataSource("a"), database_parent: { type: "page_id", page_id: "p" } as const };
    const result = await scanWorkspace(
      fakeReader({ ...searchReturns(onPage), getPageTitle: () => Promise.reject(new Error("boom")) }),
    );
    expect(result.dataSources).toHaveLength(1);
    expect(result.warnings).toEqual(["Some database locations could not be read."]);

    await expect(
      scanWorkspace(fakeReader({ searchDataSources: () => Promise.reject(new Error("unauthorized")) })),
    ).rejects.toThrow("unauthorized");
  });

  it("falls back to a plain name, and reports a rejected token once", async () => {
    const workspaceName = () => Promise.reject(new Error("no name"));
    expect((await scanWorkspace(fakeReader({ workspaceName }))).name).toBe("Notion workspace");

    // Vitest fails the run if the name request's rejection is left unhandled.
    const searchDataSources = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      throw new Error("unauthorized");
    };
    await expect(scanWorkspace(fakeReader({ workspaceName, searchDataSources }))).rejects.toThrow("unauthorized");
  });
});
