import type { DataSource, Property, Workspace } from "./schema/types";

type Extra = Omit<Partial<Property>, "id" | "name" | "type">;
const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");
const p = (name: string, type: string, extra: Extra = {}): Property => ({
  id: slug(name), name, type, description: null, ...extra,
});
const title = (name = "Name") => p(name, "title");
/** `synced` is the matching property on the target; leave it out for a one-way relation. */
const rel = (name: string, target: string, synced?: string) =>
  p(name, "relation", { relation: { targetId: slug(target), syncedPropertyId: synced ? slug(synced) : null } });
const roll = (name: string, calculation: string, target: string, via: string) =>
  p(name, "rollup", {
    rollup: {
      relationPropertyId: slug(via), relationName: via,
      targetPropertyId: slug(target), targetName: target, calculation,
    },
  });
const db = (name: string, emoji: string, location: string, properties: Property[], description?: string): DataSource => ({
  id: slug(name), databaseId: slug(name), title: name, emoji, location, properties,
  description: description ?? null, url: null, accessible: true,
});

/** A made-up design studio, with hubs, rollup chains, a self-relation, a one-way relation and strays. */
export const sampleWorkspace: Workspace = {
  name: "Sample studio",
  source: "sample",
  scannedAt: "2026-12-24T09:00:00.000Z",
  warnings: [],
  dataSources: [
    db("Areas", "🧭", "Studio home", [
      title(), rel("Goals", "Goals", "Area"), rel("Projects", "Projects", "Area"),
      roll("Open projects", "count", "Name", "Projects"), p("Owner", "people"),
    ]),
    db("Goals", "🎯", "Studio home", [
      title(), rel("Area", "Areas", "Goals"), rel("Projects", "Projects", "Goal"),
      roll("Average progress", "average", "Progress", "Projects"),
      p("Quarter", "select", { options: ["Q1", "Q2", "Q3", "Q4"] }), p("Deadline", "date"),
    ]),
    db("Projects", "📐", "Studio home", [
      title(), rel("Area", "Areas", "Projects"), rel("Client", "Companies", "Projects"),
      rel("Goal", "Goals", "Projects"), rel("Meetings", "Meetings", "Project"), rel("Tasks", "Tasks", "Project"),
      roll("Billed", "sum", "Amount", "Invoices"), roll("Hours", "sum", "Hours", "Tasks"),
      roll("Progress", "percent_checked", "Done", "Tasks"), rel("Invoices", "Invoices", "Project"),
      p("Effective rate", "formula", { formula: 'prop("Billed") / prop("Hours")' }),
      p("Status", "status", { options: ["Planned", "Active", "Shipped"] }), p("Timeline", "date"),
    ], "Everything the studio has agreed to deliver."),
    db("Tasks", "✅", "Studio home", [
      title(), rel("Assignee", "People", "Tasks"), rel("Parent task", "Tasks", "Subtasks"),
      rel("Project", "Projects", "Tasks"), rel("Subtasks", "Tasks", "Parent task"),
      roll("Client", "show_original", "Client", "Project"),
      p("Done", "checkbox"), p("Due", "date"), p("Hours", "number"),
      p("Priority", "select", { options: ["Low", "Medium", "High"] }),
    ]),
    db("Meetings", "🗓️", "Studio home", [
      title(), rel("Attendees", "People", "Meetings"), rel("Project", "Projects", "Meetings"),
      p("Date", "date"), p("Recording", "url"),
    ]),
    db("People", "👋", "CRM", [
      title(), rel("Company", "Companies", "People"), rel("Meetings", "Meetings", "Attendees"),
      rel("Tasks", "Tasks", "Assignee"), roll("Last met", "latest_date", "Date", "Meetings"),
      p("Email", "email"), p("Phone", "phone_number"),
    ]),
    db("Companies", "🏢", "CRM", [
      title(), rel("Invoices", "Invoices", "Company"), rel("People", "People", "Company"),
      rel("Projects", "Projects", "Client"), roll("Total billed", "sum", "Amount", "Invoices"),
      p("Website", "url"),
    ]),
    db("Invoices", "🧾", "Finance", [
      title("Number"), rel("Company", "Companies", "Invoices"), rel("Project", "Projects", "Invoices"),
      p("Amount", "number"), p("Paid", "checkbox"), p("Sent", "date"),
    ]),
    db("Research notes", "🔎", "Library", [
      title(), rel("Related project", "Projects"), p("Source", "url"),
      p("Tags", "multi_select", { options: ["Materials", "Type", "Print"] }),
    ]),
    db("Reading list", "📚", "Library", [
      title("Title"), p("Author", "rich_text"), p("Finished", "date"),
    ]),
    db("Old task tracker", "📦", "Archive", [title(), p("Done", "checkbox"), p("Notes", "rich_text")]),
  ],
};
