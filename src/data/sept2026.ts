// Simplified reconstruction of the 24-28 September 2026 Bangkok rain flood, built from news reports
// (Nation Thailand, Bangkok Post, Khaosod English, Al Jazeera). Severity levels per district are an
// approximation for side-by-side comparison, not an official dataset.
import { D } from '../sim/presets.ts';

export const EVENT_START = Date.UTC(2026, 8, 24, 9, 0); // 24 Sept 2026, 16:00 Bangkok time (UTC+7)

export interface EventDay {
  at: number; // hours after EVENT_START when this picture applies
  date: { en: string; th: string };
  note: { en: string; th: string };
  severity: Record<number, 1 | 2 | 3>; // 1 some roads wet, 2 flooded streets, 3 severe / disaster area
}

const S = (ids: number[], v: 1 | 2 | 3) => Object.fromEntries(ids.map((i) => [i, v])) as Record<number, 1 | 2 | 3>;

export const EVENT_DAYS: EventDay[] = [
  {
    at: 0,
    date: { en: 'Thu 24 Sept, evening', th: 'พฤ. 24 ก.ย. ช่วงเย็น' },
    note: { en: 'Heavy rain starts in the afternoon; roads begin to flood in the east and north.', th: 'ฝนตกหนักตั้งแต่ช่วงบ่าย ถนนฝั่งตะวันออกและเหนือเริ่มมีน้ำท่วมขัง' },
    severity: { ...S([D.LatPhrao, D.BangKapi, D.BangKhen, D.MinBuri, D.KhlongSamWa], 1) },
  },
  {
    at: 15,
    date: { en: 'Fri 25 Sept', th: 'ศ. 25 ก.ย.' },
    note: { en: 'Nong Chok, Suan Luang and Khan Na Yao declared flood disaster areas. Up to 210 mm in 24 hours.', th: 'ประกาศเขตหนองจอก สวนหลวง คันนายาว เป็นพื้นที่ประสบภัย ฝนสะสมสูงสุด 210 มม. ใน 24 ชม.' },
    severity: {
      ...S([D.LatPhrao, D.WangThonglang, D.BangKhen, D.SaiMai, D.DonMueang, D.LakSi, D.Chatuchak, D.HuaiKhwang, D.LatKrabang], 1),
      ...S([D.MinBuri, D.KhlongSamWa, D.SaphanSung, D.BangKapi, D.Prawet, D.BuengKum], 2),
      ...S([D.NongChok, D.SuanLuang, D.KhanNaYao], 3),
    },
  },
  {
    at: 39,
    date: { en: 'Sat 26 Sept', th: 'ส. 26 ก.ย.' },
    note: { en: 'Nearly 300 mm in Min Buri, Khlong Sam Wa and Saphan Sung. All 50 districts declared disaster areas; ~52,000 households affected.', th: 'ฝนเกือบ 300 มม. ที่มีนบุรี คลองสามวา สะพานสูง ประกาศพื้นที่ประสบภัยทั้ง 50 เขต ได้รับผลกระทบราว 52,000 ครัวเรือน' },
    severity: {
      ...S([D.SaiMai, D.DonMueang, D.LakSi, D.Chatuchak, D.HuaiKhwang, D.DinDaeng, D.Ratchathewi, D.Vadhana, D.PhraKhanong, D.BangNa], 1),
      ...S([D.LatKrabang, D.Prawet, D.BuengKum, D.LatPhrao, D.WangThonglang, D.BangKhen], 2),
      ...S([D.MinBuri, D.KhlongSamWa, D.SaphanSung, D.NongChok, D.SuanLuang, D.KhanNaYao, D.BangKapi], 3),
    },
  },
  {
    at: 63,
    date: { en: 'Sun 27 Sept', th: 'อา. 27 ก.ย.' },
    note: { en: 'BMA lists 31 flooded roads (25 at 20 cm or more), incl. Lat Phrao Rd towards Bang Kapi and On Nut Rd.', th: 'กทม. แจ้งถนนน้ำท่วม 31 สาย (25 สายลึก 20 ซม. ขึ้นไป) รวมถนนลาดพร้าวช่วงไปบางกะปิและถนนอ่อนนุช' },
    severity: {
      ...S([D.Prawet, D.LatKrabang, D.BuengKum, D.Ratchathewi, D.HuaiKhwang, D.WangThonglang], 1),
      ...S([D.BangKapi, D.LatPhrao, D.SuanLuang, D.KhanNaYao, D.BangKhen, D.SaiMai], 2),
      ...S([D.MinBuri, D.KhlongSamWa, D.NongChok, D.SaphanSung], 3),
    },
  },
  {
    at: 87,
    date: { en: 'Mon 28 Sept', th: 'จ. 28 ก.ย.' },
    note: { en: 'Rain eases; nine main roads still flooded and five canals critical. BMA expects 2-3 dry days to drain.', th: 'ฝนเบาลง ยังมีถนนสายหลักท่วม 9 สาย คลอง 5 สายอยู่ในระดับวิกฤต คาดใช้เวลาระบาย 2-3 วัน' },
    severity: {
      ...S([D.LatPhrao, D.BangKapi, D.Ratchathewi, D.SaphanSung, D.KhanNaYao, D.SuanLuang], 1),
      ...S([D.MinBuri, D.KhlongSamWa, D.NongChok], 2),
    },
  },
];

// Named roads from the reports, placed approximately along each road.
export const EVENT_ROADS = [
  { en: 'Lat Phrao Rd (Big C to Bang Kapi)', th: 'ถนนลาดพร้าว (บิ๊กซีถึงบางกะปิ)', path: [[100.596, 13.800], [100.610, 13.788], [100.628, 13.772], [100.640, 13.766]] },
  { en: 'Phetchaburi Rd', th: 'ถนนเพชรบุรี', path: [[100.540, 13.752], [100.560, 13.749], [100.585, 13.744]] },
  { en: 'On Nut Rd', th: 'ถนนอ่อนนุช', path: [[100.602, 13.706], [100.640, 13.712], [100.676, 13.717]] },
];

export const EVENT_SOURCES = [
  'https://www.nationthailand.com/news/40071516',
  'https://www.nationthailand.com/news/general/40071550',
  'https://aljazeera.com/news/2026/9/26/disaster-zone-declared-across-bangkok-as-heavy-rain-triggers-flooding',
  'https://www.nationthailand.com/thailand/bangkok/40071497',
];

export function eventDayAt(hours: number): EventDay {
  let d = EVENT_DAYS[0];
  for (const e of EVENT_DAYS) if (hours >= e.at) d = e;
  return d;
}
