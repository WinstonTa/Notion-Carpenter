const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * True when the request was addressed to this computer. With a personal token,
 * anyone who can reach the app can read the owner's schema, so it must stay local.
 * Checking the Host header also blocks other websites from reaching it by DNS rebinding.
 */
export function isLocalRequest(host: string | null): boolean {
  return host !== null && LOCAL_HOSTS.has(host.toLowerCase().replace(/:\d+$/, ""));
}
