import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openSession, sealSession, SESSION_COOKIE, type Session } from "@/lib/auth/session";
import { STATE_COOKIE } from "@/lib/auth/state";
import { rawDataSource } from "@/test/notion-fixtures";
import { GET as getWorkspace } from "../workspace/route";
import { GET as callback } from "./callback/route";
import { POST as disconnect } from "./disconnect/route";
import { GET as login } from "./login/route";

const APP = "http://localhost:3000";
const SECRET = "s".repeat(40);
type Call = { path: string; authorization: string | null; body: Record<string, unknown> };
let calls: Call[];
/** Stands in for Notion. Only "good" and "renewed" tokens work, and "renew-me" can be refreshed. */
let tokenStatus: number;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fault = (status: number, code: string) => json({ object: "error", status, code, message: "nope" }, status);

async function fakeNotion(url: string | URL, init: RequestInit = {}) {
  const path = new URL(String(url)).pathname;
  const authorization = new Headers(init.headers).get("authorization");
  const body = init.body ? JSON.parse(String(init.body)) : {};
  calls.push({ path, authorization, body });
  if (path === "/v1/oauth/token") {
    if (tokenStatus !== 200) return fault(tokenStatus, tokenStatus === 400 ? "invalid_grant" : "internal_server_error");
    const renewing = body.grant_type === "refresh_token";
    return json({
      access_token: renewing ? "renewed" : "good", refresh_token: "renew-me-next", token_type: "bearer",
      bot_id: "b", workspace_id: "w", workspace_name: "Acme", workspace_icon: null, owner: {}, duplicated_template_id: null,
    });
  }
  if (path === "/v1/oauth/revoke") return json({});
  if (!["Bearer good", "Bearer renewed"].includes(authorization ?? "")) return fault(401, "unauthorized");
  if (path === "/v1/users/me") return json({ object: "user", type: "bot", id: "b", bot: { workspace_name: "Acme" } });
  return json({ object: "list", results: [rawDataSource("a")], has_more: false, next_cursor: null });
}

