// Page data assembly with no Node dependencies, so the same code runs in the build (src/pages.js)
// and in the browser for the admin's live preview (copied to /admin/shell.js).

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const headlineHtml = (h) => esc(h).replace(/\*([^*]+)\*/g, '<em>$1</em>');

// Home page sections, in their default order. The admin can reorder and hide them (site.sections).
export const SECTIONS = { work: 'Work', about: 'About', utilities: 'Side projects', games: 'FiveM', repos: 'Repos', guestbook: 'Guestbook', contact: 'Contact' };
// Side work. These sections live on their own page (/projects/); the home page shows one short strip in their place.
export const SIDE = ['utilities', 'games', 'repos'];
export const PALETTES = ['ember', 'cobalt', 'forest', 'violet', 'rose', 'graphite'];
export const LANG_COLORS = { Swift: '#F05138', Python: '#3572A5', JavaScript: '#E8D44D', TypeScript: '#3178C6', Lua: '#5B6CFF', HTML: '#E34C26', CSS: '#663399', Go: '#00ADD8', Kotlin: '#A97BFF', Java: '#B07219', Shell: '#89E051', 'C++': '#F34B7D', C: '#888888' };

// The synced GitHub snapshot with the admin's per-repo overrides (hide, category, description, featured) applied.
export function applyGithub(data, overrides = {}) {
  const over = overrides && typeof overrides === 'object' ? overrides : {};
  const repos = (data.repos || []).filter(r => !over[r.name]?.hide).map(r => {
    const o = over[r.name] || {};
    return { ...r, kind: ['utility', 'game', 'repo'].includes(o.kind) ? o.kind : r.kind, description: o.description || r.description, featured: !!o.featured };
  });
  const langs = {};
  for (const r of repos) if (r.language) langs[r.language] = (langs[r.language] || 0) + 1;
  return {
    ...data, repos,
    utilities: repos.filter(r => r.kind === 'utility').sort((a, b) => b.featured - a.featured),
    webapps: repos.filter(r => r.app && r.homepage && r.kind === 'repo').sort((a, b) => b.featured - a.featured),
    desktop: repos.filter(r => r.platform && r.kind === 'repo').sort((a, b) => b.featured - a.featured),
    games: repos.filter(r => r.kind === 'game').sort((a, b) => b.featured - a.featured || (b.shots || []).length - (a.shots || []).length || b.stars - a.stars),
    languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    stars: repos.reduce((n, r) => n + r.stars, 0),
    latest: repos[0] || null,
    hidden: Object.keys(over).filter(k => over[k]?.hide),
    colors: LANG_COLORS
  };
}

// Everything every page needs: content, GitHub data, visible sections in order, look.
// `github` is the raw snapshot, `projects` the published projects in order, `sb` the public Supabase details or null.
export function buildShell({ site, projects, github, sb = null }) {
  const gh = applyGithub(github, site.repos || {});
  // Optional extras, each of which the admin can switch off.
  const features = { activity: true, spotlight: true, commitNote: true, playground: true, terminal: true, resume: true, downloads: true, offline: true, missionControl: true, notificationCentre: true, timeMachine: true, screensaver: true, screensaverSeconds: '60', timeAware: true, guestbook: true, sounds: true, ...(site.features || {}) };
  const has = { work: projects.length > 0, about: true, utilities: gh.utilities.length > 0 || gh.webapps.length > 0 || gh.desktop.length > 0, games: gh.games.length > 0, repos: gh.repos.length > 0, guestbook: !!features.guestbook, contact: true };
  const conf = (Array.isArray(site.sections) ? site.sections : []).filter(s => s && SECTIONS[s.id]);
  // A section added since the order was last saved goes in just before Contact.
  for (const id of Object.keys(SECTIONS)) if (!conf.some(s => s.id === id)) { const at = conf.findIndex(s => s.id === 'contact'); conf.splice(at < 0 ? conf.length : at, 0, { id, on: true }); }
  const sections = conf.filter(s => s.on !== false && has[s.id]).map(s => s.id);
  const look = { palette: 'ember', picker: true, ...(site.look || {}) };
  if (!PALETTES.includes(look.palette)) look.palette = 'ember';
  const h = {
    color: (l) => gh.colors[l] || '#999',
    month: (d) => new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
    pad: (n) => String(n).padStart(2, '0')
  };
  // `side` is what /projects/ shows; `home` is the home page, with the strip (id "side") where the first side section sat.
  const side = sections.filter(id => SIDE.includes(id));
  const home = sections.filter(id => !SIDE.includes(id) || id === side[0]).map(id => SIDE.includes(id) ? 'side' : id);
  const nav = home.map(id => id === 'side' ? { id, label: 'Side projects', href: '/projects/' } : { id, label: SECTIONS[id], href: '/#' + id });
  return { site, gh, projects, sections, side, home, features, nav, look, h, sb };
}

export function homeData(s, siteUrl) {
  const { site } = s;
  return { ...s, headlineHtml: headlineHtml(site.headline),
    meta: { title: `${site.name} — ${site.title}`, description: site.seo?.description || '', url: siteUrl + '/', image: siteUrl + '/og/default.png', type: 'website' } };
}
// `md` turns Markdown into HTML (marked in both the build and the browser).
export function projectData(s, p, siteUrl, md) {
  const { site } = s, others = s.projects.filter(x => x.slug !== p.slug).slice(0, 2);
  return { ...s, p: { ...p, tags: p.tags || [], gallery: p.gallery || [], links: p.links || {} }, others, bodyHtml: md(p.body || ''),
    meta: { title: `${p.title} — ${site.name}`, description: p.summary, url: `${siteUrl}/work/${p.slug}/`, image: `${siteUrl}/og/${p.slug}.png`, type: 'article' } };
}
