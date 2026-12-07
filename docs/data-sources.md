# Data sources, fields and gaps

This page lists the data the Bangkok Flood Simulator uses, where it comes from, what each part adds to the
analysis and what is still missing. It was checked on 6 December 2026. "Live" layers are read by the
browser straight from the publisher each time they are switched on; nothing from them is copied into this
repository.

Everything shown in the app carries a tag that says what kind of number it is:

| Tag | Meaning |
|---|---|
| **measured** | Reported or measured by the source (a gauge reading, a pump's rated capacity, a pond's design volume). |
| **worked out** | Calculated here from source data (pipe length per km², rough full-pipe capacity, pond volume as mm over a district). |
| **model** | An input or result of the simulation, not a measurement. |

No score in the app is a flood probability. Counts of reports and risk points show where flooding was
noticed, not how likely it is.

## 1. What the project already had (before this change)

| Layer | File | Records | Source | Coordinates |
|---|---|---|---|---|
| Bangkok districts | `public/sim/districts.geojson` | 50 polygons | ArcGIS Online "2011 Flooding Extents and Bangkok" | WGS84 |
| Canals and rivers | `public/sim/canals.geojson` | 4,778 lines | OpenStreetMap | WGS84 |
| Pumping stations (model) | `public/sim/pumps.geojson` | 21 points; 16 BMA main stations with capacity | data.go.th `pump_sta` + OSM | WGS84 |
| Gates | `public/sim/gates.geojson` | 54 points | OpenStreetMap | WGS84 |
| BMA flood-risk points | `public/sim/risk_points.geojson` | 737 points (name, district, problem, fix status) | ArcGIS Online public layer | WGS84 |
| Subdistrict flood history | `public/sim/subdistrict_risk.geojson` | 154 points (score, GISTDA flooded years) | ArcGIS Online public layer | WGS84 |
| 2011 flood extent | `public/sim/flood2011.geojson` | 365 polygons by date | MODIS via ArcGIS Online | WGS84 |
| Ground | `public/sim/terrain.bin` | 30 m grid | Copernicus GLO-30 DEM | WGS84 grid |
| Sept 2026 event | `src/data/sept2026.ts` | 0–3 severity per district per day | news reports (simplified) | – |

These stay as they were. The new layers below are optional and switched on from **Layers**.

## 2. New layers

### Bangkok: official BMA data (BMA GIS server, ArcGIS REST)

Service roots (UTM zone 47N, EPSG:32647, requested as WGS84):

- Drainage: `https://cpudgiapp.bangkok.go.th/arcgis/rest/services/Thematic/Drainage/MapServer`
- Monitoring: `https://cpudgiapp.bangkok.go.th/arcgis/rest/services/Thematic/MornitorSystem/MapServer`
- GI thematic map: `https://cpudgiportal.bangkok.go.th/arcgis/rest/services/GI_Platform/แผนที่ภูมิศาสตร์ตามด้าน/MapServer`
- Monkey cheeks: `https://cpudgiportal.bangkok.go.th/arcgis/rest/services/Hosted/แก้มลิง/FeatureServer/0`
- Traffy flood reports: `https://cpudgiportal.bangkok.go.th/arcgis/rest/services/Hosted/flood69/FeatureServer/0`

