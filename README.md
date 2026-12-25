<div align="center">

# Notion Carpenter

**See how all your Notion databases fit together, on one map.**

[![CI](https://github.com/WinstonTa/Notion-Carpenter/actions/workflows/ci.yml/badge.svg)](https://github.com/WinstonTa/Notion-Carpenter/actions/workflows/ci.yml)
![Status: early version](https://img.shields.io/badge/Status-Early%20version-D97706)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-3178C6)](package.json)

[Install](#install) · [Set up](#set-up) · [Use](#use) · [Your data](#your-data) · [Troubleshooting](#troubleshooting) · [Development](#development)

</div>

Notion Carpenter is for people whose workspace has more databases than they can keep in their head. It reads each database's properties, relations, rollups and formulas, then draws them as connected tables, like a SQL schema diagram. It only reads from Notion and never changes anything there.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/map-dark.jpg">
  <img src="docs/assets/map-light.jpg" alt="Map of a sample workspace: eleven databases drawn as tables, with lines joining their relation properties">
</picture>

## Features

- **See what connects to what**: each line joins the exact two properties that hold a relation. A dovetail joint means two-way, a round dowel means one-way.
- **Trace rollups**: see what each rollup calculates and through which relation, and which rollups elsewhere read a database.
- **Focus on one database**: show only the databases related to it.
- **Find things by name**: search database names, property names and the page a database sits on.
- **Spot strays**: databases with no relations are labelled in the list.

## Install

You need [Node.js](https://nodejs.org/en/download) 22 or later.

```powershell
git clone https://github.com/WinstonTa/Notion-Carpenter.git
```

```powershell
cd Notion-Carpenter
```

```powershell
npm install
```

```powershell
npm run dev
```

Open [localhost:3000](http://localhost:3000). You'll see a made-up workspace until you connect Notion.

## Set up

Copy the example settings file, then choose one of the two ways to connect.

```powershell
Copy-Item .env.example .env.local
```

### Only for you: personal token

The quickest way. It sees every database you can, and works only on your own computer.

1. In the [Notion developer portal](https://www.notion.so/developers), create a personal access token for your workspace with the **Notion API** capability.
2. Paste it after `NOTION_TOKEN=` in `.env.local`.
3. Stop the app and run `npm run dev` again. Your workspace name appears at the top left.

### For other people: sign in with Notion

Each person connects their own account and picks the pages to share.

1. In [Developer connections](https://app.notion.com/developers/connections), select **New connection** and choose **OAuth**.
2. Add `http://localhost:3000/api/auth/callback` as a redirect URI. For a hosted app, use its own address instead.
3. Under **Installable in**, choose which workspaces can connect. Notion doesn't let you change this later.
4. On the **Configuration** tab, allow reading content and nothing else. Copy the client ID and secret into `.env.local`.
5. Make a secret for encrypting sign-in cookies, and paste it after `SESSION_SECRET=`:

   ```powershell
   node -e "console.log(crypto.randomBytes(32).toString('hex'))"
   ```

6. Set `APP_URL` to the address people open. Leave it as it is for local use.
7. Restart the app and choose **Connect Notion**. In Notion's page picker, tick your top-level pages, which includes everything inside them.

## Use

- **Click a database** on the map or in the list to see its details and fade everything unrelated.
- **Choose Show only related** to see just that database and its direct relations.
- **Turn off Show every property** to keep only the properties that link databases. Workspaces with more than 25 databases start this way.
- **Drag** a table to move it. Positions aren't saved yet.
- **Choose Scan again** after you change something in Notion.
- **Choose Share more pages** if you signed in and a database is missing, or **Disconnect** to remove the app's access.

## Your data

The app reads database structure, plus the titles of the pages that hold your databases. It doesn't request the rows in them, and it doesn't store the results: each scan lives in the open browser tab.

- **Personal token:** stays in `.env.local` on your computer, which Git ignores, and is sent only to Notion. The app uses it only for requests made from that computer. Leave it out of any hosted copy.
- **Signing in:** the access Notion grants is kept in an encrypted cookie in your browser for up to 30 days. Page scripts can't read it, and the server keeps no copy. **Disconnect** cancels it at Notion and clears the cookie.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| "Notion rejected the token." | Check that the whole token is in `.env.local`, then restart the app. |
| "1 related database isn't shared with this app." | If you signed in, choose **Share more pages**. If someone else owns it, ask them for access, then choose **Scan again**. |
| "Notion no longer accepts this connection." | Choose **Connect again**. |
| "Sign-in is off: ..." | Fix the setting it names in `.env.local`, then restart the app. |
| Notion says the redirect URI is wrong | The one in your connection must match `APP_URL` followed by `/api/auth/callback`. |
| A database is missing | Notion's search can lag behind and doesn't promise a full list. Wait a few minutes, then choose **Scan again**. |
| The first scan is slow | Notion allows about 3 requests a second on most plans, so large workspaces take longer. |

## Development

```powershell
npm test
```

```powershell
npm run typecheck
```

```powershell
npm run lint
```

GitHub runs these and a production build on every pull request.

## How it works

```
Notion API  ──►  scan and normalize  ──►  one workspace model  ──►  schema map
```

- **Search, then follow relations.** Notion's search can miss databases, so the scan also opens any database that a relation points to.
- **One model for every view.** The map never touches raw Notion responses, so new kinds of views can reuse the same scan. It lives in [`src/lib/schema`](src/lib/schema).
- **Several layouts, best one wins.** The map arranges tables a few ways and keeps the one that stays the most readable on screen.

<!-- USER: Why I built this. In your own words: what problem did you have, and why does it matter to you? -->

<!-- USER: Choose a license. Until there is one, others have no permission to reuse this code. -->
