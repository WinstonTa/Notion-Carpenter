import { randomBytes, timingSafeEqual } from "node:crypto";

/**
 * A one-time value kept in a cookie and echoed back by Notion. It proves that the
 * person finishing a sign-in is the one who started it in this browser.
 */
export const STATE_COOKIE = "carpenter_state";
export const STATE_SECONDS = 600;
export const STATE_PATH = "/api/auth";

export const createState = () => randomBytes(32).toString("base64url");

export function statesMatch(expected: string | undefined, received: string | null): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}
