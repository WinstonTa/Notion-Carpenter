import { APIErrorCode, ClientErrorCode, isNotionClientError } from "@notionhq/client";

/** Says what went wrong and what to do, without passing on raw error text. */
export function describeScanError(error: unknown): string {
  if (isNotionClientError(error)) {
    switch (error.code) {
      case APIErrorCode.Unauthorized:
        return "Notion rejected the token. Check NOTION_TOKEN in your .env.local or .env file, then restart the app.";
      case APIErrorCode.RestrictedResource:
        return "This connection isn't allowed to read content. Check its capabilities in the Notion developer portal.";
      case APIErrorCode.RateLimited:
        return "Notion is limiting requests. Wait a minute, then scan again.";
      case ClientErrorCode.RequestTimeout:
        return "Notion took too long to answer. Scan again.";
    }
  }
  return "Couldn't read the workspace from Notion. Check your connection, then scan again.";
}
