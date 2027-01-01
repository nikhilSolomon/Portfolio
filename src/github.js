// GitHub sync: pulls the public repos for GH_USER and keeps a snapshot in content/github.json.
// The snapshot is what the pages render from, so the site still builds when GitHub is unreachable.
// The browser refreshes stars, push dates and brand-new repos live on top of it (public/site.js).
import fs from 'node:fs';
import { applyGithub, LANG_COLORS } from './shell.js';
export { LANG_COLORS };
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GH_USER = process.env.GITHUB_USER || 'nikhilSolomon';
const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'content', 'github.json');

// A repo shows up as a menu bar utility when it carries one of these topics on GitHub...
const UTILITY_TOPICS = ['mac-utilities', 'menu-bar', 'utility'];
// ...or is listed here. `demo` picks the interactive popover it gets in the site's menu bar.
// `fit` shows a script's screenshots whole instead of cropping them to the card.
// A utility whose repo has a cover screenshot (see findCover) gets a wide card with that picture and its `points`.
// `category` says what the app is for and is shown on its card; `form` replaces the default "Menu bar app" label.
const EXTRA = {
  BrightBar: { demo: 'brightness', category: 'Display', points: [
    'Brightness and contrast sliders for every external monitor, plus the built-in display',
    'One master slider that moves all the displays together',
    "Changes the monitor's own backlight over DDC/CI, not a dimming overlay, so the setting survives sleep and restarts",
    'Opens from the menu bar, or with ⌃⌥B from anywhere'
  ] },
  MixBar: { demo: 'mixer', category: 'Audio', points: [
    'A volume slider and a mute button for every app that is using audio',
    'Output switcher with master volume for speakers, headphones, HDMI and USB devices',
    'Previous, play/pause and next for the active player, with the current track from Music or Spotify',
    'Opens from the menu bar, or with ⌃⌥M from anywhere'
  ] },
  SimBar: { demo: 'simulator', category: 'Developer tools', points: [
    'Shake, Face ID, rotate, screenshots, recording and status bar overrides, one click from the menu bar',
    'Per-app tools: data folder, privacy permissions, deep links and push notifications',
    'Live log console with process, level and predicate filters',
    "Runs one build on several simulators and attaches Xcode's debugger to each"
  ] },
  Nudge: { demo: 'nudge', utility: true, category: 'Productivity', form: 'Mac and Android app', points: [
    'When a reminder is due it covers the screen with the task, its notes and a chime until you answer it',
    'Done, snooze or dismiss from the keyboard; repeating tasks roll forward to their next date',
    'Quick Add from any app with ⌥⌘N, and a menu bar item that shows how many tasks are pending',
    'A native Android app syncs with the Mac one through a free Supabase project'
  ] },
  nk_bodyguard: { points: [
    'Hireable NPC guards on contracts that persist in MySQL across relogs and server restarts',
    'In-game control panel (NUI) with squad orders, a drag-and-drop formation editor and seat assignment',
    'Chauffeur driving, escort car and air support, with movement updated every 250 ms',
    'Framework bridge layer: ESX today, one folder to port to another framework'
  ] },
  nk_auction: { fit: true, points: [
    'Live bidding near the stage, with auto-bid, reserve prices, mystery lots and a clock that late bids extend',
    'Prices, money and distance are checked on the server; held bids are stored in MySQL and refunded after a crash',
    'A stage at the Vinewood Bowl with a live 12 m screen, an auctioneer and the item on display',
    'On-screen or phone messages, and lot creation for chosen groups, all set in one config file'
  ] },
  // `platform` puts a desktop program in its own group of the side projects section, with its cover screenshot and download.
  MonitorControl: { title: 'Monitor Control', platform: 'Windows', points: [
    'Live view of every screen, with brightness, input, resolution and layout controls',
    'Display changes undo themselves after 15 seconds unless you keep them',
    'Per-app volume mixer, output switching and media keys',
    'Processor, graphics, memory and network charts',
    'One-click installer, with a server written in dependency-free Python'
  ] },
  RoutePlanner: { title: 'Route Planner', sample: '?demo', points: [
    'Car, motorbike, transit, cycling and walking compared side by side, with live traffic',
    'Street View, parking, photos and reviews of the destination before you leave',
    'Runs on your own Google Maps key, kept in your browser: no server and no account',
    'Installs on iPhone and Android like a normal app'
  ] }
};
// A repo with a live address is shown as a web app in the side projects section when it carries one of these topics
// (or sets `app: true` above). `title` is the name to show, `sample` a link (added to the address) that needs no setup.
const WEBAPP_TOPICS = ['web-app', 'webapp', 'pwa'];
// A repo is listed under game scripting when it is written in Lua or carries one of these topics.
const GAME_TOPICS = ['fivem', 'esx', 'qbcore', 'gta5', 'gtav', 'redm'];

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
// The one picture for a web app's card: the screenshot named as the overview if there is one, else the first.
const findCover = (repo, paths) => { const all = paths.filter(p => /(^|\/)screenshots?\/[^/]+\.(png|jpe?g|webp)$/i.test(p)).sort(); const pick = all.find(p => /(overview|hero|cover|home)[^/]*$/i.test(p)) || all[0]; return pick ? rawUrl(repo, pick) : ''; };

