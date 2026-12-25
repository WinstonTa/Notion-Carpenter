import { describe, expect, it } from "vitest";
import { openSession, sealSession, SESSION_SECONDS } from "./session";
import { createState, statesMatch } from "./state";

const secret = "a".repeat(32);
const session = { accessToken: "access", refreshToken: "refresh" };

describe("sealed sessions", () => {
  it("opens what it sealed, without exposing the tokens", () => {
    const sealed = sealSession(session, secret);
    expect(openSession(sealed, secret)).toEqual(session);
    expect(Buffer.from(sealed, "base64url").toString("latin1")).not.toContain("access");
    expect(sealSession(session, secret)).not.toBe(sealed);
  });

  it("rejects another secret, any changed byte, and expired sessions", () => {
    const now = Date.now();
    const sealed = sealSession(session, secret, now);
    expect(openSession(sealed, "b".repeat(32))).toBeNull();
    expect(openSession(sealed, secret, now + SESSION_SECONDS * 1000)).toBeNull();
    const bytes = Buffer.from(sealed, "base64url");
    for (const i of [0, 12, 28, bytes.length - 1]) {
      const changed = Buffer.from(bytes);
      changed[i] ^= 1;
      expect(openSession(changed.toString("base64url"), secret)).toBeNull();
    }
  });

  it.each([undefined, "", "junk", "AAAA"])("rejects malformed cookie %j", (value) => {
    expect(openSession(value, secret)).toBeNull();
  });
});

describe("sign-in state", () => {
  it("matches only the same value", () => {
    const state = createState();
    expect(statesMatch(state, state)).toBe(true);
    expect(statesMatch(state, createState())).toBe(false);
    expect(statesMatch(state, state.slice(1))).toBe(false);
    expect(statesMatch(undefined, null)).toBe(false);
    expect(statesMatch("", "")).toBe(false);
  });
});
