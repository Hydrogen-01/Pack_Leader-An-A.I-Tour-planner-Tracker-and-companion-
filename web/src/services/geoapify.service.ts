import axios from 'axios';
import { ICoordinates } from '@packleader/shared';

const DEFAULT_GEOAPIFY_KEY = import.meta.env.VITE_GEOAPIFY_API_KEY || '';
const GEOAPIFY_STORAGE_KEY = 'packleader_geoapify_api_key';

export function getActiveGeoapifyKey(): string {
  try {
    const userOverride = localStorage.getItem(GEOAPIFY_STORAGE_KEY);
    if (userOverride && userOverride.trim()) return userOverride.trim();
  } catch {
    // ignore
  }
  return DEFAULT_GEOAPIFY_KEY;
}

export function saveGeoapifyKey(key: string): void {
  try {
    localStorage.setItem(GEOAPIFY_STORAGE_KEY, key.trim());
  } catch {
    // ignore
  }
}

export function getGeoapifyTileUrl(style: 'google' | 'dark'): string {
  const apiKey = getActiveGeoapifyKey();
  if (!apiKey) {
    return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  }
  const mapStyle = style === 'google' ? 'osm-bright' : 'dark-matter-purple-roads';
  return `https://maps.geoapify.com/v1/tile/${mapStyle}/{z}/{x}/{y}.png?apiKey=${apiKey}`;
}

export function getGeoapifyAttribution(): string {
  const apiKey = getActiveGeoapifyKey();
  if (!apiKey) {
    return '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors';
  }
  return 'Powered by <a href="https://www.geoapify.com/" target="_blank">Geoapify</a> | &copy; OpenStreetMap';
}

export function getGeoapifyTileLayerOptions(style: 'google' | 'dark'): {
  attribution: string;
  maxZoom: number;
  className?: string;
} {
  const hasKey = Boolean(getActiveGeoapifyKey());
  return {
    attribution: getGeoapifyAttribution(),
    maxZoom: 19,
    ...(!hasKey && style === 'dark' ? { className: 'pl-osm-dark-tiles' } : {}),
  };
}

export interface GeoapifyCityPlace {
  id: string;
  name: string;
  state: string;
  formatted: string;
  coordinates: ICoordinates;
}

export async function autocompletePlacesGeoapify(query: string): Promise<GeoapifyCityPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const apiKey = getActiveGeoapifyKey();
  if (apiKey) {
    try {
      const res = await axios.get('https://api.geoapify.com/v1/geocode/autocomplete', {
        params: {
          text: trimmed,
          filter: 'countrycode:in',
          limit: 8,
          apiKey,
        },
        timeout: 5000,
      });

      const features = res.data?.features || [];
      if (features.length > 0) {
        return features.map((f: any, idx: number) => {
          const p = f.properties || {};
          const city = p.city || p.town || p.village || p.state_district || p.name || p.formatted?.split(',')[0] || trimmed;
          return {
            id: `geo-${p.place_id || idx}`,
            name: city,
            state: p.state || p.country || 'India',
            formatted: p.formatted || city,
            coordinates: {
              latitude: Number(p.lat),
              longitude: Number(p.lon),
            },
          };
        });
      }
    } catch {
      // Fall through to free OpenStreetMap Nominatim India search
    }
  }

  // Zero-key all-India place search (every state, city, town, village & landmark in India)
  try {
    const res = await axios.get('https://nominatim.openstreetmap.org/search', {
      params: {
        q: trimmed,
        format: 'jsonv2',
        addressdetails: 1,
        countrycodes: 'in',
        limit: 8,
      },
      headers: {
        'Accept-Language': 'en',
      },
      timeout: 6000,
    });

    const items = Array.isArray(res.data) ? res.data : [];
    return items.map((item: any, idx: number) => {
      const addr = item.address || {};
      const name =
        item.name ||
        addr.city ||
        addr.town ||
        addr.village ||
        addr.suburb ||
        addr.county ||
        addr.state ||
        item.display_name?.split(',')[0] ||
        trimmed;
      const state = addr.state || addr.state_district || 'India';
      return {
        id: `osm-${item.place_id || idx}`,
        name,
        state,
        formatted: item.display_name || `${name}, ${state}`,
        coordinates: {
          latitude: Number(item.lat),
          longitude: Number(item.lon),
        },
      };
    });
  } catch {
    return [];
  }
}

export interface GeoapifyIpLocation {
  latitude: number;
  longitude: number;
  city: string;
}

