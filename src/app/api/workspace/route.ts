import type { NextRequest } from "next/server";
import { isLocalRequest } from "@/lib/local-request";
import { createNotionReader } from "@/lib/notion/reader";
import { scanWorkspace } from "@/lib/notion/scan";
import { describeScanError } from "@/lib/notion/scan-error";
import { sampleWorkspace } from "@/lib/sample-workspace";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const host = request.headers.get("host");
  const token = process.env.NOTION_TOKEN?.trim();
  if (!token) return Response.json(sampleWorkspace, { headers: noStore });

  if (!isLocalRequest(host)) {
    return Response.json(
      { error: "A personal token only works when you open the app on this computer." },
      { status: 403, headers: noStore },
    );
  }

  try {
    return Response.json(await scanWorkspace(createNotionReader(token)), { headers: noStore });
  } catch (error) {
    // The code is enough to debug with; the full error can quote workspace content.
    console.error("Notion scan failed:", (error as { code?: string } | null)?.code ?? "unknown error");
    return Response.json({ error: describeScanError(error) }, { status: 502, headers: noStore });
  }
}
