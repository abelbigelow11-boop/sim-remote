// Turns a measured touchdown into a score out of 100, and does the runway maths.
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
      if (!best || Math.abs(off) < Math.abs(best.off / 3.28084)) best = { airport: a, name: r.name, along: along * 3.28084, off: off * 3.28084, len: r.len };
    }
  }
  return best;
}
function scoreLanding(l, runway, kind) {
  const big = kind === 'airliner' || kind === 'jet', soft = big ? 220 : 160, lost = [];
  const take = (n, why) => { n = Math.round(n); if (n > 0) lost.push([why, n]); };
  take(Math.min(70, Math.max(0, l.rate - soft) / 7), 'Touched down hard');
  take(Math.min(15, Math.max(0, l.g - 1.4) * 25), 'High G-force');
  take(Math.min(20, l.bounces * 10), l.bounces === 1 ? 'Bounced once' : `Bounced ${l.bounces} times`);
  take(Math.min(10, Math.max(0, Math.abs(l.bank) - 3) * 1.5), 'Wings not level');
  if (kind !== 'heli' && l.gs > 20) take(Math.min(10, Math.max(0, Math.abs(angle(l.trk, l.hdg)) - 4) * 1.2), 'Drifting sideways');
  if (runway) {
    take(Math.min(15, Math.max(0, Math.abs(runway.off) - 12) / 4), 'Off the centerline');
    if (runway.along < 0) take(10, 'Landed short of the runway');
    else if (kind !== 'heli') take(Math.min(15, Math.max(0, runway.along - Math.max(1500, Math.min(3000, runway.len / 3))) / 150), 'Landed long');
  }
  const score = Math.max(0, 100 - lost.reduce((s, x) => s + x[1], 0));
  const word = score >= 95 ? 'Perfect' : score >= 85 ? 'Smooth' : score >= 70 ? 'Good' : score >= 50 ? 'Firm' : score >= 30 ? 'Rough' : 'Ouch';
  return { score, word, lost };
}
if (typeof module !== 'undefined') module.exports = { angle, bearing, ahead, runwayEnds, findRunway, scoreLanding };