| App layer | Service layer | Records | Fields used | What it adds |
|---|---|---|---|---|
| Pumping stations (capacity) | Drainage/7 water-control buildings | 273 (pumps and gates) | `ชื่ออาคารบังคับน้ำ`, `ชนิด`, `กลุ่มงาน`, `POWER` (m³/s) | Rated capacity per station |
| | GI/66 pumping stations and pump wells | 119 | `NAME`, `TYPE` (1 station, 2 well), `POWER` (text, e.g. "ขนาด 4.0 ลบ.ม./วินาที"), area | Capacity for small stations and wells |
| | Drainage/0 RID pumping stations | 91 | `PUMP_NAME`, `PUMP_TYPE`, `PRJ_NAME`, `STREAM` | Royal Irrigation Department stations in and around Bangkok (no capacity) |
| Floodgates | Drainage/1 BMA gates | 77 | `NAME`, `LOCATION`, `NO_GATE`, `SIZE_` | Gate openings |
| | Drainage/2 RID gates | 377 | `NAME`, `TYPEFULL`, `SUBDISTRICT`, `DISTRICT`, `PROVINCE` | Gates on the irrigation network beyond Bangkok |
| Retention ponds, monkey cheeks, tanks | Hosted/แก้มลิง | 30 | `name_th`, `volume`, `district`, `owner`, `operate` | Storage capacity |
| | GI/65 retention ponds | 21 | `MAS_NAME`, `VOLUME`, `SOLVE_AREA` (area it serves), `AGENCIES` | Which area a pond takes water from |
| | Drainage/8 underground tanks | 4 | `NAME`, `WIDTH`, `LENGTH`, `DEPTH`, `VOLUME` | Water banks under roads |
| Drainage tunnels, flood walls | GI/67 tunnels | 13 | `NAME`, `DIAMETER`, `LENGHT` (km), `STATUS`, `REMARK` | Which tunnels exist and which are not open yet |
| | Drainage/10 flood walls | 9 | `NAME` | Protection lines |
| Canals (BMA register) | Drainage/6 | 3,496 | `KHONG_NAME`, `WIDTH_M`, `DEEP_M`, `LENGTH_M` | Official canal names; width and depth where filled in (often blank) |
| Drain pipes | Drainage/5 | 81,574 | `DIMENSION` (m), `DIM_TYPE`, `PIPE_TYPE`, `LENGTH`, `F_EL_BOTT`/`T_EL_BOTT` (pipe bottom), `F_EL_GRND`, `OWNER`, `YEAR`, `DISTRICT_I` | Pipe sizes and slopes; drainage coverage per district |
| Rain, canal and road-flood gauges | MornitorSystem/0–3 | 130 rain, 30 flow, 102 road, 255 canal level | `CODE`, `NAME`, `KHET`, `LATITUDE`, `LONGTITUDE` | Where BMA measures (readings: see section 3) |
| Flood weak points | GI/68 | 127 lines | `KHET_NAME`, `AREA_NAME1/2`, `LOW_CM`, `HIGHT_CM`, `CONTRAINMM`, `LONG_AREAM` | Known weak streets, with depth and trigger rain where given |
| | Drainage/4 FloodRisk | 57 lines | `TYPE`, `LOCATION`, `DISTRICT` | Watch points |
| Flood reports since 25 Sep 2026 (Traffy) | Hosted/flood69 | 22,082 points | `district_c`, `district_n`, `date_d`, `category`, `description` | Where people reported flooding in and after the Sept 2026 event (heat map) |
| Districts by flood reports per km² | the same, counted per district on the server | 50 districts | – | Past flooding by district; an independent check of the simulation |

Also found on the BMA portal and not added yet: drainage projects (GI/17, 88 lines, with plan codes),
`FloodProblemBma`, flood lessons 2022–2023 (`ถอดบทเรียน_2565/2566`), daily district flood reports
(`Hosted/FloodDistrictDaily`), and pipe dredging 2022. The `bmagis.bangkok.go.th` server (main and
side-road flood-risk points) did not answer from Thailand or abroad during testing.

### Thailand: live and open data

