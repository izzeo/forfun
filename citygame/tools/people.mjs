import { createRequire } from 'module'; import fs from 'fs'; import { execFileSync } from 'child_process';
const require = createRequire('/tmp/w/'); const { chromium } = require('playwright'); import sharp from 'sharp';
const OUT = '/home/user/forfun/citygame/models/people/'; fs.mkdirSync(OUT, { recursive: true });
const LIST = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('response',r=>r.status()>=400&&console.log(r.url()));p.on('console', m => m.type() === 'error' && console.log(m.text()));
await p.goto('http://127.0.0.1:8130/people.html'); await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
let total = 0;
for (const a of LIST) {
  const [id, lod = 'low', name = id.toLowerCase().replace('_adult', '').replace('female', 'f').replace('male', 'm')] = a.split(':'), male = /^(Male|.*_Male)/.test(id);
  const r = await p.evaluate(([i, l, m, s]) => bake(i, l, m, s, 900), [id, lod, male, lod === 'mid' ? 1024 : 512]);
  const png = Buffer.from(r.png.split(',')[1], 'base64'), webp = await sharp(png).webp({ quality: lod === 'mid' ? 80 : 76, alphaQuality: 70, effort: 6 }).toBuffer();
  // order vertices by first use
  const map = new Map(), order = [], re = l => l.map(i => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); }); const L = re(r.L), I = re(r.I), n = order.length;
  const pos = new Int16Array(n * 3), nor = new Int8Array(n * 4), uv = new Uint16Array(n * 2), ji = new Uint8Array(n * 4), wi = new Uint8Array(n * 4);
  order.forEach((o, i) => { for (let k = 0; k < 3; k++) { pos[i*3+k] = Math.round(r.P[o*3+k] * 15000); nor[i*4+k] = Math.round(r.N[o*3+k] * 127); } for (let k = 0; k < 2; k++) uv[i*2+k] = Math.round(r.UV[o*2+k] * 65535); for (let k = 0; k < 4; k++) { ji[i*4+k] = r.J[o*4+k]; wi[i*4+k] = r.W[o*4+k]; } });
  const parts = { near: new Uint16Array(I), far: new Uint16Array(L), pos, nor, uv, ji, wi }, anim = {};
  for (const [k, v] of Object.entries(r.anim)) { parts[k] = new Int16Array(v.data.map(Math.round)); anim[k] = { frames: v.frames, seconds: v.seconds, stride: v.stride }; console.log(k, v.dir || '', v.stride.toFixed(2)); }
  const head = { verts: n, height: r.box[1][1], anim, at: {} }, bufs = []; let off = 0;
  for (const [k, v] of [...Object.entries(parts), ['image', webp]]) { const B = Buffer.from(v.buffer, v.byteOffset, v.byteLength), pad = (4 - B.length % 4) % 4; head.at[k] = [off, B.length]; bufs.push(B, Buffer.alloc(pad)); off += B.length + pad; }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const len = Buffer.alloc(4); len.writeUInt32LE(h.length);
  const file = Buffer.concat([len, h, ...bufs]); fs.writeFileSync(OUT + name + '.bin', file); total += file.length;
  console.log(name, 'verts', n, 'near', I.length / 3, 'far', L.length / 3, 'webp', webp.length, 'file', file.length, 'uvOut', r.uvOut, 'h', r.box[1][1].toFixed(2));
}
console.log('total', total); await b.close();
