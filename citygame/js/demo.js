// A made-up district in the same format as an OpenStreetMap answer. Used when
// the map servers are unreachable, and by the tests.
export function demoArea(lat, lon) {
  const kLon = 111320 * Math.cos((lat * Math.PI) / 180);
  const g = (pts) => pts.map(([x, z]) => ({ lat: lat - z / 110540, lon: lon + x / kLon }));
  const box = (x, z, w, d) => g([[x, z], [x + w, z], [x + w, z + d], [x, z + d], [x, z]]);
  let id = 1, seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const elements = [];
  const way = (tags, geometry) => elements.push({ type: 'way', id: id++, tags, geometry });
  const S = 120;
  for (let k = -4; k <= 4; k++) {
    const main = k % 2 === 0;
    const line = [], col = [];
    for (let j = -5; j <= 5; j++) { line.push([j * S, k * S]); col.push([k * S, j * S]); }
    way({ highway: main ? 'secondary' : 'residential', name: `Демо-улица ${k + 5}` }, g(line));
    way({ highway: main ? 'tertiary' : 'residential', name: `Демо-проспект ${k + 5}` }, g(col));
  }
  for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) {
    const x = i * S + 14, z = j * S + 14, w = S - 28;
    if ((i * 3 + j * 5) % 7 === 0) {
      way({ leisure: 'park' }, box(x, z, w, w));
      way({ highway: 'footway' }, g([[x, z], [x + w, z + w]]));
      if (i === 0) way({ natural: 'water' }, box(x + 50, z + 12, 24, 20));
      continue;
    }
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const bw = 22 + rnd() * 14, bd = 22 + rnd() * 14;
      way({ building: 'apartments', 'building:levels': String(3 + Math.floor(rnd() * 11)) }, box(x + a * 50 + 2, z + b * 50 + 2, bw, bd));
    }
  }
  return { elements };
}
