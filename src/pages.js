// Template data shared by the live server (src/routes/site.js) and the static build (scripts/build-static.js).
import { marked } from 'marked';
import { getSite, projects } from './db.js';
import { githubData } from './github.js';
import { buildShell, homeData, projectData, headlineHtml, SECTIONS, PALETTES } from './shell.js';
import { SB, sbOn } from './remote.js';
import { resumeModel } from './resume.js';

marked.setOptions({ gfm: true, breaks: false });
export const md = (s) => marked.parse(s || '');
export { headlineHtml, SECTIONS, PALETTES };

// Everything every page needs (see src/shell.js, which the admin preview shares).
const shell = () => buildShell({ site: getSite(), projects: projects.all(), github: githubData(), sb: sbOn() ? { url: SB.url, key: SB.key } : null });

export const homeLocals = (siteUrl, opts = {}) => ({ ...homeData(shell(), siteUrl), ...opts });
export const projectLocals = (p, siteUrl, opts = {}) => ({ ...projectData(shell(), p, siteUrl, md), ...opts });
export function notFoundLocals(path, siteUrl, opts = {}) {
  const s = shell(), { site } = s;
  return { ...s, path, ...opts, meta: { title: `Page not found — ${site.name}`, description: '', url: siteUrl + path, image: siteUrl + '/og/default.png', type: 'website' } };
}
export function resumeLocals(siteUrl, opts = {}) {
  const s = shell(), { site } = s;
  return { ...s, cv: resumeModel(s, siteUrl), ...opts, meta: { title: `Résumé — ${site.name}`, description: `Résumé of ${site.name}, ${site.title}${site.location ? ' in ' + site.location : ''}: experience, selected work and skills.`, url: siteUrl + '/resume/', image: siteUrl + '/og/default.png', type: 'profile' } };
}
// The FiveM scripts' own page. Null when there are none to show or the admin has switched the section off.
export function fivemLocals(siteUrl, opts = {}) {
  const s = shell(), { site } = s; if (!s.sections.includes('games')) return null;
  return { ...s, ...opts, meta: { title: `FiveM scripts — ${site.name}`, description: 'Scripts I write for fun for my own FiveM (GTA V) server: hireable bodyguards, live auctions and more.', url: siteUrl + '/fivem/', image: siteUrl + '/og/default.png', type: 'website' } };
}
// The side projects page: menu bar apps, other tools, the FiveM teaser and every repo. Null when all of those are off.
export function projectsLocals(siteUrl, opts = {}) {
  const s = shell(), { site } = s; if (!s.side.length) return null;
  return { ...s, ...opts, meta: { title: `Side projects — ${site.name}`, description: 'What I build after hours: Mac menu bar apps with working demos, web and Windows tools, FiveM scripts and every public repo, read straight from GitHub.', url: siteUrl + '/projects/', image: siteUrl + '/og/default.png', type: 'website' } };
}
export function sitemapXml(siteUrl) {
  const urls = [{ loc: siteUrl + '/', pri: '1.0' }, ...(shell().side.length ? [{ loc: siteUrl + '/projects/', pri: '0.6' }] : []),...(shell().sections.includes('games') ? [{ loc: siteUrl + '/fivem/', pri: '0.5' }] : []), ...(shell().features.resume ? [{ loc: siteUrl + '/resume/', pri: '0.8' }] : []), ...projects.all().map(p => ({ loc: `${siteUrl}/work/${p.slug}/`, pri: '0.7', mod: p.updated_at }))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u.loc}</loc>${u.mod ? `<lastmod>${u.mod.slice(0, 10)}</lastmod>` : ''}<priority>${u.pri}</priority></url>`).join('\n')}\n</urlset>`;
}
export const robotsTxt = (siteUrl) => `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${siteUrl}/sitemap.xml\n`;
