// GET /api/thailand-pumps: every pumping station in Thailand that open data lists (see scripts/thailand-pumps.mjs).
// Runs in Singapore (vercel.json), close to the Thai data servers; the CDN keeps the answer for a day.
import { buildThailandPumps } from '../scripts/thailand-pumps.mjs';

export default async function handler(req, res) {
  try {
    const out = await buildThailandPumps();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    // keep a full answer for a day; if a source was down, try again within the hour
    res.setHeader('Cache-Control', out.complete ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800' : 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).send(JSON.stringify(out));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: String((e && e.message) || e) });
  }
}
