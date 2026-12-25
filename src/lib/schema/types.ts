/** The app's own view of a workspace. Every visualization reads this, never raw Notion responses. */

export type Relation = {
  targetId: string;
  /** Set only for two-way relations: the matching property on the target. */
  syncedPropertyId: string | null;
};

export type Rollup = {
  relationPropertyId: string;
  relationName: string;
  targetPropertyId: string;
  targetName: string;
  calculation: string;
};

export type Property = {
  id: string;
  name: string;
  /** Notion's type name. Kept as a string so new Notion types still display. */
  type: string;
  description: string | null;
  options?: string[];
  relation?: Relation;
  rollup?: Rollup;
  formula?: string;
};

export type DataSource = {
  id: string;
  databaseId: string | null;
  title: string;
  emoji: string | null;
  description: string | null;
  url: string | null;
  /** Title of the page that holds the database, when it can be read. */
  location: string | null;
  properties: Property[];
  /** False when a relation points here but the token cannot open it. */
  accessible: boolean;
};

export type Workspace = {
  name: string;
  source: "sample" | "notion";
  scannedAt: string;
  dataSources: DataSource[];
  warnings: string[];
};

export type Relationship = {
  id: string;
  sourceId: string;
  sourcePropertyId: string;
  targetId: string;
  /** Null for a one-way relation, which has no property on the target. */
  targetPropertyId: string | null;
};
