// A pretend aircraft, so the controls can be tried without the simulator.
// It speaks the same messages as the Sim Remote app.
// Each line: name | engines | typical speed in knots | altitude | flap positions | r = retractable gear
// The figures are rough, only there to make the example feel right.
const DEMO_PLANES = Object.fromEntries(`
Airbus Beluga XL|2|280|24000|4|r
Airbus A310-300|2|280|24000|4|r
Airbus A320neo|2|280|24000|4|r
Airbus A321LR|2|280|24000|4|r
Airbus A330-200|2|290|28000|4|r
Airbus A330-300|2|290|28000|4|r
Airbus A400M Atlas|4|230|20000|4|r
Boeing 737 MAX 8|2|270|24000|8|r
Boeing 747-400 Global Supertanker|4|290|24000|6|r
Boeing 747-400 LCF Dreamlifter|4|290|24000|6|r
Boeing 747-8 Intercontinental|4|300|30000|6|r
Boeing 787-10 Dreamliner|2|290|30000|9|r
Boeing C-17 Globemaster III|4|260|24000|4|r
Antonov An-225 Mriya|6|280|24000|4|r
Saab 340B|2|210|15000|4|r
ATR 42 and 72|2|200|15000|3|r
Douglas DC-3|2|140|6000|4|r
Junkers Ju 52|3|105|4000|3|
Ford Tri-Motor|3|90|3000|0|
Beechcraft Model 18|2|150|6000|3|r
Beechcraft Model 17 Staggerwing|1|150|5000|2|r
Latecoere 631|6|160|5000|3|r
Dornier Do J Wal|2|80|1500|0|
Savoia-Marchetti S.55|2|110|2000|0|
Fokker F.VII|3|90|3000|0|
Dornier Do 31|2|250|10000|3|r
Antonov An-2|1|95|2500|3|
Cessna Citation CJ4|2|250|24000|3|r
Cessna Citation Longitude|2|270|30000|3|r
Learjet 35A|2|280|28000|3|r
Pilatus PC-24|2|250|28000|3|r
Cirrus Vision SF50|1|190|24000|2|r
Beechcraft King Air 350i|2|210|20000|2|r
Beechcraft King Air C90 GTX|2|190|15000|2|r
Daher TBM 930|1|210|22000|2|r
Pilatus PC-12 NGX|1|190|20000|3|r
Pilatus PC-6 Porter|1|110|6000|3|
Cessna 208B Grand Caravan EX|1|145|8000|3|
Cessna 408 SkyCourier|2|170|10000|3|
De Havilland Canada DHC-6 Twin Otter|2|140|8000|4|
De Havilland Canada CL-415|2|150|3000|3|r
De Havilland Canada DHC-2 Beaver|1|100|3000|4|
Dornier Seastar|2|150|6000|3|r
Air Tractor AT-802|1|150|2500|3|
Wilga Draco X|1|120|5000|3|
Grumman Albatross|2|130|4000|3|r
Grumman G-21 Goose|2|130|3000|2|r
Hughes H-4 Hercules|8|120|1000|3|
ICON A5|1|80|2000|2|r
Cessna 152 Aerobat|1|90|3000|3|
Cessna 152|1|90|3000|3|
Cessna 172 Skyhawk|1|105|3500|3|
Cessna 185 Skywagon|1|125|5000|4|
Cessna 188 AGtruck|1|105|1500|2|
Cessna 400 Corvalis TT|1|175|10000|2|
Cessna 404 Titan|2|170|9000|3|r
Beechcraft Baron G58|2|165|8000|2|r
Beechcraft Bonanza G36|1|150|7000|2|r
Cirrus SR22|1|155|8000|2|
Diamond DA40 TDI|1|115|6000|2|
Diamond DA40 NG|1|125|6000|2|
Diamond DA62|2|150|9000|2|r
Diamond DV20 Katana|1|105|3500|2|
Tecnam P2006T|2|130|6000|2|r
Robin DR400|1|110|3500|2|
Robin Cap 10|1|125|3500|2|
JMB VL-3|1|140|5000|3|r
Flight Design CTSL|1|105|3500|4|
Pipistrel Virus SW 121|1|125|5000|2|
Pipistrel Taurus M|1|60|4000|4|r
CubCrafters NXCub|1|110|4000|3|
CubCrafters XCub|1|115|4000|3|
Zlin Savage Norden|1|85|2500|3|
Zlin Savage Shock Ultra|1|75|2000|3|
Zlin Savage Cub|1|80|2500|2|
Aviat Pitts S-1S|1|130|3500|0|
Aviat Pitts S-2S|1|140|3500|0|
Aviat Husky|1|110|4000|3|
Extra 330LT|1|170|4000|0|
Zivko Edge 540|1|180|3000|0|
Edgley Optica|1|90|2000|3|
North American P-51D Mustang|1|230|10000|5|r
North American T-6 Texan|1|140|5000|4|r
Aero Vodochody L-39 Albatros|1|280|12000|2|r
Aero Vertigo|1|300|8000|0|
Boeing F/A-18E Super Hornet|2|350|18000|2|r
Fairchild A-10C Thunderbolt II|2|250|10000|2|r
Curtiss JN-4 Jenny|1|60|1500|0|
Ryan NYP Spirit of St. Louis|1|90|2000|0|
Wright Flyer|1|26|50|0|
Airbus Helicopters H125|1|115|2500|0|
Airbus Helicopters H135 and EC135|2|120|2500|0|
Airbus Helicopters H225|2|135|3000|0|r
Bell 407|1|110|2500|0|
Bell 47J Ranger|1|75|1500|0|
Boeing CH-47D Chinook|2|130|3000|0|
Erickson S-64F Aircrane|2|100|2500|0|
Guimbal Cabri G2|1|85|1500|0|
Robinson R66|1|105|2000|0|
Westland Scout and Wasp|1|100|2000|0|
Magni M-24 Orion|1|75|1500|0|
DG Flugzeugbau DG-1001E neo|0|60|5000|4|r
DG Flugzeugbau LS8-18|0|60|5000|0|r
Stemme S12-G|1|85|6000|4|r
Archer Midnight|12|120|1500|0|
Joby S4|6|130|1500|0|r
Jetson One|8|50|300|0|
Volocopter VoloCity|18|55|800|0|
Powrachute Sky Rascal|1|30|800|0|
Hot air balloon|0|6|1500|0|
Airship|2|40|1500|0|
`.trim().split('\n').map(l => {
  const [name, engines, ias, alt, flaps, gear] = l.split('|');
  return [name, { engines: +engines, ias: +ias, alt: +alt, flapsN: +flaps, gearR: +(gear === 'r') }];
}));

