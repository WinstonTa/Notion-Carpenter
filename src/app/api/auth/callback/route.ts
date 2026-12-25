import { NextResponse, type NextRequest } from "next/server";
import { readOAuthSetup } from "@/lib/auth/config";
import { exchangeCode } from "@/lib/auth/notion-oauth";
import { cookieOptions, writeSession } from "@/lib/auth/session";
import { STATE_COOKIE, STATE_PATH, statesMatch } from "@/lib/auth/state";

export async function GET(request: NextRequest) {
  const { config } = readOAuthSetup();
  if (!config) return NextResponse.redirect(new URL("/?connect=off", request.url));

  const finish = (path: string) => {
    const response = NextResponse.redirect(`${config.appUrl}${path}`);
    response.headers.set("Cache-Control", "no-store");
    // Each state works once, whatever the outcome.
    response.cookies.set(STATE_COOKIE, "", cookieOptions(config, 0, STATE_PATH));
    return response;
  };

  const params = request.nextUrl.searchParams;
  if (!statesMatch(request.cookies.get(STATE_COOKIE)?.value, params.get("state"))) {
    return finish("/?connect=expired");
  }
  if (params.get("error") === "access_denied") return finish("/?connect=cancelled");
  const code = params.get("code");
  if (!code) return finish("/?connect=failed");

  try {
    const session = await exchangeCode(config, code);
    const response = finish("/");
    writeSession(response, config, session);
    return response;
  } catch (error) {
    console.error("Notion sign-in failed:", (error as { code?: string } | null)?.code ?? "unknown error");
    return finish("/?connect=failed");
  }
}