// Latest published release of a repo, with the downloadable Mac build if one is attached.
// Returns null when the repo has no release and undefined when GitHub could not be asked (so the last known one is kept).
async function latestRelease(repo) {
  try {
    const list = await api(`/repos/${repo.full_name}/releases?per_page=30`), live = list.filter(r => !r.draft && !r.prerelease);
    if (!live.length) return null;
    const r = live[0], asset = (r.assets || []).find(a => /\.(dmg|pkg|zip)$/i.test(a.name));
    return { tag: r.tag_name, name: r.name || r.tag_name, page: r.html_url, url: asset ? asset.browser_download_url : r.html_url, file: asset ? asset.name : '', size: asset ? asset.size : 0,
      published_at: r.published_at, downloads: list.reduce((n, x) => n + (x.assets || []).reduce((m, a) => m + a.download_count, 0), 0) };
  } catch { return undefined; }
}

export async function syncGithub() {
  const [user, raw] = await Promise.all([api(`/users/${GH_USER}`), api(`/users/${GH_USER}/repos?per_page=100&sort=pushed`)]);
  const repos = [];
  for (const r of raw) {
    if (r.fork || r.private || r.archived || r.name.toLowerCase() === GH_USER.toLowerCase()) continue;
    const extra = EXTRA[r.name] || {}, topics = r.topics || [];
    const utility = !!extra.utility || !!extra.demo || topics.some(t => UTILITY_TOPICS.includes(t));
    const game = !utility && (r.language === 'Lua' || topics.some(t => GAME_TOPICS.includes(t)));
    const app = !utility && !game && !!r.homepage && (!!extra.app || topics.some(t => WEBAPP_TOPICS.includes(t)));
    const platform = !utility && !game && !app && extra.platform || '';
    const paths = utility || game || app || platform ? await repoFiles(r) : [];
    const rel = utility || platform ? await latestRelease(r) : null;
    repos.push({
      name: r.name, description: r.description || '', url: r.html_url, homepage: r.homepage || '', language: r.language || '',
      stars: r.stargazers_count, forks: r.forks_count, topics, pushed_at: r.pushed_at, created_at: r.created_at,
      kind: utility ? 'utility' : game ? 'game' : 'repo', demo: extra.demo || '', icon: utility || platform ? findIcon(r, paths) : null,
      shots: game ? findShots(r, paths) : [], fit: !!extra.fit, points: extra.points || [], category: extra.category || '', form: extra.form || '',
      app, platform, title: extra.title || '', cover: app || utility || platform ? findCover(r, paths) : '', sample: app && extra.sample ? r.homepage.replace(/[?#].*$/, '') + extra.sample : '',
      release: rel === undefined ? ((githubData().repos || []).find(x => x.name === r.name)?.release || null) : rel
    });
  }
  // Recent activity: commits in these repos over the last 26 weeks, for the heatmap and the "latest commits" list.
  const since = new Date(Date.now() - 26 * 7 * 864e5).toISOString(), days = {}, commits = []; let failed = 0;
  for (const r of raw) {
    if (!repos.some(x => x.name === r.name)) continue;
    try {
      for (const c of await api(`/repos/${r.full_name}/commits?since=${since}&per_page=100`)) {
        const d = c.commit.author.date; days[d.slice(0, 10)] = (days[d.slice(0, 10)] || 0) + 1;
        commits.push({ repo: r.name, msg: c.commit.message.split('\n')[0].slice(0, 100), date: d, url: c.html_url });
      }
    } catch { failed++; }
  }
  commits.sort((a, b) => new Date(b.date) - new Date(a.date));
  const data = {
    user: { login: user.login, name: user.name || user.login, avatar: user.avatar_url, url: user.html_url, followers: user.followers, public_repos: user.public_repos, since: user.created_at },
    // If GitHub refused the commit requests (rate limit), keep the activity from the last good sync rather than showing none.
    repos, activity: failed && !commits.length && githubData().activity ? githubData().activity : { weeks: 26, total: commits.length, days, commits: commits.slice(0, 12) }, synced_at: new Date().toISOString()
  };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
  cache = null;
  return data;
}

let cache = null;
// `overrides` comes from site.repos (set in the admin): hide a repo, change its category, feature it, reword it.
// The raw synced snapshot (content/github.json).
export function githubData() {
  if (!cache) { cache = EMPTY; try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {} }
  return cache;
}
export const getGithub = (overrides = {}) => applyGithub(githubData(), overrides);

// Used by the long-running server: refresh now and every few hours, never crash on failure.
export function keepGithubFresh(hours = 3) {
  const run = () => syncGithub().then(d => console.log(`[github] synced ${d.repos.length} repos`)).catch(e => console.warn('[github] sync skipped:', e.message));
  run(); setInterval(run, hours * 3600 * 1000).unref();
}
