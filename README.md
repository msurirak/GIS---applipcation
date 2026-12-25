# Bangkok Flood Simulator

A web app for trying out "what if" flood scenarios in Bangkok. You control where it rains, how hard and for how long. You can also change the drains, pumps, tunnels, clogging and the Chao Phraya level. The app then simulates where water collects, how deep it gets, when it floods and why. A second map beside it shows the real September 2026 flood, simplified, for comparison.

This is a simplified simulation for exploring ideas, not a flood forecast.

## Run it

Requires Node.js 20 or newer to run the app; the check scripts (`npm run test:engine`, `scripts/calibrate.mjs`) load the TypeScript engine directly and need Node.js 22.18 or newer.

```powershell
npm install
npm run dev
```

Then open http://localhost:5173.

To build a version you can host anywhere as static files:

```powershell
npm run build
npm run preview
```

The `dist/` folder is then the whole website.

### Optional: ArcGIS API key

The map uses the ArcGIS Maps SDK for JavaScript with Esri's public gray canvas basemap, which works without a key. If you have an ArcGIS API key with basemap access, put it in `.env`:

```
VITE_ARCGIS_API_KEY=your-key
```

The app then uses Esri's vector basemap styles instead.

## How to use

The header switches between **Simple**, **Pro**, **Engine**, **Terrain** and **Thailand** mode. The **menu** button (top left) has the modes, the real-event view, map layers, saved runs, data tables, language, colours and a quick guide in one place, and can hide the controls for a bigger map. On a phone the modes, language and colours are only in the menu, and the button at the top right shows or hides the controls.

**Live site:** https://bangkok-flood-simulator.vercel.app (built by Vercel from this repository on every push to `main`).

### Simple mode (step by step)

