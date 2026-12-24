// Portfolio admin: signs in with Supabase Auth and edits the content the static site is built from.
// Nothing here is secret. What a signed-in or anonymous browser may do is enforced by supabase/schema.sql.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const C = window.__ADMIN__ || {};
const app = document.getElementById('app');
const BUCKET = 'portfolio';

/* ───────── tiny DOM helpers ───────── */
const h = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') n[k] = v;
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
  return n;
};
// Replace an element's children; accepts nodes, strings and nested arrays, like h().
const put = (el, ...kids) => { if (!el) return; el.replaceChildren(); for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); };
const toastEl = document.getElementById('toast'); let toastT;
const toast = (msg, bad = false, ms = 3200) => { put(toastEl, msg); toastEl.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => toastEl.className = '', bad ? 6000 : ms); };
const fail = (e) => { console.error(e); toast(e?.message || String(e), true); };
const check = ({ data, error }) => { if (error) throw error; return data; };
const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
const set = (o, path, v) => { const ks = path.split('.'), last = ks.pop(); ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v; };
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { fail(e); } finally { btn.disabled = false; } };

/* ───────── form fields ───────── */
// spec: [key, label, type, extra]. Types: text, area, md, lines, csv, bool, select, rows.
function field(obj, [key, label, type = 'text', extra]) {
  const v = get(obj, key);
  if (type === 'rows') return rowsField(obj, key, label, extra);
  if (type === 'bool') return h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!v, onchange: e => set(obj, key, e.target.checked) }), label);
  let input;
  if (type === 'area' || type === 'md' || type === 'lines') {
    input = h('textarea', { rows: type === 'md' ? 16 : type === 'lines' ? 5 : 3, class: type === 'md' ? 'md' : '' });
    input.value = type === 'lines' ? (v || []).join('\n') : (v || '');
    input.addEventListener('input', () => set(obj, key, type === 'lines' ? input.value.split('\n').map(x => x.trim()).filter(Boolean) : input.value));
  } else if (type === 'csv') {
    input = h('input', { type: 'text', value: (v || []).join(', ') });
    input.addEventListener('input', () => set(obj, key, input.value.split(',').map(x => x.trim()).filter(Boolean)));
  } else if (type === 'select') {
    input = h('select', { onchange: e => set(obj, key, e.target.value) }, extra.map(([val, text]) => h('option', { value: val, selected: val === (v ?? '') }, text)));
  } else {
    input = h('input', { type: 'text', value: v ?? '' });
    input.addEventListener('input', () => set(obj, key, input.value));
  }
  return h('label', { class: 'f' }, h('span', {}, label), input, typeof extra === 'string' ? h('small', {}, extra) : null);
}
const moveBtns = (arr, i, redraw) => [
  h('button', { class: 'btn sm ic', type: 'button', title: 'Move up', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; redraw(); } }, '↑'),
  h('button', { class: 'btn sm ic', type: 'button', title: 'Move down', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; redraw(); } }, '↓')
];
function rowsField(obj, key, label, cols) {
  const wrap = h('div', { class: 'rows' });
  const draw = () => {
    if (!Array.isArray(get(obj, key))) set(obj, key, []);
    const arr = get(obj, key);
    put(wrap, 
      h('div', { class: 'rows-h' }, h('b', {}, label), h('button', { class: 'btn sm', type: 'button', onclick: () => { arr.push(Object.fromEntries(cols.map(c => [c[0], c[2] === 'csv' ? [] : '']))); draw(); } }, '+ Add')),
      arr.map((row, i) => h('div', { class: 'item' },
        h('div', { class: 'fields' }, cols.map(c => field(row, c))),
        h('div', { class: 'acts' }, moveBtns(arr, i, draw), h('button', { class: 'btn sm ic danger', type: 'button', title: 'Remove', onclick: () => { arr.splice(i, 1); draw(); } }, '✕'))))
    );
  };
  draw(); return wrap;
}
const group = (title, ...kids) => h('section', { class: 'group' }, title ? h('h3', {}, title) : null, kids);
const pane = (title, actions, ...kids) => h('div', { class: 'pane' }, h('header', {}, h('h2', {}, title), h('div', { class: 'acts' }, actions)), kids);

/* ───────── state ───────── */
let sb, site = {}, defaults = { site: {}, projects: [] }, tab = 'content', unread = 0;

const saveSite = async () => { check(await sb.from('portfolio_site').upsert({ id: 1, data: site })); toast('Saved. Press Publish to put it on the live site.'); };
const saveBtn = () => h('button', { class: 'btn primary', onclick: e => busy(e.target, saveSite) }, 'Save');

