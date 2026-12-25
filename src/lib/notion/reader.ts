import "server-only";
import { APIErrorCode, Client, type ClientOptions, isFullBlock, isFullDataSource, isFullPage, isNotionClientError } from "@notionhq/client";
import type { NotionReader } from "./scan";

/** Notion answers "not found" both for missing objects and for ones this token can't see. */
const NO_ACCESS: string[] = [APIErrorCode.ObjectNotFound, APIErrorCode.RestrictedResource];

async function orNullWithoutAccess<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (isNotionClientError(error) && NO_ACCESS.includes(error.code)) return null;
    throw error;
  }
}

/** Connects the scanner to Notion. It only ever calls read endpoints. */
export function createNotionReader(token: string, options: Pick<ClientOptions, "fetch"> = {}): NotionReader {
  const notion = new Client({
    auth: token,
    notionVersion: "2026-12-01",
    retry: { maxRetries: 5 },
    logger: () => {}, // Errors are reported by the caller, without workspace content.
    ...options,
  });

  return {
    async workspaceName() {
      const me = await notion.users.me({});
      return me.type === "bot" && "workspace_name" in me.bot ? (me.bot.workspace_name ?? null) : null;
    },
    async searchDataSources(cursor) {
      const page = await notion.search({
        filter: { property: "object", value: "data_source" },
        start_cursor: cursor,
        page_size: 100,
      });
      // Search can return a stub without a title, so fetch those in full.
      const dataSources = [];
      for (const result of page.results) {
        if (isFullDataSource(result)) dataSources.push(result);
        else if (result.object === "data_source") {
          const full = await this.getDataSource(result.id);
          if (full) dataSources.push(full);
        }
      }
      return {
        dataSources,
        nextCursor: page.has_more ? page.next_cursor : null,
        incomplete: page.request_status?.type === "incomplete",
      };
    },
    async getDataSource(id) {
      const result = await orNullWithoutAccess(notion.dataSources.retrieve({ data_source_id: id }));
      return result && isFullDataSource(result) ? result : null;
    },
    async getPageTitle(id) {
      const page = await orNullWithoutAccess(
        notion.pages.retrieve({ page_id: id, filter_properties: ["title"] }),
      );
      if (!page || !isFullPage(page)) return null;
      const title = Object.values(page.properties).find((p) => p.type === "title");
      return title?.type === "title" ? title.title.map((t) => t.plain_text).join("") || "Untitled page" : null;
    },
    async getBlockParent(id) {
      const block = await orNullWithoutAccess(notion.blocks.retrieve({ block_id: id }));
      return block && isFullBlock(block) && block.parent.type !== "data_source_id"
        ? (block.parent as Awaited<ReturnType<NotionReader["getBlockParent"]>>)
        : null;
    },
  };
}
