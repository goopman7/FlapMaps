import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  Compass,
  Crosshair,
  Info,
  MapPin,
  Play,
  Radio,
  Square,
  X,
} from 'lucide-react';
import type { AircraftProfile } from '../lib/flightPhysics';
import {
  STARTER_HAZARD_ZONES,
  STARTER_PIT_STOPS,
  haversineMiles,
  type SafeRouteResult,
} from '../lib/flightRouter';
import { getAircraftSvg } from '../utils/aircraftIcons';
import type { FlightMode } from './DashCluster';

export interface CommunityPin {
  id: string;
  lat: number;
  lon: number;
  pin_type: 'rotor_turbulence' | 'nearby_mogas' | 'landing_field' | 'hazard';
  title: string;
  notes: string;
}

interface FlightMapProps {
  theme: 'day' | 'night';
  proLayer: boolean;
  flightMode: FlightMode;
  isSimulating: boolean;
  aircraft: AircraftProfile;
  position: [number, number];
  destination: [number, number];
  headingDeg: number;
  safeRangeMiles: number;
  route: SafeRouteResult;
  divertTarget: [number, number] | null;
  pins: CommunityPin[];
  liveAirspaceGeoJson: GeoJSON.FeatureCollection | null;
  onMapClickSetDestination: (lat: number, lon: number) => void;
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
  // Free OpenFreeMap vector tiles — zero API key required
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

function buildDestPinElement(distMiles: number, locked: boolean): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cursor = locked ? 'default' : 'grab';
  el.style.userSelect = 'none';
  el.innerHTML = `
    <div style="display:flex; flex-direction:column; align-items:center; transform:translateY(-2px);">
      <div style="background:#111418; color:#f5b700; border:1.5px solid #f5b700;
                  font:700 10px/1.1 'B612 Mono', monospace; padding:3px 6px; border-radius:4px;
                  margin-bottom:2px; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.65);">
        DEST · ${distMiles} MI
      </div>
      <svg width="34" height="42" viewBox="0 0 34 42" style="filter:drop-shadow(0 3px 5px rgba(0,0,0,0.75));">
        <path d="M17 1.5C8.9 1.5 2.5 7.9 2.5 16c0 10.2 14.5 23.5 14.5 23.5S31.5 26.2 31.5 16C31.5 7.9 25.1 1.5 17 1.5z"
              fill="#d9381e" stroke="#ffffff" stroke-width="2.6"/>
        <circle cx="17" cy="16" r="5.5" fill="#111418" stroke="#f5b700" stroke-width="2"/>
      </svg>
    </div>
  `;
  return el;
}

