/* nikhilsolomon.com extras: case-study tag filter, Spotlight search, latest-commit notification,
   FiveM squad playground and the hidden terminal. No dependencies; each part can be switched off in the admin. */
(() => {
  const SITE = window.__SITE__ || {}, X = SITE.x || {}, F = X.features || {};
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  const go = (href) => { if (href.startsWith('/#') && location.pathname === '/') { document.getElementById(href.slice(2))?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); history.replaceState(null, '', href); } else if (/^https?:/.test(href)) window.open(href, '_blank', 'noopener'); else location.href = href; };
  const setLook = (k, v) => { document.documentElement.dataset[k] = v; try { localStorage.setItem(k, v); } catch (e) {} $$(`[data-set-${k}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset[k === 'theme' ? 'setTheme' : 'setPalette'] === v)); };
  const ago = (iso) => { const s = (Date.now() - new Date(iso)) / 1000; if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; const d = s / 86400; return d < 14 ? Math.round(d) + ' d ago' : d < 60 ? Math.round(d / 7) + ' wk ago' : Math.round(d / 30.4) + ' mo ago'; };

  /* ───── installable and readable offline (not inside the admin preview) ───── */
  if ('serviceWorker' in navigator && SITE.static && self === top) {
    if (F.offline) navigator.serviceWorker.register('/sw.js').catch(() => {});
    else navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
    const tell = (m) => { const t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3200); };
    addEventListener('offline', () => tell('You are offline. Showing the saved copy.'));
    addEventListener('online', () => tell('Back online.'));
  }

  /* ───── case studies: filter by tag ───── */
  const tagBar = $('#workTags'), workItems = $$('#work ol.work > li');
  if (tagBar && workItems.length) {
    const status = $('#workCount');
    const apply = (tag) => { let n = 0; workItems.forEach(li => { const on = !tag || li.dataset.tags.split('|').includes(tag); li.hidden = !on; if (on) n++; });
      $$('.chip', tagBar).forEach(c => { const on = c.dataset.tag === tag; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
      if (status) status.textContent = tag ? `${n} of ${workItems.length} projects tagged ${tag}` : ''; };
    tagBar.addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) apply(c.dataset.tag); });
    const want = new URLSearchParams(location.search).get('tag');
    if (want && $$('.chip', tagBar).some(c => c.dataset.tag === want)) apply(want);
  }

  /* ───── everything that can be searched or opened by name ───── */
  const openApp = (name) => { const b = $(`.bar [data-pop="pop-${CSS.escape(name)}"]`); if (b) { scrollTo({ top: 0 }); b.click(); } else go('/projects/#' + name); };
  const items = [
    ...(X.nav || []).map(n => n.id === 'side'
      ? { kind: 'Page', title: n.label, sub: 'Apps, tools, FiveM scripts and every repo', run: () => go(n.href), key: 'side projects utilities apps tools mac repos github code' }
      : { kind: 'Section', title: n.label, sub: 'Jump to this part of the home page', run: () => go(n.href || '/#' + n.id), key: n.id }),
    ...((X.side || []).includes('games') ? [{ kind: 'Page', title: 'FiveM scripts', sub: 'Things I make for GTA, for fun', run: () => go('/fivem/'), key: 'fivem gta lua games hobby' }] : []),
    ...(F.resume ? [{ kind: 'Page', title: 'Résumé', sub: 'Experience, work and skills on one page, with a PDF', run: () => go('/resume/'), key: 'resume cv pdf download' }] : []),
    ...(X.projects || []).map(p => ({ kind: 'Case study', title: p.t, sub: p.s, run: () => go(p.h), key: p.h.split('/')[2] + ' ' + (p.g || []).join(' ') })),
    ...(X.apps || []).map(a => ({ kind: 'App demo', title: a.n, sub: a.d || 'Open the working demo', run: () => openApp(a.n), key: 'app utility demo ' + (a.c || '') })),
    ...(X.repos || []).filter(r => r.k !== 'utility').map(r => ({ kind: r.k === 'game' ? 'FiveM script' : 'Repo', title: r.n, sub: r.d || 'On GitHub', run: () => go(r.u), key: (r.l || '') + ' github' })),
    { kind: 'Action', title: 'Switch to dark mode', sub: 'Appearance', run: () => setLook('theme', 'dark'), key: 'theme night' },
    { kind: 'Action', title: 'Switch to light mode', sub: 'Appearance', run: () => setLook('theme', 'light'), key: 'theme day' },
    ...(SITE.email ? [{ kind: 'Action', title: 'Copy email address', sub: SITE.email, run: () => navigator.clipboard?.writeText(SITE.email), key: 'contact mail hire' }] : []),
    ...(window.__macActions || []),
    ...(F.terminal ? [{ kind: 'Action', title: 'Open the terminal', sub: 'Or press ` anywhere', run: () => term.open(), key: 'shell console cli' }] : [])
  ];
  const score = (q, it) => { const t = it.title.toLowerCase(), all = (it.title + ' ' + it.sub + ' ' + it.key + ' ' + it.kind).toLowerCase();
    if (t.startsWith(q)) return 100; if (t.includes(q)) return 80; return q.split(/\s+/).every(w => all.includes(w)) ? 50 : 0; };

  /* ───── Spotlight: ⌘K, Ctrl+K or / ───── */
  const spot = (() => {
    if (!F.spotlight) return null;
    const box = el('div', 'spot'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Search this site');
    const panel = el('div', 'spot-p'), input = el('input'), list = el('ul', 'spot-l'), foot = el('div', 'spot-f', '↑↓ to move · Enter to open · Esc to close');
    input.type = 'search'; input.placeholder = 'Search projects, repos, apps…'; input.setAttribute('aria-label', 'Search'); input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'true'); input.setAttribute('aria-controls', 'spotList'); input.autocomplete = 'off'; input.spellcheck = false;
    list.id = 'spotList'; list.setAttribute('role', 'listbox');
    panel.append(input, list, foot); box.append(panel); document.body.append(box);
    let found = [], at = 0, back = null;
    const paint = () => { $$('li', list).forEach((li, i) => { li.setAttribute('aria-selected', i === at); if (i === at) { li.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', li.id); } }); };
    const search = () => { const q = input.value.trim().toLowerCase();
      found = q ? items.map(it => ({ it, s: score(q, it) })).filter(r => r.s).sort((a, b) => b.s - a.s).slice(0, 8).map(r => r.it) : items.filter(it => it.kind !== 'Repo' && it.kind !== 'FiveM script').slice(0, 8);
      at = 0; list.replaceChildren(...found.map((it, i) => { const li = el('li'); li.id = 'spot-' + i; li.setAttribute('role', 'option'); li.append(el('span', 'spot-k', it.kind), el('b', '', it.title), el('small', '', it.sub)); li.addEventListener('click', () => pick(i)); li.addEventListener('mousemove', () => { if (at !== i) { at = i; paint(); } }); return li; }));
      if (!found.length) list.append(el('li', 'spot-none', 'Nothing matches. Try a project, a language or "contact".'));
      paint(); };
    const close = () => { if (box.hidden) return; box.hidden = true; back?.focus?.(); };
    const open = () => { if (!box.hidden) return; back = document.activeElement; box.hidden = false; input.value = ''; search(); input.focus(); };
    const pick = (i) => { const it = found[i]; if (!it) return; close(); it.run(); };
    input.addEventListener('input', search);
    input.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) { at = (at + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length; paint(); } } else if (e.key === 'Enter') { e.preventDefault(); pick(at); } });
    box.addEventListener('click', e => { if (e.target === box) close(); });
    addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.hidden ? open() : close(); } else if (e.key === '/' && !typing(e) && box.hidden) { e.preventDefault(); open(); } else if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); close(); } }, true);
    $$('[data-spot]').forEach(b => b.addEventListener('click', open));
    return { open, close };
  })();

  /* ───── latest commit, as a notification (home page, once per visit) ───── */
  const last = (X.commits || [])[0];
  if (F.commitNote && last && location.pathname === '/' && !sessionStorage.getItem('note')) setTimeout(() => {
    try { sessionStorage.setItem('note', '1'); } catch (e) {}
    const n = el('div', 'note'); n.setAttribute('role', 'status');
    const a = el('a', 'note-b'); a.href = last.url; a.target = '_blank'; a.rel = 'noopener';
    const head = el('span', 'note-h'); head.append(el('b', '', 'GitHub'), el('span', '', ago(last.date)));
    a.append(head, el('strong', '', 'New commit in ' + last.repo), el('span', 'note-m', last.msg));
    const x = el('button', 'note-x', '×'); x.setAttribute('aria-label', 'Dismiss notification');
    const bye = () => { n.classList.remove('in'); setTimeout(() => n.remove(), 400); };
    x.addEventListener('click', bye); a.addEventListener('click', bye);
    n.append(a, x); document.body.append(n); requestAnimationFrame(() => n.classList.add('in'));
    let t = setTimeout(bye, 9000); n.addEventListener('mouseenter', () => clearTimeout(t)); n.addEventListener('mouseleave', () => { t = setTimeout(bye, 3000); });
  }, 4500);

  /* ───── FiveM playground: a browser mock of nk_bodyguard's squad logic. Tier values are from its config.lua. ───── */
  const pg = $('#playground');
  if (pg) {
    const TIERS = { rookie: { label: 'Rookie', weapon: 'Pistol .50', health: 300, accuracy: 45, rate: 1.4 }, pro: { label: 'Professional', weapon: 'SMG', health: 450, accuracy: 65, rate: 4 },
      elite: { label: 'Elite', weapon: 'Carbine Rifle', health: 600, accuracy: 80, rate: 3 }, heavy: { label: 'Heavy Gunner', weapon: 'Combat MG', health: 800, accuracy: 70, rate: 6 } };
    const RANKS = [{ kills: 15, label: 'Legend', accuracy: 15 }, { kills: 5, label: 'Veteran', accuracy: 8 }, { kills: 0, label: 'Recruit', accuracy: 0 }];
    const FORMS = { wedge: (i) => { const row = Math.floor(i / 2) + 1, side = i % 2 ? 1 : -1; return [side * row * 34, row * 30]; }, line: (i, n) => [(i - (n - 1) / 2) * 38, 40],
      circle: (i, n) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * 52, Math.sin(a) * 52]; }, column: (i) => [0, 34 * (i + 1)] };
    const cv = $('canvas', pg), ctx = cv.getContext('2d'), log = $('#pgLog'), stat = $('#pgStat');
    const ui = { count: $('#pgCount'), tier: $('#pgTier'), form: $('#pgForm'), hold: $('#pgHold') };
    let W = 0, H = 0, me, aim, guards = [], foes = [], shots = [], kills = 0, hold = false, drag = null, custom = null, raf = 0, seen = false, prev = 0;
    const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const rank = () => RANKS.find(r => kills >= r.kills);
    const say = (m) => { log.textContent = m; };
    const offsets = () => custom || guards.map((_, i) => FORMS[ui.form.value](i, guards.length));
    const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); if (!me) { me = { x: W / 2, y: H / 2 }; aim = { ...me }; } };
    const squad = () => { const n = +ui.count.value; custom = null; guards = Array.from({ length: n }, (_, i) => guards[i] || { x: me.x, y: me.y + 30, cool: 0 }); paintStat(); };
    const paintStat = () => { const t = TIERS[ui.tier.value], r = rank(); stat.textContent = `${guards.length} × ${t.label} · ${t.weapon} · accuracy ${Math.min(100, t.accuracy + r.accuracy)} · rank ${r.label} (${kills} kills)`; };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', e => { const p = pos(e), g = guards.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 14);
      if (g >= 0) { drag = g; custom = offsets().map(o => [...o]); cv.setPointerCapture(e.pointerId); say('Dragging a guard: you are editing the formation, like the in-game editor.'); } else { aim = p; hold = false; ui.hold.setAttribute('aria-pressed', 'false'); } });
    cv.addEventListener('pointermove', e => { if (drag === null) return; const p = pos(e); custom[drag] = [p.x - me.x, p.y - me.y]; });
    cv.addEventListener('pointerup', () => { if (drag !== null) { drag = null; ui.form.value = ui.form.value; say('Custom formation saved. Pick a preset to reset it.'); } });
    ui.count.addEventListener('input', () => { squad(); say(`Squad of ${guards.length}. The script caps it at 6 (Config.MaxGuards).`); });
    ui.tier.addEventListener('change', () => { paintStat(); say(TIERS[ui.tier.value].label + ' contract: ' + TIERS[ui.tier.value].weapon + ', ' + TIERS[ui.tier.value].health + ' health.'); });
    ui.form.addEventListener('change', () => { custom = null; say('Formation: ' + ui.form.options[ui.form.selectedIndex].text + '.'); });
    ui.hold.addEventListener('click', () => { hold = !hold; ui.hold.setAttribute('aria-pressed', hold); say(hold ? 'Order: hold position.' : 'Order: follow me.'); });
    $('#pgFoe').addEventListener('click', () => { const edge = Math.random() * 4 | 0, x = edge % 2 ? (edge === 1 ? W - 26 : 26) : 26 + Math.random() * (W - 52), y = edge % 2 ? 30 + Math.random() * (H - 60) : (edge === 0 ? 30 : H - 26);
      foes.push({ x, y, hp: 100 }); say('Hostile spotted. Guards engage on their own within range.'); });
    const step = (dt) => {
      const d = Math.hypot(aim.x - me.x, aim.y - me.y); if (d > 2) { const v = Math.min(d, 150 * dt); me.x += (aim.x - me.x) / d * v; me.y += (aim.y - me.y) / d * v; }
      const off = offsets(), t = TIERS[ui.tier.value], acc = Math.min(100, t.accuracy + rank().accuracy) / 100;
      guards.forEach((g, i) => { if (i === drag) { g.x = me.x + custom[i][0]; g.y = me.y + custom[i][1]; return; }
        if (!hold) { const tx = me.x + off[i][0], ty = me.y + off[i][1], q = Math.hypot(tx - g.x, ty - g.y); if (q > 1) { const v = Math.min(q, 190 * dt); g.x += (tx - g.x) / q * v; g.y += (ty - g.y) / q * v; } }
        g.x = Math.max(10, Math.min(W - 10, g.x)); g.y = Math.max(10, Math.min(H - 10, g.y)); g.cool -= dt;
        const foe = foes.filter(f => Math.hypot(f.x - g.x, f.y - g.y) < 260).sort((a, b) => Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(b.x - g.x, b.y - g.y))[0];
        if (foe && g.cool <= 0) { g.cool = 1 / t.rate; const hit = Math.random() < acc; shots.push({ x1: g.x, y1: g.y, x2: foe.x + (hit ? 0 : (Math.random() - .5) * 50), y2: foe.y + (hit ? 0 : (Math.random() - .5) * 50), life: .09 }); if (hit) foe.hp -= 14; } });
      foes.forEach(f => { const q = Math.hypot(me.x - f.x, me.y - f.y); if (q > 60) { f.x += (me.x - f.x) / q * 45 * dt; f.y += (me.y - f.y) / q * 45 * dt; } });
      const before = foes.length; foes = foes.filter(f => f.hp > 0); if (foes.length < before) { const was = rank().label; kills += before - foes.length; paintStat(); say(rank().label !== was ? `Hostile down. Squad promoted to ${rank().label}: accuracy bonus applied.` : 'Hostile down. Kills are saved on the contract in the real script.'); }
      shots = shots.filter(s => (s.life -= dt) > 0);
    };
    const draw = () => {
      const ink = css('--ink'), ink3 = css('--ink-3'), line = css('--line'), accent = css('--accent'), bad = '#E5484D';
      ctx.clearRect(0, 0, W, H); ctx.strokeStyle = line; ctx.lineWidth = 1;
      for (let x = 20; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); } for (let y = 20; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = accent; ctx.lineWidth = 1.5; shots.forEach(s => { ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke(); });
      ctx.font = '500 10px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center';
      foes.forEach(f => { ctx.fillStyle = bad; ctx.beginPath(); ctx.moveTo(f.x, f.y - 9); ctx.lineTo(f.x + 9, f.y + 7); ctx.lineTo(f.x - 9, f.y + 7); ctx.closePath(); ctx.fill(); ctx.fillStyle = line; ctx.fillRect(f.x - 12, f.y - 17, 24, 3); ctx.fillStyle = bad; ctx.fillRect(f.x - 12, f.y - 17, 24 * f.hp / 100, 3); });
      guards.forEach((g, i) => { ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(g.x, g.y, 8, 0, 7); ctx.fill(); ctx.fillStyle = ink3; ctx.fillText('G' + (i + 1), g.x, g.y + 21); });
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(me.x, me.y, 10, 0, 7); ctx.fill(); ctx.fillStyle = ink3; ctx.fillText('YOU', me.x, me.y - 16);
    };
    const loop = (t) => { const dt = Math.min(.05, (t - prev) / 1000 || 0); prev = t; step(dt); draw(); raf = seen ? requestAnimationFrame(loop) : 0; };
    size(); squad(); draw();
    addEventListener('resize', () => { size(); draw(); });
    new IntersectionObserver(es => { seen = es[0].isIntersecting; if (seen && !raf) { prev = performance.now(); raf = requestAnimationFrame(loop); } }).observe(cv);
  }

  /* ───── hidden terminal: press ` or ~ ───── */
  const term = (() => {
    if (!F.terminal) return { open() {} };
    let box, out, input, hist = [], hi = 0, back = null;
    const print = (text, cls) => { const p = el('div', cls || '', text); out.append(p); out.scrollTop = out.scrollHeight; return p; };
    const table = (rows) => rows.forEach(([a, b]) => { const p = el('div', 't-row'); p.append(el('b', '', a), el('span', '', b || '')); out.append(p); });
    const find = (q) => items.filter(it => it.kind !== 'Action').map(it => ({ it, s: score(q.toLowerCase(), it) })).filter(r => r.s).sort((a, b) => b.s - a.s)[0]?.it;
    const sets = { projects: () => (X.projects || []).map(p => [p.h.split('/')[2], p.t]), repos: () => (X.repos || []).map(r => [r.n, r.l || '']), apps: () => (X.apps || []).map(a => [a.n, a.d || '']),
      scripts: () => (X.repos || []).filter(r => r.k === 'game').map(r => [r.n, r.d || '']) };
    const cmds = {
      help: () => table([['whoami', 'who built this'], ['ls [projects|repos|apps|scripts]', 'list things'], ['open <name>', 'open a project, repo, app or section'], ['cat about|skills|contact', 'read a file'], ['git log', 'latest commits'], ['theme <dark|light|colour>', 'restyle the site, e.g. theme cobalt'], ['date', 'local time for the owner'], ['clear', 'clear the screen'], ['exit', 'close the terminal']]),
      whoami: () => print(`${SITE.name || 'the owner'}${X.title ? ', ' + X.title : ''}${X.location ? ' · ' + X.location : ''}`),
      ls: (a) => { if (!a) return print(Object.keys(sets).join('/  ') + '/  about  skills  contact'); const s = sets[a.replace(/\/$/, '')]; s ? table(s()) : print(`ls: ${a}: no such directory`, 't-err'); },
      open: (a) => { if (!a) return print('open: say what to open, for example "open brightbar"', 't-err'); const it = find(a); if (!it) return print(`open: nothing called "${a}"`, 't-err'); print('Opening ' + it.title + '…'); setTimeout(() => { close(); it.run(); }, 350); },
      cat: (a) => { if (a === 'about') (X.about || []).forEach(l => print(l)); else if (a === 'skills') table((X.skills || []).map(g => [g.name, (g.items || []).join(', ')])); else if (a === 'contact') table([['email', SITE.email || ''], ...(X.socials || []).map(s => [s.label.toLowerCase(), s.url])]); else print(`cat: ${a || ''}: try about, skills or contact`, 't-err'); },
      git: (a) => { if (a !== 'log') return print('git: only "git log" works here', 't-err'); (X.commits || []).length ? table(X.commits.map(c => [c.repo, `${c.msg}  (${ago(c.date)})`])) : print('No recent commits in the snapshot.'); },
      theme: (a) => { if (a === 'dark' || a === 'light') { setLook('theme', a); print('Theme: ' + a); } else if ((X.palettes || []).includes(a) && X.picker) { setLook('palette', a); print('Accent: ' + a); } else print('theme: try dark, light' + (X.picker ? ', ' + (X.palettes || []).join(', ') : ''), 't-err'); },
      date: () => print(new Date().toLocaleString('en-GB', { timeZone: SITE.timezone || 'UTC', dateStyle: 'full', timeStyle: 'short' }) + ' (' + (SITE.timezone || 'UTC') + ')'),
      clear: () => out.replaceChildren(), exit: () => close(),
      sudo: () => print('Nice try. This incident will be reported.', 't-err'), rm: () => print('rm: the portfolio is read-only. Phew.', 't-err'), pwd: () => print('/home/' + (SITE.gh?.user || 'guest') + '/portfolio'), echo: (a, rest) => print(rest)
    };
    const run = (line) => { print('$ ' + line, 't-cmd'); const [c, a] = line.trim().split(/\s+/), rest = line.trim().slice(c.length + 1); if (!c) return; (cmds[c.toLowerCase()] || (() => print(`${c}: command not found. Type "help".`, 't-err')))(a?.toLowerCase(), rest); out.scrollTop = out.scrollHeight; };
    const build = () => {
      box = el('div', 'term'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Terminal');
      const bar = el('div', 'term-bar'), lights = el('span', 'lights'); lights.append(el('i'), el('i'), el('i'));
      const x = el('button', 'term-x', 'esc'); x.setAttribute('aria-label', 'Close terminal'); x.addEventListener('click', close);
      bar.append(lights, el('span', 'term-t', `${SITE.gh?.user || 'guest'}@portfolio — zsh`), x);
      out = el('div', 'term-out'); out.setAttribute('role', 'log'); out.setAttribute('aria-live', 'polite');
      const row = el('label', 'term-in'); input = el('input'); input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('aria-label', 'Terminal input'); input.setAttribute('autocapitalize', 'off');
      row.append(el('span', '', '$'), input); box.append(bar, out, row); document.body.append(box);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = input.value; input.value = ''; if (v.trim()) { hist.push(v); hi = hist.length; } run(v); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (hi > 0) input.value = hist[--hi]; } else if (e.key === 'ArrowDown') { e.preventDefault(); input.value = hi < hist.length - 1 ? hist[++hi] : (hi = hist.length, ''); }
        else if (e.key === 'Tab') { e.preventDefault(); const m = Object.keys(cmds).filter(k => k.startsWith(input.value.toLowerCase())); if (m.length === 1) input.value = m[0] + ' '; } });
      box.addEventListener('click', e => { if (!getSelection().toString() && e.target !== x) input.focus(); });
      print('Welcome. You found the terminal. Type "help" to see what it can do.', 't-dim');
    };
    function close() { if (!box || box.hidden) return; box.hidden = true; back?.focus?.(); }
    const open = () => { if (!box) build(); if (!box.hidden) return; back = document.activeElement; box.hidden = false; input.focus(); };
    addEventListener('keydown', e => { if ((e.key === '`' || e.key === '~') && !e.metaKey && !e.ctrlKey && !(typing(e) && e.target !== input)) { e.preventDefault(); box && !box.hidden ? close() : open(); } else if (e.key === 'Escape' && box && !box.hidden) { e.stopPropagation(); close(); } }, true);
    return { open };
  })();
})();
