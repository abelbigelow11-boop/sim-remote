// Turns a measured touchdown into a score out of a million, and does the runway maths.
const M_PER_DEG = 111320, rad = Math.PI / 180;
const angle = (a, b) => ((b - a + 540) % 360) - 180;
function bearing(la1, lo1, la2, lo2) {
  const y = Math.sin((lo2 - lo1) * rad) * Math.cos(la2 * rad);
  const x = Math.cos(la1 * rad) * Math.sin(la2 * rad) - Math.sin(la1 * rad) * Math.cos(la2 * rad) * Math.cos((lo2 - lo1) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}
// The point a number of meters away in a direction.
function ahead(lat, lon, hdg, m) {
  return [lat + m * Math.cos(hdg * rad) / M_PER_DEG, lon + m * Math.sin(hdg * rad) / (M_PER_DEG * Math.cos(lat * rad))];
}
// Both directions of an airport's runways: {name, lat, lon, hdg, len}, positioned at the landing threshold.
function runwayEnds(a) {
  return a[8].flatMap(([n1, la1, lo1, d1, n2, la2, lo2, d2, ft]) => {
    const make = (n, la, lo, hdg, d) => { const p = ahead(la, lo, hdg, d * .3048); return { name: n, lat: p[0], lon: p[1], hdg, len: ft - d }; };
    return [make(n1, la1, lo1, bearing(la1, lo1, la2, lo2), d1), make(n2, la2, lo2, bearing(la2, lo2, la1, lo1), d2)];
  });
}
// Which runway was this landing on? Gives distance past the threshold and off the centerline, in feet.
function findRunway(l, airports) {
  let best = null;
  for (const a of airports) {
    if (Math.abs(a[4] - l.lat) > .08 || Math.abs(a[5] - l.lon) * Math.cos(l.lat * rad) > .08) continue;
    for (const r of runwayEnds(a)) {
      if (Math.abs(angle(r.hdg, l.hdg)) > 45) continue;
      const n = (l.lat - r.lat) * M_PER_DEG, e = (l.lon - r.lon) * M_PER_DEG * Math.cos(l.lat * rad);
      const along = n * Math.cos(r.hdg * rad) + e * Math.sin(r.hdg * rad), off = e * Math.cos(r.hdg * rad) - n * Math.sin(r.hdg * rad);
      if (along < -300 || along > r.len * .3048 + 100 || Math.abs(off) > 60) continue;
      if (!best || Math.abs(off) < Math.abs(best.off / 3.28084)) best = { airport: a, name: r.name, hdg: r.hdg, along: along * 3.28084, off: off * 3.28084, len: r.len };
    }
  }
  return best;
}
// Every measurement counts, however small: up to `mild` percent is lost inside the
// normal range, then `steep` percent per unit beyond it, never more than `most`.
const cost = (x, normal, mild, steep, most) => Math.min(most, x <= normal ? mild * x / normal : mild + (x - normal) * steep);
const MAX_SCORE = 1000000;
function scoreLanding(l, runway, kind) {
  const big = kind === 'airliner' || kind === 'jet', heli = kind === 'heli', lost = [];
  const take = (percent, why) => { const n = Math.round(percent / 100 * MAX_SCORE); if (n > 0) lost.push([why, n]); };
  take(cost(l.rate, big ? 220 : 160, 5, 1 / 7, 70), 'Touchdown rate');
  take(cost(Math.max(0, l.g - 1), .4, 2, 25, 15), 'G-force');
  take(Math.min(20, l.bounces * 10), l.bounces === 1 ? 'Bounced once' : `Bounced ${l.bounces} times`);
  take(cost(Math.abs(l.bank), 3, 2, 1.5, 10), 'Wings not level');
  if (!heli && l.gs > 20) take(cost(Math.abs(angle(l.trk, l.hdg)), 4, 2, 1.2, 10), 'Drifting sideways');
  if (runway) {
    take(cost(Math.abs(runway.off), 12, 2, .25, 15), 'Off the centerline');
    const ideal = Math.min(1000, runway.len * .2), late = Math.max(1500, Math.min(3000, runway.len / 3));
    if (runway.along < 0) take(12, 'Landed short of the runway');
    else if (!heli) take(cost(Math.abs(runway.along - ideal), late - ideal, 2, 1 / 150, 15), runway.along > ideal ? 'Past the ideal touchdown point' : 'Before the ideal touchdown point');
  }
  lost.sort((a, b) => b[1] - a[1]);
  const score = Math.max(0, MAX_SCORE - lost.reduce((s, x) => s + x[1], 0)), p = score / MAX_SCORE * 100;
  const word = p >= 95 ? 'Perfect' : p >= 85 ? 'Smooth' : p >= 70 ? 'Good' : p >= 50 ? 'Firm' : p >= 30 ? 'Rough' : 'Ouch';
  return { score, word, lost };
}
// ---- terrain: heights in feet from the public Terrain Tiles, where color holds the height.
const TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/', tiles = {};
const pixelFeet = (r, g, b) => (r * 256 + g + b / 256 - 32768) * 3.28084;
function tileAt(lat, lon) {
  const n = 2048, x = ((lon + 540) % 360) / 360 * n, y = (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2 * n;
  return { key: `${Math.floor(x) % n}/${Math.floor(y)}`, px: Math.floor(x % 1 * 256), py: Math.floor(y % 1 * 256) };
}
const loadTile = key => tiles[key] ??= new Promise((ok, no) => {
  const i = new Image(), t = setTimeout(() => no(new Error('slow')), 6000); i.crossOrigin = 'anonymous';
  i.onload = () => { clearTimeout(t); const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); ok(g.getImageData(0, 0, 256, 256).data); };
  i.onerror = () => { clearTimeout(t); no(new Error('no terrain')); }; i.src = TILES + key + '.png';
}).catch(e => { delete tiles[key]; throw e; });
async function groundAt(lat, lon, load = loadTile) {
  const t = tileAt(lat, lon), d = await load(t.key), i = (t.py * 256 + t.px) * 4;
  return Math.max(0, pixelFeet(d[i], d[i + 1], d[i + 2]));
}
// How high to start an approach so that it isn't inside a mountain: at least `normal`, 600 ft above
// anything near the start, and with a straight line down to the runway that clears the ground.
async function safeStart(r, elev, nm, normal, ground = groundAt) {
  const jobs = [];
  for (let d = .5; d <= nm; d += .25) for (const side of [-.12, 0, .12]) {
    const p = ahead(...ahead(r.lat, r.lon, r.hdg, -d * 1852), r.hdg + 90, side * 1852);
    jobs.push(ground(p[0], p[1]).then(g => d >= nm - .25 ? g + 600 : elev + 50 + (g + 300 * Math.min(1, d / 2) - elev - 50) * nm / d));
  }
  return Math.max(normal, ...await Promise.all(jobs));
}
if (typeof module !== 'undefined') module.exports = { groundAt, safeStart, tileAt, pixelFeet, angle, bearing, ahead, runwayEnds, findRunway, scoreLanding };
