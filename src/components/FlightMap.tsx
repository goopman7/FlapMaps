import { type FormEvent, memo, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Compass,
  Crosshair,
  Flag,
  Fuel,
  Info,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  Play,
  PlusCircle,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  WifiOff,
  Wind,
  X,
} from 'lucide-react';
import { degreesToCardinal, type AircraftProfile } from '../lib/flightPhysics';
import {
  STARTER_HAZARD_ZONES,
  destinationPoint,
  evaluateAirspacePermission,
  getNearbyPitStopsSorted,
  haversineMiles,
  isLandingSpotSuitableForCraft,
  type PitStop,
} from '../lib/flightRouter';
import {
  geocodePlaceDestination,
  parseDestinationCoordinates,
  searchFaaAirportsNationwide,
  trueToMagneticDeg,
  type FeedVerificationStatus,
  type GeocodedPlaceResult,
} from '../lib/liveFeeds';
import { getAircraftSvg } from '../utils/aircraftIcons';
import { CockpitSearchIcon, RunwaySurfaceIcon } from './AviationIcons';
import { escapeHtml } from '../utils/sanitize';
import type { FlightMode } from './DashCluster';

export type PilotReportType =
  | 'rotor_turbulence'
  | 'low_vis'
  | 'nearby_mogas'
  | 'landing_field'
  | 'traffic_hazard';

export interface CommunityPin {
  id: string;
  lat: number;
  lon: number;
  pin_type: PilotReportType;
  title: string;
  notes: string;
}

export interface MapToastAlert {
  id: number;
  severity: 'prohibited' | 'clearance' | 'caution' | 'info';
  badge: string;
  title: string;
  subtitle: string;
  vehicleLine: string;
  emergencyDirections?: string;
  durationMs: number;
}

export interface SearchedDestinationTarget {
  queryLabel: string;
  searchedLat: number;
  searchedLon: number;
  snappedStop: PitStop;
  offsetMiles: number;
  source: 'airport' | 'place' | 'gps';
}

export interface MapFocusRequest {
  lat: number;
  lon: number;
  zoom?: number;
  nonce: number;
}

interface FlightMapProps {
  theme: 'day' | 'night';
  nightHighContrast: boolean;
  satelliteMap: boolean;
  proLayer: boolean;
  flightMode: FlightMode;
  isSimulating: boolean;
  simSpeedMultiplier: number;
  autoSnapLanding: boolean;
  avoidControlledAirspace: boolean;
  emergencyDirectionsEnabled: boolean;
  showGlideRing: boolean;
  glideRadiusMiles: number;
  aircraft: AircraftProfile;
  airports: PitStop[];
  position: [number, number];
  destination: [number, number];
  snappedLandingZone: PitStop | null;
  headingDeg: number; // True bearing for map marker/camera alignment
  headingDisplayDeg: number; // Magnetic or True heading for cockpit HUD display
  useMagneticHeading: boolean;
  nextCueLabel: string;
  distanceToDestMi: number;
  safeRangeMiles: number;
  routeWaypoints: [number, number][];
  manualPitStopCodes: string[];
  divertTarget: [number, number] | null;
  pins: CommunityPin[];
  liveAirspaceGeoJson: GeoJSON.FeatureCollection | null;
  liveTfrGeoJson: GeoJSON.FeatureCollection | null;
  offlineCacheLabel: string | null;
  isOffline: boolean;
  feedStatus: FeedVerificationStatus;
  feedStatusNote: string;
  onRetryLiveFeeds?: () => void;
  personalLzCount: number;
  boardCollapsed: boolean;
  plannedMiles: number;
  legendOpen: boolean;
  searchSheetOpen: boolean;
  pitstopSheetOpen: boolean;
  reportSheetOpen: boolean;
  searchedTarget: SearchedDestinationTarget | null;
  mapFocusRequest: MapFocusRequest | null;
  mapToast: MapToastAlert | null;
  onDismissToast: () => void;
  onMapClickSetDestination: (lat: number, lon: number) => void;
  onSelectAirportDirect: (stop: PitStop) => void;
  onToggleManualPitStop: (stop: PitStop) => void;
  onAddInFlightPitStop: (stop: PitStop) => void;
  onGoDirectToPitStop: (stop: PitStop) => void;
  onSubmitPilotReport: (type: PilotReportType) => void;
  onRequestReportPin: (pin: CommunityPin) => void;
  onToggleSatelliteMap: () => void;
  onCycleSimSpeed: () => void;
  onToggleSimulate: () => void;
  onEmergencyDivert: () => void;
  onCancelDivert: () => void;
  onEndTrip: () => void;
  onOpenPersonalLzs: () => void;
  onOpenPreflight: () => void;
  onToggleBoardCollapsed: () => void;
  onSetLegendOpen: (open: boolean) => void;
  onSetSearchSheetOpen: (open: boolean) => void;
  onSetPitstopSheetOpen: (open: boolean) => void;
  onSetReportSheetOpen: (open: boolean) => void;
  onSearchSelectAirport: (stop: PitStop, flyNow: boolean) => void;
  onSearchSelectCoordinates: (
    lat: number,
    lon: number,
    queryLabel: string,
    source: 'place' | 'gps',
    flyNow: boolean
  ) => Promise<void>;
  onClearSearchedTarget: () => void;
  onViewportBoundsChange: (
    minLat: number,
    minLon: number,
    maxLat: number,
    maxLon: number,
    zoom: number
  ) => void;
}

const OWN_LAYER_PREFIXES = [
  'satellite-',
  'airports-',
  'hazard-',
  'live-',
  'vfr-',
  'divert-',
  'glide-',
  'fuel-',
  'search-',
];

function getBasemapStyleUrl(theme: 'day' | 'night'): string {
  const cartoKey = import.meta.env.VITE_CARTO_API_KEY as string | undefined;
  if (cartoKey && cartoKey.trim().length > 0) {
    const styleName = theme === 'night' ? 'dark-matter-gl-style' : 'voyager-gl-style';
    return `https://basemaps.cartocdn.com/gl/${styleName}/style.json?key=${encodeURIComponent(cartoKey.trim())}`;
  }
  return theme === 'night'
    ? 'https://tiles.openfreemap.org/styles/fiord'
    : 'https://tiles.openfreemap.org/styles/liberty';
}

/**
 * Gently boosts dark basemap text halos, road lines, & shoreline contrast when Night High-Contrast is active.
 */
function applyNightBasemapBoost(map: maplibregl.Map): void {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return;

  for (const layer of style.layers) {
    if (OWN_LAYER_PREFIXES.some((prefix) => layer.id.startsWith(prefix))) continue;
    try {
      if (layer.type === 'symbol') {
        map.setPaintProperty(layer.id, 'text-color', '#f1f5f9');
        map.setPaintProperty(layer.id, 'text-halo-color', '#020617');
        map.setPaintProperty(layer.id, 'text-halo-width', 1.8);
        map.setPaintProperty(layer.id, 'text-opacity', 0.96);
      } else if (layer.type === 'line') {
        const idLower = layer.id.toLowerCase();
        if (
          idLower.includes('road') ||
          idLower.includes('highway') ||
          idLower.includes('motorway') ||
          idLower.includes('trunk') ||
          idLower.includes('primary')
        ) {
          map.setPaintProperty(layer.id, 'line-color', '#64748b');
          map.setPaintProperty(layer.id, 'line-opacity', 0.88);
        } else if (idLower.includes('water') || idLower.includes('river')) {
          map.setPaintProperty(layer.id, 'line-color', '#38bdf8');
          map.setPaintProperty(layer.id, 'line-opacity', 0.65);
        } else if (idLower.includes('boundary') || idLower.includes('admin')) {
          map.setPaintProperty(layer.id, 'line-color', '#94a3b8');
          map.setPaintProperty(layer.id, 'line-opacity', 0.78);
        }
      } else if (layer.type === 'fill') {
        const idLower = layer.id.toLowerCase();
        if (idLower.includes('water') || idLower.includes('lake') || idLower.includes('ocean')) {
          map.setPaintProperty(layer.id, 'fill-color', '#0c2742');
        }
      }
    } catch {
      // Skip layers with incompatible expressions safely
    }
  }
}

/**
 * Exact spherical geodesy circle polygon with 5-decimal coordinate precision.
 */
function makeCirclePolygon(lat: number, lon: number, radiusMiles: number, steps = 40): number[][] {
  const coords: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 360;
    const [pLat, pLon] = destinationPoint(lat, lon, bearing, radiusMiles);
    coords.push([pLon, pLat]);
  }
  return coords;
}

function createDestPinContainer(): {
  root: HTMLDivElement;
  badgeEl: HTMLDivElement;
  circleEl: SVGCircleElement;
} {
  const root = document.createElement('div');
  root.style.userSelect = 'none';
  root.innerHTML = `
    <div style="display:flex; flex-direction:column; align-items:center; transform:translateY(-2px);">
      <div class="dest-badge" style="background:#0b1220; color:#4ade80; border:2px solid #4ade80;
                  font:700 10px/1.1 'B612 Mono', monospace; padding:3px 6px; border-radius:4px;
                  margin-bottom:2px; white-space:nowrap; box-shadow:0 2px 8px rgba(0,0,0,0.75);">
        DEST
      </div>
      <svg width="34" height="42" viewBox="0 0 34 42" style="filter:drop-shadow(0 0 4px rgba(255,255,255,0.65)) drop-shadow(0 3px 5px rgba(0,0,0,0.8));">
        <path d="M17 1.5C8.9 1.5 2.5 7.9 2.5 16c0 10.2 14.5 23.5 14.5 23.5S31.5 26.2 31.5 16C31.5 7.9 25.1 1.5 17 1.5z"
              fill="#ef4444" stroke="#ffffff" stroke-width="2.6"/>
        <circle class="dest-dot" cx="17" cy="16" r="5.5" fill="#0b1220" stroke="#4ade80" stroke-width="2"/>
      </svg>
    </div>
  `;
  const badgeEl = root.querySelector('.dest-badge') as HTMLDivElement;
  const circleEl = root.querySelector('.dest-dot') as SVGCircleElement;
  return { root, badgeEl, circleEl };
}

