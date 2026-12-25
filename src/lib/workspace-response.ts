import type { Workspace } from "./schema/types";

export type Connection = {
  /** Where the data came from: a signed-in person, the owner's personal token, or the sample. */
  mode: "oauth" | "token" | "sample";
  /** Null when sign-in isn't set up. */
  connectUrl: string | null;
};

export type WorkspaceResponse = {
  workspace: Workspace | null;
  connection: Connection;
  error: string | null;
};