const request = (path: string, { cookies = {}, ...init }: { cookies?: Record<string, string>; method?: string; headers?: Record<string, string> } = {}) =>
  new NextRequest(`${APP}${path}`, {
    ...init,
    headers: { host: "localhost:3000", cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; "), ...init.headers },
  });
const signedIn = (session: Session) => ({ [SESSION_COOKIE]: sealSession(session, SECRET) });

beforeEach(() => {
  calls = [];
  tokenStatus = 200;
  vi.stubGlobal("fetch", vi.fn(fakeNotion));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("NOTION_CLIENT_ID", "client-id");
  vi.stubEnv("NOTION_CLIENT_SECRET", "client-secret");
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("APP_URL", APP);
  vi.stubEnv("NOTION_TOKEN", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("signing in", () => {
  it("goes to Notion and back, then scans the shared workspace", async () => {
    const start = await login(request("/api/auth/login"));
    const target = new URL(start.headers.get("location")!);
    expect(target.origin + target.pathname).toBe("https://api.notion.com/v1/oauth/authorize");
    expect(Object.fromEntries(target.searchParams)).toMatchObject({
      client_id: "client-id", redirect_uri: `${APP}/api/auth/callback`, response_type: "code", owner: "user",
    });
    const stateCookie = start.cookies.get(STATE_COOKIE)!;
    expect(stateCookie).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/api/auth" });

    const state = target.searchParams.get("state")!;
    const end = await callback(request(`/api/auth/callback?code=abc&state=${state}`, { cookies: { [STATE_COOKIE]: stateCookie.value } }));
    expect(end.headers.get("location")).toBe(`${APP}/`);
    expect(calls[0].body).toEqual({ grant_type: "authorization_code", code: "abc", redirect_uri: `${APP}/api/auth/callback` });
    expect(calls[0].authorization).toBe(`Basic ${btoa("client-id:client-secret")}`);
    expect(end.cookies.get(STATE_COOKIE)?.maxAge).toBe(0);

    const sessionCookie = end.cookies.get(SESSION_COOKIE)!;
    expect(sessionCookie).toMatchObject({ httpOnly: true, sameSite: "lax", secure: false });
    const scan = await getWorkspace(request("/api/workspace", { cookies: { [SESSION_COOKIE]: sessionCookie.value } }));
    const body = await scan.json();
    expect(body).toMatchObject({ workspace: { name: "Acme", source: "notion" }, connection: { mode: "oauth" }, error: null });
    expect(JSON.stringify(body)).not.toMatch(/good|renew-me/);
  });

  it("marks cookies secure on an https address", async () => {
    vi.stubEnv("APP_URL", "https://carpenter.example");
    expect((await login(request("/api/auth/login"))).cookies.get(STATE_COOKIE)?.secure).toBe(true);
  });

  it.each([
    ["a missing state cookie", "code=abc&state=x", {}, "expired"],
    ["a forged state", "code=abc&state=x", { [STATE_COOKIE]: "y" }, "expired"],
    ["a cancelled prompt", "error=access_denied&state=x", { [STATE_COOKIE]: "x" }, "cancelled"],
    ["a missing code", "state=x", { [STATE_COOKIE]: "x" }, "failed"],
  ])("stops on %s without calling Notion", async (_, query, cookies, outcome) => {
    const response = await callback(request(`/api/auth/callback?${query}`, { cookies: cookies as Record<string, string> }));
    expect(response.headers.get("location")).toBe(`${APP}/?connect=${outcome}`);
    expect(response.cookies.get(SESSION_COOKIE)).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("reports a code that Notion rejects", async () => {
    tokenStatus = 400;
    const response = await callback(request("/api/auth/callback?code=used&state=x", { cookies: { [STATE_COOKIE]: "x" } }));
    expect(response.headers.get("location")).toBe(`${APP}/?connect=failed`);
  });
});

describe("a signed-in scan", () => {
  it("renews a rejected token once and saves the new pair", async () => {
    const response = await getWorkspace(request("/api/workspace", { cookies: signedIn({ accessToken: "old", refreshToken: "renew-me" }) }));
    expect(response.status).toBe(200);
    expect(openSession(response.cookies.get(SESSION_COOKIE)?.value, SECRET)).toEqual({ accessToken: "renewed", refreshToken: "renew-me-next" });
    expect(calls.filter((c) => c.path === "/v1/oauth/token")).toHaveLength(1);
  });

  it("asks to connect again when the refresh token is refused or missing", async () => {
    tokenStatus = 400;
    for (const refreshToken of ["spent", null]) {
      const response = await getWorkspace(request("/api/workspace", { cookies: signedIn({ accessToken: "old", refreshToken }) }));
      expect(response.status).toBe(502);
      expect(await response.json()).toMatchObject({ workspace: null, error: expect.stringMatching(/Connect your workspace again/) });
    }
  });

  it("never falls back to the owner's token", async () => {
    vi.stubEnv("NOTION_TOKEN", "good");
    const response = await getWorkspace(request("/api/workspace", { cookies: signedIn({ accessToken: "old", refreshToken: null }) }));
    expect((await response.json()).workspace).toBeNull();
    expect(calls.every((c) => c.authorization !== "Bearer good")).toBe(true);
  });
});

describe("without a session", () => {
  it("shows the sample with a way to connect, and ignores a tampered cookie", async () => {
    const response = await getWorkspace(request("/api/workspace", { cookies: { [SESSION_COOKIE]: "junk" } }));
    expect(await response.json()).toMatchObject({
      workspace: { source: "sample" }, connection: { mode: "sample", connectUrl: `${APP}/api/auth/login` },
    });
  });

  it("uses the owner's token on this computer only", async () => {
    vi.stubEnv("NOTION_TOKEN", "good");
    expect((await (await getWorkspace(request("/api/workspace"))).json()).connection.mode).toBe("token");
    calls = [];
    const remote = { headers: { host: "carpenter.example" } };
    expect((await (await getWorkspace(request("/api/workspace", remote))).json()).connection.mode).toBe("sample");
    vi.stubEnv("NOTION_CLIENT_ID", "");
    vi.stubEnv("NOTION_CLIENT_SECRET", "");
    expect((await getWorkspace(request("/api/workspace", remote))).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it("sends people back when sign-in is off", async () => {
    vi.stubEnv("SESSION_SECRET", "short");
    expect((await login(request("/api/auth/login"))).headers.get("location")).toBe(`${APP}/?connect=off`);
  });
});

describe("disconnecting", () => {
  const cookies = () => signedIn({ accessToken: "good", refreshToken: "r" });

  it("cancels the token at Notion and clears the cookie", async () => {
    const response = await disconnect(request("/api/auth/disconnect", { method: "POST", cookies: cookies(), headers: { origin: APP } }));
    expect(calls).toMatchObject([{ path: "/v1/oauth/revoke", body: { token: "good" } }]);
    expect(response.cookies.get(SESSION_COOKIE)).toMatchObject({ value: "", maxAge: 0 });
  });

  it("clears the cookie even when Notion can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));
    const response = await disconnect(request("/api/auth/disconnect", { method: "POST", cookies: cookies(), headers: { origin: APP } }));
    expect(response.cookies.get(SESSION_COOKIE)?.value).toBe("");
  });

  it.each([undefined, "null", "https://evil.example", "http://localhost:4000"])("refuses origin %s", async (origin) => {
    const headers: Record<string, string> = origin ? { origin } : {};
    const response = await disconnect(request("/api/auth/disconnect", { method: "POST", cookies: cookies(), headers }));
    expect(response.status).toBe(403);
    expect(calls).toEqual([]);
  });
});