async function upload(file, folder) {
  const path = `${folder}/${Date.now()}-${slugify(file.name.replace(/\.[^.]+$/, '')) || 'file'}.${(file.name.split('.').pop() || 'bin').toLowerCase()}`;
  check(await sb.storage.from(BUCKET).upload(path, file, { cacheControl: '31536000', upsert: false }));
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
const filePick = (label, accept, multiple, onFiles) => {
  const input = h('input', { type: 'file', accept, multiple, hidden: true });
  const btn = h('button', { class: 'btn sm', type: 'button', onclick: () => input.click() }, label);
  input.addEventListener('change', () => busy(btn, async () => { await onFiles([...input.files]); input.value = ''; }));
  return [btn, input];
};

/* ───────── tabs ───────── */
const TABS = { content: 'Content', layout: 'Sections & look', projects: 'Work projects', repos: 'GitHub repos', messages: 'Messages', notes: 'Guestbook', analytics: 'Analytics', settings: 'Settings' };

function contentTab() {
  const resume = h('div', { class: 'grid2' }, field(site, ['resume_url', 'Résumé link', 'text', 'Shown as a button in the hero when set']));
  resume.append(h('div', { class: 'f' }, h('span', {}, 'Or upload a PDF'), h('div', {}, filePick('Upload résumé', 'application/pdf', false, async ([f]) => { if (!f) return; site.resume_url = await upload(f, 'resume'); render(); toast('Uploaded. Save to keep it.'); }))));
  return pane('Content', saveBtn(),
    group('Hero',
      h('div', { class: 'grid2' }, field(site, ['name', 'Name']), field(site, ['title', 'Job title'])),
      field(site, ['eyebrow', 'Line above the headline']),
      field(site, ['headline', 'Headline', 'text', 'Wrap words in *stars* to set them in the accent italic']),
      field(site, ['intro', 'Intro paragraph', 'area']),
      h('div', { class: 'grid2' }, field(site, ['available', 'Show the green "available" dot', 'bool']), field(site, ['availability_text', 'Availability text'])),
      field(site, ['stats', 'Numbers in the hero card (first three are shown)', 'rows', [['value', 'Value'], ['label', 'Label']]]),
      resume),
    group('About',
      field(site, ['about_heading', 'Heading']),
      field(site, ['about', 'Paragraphs (one per line)', 'lines']),
      field(site, ['career_goal', 'Pull quote', 'area']),
      field(site, ['timeline', 'Experience', 'rows', [['when', 'When'], ['title', 'Title'], ['text', 'Description', 'area']]]),
      field(site, ['what_i_do', 'What I do', 'rows', [['title', 'Title'], ['text', 'Description', 'area']]]),
      field(site, ['skill_groups', 'Skill groups', 'rows', [['name', 'Group'], ['items', 'Skills, comma separated', 'csv']]]),
      field(site, ['approach', 'How I work (one per line)', 'lines'])),
    group('Contact and links',
      h('div', { class: 'grid2' }, field(site, ['email', 'Contact email']), field(site, ['location', 'Location']), field(site, ['timezone', 'Timezone for the clock', 'text', 'For example Asia/Kolkata'])),
      field(site, ['socials', 'Social links', 'rows', [['label', 'Label'], ['url', 'URL']]])),
    group('Search engines',
      field(site, ['seo.description', 'Description', 'area']), field(site, ['seo.keywords', 'Keywords'])),
    h('div', { class: 'acts' }, saveBtn()));
}

function layoutTab() {
  const known = Object.keys(C.sections || {});
  const list = (Array.isArray(site.sections) ? site.sections : []).filter(s => s && known.includes(s.id)).map(s => ({ id: s.id, on: s.on !== false }));
  known.forEach(id => { if (!list.some(s => s.id === id)) list.push({ id, on: true }); });
  site.sections = list;
  site.look = { palette: 'ember', picker: true, ...(site.look || {}) };
  site.features = { activity: true, spotlight: true, commitNote: true, playground: true, terminal: true, resume: true, downloads: true, offline: true, missionControl: true, notificationCentre: true, timeMachine: true, screensaver: true, screensaverSeconds: '60', timeAware: true, guestbook: true, sounds: true, ...(site.features || {}) };
  const box = h('div', { class: 'rows' });
  const draw = () => put(box, list.map((s, i) => h('div', { class: 'line' + (s.on ? '' : ' off') },
    h('label', { class: 'chk grow' }, h('input', { type: 'checkbox', checked: s.on, onchange: e => { s.on = e.target.checked; draw(); } }), C.sections[s.id]),
    h('div', { class: 'acts' }, moveBtns(list, i, draw)))));
  draw();
  return pane('Sections & look', saveBtn(),
    group('Home page sections', h('p', { class: 'help' }, 'Untick to hide a section. The order here is the order on the page and in the menu bar. Side projects, FiveM and Repos also disappear on their own when GitHub has nothing for them.'), box),
    group('Look',
      h('div', { class: 'grid2' }, field(site, ['look.palette', 'Default colour theme', 'select', (C.palettes || []).map(p => [p, p[0].toUpperCase() + p.slice(1)])])),
      field(site, ['look.picker', 'Let visitors change the accent colour from the menu bar', 'bool'])),
    group('Extras',
      h('p', { class: 'help' }, 'Optional touches. Untick any you do not want on the site.'),
      field(site, ['features.activity', 'GitHub activity: commit heatmap and latest commits above the repo list', 'bool']),
      field(site, ['features.spotlight', 'Spotlight search: a search button in the menu bar, also opened with ⌘K or /', 'bool']),
      field(site, ['features.commitNote', 'Notification with your latest commit, shown once per visit on the home page', 'bool']),
      field(site, ['features.playground', 'FiveM playground under the featured script (nk_bodyguard only)', 'bool']),
      field(site, ['features.terminal', 'Hidden terminal, opened with the ` key', 'bool']),
      field(site, ['features.resume', 'Résumé page at /resume with a PDF made from this content (an uploaded PDF is used for the download instead, if you add one)', 'bool']),
      field(site, ['features.downloads', '"Download for Mac" buttons, shown for apps that have a release on GitHub', 'bool']),
      field(site, ['features.offline', 'Installable site that still opens without a connection', 'bool'])),
    group('Mac touches',
      field(site, ['features.missionControl', 'Mission Control: a menu bar button (and F3) that shows every section as a tile', 'bool']),
      field(site, ['features.notificationCentre', 'Notification Centre: clicking the clock opens your local time, status, latest commits and today\'s visitors', 'bool']),
      field(site, ['features.timeMachine', 'Time Machine: a button under the timeline to travel back through career, case studies and apps by year', 'bool']),
      field(site, ['features.screensaver', 'Screensaver: app icons drift across the screen when a visitor does nothing for a while', 'bool']),
      field(site, ['features.screensaverSeconds', 'Start the screensaver after', 'select', [['15', '15 seconds'], ['30', '30 seconds'], ['60', '1 minute'], ['120', '2 minutes'], ['300', '5 minutes'], ['600', '10 minutes']]]),
      field(site, ['features.timeAware', 'Time-aware touches: a tint for your time of day and a line saying when a reply is likely', 'bool']),
      field(site, ['features.sounds', 'Sound effects: an on/off switch in Appearance (off by default), volume set by the MixBar demo', 'bool']),
      field(site, ['features.guestbook', 'Guestbook section: visitors leave sticky notes, which you approve in the Guestbook tab', 'bool'])));
}

function reposTab() {
  const box = h('div', { class: 'rows' }, h('p', { class: 'boot' }, 'Loading repos from GitHub…'));
  site.repos = site.repos && typeof site.repos === 'object' ? site.repos : {};
  const over = site.repos;
  const tidy = () => { for (const [k, o] of Object.entries(over)) if (!o.hide && !o.kind && !o.featured && !o.description) delete over[k]; };
  fetch(`https://api.github.com/users/${encodeURIComponent(C.ghUser)}/repos?per_page=100&sort=pushed`, { headers: { Accept: 'application/vnd.github+json' } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('GitHub answered ' + r.status)))
    .then(list => {
      const mine = list.filter(r => !r.fork && !r.archived && r.name.toLowerCase() !== C.ghUser.toLowerCase());
      put(box, mine.map(r => {
        const o = () => (over[r.name] ??= {});
        const line = h('div', { class: 'line' + (over[r.name]?.hide ? ' off' : '') });
        line.append(
          h('label', { class: 'chk', title: 'Show on the site' }, h('input', { type: 'checkbox', checked: !over[r.name]?.hide, onchange: e => { o().hide = !e.target.checked; line.classList.toggle('off', !e.target.checked); } })),
          h('div', { class: 'grow' }, h('b', {}, r.name), h('small', {}, [r.language, r.description].filter(Boolean).join(' · ') || 'No description on GitHub')),
          h('select', { title: 'Category', onchange: e => { o().kind = e.target.value; } }, [['', 'Auto'], ['utility', 'Side project'], ['game', 'FiveM script'], ['repo', 'Plain repo']].map(([v, t]) => h('option', { value: v, selected: (over[r.name]?.kind || '') === v }, t))),
          h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!over[r.name]?.featured, onchange: e => { o().featured = e.target.checked; } }), 'Feature'),
          h('input', { type: 'text', placeholder: 'Custom description (optional)', value: over[r.name]?.description || '', style: 'flex: 1 1 100%', oninput: e => { o().description = e.target.value.trim(); } }));
        return line;
      }));
      if (!mine.length) put(box, h('div', { class: 'empty' }, 'No public repos found.'));
    })
    .catch(e => put(box, h('div', { class: 'empty' }, 'Could not load the repo list: ' + e.message)));
  const save = h('button', { class: 'btn primary', onclick: e => busy(e.target, async () => { tidy(); await saveSite(); }) }, 'Save');
  return pane('GitHub repos', save,
    group('', h('p', { class: 'help' }, `Every public, non-fork repo of ${C.ghUser}. Untick to hide one from the site. "Auto" files a repo by its GitHub topics and language; pick a category to override. "Feature" puts it first in its section.`), box));
}

