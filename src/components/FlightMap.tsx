import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Compass,
  Crosshair,
  Flag,
  Fuel,
  Info,
  MapPin,
  Navigation,
  Play,
  PlusCircle,
  Radio,
  ShieldAlert,
  Square,
  Wind,
  X,
} from 'lucide-react';
import { degreesToCardinal, type AircraftProfile } from '../lib/flightPhysics';
import {
  STARTER_HAZARD_ZONES,
  STARTER_PIT_STOPS,
  evaluateAirspacePermission,
  haversineMiles,
  type PitStop,
  type SafeRouteResult,
} from '../lib/flightRouter';
import { getAircraftSvg } from '../utils/aircraftIcons';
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
  durationMs: number;
}

interface FlightMapProps {
  theme: 'day' | 'night';
  proLayer: boolean;
  flightMode: FlightMode;
  isSimulating: boolean;
  simSpeedMultiplier: number;
  autoSnapLanding: boolean;
  showGlideRing: boolean;
  glideRadiusMiles: number;
  aircraft: AircraftProfile;
  position: [number, number];
  destination: [number, number];
  snappedLandingZone: PitStop | null;
  headingDeg: number;
  nextCueLabel: string;
  distanceToDestMi: number;
  safeRangeMiles: number;
  route: SafeRouteResult;
  divertTarget: [number, number] | null;
  pins: CommunityPin[];
  liveAirspaceGeoJson: GeoJSON.FeatureCollection | null;
  mapToast: MapToastAlert | null;
  onDismissToast: () => void;
  onMapClickSetDestination: (lat: number, lon: number) => void;
  onSelectAirportDirect: (stop: PitStop) => void;
  onSubmitWazeReport: (type: PilotReportType) => void;
  onCycleSimSpeed: () => void;
  onToggleSimulate: () => void;
  onEmergencyDivert: () => void;
  onEndTrip: () => void;
}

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