// Cockpit switches the example shows for each kind of aircraft.
const DEMO_CONTROLS = {
  airliner: ['AIRLINER_AUTOBRAKE', 'EFIS_MINIMUMS', 'SEAT_BELT_SIGN', 'ELECTRICAL_BUS_TIE'],
  jet: ['ENGINE_IGNITION', 'YAW_DAMPER_TEST', 'CABIN_TEMPERATURE', 'ELECTRICAL_BUS_TIE'],
  turboprop: ['INERTIAL_SEPARATOR', 'ENGINE_IGNITION', 'PROP_SYNC', 'FUEL_TRANSFER'],
  piston: ['FUEL_SELECTOR', 'ELECTRICAL_MAGNETO', 'CARB_HEAT', 'LIGHTING_DOME'],
  heli: ['ROTOR_GOVERNOR', 'CARGO_HOOK', 'FUEL_VALVE'],
  glider: ['WATER_BALLAST', 'CANOPY_LOCK', 'VARIO_VOLUME'],
  evtol: ['FLIGHT_MODE', 'BATTERY_MASTER', 'CABIN_LIGHT'],
  balloon: ['BURNER_MAIN', 'PARACHUTE_VENT', 'PILOT_LIGHT'],
  airship: ['BALLAST_RELEASE', 'GAS_VALVE', 'ENGINE_VECTOR'],
};