function projectsTab() {
  const box = h('div', { class: 'rows' }, h('p', { class: 'boot' }, 'Loading…'));
  let list = [];
  const load = async () => { list = check(await sb.from('portfolio_projects').select('*').order('sort_order').order('id')); draw(); };
  const reorder = async () => { draw(); try { for (const [i, p] of list.entries()) if (p.sort_order !== i + 1) { p.sort_order = i + 1; check(await sb.from('portfolio_projects').update({ sort_order: i + 1 }).eq('id', p.id)); } } catch (e) { fail(e); } };
  const draw = () => put(box, list.length ? list.map((p, i) => h('div', { class: 'line' + (p.status === 'draft' ? ' off' : '') },
    h('div', { class: 'grow' }, h('b', {}, p.title), h('small', {}, [p.kicker, p.year].filter(Boolean).join(' · '))),
    h('span', { class: 'pill' + (p.status === 'published' ? ' on' : '') }, p.status),
    h('div', { class: 'acts' }, moveBtns(list, i, reorder),
      h('button', { class: 'btn sm', onclick: () => editProject(p, load) }, 'Edit'),
      h('button', { class: 'btn sm', onclick: e => busy(e.target, async () => { check(await sb.from('portfolio_projects').update({ status: p.status === 'published' ? 'draft' : 'published' }).eq('id', p.id)); await load(); }) }, p.status === 'published' ? 'Unpublish' : 'Publish'),
      h('button', { class: 'btn sm danger', onclick: e => { if (confirm(`Delete "${p.title}"? This cannot be undone.`)) busy(e.target, async () => { check(await sb.from('portfolio_projects').delete().eq('id', p.id)); await load(); }); } }, 'Delete')))) : h('div', { class: 'empty' }, 'No projects yet.'));
  load().catch(fail);
  return pane('Work projects', h('button', { class: 'btn primary', onclick: () => editProject({ status: 'draft', tags: [], gallery: [], links: {}, sort_order: list.length + 1 }, load) }, '+ New project'),
    group('', h('p', { class: 'help' }, 'The case studies under "Work". Drafts are not built into the site.'), box));
}

