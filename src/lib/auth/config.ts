export type OAuthConfig = {
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  /** Where people open the app, without a trailing slash. */
  appUrl: string;
  redirectUri: string;
};

/** `config` is null when sign-in is off. `problem` says why, if it was only half set up. */
export type OAuthSetup = { config: OAuthConfig | null; problem: string | null };

export const MIN_SECRET_LENGTH = 32;
const off = (problem: string | null = null): OAuthSetup => ({ config: null, problem });

export function readOAuthSetup(env: Record<string, string | undefined> = process.env): OAuthSetup {
  const read = (name: string) => env[name]?.trim() ?? "";
  const clientId = read("NOTION_CLIENT_ID");
  const clientSecret = read("NOTION_CLIENT_SECRET");
  const sessionSecret = read("SESSION_SECRET");

  if (!clientId && !clientSecret) return off();
  if (!clientId) return off("Sign-in is off: NOTION_CLIENT_ID is missing.");
  if (!clientSecret) return off("Sign-in is off: NOTION_CLIENT_SECRET is missing.");
  if (sessionSecret.length < MIN_SECRET_LENGTH) {
    return off(`Sign-in is off: SESSION_SECRET needs at least ${MIN_SECRET_LENGTH} characters.`);
  }

  let url: URL;
  try {
    url = new URL(read("APP_URL") || "http://localhost:3000");
  } catch {
    return off("Sign-in is off: APP_URL isn't a valid address.");
  }
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) {
    return off("Sign-in is off: APP_URL must start with https://.");
  }

  return {
    config: { clientId, clientSecret, sessionSecret, appUrl: url.origin, redirectUri: `${url.origin}/api/auth/callback` },
    problem: null,
  };
}
