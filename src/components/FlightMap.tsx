import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import {
  type AircraftProfile,
  generateWindRangePolygon,
} from '../lib/flightPhysics';
import {
  type PlannedRouteResult,
  STARTER_HAZARDS,
  STARTER_PIT_STOPS,
} from '../lib/flightRouter';

export interface CommunityPin {
  id: string;
  lat: number;
  lon: number;
  pin_type: string;
  title: string;
  notes?: string;
}

interface FlightMapProps {
  theme: 'day' | 'night';
  proLayer: boolean;
  aircraft: AircraftProfile;
  position: [number, number]; // [lat, lon]
  headingDeg: number;
  safeRangeMiles: number;
  windSpeedKts: number;
  windDirDeg: number;
  route: PlannedRouteResult | null;
  divertTarget: [number, number] | null;
  pins: CommunityPin[];
  liveAirspaceGeoJson: GeoJSON.FeatureCollection | null;
  onMapClickSetDestination: (lat: number, lon: number) => void;
}

function buildCursorSvg(icon: AircraftProfile['cursorIcon'], color: string): string {
  if (icon === 'helicopter') {
    return `<svg width="42" height="42" viewBox="0 0 42 42" xmlns="http://www.w3.org/2000/svg">
      <rect x="18" y="8" width="6" height="16" rx="3" fill="${color}" stroke="#111317" stroke-width="2"/>
      <line x1="21" y1="24" x2="21" y2="37" stroke="#111317" stroke-width="3"/>
      <line x1="17" y1="36" x2="25" y2="36" stroke="${color}" stroke-width="2.5"/>
      <g class="rotor-spin">
        <line x1="5" y1="16" x2="37" y2="16" stroke="#111317" stroke-width="3" stroke-linecap="round"/>
        <line x1="21" y1="2" x2="21" y2="30" stroke="#111317" stroke-width="2.5" stroke-linecap="round"/>
      </g>
      <circle cx="21" cy="16" r="3" fill="#ffffff" stroke="#111317" stroke-width="1.5"/>
    </svg>`;
  }
  if (icon === 'paramotor') {
    return `<svg width="42" height="42" viewBox="0 0 42 42" xmlns="http://www.w3.org/2000/svg">
      <path d="M5 24 Q21 6 37 24 Q21 17 5 24 Z" fill="${color}" stroke="#111317" stroke-width="2"/>
      <circle cx="21" cy="28" r="4" fill="#ffffff" stroke="#111317" stroke-width="2"/>
    </svg>`;
  }
  return `<svg width="42" height="42" viewBox="0 0 42 42" xmlns="http://www.w3.org/2000/svg">
    <path d="M21 4 L25 16 L39 20 L39 24 L25 22 L24 33 L30 37 L30 39 L21 37 L12 39 L12 37 L18 33 L17 22 L3 24 L3 20 L17 16 Z"
      fill="${color}" stroke="#111317" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;
}

function makeCirclePolygon(lat: number, lon: number, radiusMi: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 36; i++) {
    const rad = (i / 36) * 2 * Math.PI;
    const dLat = (radiusMi / 69) * Math.cos(rad);
    const dLon = (radiusMi / (69 * Math.cos((lat * Math.PI) / 180))) * Math.sin(rad);
    pts.push([lon + dLon, lat + dLat]);
  }
  return pts;
}

export const FlightMap: React.FC<FlightMapProps> = ({
  theme,
  proLayer,
  aircraft,
  position,
  headingDeg,
  safeRangeMiles,
  windSpeedKts,
  windDirDeg,
  route,
  divertTarget,
  pins,
  liveAirspaceGeoJson,
  onMapClickSetDestination,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const aircraftMarkerRef = useRef<maplibregl.Marker | null>(null);
  const pinMarkersRef = useRef<maplibregl.Marker[]>([]);

  const tileUrl =
    theme === 'night'
      ? 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'
      : 'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          basemap: {
            type: 'raster',
            tiles: [tileUrl],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap &copy; CARTO | FAA Public Domain Data',
          },
        },
        layers: [{ id: 'basemap-layer', type: 'raster', source: 'basemap' }],
      },
      center: [position[1], position[0]],
      zoom: 7,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');

    map.on('click', (e) => {
      onMapClickSetDestination(Number(e.lngLat.lat.toFixed(4)), Number(e.lngLat.lng.toFixed(4)));
    });

    map.on('load', () => {
      // Built-in fallback airspace / congested / mountain wave rings
      const hazardFeatures: GeoJSON.Feature[] = STARTER_HAZARDS.map((h) => ({
        type: 'Feature',
        properties: { name: h.name, kind: h.kind },
        geometry: { type: 'Polygon', coordinates: [makeCirclePolygon(h.lat, h.lon, h.radiusMi)] },
      }));

      map.addSource('hazards', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: hazardFeatures },
      });

      map.addLayer({
        id: 'hazards-fill',
        type: 'fill',
        source: 'hazards',
        paint: {
          'fill-color': [
            'match',
            ['get', 'kind'],
            'CLASS_B', '#1d4ed8',
            'CLASS_C', '#9333ea',
            'MOUNTAIN_RIDGE', '#d97706',
            'CONGESTED', '#f5b700',
            '#dc2626',
          ],
          'fill-opacity': 0.22,
        },
      });

      map.addLayer({
        id: 'hazards-line',
        type: 'line',
        source: 'hazards',
        paint: {
          'line-color': [
            'match',
            ['get', 'kind'],
            'CLASS_B', '#1d4ed8',
            'CLASS_C', '#9333ea',
            'MOUNTAIN_RIDGE', '#ea580c',
            '#b45309',
          ],
          'line-width': 2,
          'line-dasharray': [3, 2],
        },
      });

      // Live FAA ADDS Airspace source
      map.addSource('faa-airspace', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'faa-airspace-line',
        type: 'line',
        source: 'faa-airspace',
        paint: { 'line-color': '#0e5a6d', 'line-width': 2 },
      });

      // Wind-warped fuel range ring
      map.addSource('range-ring', {
        type: 'geojson',
        data: generateWindRangePolygon(position[0], position[1], safeRangeMiles, aircraft.cruiseSpeedKts, windSpeedKts, windDirDeg),
      });
      map.addLayer({
        id: 'range-ring-fill',
        type: 'fill',
        source: 'range-ring',
        paint: { 'fill-color': '#16803c', 'fill-opacity': 0.1 },
      });
      map.addLayer({
        id: 'range-ring-line',
        type: 'line',
        source: 'range-ring',
        paint: { 'line-color': '#16803c', 'line-width': 2.5, 'line-dasharray': [4, 3] },
      });

      // Planned A* Route Line
      map.addSource('route-line', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'route-line-stroke',
        type: 'line',
        source: 'route-line',
        paint: { 'line-color': '#0e5a6d', 'line-width': 4 },
      });

      // Emergency Divert Line
      map.addSource('divert-line', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'divert-line-stroke',
        type: 'line',
        source: 'divert-line',
        paint: { 'line-color': '#d9381e', 'line-width': 4, 'line-dasharray': [2, 2] },
      });

      // Starter Pit Stops Layer
      STARTER_PIT_STOPS.forEach((stop) => {
        const el = document.createElement('div');
        el.className = 'px-1.5 py-0.5 rounded bg-[#111317] text-[#f5b700] border border-[#f5b700] font-mono text-[10px] font-bold shadow cursor-pointer';
        el.textContent = stop.code;
        new maplibregl.Marker({ element: el })
          .setLngLat([stop.lon, stop.lat])
          .setPopup(
            new maplibregl.Popup({ offset: 12 }).setHTML(
              `<div style="font-family:sans-serif;font-size:12px;color:#111317">
                <strong>${stop.code} — ${stop.name}</strong><br/>
                Runway: ${stop.runwayLengthFt} x ${stop.runwayWidthFt} ft (${stop.surface})<br/>
                Fuel: ${stop.fuelTypes.join(', ').toUpperCase()}<br/>
                <em>${stop.notes}</em>
              </div>`
            )
          )
          .addTo(map);
      });
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Swap Day/Night Basemap Tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const src = map.getSource('basemap') as maplibregl.RasterTileSource | undefined;
    if (src && typeof src.setTiles === 'function') {
      src.setTiles([tileUrl]);
    }
  }, [tileUrl]);

  // Update Aircraft Custom Cursor & Range Ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const el = document.createElement('div');
    el.style.width = '42px';
    el.style.height = '42px';
    el.style.transform = `rotate(${headingDeg}deg)`;
    el.innerHTML = buildCursorSvg(aircraft.cursorIcon, aircraft.cursorColor);

    if (aircraftMarkerRef.current) aircraftMarkerRef.current.remove();
    aircraftMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([position[1], position[0]])
      .addTo(map);

    const rangeSrc = map.getSource('range-ring') as maplibregl.GeoJSONSource | undefined;
    if (rangeSrc) {
      rangeSrc.setData(
        generateWindRangePolygon(
          position[0],
          position[1],
          safeRangeMiles,
          aircraft.cruiseSpeedKts,
          windSpeedKts,
          windDirDeg
        )
      );
    }
  }, [aircraft, position, headingDeg, safeRangeMiles, windSpeedKts, windDirDeg]);

  // Update Planned Route & Divert Line & Live Airspace
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const routeSrc = map.getSource('route-line') as maplibregl.GeoJSONSource | undefined;
    if (routeSrc) {
      routeSrc.setData(
        route
          ? {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: { type: 'LineString', coordinates: route.waypoints },
                },
              ],
            }
          : { type: 'FeatureCollection', features: [] }
      );
    }

    const divertSrc = map.getSource('divert-line') as maplibregl.GeoJSONSource | undefined;
    if (divertSrc) {
      divertSrc.setData(
        divertTarget
          ? {
              type: 'FeatureCollection',
              features: [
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
              ],
            }
          : { type: 'FeatureCollection', features: [] }
      );
    }

    const faaSrc = map.getSource('faa-airspace') as maplibregl.GeoJSONSource | undefined;
    if (faaSrc && liveAirspaceGeoJson) {
      faaSrc.setData(liveAirspaceGeoJson);
    }
  }, [route, divertTarget, liveAirspaceGeoJson, position, proLayer]);

  // Render Waze-Style Community Pilot Pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    pinMarkersRef.current.forEach((m) => m.remove());
    pinMarkersRef.current = pins.map((pin) => {
      const el = document.createElement('div');
      el.className = 'w-6 h-6 rounded-full bg-[#d9381e] text-white border-2 border-white flex items-center justify-center text-xs font-bold shadow cursor-pointer';
      el.textContent = '!';
      return new maplibregl.Marker({ element: el })
        .setLngLat([pin.lon, pin.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 12 }).setHTML(
            `<div style="font-family:sans-serif;font-size:12px;color:#111317">
              <strong>${pin.title}</strong><br/>
              <span style="font-size:10px;text-transform:uppercase;color:#b45309">Unverified Pilot Report • ${pin.pin_type}</span><br/>
              ${pin.notes ?? ''}
            </div>`
          )
        )
        .addTo(map);
    });
  }, [pins]);

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border-2 border-[var(--border-bezel)]">
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute bottom-2 left-2 z-10 bg-[#111317]/90 text-white px-2.5 py-1 rounded text-[11px] font-mono">
        TAP MAP TO ROUTE • {proLayer ? 'PRO LAYER ACTIVE' : 'EASY VIEW'}
      </div>
    </div>
  );
};
