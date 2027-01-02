# FlapMaps v20 — Hybrid Local Offline VFR Chart Packs, 56-Day FAA Currency, NEXRAD Radar & PIREPs/G-AIRMETs

## What's New in v20
1. **Best-of-Both-Worlds On-Device Local Storage (`src/lib/offlineCache.ts`, `public/sw.js`, `src/App.tsx`):**
   - **Range tracker, route waypoints, fuel calibration, aircraft hangar, personal LZs, and flight logbook** remain in fast synchronous `localStorage`.
   - **Offline FAA VFR Sectional Chart Packs** download binary FAA Sectional tiles (zooms 8–12 along your route corridor, up to 240 tiles / ~12–18 MB) into on-device **Cache Storage (`flapmaps-vfr-tiles-v1`)**, avoiding the 5 MiB `localStorage` crash limit while working 100% locally offline in Airplane Mode via `public/sw.js` (`flapmaps-shell-v20`).
   - **Official 56-Day FAA VFR Chart Cycle Tracker:** Anchored to the real FAA effective schedule (`Dec 24, 2026` → `Feb 18, 2027` → every 56 days), showing days remaining and automatically flagging expired offline chart packs in red inside Preflight and on the Route Board.
2. **Live NEXRAD Weather Radar Overlay (`src/components/FlightMap.tsx`):**
   - Added a 1-tap **RADAR** button right beneath **FAA VFR** displaying live public-domain NOAA / Iowa Environmental Mesonet NEXRAD Base Reflectivity tiles (`nexrad-n0q-900913`).
3. **Live Official NOAA PIREPs, G-AIRMETs & SIGMETs (`api/flight-data.ts` `v20.0`, `src/lib/liveFeeds.ts`, `src/App.tsx`, `src/components/PreflightModal.tsx`):**
   - Extended `api/flight-data.ts` with edge-cached `?type=pirep` and `?type=advisory` (CONUS G-AIRMETs + SIGMETs) endpoints.
   - Displays nearby Urgent/Routine PIREPs and active corridor G-AIRMETs/SIGMETs inside Preflight.
4. **Airport Runway / Frequency / Diagram Quick Link (`src/components/FlightMap.tsx`):**
   - Every FAA public airport popup now includes a 1-tap **FAA RUNWAYS / FREQS / DIAGRAM** link for fast cross-checking of runway headings, pattern altitudes, AWOS/ASOS frequencies, and airport diagrams.

---

# FlapMaps v19 — Official FAA VFR Sectional Charts, Special Use Airspace (SUA) & Live NOAA METARs

## What's New in v19
1. **Official FAA VFR Sectional Chart Layer (`src/components/FlightMap.tsx`):**
   - Added a 1-tap **FAA VFR** chart button beneath **CHART / SATELLITE** streaming official public-domain FAA AIS VFR Sectional Chart tiles (`VFR_Sectional/MapServer`, `minzoom: 8`, `maxzoom: 12` with crisp over-zoom) directly underneath all live airspace, TFR, route, and glide-ring layers.
2. **Official FAA Special Use Airspace (SUA) + Interactive Airspace Popups (`api/flight-data.ts` `v19.0`, `src/lib/liveFeeds.ts`, `src/components/FlightMap.tsx`):**
   - Upgraded `api/flight-data.ts` to query both FAA `Class_Airspace` (Class B/C/D/E) and FAA `Special_Use_Airspace` (Restricted `R`, Prohibited `P`, MOA, Warning `W`, Alert `A`) concurrently.
   - Added distinct SUA color coding (crimson Prohibited/Restricted, amber MOA) and made every live FAA Class Airspace and SUA polygon clickable to inspect official Floor, Ceiling, Name, and 14 CFR Part 103 (§ 103.17 / § 103.19) rules.
