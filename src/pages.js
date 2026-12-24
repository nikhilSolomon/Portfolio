// Template data shared by the live server (src/routes/site.js) and the static build (scripts/build-static.js).
import { marked } from 'marked';
import { getSite, projects } from './db.js';
import { getGithub } from './github.js';
import { SB, sbOn } from './remote.js';

marked.setOptions({ gfm: true, breaks: false });
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const headlineHtml = (h) => esc(h).replace(/\*([^*]+)\*/g, '<em>$1</em>');
export const md = (s) => marked.parse(s || '');

// Home page sections, in their default order. The admin can reorder and hide them (site.sections).
export const SECTIONS = { work: 'Work', about: 'About', utilities: 'Side projects', games: 'FiveM', repos: 'Repos', contact: 'Contact' };
export const PALETTES = ['ember', 'cobalt', 'forest', 'violet', 'rose', 'graphite'];

// Everything every page needs: content, GitHub data with the admin's overrides, visible sections, look.
function shell() {
  const site = getSite(), gh = getGithub(site.repos || {}), list = projects.all();
  const has = { work: list.length > 0, about: true, utilities: gh.utilities.length > 0, games: gh.games.length > 0, repos: gh.repos.length > 0, contact: true };
  const conf = (Array.isArray(site.sections) ? site.sections : []).filter(s => s && SECTIONS[s.id]);
  for (const id of Object.keys(SECTIONS)) if (!conf.some(s => s.id === id)) conf.push({ id, on: true });
  const sections = conf.filter(s => s.on !== false && has[s.id]).map(s => s.id);
  const look = { palette: 'ember', picker: true, ...(site.look || {}) };
  if (!PALETTES.includes(look.palette)) look.palette = 'ember';
  const h = {
    color: (l) => gh.colors[l] || '#999',
    month: (d) => new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
    pad: (n) => String(n).padStart(2, '0')
  };
  return { site, gh, projects: list, sections, nav: sections.map(id => ({ id, label: SECTIONS[id] })), look, h, sb: sbOn() ? { url: SB.url, key: SB.key } : null };
}

export function homeLocals(siteUrl, opts = {}) {
  const s = shell(), { site } = s;
  return { ...s, headlineHtml: headlineHtml(site.headline), ...opts,
    meta: { title: `${site.name} — ${site.title}`, description: site.seo?.description || '', url: siteUrl + '/', image: siteUrl + '/og/default.png', type: 'website' } };
}
export function projectLocals(p, siteUrl, opts = {}) {
  const s = shell(), { site } = s, others = s.projects.filter(x => x.id !== p.id).slice(0, 2);
  return { ...s, p, others, bodyHtml: md(p.body), ...opts,
    meta: { title: `${p.title} — ${site.name}`, description: p.summary, url: `${siteUrl}/work/${p.slug}`, image: `${siteUrl}/og/${p.slug}.png`, type: 'article' } };
}
export function notFoundLocals(path, siteUrl, opts = {}) {
  const s = shell(), { site } = s;
  return { ...s, path, ...opts, meta: { title: `Page not found — ${site.name}`, description: '', url: siteUrl + path, image: siteUrl + '/og/default.png', type: 'website' } };
}
export function sitemapXml(siteUrl) {
  const urls = [{ loc: siteUrl + '/', pri: '1.0' }, ...projects.all().map(p => ({ loc: `${siteUrl}/work/${p.slug}`, pri: '0.7', mod: p.updated_at }))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u.loc}</loc>${u.mod ? `<lastmod>${u.mod.slice(0, 10)}</lastmod>` : ''}<priority>${u.pri}</priority></url>`).join('\n')}\n</urlset>`;
}
export const robotsTxt = (siteUrl) => `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${siteUrl}/sitemap.xml\n`;
