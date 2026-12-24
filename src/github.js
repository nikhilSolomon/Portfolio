// GitHub sync: pulls the public repos for GH_USER and keeps a snapshot in content/github.json.
// The snapshot is what the pages render from, so the site still builds when GitHub is unreachable.
// The browser refreshes stars, push dates and brand-new repos live on top of it (public/site.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GH_USER = process.env.GITHUB_USER || 'nikhilSolomon';
const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'content', 'github.json');

// A repo shows up as a menu bar utility when it carries one of these topics on GitHub...
const UTILITY_TOPICS = ['mac-utilities', 'menu-bar', 'utility'];
// ...or is listed here. `demo` picks the interactive popover it gets in the site's menu bar.
const EXTRA = {
  BrightBar: { demo: 'brightness' },
  MixBar: { demo: 'mixer' },
  Nudge: { demo: 'nudge', utility: true },
  nk_bodyguard: { points: [
    'Hireable NPC guards on contracts that persist in MySQL across relogs and server restarts',
    'In-game control panel (NUI) with squad orders, a drag-and-drop formation editor and seat assignment',
    'Chauffeur driving, escort car and air support, with movement updated every 250 ms',
    'Framework bridge layer: ESX today, one folder to port to another framework'
  ] }
};
// A repo is listed under game scripting when it is written in Lua or carries one of these topics.
const GAME_TOPICS = ['fivem', 'esx', 'qbcore', 'gta5', 'gtav', 'redm'];
export const LANG_COLORS = { Swift: '#F05138', Python: '#3572A5', JavaScript: '#E8D44D', TypeScript: '#3178C6', Lua: '#5B6CFF', HTML: '#E34C26', CSS: '#663399', Go: '#00ADD8', Kotlin: '#A97BFF', Java: '#B07219', Shell: '#89E051', 'C++': '#F34B7D', C: '#888888' };

const EMPTY = { user: { login: GH_USER, url: `https://github.com/${GH_USER}` }, repos: [], synced_at: null };

async function api(url) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const res = await fetch(url.startsWith('http') ? url : 'https://api.github.com' + url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-sync', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${url}`);
  return res.json();
}

// Files in the repo, used to find an app icon (.iconset or a standalone PNG) and screenshots, served straight from GitHub.
async function repoFiles(repo) {
  try { return (await api(`/repos/${repo.full_name}/git/trees/${repo.default_branch}?recursive=1`)).tree.filter(t => t.type === 'blob').map(t => t.path); } catch { return []; }
}
const rawUrl = (repo, file) => `https://raw.githubusercontent.com/${repo.full_name}/${repo.default_branch}/${file.split('/').map(encodeURIComponent).join('/')}`;
function findIcon(repo, paths) {
  const pick = [/\.iconset\/icon_128x128@2x\.png$/i, /\.iconset\/icon_256x256\.png$/i, /(^|\/)(app)?icon[^/]*\.png$/i, /(^|\/)ic_launcher\.(png|webp)$/i].map(rx => paths.find(p => rx.test(p))).find(Boolean);
  return pick ? rawUrl(repo, pick) : null;
}
const findShots = (repo, paths) => paths.filter(p => /(^|\/)screenshots?\/[^/]+\.(png|jpe?g|webp)$/i.test(p)).sort().slice(0, 5).map(p => rawUrl(repo, p));

export async function syncGithub() {
  const [user, raw] = await Promise.all([api(`/users/${GH_USER}`), api(`/users/${GH_USER}/repos?per_page=100&sort=pushed`)]);
  const repos = [];
  for (const r of raw) {
    if (r.fork || r.private || r.archived || r.name.toLowerCase() === GH_USER.toLowerCase()) continue;
    const extra = EXTRA[r.name] || {}, topics = r.topics || [];
    const utility = !!extra.utility || !!extra.demo || topics.some(t => UTILITY_TOPICS.includes(t));
    const game = !utility && (r.language === 'Lua' || topics.some(t => GAME_TOPICS.includes(t)));
    const paths = utility || game ? await repoFiles(r) : [];
    repos.push({
      name: r.name, description: r.description || '', url: r.html_url, homepage: r.homepage || '', language: r.language || '',
      stars: r.stargazers_count, forks: r.forks_count, topics, pushed_at: r.pushed_at, created_at: r.created_at,
      kind: utility ? 'utility' : game ? 'game' : 'repo', demo: extra.demo || '', icon: utility ? findIcon(r, paths) : null,
      shots: game ? findShots(r, paths) : [], points: extra.points || []
    });
  }
  const data = {
    user: { login: user.login, name: user.name || user.login, avatar: user.avatar_url, url: user.html_url, followers: user.followers, public_repos: user.public_repos, since: user.created_at },
    repos, synced_at: new Date().toISOString()
  };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
  cache = null;
  return data;
}

let cache = null;
// `overrides` comes from site.repos (set in the admin): hide a repo, change its category, feature it, reword it.
export function getGithub(overrides = {}) {
  if (!cache) { cache = EMPTY; try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {} }
  const over = overrides && typeof overrides === 'object' ? overrides : {};
  const repos = (cache.repos || []).filter(r => !over[r.name]?.hide).map(r => {
    const o = over[r.name] || {};
    return { ...r, kind: ['utility', 'game', 'repo'].includes(o.kind) ? o.kind : r.kind, description: o.description || r.description, featured: !!o.featured };
  });
  const langs = {};
  for (const r of repos) if (r.language) langs[r.language] = (langs[r.language] || 0) + 1;
  return {
    ...cache, repos,
    utilities: repos.filter(r => r.kind === 'utility').sort((a, b) => b.featured - a.featured),
    games: repos.filter(r => r.kind === 'game').sort((a, b) => b.featured - a.featured || (b.shots || []).length - (a.shots || []).length || b.stars - a.stars),
    languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    stars: repos.reduce((n, r) => n + r.stars, 0),
    latest: repos[0] || null,
    hidden: Object.keys(over).filter(k => over[k]?.hide),
    colors: LANG_COLORS
  };
}

// Used by the long-running server: refresh now and every few hours, never crash on failure.
export function keepGithubFresh(hours = 3) {
  const run = () => syncGithub().then(d => console.log(`[github] synced ${d.repos.length} repos`)).catch(e => console.warn('[github] sync skipped:', e.message));
  run(); setInterval(run, hours * 3600 * 1000).unref();
}
