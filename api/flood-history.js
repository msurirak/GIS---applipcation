// GET /api/flood-history?lat=..&lon=..  GISTDA flood recurrence 2011–2023 at a point in Thailand.
// GET /api/flood-history?check=1          { enabled: true|false }: whether a key is set.
// The free GISTDA key stays on the server: set GISTDA_API_KEY in the Vercel project settings
// (get one at https://api-gateway.gistda.or.th). The flood years do not change, so the CDN keeps answers for a month.
const GISTDA = 'https://api-gateway.gistda.or.th/api/2.0/resources/gi-service/v1.1/disasters/flood-recurrence';

export default async function handler(req, res) {
  const key = String(process.env.GISTDA_API_KEY || '').trim();
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.query.check !== undefined) {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
    return res.status(200).json({ enabled: key.length > 10 });
  }
  if (key.length <= 10) {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
    return res.status(501).json({ error: 'GISTDA_API_KEY is not set on the server' });
  }
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  if (!(lat > 4 && lat < 22 && lon > 96 && lon < 107)) return res.status(400).json({ error: 'lat and lon must be a point in Thailand' });
  try {
    const r = await fetch(`${GISTDA}?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&api_key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`GISTDA answered ${r.status}`);
    const j = await r.json();
    const list = Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : j && typeof j === 'object' ? [j] : [];
    const places = list.map((o) => ({
      subdistrict: o.subdistrict_name ?? undefined, district: o.district_name ?? undefined, province: o.province_name ?? undefined,
      total: Number.isFinite(Number(o.total)) ? Number(o.total) : undefined,
      years: (Array.isArray(o.detail) ? o.detail : []).map((d) => ({ year: Number(d.year), freq: Number(d.freq) || 0 })).filter((d) => d.year > 1900),
    }));
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=2592000');
    return res.status(200).json({ source: 'GISTDA flood recurrence 2011–2023', places });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: String((e && e.message) || e) });
  }
}