3. **Official Live NOAA AviationWeather.gov METARs & GPS Accuracy (`src/lib/liveFeeds.ts`, `src/App.tsx`, `src/components/PreflightModal.tsx`):**
   - Fetches the nearest official METAR station via `/api/flight-data?type=metar` with flight category badge (`VFR`/`MVFR`/`IFR`/`LIFR`), raw METAR text, altimeter (`inHg`), ceiling (`FT AGL`), visibility, and a 1-tap **Apply METAR Wx** sync button.
   - Captures live GPS horizontal accuracy (`±XX FT`) in Preflight so pilots spot degraded phone GPS reception early.

---

# FlapMaps v18.2 — Live FAA Airspace & TFR Verification Fix

## What Was Fixed
1. **Eliminated Startup Race Condition (`src/App.tsx`):** Fixed a React StrictMode / GPS lock cleanup race where `fetchLiveAirspaceAndTfrs` was cancelled on minor position updates and locked out for 3 minutes, leaving the yellow `TFR UNVERIFIED` pill stuck on and live airspace empty. Added automatic 22s retry when unverified, viewport-based airspace refresh when panning >= 45 mi across the US, and a manual **Retry Live Feeds** button inside the banner.
2. **Client Timeout & Direct FAA Airspace Fallback (`src/lib/liveFeeds.ts`, `api/flight-data.ts`):** Raised client proxy timeout from 5.5s to 12s, cut upstream GeoServer timeout in `api/flight-data.ts` (`v18.3`) to 3.2s so fast mirrors respond quickly, fixed `airspaceOk` for valid empty rural Class G sectors, filtered out Class A (18,000ft+ MSL) clutter, and added a direct CORS fallback to FAA ArcGIS `Class_Airspace` if the proxy hiccups.
3. **Class-Colored Live FAA Airspace Layer (`src/components/FlightMap.tsx`):** Live FAA Class B (blue), Class C (magenta), Class D (cyan/teal), and Class E (violet) polygons now render with subtle tinted fills and crisp borders automatically on the map.

---

# FlapMaps v18 — Pilot Reliability, Flying-Altitude Winds, GPX Export & Social Cards

## What's New in v18
1. **Cockpit Crash Recovery (`src/components/ErrorBoundary.tsx`, `src/main.tsx`):**
   - Wrapped the root `<App />` in an enamel-styled `ErrorBoundary` with **Reload Cockpit** and **Reset Cache & Reload** recovery buttons so WebGL or third-party feed hiccups never leave a blank screen.
2. **Screen Wake-Lock Re-Acquire & Offline Banner (`src/App.tsx`):**
   - Automatically re-acquires `navigator.wakeLock` on `visibilitychange` whenever a pilot switches back into FlapMaps during Travel Mode, and releases cleanly on exit.
   - Added a live `online`/`offline` connectivity banner indicating when cached corridor mode is active.
3. **Flying-Altitude Winds (Open-Meteo 80m & 120m AGL) (`src/lib/liveFeeds.ts`, `src/lib/flightPhysics.ts`, `src/components/PreflightModal.tsx`):**
   - Fetches Open-Meteo `wind_speed_80m`, `wind_direction_80m` (~260 ft AGL) and `wind_speed_120m`, `wind_direction_120m` (~400 ft AGL) alongside 10m surface wind.
   - Displays all three wind altitudes inside `PreflightModal` with 1-tap **Use 400ft Winds** / **Use Surface** buttons to update headwind and groundspeed calculations.
4. **GPX 1.1 Route Export & 1-Tap Share Plan (`src/lib/gpxExport.ts`, `src/App.tsx`, `src/components/LogbookModal.tsx`):**
   - Export any planned VFR route (departure, pitstops, destination, and waypoints) as a standard `.gpx` file, share a text flight summary via Web Share / clipboard, and export Logbook archives to GPX alongside CSV.
5. **Social Preview Card (`public/og-card.png`, `public/robots.txt`):**
   - Included a crisp 1200x630 `public/og-card.png`. Paste these Open Graph tags inside `<head>` of your repo's root `index.html` so Reddit, Facebook, and Discord link shares render the full preview card:
```html
<meta property="og:type" content="website" />
<meta property="og:url" content="https://flapmaps.vercel.app/" />
<meta property="og:title" content="FlapMaps — Part 103 Ultralight &amp; Paramotor VFR Planner" />
<meta property="og:description" content="Supplemental VFR flight navigator with live glide rings, flying-altitude winds, airspace avoidance, and nearest-LZ search snapping." />
<meta property="og:image" content="https://flapmaps.vercel.app/og-card.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="https://flapmaps.vercel.app/og-card.png" />
```

---

# FlapMaps v17 — Legal Hardening & Google Play 2027 Compliance

## What's New in v17
1. **Updated Terms of Service (`public/terms.html` — `v2.2-2027-01`) & Onboarding Gate (`src/components/LegalDisclaimerModal.tsx`):**
   - Explicitly covers Universal Destination Search / Nearest-LZ Auto-Snap (automated geometric lookup only; does not verify runway status, NOTAMs, obstacles, or landowner permission) and Self-Learning Fuel / Glide Ring approximations (never replaces physical fuel checks or 14 CFR § 91.151 reserves).
   - Reinforces 14 CFR § 91.3, § 91.103, and Part 103 PIC responsibility, Assumption of Risk, "AS IS" No Warranty, Limitation of Liability, Indemnification, Binding Arbitration, and DMCA copyright notice.
   - Bumped `CURRENT_TERMS_VERSION` in `src/lib/offlineCache.ts` to `'v2.2-2027-01'` and added a neutral local-only birth-year confirmation (`13+`, never stored or transmitted).
2. **Updated Privacy Policy (`public/privacy.html`) & Deletion Page (`public/delete-account.html`):**
   - Explicitly discloses every active third-party API (FAA ArcGIS, Komoot Photon, OpenStreetMap Nominatim & Overpass, Open-Meteo, CARTO, OpenFreeMap, Esri Satellite, Supabase) and Foreground-Only Precise/Approximate Location scoping aligned with Google Play's January 2027 Location Permission rules.
3. **Cache Bump:** Updated `public/sw.js` to `flapmaps-shell-v17`.

---

# FlapMaps v16 — Custom Aviation Icons, Backlit Instrument Night Mode & Performance Optimization

## What's New in v16
1. **Code Splitting & Render Optimization (`src/App.tsx`, `src/components/FlightMap.tsx`, `src/utils/aircraftIcons.ts`):**
   - Lazy-loaded all 10 modal dialogs via `React.lazy` + `Suspense` so Vite splits them into on-demand chunks for faster mobile startup.
   - Wrapped `FlightMap` in `React.memo` and stabilized map & cockpit callback props with `useCallback` to eliminate redundant re-renders during background ticks and modal toggles.
   - Added a stationary guard to `glide-ring` GeoJSON uploads (0-lag lockstep when moving, zero redundant GPU tessellations when stationary) and memoized generated aircraft SVG strings in `aircraftIcons.ts`.
2. **Custom Duotone Aviation Icons & Backlit Instrument Polish (`src/components/AviationIcons.tsx`, `src/index.css`):**
   - Added custom duotone `RunwaySurfaceIcon` (paved runway stripes, grass strip, backcountry mountain strip) and `CockpitSearchIcon` (reticle crosshair) inside map search controls, landing cards, and pitstop lists.
   - Added warm incandescent gauge backlighting on split-flaps and HUD cubes in Night Mode plus tactile mechanical press feedback on cockpit controls.
3. **Cache Bump:** Updated `public/sw.js` to `flapmaps-shell-v16` (all v14 destination search + v15 night mode + Play Store `assetlinks.json` updates preserved).

---

# FlapMaps v15 — Authentic Cockpit Night Mode & Avionics UI Polish

