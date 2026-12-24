// World frame: metres, x = east, y = up, z = south, origin = Sydney Airport reference point.
// It is Web Mercator rescaled by the true ellipsoidal metres-per-degree at the airport, so imagery tiles, map data and
// aircraft reports all land in exactly the same place while lengths stay true (<0.02 % at the airport, ~0.2 % at 20 km).
export const LAT0 = -33.9461,
  LON0 = 151.1772;
const D = Math.PI / 180,
  R = 6378137,
  E2 = 0.00669437999014,
  s0 = Math.sin(LAT0 * D),
  c0 = Math.cos(LAT0 * D);
const N = R / Math.sqrt(1 - E2 * s0 * s0),
  M = (R * (1 - E2)) / Math.pow(1 - E2 * s0 * s0, 1.5);
export const KX = (N * c0) / R,
  KY = (M * c0) / R; // Mercator metre -> true metre
const mx = (lon) => R * lon * D,
  my = (lat) => R * Math.asinh(Math.tan(lat * D)),
  MX0 = mx(LON0),
  MY0 = my(LAT0),
  HALF = Math.PI * R;
export const toWorld = (lon, lat) => [(mx(lon) - MX0) * KX, -(my(lat) - MY0) * KY];
export const toLonLat = (x, z) => [(x / KX + MX0) / R / D, Math.atan(Math.sinh((-z / KY + MY0) / R)) / D];
export const lonlatToTile = (lon, lat, z) => [
  ((mx(lon) + HALF) / (2 * HALF)) * 2 ** z,
  ((HALF - my(lat)) / (2 * HALF)) * 2 ** z,
];
export const worldToTile = (x, z, zoom) => [
  ((x / KX + MX0 + HALF) / (2 * HALF)) * 2 ** zoom,
  ((HALF - (-z / KY + MY0)) / (2 * HALF)) * 2 ** zoom,
];
export const tileToWorld = (tx, ty, zoom) => [
  ((tx / 2 ** zoom) * 2 * HALF - HALF - MX0) * KX,
  -(HALF - (ty / 2 ** zoom) * 2 * HALF - MY0) * KY,
];

// The public deployment and local preview serve matching root-relative URLs.
export const assetBase = globalThis.document?.querySelector('meta[name="world"]')?.content;
export let extraFeeds = false;
export const feedsReady = globalThis.document
  ? fetch('/yssy/api/capabilities', { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (extraFeeds = d?.version === 1))
      .catch(() => false)
  : Promise.resolve(false);