export const FlightMap = memo(function FlightMap({
  theme,
  nightHighContrast,
  satelliteMap,
  proLayer,
  flightMode,
  isSimulating,
  simSpeedMultiplier,
  autoSnapLanding,
  avoidControlledAirspace,
  emergencyDirectionsEnabled,
  showGlideRing,
  glideRadiusMiles,
  aircraft,
  airports,
  position,
  destination,
  snappedLandingZone,
  headingDeg,
  headingDisplayDeg,
  useMagneticHeading,
  nextCueLabel,
  distanceToDestMi,
  safeRangeMiles,
  routeWaypoints,
  manualPitStopCodes,
  divertTarget,
  pins,
  liveAirspaceGeoJson,
  liveTfrGeoJson,
  offlineCacheLabel,
  isOffline,
  feedStatus,
  feedStatusNote,
  onRetryLiveFeeds,
  personalLzCount,
  boardCollapsed,
  plannedMiles,
  legendOpen,
  searchSheetOpen,
  pitstopSheetOpen,
  reportSheetOpen,
  searchedTarget,
  mapFocusRequest,
  mapToast,
  onDismissToast,
  onMapClickSetDestination,
  onSelectAirportDirect,
  onToggleManualPitStop,
  onAddInFlightPitStop,
  onGoDirectToPitStop,
  onSubmitPilotReport,
  onRequestReportPin,
  onToggleSatelliteMap,
  onCycleSimSpeed,
  onToggleSimulate,
  onEmergencyDivert,
  onCancelDivert,
  onEndTrip,
  onOpenPersonalLzs,
  onOpenPreflight,
  onToggleBoardCollapsed,
  onSetLegendOpen,
  onSetSearchSheetOpen,
  onSetPitstopSheetOpen,
  onSetReportSheetOpen,
  onSearchSelectAirport,
  onSearchSelectCoordinates,
  onClearSearchedTarget,
  onViewportBoundsChange,
}: FlightMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);

  const planeMarkerRef = useRef<maplibregl.Marker | null>(null);
  const planeElRef = useRef<HTMLDivElement | null>(null);

  const destMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destDomRef = useRef<{
    root: HTMLDivElement;
    badgeEl: HTMLDivElement;
    circleEl: SVGCircleElement;
  } | null>(null);
  const lastDestLabelRef = useRef<string>('');

  // Cache last glide-ring & fuel-range parameters to avoid redundant WebGL setData() calls when stationary
  const lastGlideRingRef = useRef<{
    lat: number;
    lon: number;
    r: number;
    show: boolean;
    styleVer: number;
  } | null>(null);
  const lastFuelRingRef = useRef<{ lat: number; lon: number; r: number; styleVer: number } | null>(
    null
  );

  const airportsRef = useRef<PitStop[]>(airports);
  const manualPitStopCodesRef = useRef<string[]>(manualPitStopCodes);
  const onViewportBoundsChangeRef = useRef(onViewportBoundsChange);
  const viewportDebounceRef = useRef<number | null>(null);
  const activeAirportPopupRef = useRef<maplibregl.Popup | null>(null);
  const pinMarkersRef = useRef<maplibregl.Marker[]>([]);
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const flightModeRef = useRef<FlightMode>(flightMode);
  const prevFlightModeRef = useRef<FlightMode>(flightMode);
  const initialZoomAnimUntilRef = useRef<number>(0);
  const aircraftRef = useRef<AircraftProfile>(aircraft);
  const avoidControlledRef = useRef<boolean>(avoidControlledAirspace);
  const themeRef = useRef<'day' | 'night'>(theme);
  const nightHcRef = useRef<boolean>(nightHighContrast);
  const onDestClickRef = useRef(onMapClickSetDestination);
  const onAirportSelectRef = useRef(onSelectAirportDirect);
  const onTogglePitStopRef = useRef(onToggleManualPitStop);
  const onRequestReportPinRef = useRef(onRequestReportPin);

  const [isFollowing, setIsFollowing] = useState(true);
  const [trackUp, setTrackUp] = useState(false);
  const [sectionalMap, setSectionalMap] = useState(false);
  const [radarMap, setRadarMap] = useState(false);
  const [pitstopFilter, setPitstopFilter] = useState<'all' | 'fuel' | 'craft'>('all');
  const [feedBannerExpanded, setFeedBannerExpanded] = useState(false);
  const [styleVersion, setStyleVersion] = useState(0);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [mapSearchFaaMatches, setMapSearchFaaMatches] = useState<PitStop[]>([]);
  const [mapSearchPlaces, setMapSearchPlaces] = useState<GeocodedPlaceResult[]>([]);
  const [mapSearchLoading, setMapSearchLoading] = useState(false);
  const [mapSearchSnappingId, setMapSearchSnappingId] = useState<string | null>(null);
  const [mapSearchError, setMapSearchError] = useState<string | null>(null);

  const isNightHc = theme === 'night' && nightHighContrast;
  void onEndTrip;

  flightModeRef.current = flightMode;
  aircraftRef.current = aircraft;
  airportsRef.current = airports;
  manualPitStopCodesRef.current = manualPitStopCodes;
  onViewportBoundsChangeRef.current = onViewportBoundsChange;
  avoidControlledRef.current = avoidControlledAirspace;
  themeRef.current = theme;
  nightHcRef.current = nightHighContrast;
  onDestClickRef.current = onMapClickSetDestination;
  onAirportSelectRef.current = onSelectAirportDirect;
  onTogglePitStopRef.current = onToggleManualPitStop;
  onRequestReportPinRef.current = onRequestReportPin;

  const nearbyPitStops = useMemo(() => {
    if (!pitstopSheetOpen) return [];
    const sorted = getNearbyPitStopsSorted(
      position[0],
      position[1],
      aircraft,
      avoidControlledAirspace,
      airports
    );
    if (pitstopFilter === 'fuel') return sorted.filter((item) => item.hasFuel);
    if (pitstopFilter === 'craft') return sorted.filter((item) => item.fitsCraft);
    return sorted;
  }, [pitstopSheetOpen, pitstopFilter, position, aircraft, avoidControlledAirspace, airports]);

  // On entering Travel Mode, smoothly zoom in to aircraft icon (still freely zoomable mid-flight!)
  useEffect(() => {
    const map = mapRef.current;
    const prevMode = prevFlightModeRef.current;
    prevFlightModeRef.current = flightMode;

    if (flightMode === 'travel') {
      setIsFollowing(true);
      setTrackUp(true);
      if (prevMode !== 'travel' && map) {
        const targetZoom = Math.max(map.getZoom(), 12.6);
        initialZoomAnimUntilRef.current = Date.now() + 750;
        map.easeTo({
          center: [position[1], position[0]],
          zoom: targetZoom,
          bearing: headingDeg,
          padding: { top: 72, bottom: 68, left: 0, right: 0 },
          duration: 700,
        });
      }
    } else {
      setTrackUp(false);
      onSetPitstopSheetOpen(false);
      if (prevMode === 'travel' && map) {
        initialZoomAnimUntilRef.current = Date.now() + 550;
        map.easeTo({
          bearing: 0,
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
          duration: 500,
        });
      }
    }
  }, [flightMode]);

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getBasemapStyleUrl(theme),
      center: [position[1], position[0]],
      zoom: 8.8,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    // Only pause follow-cam on manual pan drag — zooming stays centered & unlocked!
    map.on('dragstart', () => {
      setIsFollowing(false);
    });

    // Debounced viewport-driven FAA airport streaming ("search as you pan" anywhere in the US)
    const notifyViewport = () => {
      if (viewportDebounceRef.current) {
        window.clearTimeout(viewportDebounceRef.current);
      }
      viewportDebounceRef.current = window.setTimeout(() => {
        const b = map.getBounds();
        if (!b) return;
        onViewportBoundsChangeRef.current(
          b.getSouth(),
          b.getWest(),
          b.getNorth(),
          b.getEast(),
          map.getZoom()
        );
      }, 420);
    };
    map.on('moveend', notifyViewport);
    map.once('load', notifyViewport);

    // Helper to lazily build a single interactive airport popup on click (60 FPS optimization!)
    const openAirportPopup = (stop: PitStop) => {
      activeAirportPopupRef.current?.remove();
      const isPitStop = manualPitStopCodesRef.current.includes(stop.code);
      const fitsCraft = isLandingSpotSuitableForCraft(stop, aircraftRef.current);
      const isUnverified = stop.dataSource === 'osm_unverified';
      const isCrowdsourced = stop.dataSource === 'crowdsourced_public';
      const isFaa = stop.dataSource === 'faa_public';

      const badgeBg = isUnverified
        ? '#d97706'
        : isCrowdsourced
        ? '#0d9488'
        : isFaa
        ? '#0284c7'
        : stop.isFreeLanding
        ? '#16803c'
        : '#d97706';

      const popupContent = document.createElement('div');
      popupContent.style.fontFamily = 'monospace';
      popupContent.style.fontSize = '12px';
      popupContent.innerHTML = `
        <div style="font-weight:700;">${escapeHtml(stop.code)} — ${escapeHtml(stop.name)}</div>
        <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:3px;">
          <span style="padding:1px 5px; border-radius:3px; font-size:10px; font-weight:700; background:${badgeBg}; color:#fff;">
            ${escapeHtml(stop.landingFeeNote)}
          </span>
          <span style="padding:1px 5px; border-radius:3px; font-size:10px; font-weight:700; background:${fitsCraft ? '#0e5a6d' : '#b91c1c'}; color:#fff;">
            ${fitsCraft ? 'FITS CRAFT' : 'CHECK CRAFT FIT'}
          </span>
        </div>
        <div style="font-size:11px; margin-top:4px;">Surface: ${escapeHtml(stop.surface)} (${stop.runwayLengthFt} ft) · Elev: ${stop.elevationFt} ft</div>
        <div style="font-size:11px;">CTAF: <strong>${escapeHtml(stop.ctafFreq)}</strong> · Fuel: ${escapeHtml(stop.fuelType)}</div>
        <div style="font-size:11px; margin-top:4px; opacity:0.85;">${escapeHtml(stop.notes)}</div>
        <div style="display:flex; flex-direction:column; gap:5px; margin-top:7px;">
          <button type="button" class="fly-here-btn" style="width:100%; padding:5px 8px; border-radius:6px; border:2px solid #1b1f24; background:#16803c; color:#fff; font-weight:700; font-size:11px; cursor:pointer;">
            SET AS DESTINATION
          </button>
          <button type="button" class="pitstop-btn" style="width:100%; padding:5px 8px; border-radius:6px; border:2px solid #1b1f24; background:${isPitStop ? '#d9381e' : '#f5b700'}; color:${isPitStop ? '#fff' : '#111317'}; font-weight:700; font-size:11px; cursor:pointer;">
            ${isPitStop ? 'REMOVE FUEL PITSTOP' : '+ ADD OPTIONAL FUEL PITSTOP'}
          </button>
          ${
            /^[A-Z0-9]{3,4}$/.test(stop.code)
              ? `<a href="https://www.airnav.com/airport/${encodeURIComponent(stop.code)}" target="_blank" rel="noopener noreferrer" style="display:block; text-align:center; padding:4px 8px; border-radius:6px; border:1px solid #1b1f24; background:#e7decb; color:#111317; font-weight:700; font-size:10px; text-decoration:none;">FAA RUNWAYS / FREQS / DIAGRAM ↗</a>`
              : ''
          }
        </div>
      `;

      const popup = new maplibregl.Popup({ offset: 12, maxWidth: '275px' })
        .setLngLat([stop.lon, stop.lat])
        .setDOMContent(popupContent)
        .addTo(map);
      activeAirportPopupRef.current = popup;

      const flyBtn = popupContent.querySelector('.fly-here-btn') as HTMLButtonElement | null;
      const pitBtn = popupContent.querySelector('.pitstop-btn') as HTMLButtonElement | null;
      flyBtn?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onAirportSelectRef.current(stop);
        popup.remove();
      });
      pitBtn?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onTogglePitStopRef.current(stop);
        popup.remove();
      });
    };

    map.on('click', (e) => {
      // 0. Check GPU WebGL airport markers first (works in both Planning & Travel mode!)
      const airportLayers = ['airports-label', 'airports-circle'].filter((id) =>
        Boolean(map.getLayer(id))
      );
      if (airportLayers.length > 0) {
        const airportHits = map.queryRenderedFeatures(e.point, { layers: airportLayers });
        if (airportHits.length > 0) {
          const hitCode = String(airportHits[0].properties?.code ?? '');
          const stop = airportsRef.current.find((a) => a.code === hitCode);
          if (stop) {
            openAirportPopup(stop);
            return;
          }
        }
      }

      if (flightModeRef.current === 'travel') return;

      // 1. Check live TFR polygon clicks first
      const tfrHits = map.getLayer('live-tfr-fill')
        ? map.queryRenderedFeatures(e.point, { layers: ['live-tfr-fill'] })
        : [];
      if (tfrHits.length > 0) {
        const props = (tfrHits[0].properties ?? {}) as Record<string, unknown>;
        const notam = escapeHtml(String(props.NOTAM || props.notam_id || props.id || 'ACTIVE TFR'));
        const name = escapeHtml(String(props.NAME || props.name || props.TYPE || 'FAA Temporary Flight Restriction'));
        const desc = escapeHtml(
          String(props.DESCRIPTION || props.description || 'Verify official TFR NOTAM boundaries & times at tfr.faa.gov.')
        );
        new maplibregl.Popup({ closeButton: true, maxWidth: '280px' })
          .setLngLat(e.lngLat)
          .setHTML(`
            <div style="font-family:monospace; font-size:12px;">
              <div style="display:inline-block; background:#dc2626; color:#fff; padding:2px 6px; border-radius:4px; font-weight:700; font-size:10px; margin-bottom:4px;">
                PROHIBITED — FAA TFR (§ 103.20)
              </div>
              <div style="font-weight:700;">${name} (${notam})</div>
              <div style="margin-top:4px; font-size:11px; opacity:0.9;">${desc}</div>
            </div>
          `)
          .addTo(map);
        return;
      }

      // 2. Check starter hazard ring clicks
      const features = map.getLayer('hazard-fill')
        ? map.queryRenderedFeatures(e.point, { layers: ['hazard-fill'] })
        : [];
      if (features.length > 0 && features[0].properties?.id) {
        const zone = STARTER_HAZARD_ZONES.find((z) => z.id === features[0].properties?.id);
        if (zone) {
          const perm = evaluateAirspacePermission(
            zone,
            aircraftRef.current,
            avoidControlledRef.current
          );
          const badgeBg =
            perm.status === 'PROHIBITED'
              ? '#d9381e'
              : perm.status === 'CLEARANCE_REQ'
              ? '#d97706'
              : '#0e5a6d';

          new maplibregl.Popup({ closeButton: true, maxWidth: '285px' })
            .setLngLat(e.lngLat)
            .setHTML(`
              <div style="font-family:monospace; font-size:12px;">
                <div style="display:inline-block; background:${badgeBg}; color:#fff; padding:2px 6px; border-radius:4px; font-weight:700; font-size:10px; margin-bottom:4px;">
                  ${escapeHtml(perm.shortVerdict)}
                </div>
                <div style="font-weight:700;">${escapeHtml(zone.name)}</div>
                <div style="font-size:11px; opacity:0.85;">Floor: ${escapeHtml(zone.floorFt)} · Ceiling: ${escapeHtml(zone.ceilingFt)}</div>
                <div style="margin-top:4px; font-size:11px;"><strong>Your Aircraft:</strong> ${escapeHtml(perm.detailMessage)}</div>
                <div style="margin-top:5px; font-size:10px; opacity:0.8;">Tap outside this ring to drop a route pin.</div>
              </div>
            `)
            .addTo(map);
          return;
        }
      }

      // 3. Check live FAA Class Airspace & Special Use Airspace (SUA) polygon clicks
      const liveAirHits = map.getLayer('live-airspace-fill')
        ? map.queryRenderedFeatures(e.point, { layers: ['live-airspace-fill'] })
        : [];
      if (liveAirHits.length > 0) {
        const props = (liveAirHits[0].properties ?? {}) as Record<string, unknown>;
        const isSua = String(props.SOURCE_LAYER || '').toUpperCase() === 'SUA' || Boolean(props.TYPE_CODE);
        const typeCode = String(props.TYPE_CODE || '').toUpperCase();
        const airClass = String(props.CLASS || '').toUpperCase();
        const airName = escapeHtml(String(props.NAME || 'FAA Airspace'));
        const lowerVal = String(props.LOWER_VAL ?? 'SFC');
        const lowerCode = String(props.LOWER_CODE || props.LOWER_UOM || '');
        const upperVal = String(props.UPPER_VAL ?? 'VERIFY');
        const upperCode = String(props.UPPER_CODE || props.UPPER_UOM || '');
        const floorTxt = escapeHtml(lowerVal === '0' || lowerCode === 'SFC' ? 'Surface (SFC)' : `${lowerVal} ${lowerCode}`.trim());
        const ceilTxt = escapeHtml(`${upperVal} ${upperCode}`.trim());

        let badgeBg = '#1d4ed8';
        let badgeTxt = `CLASS ${airClass || 'AIRSPACE'}`;
        let part103Note = 'Verify exact airspace shelf & ATC authorization before entering (14 CFR § 103.17).';

        if (isSua) {
          if (typeCode === 'P') {
            badgeBg = '#b91c1c';
            badgeTxt = 'PROHIBITED AREA (§ 103.19)';
            part103Note = 'Flight strictly prohibited at all times — never enter.';
          } else if (typeCode === 'R') {
            badgeBg = '#dc2626';
            badgeTxt = 'RESTRICTED AREA (§ 103.19)';
            part103Note = 'Do NOT enter when active without controlling agency permission. Verify status via NOTAMs/FSS.';
          } else if (typeCode === 'MOA') {
            badgeBg = '#d97706';
            badgeTxt = 'MILITARY OPERATIONS AREA (MOA)';
            part103Note = 'High-speed military jet activity possible — exercise extreme vigilance & check active hours.';
          } else {
            badgeBg = '#ea580c';
            badgeTxt = `SPECIAL USE AIRSPACE (${escapeHtml(typeCode || 'SUA')})`;
            part103Note = 'Special Use Airspace — verify active times and hazards via official FAA NOTAMs.';
          }
        } else if (airClass === 'B' || airClass === 'C' || airClass === 'D') {
          badgeBg = airClass === 'B' ? '#1d4ed8' : airClass === 'C' ? '#a21caf' : '#0369a1';
          badgeTxt = `CLASS ${airClass} AIRSPACE (§ 103.17)`;
          part103Note = 'Part 103 ultralights require prior ATC authorization to operate inside Class B, C, or D airspace.';
        } else if (airClass === 'E') {
          badgeBg = '#7e22ce';
          badgeTxt = 'CLASS E AIRSPACE';
          part103Note = 'Surface Class E designated for an airport requires prior ATC authorization for Part 103 (§ 103.17).';
        }

        new maplibregl.Popup({ closeButton: true, maxWidth: '285px' })
          .setLngLat(e.lngLat)
          .setHTML(`
            <div style="font-family:monospace; font-size:12px;">
              <div style="display:inline-block; background:${badgeBg}; color:#fff; padding:2px 6px; border-radius:4px; font-weight:700; font-size:10px; margin-bottom:4px;">
                ${badgeTxt}
              </div>
              <div style="font-weight:700;">${airName}</div>
              <div style="font-size:11px; opacity:0.88;">Floor: ${floorTxt} · Ceiling: ${ceilTxt}</div>
              <div style="margin-top:4px; font-size:11px;">${part103Note}</div>
              <div style="margin-top:4px; font-size:10px; opacity:0.75;">Source: FAA AIS Public Domain</div>
            </div>
          `)
          .addTo(map);
        return;
      }

      onDestClickRef.current(e.lngLat.lat, e.lngLat.lng);
    });

    map.on('style.load', () => {
      if (themeRef.current === 'night' && nightHcRef.current) {
        applyNightBasemapBoost(map);
      }
      styleReadyRef.current = true;
      lastGlideRingRef.current = null;
      lastFuelRingRef.current = null;
      setStyleVersion((v) => v + 1);
    });

    mapRef.current = map;

    return () => {
      planeMarkerRef.current?.remove();
      destMarkerRef.current?.remove();
      searchMarkerRef.current?.remove();
      pinMarkersRef.current.forEach((m) => m.remove());
      if (viewportDebounceRef.current) {
        window.clearTimeout(viewportDebounceRef.current);
      }
      activeAirportPopupRef.current?.remove();
      map.remove();
      mapRef.current = null;
      planeMarkerRef.current = null;
      destMarkerRef.current = null;
    };
  }, []);

  // Swap Day/Night basemap cleanly (also reloads style if toggling Night High-Contrast off/on in Night mode)
  const initialThemeRef = useRef(theme);
  const initialNightHcRef = useRef(nightHighContrast);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const themeChanged = initialThemeRef.current !== theme;
    const hcChangedInNight = theme === 'night' && initialNightHcRef.current !== nightHighContrast;
    initialThemeRef.current = theme;
    initialNightHcRef.current = nightHighContrast;
    if (!themeChanged && !hcChangedInNight) return;
    styleReadyRef.current = false;
    map.setStyle(getBasemapStyleUrl(theme));
  }, [theme, nightHighContrast]);

  // PERF EFFECT 0: Esri World Imagery Satellite Layer (inserted beneath all aviation overlays, zero flicker!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    if (!map.getSource('satellite-imagery')) {
      map.addSource('satellite-imagery', {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution:
          'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> — Esri, Maxar, Earthstar Geographics',
      });
    }

    if (!map.getLayer('satellite-layer')) {
      const beforeLayerId = map.getLayer('hazard-fill') ? 'hazard-fill' : undefined;
      map.addLayer(
        {
          id: 'satellite-layer',
          type: 'raster',
          source: 'satellite-imagery',
          layout: {
            visibility: satelliteMap ? 'visible' : 'none',
          },
          paint: {
            'raster-opacity': 1,
          },
        },
        beforeLayerId
      );
    } else {
      map.setLayoutProperty('satellite-layer', 'visibility', satelliteMap ? 'visible' : 'none');
    }
  }, [styleVersion, satelliteMap]);

  useEffect(() => {
    if (satelliteMap) setSectionalMap(false);
  }, [satelliteMap]);

  // PERF EFFECT 0B: Official FAA AIS VFR Sectional Chart Raster Overlay (minzoom 8, maxzoom 12 with crisp over-zoom)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    if (!map.getSource('faa-vfr-sectional')) {
      map.addSource('faa-vfr-sectional', {
        type: 'raster',
        tiles: [
          'https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/VFR_Sectional/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        minzoom: 8,
        maxzoom: 12,
        attribution: 'Official VFR Sectional Chart — FAA Aeronautical Information Services (Public Domain)',
      });
    }

    if (!map.getLayer('faa-sectional-layer')) {
      const beforeLayerId = map.getLayer('hazard-fill') ? 'hazard-fill' : undefined;
      map.addLayer(
        {
          id: 'faa-sectional-layer',
          type: 'raster',
          source: 'faa-vfr-sectional',
          layout: {
            visibility: sectionalMap ? 'visible' : 'none',
          },
          paint: {
            'raster-opacity': isNightHc ? 0.82 : 0.94,
          },
        },
        beforeLayerId
      );
    } else {
      map.setLayoutProperty('faa-sectional-layer', 'visibility', sectionalMap ? 'visible' : 'none');
      map.setPaintProperty('faa-sectional-layer', 'raster-opacity', isNightHc ? 0.82 : 0.94);
    }
  }, [styleVersion, sectionalMap, isNightHc]);

  // PERF EFFECT 0C: Live Public-Domain NEXRAD Base Reflectivity Weather Radar (Iowa Environmental Mesonet)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    if (!map.getSource('nexrad-radar')) {
      const fiveMinBucket = Math.floor(Date.now() / 300000);
      map.addSource('nexrad-radar', {
        type: 'raster',
        tiles: [
          `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png?t=${fiveMinBucket}`,
        ],
        tileSize: 256,
        maxzoom: 12,
        attribution: 'NEXRAD Base Reflectivity — Iowa Environmental Mesonet / NOAA',
      });
    }

    if (!map.getLayer('nexrad-radar-layer')) {
      const beforeLayerId = map.getLayer('live-airspace-fill')
        ? 'live-airspace-fill'
        : map.getLayer('hazard-fill')
          ? 'hazard-fill'
          : undefined;
      map.addLayer(
        {
          id: 'nexrad-radar-layer',
          type: 'raster',
          source: 'nexrad-radar',
          layout: {
            visibility: radarMap ? 'visible' : 'none',
          },
          paint: {
            'raster-opacity': isNightHc ? 0.72 : 0.62,
          },
        },
        beforeLayerId
      );
    } else {
      map.setLayoutProperty('nexrad-radar-layer', 'visibility', radarMap ? 'visible' : 'none');
      map.setPaintProperty('nexrad-radar-layer', 'raster-opacity', isNightHc ? 0.72 : 0.62);
    }
  }, [styleVersion, radarMap, isNightHc]);

  // PERF EFFECT 1: Static Hazard Zones — built ONCE per style/theme, NEVER rebuilt on aircraft movement!
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    const hazardGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: STARTER_HAZARD_ZONES.map((hz) => ({
        type: 'Feature',
        properties: { id: hz.id, kind: hz.kind },
        geometry: {
          type: 'Polygon',
          coordinates: [makeCirclePolygon(hz.lat, hz.lon, hz.radiusMiles, 44)],
        },
      })),
    };

    const fillColors = isNightHc
      ? [
          'match',
          ['get', 'kind'],
          'restricted', '#ff4d4f',
          'tfr', '#ff3b30',
          'class_b', '#38bdf8',
          'class_c', '#60a5fa',
          'class_d', '#22d3ee',
          'class_e_sfc', '#e879f9',
          'congested', '#fbbf24',
          'ridge_rotor', '#fb7185',
          '#94a3b8',
        ]
      : [
          'match',
          ['get', 'kind'],
          'restricted', '#b91c1c',
          'tfr', '#dc2626',
          'class_b', '#2563eb',
          'class_c', '#0284c7',
          'class_d', '#38bdf8',
          'class_e_sfc', '#c026d3',
          'congested', '#f59e0b',
          'ridge_rotor', '#ef4444',
          '#64748b',
        ];

    const outlineColors = isNightHc
      ? [
          'match',
          ['get', 'kind'],
          'restricted', '#ff7875',
          'tfr', '#ff6b6b',
          'class_b', '#7dd3fc',
          'class_c', '#93c5fd',
          'class_d', '#67e8f9',
          'class_e_sfc', '#f0abfc',
          'congested', '#fde047',
          'ridge_rotor', '#fda4af',
          '#cbd5e1',
        ]
      : [
          'match',
          ['get', 'kind'],
          'restricted', '#991b1b',
          'tfr', '#b91c1c',
          'class_b', '#1d4ed8',
          'class_c', '#0369a1',
          'class_d', '#0284c7',
          'class_e_sfc', '#a21caf',
          'congested', '#d97706',
          'ridge_rotor', '#dc2626',
          '#475569',
        ];

    if (map.getSource('flapmaps-hazards')) {
      (map.getSource('flapmaps-hazards') as maplibregl.GeoJSONSource).setData(hazardGeoJson);
      map.setPaintProperty('hazard-fill', 'fill-color', fillColors);
      map.setPaintProperty('hazard-outline', 'line-color', outlineColors);
      map.setPaintProperty('hazard-outline', 'line-width', isNightHc ? 2.8 : 2.2);
    } else {
      map.addSource('flapmaps-hazards', { type: 'geojson', data: hazardGeoJson });
      map.addLayer({
        id: 'hazard-fill',
        type: 'fill',
        source: 'flapmaps-hazards',
        paint: {
          'fill-color': fillColors as maplibregl.ExpressionSpecification,
          'fill-opacity': isNightHc ? 0.23 : 0.16,
        },
      });
      map.addLayer({
        id: 'hazard-outline',
        type: 'line',
        source: 'flapmaps-hazards',
        paint: {
          'line-color': outlineColors as maplibregl.ExpressionSpecification,
          'line-width': isNightHc ? 2.8 : 2.2,
          'line-dasharray': [3, 2],
        },
      });
    }
  }, [styleVersion, isNightHc]);

  // PERF EFFECT 2: Live FAA Airspace & Live TFR Polygons — only updates when feeds or theme change!
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    const airData: GeoJSON.FeatureCollection =
      liveAirspaceGeoJson && Array.isArray(liveAirspaceGeoJson.features)
        ? liveAirspaceGeoJson
        : { type: 'FeatureCollection', features: [] };

    const airLineColor = isNightHc
      ? ([
          'case',
          ['==', ['upcase', ['coalesce', ['get', 'TYPE_CODE'], '']], 'P'], '#ff3b30',
          ['==', ['upcase', ['coalesce', ['get', 'TYPE_CODE'], '']], 'R'], '#f97316',
          ['==', ['upcase', ['coalesce', ['get', 'TYPE_CODE'], '']], 'MOA'], '#facc15',
          ['==', ['upcase', ['coalesce', ['get', 'SOURCE_LAYER'], '']], 'SUA'], '#fb923c',
          [
            'match',
            ['upcase', ['coalesce', ['get', 'CLASS'], '']],
            'B', '#38bdf8',
            'C', '#e879f9',
            'D', '#22d3ee',
            'E', '#c084fc',
            '#60a5fa',
          ],
        ] as maplibregl.ExpressionSpecification)
      : ([
          'case',
          ['==', ['upcase', ['coalesce', ['get', 'TYPE_CODE'], '']], 'P'], '#b91c1c',
          ['==', ['upcase', ['coalesce', ['get', 'TYPE_CODE'], '']], 'R'], '#dc2626',
          ['==', ['upcase', ['coalesce', ['get', 'TYPE_CODE'], '']], 'MOA'], '#d97706',
          ['==', ['upcase', ['coalesce', ['get', 'SOURCE_LAYER'], '']], 'SUA'], '#ea580c',
          [
            'match',
            ['upcase', ['coalesce', ['get', 'CLASS'], '']],
            'B', '#1d4ed8',
            'C', '#a21caf',
            'D', '#0369a1',
            'E', '#7e22ce',
            '#2563eb',
          ],
        ] as maplibregl.ExpressionSpecification);

    const airFillOpacity = proLayer ? (isNightHc ? 0.14 : 0.1) : isNightHc ? 0.09 : 0.06;
    const airWidth = proLayer ? (isNightHc ? 2.6 : 2.1) : isNightHc ? 1.9 : 1.4;
    const airOpacity = proLayer ? (isNightHc ? 0.95 : 0.88) : isNightHc ? 0.78 : 0.58;

    if (map.getSource('live-airspace')) {
      (map.getSource('live-airspace') as maplibregl.GeoJSONSource).setData(airData);
      if (map.getLayer('live-airspace-fill')) {
        map.setPaintProperty('live-airspace-fill', 'fill-color', airLineColor);
        map.setPaintProperty('live-airspace-fill', 'fill-opacity', airFillOpacity);
      }
      map.setPaintProperty('live-airspace-line', 'line-color', airLineColor);
      map.setPaintProperty('live-airspace-line', 'line-width', airWidth);
      map.setPaintProperty('live-airspace-line', 'line-opacity', airOpacity);
    } else {
      map.addSource('live-airspace', { type: 'geojson', data: airData });
      map.addLayer({
        id: 'live-airspace-fill',
        type: 'fill',
        source: 'live-airspace',
        paint: {
          'fill-color': airLineColor,
          'fill-opacity': airFillOpacity,
        },
      });
      map.addLayer({
        id: 'live-airspace-line',
        type: 'line',
        source: 'live-airspace',
        paint: {
          'line-color': airLineColor,
          'line-width': airWidth,
          'line-opacity': airOpacity,
        },
      });
    }

    const tfrData: GeoJSON.FeatureCollection =
      liveTfrGeoJson && Array.isArray(liveTfrGeoJson.features)
        ? liveTfrGeoJson
        : { type: 'FeatureCollection', features: [] };

    if (map.getSource('live-tfrs')) {
      (map.getSource('live-tfrs') as maplibregl.GeoJSONSource).setData(tfrData);
    } else {
      map.addSource('live-tfrs', { type: 'geojson', data: tfrData });
      map.addLayer({
        id: 'live-tfr-fill',
        type: 'fill',
        source: 'live-tfrs',
        paint: {
          'fill-color': isNightHc ? '#ff3b30' : '#dc2626',
          'fill-opacity': isNightHc ? 0.34 : 0.28,
        },
      });
      map.addLayer({
        id: 'live-tfr-outline',
        type: 'line',
        source: 'live-tfrs',
        paint: {
          'line-color': isNightHc ? '#ff6b6b' : '#ff3b30',
          'line-width': isNightHc ? 3.5 : 3.0,
        },
      });
    }
  }, [styleVersion, liveAirspaceGeoJson, liveTfrGeoJson, proLayer, isNightHc]);

  // PERF EFFECT 3: Active VFR Route Line (with luminous high-contrast Night Mode halo!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    const routeCoords = routeWaypoints.map(([lat, lon]) => [
      Math.round(lon * 1e5) / 1e5,
      Math.round(lat * 1e5) / 1e5,
    ]);
    const routeGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features:
        routeCoords.length >= 2
          ? [
              {
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: routeCoords },
              },
            ]
          : [],
    };

    if (map.getSource('vfr-route')) {
      (map.getSource('vfr-route') as maplibregl.GeoJSONSource).setData(routeGeoJson);
      if (map.getLayer('vfr-route-halo')) {
        map.setPaintProperty('vfr-route-halo', 'line-opacity', isNightHc ? 0.45 : 0);
      }
      if (map.getLayer('vfr-route-core')) {
        map.setPaintProperty('vfr-route-core', 'line-color', isNightHc ? '#ffd60a' : '#f5b700');
        map.setPaintProperty('vfr-route-core', 'line-width', isNightHc ? 4.0 : 3.4);
      }
    } else {
      map.addSource('vfr-route', { type: 'geojson', data: routeGeoJson });
      map.addLayer({
        id: 'vfr-route-halo',
        type: 'line',
        source: 'vfr-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 9,
          'line-opacity': isNightHc ? 0.45 : 0,
        },
      });
      map.addLayer({
        id: 'vfr-route-casing',
        type: 'line',
        source: 'vfr-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#05070a',
          'line-width': 6.2,
          'line-opacity': 0.88,
        },
      });
      map.addLayer({
        id: 'vfr-route-core',
        type: 'line',
        source: 'vfr-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': isNightHc ? '#ffd60a' : '#f5b700',
          'line-width': isNightHc ? 4.0 : 3.4,
        },
      });
    }
  }, [styleVersion, routeWaypoints, isNightHc]);

  // PERF EFFECT 4: Emergency Divert Line (only updates when divertTarget is active or just cleared)
  const hadDivertRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    if (!divertTarget && !hadDivertRef.current && map.getSource('divert-route')) return;
    hadDivertRef.current = Boolean(divertTarget);

    const divertGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: divertTarget
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [position[1], position[0]],
                  [divertTarget[1], divertTarget[0]],
                ],
              },
            },
          ]
        : [],
    };

    if (map.getSource('divert-route')) {
      (map.getSource('divert-route') as maplibregl.GeoJSONSource).setData(divertGeoJson);
    } else {
      map.addSource('divert-route', { type: 'geojson', data: divertGeoJson });
      map.addLayer({
        id: 'divert-route-casing',
        type: 'line',
        source: 'divert-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': isNightHc ? 6.5 : 5.5,
          'line-opacity': isNightHc ? 0.75 : 0.45,
        },
      });
      map.addLayer({
        id: 'divert-route-line',
        type: 'line',
        source: 'divert-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': isNightHc ? '#ff453a' : '#ef4444',
          'line-width': 4,
          'line-dasharray': [2, 2],
        },
      });
    }
  }, [styleVersion, divertTarget, position, isNightHc]);

  // Render ALL Airports / Landing Zones via Single GPU WebGL Layer (60 FPS for 650+ nationwide strips!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    const manualSet = new Set(manualPitStopCodes);

    const features: GeoJSON.Feature<GeoJSON.Point>[] = airports.map((stop) => {
      const isPitStop = manualSet.has(stop.code);
      const fitsCraft = isLandingSpotSuitableForCraft(stop, aircraft);
      const ds = stop.dataSource ?? 'curated';

      const color = isPitStop
        ? '#38bdf8'
        : ds === 'personal_lz'
        ? '#c084fc'
        : ds === 'backcountry_public'
        ? '#fb923c'
        : ds === 'crowdsourced_public'
        ? '#14b8a6'
        : ds === 'faa_public'
        ? '#38bdf8'
        : ds === 'osm_unverified'
        ? '#fbbf24'
        : stop.isFreeLanding
        ? '#22c55e'
        : '#f5b700';

      const prefix = isPitStop
        ? '⛽ '
        : ds === 'personal_lz'
        ? '★ '
        : ds === 'backcountry_public'
        ? '⛰ '
        : ds === 'crowdsourced_public'
        ? '✦ '
        : '';

      const priority =
        isPitStop || ds === 'personal_lz'
          ? 1
          : ds === 'curated' || ds === 'crowdsourced_public' || ds === 'backcountry_public'
          ? 2
          : fitsCraft
          ? 3
          : 4;

      return {
        type: 'Feature',
        properties: {
          code: stop.code,
          label: `${prefix}${stop.code}${ds === 'osm_unverified' ? '?' : ''}`,
          color,
          priority,
          opacity: fitsCraft ? 1 : 0.72,
        },
        geometry: {
          type: 'Point',
          coordinates: [stop.lon, stop.lat],
        },
      };
    });

    const fc: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features,
    };

    const existing = map.getSource('airports-src') as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(fc);
    } else {
      map.addSource('airports-src', { type: 'geojson', data: fc });
      map.addLayer({
        id: 'airports-circle',
        type: 'circle',
        source: 'airports-src',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 3.5, 8, 5.5, 11, 7],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#0b1220',
          'circle-stroke-width': isNightHc || satelliteMap ? 2 : 1.5,
          'circle-opacity': ['get', 'opacity'],
        },
      });
      map.addLayer({
        id: 'airports-label',
        type: 'symbol',
        source: 'airports-src',
        minzoom: 6.2,
        layout: {
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Bold', 'Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 6.5, 9.5, 9.5, 11, 12, 12],
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
          'symbol-sort-key': ['get', 'priority'],
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          'text-padding': 2,
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': '#0b1220',
          'text-halo-width': 2.2,
          'text-opacity': ['get', 'opacity'],
        },
      });

      map.on('mouseenter', 'airports-circle', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'airports-circle', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('mouseenter', 'airports-label', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'airports-label', () => {
        map.getCanvas().style.cursor = '';
      });
    }
  }, [styleVersion, airports, manualPitStopCodes, aircraft, isNightHc, satelliteMap]);

  // Render Live Pilot Report Pins (XSS-safe HTML escaping + high-contrast night glow)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    pinMarkersRef.current.forEach((m) => m.remove());
    pinMarkersRef.current = pins.map((pin) => {
      const styleMap: Record<PilotReportType, { color: string; glyph: string }> = {
        rotor_turbulence: { color: isNightHc ? '#ff453a' : '#ef4444', glyph: 'W' },
        low_vis: { color: isNightHc ? '#94a3b8' : '#64748b', glyph: 'C' },
        nearby_mogas: { color: isNightHc ? '#22c55e' : '#16a34a', glyph: 'F' },
        landing_field: { color: isNightHc ? '#0ea5e9' : '#0e7490', glyph: 'LZ' },
        traffic_hazard: { color: isNightHc ? '#fbbf24' : '#d97706', glyph: '!' },
      };
      const st = styleMap[pin.pin_type] ?? { color: '#f59e0b', glyph: '!' };

      const el = document.createElement('div');
      el.style.cursor = 'pointer';
      el.innerHTML = `
        <div style="width:26px; height:26px; border-radius:999px; background:${st.color}; color:#ffffff;
                    border:2px solid #ffffff; font:700 10px/1 monospace; display:flex;
                    align-items:center; justify-content:center; box-shadow:${
                      isNightHc
                        ? `0 0 10px ${st.color}, 0 2px 6px rgba(0,0,0,0.85)`
                        : '0 2px 6px rgba(0,0,0,0.65)'
                    };">
          ${st.glyph}
        </div>
      `;

      const popupNode = document.createElement('div');
      popupNode.style.fontFamily = 'monospace';
      popupNode.style.fontSize = '12px';
      popupNode.innerHTML = `
        <div style="font-weight:700;">${escapeHtml(pin.title)}</div>
        <div style="font-size:11px; margin-top:3px;">${escapeHtml(pin.notes)}</div>
        <div style="font-size:10px; opacity:0.7; margin-top:4px;">Unverified pilot report — verify visually.</div>
        <button type="button" class="report-pin-btn" style="margin-top:6px; width:100%; padding:4px 6px; border-radius:5px; border:1.5px solid #991b1b; background:#fee2e2; color:#991b1b; font-weight:700; font-size:10px; cursor:pointer;">
          REPORT / HIDE PIN
        </button>
      `;

      const popup = new maplibregl.Popup({ offset: 14, maxWidth: '245px' }).setDOMContent(
        popupNode
      );

      const reportBtn = popupNode.querySelector('.report-pin-btn') as HTMLButtonElement | null;
      if (reportBtn) {
        reportBtn.addEventListener('click', () => {
          popup.remove();
          onRequestReportPinRef.current(pin);
        });
      }

      return new maplibregl.Marker({ element: el })
        .setLngLat([pin.lon, pin.lat])
        .setPopup(popup)
        .addTo(map);
    });
  }, [pins, styleVersion, isNightHc]);

  // Zero-flicker Persistent Destination Marker (skips redundant DOM mutations when rounded distance is unchanged)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!destDomRef.current) {
      destDomRef.current = createDestPinContainer();
    }

    if (!destMarkerRef.current) {
      const marker = new maplibregl.Marker({
        element: destDomRef.current.root,
        anchor: 'bottom',
        draggable: flightMode !== 'travel',
      })
        .setLngLat([destination[1], destination[0]])
        .addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLngLat();
        onDestClickRef.current(pos.lat, pos.lng);
      });

      destMarkerRef.current = marker;
    }

    const distMi = Math.round(
      haversineMiles(position[0], position[1], destination[0], destination[1])
    );
    const locked = flightMode === 'travel';
    const badgeColor = snappedLandingZone?.isFreeLanding ? '#4ade80' : '#ffd60a';
    const label = snappedLandingZone
      ? `${snappedLandingZone.code} · ${snappedLandingZone.isFreeLanding ? 'FREE LZ' : 'LZ'} · ${distMi} MI`
      : `DEST · ${distMi} MI`;

    const signature = `${label}|${locked}|${badgeColor}`;
    if (lastDestLabelRef.current !== signature) {
      lastDestLabelRef.current = signature;
      destDomRef.current.root.style.cursor = locked ? 'default' : 'grab';
      destDomRef.current.badgeEl.textContent = label;
      destDomRef.current.badgeEl.style.color = badgeColor;
      destDomRef.current.badgeEl.style.borderColor = badgeColor;
      destDomRef.current.circleEl.setAttribute('stroke', badgeColor);
      destMarkerRef.current.setDraggable(!locked);
    }

    destMarkerRef.current.setLngLat([destination[1], destination[0]]);
  }, [destination, position, flightMode, snappedLandingZone, styleVersion]);

  // Effect A: Update Aircraft SVG when icon, livery, cone visibility, or night contrast changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!planeElRef.current) {
      const el = document.createElement('div');
      el.style.pointerEvents = 'none';
      el.style.zIndex = '15';
      planeElRef.current = el;
    }

    planeElRef.current.innerHTML = getAircraftSvg(
      aircraft.iconType,
      aircraft.liveryColor,
      56,
      true,
      aircraft.headingConeVisibility,
      isNightHc
    );

    if (!planeMarkerRef.current) {
      planeMarkerRef.current = new maplibregl.Marker({
        element: planeElRef.current,
        rotationAlignment: 'map',
        pitchAlignment: 'map',
      })
        .setLngLat([position[1], position[0]])
        .setRotation(headingDeg)
        .addTo(map);
    }
  }, [aircraft.iconType, aircraft.liveryColor, aircraft.headingConeVisibility, isNightHc, styleVersion]);

  // PERF EFFECT 5: Lockstep Frame Sync — Moves Aircraft Marker, Green Dotted Glide Ring, Smart-Cached Fuel Ring & Camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (planeMarkerRef.current) {
      planeMarkerRef.current.setLngLat([position[1], position[0]]);
      planeMarkerRef.current.setRotation(headingDeg);
    }

    if (styleReadyRef.current) {
      // Engine-Out Safe Glide Ring — 0-lag lockstep when moving; skips redundant GPU uploads when stationary
      const prevGlide = lastGlideRingRef.current;
      const shouldUpdateGlide =
        !prevGlide ||
        prevGlide.styleVer !== styleVersion ||
        !map.getSource('glide-ring') ||
        prevGlide.show !== showGlideRing ||
        prevGlide.lat !== position[0] ||
        prevGlide.lon !== position[1] ||
        Math.abs(prevGlide.r - glideRadiusMiles) >= 0.02;

      if (shouldUpdateGlide) {
        lastGlideRingRef.current = {
          lat: position[0],
          lon: position[1],
          r: glideRadiusMiles,
          show: showGlideRing,
          styleVer: styleVersion,
        };
        const glideGeoJson: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: showGlideRing
            ? [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: {
                    type: 'Polygon',
                    coordinates: [makeCirclePolygon(position[0], position[1], glideRadiusMiles, 32)],
                  },
                },
              ]
            : [],
        };

        const glideFill = isNightHc ? '#34d399' : '#22c55e';
        const glideLine = isNightHc ? '#4ade80' : '#16a34a';

        if (map.getSource('glide-ring')) {
          (map.getSource('glide-ring') as maplibregl.GeoJSONSource).setData(glideGeoJson);
        } else {
          map.addSource('glide-ring', { type: 'geojson', data: glideGeoJson });
          map.addLayer({
            id: 'glide-ring-fill',
            type: 'fill',
            source: 'glide-ring',
            paint: {
              'fill-color': glideFill,
              'fill-opacity': isNightHc ? 0.16 : 0.11,
            },
          });
          map.addLayer({
            id: 'glide-ring-line',
            type: 'line',
            source: 'glide-ring',
            paint: {
              'line-color': glideLine,
              'line-width': isNightHc ? 2.8 : 2.3,
              'line-dasharray': [2, 2],
            },
          });
        }
      }

      // Safe Fuel Range Circle — smart-cached (rebuilds only on >= 0.08 mi move or >= 0.25 mi radius change)
      const clampedRange = Math.max(5, safeRangeMiles);
      const prevFuel = lastFuelRingRef.current;
      const shouldUpdateFuelRing =
        !prevFuel ||
        prevFuel.styleVer !== styleVersion ||
        !map.getSource('fuel-range') ||
        Math.abs(prevFuel.r - clampedRange) >= 0.25 ||
        haversineMiles(prevFuel.lat, prevFuel.lon, position[0], position[1]) >= 0.08;

      if (shouldUpdateFuelRing) {
        lastFuelRingRef.current = {
          lat: position[0],
          lon: position[1],
          r: clampedRange,
          styleVer: styleVersion,
        };
        const rangeGeoJson: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Polygon',
                coordinates: [makeCirclePolygon(position[0], position[1], clampedRange, 40)],
              },
            },
          ],
        };

        if (map.getSource('fuel-range')) {
          (map.getSource('fuel-range') as maplibregl.GeoJSONSource).setData(rangeGeoJson);
        } else {
          map.addSource('fuel-range', { type: 'geojson', data: rangeGeoJson });
          map.addLayer({
            id: 'fuel-range-line',
            type: 'line',
            source: 'fuel-range',
            paint: {
              'line-color': isNightHc ? '#22d3ee' : '#0e7490',
              'line-width': isNightHc ? 2.6 : 2.2,
              'line-dasharray': [5, 4],
              'line-opacity': isNightHc ? 0.95 : 0.85,
            },
          });
        }
      }
    }

    // Follow-cam without overriding pilot's zoom level
    if (isFollowing && Date.now() >= initialZoomAnimUntilRef.current) {
      const padding = trackUp
        ? { top: 72, bottom: 68, left: 0, right: 0 }
        : { top: 0, bottom: 0, left: 0, right: 0 };

      if (isSimulating) {
        map.jumpTo({
          center: [position[1], position[0]],
          bearing: trackUp ? headingDeg : 0,
          padding,
        });
      } else {
        map.easeTo({
          center: [position[1], position[0]],
          bearing: trackUp ? headingDeg : 0,
          padding,
          duration: 320,
        });
      }
    }
  }, [
    styleVersion,
    position,
    headingDeg,
    isFollowing,
    trackUp,
    isSimulating,
    showGlideRing,
    glideRadiusMiles,
    safeRangeMiles,
    isNightHc,
  ]);


  // Auto-focus search input when Map Search sheet opens
  useEffect(() => {
    if (searchSheetOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchSheetOpen]);

  // Debounced FAA nationwide airport suggestions as user types in Map Search (no Nominatim autocomplete)
  useEffect(() => {
    const q = mapSearchQuery.trim();
    setMapSearchError(null);
    if (q.length < 2) {
      setMapSearchFaaMatches([]);
      setMapSearchPlaces([]);
      return;
    }

    const directGps = parseDestinationCoordinates(q);
    if (directGps) {
      setMapSearchPlaces([
        {
          id: `gps-${directGps.lat}-${directGps.lon}`,
          label: directGps.label,
          subtitle: 'Exact GPS input — snaps to nearest airport or landing location',
          lat: directGps.lat,
          lon: directGps.lon,
          source: 'gps',
        },
      ]);
      setMapSearchFaaMatches([]);
      return;
    }

    if (isOffline) {
      setMapSearchFaaMatches([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchFaaAirportsNationwide(q).then((found) => {
        if (!cancelled) setMapSearchFaaMatches(found);
      });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mapSearchQuery, isOffline]);

  const localSearchAirports = useMemo(() => {
    const q = mapSearchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const byCode = new Map<string, PitStop>();
    for (const s of airports) {
      if (s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
        byCode.set(s.code, s);
      }
    }
    for (const s of mapSearchFaaMatches) {
      if (!byCode.has(s.code)) byCode.set(s.code, s);
    }
    return Array.from(byCode.values())
      .map((stop) => ({
        stop,
        distMi: haversineMiles(position[0], position[1], stop.lat, stop.lon),
      }))
      .sort((a, b) => a.distMi - b.distMi)
      .slice(0, 6);
  }, [mapSearchQuery, airports, mapSearchFaaMatches, position]);

  const handleRunPlaceGeocode = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const q = mapSearchQuery.trim();
    if (q.length < 2) return;

    const directGps = parseDestinationCoordinates(q);
    if (directGps) {
      setMapSearchSnappingId('direct-gps');
      setMapSearchError(null);
      try {
        await onSearchSelectCoordinates(directGps.lat, directGps.lon, directGps.label, 'gps', false);
        onSetSearchSheetOpen(false);
      } finally {
        setMapSearchSnappingId(null);
      }
      return;
    }

    if (isOffline) {
      if (localSearchAirports.length > 0) {
        onSearchSelectAirport(localSearchAirports[0].stop, false);
        onSetSearchSheetOpen(false);
      } else {
        setMapSearchError('Offline — search saved airports/LZs or paste GPS (lat, lon).');
      }
      return;
    }

    setMapSearchLoading(true);
    setMapSearchError(null);
    try {
      const places = await geocodePlaceDestination(q, position[0], position[1], true);
      setMapSearchPlaces(places);
      if (places.length === 0 && localSearchAirports.length === 0) {
        setMapSearchError(
          'No matching address, city, or airport found. Try a city/state, ICAO code, or GPS (lat, lon).'
        );
      }
    } finally {
      setMapSearchLoading(false);
    }
  };

  const handlePickPlaceResult = async (place: GeocodedPlaceResult, flyNow: boolean) => {
    setMapSearchSnappingId(place.id);
    setMapSearchError(null);
    try {
      await onSearchSelectCoordinates(
        place.lat,
        place.lon,
        place.label,
        place.source === 'gps' ? 'gps' : 'place',
        flyNow
      );
      onSetSearchSheetOpen(false);
    } finally {
      setMapSearchSnappingId(null);
    }
  };

  // Visual reference marker + dashed connector from exact searched spot to nearest snapped Airport / LZ
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const showConnector = Boolean(searchedTarget && searchedTarget.offsetMiles >= 0.15);

    if (styleReadyRef.current) {
      const lineData: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features:
          showConnector && searchedTarget
            ? [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: {
                    type: 'LineString',
                    coordinates: [
                      [searchedTarget.searchedLon, searchedTarget.searchedLat],
                      [searchedTarget.snappedStop.lon, searchedTarget.snappedStop.lat],
                    ],
                  },
                },
              ]
            : [],
      };

      if (map.getSource('search-snap-line')) {
        (map.getSource('search-snap-line') as maplibregl.GeoJSONSource).setData(lineData);
      } else {
        map.addSource('search-snap-line', { type: 'geojson', data: lineData });
        map.addLayer({
          id: 'search-snap-line-layer',
          type: 'line',
          source: 'search-snap-line',
          paint: {
            'line-color': isNightHc ? '#38bdf8' : '#0284c7',
            'line-width': 2.5,
            'line-dasharray': [2, 2],
            'line-opacity': 0.9,
          },
        });
      }
    }

    searchMarkerRef.current?.remove();
    searchMarkerRef.current = null;

    if (showConnector && searchedTarget) {
      const el = document.createElement('div');
      el.style.display = 'flex';
      el.style.flexDirection = 'column';
      el.style.alignItems = 'center';
      el.style.pointerEvents = 'none';
      el.innerHTML = `
        <div style="
          background: rgba(11, 18, 32, 0.92);
          color: #7dd3fc;
          border: 1.5px solid #38bdf8;
          padding: 2px 6px;
          border-radius: 999px;
          font-family: monospace;
          font-size: 9px;
          font-weight: 700;
          white-space: nowrap;
          margin-bottom: 3px;
          box-shadow: 0 2px 6px rgba(0,0,0,0.45);
        ">SEARCHED · ${escapeHtml(searchedTarget.offsetMiles.toFixed(1))} MI TO ${escapeHtml(
          searchedTarget.snappedStop.code
        )}</div>
        <div style="
          width: 11px;
          height: 11px;
          border-radius: 999px;
          background: #38bdf8;
          border: 2px solid #ffffff;
          box-shadow: 0 0 8px rgba(56,189,248,0.8);
        "></div>
      `;
      searchMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([searchedTarget.searchedLon, searchedTarget.searchedLat])
        .addTo(map);
    }
  }, [searchedTarget, styleVersion, isNightHc]);

  // Smoothly fly camera to a searched destination when requested in Planning Mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapFocusRequest) return;
    if (flightMode === 'travel') return;

    setIsFollowing(false);
    initialZoomAnimUntilRef.current = Date.now() + 1100;

    if (searchedTarget && searchedTarget.offsetMiles >= 0.5) {
      const bounds = new maplibregl.LngLatBounds(
        [searchedTarget.searchedLon, searchedTarget.searchedLat],
        [searchedTarget.snappedStop.lon, searchedTarget.snappedStop.lat]
      );
      map.fitBounds(bounds, {
        padding: { top: 96, bottom: 96, left: 64, right: 64 },
        maxZoom: 11.5,
        duration: 900,
      });
    } else {
      map.flyTo({
        center: [mapFocusRequest.lon, mapFocusRequest.lat],
        zoom: mapFocusRequest.zoom ?? 10.5,
        duration: 900,
      });
    }
  }, [mapFocusRequest, flightMode, searchedTarget]);

  const handleRecenter = () => {
    setIsFollowing(true);
    initialZoomAnimUntilRef.current = Date.now() + 480;
    mapRef.current?.easeTo({
      center: [position[1], position[0]],
      bearing: trackUp ? headingDeg : 0,
      padding: trackUp
        ? { top: 72, bottom: 68, left: 0, right: 0 }
        : { top: 0, bottom: 0, left: 0, right: 0 },
      duration: 450,
    });
  };

  const handleQuickReport = (type: PilotReportType) => {
    onSubmitPilotReport(type);
    onSetReportSheetOpen(false);
  };

  return (
    <div
      className={`relative w-full h-full rounded-xl overflow-hidden border-2 border-[var(--border-bezel)] shadow-md ${
        isNightHc ? 'flapmaps-night-hc' : ''
      }`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* 5-Second Auto-Dismissing Map Alert Pop-up (with optional Emergency Directions) */}
      {mapToast && (
        <div
          key={mapToast.id}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-md pointer-events-auto"
        >
          <div
            className={`rounded-xl border-2 border-[#111317] shadow-2xl overflow-hidden ${
              mapToast.severity === 'prohibited'
                ? 'bg-[#b91c1c] text-white'
                : mapToast.severity === 'clearance'
                ? 'bg-[#0f172a] text-[#f8fafc] border-[#38bdf8]'
                : mapToast.severity === 'caution'
                ? 'bg-[#f5b700] text-[#111317]'
                : 'bg-[#0f172a] text-[#f8fafc] border-[#4ade80]'
            }`}
          >
            <div className="p-2.5 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                {mapToast.severity === 'prohibited' ? (
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-white" />
                ) : mapToast.severity === 'info' ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#4ade80]" />
                ) : (
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[var(--runway-yellow)]" />
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-black/35 font-display text-[10px] font-bold uppercase tracking-wider">
                      {mapToast.badge}
                    </span>
                    <span className="font-display text-xs font-bold uppercase tracking-wide truncate">
                      {mapToast.title}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono opacity-95 leading-snug">
                    {mapToast.subtitle}
                  </div>
                  <div className="text-[11px] font-bold leading-snug">
                    {mapToast.vehicleLine}
                  </div>
                  {emergencyDirectionsEnabled && mapToast.emergencyDirections && (
                    <div className="mt-1 p-1.5 rounded bg-black/25 border border-white/25 text-[11px] leading-snug">
                      <span className="font-display font-bold uppercase tracking-wider text-[10px] block opacity-90">
                        HOW TO HANDLE:
                      </span>
                      <span>{mapToast.emergencyDirections}</span>
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={onDismissToast}
                className="p-1 rounded hover:bg-black/20 cursor-pointer shrink-0"
                aria-label="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="h-1.5 w-full bg-black/25 overflow-hidden">
              <div
                className="h-full bg-white/90 toast-countdown"
                style={{ animationDuration: `${mapToast.durationMs}ms` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Top-Center Floating Stack: TFR Warning + Route Guidance + Sim Badge (clamped clear of zoom buttons) */}
      {!mapToast && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center gap-1 w-[calc(100%-86px)] max-w-md">
          {/* Collapsible Floating TFR / Offline Warning Pill */}
          {(isOffline || feedStatus !== 'VERIFIED_LIVE') && (
            <button
              type="button"
              onClick={() => setFeedBannerExpanded((v) => !v)}
              aria-expanded={feedBannerExpanded}
              className={`pointer-events-auto max-w-full text-left px-2.5 py-0.5 rounded-full border text-[9px] sm:text-[10px] font-mono shadow-lg cursor-pointer backdrop-blur-md ${
                isOffline
                  ? 'bg-[#b91c1c]/95 text-white border-white/30'
                  : 'bg-[#0b1220]/88 text-[var(--runway-yellow)] border-[var(--runway-yellow)]/55'
              }`}
            >
              <div className="flex items-center justify-center gap-1 min-w-0">
                {isOffline ? (
                  <WifiOff className="w-3 h-3 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                )}
                <span className="font-bold truncate">
                  {isOffline
                    ? `OFFLINE (${offlineCacheLabel ?? 'NO CACHE'}) — CHECK NOTAMS`
                    : 'TFR UNVERIFIED — CHECK FAA NOTAMS'}
                </span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 transition-transform ${feedBannerExpanded ? 'rotate-180' : ''}`}
                />
              </div>
              {feedBannerExpanded && (
                <div className="mt-1 pt-1 border-t border-white/20 text-[10px] opacity-95 leading-snug text-center whitespace-normal space-y-1.5">
                  <div>{feedStatusNote}</div>
                  {!isOffline && onRetryLiveFeeds && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onRetryLiveFeeds();
                      }}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.stopPropagation();
                          onRetryLiveFeeds();
                        }
                      }}
                      className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--runway-yellow)] text-[#111317] font-bold text-[9.5px] uppercase tracking-wider"
                    >
                      Retry Live Feeds
                    </span>
                  )}
                </div>
              )}
            </button>
          )}

          {/* Next-Turn Guidance Pill (Travel Mode) OR Planning Tap Hint */}
          {flightMode === 'travel' ? (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#0b1220]/92 text-[#f8fafc] border-2 border-[var(--runway-yellow)] shadow-xl max-w-full backdrop-blur-md">
              <span className="flex items-center gap-1 font-mono text-[10px] sm:text-xs font-bold text-[var(--runway-yellow)] shrink-0">
                <Navigation
                  className="w-3 h-3 sm:w-3.5 sm:h-3.5"
                  style={{ transform: `rotate(${headingDeg}deg)` }}
                />
                {degreesToCardinal(headingDisplayDeg)} {headingDisplayDeg.toString().padStart(3, '0')}°{' '}
                {useMagneticHeading ? 'MAG' : 'TRUE'}
              </span>
              <span className="text-[10px] sm:text-xs font-display font-bold tracking-wide uppercase truncate">
                {nextCueLabel}
              </span>
              <span className="font-mono text-[10px] sm:text-xs text-[#4ade80] font-bold shrink-0">
                {distanceToDestMi} MI
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onSetLegendOpen(false);
                onSetPitstopSheetOpen(false);
                onSetReportSheetOpen(false);
                onSetSearchSheetOpen(true);
              }}
              className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0b1220]/88 hover:bg-[#0b1220] text-[#f8fafc] border border-[var(--runway-yellow)]/80 text-[10px] sm:text-[11px] font-mono shadow-lg max-w-full backdrop-blur-md cursor-pointer"
              title="Search any city, address, airport, or GPS — snaps to nearest landing location"
            >
              <Search className="w-3 h-3 text-[var(--runway-yellow)] shrink-0" />
              <span className="truncate">
                {searchedTarget
                  ? `${searchedTarget.snappedStop.code} (${
                      searchedTarget.offsetMiles > 0
                        ? `${searchedTarget.offsetMiles} mi from search`
                        : searchedTarget.snappedStop.name
                    })`
                  : 'Search city, ICAO, or GPS · snaps to LZ'}
              </span>
            </button>
          )}

          {/* Sim & Offline Watermark Badges */}
          {isSimulating && (
            <div className="px-2.5 py-0.5 rounded-full bg-[#0b1220]/88 text-[var(--runway-yellow)] border border-[var(--runway-yellow)]/70 text-[9px] sm:text-[10px] font-mono font-bold shadow max-w-full truncate">
              SIM MODE · NO TX
            </div>
          )}
          {offlineCacheLabel && !isSimulating && (
            <div className="px-2 py-0.5 rounded-full bg-[#0b1220]/85 text-[#4ade80] border border-[#4ade80]/60 text-[9px] font-mono font-bold shadow">
              CACHE · {offlineCacheLabel}
            </div>
          )}
        </div>
      )}

      {/* Upper-Left Compact Search & Legend Triggers (clean z-20 stack clear of zoom & HUD cubes) */}
      <div className="absolute top-[84px] left-2 z-20 flex flex-col gap-1.5 items-start">
        <button
          type="button"
          onClick={() => {
            onSetLegendOpen(false);
            onSetPitstopSheetOpen(false);
            onSetReportSheetOpen(false);
            onSetSearchSheetOpen(!searchSheetOpen);
          }}
          title="Search any destination, city, address, or GPS (snaps to nearest airport / LZ)"
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] font-display text-[10px] sm:text-[11px] font-bold uppercase shadow-md cursor-pointer backdrop-blur-sm ${
            searchSheetOpen
              ? 'bg-[var(--runway-yellow)] text-[#111317]'
              : 'bg-[var(--bg-panel)]/92 text-[var(--text-primary)] hover:bg-[var(--runway-yellow)] hover:text-[#111317]'
          }`}
        >
          <CockpitSearchIcon className="w-3.5 h-3.5" />
          <span>SEARCH</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSetSearchSheetOpen(false);
            onSetLegendOpen(!legendOpen);
          }}
          title="Map bubbles & symbol key"
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] font-display text-[10px] sm:text-[11px] font-bold uppercase shadow-md cursor-pointer backdrop-blur-sm ${
            legendOpen
              ? 'bg-[var(--runway-yellow)] text-[#111317]'
              : 'bg-[var(--bg-panel)]/92 text-[var(--text-primary)] hover:bg-[var(--runway-yellow)] hover:text-[#111317]'
          }`}
        >
          <Info className="w-3.5 h-3.5" />
          <span>KEY</span>
        </button>
      </div>

      {/* Destination Search Modal Sheet (z-40 — Universal Address / City / Airport / GPS -> Nearest Landing Spot) */}
      {searchSheetOpen && (
        <div
          className="absolute inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex items-start justify-center p-3 pt-12 sm:pt-14"
          onClick={() => onSetSearchSheetOpen(false)}
        >
          <div
            className="enamel-plate rounded-2xl w-[min(25rem,calc(100%-0.5rem))] max-h-[76dvh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)]/40 px-3 py-2 shrink-0 bg-[var(--bg-panel)]">
              <span className="font-display font-bold tracking-widest uppercase text-xs flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                DESTINATION SEARCH (NEAREST LZ)
              </span>
              <button
                type="button"
                onClick={() => onSetSearchSheetOpen(false)}
                className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-black/10 cursor-pointer"
                aria-label="Close destination search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-2.5 space-y-2 overflow-y-auto flex-1 min-h-0">
              <form onSubmit={handleRunPlaceGeocode} className="flex items-center gap-1.5">
                <div className="flex items-center gap-1.5 flex-1 px-2.5 py-1.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]">
                  <Search className="w-3.5 h-3.5 opacity-65 shrink-0" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={mapSearchQuery}
                    onChange={(e) => setMapSearchQuery(e.target.value)}
                    placeholder="City, address, airport (KAJR), or GPS..."
                    className="w-full bg-transparent text-xs font-mono focus:outline-none"
                  />
                  {mapSearchQuery.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMapSearchQuery('');
                        setMapSearchPlaces([]);
                        setMapSearchFaaMatches([]);
                        setMapSearchError(null);
                      }}
                      className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={mapSearchLoading || mapSearchQuery.trim().length < 2}
                  className="px-3 py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-xs font-bold uppercase cursor-pointer hover:brightness-110 disabled:opacity-50 flex items-center gap-1 shrink-0"
                >
                  {mapSearchLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span>FIND</span>
                  )}
                </button>
              </form>

              <div className="px-2 py-1 rounded-lg bg-[var(--bg-chassis)] border border-[var(--border-bezel)]/40 text-[10px] font-mono opacity-85">
                Snaps query to nearest mapped LZ ({aircraft.name.split('(')[0].trim()}) — verify FAA Chart Supplement, NOTAMs & permission.
              </div>

              {searchedTarget && (
                <div className="p-2 rounded-xl border-2 border-[#4ade80]/70 bg-[#0b1220] text-[#f8fafc] text-[11px] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[9px] text-[#4ade80] font-bold uppercase">
                      ACTIVE SEARCH SNAP ·{' '}
                      {searchedTarget.offsetMiles > 0
                        ? `${searchedTarget.offsetMiles} MI FROM SEARCH`
                        : 'DIRECT FIELD'}
                    </div>
                    <div className="font-bold truncate">
                      {searchedTarget.snappedStop.code} — {searchedTarget.snappedStop.name}
                    </div>
                    {searchedTarget.offsetMiles > 0 && (
                      <div className="font-mono text-[10px] opacity-80 truncate">
                        Searched: {searchedTarget.queryLabel}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onClearSearchedTarget}
                    className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-mono text-[10px] cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                </div>
              )}

              {mapSearchError && (
                <div className="p-2 rounded-lg bg-[#ef4444]/15 border border-[#ef4444]/50 text-[11px] font-mono">
                  {mapSearchError}
                </div>
              )}

              {/* Geocoded Places & Direct GPS Results */}
              {mapSearchPlaces.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-display font-bold uppercase tracking-wider opacity-75">
                    PLACES &amp; GPS (SNAPS TO NEAREST AIRPORT / LZ)
                  </div>
                  {mapSearchPlaces.map((place) => {
                    const busy = mapSearchSnappingId === place.id;
                    const distFromYou = haversineMiles(
                      position[0],
                      position[1],
                      place.lat,
                      place.lon
                    ).toFixed(1);
                    return (
                      <div
                        key={place.id}
                        className="p-2 rounded-xl border border-[var(--border-bezel)]/60 bg-[var(--bg-chassis)] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                              <span className="truncate">{place.label}</span>
                            </div>
                            <div className="text-[10px] font-mono opacity-75 truncate">
                              {place.subtitle}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/15 shrink-0">
                            {distFromYou} MI
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePickPlaceResult(place, false)}
                            className="py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-panel)] hover:bg-[var(--runway-yellow)]/30 font-display text-[11px] font-bold uppercase cursor-pointer flex items-center justify-center gap-1"
                          >
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                            <span>SET NEAREST LZ</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePickPlaceResult(place, true)}
                            className="py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--radar-green)] text-white hover:brightness-110 font-display text-[11px] font-bold uppercase cursor-pointer flex items-center justify-center gap-1"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>FLY TO LZ</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Direct Airport / Landing Zone Matches */}
              {localSearchAirports.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-display font-bold uppercase tracking-wider opacity-75">
                    MATCHING AIRPORTS &amp; LANDING ZONES
                  </div>
                  {localSearchAirports.map(({ stop, distMi }) => {
                    const fits = isLandingSpotSuitableForCraft(stop, aircraft);
                    return (
                      <div
                        key={stop.code}
                        className="p-2 rounded-xl border border-[var(--border-bezel)]/60 bg-[var(--bg-chassis)] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs truncate">
                              {stop.code} — {stop.name}
                            </div>
                            <div className="text-[10px] font-mono opacity-80 truncate flex items-center gap-1">
                              <RunwaySurfaceIcon surface={stop.surface} className="w-3 h-3 text-[var(--tower-teal)] shrink-0" />
                              <span className="truncate">{stop.surface} ({stop.runwayLengthFt} ft) · CTAF {stop.ctafFreq}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                stop.isFreeLanding
                                  ? 'bg-[var(--radar-green)] text-white'
                                  : 'bg-[var(--runway-yellow)] text-[#111317]'
                              }`}
                            >
                              {stop.isFreeLanding ? 'FREE' : 'FBO'}
                            </span>
                            <span className="text-[10px] font-mono font-bold">
                              {distMi.toFixed(0)} MI
                            </span>
                          </div>
                        </div>
                        {!fits && (
                          <div className="text-[9px] font-mono text-[#f59e0b]">
                            Verify runway length / surface for {aircraft.name.split('(')[0].trim()}
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSearchSelectAirport(stop, false);
                              onSetSearchSheetOpen(false);
                            }}
                            className="py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-panel)] hover:bg-[var(--runway-yellow)]/30 font-display text-[11px] font-bold uppercase cursor-pointer"
                          >
                            SET DEST
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSearchSelectAirport(stop, true);
                              onSetSearchSheetOpen(false);
                            }}
                            className="py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--radar-green)] text-white hover:brightness-110 font-display text-[11px] font-bold uppercase cursor-pointer flex items-center justify-center gap-1"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>FLY TO</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {mapSearchQuery.trim().length >= 2 &&
                !mapSearchLoading &&
                mapSearchPlaces.length === 0 &&
                localSearchAirports.length === 0 &&
                !mapSearchError && (
                  <div className="text-center py-2 text-[11px] font-mono opacity-80">
                    Press <strong>FIND</strong> to look up any city, street address, or landmark and
                    snap to its nearest airport/LZ.
                  </div>
                )}

              {mapSearchQuery.trim().length < 2 && (
                <div className="text-[10px] font-mono opacity-75 space-y-1 pt-0.5">
                  <div>
                    <strong>Examples:</strong> &ldquo;Asheville, NC&rdquo;, &ldquo;1600
                    Pennsylvania Ave&rdquo;, &ldquo;KOSH&rdquo;, or &ldquo;34.7393, -83.3935&rdquo;
                  </div>
                </div>
              )}

              <div className="pt-1 border-t border-[var(--border-bezel)]/30 text-[9px] font-mono opacity-60 text-center">
                OSM Geocoder &middot; FAA Public-Use Airports
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Scrollable Map Key Modal Sheet (z-40 — always above all map buttons, tap outside or X to close) */}
      {legendOpen && (
        <div
          className="absolute inset-0 z-40 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-3"
          onClick={() => onSetLegendOpen(false)}
        >
          <div
            className="enamel-plate rounded-2xl w-[min(19.5rem,calc(100%-0.5rem))] max-h-[62dvh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)]/40 px-3 py-2 shrink-0 bg-[var(--bg-panel)]">
              <span className="font-display font-bold tracking-widest uppercase text-xs flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                MAP BUBBLES &amp; SYMBOLS
              </span>
              <button
                onClick={() => onSetLegendOpen(false)}
                className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-black/10 cursor-pointer"
                aria-label="Close legend"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-2.5 overflow-y-auto flex-1 min-h-0">
            <div className="space-y-1.5 text-[10px] sm:text-[11px] leading-snug">
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#ff3b30]/40 border-2 border-dashed border-[#ff6b6b] shrink-0" />
                <span><strong>Red / Crimson:</strong> Restricted, Military, or Active FAA TFR</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#38bdf8]/35 border-2 border-dashed border-[#7dd3fc] shrink-0" />
                <span><strong>Blue / Cyan Rings:</strong> Controlled Airspace (tap for rules)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#fbbf24]/40 border-2 border-dashed border-[#fde047] shrink-0" />
                <span><strong>Amber:</strong> Congested Cities (Part 103 forbidden)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#fb7185]/40 border-2 border-dashed border-[#fda4af] shrink-0" />
                <span><strong>Coral Red:</strong> Mountain Ridge Rotor / Wind Sink</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#34d399]/25 border-2 border-dashed border-[#4ade80] shrink-0" />
                <span><strong>Green Circle:</strong> Engine-Out Safe Glide Radius</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full border-2 border-dashed border-[#22d3ee] shrink-0" />
                <span><strong>Cyan Circle:</strong> Wind-Corrected Safe Fuel Range</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1 py-0.5 rounded bg-[#0b1220] text-white border border-[#4ade80] font-mono text-[9px] font-bold shrink-0">
                  KAJR
                </span>
                <span><strong>Green Dot / ICAO:</strong> Curated FREE LZ</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1 py-0.5 rounded bg-[#0c4a6e] text-white border border-[#38bdf8] font-mono text-[9px] font-bold shrink-0">
                  KOSH
                </span>
                <span><strong>Sky-Blue Dot:</strong> Official FAA Public-Use US Airports (auto-loads as you pan)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1 py-0.5 rounded bg-[#134e4a] text-white border border-[#14b8a6] font-mono text-[9px] font-bold shrink-0">
                  ✦ 1B2
                </span>
                <span><strong>Teal Badge:</strong> Crowdsourced Pilot-Recommended Grass Strips &amp; Free LZs</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1 py-0.5 rounded bg-[#4c1d95] text-white border border-[#c084fc] font-mono text-[9px] font-bold shrink-0">
                  ★ MY1
                </span>
                <span><strong>Purple Badge:</strong> Your Local Personal Saved LZs</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1 py-0.5 rounded bg-[#451a03] text-white border border-[#fb923c] font-mono text-[9px] font-bold shrink-0">
                  ⛰ 3U2
                </span>
                <span><strong>Orange Badge:</strong> Opt-In Backcountry USFS/BLM Strips</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#22c55e] text-white font-mono text-[9px] font-bold flex items-center justify-center border border-white shrink-0">
                  W
                </span>
                <span><strong>Pilot Pins (W/C/F/LZ/!):</strong> Live Pilot Reports</span>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Upper-Right Compact Map Orientation, Satellite, & Re-Center Pills (under MapLibre Zoom, above Right HUD Cubes) */}
      <div className="absolute top-[84px] right-2 z-20 flex flex-col gap-1.5 items-end">
        <button
          onClick={() => setTrackUp((t) => !t)}
          title="Switch between Track-Up cockpit view and North-Up chart view"
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] font-display text-[10px] sm:text-[11px] font-bold uppercase shadow-md cursor-pointer backdrop-blur-sm ${
            trackUp
              ? 'bg-[var(--tower-teal)] text-white'
              : 'bg-[var(--bg-panel)]/92 text-[var(--text-primary)]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          {trackUp ? 'TRACK-UP' : 'NORTH-UP'}
        </button>

        <button
          onClick={onToggleSatelliteMap}
          title="Switch between Vector Chart and Esri Satellite Imagery (ideal for visual field inspection)"
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] font-display text-[10px] sm:text-[11px] font-bold uppercase shadow-md cursor-pointer backdrop-blur-sm ${
            satelliteMap
              ? 'bg-[var(--radar-green)] text-white'
              : 'bg-[var(--bg-panel)]/92 text-[var(--text-primary)]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          {satelliteMap ? 'SATELLITE' : 'CHART'}
        </button>

        <button
          onClick={() => {
            if (satelliteMap) onToggleSatelliteMap();
            setSectionalMap((v) => !v);
          }}
          title="Overlay Official FAA VFR Sectional Chart tiles (best at zoom 8–14)"
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] font-display text-[10px] sm:text-[11px] font-bold uppercase shadow-md cursor-pointer backdrop-blur-sm ${
            sectionalMap
              ? 'bg-[#0e5a6d] text-white'
              : 'bg-[var(--bg-panel)]/92 text-[var(--text-primary)]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          {sectionalMap ? 'FAA VFR ON' : 'FAA VFR'}
        </button>

        <button
          onClick={() => setRadarMap((v) => !v)}
          title="Overlay live NOAA / IEM NEXRAD precipitation radar (updates every 5 minutes)"
          className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] font-display text-[10px] sm:text-[11px] font-bold uppercase shadow-md cursor-pointer backdrop-blur-sm ${
            radarMap
              ? 'bg-[#16a34a] text-white'
              : 'bg-[var(--bg-panel)]/92 text-[var(--text-primary)]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          {radarMap ? 'RADAR ON' : 'RADAR'}
        </button>

        {!isFollowing && (
          <button
            onClick={handleRecenter}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[10px] sm:text-[11px] font-bold uppercase shadow-lg cursor-pointer animate-pulse"
          >
            <Crosshair className="w-3.5 h-3.5" />
            RE-CENTER
          </button>
        )}
      </div>

      {/* Slide-Up Popover Sheets (Pitstops & Pilot Report) anchored cleanly above the Bottom Cockpit Dock */}
      {(pitstopSheetOpen || reportSheetOpen) && (
        <div className="absolute bottom-[58px] left-1/2 -translate-x-1/2 z-30 flex flex-col items-center max-w-[calc(100%-16px)]">
        {flightMode === 'travel' && pitstopSheetOpen && (
          <div className="enamel-plate rounded-2xl p-2.5 w-80 max-w-[90vw] shadow-2xl space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-bezel)]/40 pb-1">
              <div>
                <div className="font-display text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                  IN-FLIGHT PITSTOPS (BY RANGE)
                </div>
                <div className="text-[10px] font-mono opacity-75">
                  Planned stop · no alert sent
                </div>
              </div>
              <button
                onClick={() => onSetPitstopSheetOpen(false)}
                className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                aria-label="Close pitstop list"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 text-[10px] font-display font-bold uppercase">
              {(
                [
                  { id: 'all', label: 'ALL NEARBY' },
                  { id: 'fuel', label: 'HAS FUEL' },
                  { id: 'craft', label: 'FITS CRAFT' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPitstopFilter(tab.id)}
                  className={`py-1 px-1.5 rounded-lg border border-[var(--border-bezel)] cursor-pointer ${
                    pitstopFilter === tab.id
                      ? 'bg-[var(--tower-teal)] text-white'
                      : 'bg-[var(--bg-chassis)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5 pr-0.5">
              {nearbyPitStops.map((item) => {
                const inRange = item.distanceMiles <= safeRangeMiles;
                const alreadyStop = manualPitStopCodes.includes(item.stop.code);
                const isCurrentDest = snappedLandingZone?.code === item.stop.code;
                const isUnverified = item.stop.dataSource === 'osm_unverified';
                return (
                  <div
                    key={item.stop.code}
                    className="p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-xs space-y-1"
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          {item.stop.code} — {item.stop.name}
                        </div>
                        <div className="text-[10px] font-mono opacity-80">
                          {item.stop.surface} ({item.stop.runwayLengthFt} ft) · CTAF{' '}
                          {item.stop.ctafFreq}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono">
                        <div
                          className={`text-xs font-bold ${
                            inRange ? 'text-[var(--radar-green)]' : 'text-[var(--aviation-red)]'
                          }`}
                        >
                          {item.distanceMiles} MI
                        </div>
                        <div className="text-[10px] opacity-75">
                          HDG{' '}
                          {(useMagneticHeading
                            ? trueToMagneticDeg(item.headingDeg, position[0], position[1])
                            : item.headingDeg
                          )
                            .toString()
                            .padStart(3, '0')}
                          ° {useMagneticHeading ? 'M' : 'T'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1 text-[9px] font-mono font-bold">
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          item.hasFuel
                            ? 'bg-[#16803c] text-white'
                            : 'bg-[#f59e0b]/25 text-[var(--text-primary)] border border-[#d97706]'
                        }`}
                      >
                        {item.hasFuel ? `FUEL: ${item.stop.fuelType}` : item.stop.fuelType}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          isUnverified
                            ? 'bg-[#d97706] text-white'
                            : item.stop.isFreeLanding
                            ? 'bg-[var(--tower-teal)] text-white'
                            : 'bg-black/15'
                        }`}
                      >
                        {isUnverified
                          ? 'UNVERIFIED'
                          : item.stop.isFreeLanding
                          ? 'FREE LZ'
                          : 'FBO FEE'}
                      </span>
                      {!item.fitsCraft && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--aviation-red)] text-white">
                          CHECK FIT
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={alreadyStop || isCurrentDest}
                        onClick={() => {
                          onAddInFlightPitStop(item.stop);
                          onSetPitstopSheetOpen(false);
                        }}
                        className="py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[11px] font-bold uppercase cursor-pointer hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {alreadyStop ? 'ON ROUTE' : isCurrentDest ? 'DEST' : '+ ADD STOP'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onGoDirectToPitStop(item.stop);
                          onSetPitstopSheetOpen(false);
                        }}
                        className="py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-[11px] font-bold uppercase cursor-pointer hover:brightness-110"
                      >
                        GO DIRECT
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {reportSheetOpen && (
          <div className="enamel-plate rounded-2xl p-2.5 w-60 shadow-2xl space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-bezel)]/40 pb-1">
              <span className="font-display text-xs font-bold uppercase tracking-wider">
                DROP PILOT REPORT PIN
              </span>
              <button
                onClick={() => onSetReportSheetOpen(false)}
                className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                aria-label="Close report picker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <button
                onClick={() => handleQuickReport('rotor_turbulence')}
                className="p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[#ef4444] text-white font-display font-bold uppercase flex flex-col items-center gap-1 cursor-pointer hover:brightness-110"
              >
                <Wind className="w-4 h-4" />
                Bumpy Wind
              </button>
              <button
                onClick={() => handleQuickReport('low_vis')}
                className="p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[#475569] text-white font-display font-bold uppercase flex flex-col items-center gap-1 cursor-pointer hover:brightness-110"
              >
                <Cloud className="w-4 h-4" />
                Fog / Clouds
              </button>
              <button
                onClick={() => handleQuickReport('nearby_mogas')}
                className="p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[#16a34a] text-white font-display font-bold uppercase flex flex-col items-center gap-1 cursor-pointer hover:brightness-110"
              >
                <Fuel className="w-4 h-4" />
                Mogas Fuel
              </button>
              <button
                onClick={() => handleQuickReport('landing_field')}
                title="Always verify landowner permission and inspect obstacles before landing"
                className="p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display font-bold uppercase flex flex-col items-center gap-0.5 cursor-pointer hover:brightness-110"
              >
                <Flag className="w-4 h-4" />
                <span>Good Open LZ</span>
                <span className="text-[8px] font-mono opacity-85 normal-case">Permission req</span>
              </button>
              <button
                onClick={() => handleQuickReport('traffic_hazard')}
                className="col-span-2 py-1.5 px-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-105"
              >
                <AlertTriangle className="w-4 h-4" />
                Birds / Drone / Traffic Alert
              </button>
            </div>
          </div>
        )}
        </div>
      )}

      {/* Unified Floating Bottom Cockpit Dock (Single Row — Zero Collisions!) */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-8px)]">
        <div className="flex items-center gap-1 sm:gap-1.5 bg-[#0b1220]/94 px-1 sm:px-2 py-1 sm:py-1.5 rounded-2xl border border-white/25 shadow-2xl backdrop-blur-md overflow-x-auto no-scrollbar">
          {flightMode === 'travel' ? (
            <>
              <button
                onClick={onToggleSimulate}
                className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl font-display text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0 ${
                  isSimulating
                    ? 'bg-[var(--runway-yellow)] text-[#111317]'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                {isSimulating ? 'PAUSE' : 'SIM'}
              </button>

              {isSimulating && (
                <button
                  onClick={onCycleSimSpeed}
                  title="Change simulator playback speed"
                  className="px-1.5 sm:px-2 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[var(--runway-yellow)] font-mono text-[10px] sm:text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {simSpeedMultiplier}x
                </button>
              )}

              {divertTarget ? (
                <button
                  onClick={onCancelDivert}
                  title="Resume your original planned route"
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f59e0b] text-[#111317] font-display text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  RESUME
                </button>
              ) : (
                <button
                  onClick={onEmergencyDivert}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--aviation-red)] text-white font-display text-[11px] font-bold uppercase cursor-pointer hover:brightness-110 whitespace-nowrap shrink-0"
                >
                  <Radio className="w-3.5 h-3.5 shrink-0" />
                  DIVERT
                </button>
              )}

              <button
                onClick={onOpenPersonalLzs}
                title="Open your private local Personal Saved LZs"
                className="flex items-center gap-1 px-1.5 sm:px-2 py-1.5 rounded-xl bg-white/12 hover:bg-[#9333ea]/60 text-white font-display text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                <Star className="w-3 h-3 text-[#c084fc] fill-[#c084fc] shrink-0" />
                <span>LZs{personalLzCount > 0 ? ` (${personalLzCount})` : ''}</span>
              </button>

              <button
                onClick={() => {
                  onSetReportSheetOpen(false);
                  onSetPitstopSheetOpen(!pitstopSheetOpen);
                }}
                title="Find nearby landing spots & fuel sorted by range — non-emergency stop"
                className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl font-display text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0 ${
                  pitstopSheetOpen
                    ? 'bg-[var(--tower-teal)] text-white ring-1 ring-[#38bdf8]'
                    : 'bg-white/12 hover:bg-[var(--tower-teal)] text-white'
                }`}
              >
                <Fuel className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                PITSTOP
              </button>

              <button
                onClick={() => {
                  onSetPitstopSheetOpen(false);
                  onSetReportSheetOpen(!reportSheetOpen);
                }}
                className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl font-display text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0 ${
                  reportSheetOpen
                    ? 'bg-[var(--runway-yellow)] text-[#111317]'
                    : 'bg-white/12 hover:bg-[var(--runway-yellow)] hover:text-[#111317] text-white'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5 text-[var(--runway-yellow)] shrink-0" />
                REPORT
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleBoardCollapsed}
                className="lg:hidden flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-display text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                {boardCollapsed ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                )}
                <span>BOARD · {plannedMiles} MI</span>
              </button>

              <button
                type="button"
                onClick={onOpenPreflight}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--radar-green)] text-white font-display text-[11px] font-bold uppercase cursor-pointer hover:brightness-110 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>PREFLIGHT &amp; GO</span>
              </button>

              <button
                type="button"
                onClick={onOpenPersonalLzs}
                className="flex items-center gap-1 px-1.5 sm:px-2 py-1.5 rounded-xl bg-white/12 hover:bg-[#9333ea]/60 text-white font-display text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                <Star className="w-3 h-3 text-[#c084fc] fill-[#c084fc] shrink-0" />
                <span>LZs{personalLzCount > 0 ? ` (${personalLzCount})` : ''}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSetPitstopSheetOpen(false);
                  onSetReportSheetOpen(!reportSheetOpen);
                }}
                className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl font-display text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap shrink-0 ${
                  reportSheetOpen
                    ? 'bg-[var(--runway-yellow)] text-[#111317]'
                    : 'bg-white/12 hover:bg-[var(--runway-yellow)] hover:text-[#111317] text-white'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5 text-[var(--runway-yellow)] shrink-0" />
                REPORT
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
});