1. **Districts:** click the districts you want on the map and pick a level of detail: 90 m (fast), 60 m (normal), 30 m (fine), 15 m or 10 m (finer, finest). The panel shows how many cells that is and roughly how long it takes; levels that would be too big for your selection are greyed out. The rest of Bangkok runs at 180 m alongside, so neighbouring districts still send their water in, and the map shows both.
2. **Rain:** pick ready-made rain (light, moderate, heavy or very heavy by the Thai Meteorological Department's classes, spread where it usually rains more, or the last 24 hours as measured) or paint rain on the map with a brush. Each stroke adds rain, so painting over the same place again makes it heavier (strokes stack). You can set brush size and rain per stroke, and use Erase, Undo, Clear, *Add … over my districts*, how long it rains, and steady or storm-peak rain. On a phone, use *Move map* in the hint to pan.
3. **Run:** choose street drains (clean / normal / blocked), pumping stations (all working / half broken) and the Chao Phraya (normal / high tide), then press **Run simulation**. Results, causes, *Try a fix* and the run comparison appear below. The real event comes back as a swipe overlay for this step.

### Data layers, pinned cards and the Data tab

- **Layers → Bangkok · official BMA data:** pumping stations with their rated capacity, floodgates (BMA and RID), retention ponds and monkey cheeks with storage volume, drainage tunnels and flood walls, the BMA canal register, 81,000 drain pipes with sizes (zoom in), rain, canal-level, flow and road-flood gauges, flood weak points, the 22,082 Traffy flood reports from 25 Sep 2026 (heat map) and districts coloured by reports per km². These are read live from the BMA GIS server.
- **Layers → Thailand · live and open data:** every pumping station open data lists (about 1,240 official stations in 27 provinces, from 21 provincial datasets, BMA and RID, plus OpenStreetMap; each with its details), water level at about 800 river and canal stations (coloured by how full the river is), rain in the last 24 hours at about 5,000 gauges (ThaiWater), and rivers and canals from OpenStreetMap. **Go to → Thailand** zooms out to the whole country. The flood simulation itself stays Bangkok-only.
- **Click anything** for a card. Numbers are tagged *measured*, *worked out* or *model*. **Pin** keeps a card open (Shift+click pins straight away); pinned cards show what was measured there next to the simulated depth, timing and cause at the same spot, and follow the timeline.
- A Chao Phraya water-level card has **Use … m as the river level**, which feeds the measured level into the next run.
- **Data tab (Pro):** pumping stations across Thailand (search, count per province, sources), the fullest rivers in Thailand now, Bangkok districts ranked by past flooding and drainage (reports per km², BMA risk and weak points, pipes per km², pump capacity, and the simulated flooded share with its rank agreement), measured river level and rain to start a run from, and the sources.
- Optional: to show the years each clicked point flooded (2011–2023, from GISTDA satellite maps), get a free key at [api-gateway.gistda.or.th](https://api-gateway.gistda.or.th) and add it as `GISTDA_API_KEY` in the Vercel project's environment variables, then redeploy. The key stays on the server (`api/flood-history.js`) and is never sent to browsers.
- `?layers=thPumps,twLevels&view=thailand` in the address switches layers on and zooms out, for sharing a view.

Full list of sources, fields, gaps and limitations: [docs/data-sources.md](docs/data-sources.md).

### Pro mode (all settings)

- **Rain tab:** pick a preset or build your own rain zones. Each zone can be the whole city, chosen districts, a drawn area or a circle, with its own rate, start time, length and shape (steady or storm peak). The "water gathering" slider (1.00–2.00) is your `point += flowrate × realSurface ÷ usableSurface` reference: buildings cover part of the ground, so the same water stands deeper on the usable surface (no water is added). The default 1.5 means about a third of the dense core is buildings, less in the suburbs.
- **Drainage tab:** presets for the drain system, clogging and the river and sea. There are sliders for street-drain design rain, total pumping, canal level before the rain and each tunnel. Press **Edit pumps and districts on the map** to break or repair a pumping station, or to give one district its own clogging, pumps and drain size.
- **Area tab:** *Whole Bangkok* runs all 50 districts on 180 m cells. *Selected districts* adds a finer level (90, 60, 30, 15 or 10 m) for the districts you click, with a cell count and time estimate. 15 m and 10 m cells run on ground blended (bilinear) from the 30 m height data: shorelines get smoother, but no new ground detail is added, and runs take much longer. The city level runs alongside and hands its water levels to the edge of the detailed area.
- **Run simulation:** results stream in while it runs. Use the timeline to replay, and **Show** to switch between water depth, deepest water, when flooding starts, hours under water, main cause and district summary.
- **Results tab:** flooded area, worst districts, the main cause of flooding and one-click "Try a fix" buttons. **Compare runs** shows whether a change helped.
- **Real event comparison (header):** *Swipe* lays the September 2026 flood over the simulation map; drag the divider to compare the two. *Split* shows two linked maps side by side, and *Off* hides the real event. While replaying the September preset, the real-event picture follows the timeline.
- **Click a pumping station** to see where it takes water from (nearest named canal), where it pumps it to (the Chao Phraya, or the next bigger canal out of the city; drawn as a red arrow), its capacity and pumps, how much it is pumping right now and how much it has pumped so far.
- **Layers → Canal fill and drain direction:** canals coloured by how full their district's canal store is (blue, amber, red = full and overflowing back onto the streets, dashed), with arrows pointing towards the nearest pumping station or the river; the river is coloured by its level against the flood walls. **Water moving between districts** draws the canal exchange between neighbouring districts as arrows (width = flow).
- **Results → Save this run** keeps the whole run in the browser (IndexedDB). **Compare tab:** pick a run and a district for A and B (same run or different runs: the one on screen, saved runs or ready-made results); it shows both over time, a side-by-side table (flooded share, depth, rain, canal fill, pumping, ground height, storage and pumping per km², drains…) and a ranked list of *why* one flooded more. Saved runs can be shown again, renamed, downloaded as a `.bfsrun` file and uploaded on another computer.
- **Ready-made results (Sept 2026):** the September 2026 replay already simulated for the whole city (180 m) and for every district named in the reports, in eight groups at 30 m. They open in a few seconds (`public/presets/`, made with `npm run presets`).
- **Engine mode:** everything in Pro mode plus an *Engine* tab and the height map: the 30 m model ground (with canals, ponds, river and flood walls marked, and the simulation cells drawn as a grid when zoomed in) with the water on top. While it runs, the tab shows the time step, wet cells and deepest flow per level, the full water balance (rain, soaked, drains, pumped, overflow, edges, on the ground, in canals, balance error), every district's canal store (fill, inflow, pumping, overflow) and the biggest flows between districts. Clicking the map also shows the model cell, its water level and the raw height data.
- **Terrain mode:** a split screen. The left map shows the ground of all of Thailand coloured by height above sea level, with hill shading and place names. The right map shows the Bangkok flood simulation, and the two maps move together. Each map has its own section in the sidebar:
  - **Left map:** clear height bands (the legend lists only the bands on screen) or more detail stretched over the heights on screen; hill shading off, light or strong; and an optional blue tint for land at or below 1, 2, 5 or 10 m or an exact height. The tint is a height comparison only, not a flood forecast.
  - **Right map:** one click on a rain class runs the simulation, and you choose what to show.

  Clicking the left map shows the height, the lowest and highest ground within 2 km and nearby measurements. Clicking the right map adds the ground height to the simulation card. Heights come from [Esri World Elevation (Terrain 3D)](https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer) tiles, coloured tile by tile in the browser, so the map fills in progressively and keeps its picture while moving. On flat land the heights can be a few metres off.
- **Thailand mode:** the flood model of the whole country. The country runs on 0.025° cells (about 2.8 km), with rivers, the sea and rivers flowing in from beyond the map. Areas where floods are most common can run with fine 180 m cells nested inside it: pick an orange square on the map or in the list. The fine areas are built and put on the graphics card as soon as they are picked, before you press Run. Rain is either the last 24 hours at the ThaiWater rain gauges (spread up to 50 km around each gauge, falling evenly over the first day) or 50, 100 or 200 mm everywhere. You also choose how wet the ground is beforehand (assumed curve numbers 70, 80 or 90) and how long to run, 1 to 3 days. The rivers first settle for 12 hours without rain, and only land flooded after that is counted. The map shows newly flooded land by depth; a time slider steps through the run. Pumping stations are in the model: every drainage-type station in the open data with an exact location (drainage stations, mobile units, pumping gates and mixed-use RID stations) takes new flood water out to the rivers. It pumps at its listed rate, or else at a typical rate taken from the listed ones: the median for stations, the lowest quarter for mobile units. The panel says how many of each. Irrigation, water-supply and unknown-use stations, and those with only an approximate location, are on the map but do not drain. A switch turns the pumps off to compare. Not modelled yet: dams and reservoirs, flood walls and drains outside Bangkok, and tides.
- Click anywhere on the map for the values at that exact 30 m spot: water now, deepest, ground height, when it started flooding, how long it was under water, the main cause and which level it was simulated on, plus the district's rain, canal fill and pumping. The header also has English/Thai and light/dark switches.
- The legend says which levels are on screen. Water is always drawn on the 30 m ground: zoomed out each screen pixel averages several 30 m pixels, zoomed in the ground is blended between pixels so shorelines are smooth.

## How the model works

`src/sim/` has no browser dependencies; it runs in a Web Worker and in the Node tests.

1. **Levels of detail with 30 m ground (`level.ts`):** a level is a grid of 180, 90, 60 or 30 m cells, each made of 30 m terrain pixels. Coarse cells are not flat: each keeps a small table of how its 30 m ground fills up (water first stands in the lowest pixels, then spreads), and each face between cells keeps the height of the 30 m pixels on either side of the shared edge, so water stops at ridges and walls. This "subgrid" approach (as in SFINCS and other current flood models) lets a 180 m run put water on the right streets, and all levels describe the same ground.
2. **Surface flow (`engine.ts`):** a local-inertial shallow-water scheme (Bates et al., 2010) moves water between cells, with the standard θ = 0.8 smoothing of face flows (de Almeida et al., 2012) so deep water does not oscillate. The time step follows the deepest water that is actually flowing.
3. **Rain → runoff (soil gets wetter):** the SCS curve-number method. Each cell remembers how much rain it has had. The first millimetres soak in, and as the ground saturates more and more runs off. Curve numbers by district type: dense core 95, urban 90, suburban 83, semi-rural fields 74.
4. **Street drains:** each cell can drain up to *design rain × runoff × (1 − clogging)*. Land within about 75 m of a canal drains much faster.
5. **Canals and pumps:** each district has one drainage store, made up of its canals (length from OpenStreetMap × typical width and depth) plus its share of BMA's 13.71 million m³ of retention ponds. Pumps and tunnels empty it, up to their capacity, and they lose efficiency when the river is high. Stores share water with neighbouring districts. When a store is nearly full, street drains back up.
6. **River and sea:** the Chao Phraya and the Gulf hold a fixed level behind flood walls. Water only crosses if it rises above the wall.
7. **Causes:** while water rises in a cell, the engine records why: too much rain for the drains, clogging, canals full or pumps too slow, high river, or low ground collecting runoff.

**Two levels at once (`run.ts`):** the whole city always runs at 180 m. With a detailed area, the city level runs a few minutes ahead and holds its **water level** (not depth) along the edge of the detailed level, so higher ground at the edge gets less water and lower ground more.

**On the graphics card (`gpu.ts`):** where the browser has WebGPU (current Chrome and Edge; Safari and Firefox are adding it), the same engine runs on the graphics card. Every time step (flow across faces, water balance, rain and soaking, drains, flood timing and causes) and the once-a-minute canal update for every district run there; the page only reads back a few numbers every few simulated minutes and the water for each saved moment. Without WebGPU, or if the graphics card reports any problem, runs use the processor as before. The timeline says which one finished the run.

**Fine cells built ahead:** a level's fine cells (fill tables and face heights) only depend on its area, the flood-wall height and the street concentration. The city level is built as soon as the terrain has loaded and put on the graphics card, and built levels are kept between runs (up to 1.2 million cells), so changing the rain, drains or river starts the next run at once.

**Roads (`roads.ts`, `scripts/build-roads.mjs`):** every road in the model area from OpenStreetMap (motorway down to residential streets, about 51,000 km of 30 m road pixels) is stored as a chain of 30 m pixels with the height of its surface. Roads wide enough to fill most of a 30 m elevation pixel (motorway, trunk, primary, secondary) take their height from Copernicus GLO-30 along the road (the second lowest of 9 pixels, about 270 m of road); 0.3 m or less above the ground counts as ground level, more than 4 m along a motorway means the motorway is on a viaduct (Bangkok's expressways, where OpenStreetMap does not always tag the bridge; treated as a bridge), and along other roads is something over the road (skytrain, expressway) and counts as ground level, and the rest is capped at 3 m (motorway, trunk), 2 m (primary) or 1.5 m (secondary). Narrower roads stay at ground level, because a 30 m pixel there shows the buildings beside them, unless OpenStreetMap tags them `embankment=yes`. Bridges and underpasses stay at ground level for the flow. With **Raised roads hold and steer water** on (Drainage tab, on by default), raised roads are written into the 30 m ground; on 90 and 180 m cells, where a road inside a cell would stop nothing, each raised road is also moved onto the nearest cell edges as a weir (as flood models do with embankments), leaving the lanes where a canal or river crosses open. Every run reports the water on each road: dry, wet (under 15 cm), unsafe on foot (15–30 cm), closed to cars (30–60 cm) or closed to all vehicles (over 60 cm), after the US National Weather Service's figures (15 cm of moving water can knock an adult over, 30 cm can carry off a small car, 45–60 cm larger vehicles). The Results tab lists the roads cut off, flooded roads are drawn over the flood map, and clicking a road shows its height above the ground and the water on it. Bridges are taken as dry; underpasses can be deeper than shown.

**Starting up (`src/main.ts`):** a small first file shows the header, starts the workers and fetches the map code (`src/app.ts`) at the same time. The map opens as soon as `grid.json` is in; the terrain and roads (5.8 MB) keep loading, and a run started before they arrive waits for them. The swipe divider, the drawing tool and the zone-outline code are fetched when first used.

**Drawing (`src/render/`):** a separate worker draws the water: depth at a 30 m pixel = the cell's water level minus that pixel's ground. Ponds get the height of their banks, so a flood that tops them is drawn across them. Only the part of the map on screen is drawn, at screen resolution.

### Checks

`npm run test:engine` runs every preset, a painted storm, detailed runs at 60 m and 30 m, the same storm at 180, 90 and 60 m, the same storm at 30, 15 and 10 m, and saves and reopens a run. It fails if any of these happen:
- water is not conserved on any level (more than 0.01% error)
- any water amount is negative or invalid, or a cell's water level does not match its water volume
- a fill table is not consistent (volume → level → volume) or the flooded share leaves 0–100%
- canal fill leaves 0–100%
- water on land spikes unrealistically (more than 2.5 m in the top 0.1% of cells)
- the levels of detail disagree by more than 40% (or 4 points) on any district's flooded share
- a saved run does not reopen exactly (every water level and figure)

`npm run test:roads` reads the road file and fails if a road pixel is off the grid, a road step is not to a neighbouring pixel, a road is below the ground or more than 3 m above it, raised roads lower any cell-edge sill or raise none, water is not conserved with or without raised roads, or the flooded area changes by more than a factor of 2. On 7 December 2026 (OpenStreetMap of 6 December, 3-hour afternoon cloudburst at 180 m): 5.3% of road pixels raised, 71,241 lane sills raised, flooded area 7.3 km² with raised roads against 6.8 km² on bare ground, water conserved in both.

`npm run test:gpu` runs the same storms on the processor and on the graphics card (in Node through Google's Dawn: `npm i --no-save webgpu`; on a machine without a graphics card the Mesa "lavapipe" Vulkan driver works) and fails unless they agree: the same rain, drains and pumping (within 2% of the rain), water conserved, the same number of flooded cells (within 5%), 95% of cells' highest water level within 5 cm, every district's peak flooded share within 1.5 points, the deepest water within 10 cm and each cause's share within 5 points. On 7 December 2026 all four checks passed (whole city at 180 m, extreme storm with the river over the walls, 60 m detail, 15 m detail); the largest district difference was 0.06 points.

### Match with the real event

For the September 2026 replay, the Results tab scores each district's peak flooded share (land under more than 10 cm, ponds left out) against the reported severity:
- **rank agreement** (Spearman), where 1.00 means the same order as reported
- the share of districts within one level

The shares are turned into the reported 0–3 scale at 0.5% (a few streets), 4% (widespread) and 15% (large areas). With the current settings the rank agreement is 0.83, with 70% of districts on exactly the reported level and 92% within one level. Bang Khen, Suan Luang, Lat Phrao and Wang Thonglang come out drier than reported; their reports were mostly about single roads. `node scripts/calibrate.mjs` re-runs this comparison for other settings. The reported levels are simplified from news reports, so treat the score as a sanity check, not proof.

## Data

`npm run data` rebuilds `public/sim/` from the raw files in `data/` (the raw files are not in this repository; `public/sim/` already holds the result).

| File | Source |
|---|---|
| `dem.tif` | Copernicus GLO-30 DEM (© DLR/Airbus, provided under COPERNICUS by the EU and ESA). The ground is the 15th percentile of land pixels in 270 m windows (roofs and trees are the upper part), smoothed and kept within a band around the 1 km median. Canals are filled to bank level (they belong to the drainage store); ponds keep their lower water surface. Everything ships as one gzip file, `public/sim/terrain.bin` (2.5 MB). |
| `districts.geojson` | 50 Bangkok districts with Thai and English names (ArcGIS Online public layer "2011 Flooding Extents and Bangkok"). |
| `canals.geojson`, `osm_water_infrastructure.geojson` | © OpenStreetMap contributors (ODbL). |
| `pumping_stations.geojson` | BMA pumping stations, Thailand open government data (data.go.th, `pump_sta`). |
| `bma_flood_risk_points.geojson` | BMA flood-risk locations (ArcGIS Online public layer). |
| (live, not stored) | BMA GIS server, ThaiWater API, OpenStreetMap (Esri OSM Asia layer, Overpass), GISTDA (optional key): see [docs/data-sources.md](docs/data-sources.md). |
| `src/data/rain-pattern.ts` | 2025 annual rain at 120 BMA and HII gauges (ThaiWater), for the ready-made rain pattern. |
| `public/sim/roads.bin` | Roads © OpenStreetMap contributors (ODbL), Geofabrik's Thailand extract; road heights from Copernicus GLO-30. Built by `scripts/build-roads.mjs`, which a GitHub Actions job (`.github/workflows/build-roads.yml`) runs and commits when the road build changes on a `roads` branch (needs `osmium-tool`; about 3 minutes). The build log is `public/sim/roads-log.txt`. |
| `subdistrict_flood_risk.geojson` | Subdistrict flood-risk scores and GISTDA flood history (ArcGIS Online public layer). |
| `flood_2011_*.geojson` | MODIS 2011 flood extents (ArcGIS Online public layer). |

The September 2026 comparison (`src/data/sept2026.ts`) is a simplified reconstruction from news reports (Nation Thailand, Bangkok Post, Khaosod English, Al Jazeera). It is not an official dataset.

**The whole-Thailand model** (`public/sim/th/`, about 37 MB) is built by `scripts/build-thailand.mjs`. A GitHub Actions job (`.github/workflows/build-thailand.yml`) runs it whenever the script changes on the `thailand-model` branch and commits the result; it takes about 3 minutes. Its picture is `docs/thailand-model.png`.
- **Ground:** Copernicus DEM GLO-90 (90 m) for the country, GLO-30 (30 m) for the fine areas, from the open copy on AWS. © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA. The sea is the area that is at or below 0 m and joined to open water.
- **Rivers:** traced from the elevation itself. Every 90 m pixel drains to its lowest way out (priority-flood, Barnes et al. 2014), and the upstream area gives the mean flow: 0.0139 m³/s per km², which is Thailand's internal renewable water (FAO AQUASTAT: 439 km³ a year in total, 49% from outside the country) spread over its area. The mean flow sets width (7.2 Q^0.5) and depth (0.27 Q^0.39; Andreadis, Schumann & Pavelsky 2013). Rivers from 50 m³/s (country) or 10 m³/s (fine areas) are cut into the ground, but only where the elevation shows a channel at least 0.3 m below the land around it, or for rivers draining more than 50,000 km². The Mekong brings in the rest of its mean flow at Chiang Saen (GRDC station 2969010: 189,000 km², 2,711 m³/s). Rivers start at their usual level, and rivers flowing into the model area bring their mean flow. HydroSHEDS was not used: its downloads sit behind a bot check.
- **Model area:** Thailand (Natural Earth, public domain) plus about 22 km. Cells beyond it hold 0 m and take any water that flows out.
- **Where floods are common:** land at most 2 m above the large river (≥ 50 m³/s) it drains to, i.e. height above nearest drainage (HAND). The fine areas are the 0.5° squares with the most such land: the top six, plus the best square in every other region that has at least 150 km². Bangkok keeps its own model. Area names come from OpenStreetMap (Nominatim).
- **Pumping stations:** from `/api/thailand-pumps` (see [docs/data-sources.md](docs/data-sources.md)). They only take water above the level after the 12-hour settling, at up to their rate, and the water leaves the model (it is not added back to the river downstream). With the list of 7 December 2026, 355 stations drain: 271 at a listed rate, the rest at the median listed rate of 3 m³/s. At the scale of a country flood they are small: in the check below, 30 stations of 3 m³/s in the Nakhon Sawan fine area pump out 7.5 million m³ in two days and the flooded area there drops from 1,060 to 1,053 km².
- **Checks:** `node scripts/test-country.mjs [fine area]` runs a day without rain, two days after 150 mm on wet ground, and the same with 30 test pumps. It fails if water is not conserved, if rivers at their usual level count as flooding, or (with the `webgpu` package) if the graphics card and the processor disagree by more than 5%. With no rain, about 200 km² still floods within a day, mostly along the Mekong near Nong Khai, where the river spills a little even at its mean flow. Lakes and reservoirs (areas Copernicus flattened to one exact height, about 14,400 km² in the map area including the Tonle Sap) count as water, not land.

**Approximations to know about:** tunnel routes and capacities; capacities for pumping stations other than BMA's 16 main ones; canal widths and depths; how pumping is split between districts; runoff by district type. The free terrain model is roughly ±1 m in built-up areas, which matters a lot in a city that sits 0–2 m above sea level. Real BMA drainage, pump and DEM data can be dropped into `data/` to replace these.

## Project layout

```
data/                raw downloaded data
scripts/build-data.mjs   data → simulation grids and map layers (public/sim)
scripts/test-engine.mjs  headless engine checks on every preset (fails on errors)
scripts/test-gpu.mjs     graphics-card engine against the processor engine (fails if they disagree)
scripts/calibrate.mjs    scores settings against the September 2026 reports
scripts/preview-grid.mjs draws the 30 m ground to a PNG for checking
src/sim/             terrain pack, levels of detail, engine, runs, presets, worker
src/render/          flood drawing (worker) on the 30 m ground
src/map/             ArcGIS map views, flood overlay, rain brush
src/ui/              sidebar panels, timeline, legend, inspector
scripts/make-presets.mjs  runs the ready-made Sept 2026 results into public/presets
src/sim/runfile.ts   one finished run as a file (saved runs and ready-made results)
src/saved.ts         saved runs in the browser (IndexedDB) and loading ready-made results
src/compare.ts       district figures and the reasons one district flooded more than another
src/ui/engine-panel.ts, compare-panel.ts, runs-panel.ts   Engine, Compare and saved-run panels
src/data/sept2026.ts real-event reconstruction
src/data/presets.ts  which districts each ready-made result covers
src/data/sources.ts, live.ts, rain-pattern.ts   live data sources, fetching, ready-made rain
src/map/extra-layers.ts   BMA and Thailand-wide data layers and their cards
src/ui/pins.ts, data-panel.ts   pinned comparison cards and the Data tab
docs/data-sources.md  data inventory, gaps and limitations
```
