import "server-only";
import { Client } from "@notionhq/client";
import type { OAuthConfig } from "./config";
import type { Session } from "./session";

const client = () => new Client({ notionVersion: "2026-12-01", logger: () => {} });
const credentials = (config: OAuthConfig) => ({ client_id: config.clientId, client_secret: config.clientSecret });

export function authorizeUrl(config: OAuthConfig, state: string): string {
  const url = new URL("https://api.notion.com/v1/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    owner: "user",
    state,
  }).toString();
  return url.href;
}

type TokenResponse = Awaited<ReturnType<Client["oauth"]["token"]>>;
const toSession = (response: TokenResponse): Session => ({
  accessToken: response.access_token,
  refreshToken: "refresh_token" in response ? response.refresh_token : null,
});

export const exchangeCode = async (config: OAuthConfig, code: string) =>
  toSession(
    await client().oauth.token({
      ...credentials(config),
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirectUri,
    }),
  );

export const refreshSession = async (config: OAuthConfig, refreshToken: string) =>
  toSession(
    await client().oauth.token({ ...credentials(config), grant_type: "refresh_token", refresh_token: refreshToken }),
  );

export const revokeSession = (config: OAuthConfig, session: Session) =>
  client().oauth.revoke({ ...credentials(config), token: session.accessToken });
