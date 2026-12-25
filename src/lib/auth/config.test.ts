import { describe, expect, it } from "vitest";
import { readOAuthSetup } from "./config";

const complete = {
  NOTION_CLIENT_ID: "id", NOTION_CLIENT_SECRET: "secret", SESSION_SECRET: "s".repeat(32), APP_URL: "https://carpenter.example/",
};

describe("readOAuthSetup", () => {
  it("builds the redirect address from APP_URL, or localhost by default", () => {
    expect(readOAuthSetup(complete).config?.redirectUri).toBe("https://carpenter.example/api/auth/callback");
    expect(readOAuthSetup({ ...complete, APP_URL: "" }).config?.appUrl).toBe("http://localhost:3000");
  });

  it("stays quietly off when nothing is set", () => {
    expect(readOAuthSetup({})).toEqual({ config: null, problem: null });
  });

  it.each([
    [{ NOTION_CLIENT_ID: "" }, /NOTION_CLIENT_ID/],
    [{ NOTION_CLIENT_SECRET: " " }, /NOTION_CLIENT_SECRET/],
    [{ SESSION_SECRET: "short" }, /32 characters/],
    [{ SESSION_SECRET: undefined }, /32 characters/],
    [{ APP_URL: "not a url" }, /APP_URL/],
    [{ APP_URL: "http://carpenter.example" }, /https/],
    [{ APP_URL: "ftp://localhost" }, /https/],
  ])("explains a half-finished setup: %j", (change, problem) => {
    const setup = readOAuthSetup({ ...complete, ...change });
    expect(setup.config).toBeNull();
    expect(setup.problem).toMatch(problem);
  });
});
