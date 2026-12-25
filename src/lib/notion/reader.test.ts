import { describe, expect, it, vi } from "vitest";
import { rawDataSource } from "@/test/notion-fixtures";
import { createNotionReader } from "./reader";

type Reply = { status?: number; headers?: Record<string, string>; body: unknown };

/** Runs the real Notion SDK against canned HTTP replies, keyed by "METHOD path". */
function readerWith(replies: Record<string, Reply[]>) {
  const fetch = vi.fn(async (url: string | URL, init?: { method?: string; headers?: unknown; body?: unknown }) => {
    const key = `${(init?.method ?? "GET").toUpperCase()} ${new URL(String(url)).pathname}`;
    const reply = replies[key]?.shift();
    if (!reply) throw new Error(`Unexpected request: ${key}`);
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { "Content-Type": "application/json", ...reply.headers },
    });
  });
  return { fetch, reader: createNotionReader("test-token", { fetch: fetch as never }) };
}
const error = (status: number, code: string, headers?: Record<string, string>): Reply => ({
  status, headers, body: { object: "error", status, code, message: "nope" },
});
const list = (results: unknown[], extra = {}) => ({
  body: { object: "list", type: "page_or_data_source", results, has_more: false, next_cursor: null, ...extra },
});

describe("createNotionReader", () => {
  it("asks search for data sources only, and passes the cursor on", async () => {
    const { reader, fetch } = readerWith({
      "POST /v1/search": [list([rawDataSource("a")], { has_more: true, next_cursor: "c2" })],
    });
    const page = await reader.searchDataSources("c1");
    expect(page).toMatchObject({ dataSources: [{ id: "a" }], nextCursor: "c2", incomplete: false });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      filter: { property: "object", value: "data_source" }, start_cursor: "c1",
    });
  });

  it("fetches databases that search returned as stubs", async () => {
    const { reader } = readerWith({
      "POST /v1/search": [list([{ object: "data_source", id: "a", properties: {} }])],
      "GET /v1/data_sources/a": [{ body: rawDataSource("a") }],
    });
    expect((await reader.searchDataSources()).dataSources[0].url).toContain("/a");
  });

  it("returns null without access, but reports a rejected token", async () => {
    const { reader } = readerWith({
      "GET /v1/data_sources/a": [error(404, "object_not_found"), error(403, "restricted_resource"), error(401, "unauthorized")],
    });
    expect(await reader.getDataSource("a")).toBeNull();
    expect(await reader.getDataSource("a")).toBeNull();
    await expect(reader.getDataSource("a")).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("waits and retries when Notion limits requests", async () => {
    const { reader, fetch } = readerWith({
      "GET /v1/data_sources/a": [error(429, "rate_limited", { "Retry-After": "0" }), { body: rawDataSource("a") }],
    });
    expect((await reader.getDataSource("a"))?.id).toBe("a");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reads page titles and block parents", async () => {
    const { reader } = readerWith({
      "GET /v1/pages/p": [{ body: { object: "page", id: "p", url: "u", properties: { Name: { type: "title", title: [{ plain_text: "Home" }] } } } }],
      "GET /v1/blocks/b": [{ body: { object: "block", id: "b", type: "column", parent: { type: "page_id", page_id: "p" } } }],
    });
    expect(await reader.getPageTitle("p")).toBe("Home");
    expect(await reader.getBlockParent("b")).toEqual({ type: "page_id", page_id: "p" });
  });
});