function editProject(p, done) {
  const d = structuredClone(p);
  d.tags ||= []; d.gallery ||= []; d.links ||= {};
  const gal = h('div', { class: 'thumbs' });
  const drawGal = () => put(gal, d.gallery.map((u, i) => h('div', { class: 'thumb' }, h('img', { src: u, alt: '' }), h('button', { type: 'button', title: 'Remove', onclick: () => { d.gallery.splice(i, 1); drawGal(); } }, '✕'))));
  const cov = h('div', { class: 'thumbs' });
  const drawCov = () => put(cov, d.cover ? h('div', { class: 'thumb' }, h('img', { src: d.cover, alt: '' }), h('button', { type: 'button', title: 'Remove', onclick: () => { d.cover = ''; drawCov(); } }, '✕')) : h('small', { class: 'help' }, 'No cover image.'));
  drawGal(); drawCov();
  const save = h('button', { class: 'btn primary', onclick: e => busy(e.target, async () => {
    if (!d.title?.trim()) throw new Error('A project needs a title.');
    d.slug = slugify(d.slug || d.title);
    const row = Object.fromEntries(['slug', 'title', 'kicker', 'year', 'tags', 'summary', 'body', 'role', 'team', 'duration', 'result_value', 'result_label', 'cover', 'gallery', 'links', 'featured', 'status', 'sort_order'].map(k => [k, d[k] ?? (k === 'featured' ? false : k === 'sort_order' ? 0 : '')]));
    check(d.id ? await sb.from('portfolio_projects').update(row).eq('id', d.id) : await sb.from('portfolio_projects').insert(row));
    toast('Project saved. Press Publish to put it on the live site.'); tab = 'projects'; render();
  }) }, 'Save project');
  app.querySelector('.pane').replaceWith(pane(d.id ? 'Edit project' : 'New project', [h('button', { class: 'btn', onclick: () => render() }, 'Cancel'), h('button', { class: 'btn', onclick: () => { if (!d.title?.trim()) return toast('Give the project a title first.', true); const copy = { ...structuredClone(d), slug: slugify(d.slug || d.title) }; openPreview({ slug: copy.slug }, copy); } }, 'Preview'), save],
    group('Basics',
      h('div', { class: 'grid2' }, field(d, ['title', 'Title']), field(d, ['slug', 'URL slug', 'text', 'Leave empty to make it from the title'])),
      h('div', { class: 'grid2' }, field(d, ['kicker', 'Category line']), field(d, ['year', 'Year']), field(d, ['status', 'Status', 'select', [['published', 'Published'], ['draft', 'Draft']]])),
      field(d, ['summary', 'One-line summary', 'area']),
      field(d, ['tags', 'Tags, comma separated', 'csv'])),
    group('Case study', field(d, ['body', 'Body (Markdown)', 'md'])),
    group('Facts',
      h('div', { class: 'grid2' }, field(d, ['role', 'Role']), field(d, ['team', 'Team']), field(d, ['duration', 'Duration'])),
      h('div', { class: 'grid2' }, field(d, ['result_value', 'Outcome (big text)']), field(d, ['result_label', 'Outcome (small text)']))),
    group('Links', h('div', { class: 'grid2' }, field(d, ['links.live', 'Live site']), field(d, ['links.repo', 'Source code']), field(d, ['links.paper', 'Paper']))),
    group('Images',
      h('div', { class: 'f' }, h('span', {}, 'Cover'), cov, h('div', {}, filePick('Upload cover', 'image/*', false, async ([f]) => { if (f) { d.cover = await upload(f, 'projects'); drawCov(); } }))),
      h('div', { class: 'f' }, h('span', {}, 'Gallery'), gal, h('div', {}, filePick('Add images', 'image/*', true, async (fs) => { for (const f of fs) d.gallery.push(await upload(f, 'projects')); drawGal(); }))))));
  scrollTo(0, 0);
}

function notesTab() {
  const box = h('div', { class: 'rows' }, h('p', { class: 'boot' }, 'Loading…'));
  const load = async () => {
    const list = check(await sb.from('portfolio_notes').select('*').order('approved', { ascending: true }).order('created_at', { ascending: false }).limit(300));
    put(box, list.length ? list.map(n => h('article', { class: 'msg' + (n.approved ? '' : ' unread') },
      h('header', {}, h('div', {}, h('b', {}, n.name || 'Anonymous'), ' · ', n.approved ? 'on the site' : 'waiting for approval'), h('span', { class: 'mono' }, when(n.created_at))),
      h('pre', {}, n.body),
      h('div', { class: 'acts' },
        h('button', { class: 'btn sm' + (n.approved ? '' : ' primary'), onclick: e => busy(e.target, async () => { check(await sb.from('portfolio_notes').update({ approved: !n.approved }).eq('id', n.id)); await load(); toast(n.approved ? 'Note hidden.' : 'Note approved. It is on the site now.'); }) }, n.approved ? 'Hide' : 'Approve'),
        h('button', { class: 'btn sm danger', onclick: e => { if (confirm('Delete this note? This cannot be undone.')) busy(e.target, async () => { check(await sb.from('portfolio_notes').delete().eq('id', n.id)); await load(); }); } }, 'Delete')))) : h('div', { class: 'empty' }, 'No notes yet. Sticky notes left in the guestbook land here for approval.'));
  };
  load().catch(fail);
  return pane('Guestbook', h('button', { class: 'btn', onclick: () => load().catch(fail) }, 'Refresh'), h('p', { class: 'help' }, 'Approved notes show on the site straight away, with no rebuild. If you have alerts set up, each new note is announced there too.'), box);
}

