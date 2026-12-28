// node --test test/profiles.test.js
const test = require('node:test'), assert = require('node:assert');
const { PROFILES, findProfile, basicProfile } = require('../web/profiles.js');

test('every profile name finds itself', () => {
  for (const p of PROFILES) assert.equal(findProfile(p.name)?.name, p.name);
});
test('ICAO codes find a profile and are unique', () => {
  const seen = {};
  for (const p of PROFILES) for (const c of p.icao) {
    assert.ok(!seen[c], `${c} in ${seen[c]} and ${p.name}`); seen[c] = p.name;
    assert.equal(findProfile('', `ATCCOM.AC_MODEL_${c}.0.text`)?.name, p.name);
  }
});
test('titles in the style the sim uses', () => {
  const t = {
    'Cessna Skyhawk G1000 Asobo': 'Cessna 172 Skyhawk', 'C172SP Classic Asobo': 'Cessna 172 Skyhawk', 'Asobo_C172SP_AS1000': 'Cessna 172 Skyhawk',
    'Boeing 747-8f Asobo': 'Boeing 747-8 Intercontinental', 'DA62 Asobo': 'Diamond DA62', 'VL3 Asobo': 'JMB VL-3', 'Boeing 747-8i Asobo': 'Boeing 747-8 Intercontinental',
    'Airbus A320 Neo Asobo': 'Airbus A320neo', 'Pitts Asobo': 'Aviat Pitts S-2S', 'TBM 930 Asobo': 'Daher TBM 930', 'Cessna CJ4 Citation Asobo': 'Cessna Citation CJ4',
    'Savage Cub Asobo': 'Zlin Savage Cub', 'Savage Shock Ultra Asobo': 'Zlin Savage Shock Ultra', 'Cessna Longitude Asobo': 'Cessna Citation Longitude', 'Boeing 787-10 Asobo': 'Boeing 787-10 Dreamliner',
    'FA18E Super Hornet Asobo': 'Boeing F/A-18E Super Hornet', 'Beechcraft King Air 350i Asobo': 'Beechcraft King Air 350i', 'Cessna 208B Grand Caravan EX': 'Cessna 208B Grand Caravan EX', 'Extra 330 Asobo': 'Extra 330LT',
    'C-17A Globemaster III': 'Boeing C-17 Globemaster III', 'A330-200 (GE)': 'Airbus A330-200', 'A330-743L Beluga XL': 'Airbus Beluga XL', 'DV20 Asobo': 'Diamond DV20 Katana', 'Icon A5 Asobo': 'ICON A5',
  };
  for (const k in t) assert.equal(findProfile(k)?.name, t[k], k);
});
test('balloon, airship and DA40 titles', () => {
  for (const [k, v] of [['FlyDoo', 'Hot air balloon'], ['Skyship 600', 'Airship'], ['DA40 TDI Asobo', 'Diamond DA40 TDI'], ['DA40-NG Asobo', 'Diamond DA40 NG']]) assert.equal(findProfile(k)?.name, v, k);
});
test('every aircraft has a working example', () => {
  const { DEMO_PLANES, startDemo } = require('../web/demo.js'); global.findProfile = findProfile;
  assert.deepEqual(Object.keys(DEMO_PLANES).sort(), PROFILES.map(p => p.name).sort());
  for (const name in DEMO_PLANES) {
    let last; const demo = startDemo(name, {}, m => { if (m.t === 'data') last = m.d; }); demo.stop();
    for (const k in last) assert.ok(Number.isFinite(last[k]), `${name} ${k}=${last[k]}`);
    assert.equal(last.stall, 0, name);
  }
});
test('landing scores and runway finding', () => {
  const { scoreLanding, findRunway, runwayEnds, ahead } = require('../web/landing.js');
  const airports = JSON.parse(require('node:fs').readFileSync(__dirname + '/../web/airports.json'));
  const sea = airports.find(a => a[0] === 'KSEA'), r = runwayEnds(sea).find(x => x.name === '16C');
  assert.ok(Math.abs(r.hdg - 180) < 1.5, r.hdg);
  const [lat, lon] = ahead(r.lat, r.lon, r.hdg, 300);
  const l = { lat, lon, hdg: 180, trk: 180, ias: 130, gs: 130, rate: 120, g: 1.15, pitch: 4, bank: 0, bounces: 0 };
  const f = findRunway(l, airports);
  assert.equal(f.name, '16C'); assert.ok(Math.abs(f.along - 984) < 15 && Math.abs(f.off) < 5);
  const s = scoreLanding(l, f, 'airliner').score;
  assert.ok(s > 950000 && s < 1000000, s);
  assert.ok(scoreLanding({ ...l, rate: 121 }, f, 'airliner').score < s);
  assert.equal(scoreLanding({ ...l, rate: 0, g: 1 }, null, 'airliner').score, 1000000);
  assert.ok(scoreLanding({ ...l, rate: 900, g: 2.2, bounces: 2 }, f, 'airliner').score < 200000);
  assert.equal(findRunway({ ...l, lat: 0, lon: -30 }, airports), null);
});
test('unknown aircraft get no named profile, then a fitting basic one', () => {
  for (const s of ['', 'Mooney M20R Ovation', 'Piper PA-28 Arrow III', 'BAe 146-300', 'Concorde', 'PMDG 777-300ER', 'Fenix Something', 'Passengers', 'Vans RV-14'])
    assert.equal(findProfile(s, ''), null, s);
  assert.equal(basicProfile({ engines: 2, engType: 1 }).kind, 'jet');
  assert.equal(basicProfile({ engines: 0, engType: 2 }).kind, 'glider');
  assert.equal(basicProfile({ engines: 1, engType: 0 }, 'Helicopter').kind, 'heli');
  assert.ok(basicProfile({ engines: 1, engType: 0, apOk: 0, tail: 1 }).f.includes('x'));
});
test('harder challenges', () => {
  const { makeChallenge, modsOf, modText, windOf, windOk, attempt } = require('../web/online.js');
  const c = makeChallenge('KSEA', 'Seattle', '16C', 3, 'Cessna 172 Skyhawk', ['e1', 'a', 'f', 'w20L']);
  assert.match(c.id, /^c_[A-Za-z0-9-]+$/); assert.ok(c.id.length <= 100);   // the database rules
  assert.deepEqual(modsOf({ id: c.id }), ['e1', 'a', 'f', 'w20L']);
  assert.deepEqual(modsOf(makeChallenge('KSEA', 'S', '16C', 3, '')), []);
  assert.equal(modText('w20L'), '20 knot wind from the left'); assert.equal(modText('w10H'), '10 knot headwind');
  assert.deepEqual(windOf(c, 180), { kt: 20, from: 90 });
  assert.deepEqual(windOf({ id: 'c_x-x-w30H' }, 359.8), { kt: 30, from: 360 });
  assert.ok(windOk({ kt: 20, from: 360 }, 13, 10) && !windOk({ kt: 20, from: 360 }, 10, 0) && !windOk({ kt: 20, from: 360 }, 30, 180));
  const r = { name: '16C', hdg: 180, airport: ['KSEA'] }, l = { time: '2026-12-28T10:00:00Z', held: ['e1', 'a', 'f'], windKt: 18, windDir: 85 }, p = 'Cessna 172 Skyhawk';
  assert.equal(attempt(c, l, r, p), '');
  assert.match(attempt(c, { ...l, held: ['e1', 'f'] }, r, p), /ailerons/);
  assert.match(attempt(c, { ...l, windDir: 270 }, r, p), /wind/);
  assert.match(attempt(c, { time: l.time }, r, p), /engine/);
  assert.equal(attempt(c, l, { ...r, name: '34C' }, p), null);
});
test('weekly challenges name real runways and planes', () => {
  const { WEEKLY, weekly, meets, nameProblem } = require('../web/online.js');
  const airports = JSON.parse(require('node:fs').readFileSync(__dirname + '/../web/airports.json'));
  for (const [code, , runway, , plane] of WEEKLY) {
    const a = airports.find(a => a[0] === code);
    assert.ok(a && a[8].some(r => r[0] === runway || r[4] === runway), code + runway);
    if (plane) assert.ok(PROFILES.some(p => p.name === plane), plane);
  }
  const monday = Date.UTC(2026, 11, 28);
  assert.notEqual(weekly(monday - 1).id, weekly(monday).id);
  assert.equal(weekly(monday).ends, monday + 7 * 864e5);
  const c = { airport: 'KJFK', runway: '04L', plane: '', after: '2026-12-28T10:00:00Z' }, r = { name: '04L', airport: ['KJFK'] };
  assert.ok(meets(c, { time: '2026-12-28T10:05:00Z' }, r, 'X'));
  assert.ok(!meets(c, { time: '2026-12-28T10:00:00Z' }, r, 'X'));
  assert.ok(!meets({ ...c, plane: 'Y' }, { time: '2026-12-28T10:05:00Z' }, r, 'X'));
  assert.ok(nameProblem('ab') && nameProblem('a b c') && !nameProblem('Sky_King7'));
});
test('flying together', () => {
  const { between, beside } = require('../web/online.js');
  const jfk = { lat: 40.6398, lon: -73.7789 }, b = between(jfk, { lat: 51.4706, lon: -.4619 });
  assert.ok(Math.abs(b.nm - 2991) < 12, b.nm); assert.equal(b.word, 'northeast');
  assert.equal(between(jfk, jfk).nm, 0);
  // Arrives close behind a friend who has flown on for 10 seconds since they were last heard from.
  const f = { lat: 47, lon: 179.999, alt: 3000, hdg: 90, spd: 100, gs: 120, gnd: false }, q = beside(f, 10000), d = between(f, q);
  assert.ok(d.nm > .05 && d.nm < .2 && q.lat < 47 && q.lon < 0, JSON.stringify(q));   // on the right, across the date line
  const g = beside({ ...f, lon: 10, gnd: true, gs: 0 }, 9999);
  assert.ok(g.ground && g.spd === 0 && Math.abs(between({ lat: 47, lon: 10 }, g).nm * 1852 - 80) < 1);
});
test('approaches start above the mountains', async () => {
  const { safeStart, tileAt, pixelFeet } = require('../web/landing.js');
  const r = { lat: 27.6860, lon: 86.7278, hdg: 60 }, flat = async () => 9000;
  assert.equal(await safeStart(r, 9380, 3, 10384, flat), 10384);
  // Lukla: the ground 3 miles out is above a normal approach.
  assert.equal(await safeStart(r, 9380, 3, 10384, async (la, lo) => Math.hypot(la - r.lat, (lo - r.lon) * .886) * 60 > 2.7 ? 10896 : 8000), 11496);
  // A ridge half way needs a higher line to the runway.
  assert.ok(await safeStart(r, 1000, 3, 2000, async (la, lo) => { const d = Math.hypot(la - r.lat, (lo - r.lon) * .886) * 60; return d > 1.4 && d < 1.7 ? 2500 : 0; }) > 4000);
  assert.deepEqual(tileAt(0, 0), { key: '1024/1024', px: 0, py: 0 });
  assert.ok(Math.abs(pixelFeet(128, 100, 0) - 328.084) < .01);
});
