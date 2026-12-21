// Country fallback center: the densest 1-degree cell of the country's mosque data.
// The point returned is an actual mosque inside that cell (nearest to the cell's mean),
// so a country switch always lands where mosques exist. Bbox midpoints and means break
// for countries with overseas territories (FR, NL, GB, US, ID).
export function denseCenter(points) {
  if (!points.length) return null;
  const cells = new Map();
  for (const [lat, lon] of points) {
    const key = `${Math.floor(lat)}:${Math.floor(lon)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, (c = []));
    c.push([lat, lon]);
  }
  let best = null;
  for (const c of cells.values()) if (!best || c.length > best.length) best = c;
  const mLat = best.reduce((s, p) => s + p[0], 0) / best.length;
  const mLon = best.reduce((s, p) => s + p[1], 0) / best.length;
  let pick = best[0];
  let d = Infinity;
  for (const p of best) {
    const dd = (p[0] - mLat) ** 2 + (p[1] - mLon) ** 2;
    if (dd < d) { d = dd; pick = p; }
  }
  return [pick[0], pick[1]];
}