function messagesTab() {
  const box = h('div', { class: 'rows' }, h('p', { class: 'boot' }, 'Loading…'));
  const load = async () => {
    const list = check(await sb.from('portfolio_messages').select('*').order('created_at', { ascending: false }).limit(200));
    unread = list.filter(m => !m.read).length; drawTabs();
    put(box, list.length ? list.map(m => h('article', { class: 'msg' + (m.read ? '' : ' unread') },
      h('header', {}, h('div', {}, h('b', {}, m.name), ' · ', h('a', { href: 'mailto:' + m.email }, m.email)), h('span', { class: 'mono' }, when(m.created_at))),
      m.subject ? h('b', {}, m.subject) : null,
      h('pre', {}, m.body),
      h('div', { class: 'acts' },
        h('a', { class: 'btn sm', href: `mailto:${m.email}?subject=${encodeURIComponent('Re: ' + (m.subject || 'your message'))}` }, 'Reply'),
        h('button', { class: 'btn sm', onclick: e => busy(e.target, async () => { check(await sb.from('portfolio_messages').update({ read: !m.read }).eq('id', m.id)); await load(); }) }, m.read ? 'Mark unread' : 'Mark read'),
        h('button', { class: 'btn sm danger', onclick: e => { if (confirm('Delete this message? This cannot be undone.')) busy(e.target, async () => { check(await sb.from('portfolio_messages').delete().eq('id', m.id)); await load(); }); } }, 'Delete')))) : h('div', { class: 'empty' }, 'No messages yet. Contact form submissions land here.'));
  };
  load().catch(fail);
  return pane('Messages', h('button', { class: 'btn', onclick: () => load().catch(fail) }, 'Refresh'), box);
}

