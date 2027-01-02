// Renders the site to plain files in dist/ for static hosting (GitHub Pages, Netlify, Cloudflare Pages).
// Content comes from Supabase when SUPABASE_URL and SUPABASE_ANON_KEY are set (edited at /admin),
// otherwise from the local database, content/export.json or the built-in defaults.
import 'dotenv/config';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ejs from 'ejs';
import { fileURLToPath } from 'node:url';
import { pullContent, SB, sbOn } from '../src/remote.js';
import { DEFAULT_SITE, DEFAULT_PROJECTS } from '../src/content.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');
// SITE_URL in .env is often the local dev URL; the static build is for the real domain, so PUBLIC_URL wins, then a non-local SITE_URL, then the default.
const envUrl = process.env.PUBLIC_URL || process.env.SITE_URL || '';
const siteUrl = (/^https?:\/\/(localhost|127\.)/.test(envUrl) || !envUrl ? 'https://nikhilsolomon.com' : envUrl).replace(/\/$/, '');
const domain = new URL(siteUrl).hostname;

// Remote content is loaded into a throwaway database so a local data/ folder is never overwritten.
// With Supabase configured but still empty, build from the defaults rather than a stale local database.
const remote = (await pullContent(siteUrl)) || (sbOn() ? { site: DEFAULT_SITE, projects: DEFAULT_PROJECTS, source: 'the built-in defaults' } : null);
if (remote) process.env.DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-build-'));
const { DATA_DIR, seedIfEmpty, replaceContent, projects, getSite } = await import('../src/db.js');
const { homeLocals, projectLocals, notFoundLocals, resumeLocals, fivemLocals, projectsLocals, sitemapXml, robotsTxt, SECTIONS, PALETTES } = await import('../src/pages.js');
const { ogImage } = await import('../src/og.js');
const { syncGithub, githubData } = await import('../src/github.js');
const { resumePdf } = await import('../src/resume.js');
const { default: sharp } = await import('sharp');

seedIfEmpty();
if (remote) { replaceContent(remote); console.log(`Content: ${remote.projects.length} projects from ${remote.source}.`); }
// Pull the latest repos from GitHub; if that fails the committed snapshot in content/github.json is used.
try { const d = await syncGithub(); console.log(`GitHub: ${d.repos.length} repos synced.`); } catch (e) { console.warn('GitHub sync skipped, using snapshot:', e.message); }
await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(path.join(out, 'work'), { recursive: true });
const render = (view, locals) => ejs.renderFile(path.join(root, 'views', view + '.ejs'), { ...locals, staticMode: true }, { root: path.join(root, 'views') });
const write = async (rel, content) => { const f = path.join(out, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, content); };
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

// Browsers and Cloudflare cache assets for hours; a per-build version on their URLs makes every deploy show up at once.
const ver = Date.now().toString(36);
const stamp = (html) => html.replace(/(href|src)="(\/(?:site|extras|mac|admin\/admin|admin\/config)\.(?:css|js))"/g, `$1="$2?v=${ver}"`);
const site = getSite(), list = projects.all();
await write('index.html', stamp(await render('site', homeLocals(siteUrl))));
for (const p of list) await write(`work/${p.slug}/index.html`, stamp(await render('project', projectLocals(p, siteUrl))));
const side = projectsLocals(siteUrl);
if (side) await write('projects/index.html', stamp(await render('projects', side)));
const fivem = fivemLocals(siteUrl);
if (fivem) await write('fivem/index.html', stamp(await render('fivem', fivem)));
await write('404.html', stamp(await render('404', notFoundLocals('', siteUrl))));
// Résumé: a page and a PDF made from the same content. An uploaded PDF (site.resume_url) wins for the download button.
const cvLocals = resumeLocals(siteUrl), features = cvLocals.features;
if (features.resume) {
  await write('resume/index.html', stamp(await render('resume', cvLocals)));
  await write('resume.pdf', await resumePdf(cvLocals.cv));
}
await write('sitemap.xml', sitemapXml(siteUrl));
await write('robots.txt', robotsTxt(siteUrl));
await write('CNAME', domain + '\n');            // GitHub Pages custom domain
await write('.nojekyll', '');                     // let GitHub serve files/folders starting with _ or .
// What this build was made from; the next build falls back to it if Supabase cannot be reached.
await write('content.json', JSON.stringify({ site, projects: list, built: new Date().toISOString() }));

