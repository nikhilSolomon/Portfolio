/* nikhilsolomon.com — menu bar, utility demos, live GitHub sync, contact form. No dependencies. */
(() => {
  const SITE = window.__SITE__ || {};
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* analytics: page views and a few clicks. No cookies, no IP addresses, no personal data.
     On the static site rows go to Supabase (read only by the admin); under the Express server, to /api/event. */
  const visitorToday = () => { const day = new Date().toISOString().slice(0, 10); try { const v = JSON.parse(localStorage.getItem('pv') || 'null');
      if (v && v.d === day) return v.id; const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('pv', JSON.stringify({ d: day, id })); return id; } catch (e) { return ''; } };
  const country = async () => { try { const c = sessionStorage.getItem('pc'); if (c !== null) return c;
      const t = await fetch('/cdn-cgi/trace', { signal: AbortSignal.timeout(1500) }).then(r => r.ok ? r.text() : ''); const loc = (t.match(/^loc=([A-Z]{2})$/m) || [])[1] || '';
      sessionStorage.setItem('pc', loc); return loc; } catch (e) { return ''; } };
  const quiet = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || navigator.webdriver || /bot|crawl|spider|headless|lighthouse|preview/i.test(navigator.userAgent);
  const track = async (type, extra = {}) => { try {
    if (!SITE.static) { const body = JSON.stringify({ type, path: location.pathname, ref: document.referrer, ...extra });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/event', new Blob([body], { type: 'application/json' })); else fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }); return; }
    if (!SITE.sb || quiet) return;
    let ref = ''; try { const h = document.referrer && new URL(document.referrer).hostname.replace(/^www\./, ''); if (h && h !== location.hostname.replace(/^www\./, '')) ref = h; } catch (e) {}
    const w = innerWidth, row = { type: type === 'page_view' ? 'view' : 'click', path: location.pathname.slice(0, 200), label: String(extra.label || '').slice(0, 120), ref: ref.slice(0, 120),
      country: await country(), device: w < 640 ? 'phone' : w < 1024 ? 'tablet' : 'desktop', visitor: visitorToday() };
    fetch(SITE.sb.url + '/rest/v1/portfolio_events', { method: 'POST', keepalive: true, headers: { apikey: SITE.sb.key, Authorization: 'Bearer ' + SITE.sb.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(row) }).catch(() => {});
  } catch (e) {} };
  track('page_view');
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-cta]'); if (a) return track('cta_click', { path: a.dataset.cta, label: 'Button: ' + a.dataset.cta });
    const w = e.target.closest('.work a[data-slug]'); if (w) return track('project_open', { path: '/work/' + w.dataset.slug, label: 'Case study: ' + w.dataset.slug });
    const u = e.target.closest('[data-util]'); if (u) return track('demo_open', { label: 'Demo: ' + (u.dataset.util || (u.dataset.pop || '').replace('pop-', '') || 'app') });
    const r = e.target.closest('a[data-repo]'); if (r) return track('repo_open', { label: 'Repo: ' + r.dataset.repo });
    const x = e.target.closest('a[href^="http"]'); if (x && x.hostname !== location.hostname) track('link_out', { label: 'Link: ' + x.hostname.replace(/^www\./, '') });
  });

  /* toast */
  const toast = $('#toast'); let toastT;
  const say = (m) => { if (!toast) return; toast.textContent = m; toast.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('show'), 2200); };

  /* appearance: light or dark, plus an accent palette (like System Settings) */
  const root = document.documentElement;
  const paintLook = () => { $$('[data-set-theme]').forEach(b => b.setAttribute('aria-pressed', b.dataset.setTheme === root.dataset.theme)); $$('[data-set-palette]').forEach(b => { const on = b.dataset.setPalette === root.dataset.palette; b.setAttribute('aria-pressed', on); if (on && $('#palName')) $('#palName').textContent = '· ' + b.title; }); };
  document.addEventListener('click', e => { const b = e.target.closest('[data-set-theme], [data-set-palette]'); if (!b) return;
    const k = b.dataset.setTheme ? 'theme' : 'palette', v = b.dataset.setTheme || b.dataset.setPalette; root.dataset[k] = v; try { localStorage.setItem(k, v); } catch (err) {} paintLook(); });
  paintLook();

  /* menu bar clock, in the site owner's timezone */
  const clock = $('#clock');
  let clockFixed = '', clockTick = () => {};   // the SimBar demo pins the time, the way a status bar override does
  if (clock) {
    const fmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: SITE.timezone || 'UTC' });
    const tick = () => { const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value])); const time = clockFixed || `${p.hour}:${p.minute} ${(p.dayPeriod || '').toUpperCase()}`;
      clock.textContent = innerWidth < 560 ? time : `${p.weekday} ${p.day} ${p.month}  ${time}`; };
    tick(); setInterval(tick, 15000); addEventListener('resize', tick); clockTick = tick;
  }

  /* relative dates */
  const ago = (iso) => { const s = (Date.now() - new Date(iso)) / 1000; if (!isFinite(s)) return '';
    if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago';
    const d = s / 86400; if (d < 14) return Math.round(d) + ' d ago'; if (d < 60) return Math.round(d / 7) + ' wk ago'; if (d < 365) return Math.round(d / 30.4) + ' mo ago';
    const y = d / 365; return (y < 10 ? Math.round(y * 10) / 10 : Math.round(y)) + ' yr ago'; };
  const paintAgo = (root = document) => $$('time[data-ago]', root).forEach(t => { t.textContent = ago(t.dateTime); t.title = new Date(t.dateTime).toLocaleString(); });
  paintAgo(); setInterval(paintAgo, 60000);

  /* popovers that hang off the menu bar */
  let openPop = null;
  const barBtn = (id) => $(`.bar [data-pop="${id}"]`);
  const closePop = () => { if (!openPop) return; openPop.hidden = true; barBtn(openPop.id)?.setAttribute('aria-expanded', 'false'); openPop = null; };
  const showPop = (id) => {
    const pop = document.getElementById(id), btn = barBtn(id); if (!pop) return;
    const same = openPop === pop; closePop(); if (same) return;
    pop.hidden = false; openPop = pop; btn?.setAttribute('aria-expanded', 'true');
    const r = (btn || $('.bar-r')).getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.transformOrigin = `${r.left + r.width / 2 - pop.offsetLeft}px 0`;
    $('#hint')?.classList.add('off');
    (pop.querySelector('input, button, a') || pop).focus({ preventScroll: true });
  };
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-pop]');
    if (t) { e.preventDefault(); const id = t.dataset.pop; showPop(id);
      if (!t.closest('.bar') && !reduced) { const b = barBtn(id); b?.classList.remove('flash'); void b?.offsetWidth; b?.classList.add('flash'); } return; }
    if (openPop && (!e.target.closest('.pop') || e.target.closest('.pop-nav a'))) closePop();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#takeover')?.hidden) endNudge(); else closePop(); } });
  addEventListener('resize', closePop);

  /* point the hand-drawn hint at the first utility icon */
  const hint = $('#hint'), firstUtil = $('.bar [data-util]');
  const placeHint = () => { if (!hint || !firstUtil) return; const r = firstUtil.getBoundingClientRect(); hint.style.left = Math.max(0, r.left + r.width / 2 - 13) + 'px'; };
  if (hint && !firstUtil) hint.hidden = true;
  placeHint(); addEventListener('resize', placeHint);
  addEventListener('scroll', () => hint?.classList.toggle('off', scrollY > 120 || !!openPop), { passive: true });

  /* slider fill + readout */
  const paintRange = (el) => { el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min)) * 100 + '%'); const o = el.parentElement.querySelector('output'); if (o) o.textContent = el.value; };
  $$('input[type="range"]').forEach(el => { paintRange(el); el.addEventListener('input', () => paintRange(el)); });

  /* BrightBar: brightness and contrast for the page itself */
  const bbB = $('#bbB'), bbC = $('#bbC'), desk = $('#desk');
  if (bbB && bbC && desk) {
    const apply = () => { const b = +bbB.value, c = +bbC.value, changed = b !== 100 || c !== 100;
      desk.style.filter = changed ? `brightness(${b / 100}) contrast(${c / 100})` : ''; barBtn(bbB.closest('.pop').id)?.classList.toggle('changed', changed); };
    bbB.addEventListener('input', apply); bbC.addEventListener('input', apply);
    $('#bbReset')?.addEventListener('click', () => { bbB.value = bbC.value = 100; paintRange(bbB); paintRange(bbC); apply(); });
  }

  /* MixBar: a tiny synth loop where every instrument has its own volume */
  const mxPlay = $('#mxPlay');
  if (mxPlay) {
    const pop = mxPlay.closest('.pop'), state = $('#mxState'), sliders = $$('input[data-ch]', pop);
    let ac, bus = {}, timer, step = 0, next = 0, noise;
    const level = (el) => Math.pow(el.value / 100, 2);
    const setLevels = () => sliders.forEach(el => bus[el.dataset.ch]?.gain.setTargetAtTime(level(el), ac.currentTime, .02));
    const init = () => {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      bus.master = ac.createGain(); bus.master.connect(ac.destination);
      ['drums', 'bass', 'keys'].forEach(k => { bus[k] = ac.createGain(); bus[k].connect(bus.master); });
      noise = ac.createBuffer(1, ac.sampleRate * .2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      setLevels();
    };
    const tone = (dest, type, f, t, dur, vol, f2) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * .6);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + .02); };
    const hat = (t, vol) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 7000;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .05); s.connect(f).connect(g).connect(bus.drums); s.start(t); s.stop(t + .06); };
    const BASS = [55, 0, 0, 55, 0, 0, 65.4, 0, 43.65, 0, 0, 43.65, 0, 0, 49, 0];                       // A1 . . A1 . . C2 . F1 . . F1 . . G1 .
    const CHORDS = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6]];                              // Am7, Fmaj7
    const schedule = (i, t) => {
      const s = i % 16, bar = Math.floor(i / 16) % 2;
      if (s % 4 === 0 || s === 10) tone(bus.drums, 'sine', 150, t, .26, .9, 42);
      if (s % 2 === 1) hat(t, s % 4 === 3 ? .28 : .14);
      if (s === 4 || s === 12) hat(t, .32);
      const b = BASS[(s + (bar ? 8 : 0)) % 16]; if (b) tone(bus.bass, 'triangle', b * 2, t, .3, .55);
      if (s === 2 || s === 9) CHORDS[bar].forEach((f, n) => tone(bus.keys, 'sine', f * 2, t + n * .012, s === 2 ? .7 : .35, .12));
    };
    const pump = () => { while (next < ac.currentTime + .12) { schedule(step++, next); next += .15; } };
    const stop = () => { clearInterval(timer); timer = null; pop.classList.remove('playing'); state.textContent = 'Paused'; barBtn(pop.id)?.classList.remove('busy'); };
    mxPlay.addEventListener('click', () => {
      if (timer) return stop();
      try { if (!ac) init(); ac.resume(); } catch (e) { state.textContent = 'Audio is not available in this browser'; return; }
      step = 0; next = ac.currentTime + .06; timer = setInterval(pump, 30); pump();
      pop.classList.add('playing'); state.textContent = 'Now playing · 100 bpm'; barBtn(pop.id)?.classList.add('busy');
    });
    sliders.forEach(el => el.addEventListener('input', () => { if (ac) setLevels(); }));
  }

  /* SimBar: this page stands in for the simulator — shake it, pin its clock to 9:41, flip its appearance, read the log */
  const sbShake = $('#sbShake'), sb941 = $('#sb941'), sbLog = $('#sbLog');
  if (sbShake && sb941 && sbLog) {
    const pop = sbShake.closest('.pop'), page = $('#desk');
    const stamp = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const log = (text) => { if (!sbLog.dataset.used) { sbLog.dataset.used = '1'; sbLog.textContent = ''; }
      const row = document.createElement('div'); row.textContent = `${stamp.format(new Date())}  ${text}`; sbLog.append(row);
      while (sbLog.children.length > 4) sbLog.firstChild.remove(); };
    sbShake.addEventListener('click', () => {
      if (page && !reduced) { page.classList.remove('sb-shake'); void page.offsetWidth; page.classList.add('sb-shake'); }
      log(reduced ? 'shake sent (motion is reduced, so nothing moves)' : 'shake sent'); });
    page?.addEventListener('animationend', e => { if (e.target === page) page.classList.remove('sb-shake'); });
    sb941.addEventListener('click', () => {
      const on = sb941.getAttribute('aria-pressed') !== 'true'; sb941.setAttribute('aria-pressed', on);
      clockFixed = on ? '9:41 AM' : ''; clockTick(); barBtn(pop.id)?.classList.toggle('changed', on);
      log(on ? 'status bar override: time 9:41' : 'status bar override cleared'); });
    pop.addEventListener('click', e => { const b = e.target.closest('[data-set-theme]'); if (b) log(`appearance: ${b.dataset.setTheme}`); });
  }

  /* Nudge: a reminder that takes over the whole screen */
  const takeover = $('#takeover'), ndGo = $('#ndGo'), ndText = $('#ndText');
  let ndTimer, ndWhat = '';
  const armNudge = (secs = 5) => {
    const btn = ndGo && barBtn(ndGo.closest('.pop').id), label = ndGo?.querySelector('span'); let left = secs;
    clearInterval(ndTimer); btn?.classList.add('busy'); if (ndGo) ndGo.disabled = true;
    const paint = () => { if (label) label.textContent = `Nudging in ${left}…`; }; paint();
    ndTimer = setInterval(() => { left--; paint(); if (left > 0) return;
      clearInterval(ndTimer); btn?.classList.remove('busy'); if (ndGo) { ndGo.disabled = false; label.textContent = 'Nudge me in 5 seconds'; }
      closePop(); $('#tkText').textContent = ndWhat; takeover.hidden = false; document.body.style.overflow = 'hidden'; $('#tkDone').focus();
    }, 1000);
  };
  function endNudge() { takeover.hidden = true; document.body.style.overflow = ''; }
  ndGo?.addEventListener('click', () => { ndWhat = (ndText.value.trim() || 'email Nikhil').slice(0, 60); closePop(); say('Reminder set. Carry on.'); armNudge(5); });
  ndText?.addEventListener('keydown', e => { if (e.key === 'Enter') ndGo.click(); });
  $('#tkSnooze')?.addEventListener('click', () => { endNudge(); say('Snoozed for 5 seconds'); armNudge(5); });
  $('#tkDone')?.addEventListener('click', () => { endNudge(); if (/nikhil|email|mail|hire/i.test(ndWhat)) $('#contact')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); });

  /* screenshot switcher for the featured game script */
  $$('.thumbs').forEach(t => t.addEventListener('click', e => { const b = e.target.closest('button[data-shot]'); if (!b) return; $('img', t.parentElement).src = b.dataset.shot; $$('button', t).forEach(x => x.setAttribute('aria-pressed', x === b)); }));

  /* repo filters */
  const rows = $('#repoRows'), count = $('#repoCount'); let lang = '';
  const applyFilter = () => { if (!rows) return; let n = 0; $$('.row', rows).forEach(r => { const on = !lang || r.dataset.lang === lang; r.hidden = !on; if (on) n++; }); if (count) count.textContent = n; };
  $('#filters')?.addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; lang = c.dataset.lang; $$('#filters .chip').forEach(x => x.classList.toggle('on', x === c)); applyFilter(); });

  /* live GitHub sync: refresh stars and push dates, and add repos created since the last build */
  const gh = SITE.gh;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const newRow = (r) => {
    const a = el('a', 'row new'); a.href = r.html_url; a.target = '_blank'; a.rel = 'noopener'; a.dataset.repo = r.name; a.dataset.lang = r.language || '';
    const name = el('span', 'r-name', r.name); name.append(el('span', 'pill on', 'new'));
    const l = el('span', 'lang'), dot = el('i'); dot.style.background = gh.colors[r.language] || '#999'; l.append(dot, r.language || '—');
    const t = el('time', 'r-when'); t.dataset.ago = ''; t.dateTime = r.pushed_at;
    const s = el('span', 'r-star', '★ ' + r.stargazers_count); s.dataset.stars = '';
    a.append(name, el('span', 'r-desc', r.description || '—'), l, s, t); return a;
  };
  const applyLive = (list) => {
    const mine = list.filter(r => !r.fork && !r.archived && r.name.toLowerCase() !== gh.user.toLowerCase() && !(gh.hidden || []).includes(r.name));
    mine.forEach(r => {
      const nodes = $$(`[data-repo="${CSS.escape(r.name)}"]`);
      if (!nodes.length && rows) rows.append(newRow(r));
      nodes.forEach(n => { $$('[data-stars]', n).forEach(s => s.textContent = '★ ' + r.stargazers_count); $$('time[data-ago]', n).forEach(t => t.dateTime = r.pushed_at); });
    });
    if (rows) { $$('.row', rows).sort((a, b) => new Date($('time', b).dateTime) - new Date($('time', a).dateTime)).forEach(n => rows.append(n)); applyFilter(); }
    const top = mine.slice().sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))[0], last = $('#wLast');
    if (top && last) { last.href = top.html_url; $('b', last).textContent = top.name; $('time', last).dateTime = top.pushed_at; }
    const set = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
    set('ghStars', mine.reduce((n, r) => n + r.stargazers_count, 0));
    set('winSync', '● live from GitHub'); set('syncPill', 'live');
    $('#winSync')?.classList.add('on'); $('#syncPill')?.classList.add('on'); $('#liveDot')?.classList.add('on');
    paintAgo();
  };
  if (gh && gh.user && ($('[data-repo]') || rows)) (async () => {
    try {
      let list; const key = 'gh:' + gh.user, hit = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (hit && Date.now() - hit.t < 5 * 60000) list = hit.list;
      else {
        const res = await fetch(`https://api.github.com/users/${encodeURIComponent(gh.user)}/repos?per_page=100&sort=pushed`, { headers: { Accept: 'application/vnd.github+json' } });
        if (!res.ok) throw new Error(res.status);
        list = (await res.json()).map(({ name, html_url, description, language, stargazers_count, pushed_at, fork, archived }) => ({ name, html_url, description, language, stargazers_count, pushed_at, fork, archived }));
        try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), list })); } catch (e) {}
      }
      applyLive(list);
    } catch (e) { const n = $('#syncNote'); if (n) n.textContent = 'GitHub did not answer just now, so you are seeing the last built snapshot.'; }
  })();

  /* reveal on scroll */
  const rv = $$('.rv');
  if (rv.length && 'IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    rv.forEach((n, i) => { n.style.transitionDelay = (n.classList.contains('util') ? (i % 3) * 80 : 0) + 'ms'; io.observe(n); });
  } else rv.forEach(n => n.classList.add('in'));

  /* contact */
  $('#mailLink')?.addEventListener('click', e => { const mail = SITE.email; if (navigator.clipboard && mail) { e.preventDefault(); navigator.clipboard.writeText(mail).then(() => say('Email copied')).catch(() => location.href = 'mailto:' + mail); } });
  const cf = $('#contactForm');
  cf?.addEventListener('submit', async e => {
    e.preventDefault(); const msg = $('#cfMsg'), btn = cf.querySelector('button[type="submit"]'), data = Object.fromEntries(new FormData(cf));
    const fail = (m) => { msg.textContent = m; msg.className = 'msg err'; };
    if (!data.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || data.body.trim().length < 10) return fail('Please add your name, a valid email and a message of at least 10 characters.');
    if (data.website) { msg.textContent = 'Thanks, your message is on its way.'; msg.className = 'msg ok'; return; }   // honeypot
    if (SITE.sb) {   // static site with a Supabase inbox; falls back to the email app if that fails
      btn.disabled = true;
      try { const r = await fetch(SITE.sb.url + '/rest/v1/portfolio_messages', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SITE.sb.key, Authorization: 'Bearer ' + SITE.sb.key, Prefer: 'return=minimal' },
          body: JSON.stringify({ name: data.name.trim().slice(0, 120), email: data.email.trim().slice(0, 200), subject: (data.subject || '').trim().slice(0, 200), body: data.body.trim().slice(0, 5000) }) });
        if (r.ok) { msg.textContent = 'Thanks, your message is on its way.'; msg.className = 'msg ok'; cf.reset(); return; }
      } catch (err) {} finally { btn.disabled = false; }
    }
    if (SITE.static) { const subject = data.subject.trim() || `Message from ${data.name.trim()}`;
      location.href = `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(data.body.trim() + '\n\n— ' + data.name.trim() + ' <' + data.email.trim() + '>')}`;
      msg.textContent = 'Opening your email app with the message filled in.'; msg.className = 'msg ok'; return; }
    btn.disabled = true;
    try { const r = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { msg.textContent = 'Thanks, your message is on its way.'; msg.className = 'msg ok'; cf.reset(); } else fail(j.error || 'That did not send. Please try again.');
    } catch (err) { fail('Network problem. Please try again.'); } finally { btn.disabled = false; }
  });
})();