export function FlightMap({
  theme,
  proLayer,
  flightMode,
  isSimulating,
  aircraft,
  position,
  destination,
  headingDeg,
  safeRangeMiles,
  route,
  divertTarget,
  pins,
  liveAirspaceGeoJson,
  onMapClickSetDestination,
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
  const airportMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pinMarkersRef = useRef<maplibregl.Marker[]>([]);
  const flightModeRef = useRef<FlightMode>(flightMode);
  const onDestClickRef = useRef(onMapClickSetDestination);

  const [isFollowing, setIsFollowing] = useState(true);
  const [trackUp, setTrackUp] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [styleVersion, setStyleVersion] = useState(0);

  flightModeRef.current = flightMode;
  onDestClickRef.current = onMapClickSetDestination;

  // Automatically enable Track-Up + Follow-Cam when entering Travel Mode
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

    // Pause follow-cam if pilot drags the map manually
    map.on('dragstart', () => {
      setIsFollowing(false);
    });

    // Click map in Planning Mode to place/move destination pin
    map.on('click', (e) => {
      if (flightModeRef.current === 'travel') return;
      // Ignore clicks directly on interactive hazard polygons
      const features = map.queryRenderedFeatures(e.point, {
        layers: map.getLayer('hazard-fill') ? ['hazard-fill'] : [],
      });
      if (features.length > 0 && features[0].properties?.name) {
        const props = features[0].properties;
        new maplibregl.Popup({ closeButton: true, maxWidth: '250px' })
          .setLngLat(e.lngLat)
          .setHTML(`
            <div style="font-family:monospace; color:#111317; font-size:12px;">
              <div style="font-weight:700; margin-bottom:3px;">${props.name}</div>
              <div style="font-size:11px; opacity:0.85;">Floor: ${props.floorFt} · Ceiling: ${props.ceilingFt}</div>
              <div style="margin-top:4px; font-size:11px;">${props.description}</div>
              <div style="margin-top:5px; font-size:10px; color:#0e5a6d;">Tip: Click open airspace outside this ring to drop your destination pin.</div>
            </div>
          `)
          .addTo(map);
        return;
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

  // Draw / update GeoJSON overlays (Airspace bubbles, Fuel range ring, Active VFR route, Divert line)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    // 1. Starter Hazard & Airspace Zones (Blue = Controlled Airspace, Amber/Red = Congested / Ridge Rotor)
    const hazardFeatures: GeoJSON.Feature[] = STARTER_HAZARD_ZONES.map((hz) => ({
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
    }));

    const hazardGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: hazardFeatures,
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
            'class_b', '#1d4ed8',
            'class_c', '#0369a1',
            'class_d', '#0284c7',
            'congested', '#d97706',
            'ridge_rotor', '#dc2626',
            '#475569',
          ],
          'line-width': 2,
          'line-dasharray': [3, 2],
        },
      });
    }

    // 2. Live FAA ADDS Airspace (when fetched via /api/flight-data)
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

    // 3. Safe Fuel Range Circle around current aircraft position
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

    // 4. Active VFR Route Line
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

    // 5. Emergency Divert Line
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
  }, [styleVersion, position, safeRangeMiles, route, divertTarget, liveAirspaceGeoJson, proLayer]);

  // Render Airport / Pit-Stop ICAO Badges with On-Tap Detail Popups
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    airportMarkersRef.current.forEach((m) => m.remove());
    airportMarkersRef.current = STARTER_PIT_STOPS.map((stop) => {
      const el = document.createElement('div');
      el.style.cursor = 'pointer';
      el.innerHTML = `
        <div style="background:#111418; color:#ffffff; border:1.5px solid #f5b700;
                    font:700 10px/1 'B612 Mono', monospace; padding:3px 5px; border-radius:4px;
                    box-shadow:0 2px 5px rgba(0,0,0,0.65); letter-spacing:0.04em;">
          ${stop.code}
        </div>
      `;

      const popup = new maplibregl.Popup({ offset: 14, maxWidth: '240px' }).setHTML(`
        <div style="font-family:monospace; color:#111317; font-size:12px;">
          <div style="font-weight:700;">${stop.code} — ${stop.name}</div>
          <div style="font-size:11px; margin-top:3px;">CTAF: <strong>${stop.ctafFreq}</strong> · Elev: ${stop.elevationFt} ft</div>
          <div style="font-size:11px;">Fuel: ${stop.fuelType}</div>
          <div style="font-size:11px; margin-top:4px; opacity:0.85;">${stop.notes}</div>
        </div>
      `);

      return new maplibregl.Marker({ element: el })
        .setLngLat([stop.lon, stop.lat])
        .setPopup(popup)
        .addTo(map);
    });
  }, [styleVersion]);

  // Render Community Waze Pilot Pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    pinMarkersRef.current.forEach((m) => m.remove());
    pinMarkersRef.current = pins.map((pin) => {
      const color =
        pin.pin_type === 'rotor_turbulence'
          ? '#ef4444'
          : pin.pin_type === 'nearby_mogas'
          ? '#16a34a'
          : '#f59e0b';
      const glyph = pin.pin_type === 'rotor_turbulence' ? '!' : pin.pin_type === 'nearby_mogas' ? 'F' : 'P';

      const el = document.createElement('div');
      el.style.cursor = 'pointer';
      el.innerHTML = `
        <div style="width:24px; height:24px; border-radius:999px; background:${color}; color:#ffffff;
                    border:2px solid #ffffff; font:700 12px/1 monospace; display:flex;
                    align-items:center; justify-content:center; box-shadow:0 2px 6px rgba(0,0,0,0.65);">
          ${glyph}
        </div>
      `;

      const popup = new maplibregl.Popup({ offset: 14, maxWidth: '230px' }).setHTML(`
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

  // Visible, Draggable Destination Pin (Locked during Travel Mode, visible always)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const distMi = Math.round(haversineMiles(position[0], position[1], destination[0], destination[1]));
    const locked = flightMode === 'travel';

    if (destMarkerRef.current) {
      destMarkerRef.current.remove();
    }

    const marker = new maplibregl.Marker({
      element: buildDestPinElement(distMi, locked),
      anchor: 'bottom',
      draggable: !locked,
    })
      .setLngLat([destination[1], destination[0]])
      .addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLngLat();
      onDestClickRef.current(pos.lat, pos.lng);
    });

    destMarkerRef.current = marker;
  }, [destination, position, flightMode, styleVersion]);

  // Detailed Custom SVG Aircraft Marker + Centered Follow-Cam
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!planeElRef.current) {
      const el = document.createElement('div');
      el.style.pointerEvents = 'none';
      el.style.zIndex = '15';
      planeElRef.current = el;
    }

    planeElRef.current.innerHTML = getAircraftSvg(aircraft.iconType, aircraft.liveryColor, 54, true);

    if (!planeMarkerRef.current) {
      planeMarkerRef.current = new maplibregl.Marker({
        element: planeElRef.current,
        rotationAlignment: 'map',
        pitchAlignment: 'map',
      })
        .setLngLat([position[1], position[0]])
        .setRotation(headingDeg)
        .addTo(map);
    } else {
      planeMarkerRef.current.setLngLat([position[1], position[0]]);
      planeMarkerRef.current.setRotation(headingDeg);
    }

    if (isFollowing) {
      map.easeTo({
        center: [position[1], position[0]],
        bearing: trackUp ? headingDeg : 0,
        padding: trackUp
          ? { top: 130, bottom: 0, left: 0, right: 0 }
          : { top: 0, bottom: 0, left: 0, right: 0 },
        duration: 500,
        easing: (t) => t,
      });
    }
  }, [position, headingDeg, aircraft.iconType, aircraft.liveryColor, isFollowing, trackUp]);

  const handleRecenter = () => {
    setIsFollowing(true);
    mapRef.current?.easeTo({
      center: [position[1], position[0]],
      bearing: trackUp ? headingDeg : 0,
      padding: trackUp
        ? { top: 130, bottom: 0, left: 0, right: 0 }
        : { top: 0, bottom: 0, left: 0, right: 0 },
      duration: 450,
    });
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border-2 border-[var(--border-bezel)] shadow-md">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Subtle Hint Pill in Planning Mode */}
      {flightMode === 'planning' && (
        <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#111418]/85 text-[#f7f2e4] border border-[var(--runway-yellow)]/70 text-[11px] font-mono shadow">
          <MapPin className="w-3.5 h-3.5 text-[var(--runway-yellow)] shrink-0" />
          <span>Click map or drag red DEST pin to set route</span>
        </div>
      )}

      {/* Top-Right Compact Map Orientation & Follow Pills (below zoom controls) */}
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
            MAP LEGEND
          </button>
        ) : (
          <div className="enamel-plate rounded-xl p-3 w-72 shadow-2xl space-y-2 text-xs">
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
                <span className="w-4 h-4 rounded-full bg-[#2563eb]/30 border-2 border-dashed border-[#1d4ed8] shrink-0" />
                <span><strong>Blue Rings:</strong> Controlled Airspace (Class B/C/D — ATC clearance)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#f59e0b]/35 border-2 border-dashed border-[#d97706] shrink-0" />
                <span><strong>Amber Bubbles:</strong> Congested City Areas (Part 103 avoid)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#ef4444]/35 border-2 border-dashed border-[#dc2626] shrink-0" />
                <span><strong>Red Bubbles:</strong> Mountain Ridge Rotor / Wind Sink</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full border-2 border-dashed border-[#0e7490] shrink-0" />
                <span><strong>Teal Dashed Circle:</strong> Safe Fuel Range (with reserve)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-1 py-0.5 rounded bg-[#111418] text-white border border-[#f5b700] font-mono text-[9px] font-bold shrink-0">
                  KAJR
                </span>
                <span><strong>Black ICAO Tags:</strong> Airports, Fuel &amp; Divert Fields (tap for CTAF)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#d9381e] border-2 border-white shrink-0" />
                <span><strong>Red DEST Pin &amp; Yellow Line:</strong> Destination &amp; Active VFR Route</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#16a34a] text-white font-mono text-[9px] font-bold flex items-center justify-center border border-white shrink-0">
                  F
                </span>
                <span><strong>Pilot Pins (! / F):</strong> Community Wind / Mogas Reports</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Center Quick Action Bar while in Travel Mode */}
      {flightMode === 'travel' && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-[#111418]/90 px-3 py-1.5 rounded-full border-2 border-[var(--runway-yellow)] shadow-2xl">
          <button
            onClick={onToggleSimulate}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-display text-xs font-bold uppercase cursor-pointer ${
              isSimulating
                ? 'bg-[var(--runway-yellow)] text-[#111317]'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            <Play className="w-3 h-3 fill-current" />
            {isSimulating ? 'PAUSE SIM' : 'SIMULATE'}
          </button>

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
            END TRIP
          </button>
        </div>
      )}
    </div>
  );
}