| App layer | Source | Records | Fields used | What it adds |
|---|---|---|---|---|
| River and canal water levels (live) | ThaiWater API `https://api-v3.thaiwater.net/api/v1/thaiwater30/provinces/waterlevel` (HII, RID, EGAT and others) | ~812 stations, 77 provinces | `waterlevel_msl`, `waterlevel_msl_previous`, `storage_percent` (share of bank height), `situation_level`, `diff_wl_bank`, station `min_bank`, `ground_level`, lat/long, river, basin, province/amphoe/tambon, time | How full each river is now; trend; whether drains that empty into it can still drain |
| Rain, last 24 h (live) | ThaiWater `public/rain_24h` | ~4,985 gauges (TMD, RID, HII, DWR, DDPM, EGAT, FOP, 125 BMA) | `rain_24h`, time, station, agency, province | Where it is raining; feeds "measured rain" in the simulation |
| Rivers and canals (OpenStreetMap) | Esri OSM Asia waterways `https://services-ap1.arcgis.com/iA7fZQOnjY9D67Zx/arcgis/rest/services/OSM_AS_Waterways/FeatureServer/0` | 88,386 lines in Thailand | `name`, `name_en`, `waterway`, `width`, `intermittent` | Water bodies across Thailand (rivers always, canals when zoomed in) |
| All pumping stations in Thailand (open data) | `/api/thailand-pumps` (this site, `api/thailand-pumps.js` + `scripts/thailand-pumps.mjs`): official lists from 21 datasets in 20 provincial Government Data Catalogs, BMA and RID stations from the BMA GIS server, OpenStreetMap (Overpass); places from OCHA COD-AB subdistricts | ~1,240 official stations in 27 provinces + OSM | name, type, operator, subdistrict/district/province, coordinates where given, pumping rate, pumps, pump size, motor kW, area served (rai), households, water source, year built, cost, hand-over to local government, and every original field | See section 2a |
| Flood recurrence (optional) | GISTDA API gateway, `gi-service/v1.1/disasters/flood-recurrence` via `/api/flood-history` | point query | subdistrict, district, province, total, `{year, freq}` 2011–2023 | Years flooded at any clicked point; needs a free key in `GISTDA_API_KEY` (server only) |
| Typical rain pattern | ThaiWater `public/rain_yearly` (2025 totals, 120 BMA and HII gauges after removing broken ones) | 120 points, stored in `src/data/rain-pattern.ts` | yearly total | Where it rained more in 2025, used to shape the ready-made storms |

Rain classes follow the Thai Meteorological Department's daily rain criteria (07:00–07:00): light
0.1–10.0 mm, moderate 10.1–35.0 mm, heavy 35.1–90.0 mm, very heavy 90.1 mm and over.

## 2a. Pumping stations across Thailand

There is no open national register of pumping stations. The Royal Irrigation Department (RID) does not
publish its stations as open data, and its GIS server (`gis.rid.go.th`) has a certificate browsers do not
trust. The app therefore combines every official list it could find:

