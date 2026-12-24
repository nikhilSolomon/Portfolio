// Résumé: one model built from the content the admin already manages, rendered as a page (views/resume.ejs)
// and as a PDF (below). Nothing here is written by hand, so the résumé never drifts from the site.
import PDFDocument from 'pdfkit';

const EDU = /b\.?\s?tech|m\.?\s?tech|b\.?sc|m\.?sc|bachelor|master|university|college|degree|school|diploma/i;

export function resumeModel({ site, projects, gh }, siteUrl) {
  const timeline = site.timeline || [];
  const games = (gh.games || []).slice(0, 2), apps = gh.utilities || [];
  return {
    name: site.name, title: site.title, location: site.location, email: site.email || '',
    file: `${String(site.name).trim().replace(/\s+/g, '-')}-Resume.pdf`,
    links: [{ label: new URL(siteUrl).hostname, url: siteUrl }, ...(site.socials || []).filter(s => s.url).map(s => ({ label: s.label, url: s.url }))],
    summary: (site.about || []).join(' ') || site.intro || '',
    experience: timeline.filter(t => !EDU.test(t.title)),
    education: timeline.filter(t => EDU.test(t.title)),
    focus: site.what_i_do || [],
    projects: projects.slice(0, 6).map(p => ({ title: p.title, kicker: p.kicker || '', year: p.year || '', summary: p.summary || '', tags: p.tags || [], url: `${siteUrl}/work/${p.slug}/`, path: `/work/${p.slug}/` })),
    skills: site.skill_groups || [],
    side: [...apps.map(r => ({ name: r.name, kind: 'macOS app', text: r.description, url: r.url })), ...games.map(r => ({ name: r.name, kind: 'FiveM script', text: r.description, url: r.url }))].filter(x => x.text)
  };
}

// The built-in PDF fonts cover Latin-1 plus a few typographic marks; anything else is dropped rather than printed as a box.
const clean = (s) => String(s ?? '').replace(/[\u2192\u2197]/g, '').replace(/[^\x09\x0A\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '').trim();

export function resumePdf(model) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 44, bottom: 40, left: 48, right: 48 }, info: { Title: `${model.name} — Résumé`, Author: model.name, Subject: model.title } });
    const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject);
    const W = doc.page.width - 96, X = 48, INK = '#15140F', DIM = '#5E5A4E', ACC = '#C4350F', LINE = '#D9D4C7';
    const room = (h) => { if (doc.y + h > doc.page.height - 40) doc.addPage(); };
    const section = (label) => { room(60); doc.moveDown(0.9); doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ACC).text(clean(label).toUpperCase(), X, doc.y, { characterSpacing: 1.2 });
      doc.moveTo(X, doc.y + 3).lineTo(X + W, doc.y + 3).lineWidth(0.6).strokeColor(LINE).stroke(); doc.moveDown(0.75); };
    const row = (left, right) => { room(40); const y = doc.y; doc.font('Helvetica').fontSize(9).fillColor(DIM).text(clean(right), X, y + 1, { width: W, align: 'right' });
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor(INK).text(clean(left), X, y, { width: W - 120 }); };
    const para = (text, opts = {}) => doc.font('Helvetica').fontSize(9.5).fillColor(opts.color || INK).text(clean(text), X, doc.y, { width: W, lineGap: 2, ...opts });

    doc.font('Helvetica-Bold').fontSize(24).fillColor(INK).text(clean(model.name), X, doc.y);
    doc.font('Helvetica').fontSize(12).fillColor(ACC).text(clean(model.title), { lineGap: 2 });
    doc.moveDown(0.35); doc.fontSize(9).fillColor(DIM);
    const bits = [model.location && { t: model.location }, model.email && { t: model.email, url: 'mailto:' + model.email }, ...model.links.map(l => ({ t: l.label === 'GitHub' || l.label === 'LinkedIn' ? l.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : l.label, url: l.url }))].filter(Boolean);
    // Location and email on one line, links on the next, so a long profile URL is never split across lines.
    const line = (list) => list.forEach((b, i) => doc.text(clean(b.t) + (i < list.length - 1 ? '   |   ' : ''), { continued: i < list.length - 1, link: b.url || null, underline: false }));
    line(bits.filter(b => !/^https?:/.test(b.url || ''))); line(bits.filter(b => /^https?:/.test(b.url || '')));

    if (model.summary) { section('Summary'); para(model.summary); }
    if (model.experience.length) { section('Experience'); model.experience.forEach((e, i) => { if (i) doc.moveDown(0.6); row(e.title, e.when); if (e.text) para(e.text, { color: DIM }); }); }
    if (model.focus.length) { section('What I do'); model.focus.forEach(f => { room(30); doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(clean(f.title) + ':  ', X, doc.y, { width: W, continued: true, lineGap: 2 }).font('Helvetica').fillColor(DIM).text(clean(f.text)); doc.moveDown(0.25); }); }
    if (model.projects.length) { section('Selected work'); model.projects.forEach((p, i) => { if (i) doc.moveDown(0.5); row(p.title, [p.kicker, p.year].filter(Boolean).join('  ·  ')); if (p.summary) para(p.summary, { color: DIM, link: p.url }); if (p.tags.length) doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(DIM).text(clean(p.tags.join(', ')), X, doc.y + 1, { width: W }); }); }
    if (model.skills.length) { section('Skills'); model.skills.forEach(g => { room(24); doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(clean(g.name) + ':  ', X, doc.y, { width: W, continued: true, lineGap: 2 }).font('Helvetica').fillColor(DIM).text(clean((g.items || []).join(', '))); doc.moveDown(0.15); }); }
    if (model.side.length) { section('Open source'); model.side.forEach((s, i) => { if (i) doc.moveDown(0.4); row(s.name, s.kind); para(s.text, { color: DIM, link: s.url }); }); }
    if (model.education.length) { section('Education'); model.education.forEach((e, i) => { if (i) doc.moveDown(0.5); row(e.title, e.when); if (e.text) para(e.text, { color: DIM }); }); }
    doc.end();
  });
}