function startDemo(name, lamps, onMessage) {
  const profile = findProfile(name), kind = profile.kind, heli = kind === 'heli';
  const prop = profile.f.includes('p'), jetLike = kind === 'jet' || (kind === 'airliner' && !prop);
  const p = { ...DEMO_PLANES[name], engType: heli ? 3 : jetLike ? 1 : kind === 'turboprop' || kind === 'airliner' ? 5 : kind === 'piston' || kind === 'airship' ? 0 : 2 };
  const size = Math.max(1, p.ias * p.ias * Math.max(1, p.engines) / 200);
  Object.assign(p, { flapOk: +(p.flapsN > 0), fuel: size * .7, fuelCap: size });
  if (heli) Object.assign(p, { rotor: 100, collective: 60 });
  const shown = Math.min(4, p.engines);   // the page has levers for up to four
  const d = {
    vs: 0, hdg: 270, pitch: 0, bank: 0, ground: 0, elevator: 0, aileron: 0, rudder: 0, brakeL: 0, brakeR: 0, gear: 1, gearN: 100, gearL: 100, gearRt: 100,
    flaps: 0, flapOk: 1, apOk: +!profile.f.includes('x'), tail: +profile.f.includes('t'), spoiler: 0, thr1: 65, thr2: 65, thr3: 65, thr4: 65, mix: 90, prop: 100, run1: 1, run2: 1, run3: 1, run4: 1, trimE: 0, trimA: 0, trimR: 0,
    apHdgV: 270, apAltV: p.alt, apVsV: 500, apSpdV: p.ias, batt: 1, altr: 1, avio: 1, lNav: 1, lBeacon: 1, lStrobe: 1, windDir: 240, windKt: 9,
    com1: 118.3, com1s: 121.5, com2: 124.85, com2s: 122.8, nav1: 110.5, nav1s: 113.9, nav2: 108.2, nav2s: 115.1, obs1: 270, xpdr: 1200, baro: 29.92, rate: 1, camera: 2,
  };
  Object.assign(d, p);
  // Starts near Seattle, with two past landings to look at.
  let gnd = Math.min(400, p.alt - 40), air = 20;
  Object.assign(d, { lat: 47.55, lon: -122.31, hdgT: 270, trk: 270, g: 1, gs: p.ias });
  const ago = h => new Date(Date.now() - h * 36e5).toISOString();
  let landings = [
    { time: ago(26), plane: name, lat: 47.45745, lon: -122.30793, hdg: 179, trk: 180, ias: p.ias * .6, gs: p.ias * .62, rate: 412, g: 1.62, pitch: 3.1, bank: -4.8, bounces: 1 },
    { time: ago(3), plane: name, lat: 47.46012, lon: -122.31782, hdg: 180, trk: 181, ias: p.ias * .57, gs: p.ias * .58, rate: 138, g: 1.18, pitch: 4.6, bank: .8, bounces: 0 },
  ];
  if (p.gearR) { d.gear = 0; d.gearN = d.gearL = d.gearRt = 0; }
  let paused = false, changed = {}, fails = null, failAt = 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (from, to, by) => from + clamp(to - from, -by, by);
  const turn = (a, b) => ((b - a + 540) % 360) - 180;
  const set = {
    HEADING_BUG_SET: 'apHdgV', AP_ALT_VAR_SET_ENGLISH: 'apAltV', AP_VS_VAR_SET_ENGLISH: 'apVsV', AP_SPD_VAR_SET: 'apSpdV', VOR1_SET: 'obs1',
  };
  const lever = { SPOILERS_SET: 'spoiler', MIXTURE_SET: 'mix', PROP_PITCH_SET: 'prop', THROTTLE1_SET: 'thr1', THROTTLE2_SET: 'thr2', THROTTLE3_SET: 'thr3', THROTTLE4_SET: 'thr4' };
  const trim = { ELEV_TRIM_UP: ['trimE', 1], ELEV_TRIM_DN: ['trimE', -1], AILERON_TRIM_LEFT: ['trimA', -1], AILERON_TRIM_RIGHT: ['trimA', 1], RUDDER_TRIM_LEFT: ['trimR', -1], RUDDER_TRIM_RIGHT: ['trimR', 1] };
  const freq = { COM_STBY_RADIO_SET_HZ: 'com1s', COM2_STBY_RADIO_SET_HZ: 'com2s', NAV1_STBY_SET_HZ: 'nav1s', NAV2_STBY_SET_HZ: 'nav2s' };
  const swap = { COM_STBY_RADIO_SWAP: 'com1', COM2_RADIO_SWAP: 'com2', NAV1_RADIO_SWAP: 'nav1', NAV2_RADIO_SWAP: 'nav2' };

  function event(n, v) {
    if (set[n]) d[set[n]] = v;
    else if (lever[n]) d[lever[n]] = v / 163.83;
    else if (trim[n]) d[trim[n][0]] = clamp(d[trim[n][0]] + trim[n][1], -100, 100);
    else if (freq[n]) d[freq[n]] = v / 1e6;
    else if (swap[n]) { const k = swap[n]; [d[k], d[k + 's']] = [d[k + 's'], d[k]]; }
    else if (n === 'THROTTLE_SET') d.thr1 = d.thr2 = d.thr3 = d.thr4 = v / 163.83;
    else if (n === 'AXIS_COLLECTIVE_SET') d.collective = (v + 16383) / 327.66;
    else if (n === 'GEAR_UP' || n === 'GEAR_DOWN' || n === 'GEAR_TOGGLE') { if (p.gearR) d.gear = n === 'GEAR_TOGGLE' ? 1 - d.gear : +(n === 'GEAR_DOWN'); }
    else if (n === 'FLAPS_UP') d.flaps = 0;
    else if (n === 'FLAPS_DOWN') d.flaps = d.flapsN;
    else if (n === 'FLAPS_INCR' || n === 'FLAPS_DECR') d.flaps = clamp(d.flaps + (n === 'FLAPS_INCR' ? 1 : -1), 0, d.flapsN);
    else if (n === 'XPNDR_SET') d.xpdr = +v.toString(16);
    else if (n === 'KOHLSMAN_SET') d.baro = v / 16 / 33.8639;
    else if (n === 'BAROMETRIC') d.baro = 29.92;
    else if (n === 'PAUSE_ON') paused = true;
    else if (n === 'PAUSE_OFF') paused = false;
    else if (n === 'SIM_RATE_INCR') d.rate = Math.min(8, d.rate * 2);
    else if (n === 'SIM_RATE_DECR') d.rate = Math.max(.25, d.rate / 2);
    else if (n === 'ENGINE_AUTO_START' || n === 'ENGINE_AUTO_SHUTDOWN') d.run1 = d.run2 = d.run3 = d.run4 = +(n === 'ENGINE_AUTO_START');
    else if (lamps[n]) d[lamps[n]] = d[lamps[n]] ? 0 : 1;
    else onMessage({ t: 'err', msg: 'Sent. The example plane doesn’t act out this one.' });
  }

  function step() {
    const dt = paused ? 0 : .1 * d.rate;
    let power = 0, on = !shown;            // gliders and balloons just keep going
    for (let i = 1; i <= shown; i++) { power += d['thr' + i] / shown; on = on || d['run' + i]; }
    if (heli) power = d.collective;
    if (!shown) power = 65;
    let bank, pitch;                       // bank here is + right, pitch + up
    if (d.ap && d.apHdg) bank = clamp(turn(d.hdg, d.apHdgV) * 1.5, -25, 25);
    else if (d.ap) bank = 0;
    else bank = clamp(-d.bank + d.aileron * 60, -60, 60);
    if (d.ap && d.apAlt) pitch = clamp((d.apAltV - d.alt) / 60, -6, 6);
    else if (d.ap && d.apVs) pitch = clamp(d.apVsV / (d.ias * 1.7), -10, 10);
    else if (d.ap) pitch = 0;
    else pitch = clamp(-d.pitch + d.elevator * 30, -30, 30);
    d.bank = -ease(-d.bank, bank, 30 * dt);
    d.pitch = -ease(-d.pitch, pitch, 14 * dt);
    d.hdg = (d.hdg + (Math.tan(-d.bank * Math.PI / 180) * 1091 / Math.max(d.ias, 40) + d.rudder * 4) * dt + 360) % 360;
    d.vs = -d.pitch * d.ias * 1.7 + (heli ? (power - 60) * 25 : 0);
    if (d.ground) {                        // rolling: lift off with speed and nose up, or a helicopter pulling up
      if (heli ? power > 65 : d.pitch < -2 && d.ias > p.ias * .5) { d.ground = 0; air = 0; }
      else { d.vs = 0; d.bank = 0; d.pitch = Math.min(0, d.pitch); }
    } else air += dt;
    d.alt = clamp(d.alt + d.vs / 60 * dt, gnd, 45000);
    if (!d.ground && d.alt <= gnd && d.vs < 0) {
      if (air > 10) {
        landings.push({ time: new Date().toISOString(), plane: name, lat: d.lat, lon: d.lon, hdg: d.hdg, trk: d.hdg, ias: d.ias, gs: d.gs, rate: -d.vs, g: 1 - d.vs / 900, pitch: -d.pitch, bank: -d.bank, bounces: 0, windKt: d.windKt, windDir: d.windDir, held: fails || [] }); fails = null;
        onMessage({ t: 'landings', list: landings, new: true });
      }
      d.ground = 1; d.vs = 0;
    }
    if (fails) {                           // challenge failures, held in place
      if (fails.includes('a')) d.aileron = d.bank = 0;
      if (fails.includes('f')) d.flaps = 0;
      if (Date.now() > failAt) for (let i = 1; i <= (fails.includes('eA') ? 4 : fails.includes('e1') ? 1 : 0); i++) d['run' + i] = d['thr' + i] = 0;
    }
    const go = d.gs * .5144 * dt;
    d.lat = clamp(d.lat + go * Math.cos(d.hdg * Math.PI / 180) / 111320, -85, 85);
    d.lon = ((d.lon + go * Math.sin(d.hdg * Math.PI / 180) / (111320 * Math.cos(d.lat * Math.PI / 180)) + 540) % 360) - 180;
    d.hdgT = d.trk = d.hdg;
    const want = d.ground && power < 20 ? 0 : clamp(p.ias * (on ? .55 + power / 145 : .5) + d.pitch * p.ias / 45 - d.flaps * p.ias / (d.flapsN || 1) * .12 - d.spoiler * p.ias / 600, 0, p.ias * 1.6);
    d.ias = ease(d.ias, want, p.ias / (d.ground ? 12 : 40) * dt * (d.brakeL ? 3 : 1));
    d.gs = d.ias * (1 + d.alt / 60000); d.agl = d.alt - gnd;
    d.stall = +(!d.ground && !heli && kind !== 'balloon' && kind !== 'airship' && kind !== 'evtol' && d.ias < p.ias * .42);
    for (const k of ['gearN', 'gearL', 'gearRt']) d[k] = ease(d[k], d.gear * 100, 18 * dt);
    for (let i = 1; i <= 4; i++) { const r = i <= shown && d['run' + i]; d['rpm' + i] = r ? 900 + d['thr' + i] * 17 : 0; d['n1' + i] = r ? 22 + d['thr' + i] * .75 : 0; d['ff' + i] = r ? d.fuelCap / 9 * (.2 + d['thr' + i] / 100) : 0; }
    onMessage({ t: 'data', on: true, plane: name, paused, d: { ...d }, c: changed, ...(fails && { fail: fails }) }); changed = {};
  }

  onMessage({ t: 'cockpit', list: DEMO_CONTROLS[kind].map((n, i) => ({ h: String(i + 1), n, v: 0 })) });
  onMessage({ t: 'landings', list: landings });
  step();
  const timer = setInterval(step, 100);
  return {
    stop: () => clearInterval(timer),
    send(m) {
      if (m.t === 'ev') event(m.n, m.v);
      else if (m.t === 'axis') { if (m.n in d) d[m.n] = m.v; }
      else if (m.t === 'clear') { landings = []; onMessage({ t: 'landings', list: landings }); }
      else if (m.t === 'wind') { d.windKt = m.kt; d.windDir = m.from; }
      else if (m.t === 'fail') { if (fails && !m.n) for (let i = 1; i <= 4; i++) d['run' + i] = 1; fails = m.n ? m.n.split(',') : null; failAt = Date.now() + 1e4; }
      else if (m.t === 'tp') {
        fails = null; for (let i = 1; i <= 4; i++) { d['run' + i] = 1; d['thr' + i] ||= 40; }
        gnd = m.ground ? m.alt : m.elev != null ? Math.min(m.elev, m.alt - 50) : 0;
        Object.assign(d, { lat: m.lat, lon: m.lon, alt: m.alt, hdg: m.hdg, ias: m.spd, ground: +m.ground, pitch: 0, bank: 0, vs: 0 }); air = 0;
        if (m.ground) for (let i = 1; i <= 4; i++) d['thr' + i] = 0;
        if (m.ground && heli) d.collective = 0;
      }
      else if (m.t === 'in') changed[m.h] = m.v;
    },
  };
}
if (typeof module !== 'undefined') module.exports = { DEMO_PLANES, DEMO_CONTROLS, startDemo };
