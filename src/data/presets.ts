// Ready-made results of the September 2026 replay (made by scripts/make-presets.mjs, stored in
// public/presets/). One for the whole city and one per group of districts named in the reports,
// each group small enough for the 30 m level.
import { D } from '../sim/presets.ts';

export interface PresetGroup { id: string; name: { en: string; th: string }; note: { en: string; th: string }; districts: number[] }

const n = (en: string, th: string) => ({ en, th });

export const PRESET_GROUPS: PresetGroup[] = [
  { id: 'sept2026-city', name: n('Whole city · 180 m', 'ทั้งเมือง · 180 ม.'), note: n('All 50 districts on 180 m cells.', 'ทั้ง 50 เขต ช่องละ 180 ม.'), districts: [] },
  { id: 'sept2026-east', name: n('Min Buri, Saphan Sung, Khan Na Yao, Bueng Kum · 30 m', 'มีนบุรี สะพานสูง คันนายาว บึงกุ่ม · 30 ม.'), note: n('Hardest hit: nearly 300 mm of rain.', 'หนักที่สุด ฝนเกือบ 300 มม.'), districts: [D.MinBuri, D.SaphanSung, D.KhanNaYao, D.BuengKum] },
  { id: 'sept2026-khlongsamwa', name: n('Khlong Sam Wa · 30 m', 'คลองสามวา · 30 ม.'), note: n('Severe flooding reported on 26–27 Sept.', 'รายงานน้ำท่วมรุนแรง 26–27 ก.ย.'), districts: [D.KhlongSamWa] },
  { id: 'sept2026-nongchok', name: n('Nong Chok · 30 m', 'หนองจอก · 30 ม.'), note: n('One of the first disaster areas (25 Sept).', 'หนึ่งในพื้นที่ประสบภัยแรก (25 ก.ย.)'), districts: [D.NongChok] },
  { id: 'sept2026-latkrabang', name: n('Lat Krabang · 30 m', 'ลาดกระบัง · 30 ม.'), note: n('Flooded streets on 26 Sept.', 'ถนนน้ำท่วม 26 ก.ย.'), districts: [D.LatKrabang] },
  { id: 'sept2026-prawet', name: n('Prawet, Suan Luang · 30 m', 'ประเวศ สวนหลวง · 30 ม.'), note: n('Suan Luang declared a disaster area on 25 Sept; On Nut Rd flooded.', 'สวนหลวงประกาศเป็นพื้นที่ประสบภัย 25 ก.ย. ถนนอ่อนนุชน้ำท่วม'), districts: [D.Prawet, D.SuanLuang] },
  { id: 'sept2026-central', name: n('Chatuchak, Lat Phrao, Bang Kapi, Wang Thonglang, Huai Khwang, Din Daeng · 30 m', 'จตุจักร ลาดพร้าว บางกะปิ วังทองหลาง ห้วยขวาง ดินแดง · 30 ม.'), note: n('Lat Phrao Rd towards Bang Kapi flooded.', 'ถนนลาดพร้าวช่วงไปบางกะปิน้ำท่วม'), districts: [D.Chatuchak, D.LatPhrao, D.BangKapi, D.WangThonglang, D.HuaiKhwang, D.DinDaeng] },
  { id: 'sept2026-north', name: n('Sai Mai, Don Mueang, Lak Si, Bang Khen · 30 m', 'สายไหม ดอนเมือง หลักสี่ บางเขน · 30 ม.'), note: n('Northern districts, flooded streets 26–27 Sept.', 'เขตตอนเหนือ ถนนน้ำท่วม 26–27 ก.ย.'), districts: [D.SaiMai, D.DonMueang, D.LakSi, D.BangKhen] },
  { id: 'sept2026-core', name: n('Ratchathewi, Vadhana, Phra Khanong, Bang Na · 30 m', 'ราชเทวี วัฒนา พระโขนง บางนา · 30 ม.'), note: n('Inner city: some roads under water.', 'ชั้นใน ถนนบางสายมีน้ำท่วม'), districts: [D.Ratchathewi, D.Vadhana, D.PhraKhanong, D.BangNa] },
];