| Province | Dataset (data.go.th name) | What it gives | Map position |
|---|---|---|---|
| Lampang | `lp69_fd0023` | 95 stations: name, subdistrict, village no. | subdistrict centre |
| Samut Sakhon | `skn_rid7` | 28 RID structures (gates with pumps, pumping stations) | exact |
| Si Sa Ket | `electric-pumping-station` | 19 electric stations: pumping rate (m³/s), area (rai), river bank | subdistrict centre |
| Maha Sarakham | `msk44_07` + `mhk44_08` | 102 electric stations: year built, operator; area served joined from the second dataset | subdistrict centre |
| Khon Kaen | `dataset_21_552` | 138 stations: local operator, motor kW, households, people, irrigated area | subdistrict centre |
| Chumphon | `dataset_40_364` | 3 stations | subdistrict centre |
| Saraburi | `pump-station` | 15 stations: water source, handed over to local government | subdistrict centre |
| Nakhon Ratchasima | `canal2` | 77 electric stations: river, bank, UTM coordinates | exact (3 at subdistrict centre: coordinates did not match) |
| Phetchaburi | `dataset_67_05` | 12 electric stations: operator, river basin | exact |
| Nan | `dataset_60_131` | number of stations per subdistrict | count only |
| Nong Bua Lamphu | `dataset_02_18` | 63 electric stations: year built, motor kW, households, irrigated area, operator, basin | mostly subdistrict centre: most coordinates in the file are not in the named subdistrict |
| Phrae | `phrae_043` | 48 electric stations: MGRS grid reference, area, cost, years built | exact (from MGRS) |
| Nonthaburi | `flowrate` | 60 drainage stations (pumps, rate) and 23 mobile pump points | province centre (no place given) |
| Nakhon Phanom | `wf_data2_1_1` | 8 town drainage pump points with pump size | subdistrict centre |
| Roi Et | `data_c6` | 3 large electric stations with area per subdistrict | subdistrict centre |
| Amnat Charoen | `my-dopa` | number of stations, area and households per district | count only |
| Sukhothai | `skt66_02_4003` | number of stations per district | count only |
| Phetchabun | `dataset_69_052` | 24 electric stations (shapefile) | exact |
| Chumphon (flood season) | `dataset_40_355` | 20 places where RID put pumps (size) or water pushers at flood-risk spots in 2026 | exact |
| Ubon Ratchathani | `2-2569-81` | RID mobile pumps kept at the Ubon irrigation project: 11 pumps, sizes | exact (UTM 48) |
| Sakon Nakhon | `snk_skc_67_add1` | city wastewater and rainwater pump stations and mobile pumps: pumps, kW, m³/h | district centre (place names only) |
| Bangkok | BMA GIS Drainage/7, GI/66, Drainage/0 | 218 BMA drainage stations with capacity, 88 RID stations in and around Bangkok | exact |

Places come from the OCHA common operational dataset of Thai administrative boundaries (HDX `cod-ab-tha`,
7,425 subdistricts with Thai names and centres). Stations given only by name are drawn hollow at the
centre of their subdistrict (or district/province), spread slightly so each can be clicked; stations
given only as a number are drawn as squares with the number. Coordinates that land more than 25 km from
the named subdistrict are treated as errors. OpenStreetMap stations within 200 m of an official station
are dropped as duplicates.

The list is built on request by the site's server in Singapore and cached for a day (an hour if a source
did not answer). `npm run pumps` writes the same data to `public/thailand/pumps.json` for local use.

To make it complete, the missing piece is RID's national list of electric pumping stations
(สถานีสูบน้ำด้วยไฟฟ้า, several thousand, most handed over to local governments), with coordinates.

Checked again on 7 Dec 2026:
- The Department of Water Resources' national list of pump installation points (`dwr_31_02`) is
  still in the catalogue, but its file has been removed from `ckan.dwr.go.th`.
- RID's portal `gis.rid.go.th` serves its certificate without the intermediate certificate
  (Thawte TLS RSA CA G1, from DigiCert). With that public certificate added, the connection
  verifies normally. Its GeoServer (layer `ridbasic:virrproject_all`, all irrigation projects)
  answered 503 for every request, so nothing could be read yet.
- The energy ministry's solar water-pump lists need a login.
- Phitsanulok's drainage-canal pump list (`mapsub`) is a scanned PDF.

### How the flood model uses them (Thailand mode)

The country model (Thailand mode) uses every station in this list that is meant to drain flood water and has
an exact position. That covers drainage stations, mobile units (where an exact position is listed), pumping
gates and the RID's mixed-use buildings in Samut Sakhon.

Each one takes new flood water from the cell it stands in (country cells, and fine-area cells when a fine area
runs). It pumps at its listed rate. Where no rate is listed it uses a typical rate worked out from the listed
ones: the median listed drainage rate (3 m³/s on 7 December 2026) for stations, and the lowest quarter for
mobile units. Both values are shown in the panel.

Irrigation, water-supply and unknown-use stations, and stations with only a subdistrict, district or province
position, stay on the map but do not drain. The pumped water leaves the model; it is not added back to the
river downstream.

## 2b. Roads (OpenStreetMap)

