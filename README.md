# nikhilsolomon.com

Personal portfolio with a built-in admin panel. Express + SQLite, no external services required.

## Run locally

```bash
npm install
cp .env.example .env        # optional; defaults work for local dev
npm run dev                 # http://localhost:3000, admin at /admin
```

The first visit to `/admin` asks you to set a password. The database and uploads live in `./data` (gitignored) and are created automatically with your content and seven starter projects.

## What's inside

| Path | What it does |
| --- | --- |
| `server.js` | Express app: sessions, static files, routes |
| `src/db.js` | SQLite schema and data access (uses Node's built-in `node:sqlite`) |
| `src/content.js` | Default site content and starter projects, editable later in the admin |
| `src/routes/site.js` | Public pages, contact API, analytics beacon, OG images, sitemap, 404 |
| `src/routes/admin.js` | Login, projects CRUD, uploads, site content editor, inbox, analytics |
| `views/` | EJS templates (`site.ejs` is the home page, `admin/` the panel) |
| `src/github.js` | GitHub sync: repos, utilities and app icons, snapshot in `content/github.json` |
| `public/site.css`, `public/site.js` | The menu bar design: popovers, utility demos, live GitHub refresh |
| `data/` | `portfolio.db`, `uploads/`, generated `og/` images |

## Admin features

- Projects: create, edit, delete, drag to reorder, draft or publish, featured flag
- Cover and gallery images: uploaded files are resized and converted to WebP
- Case studies in Markdown, with live/source/paper links and a headline result
- Site content: name, headline, roles, bio, stats, "what I do", skills, timeline, approach, socials, SEO, résumé PDF
- Messages: contact-form inbox, optional email notification over SMTP
- Analytics: views, unique visitors, project opens, referrers, top pages and 404 hits (cookie-free)

## Public URLs

- `/` home, `/fivem/` the FiveM hobby scripts (kept off the résumé), `/work/<slug>` project page (server-rendered, shareable, SEO meta + OG image)
- `/og/<slug>.png` social preview image, `/sitemap.xml`, `/robots.txt`, `/healthz`
- Unknown URLs render the branded 404 page and are logged

## Scripts

```bash
npm run seed                 # re-apply default site content (keeps your projects)
npm run seed -- --force      # also replace all projects with the starter set
npm run reset-password       # set a new admin password
```

## Online admin (Supabase)

The live site is static, so its admin is a static page too: `https://nikhilsolomon.com/admin/`. It signs in with Supabase Auth and edits content stored in a Supabase project; the build reads that content and bakes it into the pages.

What you can do there: edit all site text, reorder or hide home page sections, pick the default colour theme, add and edit case studies (with image uploads), show, hide, re-categorise and feature GitHub repos, read contact-form messages, and press **Publish** to rebuild the live site.

**Preview** (top bar, and inside the project editor) renders the real site in the browser from what is in the editor, saved or not, at desktop, tablet and phone widths. It uses the same templates and page logic as the build (`src/shell.js`), so nothing is published until you press Publish.

**Analytics** shows page views, visitors, top pages, referrers, countries, devices and tracked clicks for the last 7, 30 or 90 days. Visits are stored in the `portfolio_events` table with no cookies and no IP addresses, kept for 90 days, and readable only by the admin.

One-time setup:

1. Create a project at supabase.com and run `supabase/schema.sql` in its SQL editor.
2. In Authentication > Users add your login, then run the `insert into public.portfolio_admins ...` line at the bottom of the schema with your email. Turn off public sign-ups.
3. Give the build the project URL and the anon (public) key:
   ```bash
   gh variable set SUPABASE_URL --body "https://YOUR-PROJECT.supabase.co"
   gh variable set SUPABASE_ANON_KEY --body "YOUR-ANON-KEY"
   ```
   For local builds put the same two values in `.env`.
4. Push, open `/admin/`, sign in, and choose **Import current content**.
5. Optional, for the Publish button: save a fine-grained GitHub token (this repo only, Actions: read and write) under Settings in the admin.

How it holds together:

- The anon key is public by design. Row level security in `supabase/schema.sql` lets visitors read published content and send a contact message, and nothing else; only your login can write.
- Every build publishes `content.json`. If Supabase cannot be reached (a paused free project, for example), the next build reuses that snapshot instead of falling back to defaults.
- The contact form writes to the Supabase inbox, and opens the visitor's email app if that fails.
- Without Supabase configured the site builds exactly as before, from `src/content.js`.

The older server-side admin (`server.js`, `/admin` under Express, SQLite) still works for local use but is no longer needed for the live site.

## GitHub sync

The Utilities and Repos sections are not hand-written; they come from the GitHub API (`src/github.js`).

- Every build (and the live server, every few hours) pulls the public, non-fork repos and writes a snapshot to `content/github.json`. If GitHub is unreachable the committed snapshot is used.
- The Pages workflow also runs on a schedule, so a new repo shows up on the site within a few hours without touching this repo.
- In the browser, `public/site.js` asks GitHub again on page load to refresh stars and push dates and to add repos created since the last build.
- A repo becomes a **menu bar utility** (card, status icon and popover) when it has the topic `mac-utilities`, `menu-bar` or `utility`, or is listed in `EXTRA` in `src/github.js`. Its app icon is picked up from an `.iconset` in the repo. `EXTRA` also assigns the interactive demos (`brightness`, `mixer`, `nudge`).

- A repo is listed under **Game scripting** when it is written in Lua or has a topic such as `fivem` or `esx`. The one with screenshots (any `screenshots/` folder) is featured; highlight bullets come from `EXTRA`.

```bash
npm run sync       # refresh content/github.json now (set GITHUB_TOKEN to avoid the anonymous rate limit)
```

## Static mode (no server, no admin)

```bash
npm run build      # renders everything to dist/ (HTML, project pages, 404, sitemap, OG images, uploads)
npm run preview    # serves dist/ at http://localhost:4173 to check it
```

In static mode the contact form opens the visitor's email app with the message pre-filled, and analytics is off. Everything else, including the project modal and per-project URLs, works the same. `.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`. To ship content you edited in the local admin, run `npm run export` first and commit the `content/` folder; the build uses it when there is no database.

## Apps served from this domain

`https://nikhilsolomon.com/routes/` is [Route Planner](https://github.com/nikhilSolomon/RoutePlanner), a separate repository. The Pages workflow clones it, builds it and copies the result into `dist/routes/` after the site itself is built, so it is not part of a local `npm run build`. A change pushed to that repository reaches this domain at the next build here: the next push, the six-hourly schedule, or "Run workflow" on the Actions tab. The site's service worker leaves `/routes/` alone, because the app has its own.

## Deploy

See [DEPLOY.md](DEPLOY.md) for Render (simplest), Docker on a VPS, and pointing `nikhilsolomon.com` at it.
