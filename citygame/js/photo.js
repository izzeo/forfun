// Satellite photo of the district, joined from map tiles into one picture.
import { M_LAT, M_LON, HALF, MARGIN } from './osm.js';
import { tileXY } from './relief.js';

const URL_ = (z, x, y, key) => `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?token=${encodeURIComponent(key)}`;

export async function loadPhoto(lat, lon, key, ms = 20000) {
  const half = HALF + MARGIN, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  const at = (x, z, q) => tileXY(lat - z / M_LAT, lon + x / (M_LON * Math.cos((lat * Math.PI) / 180)), q);
  try {
    for (const z of [18, 17]) {      // remote places have no closest zoom
      const [x0, y0] = at(-half, -half, z), [x1, y1] = at(half, half, z), size = 2048, k = size / (x1 - x0), ky = size / (y1 - y0);
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const g = cv.getContext('2d'), jobs = [];
      let ok = 0;
      for (let i = Math.floor(x0); i < x1; i++) for (let j = Math.floor(y0); j < y1; j++) {
        jobs.push(fetch(URL_(z, i, j, key), { signal: ctl.signal }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.blob(); })
          .then((b) => createImageBitmap(b)).then((img) => { g.drawImage(img, (i - x0) * k, (j - y0) * ky, k + 1, ky + 1); ok++; }));
      }
      await Promise.allSettled(jobs);
      if (ok > jobs.length * 0.9) return cv;
    }
  } catch (e) { console.warn('photo:', e); } finally { clearTimeout(timer); }
  return null;
}
