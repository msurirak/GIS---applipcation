// Where the extra map layers come from. All of them are read straight from the publisher by the
// browser (these services allow other sites to read them); nothing here is copied into the repository.
// See docs/data-sources.md for fields, coverage, update dates and limitations.

const enc = encodeURI;

/** BMA Drainage and Sewerage Department layers on the BMA GIS server (ArcGIS, UTM 47N, served as WGS84). */
export const BMA_DRAIN = 'https://cpudgiapp.bangkok.go.th/arcgis/rest/services/Thematic/Drainage/MapServer';
/** BMA monitoring stations: rain gauges (0), flow (1), road flooding (2), canal water level (3). */
export const BMA_MONITOR = 'https://cpudgiapp.bangkok.go.th/arcgis/rest/services/Thematic/MornitorSystem/MapServer';
/** BMA GI platform thematic map: drainage projects (17), gates (64), retention ponds (65), pumping stations (66), tunnels (67), flood weak points (68). */
export const BMA_GI = enc('https://cpudgiportal.bangkok.go.th/arcgis/rest/services/GI_Platform/แผนที่ภูมิศาสตร์ตามด้าน/MapServer');
/** BMA monkey-cheek (แก้มลิง) retention areas with storage volume. */
export const BMA_KAMLING = enc('https://cpudgiportal.bangkok.go.th/arcgis/rest/services/Hosted/แก้มลิง/FeatureServer/0');
/** Traffy Fondue flood reports collected by BMA from 25 Sep 2026 (the September 2026 event and after). */
export const BMA_TRAFFY = 'https://cpudgiportal.bangkok.go.th/arcgis/rest/services/Hosted/flood69/FeatureServer/0';

/** OpenStreetMap waterways for Asia, published by Esri (rivers, canals, drains, streams). */
export const OSM_WATERWAYS = 'https://services-ap1.arcgis.com/iA7fZQOnjY9D67Zx/arcgis/rest/services/OSM_AS_Waterways/FeatureServer/0';
/** Public Overpass servers, tried in turn, for OpenStreetMap pumping stations across Thailand. */
export const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

/** ThaiWater (Hydro-Informatics Institute) public API: nationwide telemetered water levels and rain. */
export const THAIWATER = 'https://api-v3.thaiwater.net/api/v1/thaiwater30';

/** GISTDA flood recurrence 2011–2023 (needs a free API key: VITE_GISTDA_API_KEY). */
export const GISTDA_RECURRENCE = 'https://api-gateway.gistda.or.th/api/2.0/resources/gi-service/v1.1/disasters/flood-recurrence';

// Pages for people (their data can't be read by other sites, so the app links to them instead)
export const PAGE = {
  bmaFlow: 'https://weather.bangkok.go.th/flow/',
  bmaWeather: 'https://weather.bangkok.go.th/',
  bmaMonkey: 'https://monkeycheek.bangkok.go.th/',
  bmaNow: 'https://now.bangkok.go.th/',
  bmaGis: 'https://cpudgiportal.bangkok.go.th/portal/home/',
  thaiwater: 'https://www.thaiwater.net/',
  provincial: 'https://pwrc.thaiwater.net/wl',
  gistdaKey: 'https://api-gateway.gistda.or.th',
  osm: 'https://www.openstreetmap.org/',
  docs: 'https://github.com/msurirak/GIS---applipcation/blob/main/docs/data-sources.md',
};
