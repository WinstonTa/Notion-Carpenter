import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { OAuthConfig } from "./config";

export type Session = { accessToken: string; refreshToken: string | null };

export const SESSION_COOKIE = "carpenter_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 30;

const key = (secret: string) =>
  Buffer.from(hkdfSync("sha256", secret, "", "notion-carpenter session v1", 32));

/** Encrypts with AES-256-GCM, which also makes any change to the cookie detectable. */
export function sealSession(session: Session, secret: string, now = Date.now()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const payload = JSON.stringify({ ...session, expiresAt: now + SESSION_SECONDS * 1000 });
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

/** Returns null for anything missing, altered, expired or sealed with another secret. */
export function openSession(sealed: string | undefined, secret: string, now = Date.now()): Session | null {
  if (!sealed) return null;
  try {
    const data = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(secret), data.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(data.subarray(12, 28));
    const payload = JSON.parse(
      Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8"),
    );
    if (typeof payload.accessToken !== "string" || !(payload.expiresAt > now)) return null;
    return { accessToken: payload.accessToken, refreshToken: payload.refreshToken ?? null };
  } catch {
    return null;
  }
}

/** Page scripts can't read these cookies, and other sites can't send them with a POST. */
export const cookieOptions = (config: OAuthConfig, maxAge: number, path = "/") => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.appUrl.startsWith("https:"),
  path,
  maxAge,
});

export const readSession = (request: NextRequest, config: OAuthConfig) =>
  openSession(request.cookies.get(SESSION_COOKIE)?.value, config.sessionSecret);

export function writeSession(response: NextResponse, config: OAuthConfig, session: Session | null) {
  response.cookies.set(
    SESSION_COOKIE,
    session ? sealSession(session, config.sessionSecret) : "",
    cookieOptions(config, session ? SESSION_SECONDS : 0),
  );
}
