/* nikhilsolomon.com, the Mac touches: sounds, time-aware status, Mission Control, Notification Centre,
   Time Machine, screensaver and the stickies guestbook. No dependencies; each part can be switched off in the admin. */
(() => {
  const SITE = window.__SITE__ || {}, X = SITE.x || {}, F = X.features || {};
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, preview = self !== top;
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  const actions = window.__macActions = [];   // picked up by Spotlight in extras.js
  const overlayOpen = () => !!$('.mc, .tm, .ss, .nc.in') || $$('.spot, .term').some(n => !n.hidden) || ($('#takeover') && !$('#takeover').hidden);
  const ago = (iso) => { const s = (Date.now() - new Date(iso)) / 1000; if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; const d = s / 86400; return d < 14 ? Math.round(d) + ' d ago' : d < 60 ? Math.round(d / 7) + ' wk ago' : Math.round(d / 30.4) + ' mo ago'; };

  /* ───── the owner's local time, and what that probably means ───── */
  const tz = SITE.timezone || 'UTC', city = (X.location || '').split(',')[0].trim(), first = (SITE.name || '').split(' ')[0];
  const there = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: '2-digit', weekday: 'short', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value])); return { h: +p.hour % 24, day: p.weekday }; };
  const clock = () => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date()).toLowerCase();
  const phase = () => { const { h, day } = there(), weekend = day === 'Sat' || day === 'Sun';
    if (h < 6) return { id: 'night', line: 'Probably asleep, so replies come in the morning.' };
    if (h < 9) return { id: 'dawn', line: 'Early morning here. Coffee first, then replies.' };
    if (h < 18) return weekend ? { id: 'day', line: 'Weekend here, most likely building a side project.' } : { id: 'day', line: 'Working hours here, so replies come in the evening.' };
    if (h < 23) return { id: 'dusk', line: 'Evening here. Side-project hours.' };
    return { id: 'night', line: 'Late here, winding down for the day.' }; };
  const ahead = () => { const f = (zone) => new Date(new Date().toLocaleString('en-US', zone ? { timeZone: zone } : {})); const d = Math.round((f(tz) - f()) / 18e5) / 2;
    return !d ? 'the same time as you' : `${Math.abs(d)} hour${Math.abs(d) === 1 ? '' : 's'} ${d > 0 ? 'ahead of' : 'behind'} you`; };

  /* ───── sound effects, off until switched on. The MixBar demo's Output slider sets their volume. ───── */
  const snd = (() => {
    if (!F.sounds) return { play() {} };
    let ac, on = false, noise; try { on = localStorage.getItem('sounds') === '1'; } catch (e) {}
    const vol = () => { const m = $('input[data-ch="master"]'); return m ? Math.pow(m.value / 100, 1.5) : .6; };
    const tone = (f, dur, type, gain, f2, delay = 0) => { const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * vol(), t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02); };
    const whoosh = () => { if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * .4, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + .28);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16 * vol(), t + .08); g.gain.exponentialRampToValueAtTime(.0001, t + .36); s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + .4); };
    const kinds = { tick: () => tone(1700, .035, 'triangle', .05), pop: () => tone(480, .1, 'sine', .1, 900), chime: () => { tone(880, .3, 'sine', .08); tone(1318, .4, 'sine', .07, 0, .09); }, done: () => { tone(660, .12, 'sine', .08); tone(990, .2, 'sine', .08, 0, .08); }, whoosh };
    const play = (k) => { if (!on) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); kinds[k](); } catch (e) {} };
    const set = (v) => { on = v; try { localStorage.setItem('sounds', v ? '1' : '0'); } catch (e) {} $$('[data-snd]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.snd === '1') === on)); if (on) play('done'); };
    // The switch lives in the Appearance popover; MixBar's popover says what its Output slider now also does.
    const look = $('#pop-look');
    if (look) { const lab = el('div', 'sw-l', 'Sound effects'), seg = el('div', 'seg'); [['0', 'Off'], ['1', 'On']].forEach(([v, t]) => { const b = el('button', '', t); b.dataset.snd = v; b.setAttribute('aria-pressed', (v === '1') === on); b.addEventListener('click', () => set(v === '1')); seg.append(b); }); look.append(lab, seg); }
    const mix = $('input[data-ch="master"]')?.closest('.pop')?.querySelector('.pop-note'); if (mix) mix.append(' Output also sets the volume of this site\'s sound effects, when they are on.');
    document.addEventListener('click', e => { if (e.target.closest('[data-snd]')) return; const t = e.target.closest('[data-pop], button, a, .chip, summary'); if (t) play(t.matches('[data-pop]') ? 'pop' : 'tick'); }, true);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList?.contains('note')) play('chime'); }))).observe(document.body, { childList: true });
    actions.push({ kind: 'Action', title: 'Turn sound effects on or off', sub: 'Soft clicks and chimes, volume set by MixBar', run: () => set(!on), key: 'audio mute sounds' });
    return { play };
  })();

  /* ───── time-aware touches: a tint for the time of day and a line about when a reply is likely ───── */
  if (F.timeAware) {
    const hero = $('.hero'), widget = $('.widget'), small = $('.cf-foot small');
    const sky = hero && el('div', 'sky'); if (sky) { sky.setAttribute('aria-hidden', 'true'); hero.prepend(sky); }
    const row = widget && el('div', 'w-now'), rowT = el('span'), rowL = el('b'); if (row) { row.append(rowT, rowL); (widget.querySelector('.w-last') || {}).before ? widget.querySelector('.w-last').before(row) : widget.append(row); }
    const base = small ? small.textContent : '';
    const paint = () => { const p = phase(); document.documentElement.dataset.phase = p.id;
      if (row) { rowT.textContent = `${clock()}${city ? ' in ' + city : ''}`; rowL.textContent = p.line; }
      if (small) small.textContent = `It is ${clock()} for me${city ? ' in ' + city : ''}. ${base}`; };
    paint(); setInterval(paint, 30000);
  }

  /* ───── Mission Control: every section as a tile ───── */
  const mc = (() => {
    const btns = $$('[data-mc]'), home = $('main#top > .hero');
    if (!F.missionControl || !home) { btns.forEach(b => b.hidden = true); return null; }
    let box, back;
    const close = () => { if (!box) return; const b = box; box = null; b.classList.remove('in'); document.body.style.overflow = ''; setTimeout(() => b.remove(), reduced ? 0 : 260); back?.focus?.({ preventScroll: true }); };
    const open = () => {
      if (box || overlayOpen()) return; back = document.activeElement; snd.play('whoosh');
      box = el('div', 'mc'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Mission Control: pick a section');
      const grid = el('div', 'mc-grid'), vw = document.documentElement.clientWidth, names = Object.fromEntries((X.nav || []).map(n => [n.id, n.label]));
      [home, ...$$('main#top > section[id]')].forEach((sec, i) => {
        const tile = el('button', 'mc-tile'), shot = el('span', 'mc-shot'), copy = sec.cloneNode(true);
        copy.removeAttribute('id'); $$('[id]', copy).forEach(n => n.removeAttribute('id')); $$('.rv', copy).forEach(n => n.classList.add('in')); $$('.hint, .sky', copy).forEach(n => n.remove());
        copy.inert = true; copy.setAttribute('aria-hidden', 'true'); copy.style.width = vw + 'px'; shot.append(copy);
        tile.append(shot, el('span', 'mc-name', i ? names[sec.id] || sec.id : 'Home')); tile.style.setProperty('--i', i);
        tile.addEventListener('click', () => { close(); (i ? sec : document.documentElement).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); });
        grid.append(tile);
      });
      box.append(el('p', 'mc-hint', 'Pick a space · arrow keys to move · Esc to close'), grid); document.body.append(box); document.body.style.overflow = 'hidden';
      $$('.mc-shot', box).forEach(s => { const k = s.clientWidth / vw; s.firstChild.style.transform = `scale(${k})`; s.style.height = Math.round(s.clientWidth * .62) + 'px'; });
      box.addEventListener('click', e => { if (!e.target.closest('.mc-tile')) close(); });
      requestAnimationFrame(() => { box?.classList.add('in'); $('.mc-tile', box)?.focus({ preventScroll: true }); });
    };
    addEventListener('keydown', e => {
      if (e.key === 'F3' || (e.ctrlKey && e.key === 'ArrowUp')) { e.preventDefault(); box ? close() : open(); return; }
      if (!box) return;
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (/^Arrow/.test(e.key)) { e.preventDefault(); const t = $$('.mc-tile', box), i = t.indexOf(document.activeElement), cols = Math.max(1, Math.round(box.querySelector('.mc-grid').clientWidth / t[0].offsetWidth));
        const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowDown' ? i + cols : i - cols; t[Math.max(0, Math.min(t.length - 1, j))].focus(); }
    }, true);
    btns.forEach(b => b.addEventListener('click', () => box ? close() : open()));
    actions.push({ kind: 'Action', title: 'Mission Control', sub: 'See every section at once (F3)', run: open, key: 'overview expose spaces sections' });
    return { open };
  })();

  /* ───── Notification Centre: click the clock ───── */
  const clockEl = $('#clock');
  if (F.notificationCentre && clockEl) {
    let panel, timer;
    const widget = (title, ...kids) => { const w = el('section', 'nc-w'); w.append(el('h3', '', title), ...kids); return w; };
    const build = () => {
      panel = el('aside', 'nc'); panel.id = 'nc'; panel.setAttribute('aria-label', 'Notification Centre');
      const date = el('p', 'nc-date', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));
      const t = el('p', 'nc-big'), tl = el('p', 'nc-sub'), ta = el('p', 'nc-dim');
      const paint = () => { t.textContent = clock(); tl.textContent = phase().line; ta.textContent = `${city || 'There'} is ${ahead()}.`; }; paint(); timer = setInterval(paint, 20000);
      panel.append(date, widget(`${first ? first + '\u2019s' : 'Local'} time${city ? ' · ' + city : ''}`, t, tl, ta));
      if (X.avail) { const a = el('a', 'btn primary', ''); a.href = '/#contact'; a.append(el('span', '', 'Get in touch')); a.addEventListener('click', close); const s = el('p', 'nc-sub'); s.append(el('i', 'dot'), ' ' + X.avail); panel.append(widget('Status', s, a)); }
      if ((X.commits || []).length) { const ul = el('ul', 'nc-list'); X.commits.slice(0, 3).forEach(c => { const li = el('li'), a = el('a'); a.href = c.url; a.target = '_blank'; a.rel = 'noopener'; a.append(el('b', '', c.repo), el('span', '', c.msg), el('time', '', ago(c.date))); li.append(a); ul.append(li); }); panel.append(widget('Latest commits', ul)); }
      if (SITE.sb) { const n = el('p', 'nc-big', '…'), s = el('p', 'nc-dim', 'Counted without cookies.'), w = widget('Today on this site', n, s); w.hidden = true; panel.append(w);
        fetch(SITE.sb.url + '/rest/v1/rpc/portfolio_today', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SITE.sb.key, Authorization: 'Bearer ' + SITE.sb.key }, body: JSON.stringify({ tz }) })
          .then(r => r.ok ? r.json() : null).then(d => { if (!d || d.visitors == null) return; n.textContent = `${d.visitors} visitor${d.visitors === 1 ? '' : 's'}`; s.textContent = `${d.views} page view${d.views === 1 ? '' : 's'} so far today, counted without cookies.`; w.hidden = false; }).catch(() => {}); }
      document.body.append(panel);
    };
    function close() { if (!panel?.classList.contains('in')) return; panel.classList.remove('in'); clockEl.setAttribute('aria-expanded', 'false'); }
    const open = () => { if (!panel) build(); snd.play('pop'); requestAnimationFrame(() => panel.classList.add('in')); clockEl.setAttribute('aria-expanded', 'true'); };
    const toggle = () => panel?.classList.contains('in') ? close() : open();
    clockEl.setAttribute('role', 'button'); clockEl.tabIndex = 0; clockEl.setAttribute('aria-expanded', 'false'); clockEl.setAttribute('aria-controls', 'nc'); clockEl.title = 'Notification Centre'; clockEl.classList.add('is-btn');
    clockEl.addEventListener('click', toggle); clockEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    document.addEventListener('click', e => { if (panel?.classList.contains('in') && !e.target.closest('.nc, #clock')) close(); });
    addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    actions.push({ kind: 'Action', title: 'Notification Centre', sub: 'Local time, status and latest commits', run: open, key: 'widgets clock today' });
  }

  /* ───── Time Machine: scroll back through the years ───── */
  const yearOf = (s) => +(String(s || '').match(/(19|20)\d\d/) || [0])[0];
  const events = [
    ...(X.timeline || []).map(t => ({ y: yearOf(t.when), when: t.when, kind: 'Career', title: t.title, text: t.text, w: 0 })),
    ...(X.projects || []).map(p => ({ y: yearOf(p.y), when: p.y, kind: 'Case study', title: p.t, text: p.s, href: p.h, w: 1 })),
    ...(X.repos || []).filter(r => r.k !== 'repo' && r.c).map(r => ({ y: yearOf(r.c), when: new Date(r.c).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }), kind: r.k === 'game' ? 'FiveM script' : 'Mac app', title: r.n, text: r.d, href: r.u, w: 2 }))
  ].filter(e => e.y).sort((a, b) => b.y - a.y || a.w - b.w);
  if (F.timeMachine && events.length >= 3) {
    let box, at = 0, cards, back, last = 0;
    const years = [...new Set(events.map(e => e.y))];
    const paint = () => { cards.forEach((c, i) => { const d = i - at; c.style.setProperty('--d', Math.max(0, d)); c.style.zIndex = 60 - Math.max(0, d); c.classList.toggle('gone', d < 0); c.classList.toggle('far', d > 5); c.inert = d !== 0; c.setAttribute('aria-hidden', d !== 0); });
      $$('.tm-years button', box).forEach(b => b.setAttribute('aria-current', +b.dataset.y === events[at].y)); $('.tm-at', box).textContent = `${events[at].y} · ${at + 1} of ${events.length}`;
      $('[data-tm="-1"]', box).disabled = at === 0; $('[data-tm="1"]', box).disabled = at === events.length - 1; };
    const move = (n) => { const to = Math.max(0, Math.min(events.length - 1, n)); if (to === at) return; at = to; snd.play('tick'); paint(); };
    const close = () => { if (!box) return; const b = box; box = null; b.classList.remove('in'); document.body.style.overflow = ''; setTimeout(() => b.remove(), reduced ? 0 : 300); back?.focus?.({ preventScroll: true }); };
    const open = () => {
      if (box || overlayOpen()) return; back = document.activeElement; at = 0; snd.play('whoosh');
      box = el('div', 'tm'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Time Machine: career and projects by year');
      const stage = el('div', 'tm-stage');
      cards = events.map(e => { const c = el('article', 'tm-card'); const top = el('div', 'tm-top'); top.append(el('span', 'pill', e.kind), el('span', 'mono', e.when)); c.append(top, el('h3', '', e.title), el('p', '', e.text || ''));
        if (e.href) { const a = el('a', 'lnk', /^https?:/.test(e.href) ? 'Open on GitHub ↗' : 'Read the case study →'); a.href = e.href; if (/^https?:/.test(e.href)) { a.target = '_blank'; a.rel = 'noopener'; } c.append(a); } stage.append(c); return c; });
      const rail = el('div', 'tm-years'); years.forEach(y => { const b = el('button', '', y); b.dataset.y = y; b.addEventListener('click', () => move(events.findIndex(e => e.y === y))); rail.append(b); });
      const ctl = el('div', 'tm-ctl'); [[-1, '↑', 'Newer'], [1, '↓', 'Older']].forEach(([n, t, l]) => { const b = el('button', 'tm-arrow', t); b.dataset.tm = n; b.setAttribute('aria-label', l); b.addEventListener('click', () => move(at + n)); ctl.append(b); });
      const foot = el('div', 'tm-foot'), x = el('button', 'btn', ''); x.append(el('span', '', 'Cancel')); x.addEventListener('click', close); foot.append(x, el('span', 'tm-at'), el('span', 'tm-hint', 'Scroll or use ↑ ↓ to travel'));
      box.append(stage, ctl, rail, foot); document.body.append(box); document.body.style.overflow = 'hidden'; paint();
      box.addEventListener('wheel', e => { e.preventDefault(); const now = Date.now(); if (now - last < 260 || Math.abs(e.deltaY) < 8) return; last = now; move(at + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });
      let ty = null; box.addEventListener('touchstart', e => { ty = e.touches[0].clientY; }, { passive: true }); box.addEventListener('touchend', e => { if (ty == null) return; const d = e.changedTouches[0].clientY - ty; ty = null; if (Math.abs(d) > 40) move(at + (d < 0 ? 1 : -1)); });
      requestAnimationFrame(() => { box?.classList.add('in'); x.focus({ preventScroll: true }); });
    };
    addEventListener('keydown', e => { if (!box) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); move(at + 1); } else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); move(at - 1); } else if (e.key === 'Home') move(0); else if (e.key === 'End') move(events.length - 1); }, true);
    const tl = $('#about .timeline'); if (tl) { const b = el('button', 'btn tm-open', ''); b.append(el('span', '', 'Enter Time Machine')); b.addEventListener('click', open); const li = el('li', 'tm-li'); li.append(b); tl.append(li); }
    actions.push({ kind: 'Action', title: 'Time Machine', sub: 'Travel back through the years', run: open, key: 'timeline history career backup' });
  }

  /* ───── screensaver: a quiet lock screen (clock, date, name, the apps in a dock) after a minute of nothing ───── */
  if (F.screensaver && !reduced && !preview) {
    // How long to wait is set in the admin (Sections & look > Mac touches); kept between 10 seconds and an hour.
    const IDLE = Math.max(10, Math.min(3600, Number(F.screensaverSeconds) || 60)) * 1000; let timer, box, ticker;
    const stop = () => { if (!box) return; clearInterval(ticker); const old = box; box = null; old.classList.add('out'); setTimeout(() => old.remove(), 320); arm(); };
    const start = (force) => {
      if (box || document.hidden || (!force && (overlayOpen() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')))) return arm();
      box = el('div', 'ss'); box.setAttribute('aria-hidden', 'true');
      // Soft colour in the site's accent, moving slowly behind everything.
      const glow = el('div', 'ss-glow'); glow.append(el('i'), el('i'), el('i'));
      // The visitor's own date and time. The am/pm part is set small beside the digits.
      const date = el('p', 'ss-date'), time = el('p', 'ss-time'), digits = el('span'), half = el('small'); time.append(digits, half);
      const tick = () => { const now = new Date(), parts = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).formatToParts(now);
        digits.textContent = parts.filter(x => x.type !== 'dayPeriod').map(x => x.value).join('').trim();
        half.textContent = (parts.find(x => x.type === 'dayPeriod') || {}).value || '';
        date.textContent = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }); }; tick();
      const who = el('p', 'ss-who'); who.append(el('b', '', SITE.name || ''), el('span', '', [X.title, X.location].filter(Boolean).join(' · ')));
      const mid = el('div', 'ss-mid'); mid.append(date, time, who);
      // The apps sit in a dock instead of flying about.
      // One tile per app: its own icon where the repo has one, otherwise its menu bar glyph on an accent tile.
      const things = $$('.bar [data-util]').map(btn => { const name = btn.title || (btn.dataset.pop || '').replace('pop-', '');
        const pic = $('#utilities [data-repo="' + CSS.escape(name) + '"] .app-ic img') || $('img', btn), glyph = $('svg', btn);
        if (pic) { const i = el('img'); i.src = pic.src; i.alt = ''; return i; }
        if (glyph) { const t = el('span', 'ss-tile'); t.append(glyph.cloneNode(true)); return t; }
        return el('b', 'ss-tile', name[0] || ''); }).slice(0, 7);
      const foot = el('div', 'ss-foot');
      if (things.length) { const dock = el('div', 'ss-dock'); things.forEach((n, i) => { const w = el('span', 'ss-i'); w.style.animationDelay = (i * -1.3) + 's'; w.append(n); dock.append(w); }); foot.append(dock); }
      foot.append(el('p', 'ss-hint', matchMedia('(hover: none)').matches ? 'Tap to wake' : 'Move the mouse to wake'));
      box.append(glow, mid, foot); document.body.append(box);
      ticker = setInterval(tick, 1000);
    };
    function arm() { clearTimeout(timer); timer = setTimeout(start, IDLE); }
    let armedAt = 0;
    ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'wheel'].forEach(ev => addEventListener(ev, () => { if (box) { if (Date.now() - armedAt > 600) stop(); return; } arm(); }, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
    arm();
    actions.push({ kind: 'Action', title: 'Start the screensaver', sub: 'It also starts by itself when nothing happens for a while', run: () => setTimeout(() => { armedAt = Date.now(); start(true); }, 250), key: 'idle sleep lock screen clock' });
  }

  /* ───── guestbook: sticky notes, shown once approved in the admin ───── */
  const board = $('#board'), form = $('#noteForm');
  if (board && form) {
    const msg = $('#noteMsg'), empty = $('#boardEmpty'), sb = SITE.sb, btn = form.querySelector('button[type="submit"]');
    const sticky = (n, pending) => { const f = el('figure', 'sticky c-' + (n.color || 'yellow') + (pending ? ' pending' : '')); f.style.setProperty('--r', (((n.id || 7) * 37) % 9 - 4) * .7 + 'deg');
      f.append(el('blockquote', '', n.body), el('figcaption', '', `${n.name || 'Anonymous'} · ${pending ? 'waiting for approval' : ago(n.created_at)}`)); return f; };
    const say = (t, ok) => { msg.textContent = t; msg.className = 'msg ' + (ok ? 'ok' : 'err'); };
    const head = sb && { 'Content-Type': 'application/json', apikey: sb.key, Authorization: 'Bearer ' + sb.key };
    if (!sb) { empty.textContent = 'Notes appear here on the live site.'; btn.disabled = true; }
    else fetch(sb.url + '/rest/v1/portfolio_notes?select=id,name,body,color,created_at&approved=is.true&order=created_at.desc&limit=40', { headers: head })
      .then(r => r.ok ? r.json() : Promise.reject()).then(list => { if (!list.length) { empty.textContent = 'No notes yet. Yours could be the first.'; return; } empty.remove(); board.append(...list.map(n => sticky(n))); })
      .catch(() => { empty.textContent = 'The notes could not be loaded just now.'; });
    form.addEventListener('submit', async e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(form)), body = (d.body || '').trim(), name = (d.name || '').trim().slice(0, 40);
      if (body.length < 3) return say('Write a few words first.');
      if (d.website) return say('Thanks. Your note will appear once it has been approved.', true);   // honeypot
      if (!sb) return;
      btn.disabled = true;
      try { const r = await fetch(sb.url + '/rest/v1/portfolio_notes', { method: 'POST', headers: { ...head, Prefer: 'return=minimal' }, body: JSON.stringify({ name, body: body.slice(0, 180), color: d.color || 'yellow' }) });
        if (!r.ok) throw new Error(r.status);
        empty?.remove(); board.prepend(sticky({ name, body, color: d.color, id: Date.now() % 97 }, true)); form.reset(); snd.play('done'); say('Thanks. Your note will appear for everyone once it has been approved.', true);
      } catch (err) { say('That did not stick. Please try again in a little while.'); } finally { btn.disabled = false; }
    });
    const count = $('#noteCount'), ta = form.querySelector('textarea'); ta?.addEventListener('input', () => { if (count) count.textContent = 180 - ta.value.length; });
  }
})();