## What's New in v15
1. **True Cockpit Night Mode (`src/index.css`):**
   - Replaced generic dark-slate/neon-cyan night styling with a matte obsidian + incandescent cockpit amber instrument palette (matching real night-vision-friendly flight deck lighting) and removed glowing cyan shadows on popups, zoom controls, and HUD cubes.
   - Added subtle matte enamel micro-texture and tighter bezel discipline across `.enamel-plate` cards.
2. **Restrained Controls & Terse Avionics Copy (`src/components/FlightMap.tsx`):**
   - Unified the upper-left `SEARCH` trigger with the machined `KEY` / `CHART` / `TRACK-UP` bezel style so bright colors stay reserved for hazards, TFRs, and active actions.
   - Shortened verbose HUD hints and banners (`SIM MODE · NO TX`, `CACHE · ...`, terse search hint) to read like real avionics.
3. **Design Guardrails & Cache Bump:**
   - Added `DESIGN.md` to lock in the cockpit palette and copy rules for future updates.
   - Bumped `public/sw.js` cache to `flapmaps-shell-v15` (all v14 destination search + Play Store `assetlinks.json` updates preserved).

---

# FlapMaps v14 — Universal Map Destination Search (Always Nearest Airport / Landing Zone)

## What's New in v14
1. **Map HUD Destination Search (`SEARCH` button & top-center pill):**
   - Search any **city, street address, landmark, FAA/ICAO airport code, personal LZ, or raw GPS coordinates** (`34.5653, -83.5450`, DMS `34°33'55"N 83°32'42"W`, or pasted Google/Apple Maps links) directly on the map.
   - **One-Tap `SET NEAREST LZ` & `FLY TO LZ`:** Set your destination to inspect the route and landing spot on the map, or launch straight into Travel Mode (or reroute immediately if already in flight).
2. **Guaranteed Nearest Airport / Landing Location Snap:**
   - No matter what address or GPS coordinates you enter—even if manual tap Auto-Snap is turned OFF—FlapMaps queries live FAA public-use airports around your searched coordinates, merges them with your 4-tier Personal / Crowdsourced / Backcountry / FAA pool, and snaps your destination to the closest compatible airport or landing zone for your active aircraft.
   - Displays a subtle **`SEARCHED`** reference pin and dashed connector line showing the exact mileage offset between what you searched and the snapped airport/LZ.
3. **Departure Board Universal Search Sync:**
   - Typing a city, address, or GPS coordinate in the Departure Board and pressing **GO / Enter** runs the same nearest-airport snap pipeline.
4. **Play Store TWA Verification Preserved:**
   - Merged your live `public/.well-known/assetlinks.json` (`app.vercel.flapmaps.twa` + all 3 SHA-256 signing fingerprints) so pushing v14 to GitHub/Vercel keeps your Play Store Android app verified.
   - Bumped `public/sw.js` cache to `flapmaps-shell-v14` and bypassed SW caching for geocoding & FAA airport APIs.

---

# FlapMaps v13 — Nationwide FAA US Airports, Crowdsourced Free LZs & 60 FPS GPU Optimization

## What's New in v13 (Includes Everything from v5–v12)
- **Official FAA Nationwide US Public Airports (`src/lib/liveFeeds.ts`, `src/App.tsx`):**
  - Connects directly to the FAA ArcGIS `US_Airport` FeatureServer to stream official public-use US airports, turf strips, ultralight parks, and heliports automatically as you pan/zoom anywhere across all 50 states (`zoom >= 6.4`), excluding private-use and military fields automatically.
  - Includes in-memory spatial tile caching (panning back over loaded regions costs zero network calls) plus automatic OpenStreetMap fallback if FAA ArcGIS is unreachable.
  - **Live Nationwide Search:** Typing any US airport code, name, or town in the **Departure Board** searches official FAA public-use airports nationwide even before panning there.
