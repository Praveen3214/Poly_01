// Vercel serverless function: GET /api/turn
//
// Returns short-lived TURN relay credentials from Cloudflare Realtime so phones
// on mobile data (which often block direct connections) can still connect.
// The long-term key stays on the server. Set these in Vercel, Project Settings,
// Environment Variables:
//   CF_TURN_KEY_ID         the TURN key ID from the Cloudflare dashboard
//   CF_TURN_KEY_API_TOKEN  that key's API token
// Without them this returns an empty list and the game uses direct connections only.

const TTL = 6 * 60 * 60; // credentials last 6 hours

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  // Only hand credentials to pages served from this same site.
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const origin = req.headers.origin || req.headers.referer || '';
  if (origin) {
    let oh = '';
    try { oh = new URL(origin).host; } catch (e) {}
    if (oh !== host) { res.statusCode = 403; res.end(JSON.stringify({ iceServers: [] })); return; }
  }

  const id = process.env.CF_TURN_KEY_ID, token = process.env.CF_TURN_KEY_API_TOKEN;
  if (!id || !token) { res.statusCode = 200; res.end(JSON.stringify({ iceServers: [], turn: false })); return; }

  try {
    const base = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials`;
    const opts = { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL }) };
    let r = await fetch(base + '/generate-ice-servers', opts);
    if (!r.ok) r = await fetch(base + '/generate', opts);
    if (!r.ok) throw new Error('Cloudflare TURN returned ' + r.status);
    const j = await r.json();
    let list = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    // Browsers block port 53, so drop those URLs.
    list = list.map(s => ({ ...s, urls: [].concat(s.urls || []).filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length);
    res.statusCode = 200;
    res.end(JSON.stringify({ iceServers: list, turn: true }));
  } catch (e) {
    console.error('turn:', e && e.message);
    res.statusCode = 200;
    res.end(JSON.stringify({ iceServers: [], turn: false }));
  }
};