function analyticsTab() {
  let days = 30;
  const tz = site.timezone || 'UTC', nf = new Intl.NumberFormat();
  const box = h('div', { class: 'an' }, h('p', { class: 'boot' }, 'Loading…'));
  const ranges = [[7, '7 days'], [30, '30 days'], [90, '90 days']].map(([n, text]) => h('button', { class: 'btn sm', onclick: () => { days = n; load().catch(fail); } }, text));
  const regions = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
  const NAMES = { refs: n => n || 'Direct or unknown', countries: n => n ? (regions?.of(n) || n) : 'Unknown', devices: n => n ? n[0].toUpperCase() + n.slice(1) : 'Unknown', pages: n => n === '/' ? 'Home page' : n, actions: n => n || 'Other' };
  const list = (title, rows, kind) => { const max = Math.max(1, ...rows.map(r => r.n));
    return h('section', { class: 'group an-list' }, h('h3', {}, title), rows.length ? rows.map(r => h('div', { class: 'an-row' }, h('i', { style: `width:${(r.n / max * 100).toFixed(1)}%` }), h('span', {}, NAMES[kind](r.name)), h('b', {}, nf.format(r.n)))) : h('p', { class: 'help' }, 'Nothing yet.')); };
  const chart = (daily) => {
    // One bar per day in the range, including days with no visits.
    const by = Object.fromEntries(daily.map(d => [d.day, d])), dayKey = (i) => new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA', { timeZone: tz });
    const pts = Array.from({ length: days }, (_, i) => { const k = dayKey(days - 1 - i); return { day: k, views: by[k]?.views || 0, visitors: by[k]?.visitors || 0 }; });
    const top = Math.max(4, ...pts.map(p => p.views)), step = 10 ** Math.floor(Math.log10(top)), max = Math.ceil(top / step) * step;
    const nice = (k) => new Date(k + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    const tip = h('div', { class: 'an-tip', hidden: true });
    const show = (bar, p) => { put(tip, h('b', {}, nice(p.day)), h('span', {}, `${nf.format(p.views)} views`), h('span', {}, `${nf.format(p.visitors)} visitors`)); tip.hidden = false;
      const r = bar.getBoundingClientRect(), o = plot.getBoundingClientRect(); tip.style.left = Math.min(Math.max(r.left - o.left + r.width / 2, 70), o.width - 70) + 'px'; };
    const plot = h('div', { class: 'an-plot' }, [1, .5].map(f => h('div', { class: 'an-grid', style: `bottom:${f * 100}%` }, h('span', {}, nf.format(max * f)))),
      h('div', { class: 'an-bars', onmouseleave: () => { tip.hidden = true; } }, pts.map(p => { const bar = h('div', { class: 'an-bar', tabindex: '0', role: 'img', 'aria-label': `${nice(p.day)}: ${p.views} views, ${p.visitors} visitors` }, h('i', { style: `height:${(p.views / max * 100).toFixed(2)}%` }));
        bar.addEventListener('mouseenter', () => show(bar, p)); bar.addEventListener('focus', () => show(bar, p)); bar.addEventListener('blur', () => { tip.hidden = true; }); return bar; })), tip);
    return h('section', { class: 'group' }, h('h3', {}, 'Page views per day'), plot, h('div', { class: 'an-x' }, h('span', {}, nice(pts[0].day)), h('span', {}, nice(pts[pts.length >> 1].day)), h('span', {}, nice(pts[pts.length - 1].day))));
  };
  const load = async () => {
    ranges.forEach((b, i) => b.setAttribute('aria-pressed', String([7, 30, 90][i] === days)));
    const d = check(await sb.rpc('portfolio_stats', { days, tz }));
    const tile = (label, value, note) => h('div', { class: 'an-tile' }, h('span', { class: 'mono' }, label), h('b', {}, value), note ? h('small', {}, note) : null);
    put(box,
      h('div', { class: 'an-tiles' }, tile('Page views', nf.format(d.views)), tile('Visitors', nf.format(d.visitors), 'Counted once per day'), tile('Pages per visit', d.visitors ? (d.views / d.visitors).toFixed(1) : '–'), tile('Clicks tracked', nf.format(d.clicks))),
      d.views || d.clicks ? [chart(d.daily), h('div', { class: 'an-cols' }, list('Pages', d.pages, 'pages'), list('Where visitors came from', d.refs, 'refs'), list('Countries', d.countries, 'countries'), list('Devices', d.devices, 'devices'), list('What they clicked', d.actions, 'actions'))]
        : h('div', { class: 'empty' }, 'No visits recorded in this period yet. Visits to the live site appear here within seconds.'));
  };
  load().catch(e => { fail(e); put(box, h('div', { class: 'empty' }, 'Could not load analytics. If this is new, run the latest supabase/schema.sql in your Supabase project.')); });
  return pane('Analytics', [ranges, h('button', { class: 'btn sm', onclick: () => load().catch(fail) }, 'Refresh')], box,
    h('p', { class: 'help' }, `No cookies and no IP addresses are stored. Days follow the site's timezone (${tz}). Data is kept for 90 days. Your own visits count too.`));
}

function settingsTab() {
  const token = h('input', { type: 'password', autocomplete: 'off', placeholder: 'github_pat_…' });
  const state = h('small', { class: 'help' }, 'Checking…');
  sb.from('portfolio_private').select('key').eq('key', 'github_token').maybeSingle().then(({ data }) => { state.textContent = data ? 'A token is saved. Paste a new one to replace it.' : 'No token saved yet.'; });
  const pass = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'At least 8 characters' });
  // Alerts: where new-message notices and the weekly summary are sent. Kept in portfolio_private, readable only by the admin login.
  const al = { discord: '', email: '', resend_key: '', on_message: true, weekly: true };
  const alIn = { discord: h('input', { type: 'password', autocomplete: 'off', placeholder: 'https://discord.com/api/webhooks/…' }), email: h('input', { type: 'email', autocomplete: 'off', placeholder: 'you@example.com' }),
    resend_key: h('input', { type: 'password', autocomplete: 'off', placeholder: 're_…' }), on_message: h('input', { type: 'checkbox' }), weekly: h('input', { type: 'checkbox' }) };
  const alState = h('small', { class: 'help' }, 'Checking…');
  const alPaint = () => { for (const k of ['discord', 'email', 'resend_key']) alIn[k].value = al[k] || ''; alIn.on_message.checked = al.on_message !== false; alIn.weekly.checked = al.weekly !== false;
    alState.textContent = al.discord || (al.email && al.resend_key) ? 'Alerts are set up.' : 'Nothing is set up yet, so no alerts are sent.'; };
  sb.from('portfolio_private').select('value').eq('key', 'alerts').maybeSingle().then(({ data }) => { try { Object.assign(al, JSON.parse(data?.value || '{}')); } catch (e) {} alPaint(); });
  const alSave = async () => {
    const next = { discord: alIn.discord.value.trim(), email: alIn.email.value.trim(), resend_key: alIn.resend_key.value.trim(), on_message: alIn.on_message.checked, weekly: alIn.weekly.checked };
    if (next.discord && !/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(next.discord)) throw new Error('That does not look like a Discord webhook URL.');
    if (!!next.email !== !!next.resend_key) throw new Error('Email alerts need both an address and a Resend API key.');
    check(await sb.from('portfolio_private').upsert({ key: 'alerts', value: JSON.stringify(next) })); Object.assign(al, next); alPaint();
  };
  return pane('Settings', null,
    group('Alerts',
      h('p', { class: 'help' }, 'Get told when someone writes through the contact form, and get a summary of the week every Monday at 9:00 India time. Use Discord, email, or both.'),
      h('label', { class: 'f' }, h('span', {}, 'Discord webhook URL'), alIn.discord, h('small', { class: 'help' }, 'In Discord: Server settings › Integrations › Webhooks › New webhook › Copy webhook URL.')),
      h('div', { class: 'grid2', style: 'align-items:start' },
        h('label', { class: 'f' }, h('span', {}, 'Email alerts to'), alIn.email),
        h('label', { class: 'f' }, h('span', {}, 'Resend API key'), alIn.resend_key, h('small', { class: 'help' }, 'Email is sent through resend.com (free). Without a verified domain it only delivers to the address you signed up there with.'))),
      h('label', { class: 'chk' }, alIn.on_message, h('span', {}, 'Alert me about each new message')),
      h('label', { class: 'chk' }, alIn.weekly, h('span', {}, 'Send the weekly summary')),
      alState,
      h('div', { class: 'acts' },
        h('button', { class: 'btn primary', onclick: e => busy(e.target, async () => { await alSave(); toast('Alert settings saved.'); }) }, 'Save alerts'),
        h('button', { class: 'btn', onclick: e => busy(e.target, async () => { await alSave(); const r = check(await sb.rpc('portfolio_test_alert')); toast(r === 'sent' ? 'Test alert sent. It should arrive within a few seconds.' : 'Add a Discord webhook or email details first.'); }) }, 'Save and send a test'))),
    group('Publish button',
      h('p', { class: 'help' }, 'Publish rebuilds the live site straight away by starting the GitHub Actions workflow. For that it needs a GitHub token that can do one thing only:'),
      h('ol', { class: 'help' },
        h('li', {}, 'On GitHub open Settings › Developer settings › Fine-grained tokens › Generate new token.'),
        h('li', {}, 'Repository access: Only select repositories › ', h('code', {}, C.repo), '.'),
        h('li', {}, 'Permissions › Repository › Actions: Read and write. Nothing else.'),
        h('li', {}, 'Paste the token below. It is stored in your Supabase project where only your admin login can read it.')),
      h('label', { class: 'f' }, h('span', {}, 'GitHub token'), token, state),
      h('div', { class: 'acts' }, h('button', { class: 'btn primary', onclick: e => busy(e.target, async () => { if (!token.value.trim()) throw new Error('Paste a token first.'); check(await sb.from('portfolio_private').upsert({ key: 'github_token', value: token.value.trim() })); token.value = ''; state.textContent = 'A token is saved. Paste a new one to replace it.'; toast('Token saved.'); }) }, 'Save token')),
      h('p', { class: 'help' }, 'Without a token your saved changes still go live at the next scheduled rebuild, within six hours.')),
    group('Password',
      h('label', { class: 'f' }, h('span', {}, 'New password'), pass),
      h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: e => busy(e.target, async () => { if (pass.value.length < 8) throw new Error('Use at least 8 characters.'); check(await sb.auth.updateUser({ password: pass.value })); pass.value = ''; toast('Password changed.'); }) }, 'Change password'))));
}