- **Crowdsourced Free & Pilot-Recommended Grass Strips (`src/lib/flightRouter.ts`, `src/App.tsx`):**
  - Adds a built-in US **Crowdsourced Pilot-Recommended LZs** catalog (`✦` teal badges) covering iconic public grass strips & free-flight sites coast-to-coast (Lookout Mountain GA, Katama 1B2 MA, Andover 12N NJ, Solberg N51 NJ, Red Stewart 40I OH, Gaston's 3M0 AR, Columbia O22 CA, Frazier Lake 1C9 CA, Gravelly Valley 1Q5 CA, Point of the Mountain UT, Torrey Pines CA, Morningside NH, Oshkosh KOSH WI).
  - Automatically promotes live community-dropped **"Good Open LZ"** pins from Supabase into clickable, routable crowdsourced landing zones (with landowner permission & visual obstacle warnings).
- **60 FPS Mobile Optimization Routine (`src/components/FlightMap.tsx`, `src/App.tsx`):**
  - Replaced the slow per-airport DOM marker loop (which built 1 HTML marker + 1 Popup DOM tree per strip) with a **single GPU-accelerated MapLibre WebGL GeoJSON `circle` + `symbol` layer** (`airports-circle`, `airports-label`) with automatic label collision decluttering (`text-allow-overlap: false`) and lazy on-click popup creation.
  - Added a 650-airport proximity LRU memory cap so phone RAM and offline caches stay fast and lean even on long cross-country planning sessions.

## How to Apply v13 to `goopman7/FlapMaps`
1. Unzip **`FlapMaps-v13-nationwide-airports-optimized.zip`**.
2. Replace `src/` and `public/` inside the root of `goopman7/FlapMaps` (leave `package.json`, `api/`, `vercel.json`, and `index.html` untouched).
3. Commit and push to `main` — Vercel will auto-deploy v13.

---

# FlapMaps v12 — Multi-Aircraft Fleet, In-Preflight Aircraft Switcher & Evolving Aircraft Learning

## What's New in v12 (Includes Everything from v5–v11)
- **True Multi-Aircraft Fleet (`src/lib/flightPhysics.ts`, `src/components/HangarModal.tsx`):** Create, edit, switch between, and delete unlimited custom aircraft (each with its own unique ID, custom Tail # / name, FAA class rules, icon, livery, tank size, wingspan, and independent learning curve). Automatically migrates any v11 saved craft.
- **Select, Edit, or Create Aircraft Inside the Preflight Checklist (`src/components/PreflightModal.tsx`, `src/App.tsx`):** Right at the top of **Preflight Risk Check** (before finishing the checklist and launching Travel Mode), switch between any saved aircraft in your fleet—instantly recalculating risk level, wind-corrected groundspeed, safe range, pitstops, and daylight/weather minimums—or tap **EDIT** / **+ NEW CRAFT** to jump into Hangar and return automatically back to Preflight.
- **Evolving Per-Aircraft Intelligence (`src/lib/flightPhysics.ts`, `src/components/FuelCalibrationModal.tsx`, `src/components/LogbookModal.tsx`):**
  - Each aircraft individually learns both its **real-world fuel burn factor (`0.75x–1.35x`)** and **observed real-world cruise speed (`learnedCruiseKts`)** over multiple logged flights, progressing from `SPEC BASELINE` → `LEARNING` → `DIALED IN (3+ FLTS)`.
  - Learned cruise speed and fuel burn automatically feed into your wind triangle, ETA, GPH, and safe-range ring on future flights.
  - Built-in **Sim Protection**: Test Flight Sim runs default **learning OFF** (with a manual toggle) so practice runs never skew your real aircraft's learned numbers.
  - **Per-Aircraft Logbook Filter**: Filter your Pilot Logbook by **All Aircraft** or any individual plane in your fleet to inspect miles, real MPG/GPH, and places visited.

## How to Apply v12 to `goopman7/FlapMaps`
1. Unzip **`FlapMaps-v12-fleet-and-learning.zip`**.
2. Replace `src/` and `public/` inside the root of `goopman7/FlapMaps` (leave `package.json`, `api/`, `vercel.json`, and `index.html` untouched).
3. Commit and push to `main` — Vercel will auto-deploy v12.

---

# FlapMaps v11 — Pilot Logbook, Saved Hangar Specs, Fixed Number Inputs & Compact Map Key

## What's New in v11 (Includes Everything from v5–v10)
- **Fixed "Can't Delete First Digit" Number Inputs (`HangarModal.tsx`, `PersonalLzModal.tsx`, `PreflightModal.tsx`, `FuelCalibrationModal.tsx`):** Every numeric spec box (Cruise Speed, Fuel Burn, Wingspan, Main/Aux Tank, Glide Ratio, Runway Length, Weather) now uses clean string editing with mobile decimal/numeric keypads so you can backspace completely to empty and type a new number naturally without it snapping back.
- **Permanent Saved Aircraft Hangar (`src/lib/flightPhysics.ts`, `src/App.tsx`):** Your custom aircraft name/tail #, speed, fuel burn, tank size, wingspan, glide ratio, icon, livery color, strobe setting, and heading cone now save permanently to device `localStorage` (and remember separate custom profiles per aircraft class across reloads).
- **New Offline Pilot Logbook & Engine Efficiency Tracker (`src/lib/flightLogbook.ts`, `src/components/LogbookModal.tsx`):**
  - Open from **Settings → Pilot Logbook & Efficiency** or directly inside **Hangar**.
  - Tracks **Total Miles**, **Total Flight Time**, **Unique Places Visited (with visit counts)**, **Average Actual MPG / GPH**, and your active **Engine Efficiency Factor** (separate toggle for Real Flights vs. Test Flight Sim runs).
  - Automatically prompts after each flight to log your route + actual remaining fuel (showing live MPG/GPH and updating your aircraft's rolling burn curve for future safe-range calculations), plus supports **+ LOG FLIGHT** manual entries and **CSV Export**.
- **Compact Un-Overlapped Map Key & Phone Dock Polish (`src/components/FlightMap.tsx`, `src/components/DashCluster.tsx`):**
  - Tapping **KEY** now opens a compact, scrollable centered modal sheet (`z-40`) with a tap-outside backdrop so `TRACK-UP` and `SATELLITE` never overlap the `X` close button or text.
  - Tightened bottom dock padding so all 6 Travel Mode buttons (`PAUSE`, `15x`, `DIVERT`, `LZs`, `PITSTOP`, `REPORT`) fit cleanly without clipping `REPORT`, and kept the top-bar aircraft name readable in Travel Mode.

## How to Apply v11 to `goopman7/FlapMaps`
1. Unzip **`FlapMaps-v11-logbook-fixes.zip`**.
2. Replace `src/` and `public/` inside the root of `goopman7/FlapMaps` (includes new files `src/lib/flightLogbook.ts` and `src/components/LogbookModal.tsx`; leave `package.json`, `api/`, `vercel.json`, and `index.html` untouched).
3. Commit and push to `main` — Vercel will auto-deploy v11.

---

# FlapMaps v10 — Integrated Full-Screen Map Cockpit HUD & Phone Back-Button Guard

## What's New in v10 (Includes Everything from v5–v9)
- **Full-Screen Map-First Cockpit (`src/components/DashCluster.tsx`, `src/index.css`):** Replaced the tall stacked telemetry header with a single ultra-slim top bar (`FLAPMAPS`, Aircraft selector, `SIM`/`END` or `GO`/`SIM`, **HUD Eye toggle**, and **Settings**), giving ~90%+ of the phone screen to the live moving map in both portrait and landscape.
- **6 Floating Translucent Side HUD Cubes (`src/components/HudCubesOverlay.tsx`):** Integrates all flight instruments cleanly along the left and right edges of the map so the aircraft, heading cone, and green glide ring sit wide open in the center:
  - **Left Stack:** `SPEED / CRUISE` (MPH, KT, heading, dist/ETA), `WIND` (KT, direction + rotating arrow, condition), `RANGE / FUEL` (MI, GAL, MPG, fuel bar + %, tap to mark refueled).
  - **Right Stack:** `AGL HEIGHT` (FT, MSL, green Glide radius), tappable `NEAREST LZ / TARGET LZ` (opens Pitstops in flight or Departure Board in planning), `SUNRISE / SUNSET` (countdown, target time, Part 103 / VFR daylight legality).
  - Includes a 1-tap **HUD Eye toggle** in the top bar and automatic compact sizing when rotated to landscape (`max-height: 520px`).
- **Unified Bottom Cockpit Dock & Collision-Free Map Controls (`src/components/FlightMap.tsx`):**
  - Floating top-center stack (clamped clear of `+ / -` zoom buttons) for the collapsible **TFR / Offline** pill, **Next-Turn Guidance** pill, and **Sim** badge.
  - Upper-left **KEY** (Legend) button and upper-right **TRACK-UP / CHART / RE-CENTER** pills positioned cleanly above the side HUD cubes.
  - Single-row floating bottom dock uniting `PAUSE/SIM`, `15x`, `DIVERT`, `★ LZs`, `PITSTOP`, and `REPORT` in Travel Mode (and `BOARD`, `PREFLIGHT & GO`, `★ LZs`, `REPORT` in Planning Mode) with zero overlap.
- **Bulletproof Phone Back-Button Navigation Guard (`src/App.tsx`):** Pressing the Android hardware/gesture Back button NEVER closes FlapMaps—instead it steps cleanly back through open modals → open Settings/Pitstop/Report/Key sheets → mobile Departure Board drawer → Travel Mode/Sim back to Planning Map, and stays safely on the main map if a stray edge-swipe happens while panning.

## How to Apply v10 to `goopman7/FlapMaps`
1. Unzip **`FlapMaps-v10-integrated-cockpit.zip`**.
2. Replace `src/` and `public/` inside the root of `goopman7/FlapMaps` (leave `package.json`, `api/`, and `vercel.json` untouched).
3. Commit and push to `main` — Vercel will auto-deploy v10.

---

# FlapMaps v9 — Mobile Cockpit HUD Declutter & Responsive Layout Fix

## What's New in v9 (Includes Everything from v5–v8)
- **Collapsible Mobile HUD (`src/components/DashCluster.tsx`):** On phones (`< 768px`), telemetry collapses by default into a sleek 1-line live split-flap strip (AGL/SPD, WIND/AGL, RANGE, SUNRISE/SUNSET) with a **GAUGES / HIDE** toggle so the moving map stays open and usable.
- **No Right-Edge Header Overflow (`src/components/DashCluster.tsx`):** Fixed flex wrapping/truncation on the aircraft selector, hid the duplicate top `RISK CHECK & GO` button on phones (the bottom bar owns **PREFLIGHT & GO**), and clamped the Settings popover width to `max-w-[calc(100vw-1.5rem)]`.
- **Balanced 2×2 Gauge Grid & Zero Text Collisions (`src/components/DashCluster.tsx`, `src/index.css`):** Fixed the orphaned slot next to Range/Fuel in Planning Mode, added flex gaps + `whitespace-nowrap` so `133.9 MI` and `5.0 GAL` never collide, tightened labels (`AGL HEIGHT`, `RANGE / FUEL`), and tucked split-flap side hinges clear of numbers.
- **Single-Line Collapsible TFR / Offline Banner (`src/components/DashCluster.tsx`):** Compacts the unverified airspace/TFR warning into one tappable row that expands details on tap.
- **Unclipped Mobile Departure Board Drawer (`src/App.tsx`):** Defaults collapsed to a slim bottom bar with route summary + 1-tap **PREFLIGHT & GO** on phones/tablets (`< 1024px`), expands with a sticky unclipped header + scrollable body, and reserves a minimum map height (`min-h-[160px]`) so the map can never be crushed to 0px.
- **Clamped Mobile Map Overlays (`src/components/FlightMap.tsx`):** Prevents the planning hint pill and expanded Legend card from colliding with zoom controls or overflowing narrow screens.

## How to Apply v9 to `goopman7/FlapMaps`
1. Unzip **`FlapMaps-v9-mobile-hud.zip`**.
2. Replace `src/` and `public/` inside the root of `goopman7/FlapMaps` (leave `package.json`, `api/`, and `vercel.json` untouched).
3. Commit and push to `main` — Vercel will auto-deploy v9.

---

# FlapMaps v8 — Backcountry & Personal LZs, Satellite View & Google Play Store (TWA) Ready

## What's New in v8 (Includes Everything from v5–v7)

### 1. Safe 3-Tier Off-Airport & Backcountry System
- **Personal Saved LZs (`src/lib/personalLzs.ts`, `src/components/PersonalLzModal.tsx`):** Save your own private fields, meadows, or friendly-landowner strips strictly on your device (`localStorage`, never shared publicly). Requires confirming landowner permission and visual obstacle checks. Displays as purple **`★ CODE`** markers and integrates into Auto-Snap, In-Flight **PITSTOP**, and **DIVERT**.
- **Satellite Imagery Toggle (`src/components/FlightMap.tsx`, `src/components/EmergencyDivertModal.tsx`):** Instant zero-flicker **Esri World Imagery** raster overlay (`SAT / CHART` button on the map, in Settings, and a 1-tap **Switch to Satellite View** button inside **Emergency Divert**) layered underneath airspace, route lines, and your green Engine-Out Glide Ring so pilots can visually pick clear fields in an emergency.
- **Opt-In Backcountry Public LZs (`src/lib/flightRouter.ts`, `src/components/DashCluster.tsx`):** New **Settings → Backcountry Public LZs** toggle (default `OFF`) unlocks designated public USFS/BLM backcountry strips (`⛰ CODE`) while strictly excluding National Parks, USFWS Refuges, Wilderness Areas, and State Parks.
- **Open LZ Pilot Pin Warning:** Clearly flags community Open LZ reports with *"Landowner permission & visual obstacle inspection required."*

### 2. Phone Testing & Google Play Store (PWA / TWA) Readiness
- **PWA Manifest + Crisp PNG Icons (`public/manifest.json`, `public/icons/`):** Generated `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (80% safe-zone adaptive icon), and `apple-touch-icon.png` (180×180).
- **Offline App-Shell Service Worker (`public/sw.js`, `src/main.tsx`):** Registers automatically in production for PWABuilder TWA compliance and offline phone launch—while keeping live aviation/weather/Supabase APIs network-only so offline flights never display fake-fresh airspace.
- **Digital Asset Links Template (`public/.well-known/assetlinks.json`):** Ready to swap in your Play Console App Signing SHA-256 fingerprint so the Chrome address bar disappears in fullscreen TWA mode.
- **Mobile Cockpit UX (`src/index.css`, `src/App.tsx`):** Uses `100dvh` + `env(safe-area-inset-*)` padding for notched phones/gesture bars, disables accidental pull-to-refresh (`overscroll-behavior: none`), and intercepts the Android hardware/gesture **Back** button to close open modals instead of exiting the app mid-flight.

## How to Apply to `goopman7/FlapMaps`
1. Unzip **`FlapMaps-v8-playstore-ready.zip`**.
2. Replace `src/` and `public/` inside the root of `goopman7/FlapMaps` (leave `package.json`, `api/`, and `vercel.json` untouched).
3. Add these 4 lines inside `<head>` of your `index.html` (if not already present):
```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="theme-color" content="#0e5a6d" />
<link rel="manifest" href="/manifest.json" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
```
4. Run `supabase/flapmaps_v7_security.sql` once in your Supabase SQL Editor (if you haven't already).
5. Commit and push to `main` — Vercel will auto-deploy v8. Then follow **`PLAYSTORE_CHECKLIST.md`** to test on phones and package your `.aab` for Google Play!
