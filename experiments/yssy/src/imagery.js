// The permanent Sentinel-2 base uses one indexed JPEG pack per zoom.
// Only request finer NSW tiles at locations covered by the edge allowlist.
import { assetBase, extraFeeds } from './geo.js';

const detail = {
  15: [30134, 19661, 30154, 19682],
  16: [60273, 39328, 60304, 39360],
  17: [120558, 78669, 120597, 78708],
  18: [241128, 157350, 241183, 157406],
  19: [482270, 314715, 482352, 314797],
};

export function detailUrl(z, x, y) {
  const box = detail[z];
  if (!box || ![z, x, y].every(Number.isInteger) || x < box[0] || y < box[1] || x > box[2] || y > box[3])
    return null;
  return '/yssy/api/tile/' + z + '/' + y + '/' + x;
}

export function unpack(buffer, x, y) {
  const view = new DataView(buffer);
  const read = (i) => view.getUint32(i * 4, true);
  const dx = x - read(0),
    dy = y - read(1),
    width = read(2),
    height = read(3);
  if (dx < 0 || dy < 0 || dx >= width || dy >= height) return null;
  const i = 4 + dy * width + dx,
    start = read(i),
    end = read(i + 1);
  if (start < (5 + width * height) * 4 || end <= start || end > buffer.byteLength) {
    throw new Error('Invalid satellite tile index');
  }
  return new Blob([new Uint8Array(buffer, start, end - start)], { type: 'image/jpeg' });
}

const layers = new Map();
let pausedUntil = 0;
export const detailReady = () => extraFeeds && !document.hidden && Date.now() >= pausedUntil;

// Roofs and terrain share a queue. Space requests out even when the edge
// responds immediately, and share in-flight downloads of the same tile.
const pending = new Map();
let slot = Promise.resolve();
async function aerial(url) {
  const turn = slot;
  slot = turn.then(() => new Promise((resolve) => setTimeout(resolve, 125)));
  await turn;
  if (!detailReady()) throw new Error('Aerial detail paused');
  try {
    const r = await fetch(url, { priority: 'low', signal: AbortSignal.timeout(7000) });
    if (r.status === 429 || r.status >= 500) {
      pausedUntil = Date.now() + 60000;
      throw new Error('Aerial service unavailable');
    }
    return r.ok && r.headers.get('Content-Type')?.startsWith('image/') ? await r.blob() : null;
  } catch (error) {
    pausedUntil = Math.max(pausedUntil, Date.now() + 15000);
    throw error;
  }
}

export async function tileBlob(z, x, y) {
  if (z >= 11 && z <= 14) {
    if (!layers.has(z)) {
      const pack = fetch(assetBase + 'base/' + z + '.bin', { signal: AbortSignal.timeout(25000) })
        .then((r) => {
          if (!r.ok) throw new Error('Satellite layer unavailable');
          return r.arrayBuffer();
        })
        .catch((error) => {
          layers.delete(z);
          throw error;
        });
      layers.set(z, pack);
    }
    const bytes = await layers.get(z);
    return unpack(bytes, x, y);
  }
  const url = detailUrl(z, x, y);
  if (!url) return null;
  if (!pending.has(url))
    pending.set(
      url,
      aerial(url).finally(() => pending.delete(url)),
    );
  return pending.get(url);
}