export async function fetchCurrentLocationGeoapify(): Promise<GeoapifyIpLocation | null> {
  const apiKey = getActiveGeoapifyKey();
  if (!apiKey) return null;

  try {
    const res = await axios.get('https://api.geoapify.com/v1/ipinfo', {
      params: { apiKey },
      timeout: 5000,
    });
    const loc = res.data?.location;
    if (loc && typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
      return {
        latitude: loc.latitude,
        longitude: loc.longitude,
        city: res.data?.city?.name || 'Kolkata',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export interface GeoapifyRouteResult {
  distanceKm: number;
  durationMinutes: number;
  coordinates: ICoordinates[];
}

function downsampleCoordinates(rawPairs: number[][], maxPoints = 220): ICoordinates[] {
  if (rawPairs.length <= maxPoints) {
    return rawPairs.map(([lon, lat]) => ({ latitude: lat, longitude: lon }));
  }
  const step = Math.ceil(rawPairs.length / maxPoints);
  const result: ICoordinates[] = [];
  for (let i = 0; i < rawPairs.length; i += step) {
    const [lon, lat] = rawPairs[i];
    result.push({ latitude: lat, longitude: lon });
  }
  const last = rawPairs[rawPairs.length - 1];
  result.push({ latitude: last[1], longitude: last[0] });
  return result;
}

export async function fetchGeoapifyRoute(
  origin: ICoordinates,
  destination: ICoordinates,
  vehicleType: 'bike' | 'car',
  routeType: 'balanced' | 'short' = 'balanced'
): Promise<GeoapifyRouteResult | null> {
  const apiKey = getActiveGeoapifyKey();
  if (apiKey) {
    try {
      const mode = vehicleType === 'bike' ? 'motorcycle' : 'drive';
      const res = await axios.get('https://api.geoapify.com/v1/routing', {
        params: {
          waypoints: `${origin.latitude},${origin.longitude}|${destination.latitude},${destination.longitude}`,
          mode,
          type: routeType,
          apiKey,
        },
        timeout: 8000,
      });

      const feature = res.data?.features?.[0];
      if (feature) {
        const props = feature.properties || {};
        const distanceKm = Math.round((props.distance || 0) / 1000);
        const durationMinutes = Math.round((props.time || 0) / 60);

        let rawPairs: number[][] = [];
        if (feature.geometry?.type === 'MultiLineString') {
          rawPairs = feature.geometry.coordinates.flat();
        } else if (feature.geometry?.type === 'LineString') {
          rawPairs = feature.geometry.coordinates;
        }

        if (rawPairs.length >= 2) {
          return {
            distanceKm,
            durationMinutes,
            coordinates: downsampleCoordinates(rawPairs, 220),
          };
        }
      }
    } catch {
      // Fall through to free OSRM highway routing fallback
    }
  }

  // Zero-key real road routing via OSRM public router
  try {
    const profile = 'driving';
    const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
    const res = await axios.get(url, {
      params: {
        overview: 'full',
        geometries: 'geojson',
        alternatives: routeType === 'short' ? 'true' : 'false',
      },
      timeout: 8000,
    });

    const routes = res.data?.routes || [];
    const chosen = routeType === 'short' && routes[1] ? routes[1] : routes[0];
    if (!chosen?.geometry?.coordinates?.length) return null;

    const rawPairs: number[][] = chosen.geometry.coordinates;
    return {
      distanceKm: Math.round((chosen.distance || 0) / 1000),
      durationMinutes: Math.round((chosen.duration || 0) / 60),
      coordinates: downsampleCoordinates(rawPairs, 220),
    };
  } catch {
    return null;
  }
}

function latLngToTileXY(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = Math.pow(2, zoom);
  const x = Math.floor(((lng + 180) / 360) * scale);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale
  );
  return { x, y };
}

/**
 * Pre-download real map tiles along a corridor into Cache Storage ('packleader-map-tiles-v1')
 * so the map remains usable with zero interruption when the network drops.
 */
export async function precacheCorridorTiles(
  coordinates: ICoordinates[],
  style: 'google' | 'dark' = 'google',
  onProgress?: (percent: number) => void
): Promise<{ cached: number; total: number }> {
  if (!('caches' in window) || coordinates.length === 0) {
    onProgress?.(100);
    return { cached: 0, total: 0 };
  }

  const cache = await caches.open('packleader-map-tiles-v1');
  const tileTemplate = getGeoapifyTileUrl(style);
  const urlSet = new Set<string>();

  // Sample corridor points across practical highway zoom levels (z=7, 8, 9)
  const sampleStep = Math.max(1, Math.floor(coordinates.length / 8));
  const sampled = coordinates.filter((_, idx) => idx % sampleStep === 0 || idx === coordinates.length - 1);

  for (const zoom of [7, 8, 9]) {
    for (const c of sampled) {
      const { x, y } = latLngToTileXY(c.latitude, c.longitude, zoom);
      const url = tileTemplate
        .replace('{z}', String(zoom))
        .replace('{x}', String(x))
        .replace('{y}', String(y));
      urlSet.add(url);
    }
  }

  const urls = Array.from(urlSet).slice(0, 60);
  let completed = 0;
  let cached = 0;

  // Fetch in gentle batches to respect rate limits
  const batchSize = 6;
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (existing) {
            cached++;
          } else {
            const res = await fetch(url);
            if (res.ok) {
              await cache.put(url, res.clone());
              cached++;
            }
          }
        } catch {
          // ignore individual offline tile failure
        } finally {
          completed++;
          onProgress?.(Math.min(100, Math.round((completed / urls.length) * 100)));
        }
      })
    );
  }

  onProgress?.(100);
  return { cached, total: urls.length };
}
