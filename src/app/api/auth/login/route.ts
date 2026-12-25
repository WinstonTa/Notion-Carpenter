import { NextResponse, type NextRequest } from "next/server";
import { readOAuthSetup } from "@/lib/auth/config";
import { authorizeUrl } from "@/lib/auth/notion-oauth";
import { cookieOptions } from "@/lib/auth/session";
import { createState, STATE_COOKIE, STATE_PATH, STATE_SECONDS } from "@/lib/auth/state";

export async function GET(request: NextRequest) {
  const { config } = readOAuthSetup();
  if (!config) return NextResponse.redirect(new URL("/?connect=off", request.url));

  const state = createState();
  const response = NextResponse.redirect(authorizeUrl(config, state));
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(STATE_COOKIE, state, cookieOptions(config, STATE_SECONDS, STATE_PATH));
  return response;
}