async function publish(btn) {
  await busy(btn, async () => {
    const row = check(await sb.from('portfolio_private').select('value').eq('key', 'github_token').maybeSingle());
    if (!row?.value) { tab = 'settings'; render(); throw new Error('Add a GitHub token in Settings to publish instantly. Saved changes go live within six hours either way.'); }
    const res = await fetch(`https://api.github.com/repos/${C.repo}/actions/workflows/${C.workflow}/dispatches`, { method: 'POST', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + row.value, 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: C.branch }) });
    if (!res.ok) throw new Error(`GitHub refused the rebuild (${res.status}). Check the token in Settings.`);
    toast(['Rebuild started. The site updates in about a minute. ', h('a', { href: `https://github.com/${C.repo}/actions`, target: '_blank', rel: 'noopener' }, 'Watch it ↗')], false, 7000);
  });
}

/* ───────── live preview ───────── */
// Renders the real site in the browser from what is in the editor right now, saved or not, with the same
// templates and page logic as the build (preview.json, shell.js, ejs and marked are shipped by the build).
let pv;
const loadScript = (src) => new Promise((ok, no) => document.head.append(h('script', { src, onload: ok, onerror: () => no(new Error('Could not load ' + src)) })));
async function previewKit() {
  if (pv) return pv;
  const [data, shell] = await Promise.all([fetch('/admin/preview.json').then(r => r.json()), import('/admin/shell.js'), loadScript('/admin/ejs.min.js'), loadScript('/admin/marked.umd.js')]);
  window.marked.setOptions({ gfm: true, breaks: false });
  return pv = { ...data, shell };
}
// Runs inside the preview frame: keep navigation inside the preview instead of loading the live site.
const PREVIEW_GUARD = `<script>document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
  var href = a.getAttribute('href');
  if (href.charAt(0) === '#' || href.slice(0, 2) === '/#') { e.preventDefault(); var id = href.slice(href.indexOf('#') + 1);
    if (document.querySelector('main.pp') && href.charAt(0) === '/') return parent.postMessage({ preview: 'home', hash: id }, '*');
    var el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: 'smooth' }); return; }
  if (href === '/') { e.preventDefault(); return parent.postMessage({ preview: 'home' }, '*'); }
  if (href.indexOf('/work/') === 0) { e.preventDefault(); return parent.postMessage({ preview: 'project', slug: href.split('/')[2] }, '*'); }
  if (href.indexOf('mailto:') !== 0) a.target = '_blank';
}, true);<\/script>`;
async function previewHtml(target, draft) {
  const k = await previewKit();
  const rows = check(await sb.from('portfolio_projects').select('*').order('sort_order').order('id'));
  // The page being previewed shows the editor's copy of a project, even when it is a draft or not saved yet.
  const all = draft ? (rows.some(r => r.slug === draft.slug || (draft.id && r.id === draft.id)) ? rows.map(r => (r.slug === draft.slug || r.id === draft.id) ? draft : r) : [...rows, draft]) : rows;
  const s = k.shell.buildShell({ site, projects: all.filter(r => r.status === 'published'), github: k.github, sb: null });
  let view = 'site', locals;
  const proj = target.slug ? (draft && draft.slug === target.slug ? draft : all.find(r => r.slug === target.slug)) : null;
  if (proj) { view = 'project'; locals = k.shell.projectData(s, proj, k.siteUrl, (m) => window.marked.parse(m || '')); }
  else locals = k.shell.homeData(s, k.siteUrl);
  let html = window.ejs.render(k.templates[view], { ...locals, staticMode: true }, { includer: (name) => ({ template: k.templates[name] }) });
  // Show the default colour theme being edited, not the one this browser picked on the live site.
  html = html.replace('</head>', `<script>document.documentElement.dataset.palette = ${JSON.stringify(s.look.palette)};<\/script></head>`).replace('</body>', PREVIEW_GUARD + '</body>');
  return { html, hash: target.hash, label: proj ? proj.title + (proj.status === 'draft' ? ' (draft)' : '') : 'Home page' };
}
function openPreview(target = {}, draft = null) {
  const frame = h('iframe', { title: 'Site preview' }), label = h('b', {}, 'Loading preview…');
  const stage = h('div', { class: 'pv-stage' }, frame);
  const size = (mode) => { stage.dataset.size = mode; sizes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === mode))); };
  const sizes = [['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Phone']].map(([id, text]) => h('button', { class: 'btn sm', 'data-size': id, onclick: () => size(id) }, text));
  const show = async (t) => { try { const r = await previewHtml(t, draft); label.textContent = r.label;
      frame.onload = () => { if (r.hash) frame.contentDocument.getElementById(r.hash)?.scrollIntoView(); }; frame.srcdoc = r.html; } catch (e) { fail(e); label.textContent = 'Preview failed'; } };
  const onMsg = (e) => { if (e.source !== frame.contentWindow || !e.data?.preview) return; show(e.data.preview === 'project' ? { slug: e.data.slug } : { hash: e.data.hash }); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { removeEventListener('message', onMsg); removeEventListener('keydown', onKey); box.remove(); document.body.style.overflow = ''; };
  const box = h('div', { class: 'pv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Site preview' },
    h('div', { class: 'pv-bar' }, h('span', { class: 'pill' }, 'Preview'), label, h('span', { class: 'pv-note hide-sm' }, 'Not published. Includes unsaved edits.'), h('div', { class: 'acts' }, sizes, h('button', { class: 'btn sm primary', onclick: close }, 'Close'))),
    stage);
  addEventListener('message', onMsg); addEventListener('keydown', onKey);
  document.body.append(box); document.body.style.overflow = 'hidden'; size('desktop'); show(target);
}

