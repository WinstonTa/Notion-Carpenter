import { NextResponse, type NextRequest } from "next/server";
import { readOAuthSetup } from "@/lib/auth/config";
import { revokeSession } from "@/lib/auth/notion-oauth";
import { readSession, writeSession } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  // SameSite cookies stop other sites. This also stops apps on other localhost ports.
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "This request came from another site." }, { status: 403 });
  }

  const { config } = readOAuthSetup();
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  if (!config) return response;

  const session = readSession(request, config);
  if (session) {
    // Forget the tokens here even if Notion can't be reached to cancel them.
    await revokeSession(config, session).catch(() => console.error("Notion didn't confirm the disconnect."));
  }
  writeSession(response, config, null);
  return response;
}
