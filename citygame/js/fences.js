// Walls, fences and hedges from the map: cut into short pieces that follow the ground,
// with openings where streets and gates are. Numbers only, drawn in scene.js.
export const BARRIER = { wall: 2, city_wall: 3.4, fence: 1.6, hedge: 1.2, guard_rail: 0.75, retaining_wall: 1, jersey_barrier: 0.85 };

export function raise(city, world, most = 2500) {
  const out = [];
  for (const f of city.fences || []) for (let i = 1; i < f.pts.length && out.length < most; i++) {
    const [ax, az] = f.pts[i - 1], [bx, bz] = f.pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
    for (let k = 0; k < n; k++) {
      const at = (t) => [ax + ((bx - ax) * t) / n, az + ((bz - az) * t) / n], a = at(k), b = at(k + 1), m = at(k + 0.5);
      if (world.inside(...m) || world.sea.wet(...m) || world.deck(...m) !== null || [a, m, b].some(([x, z]) => { const s = world.street(x, z, 16); return s && s.d < (s.road.drive ? s.road.width / 2 + 0.3 : Math.max(1, s.road.width / 2)); })) continue;
      if ((city.gates || []).some((g) => Math.hypot(g[0] - m[0], g[1] - m[1]) < 2.6)) continue;
      const ya = world.relief.at(...a), yb = world.relief.at(...b), p = { ax: a[0], az: a[1], bx: b[0], bz: b[1], ya, yb, tall: f.height, kind: f.kind };
      out.push(p); world.walls.add({ ax: p.ax, az: p.az, bx: p.bx, bz: p.bz, rail: true, fence: true, lo: -1e9, h: Math.max(ya, yb) + f.height, r: f.kind === 'hedge' ? 0.35 : f.kind === 'fence' ? 0.03 : 0.12 });
    }
  }
  return out;
}
