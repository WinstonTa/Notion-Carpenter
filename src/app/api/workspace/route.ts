import { NextResponse, type NextRequest } from "next/server";
import { readOAuthSetup } from "@/lib/auth/config";
import { refreshSession } from "@/lib/auth/notion-oauth";
import { scanSession } from "@/lib/auth/scan-session";
import { readSession, writeSession } from "@/lib/auth/session";
import { isLocalRequest } from "@/lib/local-request";
import { createNotionReader } from "@/lib/notion/reader";
import { scanWorkspace } from "@/lib/notion/scan";
import { describeScanError } from "@/lib/notion/scan-error";
import { sampleWorkspace } from "@/lib/sample-workspace";
import type { WorkspaceResponse } from "@/lib/workspace-response";

const scan = (token: string) => scanWorkspace(createNotionReader(token));
const reply = (body: WorkspaceResponse, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Picks the data to show: a signed-in workspace first, then the owner's token, then the sample. */
export async function GET(request: NextRequest) {
  const { config, problem } = readOAuthSetup();
  const connectUrl = config && `${config.appUrl}/api/auth/login`;

  const session = config && readSession(request, config);
  if (session) {
    const { workspace, error, renewed } = await scanSession(session, scan, (token) => refreshSession(config, token));
    const response = reply({ workspace, connection: { mode: "oauth", connectUrl }, error }, error ? 502 : 200);
    if (renewed) writeSession(response, config, renewed);
    return response;
  }

  // Never use the owner's token for someone else's request.
  const token = process.env.NOTION_TOKEN?.trim();
  const isLocal = isLocalRequest(request.headers.get("host"));
  if (token && isLocal) {
    const connection = { mode: "token", connectUrl } as const;
    try {
      return reply({ workspace: await scan(token), connection, error: problem });
    } catch (error) {
      // The code is enough to debug with; the full error can quote workspace content.
      console.error("Notion scan failed:", (error as { code?: string } | null)?.code ?? "unknown error");
      return reply({ workspace: null, connection, error: describeScanError(error) }, 502);
    }
  }

  const connection = { mode: "sample", connectUrl } as const;
  if (token && !config) {
    const error = "A personal token only works when you open the app on this computer.";
    return reply({ workspace: null, connection, error }, 403);
  }
  return reply({ workspace: sampleWorkspace, connection, error: problem });
}
