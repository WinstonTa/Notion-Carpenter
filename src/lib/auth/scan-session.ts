import { APIErrorCode, isHTTPResponseError, isNotionClientError } from "@notionhq/client";
import { describeScanError } from "../notion/scan-error";
import type { Workspace } from "../schema/types";
import type { Session } from "./session";

export type SessionScan = {
  workspace: Workspace | null;
  error: string | null;
  /** Set when Notion issued new tokens. Save them, because the old ones stop working. */
  renewed: Session | null;
};

export const RECONNECT = "Notion no longer accepts this connection. Connect your workspace again.";

const isRejected = (error: unknown) => isNotionClientError(error) && error.code === APIErrorCode.Unauthorized;
/** Notion refused the refresh token itself, as opposed to a network fault or an outage. */
const isRefused = (error: unknown) => isHTTPResponseError(error) && (error.status === 400 || error.status === 401);

/** Scans with a signed-in person's token, renewing it once if Notion has stopped accepting it. */
export async function scanSession(
  session: Session,
  scan: (accessToken: string) => Promise<Workspace>,
  refresh: (refreshToken: string) => Promise<Session>,
): Promise<SessionScan> {
  const failed = (error: unknown, renewed: Session | null = null): SessionScan => ({
    workspace: null,
    error: isRejected(error) ? RECONNECT : describeScanError(error),
    renewed,
  });

  try {
    return { workspace: await scan(session.accessToken), error: null, renewed: null };
  } catch (error) {
    if (!isRejected(error) || !session.refreshToken) return failed(error);
  }

  let renewed: Session;
  try {
    renewed = await refresh(session.refreshToken);
  } catch (error) {
    return isRefused(error) ? { workspace: null, error: RECONNECT, renewed: null } : failed(error);
  }
  try {
    return { workspace: await scan(renewed.accessToken), error: null, renewed };
  } catch (error) {
    return failed(error, renewed);
  }
}