| What | Source | Size | Fields used | Used for |
|---|---|---|---|---|
| Roads in Bangkok's model area | Geofabrik extract of OpenStreetMap for Thailand (`https://download.geofabrik.de/asia/thailand-latest.osm.pbf`), filtered with osmium-tool to `highway=motorway, trunk, primary, secondary, tertiary, unclassified, residential` and their links; © OpenStreetMap contributors (ODbL) | 229,736 road pieces, 24,888 named roads, about 51,000 km of 30 m road pixels (extract of 6 December 2026) | `highway`, `name`, `name:en`, `ref`, `bridge`, `tunnel`, `covered`, `layer`, `embankment` | Roads that hold and steer water, depth on each road, roads cut off |
| Road height | Copernicus GLO-30 along the road (same source as the ground) | 30 m | elevation | How far a road stands above the ground |

How the road height is read, and its limits:
- Only roads wide enough to fill most of a 30 m pixel are measured (motorway, trunk, primary, secondary). Along a narrow soi the pixel shows the houses on both sides: in a first build that measured every road, 65% of residential streets came out at the 0.5 m cap, which is the buildings, not the street. Narrow roads therefore stay at ground level unless OpenStreetMap tags them `embankment=yes` (no such street was found in Bangkok's area).
- A reading more than 4 m above the ground along 8 of 9 pixels of a motorway means the motorway is on a viaduct: Bangkok's expressways are motorways, and not every elevated stretch is tagged `bridge=yes` (a first build left the Chaloem Mahanakhon Expressway at ground level and flooded it). Those stretches are treated as bridges. On other roads such a reading is something over the road (the BTS and MRT viaducts, an expressway, trees) and the road counts as ground level.
- Measured roads: 18% of motorway pixels raised (most of Bangkok's motorways are tagged as bridges), 44% of trunk, 45% of primary and 53% of secondary road pixels, on average about 1 m above the ground. These are readings of a ±1 m elevation model, not surveyed road levels.
- Depth limits for people and cars follow the US National Weather Service ("Turn Around Don't Drown"): 15 cm of moving water can knock an adult over, 30 cm can carry off a small car, 45–60 cm larger vehicles. Still water is less dangerous; the app labels the depth bands only.

## 3. Sources checked that the app cannot read

| Source | Status on 6 Dec 2026 | What the app does instead |
|---|---|---|
| BMA canal flow, `weather.bangkok.go.th/flow` (flow m³/s, velocity, area, level per station) | The data endpoint needs a page token and refuses requests from data centres (HTTP 403); it does not allow other sites to read it | Station locations come from the BMA GIS monitoring layer; cards link to the BMA page |
| BMA monkey cheeks, `monkeycheek.bangkok.go.th` (current level and storage) | Does not allow other sites to read it | Design volumes come from BMA GIS; cards link to the site |
| BMA NOW, `now.bangkok.go.th` | Did not answer from outside Thailand; no public data endpoint found | Linked in the Data tab |
| `data.bangkok.go.th` CSVs (pumping stations and gates, flood-risk points, road-flood statistics, monkey cheeks) | Connection reset from outside Thailand; files are not readable by other sites | The same content is on the BMA GIS server and is used from there. The road-flood statistics (`frd_dds`) are not on the GIS server and are not in the app yet |
| `data.go.th` catalogue | 403 from data centres; readable in a browser in Thailand | Used only to find datasets |
| `pwrc.thaiwater.net` river and boundary files | Not readable by other sites | Rivers come from OpenStreetMap instead |
| Gemini conversation linked by the user | Could not be opened from here | – |
| Nationwide official pumping-station register | Not found. RID's GIS server is missing an intermediate certificate and its GeoServer answered 503 (7 Dec 2026); energy-ministry solar-pump datasets need a login | 21 provincial lists + BMA/RID + OpenStreetMap combined (section 2a) |

## 4. How each part helps the analysis

- **Historical flooding:** Traffy reports per district (Sept–Nov 2026), BMA risk points, weak points,
  2011 extent and GISTDA flooded years per subdistrict. The Data tab ranks districts by these.
- **Drainage capacity:** rated pump capacity per station and per district, pipe length per km² and mean
  diameter per district (server-side statistics on 81,574 pipes), a rough full-pipe capacity per pipe
  from its own slope (Manning's formula, n = 0.013, clean and full: an upper bound, not a flow).
- **Storage:** design volumes of ponds, monkey cheeks and tanks, also as mm of rain over their district.
  Current storage is not open data.
- **Receiving water:** live water level at about 800 stations as a share of bank height. A Chao Phraya
  reading near Bangkok can be used as the simulated river level with one click.
- **Rain:** live 24-hour rain at about 5,000 gauges; ready-made storms by TMD class shaped by 2025 rain.
- **Simulation comparison:** pinned cards keep several places open and show measured values next to the
  simulated depth, timing and cause at the same spot, following the timeline. The Data tab gives the rank
  agreement between simulated flooded share and Traffy reports per km².

## 5. What was done and what comes next

Done in this change (in order of priority):

1. Official BMA pumping stations with capacity, gates, ponds, tunnels, canals, pipes and gauges as layers with cards.
2. Past flooding by district (Traffy reports, risk points, weak points) on the map and in the Data tab.
3. Live water levels and rain across Thailand; OpenStreetMap rivers and pumping stations; zoom to Thailand.
4. Pinned cards comparing measured data with the simulation; measured river level and rain as simulation inputs.
5. Ready-made rain by TMD class (no painting) and rain up to 72 hours in Simple mode.

Next, if wanted:

1. Get a free GISTDA key and set `GISTDA_API_KEY` in Vercel (server only), then redeploy: flood years everywhere in Thailand.
2. Ask BMA's Drainage and Sewerage Department for API access to canal flow, water levels and monkey-cheek storage, or a regular export; the app already has the station locations.
3. Add the road-flood statistics (`data.go.th/dataset/frd_dds`: road flooding records with dates and, where given, depth, duration and rain) as a file downloaded in Thailand.
4. Ask RID (or ONWR) for a national pumping-station table with coordinates and capacity; until then the app combines 21 provincial lists, BMA/RID and OpenStreetMap (section 2a).
5. Use BMA pipe sizes and pump capacities per district inside the model instead of the current typical values.

## 6. Validation and its limits

- The model was tuned against news-based severity for September 2026 (`scripts/calibrate.mjs`). The
  Traffy reports are a separate source for the same event, so they are a fairer check than the news
  scale, but they are not fully independent of the same storm, and report counts follow population and
  phone use.
- Older events (2011 extent, BMA risk points, GISTDA flooded years) can be compared on the map, but the
  model has no rain or river data for those events yet.
- A good place to look for where the model does poorly is districts with many reports per km² and a low
  simulated share (and the reverse): open them as pinned cards and compare.

## 7. Limitations

- The simulation covers Bangkok only. Running it elsewhere in Thailand would need a 30 m ground model of
  that area, its drainage network (pipes, pumps, gates, canals with sizes) and river boundary levels; the
  same engine could then run per city, but the data does not exist in open form outside Bangkok.
- This is not a hydraulic model of the pipe network. A pipe-network model (for example EPA SWMM, MIKE
  URBAN+ or InfoWorks ICM) would need pipe connectivity, manholes, inlet capacity, pump operating rules,
  gate operations and measured canal levels, and calibration against measured flows.
- Rated pump capacity is not actual pumping; whether pumps run, and how many, is not published.
- The free ground model is roughly ±1 m in built-up areas; water-level datums (m MSL) are compatible, but
  small differences matter in a city 0–2 m above sea level.
- One year of annual rain (2025) gives "where it rained more that year", not a long-term normal.
- OpenStreetMap is volunteer data: rivers are well covered, pumping stations are not.
- Live layers depend on the publishers' servers being up and allowing access.
