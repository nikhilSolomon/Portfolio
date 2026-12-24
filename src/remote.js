// Content store for the static site: Supabase holds the site content, case studies and contact inbox,
// and the admin page at /admin edits them. Set SUPABASE_URL and SUPABASE_ANON_KEY to turn it on.
// The anon key is public by design; what it may read and write is decided by the rules in supabase/schema.sql.
export const SB = {
  url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''),
  key: process.env.SUPABASE_ANON_KEY || ''
};
export const sbOn = () => !!(SB.url && SB.key);

async function rest(pathAndQuery) {
  const res = await fetch(`${SB.url}/rest/v1/${pathAndQuery}`, { headers: { apikey: SB.key, Authorization: `Bearer ${SB.key}` }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// Returns { site, projects, source } or null when there is nothing to use.
// Order: Supabase, then the snapshot the live site published last time (so a paused or unreachable
// Supabase project never wipes the site back to defaults), then null (local database or built-in defaults).
export async function pullContent(siteUrl) {
  if (!sbOn()) return null;
  try {
    const [rows, projects] = await Promise.all([rest('portfolio_site?id=eq.1&select=data'), rest('portfolio_projects?status=eq.published&select=*&order=sort_order.asc,id.asc')]);
    if (!rows.length) { console.warn('Supabase has no site content yet (open /admin to import it). Using the built-in defaults.'); return null; }
    return { site: rows[0].data || {}, projects, source: 'supabase' };
  } catch (e) {
    console.warn('Supabase could not be read:', e.message);
    try {
      const res = await fetch(`${siteUrl}/content.json`, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(res.status);
      const snap = await res.json();
      if (!snap.site || !Array.isArray(snap.projects)) throw new Error('unexpected shape');
      console.warn('Using the content snapshot from the live site instead.');
      return { ...snap, source: 'live snapshot' };
    } catch (e2) { console.warn('No live snapshot either:', e2.message); return null; }
  }
}