/* ───────── shell ───────── */
let tabsEl;
function drawTabs() {
  put(tabsEl, Object.entries(TABS).map(([id, label]) => h('button', { 'aria-current': String(tab === id), onclick: () => { tab = id; render(); } }, label, id === 'messages' && unread ? h('span', { class: 'badge' }, unread) : null)));
}
function render() {
  tabsEl = h('nav', { class: 'tabs', 'aria-label': 'Admin sections' });
  const view = { content: contentTab, layout: layoutTab, projects: projectsTab, repos: reposTab, messages: messagesTab, notes: notesTab, analytics: analyticsTab, settings: settingsTab }[tab]();
  put(app, 
    h('div', { class: 'top' }, h('b', {}, 'Portfolio admin'),
      h('a', { class: 'btn sm hide-sm', href: '/', target: '_blank', rel: 'noopener' }, 'View site ↗'),
      h('button', { class: 'btn sm', onclick: () => openPreview() }, 'Preview'),
      h('button', { class: 'btn sm accent', onclick: e => publish(e.target) }, 'Publish'),
      h('button', { class: 'btn sm', onclick: async () => { await sb.auth.signOut(); location.reload(); } }, 'Sign out')),
    h('div', { class: 'shell' }, tabsEl, view));
  drawTabs();
}

const gate = (...kids) => put(app, h('div', { class: 'gate' }, h('div', { class: 'card' + (kids.length > 4 ? ' wide' : '') }, kids)));

function showLogin(note) {
  const email = h('input', { type: 'email', autocomplete: 'username', required: true }), pass = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Sign in');
  gate(h('span', { class: 'mono' }, 'Portfolio admin'), h('h1', {}, 'Sign in'), note ? h('p', {}, note) : null,
    h('form', { style: 'display: grid; gap: 12px', onsubmit: e => { e.preventDefault(); busy(btn, async () => { check(await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value })); await start(); }); } },
      h('label', { class: 'f' }, h('span', {}, 'Email'), email), h('label', { class: 'f' }, h('span', {}, 'Password'), pass), btn));
}

async function importDefaults(btn) {
  await busy(btn, async () => {
    check(await sb.from('portfolio_site').upsert({ id: 1, data: defaults.site }));
    const rows = (defaults.projects || []).map((p, i) => ({ slug: p.slug, title: p.title, kicker: p.kicker || '', year: p.year || '', tags: p.tags || [], summary: p.summary || '', body: p.body || '', role: p.role || '', team: p.team || '', duration: p.duration || '', result_value: p.result_value || '', result_label: p.result_label || '', links: p.links || {}, featured: !!p.featured, status: 'published', sort_order: i + 1 }));
    if (rows.length) check(await sb.from('portfolio_projects').upsert(rows, { onConflict: 'slug' }));
    toast('Imported.'); await start();
  });
}

async function start() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return showLogin();
  const me = check(await sb.from('portfolio_admins').select('user_id').maybeSingle());
  if (!me) return gate(h('h1', {}, 'Not an admin yet'), h('p', {}, `You are signed in as ${session.user.email}, but this account is not on the admin list. Run this in the Supabase SQL editor, then reload:`),
    h('pre', {}, `insert into public.portfolio_admins select id from auth.users where email = '${session.user.email}' on conflict do nothing;`),
    h('button', { class: 'btn', onclick: async () => { await sb.auth.signOut(); location.reload(); } }, 'Sign out'));
  defaults = await fetch('/admin/defaults.json').then(r => r.json()).catch(() => ({ site: {}, projects: [] }));
  const row = check(await sb.from('portfolio_site').select('data').eq('id', 1).maybeSingle());
  if (!row) return gate(h('h1', {}, 'Start with your current content'), h('p', {}, 'Your Supabase project has no site content yet. Import what the site shows today (texts, skills, experience and the case studies) so you can edit from there.'),
    h('button', { class: 'btn primary', onclick: e => importDefaults(e.target) }, 'Import current content'));
  site = { ...structuredClone(defaults.site), ...(row.data || {}) };
  sb.from('portfolio_messages').select('id', { count: 'exact', head: true }).eq('read', false).then(({ count }) => { unread = count || 0; drawTabs(); });
  render();
}

if (!C.configured) {
  gate(h('span', { class: 'mono' }, 'Portfolio admin'), h('h1', {}, 'Supabase is not connected yet'),
    h('p', {}, 'This build was made without a Supabase project, so there is nothing to sign in to.'),
    h('ol', {},
      h('li', {}, 'Create a project at supabase.com and run ', h('code', {}, 'supabase/schema.sql'), ' in its SQL editor.'),
      h('li', {}, 'Add the project URL and anon key as ', h('code', {}, 'SUPABASE_URL'), ' and ', h('code', {}, 'SUPABASE_ANON_KEY'), ' (repo variables on GitHub, or ', h('code', {}, '.env'), ' locally).'),
      h('li', {}, 'Rebuild the site.')));
} else {
  sb = createClient(C.supabaseUrl, C.supabaseKey);
  start().catch(e => { fail(e); showLogin('Could not reach Supabase. If the project was paused, resume it in the Supabase dashboard and try again.'); });
}