// Admin page: a static app that signs in to Supabase and edits the content there.
await fs.cp(path.join(root, 'admin'), path.join(out, 'admin'), { recursive: true });
await write('admin/index.html', stamp(await fs.readFile(path.join(root, 'admin', 'index.html'), 'utf8')));
await write('admin/config.js', `window.__ADMIN__ = ${json({
  supabaseUrl: SB.url, supabaseKey: SB.key, configured: sbOn(),
  repo: process.env.GITHUB_REPOSITORY || 'nikhilSolomon/Portfolio', workflow: 'pages.yml', branch: 'main',
  ghUser: process.env.GITHUB_USER || 'nikhilSolomon', sections: SECTIONS, palettes: PALETTES
})};\n`);
// Live preview in the admin: the same templates, page logic and libraries the build uses, run in the browser.
const tpl = {};
for (const dir of ['', 'partials', 'sections']) for (const f of await fs.readdir(path.join(root, 'views', dir))) {
  if (f.endsWith('.ejs')) tpl[path.posix.join(dir, f.slice(0, -4))] = await fs.readFile(path.join(root, 'views', dir, f), 'utf8');
}
await write('admin/preview.json', JSON.stringify({ templates: tpl, github: githubData(), siteUrl }));
await fs.copyFile(path.join(root, 'src', 'shell.js'), path.join(out, 'admin', 'shell.js'));
await fs.copyFile(path.join(root, 'node_modules', 'ejs', 'ejs.min.js'), path.join(out, 'admin', 'ejs.min.js'));
await fs.copyFile(path.join(root, 'node_modules', 'marked', 'lib', 'marked.umd.js'), path.join(out, 'admin', 'marked.umd.js'));
// Starting content for an empty Supabase project (the admin offers to import it on first sign-in).
await write('admin/defaults.json', JSON.stringify({ site: DEFAULT_SITE, projects: DEFAULT_PROJECTS }));

// Social preview images
await fs.mkdir(path.join(out, 'og'), { recursive: true });
const v = Date.now().toString(36);
await fs.copyFile(await ogImage({ key: 'default', name: site.name, title: site.headline.replace(/\*/g, ''), kicker: site.title, version: v }), path.join(out, 'og', 'default.png'));
for (const p of list) await fs.copyFile(await ogImage({ key: p.slug, name: site.name, title: p.title, kicker: p.kicker, version: v }), path.join(out, 'og', `${p.slug}.png`));

// Public assets (without the old server-side admin panel) and locally uploaded images
for (const f of ['site.css', 'site.js', 'extras.js', 'mac.js']) await fs.copyFile(path.join(root, 'public', f), path.join(out, f));

// Installable app: icons, a web manifest and a service worker that keeps the pages readable offline.
const icon = (pad, r) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${r}" fill="#15140F"/><g transform="translate(32 32) scale(${pad}) translate(-32 -32)"><rect x="10" y="14" width="44" height="9" rx="4.5" fill="#ECE8DF"/><circle cx="44" cy="40" r="8" fill="#FF4A1C"/></g></svg>`);
await fs.mkdir(path.join(out, 'icons'), { recursive: true });
for (const [name, size, pad, r] of [['icon-192.png', 192, 1, 15], ['icon-512.png', 512, 1, 15], ['maskable-512.png', 512, 0.72, 0], ['apple-touch-icon.png', 180, 0.86, 0]])
  await sharp(icon(pad, r), { density: 600 }).resize(size, size).png().toFile(path.join(out, 'icons', name));
await write('manifest.webmanifest', JSON.stringify({
  name: site.name, short_name: site.name.split(' ')[0], description: (site.seo && site.seo.description) || site.intro || site.title, lang: 'en',
  start_url: '/', scope: '/', display: 'standalone', background_color: '#0F0E0C', theme_color: '#0F0E0C',
  icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  shortcuts: [...(features.resume ? [{ name: 'Résumé', url: '/resume/' }] : []), { name: 'Work', url: '/#work' }, { name: 'Contact', url: '/#contact' }]
}));
const core = ['/', ...(side ? ['/projects/'] : []), ...(fivem ? ['/fivem/'] : []), ...(features.resume ? ['/resume/', '/resume.pdf'] : []), ...list.map(p => `/work/${p.slug}/`), `/site.css?v=${ver}`, `/site.js?v=${ver}`, `/extras.js?v=${ver}`, `/mac.js?v=${ver}`, '/manifest.webmanifest', '/icons/icon-192.png'];
await write('sw.js', features.offline
  ? (await fs.readFile(path.join(root, 'public', 'sw.js'), 'utf8')).replace("'__VERSION__'", json(ver)).replace("'__CORE__'", json(core))
  : `// Offline support is switched off: remove any copy an earlier visit installed.\nself.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => self.registration.unregister())));\n`);
for (const dir of [path.join(DATA_DIR, 'uploads'), path.join(root, 'content', 'uploads')]) {
  try { await fs.cp(dir, path.join(out, 'uploads'), { recursive: true, filter: s => !s.endsWith('.gitkeep') }); } catch {}
}
const count = async (d) => { let n = 0; for (const e of await fs.readdir(d, { withFileTypes: true })) n += e.isDirectory() ? await count(path.join(d, e.name)) : 1; return n; };
console.log(`Static site written to dist/ (${await count(out)} files, ${list.length} projects, domain ${domain}).`);