function makeCirclePolygon(lat: number, lon: number, radiusMiles: number, steps = 48): number[][] {
  const coords: number[][] = [];
  const latDegPerMile = 1 / 69.0;
  const lonDegPerMile = 1 / (69.0 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    coords.push([
      lon + Math.cos(angle) * radiusMiles * lonDegPerMile,
      lat + Math.sin(angle) * radiusMiles * latDegPerMile,
    ]);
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
      <div class="dest-badge" style="background:#111418; color:#22c55e; border:1.5px solid #22c55e;
                  font:700 10px/1.1 'B612 Mono', monospace; padding:3px 6px; border-radius:4px;
                  margin-bottom:2px; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.65);">
        DEST
      </div>
      <svg width="34" height="42" viewBox="0 0 34 42" style="filter:drop-shadow(0 3px 5px rgba(0,0,0,0.75));">
        <path d="M17 1.5C8.9 1.5 2.5 7.9 2.5 16c0 10.2 14.5 23.5 14.5 23.5S31.5 26.2 31.5 16C31.5 7.9 25.1 1.5 17 1.5z"
              fill="#d9381e" stroke="#ffffff" stroke-width="2.6"/>
        <circle class="dest-dot" cx="17" cy="16" r="5.5" fill="#111418" stroke="#22c55e" stroke-width="2"/>
      </svg>
    </div>
  `;
  const badgeEl = root.querySelector('.dest-badge') as HTMLDivElement;
  const circleEl = root.querySelector('.dest-dot') as SVGCircleElement;
  return { root, badgeEl, circleEl };
}

export function FlightMap({
  theme,
  proLayer,
  flightMode,
  isSimulating,
  simSpeedMultiplier,
  autoSnapLanding,
  showGlideRing,
  glideRadiusMiles,
  aircraft,
  position,
  destination,
  snappedLandingZone,
  headingDeg,
  nextCueLabel,
  distanceToDestMi,
  safeRangeMiles,
  route,
  divertTarget,
  pins,
  liveAirspaceGeoJson,
  mapToast,
  onDismissToast,
  onMapClickSetDestination,
  onSelectAirportDirect,
  onSubmitWazeReport,
  onCycleSimSpeed,
  onToggleSimulate,
  onEmergencyDivert,
  onEndTrip,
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

  const airportMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pinMarkersRef = useRef<maplibregl.Marker[]>([]);
  const flightModeRef = useRef<FlightMode>(flightMode);
  const aircraftRef = useRef<AircraftProfile>(aircraft);
  const onDestClickRef = useRef(onMapClickSetDestination);
  const onAirportSelectRef = useRef(onSelectAirportDirect);

  const [isFollowing, setIsFollowing] = useState(true);
  const [trackUp, setTrackUp] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [styleVersion, setStyleVersion] = useState(0);

  flightModeRef.current = flightMode;
  aircraftRef.current = aircraft;
  onDestClickRef.current = onMapClickSetDestination;
  onAirportSelectRef.current = onSelectAirportDirect;

  useEffect(() => {
    if (flightMode === 'travel') {
      setIsFollowing(true);
      setTrackUp(true);
    } else {
      setTrackUp(false);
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

    map.on('dragstart', () => {
      setIsFollowing(false);
    });

    map.on('click', (e) => {
      if (flightModeRef.current === 'travel') return;

      const features = map.queryRenderedFeatures(e.point, {
        layers: map.getLayer('hazard-fill') ? ['hazard-fill'] : [],
      });
      if (features.length > 0 && features[0].properties?.id) {
        const zone = STARTER_HAZARD_ZONES.find((z) => z.id === features[0].properties?.id);
        if (zone) {
          const perm = evaluateAirspacePermission(zone, aircraftRef.current);
          const badgeBg =
            perm.status === 'PROHIBITED'
              ? '#d9381e'
              : perm.status === 'CLEARANCE_REQ'
              ? '#d97706'
              : '#0e5a6d';

          new maplibregl.Popup({ closeButton: true, maxWidth: '270px' })
            .setLngLat(e.lngLat)
            .setHTML(`
              <div style="font-family:monospace; color:#111317; font-size:12px;">
                <div style="display:inline-block; background:${badgeBg}; color:#fff; padding:2px 6px; border-radius:4px; font-weight:700; font-size:10px; margin-bottom:4px;">
                  ${perm.shortVerdict}
                </div>
                <div style="font-weight:700;">${zone.name}</div>
                <div style="font-size:11px; opacity:0.85;">Floor: ${zone.floorFt} · Ceiling: ${zone.ceilingFt}</div>
                <div style="margin-top:4px; font-size:11px;"><strong>Your Aircraft:</strong> ${perm.detailMessage}</div>
                <div style="margin-top:5px; font-size:10px; color:#0e5a6d;">Tap outside this ring to drop a route pin.</div>
              </div>
            `)
            .addTo(map);
          return;
        }
      }

      onDestClickRef.current(e.lngLat.lat, e.lngLat.lng);
    });

    map.on('style.load', () => {
      styleReadyRef.current = true;
      setStyleVersion((v) => v + 1);
    });

    mapRef.current = map;

    return () => {
      planeMarkerRef.current?.remove();
      destMarkerRef.current?.remove();
      airportMarkersRef.current.forEach((m) => m.remove());
      pinMarkersRef.current.forEach((m) => m.remove());
      map.remove();
      mapRef.current = null;
      planeMarkerRef.current = null;
      destMarkerRef.current = null;
    };
  }, []);

  // Swap Day/Night basemap cleanly
  const initialThemeRef = useRef(theme);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (initialThemeRef.current === theme) return;
    initialThemeRef.current = theme;
    styleReadyRef.current = false;
    map.setStyle(getBasemapStyleUrl(theme));
  }, [theme]);

  // Draw / update GeoJSON overlays (Airspace, Engine-Out Glide Ring, Fuel Range, VFR Route, Divert)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    const hazardGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: STARTER_HAZARD_ZONES.map((hz) => ({
        type: 'Feature',
        properties: {
          id: hz.id,
          name: hz.name,
          kind: hz.kind,
          floorFt: hz.floorFt,
          ceilingFt: hz.ceilingFt,
          description: hz.description,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [makeCirclePolygon(hz.lat, hz.lon, hz.radiusMiles)],
        },
      })),
    };

    if (map.getSource('flapmaps-hazards')) {
      (map.getSource('flapmaps-hazards') as maplibregl.GeoJSONSource).setData(hazardGeoJson);
    } else {
      map.addSource('flapmaps-hazards', { type: 'geojson', data: hazardGeoJson });
      map.addLayer({
        id: 'hazard-fill',
        type: 'fill',
        source: 'flapmaps-hazards',
        paint: {
          'fill-color': [
            'match',
            ['get', 'kind'],
            'restricted', '#b91c1c',
            'class_b', '#2563eb',
            'class_c', '#0284c7',
            'class_d', '#38bdf8',
            'congested', '#f59e0b',
            'ridge_rotor', '#ef4444',
            '#64748b',
          ],
          'fill-opacity': [
            'match',
            ['get', 'kind'],
            'restricted', 0.24,
            'congested', 0.2,
            'ridge_rotor', 0.2,
            0.14,
          ],
        },
      });
      map.addLayer({
        id: 'hazard-outline',
        type: 'line',
        source: 'flapmaps-hazards',
        paint: {
          'line-color': [
            'match',
            ['get', 'kind'],
            'restricted', '#991b1b',
            'class_b', '#1d4ed8',
            'class_c', '#0369a1',
            'class_d', '#0284c7',
            'congested', '#d97706',
            'ridge_rotor', '#dc2626',
            '#475569',
          ],
          'line-width': 2.2,
          'line-dasharray': [3, 2],
        },
      });
    }

    if (liveAirspaceGeoJson && liveAirspaceGeoJson.features.length > 0) {
      if (map.getSource('live-airspace')) {
        (map.getSource('live-airspace') as maplibregl.GeoJSONSource).setData(liveAirspaceGeoJson);
      } else {
        map.addSource('live-airspace', { type: 'geojson', data: liveAirspaceGeoJson });
        map.addLayer({
          id: 'live-airspace-line',
          type: 'line',
          source: 'live-airspace',
          paint: {
            'line-color': '#1d4ed8',
            'line-width': proLayer ? 2 : 1.2,
            'line-opacity': proLayer ? 0.85 : 0.45,
          },
        });
      }
    }

    // Engine-Out Safe Glide Ring around aircraft
    const glideGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: showGlideRing
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Polygon',
                coordinates: [makeCirclePolygon(position[0], position[1], glideRadiusMiles, 36)],
              },
            },
          ]
        : [],
    };

    if (map.getSource('glide-ring')) {
      (map.getSource('glide-ring') as maplibregl.GeoJSONSource).setData(glideGeoJson);
    } else {
      map.addSource('glide-ring', { type: 'geojson', data: glideGeoJson });
      map.addLayer({
        id: 'glide-ring-fill',
        type: 'fill',
        source: 'glide-ring',
        paint: {
          'fill-color': '#22c55e',
          'fill-opacity': 0.1,
        },
      });
      map.addLayer({
        id: 'glide-ring-line',
        type: 'line',
        source: 'glide-ring',
        paint: {
          'line-color': '#16a34a',
          'line-width': 2,
          'line-dasharray': [2, 2],
        },
      });
    }

    // Safe Fuel Range Circle
    const rangeGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [makeCirclePolygon(position[0], position[1], Math.max(5, safeRangeMiles))],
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
          'line-color': '#0e7490',
          'line-width': 2.2,
          'line-dasharray': [5, 4],
          'line-opacity': 0.85,
        },
      });
    }

    // Active VFR Route Line
    const routeCoords = route.waypoints.map(([lat, lon]) => [lon, lat]);
    const routeGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: routeCoords },
        },
      ],
    };

    if (map.getSource('vfr-route')) {
      (map.getSource('vfr-route') as maplibregl.GeoJSONSource).setData(routeGeoJson);
    } else {
      map.addSource('vfr-route', { type: 'geojson', data: routeGeoJson });
      map.addLayer({
        id: 'vfr-route-casing',
        type: 'line',
        source: 'vfr-route',
        paint: {
          'line-color': '#111418',
          'line-width': 6,
          'line-opacity': 0.8,
        },
      });
      map.addLayer({
        id: 'vfr-route-core',
        type: 'line',
        source: 'vfr-route',
        paint: {
          'line-color': '#f5b700',
          'line-width': 3.2,
        },
      });
    }

    // Emergency Divert Line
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
        id: 'divert-route-line',
        type: 'line',
        source: 'divert-route',
        paint: {
          'line-color': '#ef4444',
          'line-width': 4,
          'line-dasharray': [2, 2],
        },
      });
    }
  }, [
    styleVersion,
    position,
    safeRangeMiles,
    showGlideRing,
    glideRadiusMiles,
    route,
    divertTarget,
    liveAirspaceGeoJson,
    proLayer,
  ]);

  // Render Airport / Free Landing Zone ICAO Badges with 1-Tap "FLY HERE" button inside Popup
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    airportMarkersRef.current.forEach((m) => m.remove());
    airportMarkersRef.current = STARTER_PIT_STOPS.map((stop) => {
      const borderCol = stop.isFreeLanding ? '#22c55e' : '#f5b700';
      const el = document.createElement('div');
      el.style.cursor = 'pointer';
      el.innerHTML = `
        <div style="background:#111418; color:#ffffff; border:1.5px solid ${borderCol};
                    font:700 10px/1 'B612 Mono', monospace; padding:3px 5px; border-radius:4px;
                    box-shadow:0 2px 5px rgba(0,0,0,0.65); letter-spacing:0.04em;">
          ${stop.code}
        </div>
      `;

      const popupContent = document.createElement('div');
      popupContent.style.fontFamily = 'monospace';
      popupContent.style.color = '#111317';
      popupContent.style.fontSize = '12px';
      popupContent.innerHTML = `
        <div style="font-weight:700;">${stop.code} — ${stop.name}</div>
        <div style="display:inline-block; margin-top:3px; padding:1px 5px; border-radius:3px; font-size:10px; font-weight:700; background:${stop.isFreeLanding ? '#16803c' : '#d97706'}; color:#fff;">
          ${stop.landingFeeNote}
        </div>
        <div style="font-size:11px; margin-top:4px;">Surface: ${stop.surface} · Elev: ${stop.elevationFt} ft</div>
        <div style="font-size:11px;">CTAF: <strong>${stop.ctafFreq}</strong> · Fuel: ${stop.fuelType}</div>
        <div style="font-size:11px; margin-top:4px; opacity:0.85;">${stop.notes}</div>
        <button type="button" class="fly-here-btn" style="margin-top:7px; width:100%; padding:5px 8px; border-radius:6px; border:2px solid #1b1f24; background:#16803c; color:#fff; font-weight:700; font-size:11px; cursor:pointer;">
          SET AS DESTINATION
        </button>
      `;

      const popup = new maplibregl.Popup({ offset: 14, maxWidth: '250px' }).setDOMContent(
        popupContent
      );

      const flyBtn = popupContent.querySelector('.fly-here-btn') as HTMLButtonElement | null;
      if (flyBtn) {
        flyBtn.addEventListener('click', () => {
          onAirportSelectRef.current(stop);
          popup.remove();
        });
      }

      return new maplibregl.Marker({ element: el })
        .setLngLat([stop.lon, stop.lat])
        .setPopup(popup)
        .addTo(map);
    });
  }, [styleVersion]);

  // Render Waze Community Pilot Pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    pinMarkersRef.current.forEach((m) => m.remove());
    pinMarkersRef.current = pins.map((pin) => {
      const styleMap: Record<PilotReportType, { color: string; glyph: string }> = {
        rotor_turbulence: { color: '#ef4444', glyph: 'W' },
        low_vis: { color: '#64748b', glyph: 'C' },
        nearby_mogas: { color: '#16a34a', glyph: 'F' },
        landing_field: { color: '#0e7490', glyph: 'LZ' },
        traffic_hazard: { color: '#d97706', glyph: '!' },
      };
      const st = styleMap[pin.pin_type] ?? { color: '#f59e0b', glyph: '!' };

      const el = document.createElement('div');
      el.style.cursor = 'pointer';
      el.innerHTML = `
        <div style="width:26px; height:26px; border-radius:999px; background:${st.color}; color:#ffffff;
                    border:2px solid #ffffff; font:700 10px/1 monospace; display:flex;
                    align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(0,0,0,0.65);">
          ${st.glyph}
        </div>
      `;

      const popup = new maplibregl.Popup({ offset: 14, maxWidth: '235px' }).setHTML(`
        <div style="font-family:monospace; color:#111317; font-size:12px;">
          <div style="font-weight:700;">${pin.title}</div>
          <div style="font-size:11px; margin-top:3px;">${pin.notes}</div>
        </div>
      `);

      return new maplibregl.Marker({ element: el })
        .setLngLat([pin.lon, pin.lat])
        .setPopup(popup)
        .addTo(map);
    });
  }, [pins, styleVersion]);

  // Zero-flicker Persistent Destination Marker (Updates DOM text & position smoothly)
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
    const badgeColor = snappedLandingZone?.isFreeLanding ? '#22c55e' : '#f5b700';
    const label = snappedLandingZone
      ? `${snappedLandingZone.code} · ${snappedLandingZone.isFreeLanding ? 'FREE LZ' : 'LZ'} · ${distMi} MI`
      : `DEST · ${distMi} MI`;

    destDomRef.current.root.style.cursor = locked ? 'default' : 'grab';
    destDomRef.current.badgeEl.textContent = label;
    destDomRef.current.badgeEl.style.color = badgeColor;
    destDomRef.current.badgeEl.style.borderColor = badgeColor;
    destDomRef.current.circleEl.setAttribute('stroke', badgeColor);

    destMarkerRef.current.setDraggable(!locked);
    destMarkerRef.current.setLngLat([destination[1], destination[0]]);
  }, [destination, position, flightMode, snappedLandingZone, styleVersion]);

  // Effect A: Update Aircraft SVG ONLY when icon type or livery color changes (keeps helicopter rotor spinning smoothly!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!planeElRef.current) {
      const el = document.createElement('div');
      el.style.pointerEvents = 'none';
      el.style.zIndex = '15';
      planeElRef.current = el;
    }

    planeElRef.current.innerHTML = getAircraftSvg(aircraft.iconType, aircraft.liveryColor, 56, true);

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
  }, [aircraft.iconType, aircraft.liveryColor, styleVersion]);

  // Effect B: Smoothly Move Aircraft Marker & Centered Follow-Cam
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !planeMarkerRef.current) return;

    planeMarkerRef.current.setLngLat([position[1], position[0]]);
    planeMarkerRef.current.setRotation(headingDeg);

    if (isFollowing) {
      map.easeTo({
        center: [position[1], position[0]],
        bearing: trackUp ? headingDeg : 0,
        padding: trackUp
          ? { top: 135, bottom: 0, left: 0, right: 0 }
          : { top: 0, bottom: 0, left: 0, right: 0 },
        duration: 480,
        easing: (t) => t,
      });
    }
  }, [position, headingDeg, isFollowing, trackUp]);

  const handleRecenter = () => {
    setIsFollowing(true);
    mapRef.current?.easeTo({
      center: [position[1], position[0]],
      bearing: trackUp ? headingDeg : 0,
      padding: trackUp
        ? { top: 135, bottom: 0, left: 0, right: 0 }
        : { top: 0, bottom: 0, left: 0, right: 0 },
      duration: 450,
    });
  };

  const handleQuickReport = (type: PilotReportType) => {
    onSubmitWazeReport(type);
    setReportSheetOpen(false);
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border-2 border-[var(--border-bezel)] shadow-md">
      <div ref={containerRef} className="w-full h-full" />

      {/* 5-Second Auto-Dismissing Map Alert Pop-up */}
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
                ? 'bg-[#1a1e24] text-[#f7f2e4]'
                : mapToast.severity === 'caution'
                ? 'bg-[#f5b700] text-[#111317]'
                : 'bg-[#111418] text-[#f7f2e4]'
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
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-black/30 font-display text-[10px] font-bold uppercase tracking-wider">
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

      {/* Waze-Style Next-Turn / Guidance Pill in Travel Mode (hidden while 5s toast is shown) */}
      {flightMode === 'travel' && !mapToast && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#111418]/92 text-[#f7f2e4] border-2 border-[var(--runway-yellow)] shadow-xl max-w-[92%]">
          <span className="flex items-center gap-1 font-mono text-xs font-bold text-[var(--runway-yellow)] shrink-0">
            <Navigation
              className="w-3.5 h-3.5"
              style={{ transform: `rotate(${headingDeg}deg)` }}
            />
            {degreesToCardinal(headingDeg)} {headingDeg.toString().padStart(3, '0')}°
          </span>
          <span className="text-xs font-display font-bold tracking-wide uppercase truncate">
            {nextCueLabel}
          </span>
          <span className="font-mono text-xs text-[#4ade80] font-bold shrink-0">
            {distanceToDestMi} MI
          </span>
        </div>
      )}

      {/* Top-Left Planning Mode Hint Pill */}
      {flightMode === 'planning' && !mapToast && (
        <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#111418]/85 text-[#f7f2e4] border border-[var(--runway-yellow)]/70 text-[11px] font-mono shadow">
          <MapPin className="w-3.5 h-3.5 text-[var(--runway-yellow)] shrink-0" />
          <span>
            {autoSnapLanding
              ? 'Tap map: pin snaps to safest FREE landing strip'
              : 'Tap map or drag DEST pin to set exact route'}
          </span>
        </div>
      )}

      {/* Top-Right Compact Map Orientation & Re-Center Pills */}
      <div className="absolute top-24 right-2.5 z-10 flex flex-col gap-1.5 items-end">
        <button
          onClick={() => setTrackUp((t) => !t)}
          title="Switch between Track-Up cockpit view and North-Up chart view"
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] font-display text-[11px] font-bold uppercase shadow cursor-pointer ${
            trackUp
              ? 'bg-[var(--tower-teal)] text-white'
              : 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          {trackUp ? 'TRACK-UP' : 'NORTH-UP'}
        </button>

        {!isFollowing && (
          <button
            onClick={handleRecenter}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[11px] font-bold uppercase shadow-lg cursor-pointer animate-pulse"
          >
            <Crosshair className="w-3.5 h-3.5" />
            RE-CENTER
          </button>
        )}
      </div>

      {/* Bottom-Left Collapsible Map Legend */}
      <div className="absolute bottom-3 left-3 z-10">
        {!legendOpen ? (
          <button
            onClick={() => setLegendOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-panel)]/95 text-[var(--text-primary)] font-display text-xs font-bold uppercase shadow-lg cursor-pointer hover:bg-[var(--runway-yellow)] hover:text-[#111317]"
          >
            <Info className="w-3.5 h-3.5" />
            LEGEND
          </button>
        ) : (
          <div className="enamel-plate rounded-xl p-3 w-76 shadow-2xl space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-bezel)]/40 pb-1">
              <span className="font-display font-bold tracking-widest uppercase text-xs">
                MAP BUBBLES &amp; SYMBOLS
              </span>
              <button
                onClick={() => setLegendOpen(false)}
                className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                aria-label="Close legend"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#b91c1c]/40 border-2 border-dashed border-[#991b1b] shrink-0" />
                <span><strong>Dark Red:</strong> Restricted / Military Forbidden Airspace</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#2563eb]/30 border-2 border-dashed border-[#1d4ed8] shrink-0" />
                <span><strong>Blue Rings:</strong> Controlled Airspace (tap for your aircraft rule)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#f59e0b]/35 border-2 border-dashed border-[#d97706] shrink-0" />
                <span><strong>Amber:</strong> Congested Cities (Part 103 forbidden)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#ef4444]/35 border-2 border-dashed border-[#dc2626] shrink-0" />
                <span><strong>Red:</strong> Mountain Ridge Rotor / Wind Sink</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#22c55e]/20 border-2 border-dashed border-[#16a34a] shrink-0" />
                <span><strong>Green Circle:</strong> Engine-Out Safe Glide Radius</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full border-2 border-dashed border-[#0e7490] shrink-0" />
                <span><strong>Teal Circle:</strong> Safe Fuel Range (with reserve)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1 py-0.5 rounded bg-[#111418] text-white border border-[#22c55e] font-mono text-[9px] font-bold shrink-0">
                  KAJR
                </span>
                <span><strong>Green-Rim ICAO:</strong> FREE Landing Zones (tap to fly there)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#16a34a] text-white font-mono text-[9px] font-bold flex items-center justify-center border border-white shrink-0">
                  W
                </span>
                <span><strong>Waze Pins (W/C/F/LZ/!):</strong> Live Pilot Reports</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Right Waze-Style 1-Tap Pilot Report FAB + Glove-Friendly Picker */}
      <div className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
        {reportSheetOpen && (
          <div className="enamel-plate rounded-2xl p-2.5 w-60 shadow-2xl space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-bezel)]/40 pb-1">
              <span className="font-display text-xs font-bold uppercase tracking-wider">
                DROP WAZE PILOT REPORT
              </span>
              <button
                onClick={() => setReportSheetOpen(false)}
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
                className="p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display font-bold uppercase flex flex-col items-center gap-1 cursor-pointer hover:brightness-110"
              >
                <Flag className="w-4 h-4" />
                Good Open LZ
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

        <button
          onClick={() => setReportSheetOpen((v) => !v)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-xs font-bold uppercase tracking-wider shadow-xl cursor-pointer hover:brightness-105"
        >
          <PlusCircle className="w-4 h-4" />
          REPORT
        </button>
      </div>

      {/* Bottom-Center Quick Action Bar while in Travel Mode */}
      {flightMode === 'travel' && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-[#111418]/92 px-2.5 py-1.5 rounded-full border-2 border-[var(--runway-yellow)] shadow-2xl">
          <button
            onClick={onToggleSimulate}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-display text-xs font-bold uppercase cursor-pointer ${
              isSimulating
                ? 'bg-[var(--runway-yellow)] text-[#111317]'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            <Play className="w-3 h-3 fill-current" />
            {isSimulating ? 'PAUSE' : 'SIM'}
          </button>

          {isSimulating && (
            <button
              onClick={onCycleSimSpeed}
              title="Change simulator playback speed"
              className="px-2 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[var(--runway-yellow)] font-mono text-[11px] font-bold cursor-pointer"
            >
              {simSpeedMultiplier}x
            </button>
          )}

          <button
            onClick={onEmergencyDivert}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--aviation-red)] text-white font-display text-xs font-bold uppercase cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" />
            DIVERT
          </button>

          <button
            onClick={onEndTrip}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white font-display text-xs font-bold uppercase cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            END
          </button>
        </div>
      )}
    </div>
  );
}
