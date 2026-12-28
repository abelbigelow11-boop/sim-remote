// A pretend aircraft, so the controls can be tried without the simulator.
// It speaks the same messages as the Sim Remote app.
const DEMO_PLANES = {
  'Cessna 172 Skyhawk': { engines: 1, engType: 0, ias: 105, alt: 3500, gearR: 0, flapsN: 3, vs0: 40, vs1: 48, vclimb: 74, vcruise: 122, fuel: 41, fuelCap: 56, ctl: ['FUEL_SELECTOR', 'ELECTRICAL_MAGNETO', 'LIGHTING_DOME', 'CARB_HEAT'] },
  'Boeing 737 MAX 8': { engines: 2, engType: 1, ias: 250, alt: 11000, gearR: 1, flapsN: 8, fuel: 4200, fuelCap: 6820, ctl: ['AIRLINER_AUTOBRAKE', 'EFIS_MINIMUMS', 'SEAT_BELT_SIGN', 'ELECTRICAL_BUS_TIE'] },
  'Bell 407': { engines: 1, engType: 3, ias: 95, alt: 1800, gearR: 0, flapsN: 0, flapOk: 0, rotor: 100, collective: 60, fuel: 90, fuelCap: 128, ctl: ['ROTOR_GOVERNOR', 'CARGO_HOOK', 'FUEL_VALVE'] },
};

function startDemo(name, lamps, onMessage) {
  const p = DEMO_PLANES[name], heli = p.engType === 3;
  const d = {
    vs: 0, hdg: 270, pitch: 0, bank: 0, ground: 0, elevator: 0, aileron: 0, rudder: 0, gear: 1, gearN: 100, gearL: 100, gearRt: 100,
    flaps: 0, flapOk: 1, apOk: 1, spoiler: 0, thr1: 65, thr2: 65, thr3: 0, thr4: 0, mix: 90, prop: 100, run1: 1, run2: 1, trimE: 0, trimA: 0, trimR: 0,
    apHdgV: 270, apAltV: p.alt, apVsV: 500, apSpdV: p.ias, batt: 1, altr: 1, avio: 1, lNav: 1, lBeacon: 1, lStrobe: 1, windDir: 240, windKt: 9,
    com1: 118.3, com1s: 121.5, com2: 124.85, com2s: 122.8, nav1: 110.5, nav1s: 113.9, nav2: 108.2, nav2s: 115.1, obs1: 270, xpdr: 1200, baro: 29.92, rate: 1, camera: 2,
  };
  for (const k in p) if (k !== 'ctl') d[k] = p[k];
  if (p.gearR) { d.gear = 0; d.gearN = d.gearL = d.gearRt = 0; }
  let paused = false, changed = {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (from, to, by) => from + clamp(to - from, -by, by);
  const turn = (a, b) => ((b - a + 540) % 360) - 180;
  const set = {
    HEADING_BUG_SET: 'apHdgV', AP_ALT_VAR_SET_ENGLISH: 'apAltV', AP_VS_VAR_SET_ENGLISH: 'apVsV', AP_SPD_VAR_SET: 'apSpdV', VOR1_SET: 'obs1',
  };
  const lever = { SPOILERS_SET: 'spoiler', MIXTURE_SET: 'mix', PROP_PITCH_SET: 'prop', THROTTLE1_SET: 'thr1', THROTTLE2_SET: 'thr2' };
  const trim = { ELEV_TRIM_UP: ['trimE', 1], ELEV_TRIM_DN: ['trimE', -1], AILERON_TRIM_LEFT: ['trimA', -1], AILERON_TRIM_RIGHT: ['trimA', 1], RUDDER_TRIM_LEFT: ['trimR', -1], RUDDER_TRIM_RIGHT: ['trimR', 1] };
  const freq = { COM_STBY_RADIO_SET_HZ: 'com1s', COM2_STBY_RADIO_SET_HZ: 'com2s', NAV1_STBY_SET_HZ: 'nav1s', NAV2_STBY_SET_HZ: 'nav2s' };
  const swap = { COM_STBY_RADIO_SWAP: 'com1', COM2_RADIO_SWAP: 'com2', NAV1_RADIO_SWAP: 'nav1', NAV2_RADIO_SWAP: 'nav2' };

  function event(n, v) {
    if (set[n]) d[set[n]] = v;
    else if (lever[n]) d[lever[n]] = v / 163.83;
    else if (trim[n]) d[trim[n][0]] = clamp(d[trim[n][0]] + trim[n][1], -100, 100);
    else if (freq[n]) d[freq[n]] = v / 1e6;
    else if (swap[n]) { const k = swap[n]; [d[k], d[k + 's']] = [d[k + 's'], d[k]]; }
    else if (n === 'THROTTLE_SET') d.thr1 = d.thr2 = v / 163.83;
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
    else if (n === 'ENGINE_AUTO_START' || n === 'ENGINE_AUTO_SHUTDOWN') d.run1 = d.run2 = +(n === 'ENGINE_AUTO_START');
    else if (lamps[n]) d[lamps[n]] = d[lamps[n]] ? 0 : 1;
    else onMessage({ t: 'err', msg: 'Sent. The example plane doesn’t act out this one.' });
  }

  function step() {
    const dt = paused ? 0 : .1 * d.rate;
    const power = heli ? d.collective : (d.thr1 + (d.engines > 1 ? d.thr2 : d.thr1)) / 2;
    const on = d.run1 || (d.engines > 1 && d.run2);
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
    d.alt = clamp(d.alt + d.vs / 60 * dt, 0, 45000);
    const want = clamp(p.ias * (on ? .55 + power / 145 : .5) + d.pitch * p.ias / 45 - d.flaps * p.ias / (d.flapsN || 1) * .12 - d.spoiler * p.ias / 600, 0, p.ias * 1.6);
    d.ias = ease(d.ias, want, p.ias / 40 * dt);
    d.gs = d.ias * (1 + d.alt / 60000); d.agl = Math.max(0, d.alt - 900);
    d.stall = +(!heli && d.ias < p.ias * .42);
    for (const k of ['gearN', 'gearL', 'gearRt']) d[k] = ease(d[k], d.gear * 100, 18 * dt);
    for (let i = 1; i <= 4; i++) { const r = i <= d.engines && d['run' + i]; d['rpm' + i] = r ? 900 + d['thr' + i] * 17 : 0; d['n1' + i] = r ? 22 + d['thr' + i] * .75 : 0; d['ff' + i] = r ? d.fuelCap / 9 * (.2 + d['thr' + i] / 100) : 0; }
    onMessage({ t: 'data', on: true, plane: name, paused, d: { ...d }, c: changed }); changed = {};
  }

  onMessage({ t: 'cockpit', list: p.ctl.map((n, i) => ({ h: String(i + 1), n, v: 0 })) });
  step();
  const timer = setInterval(step, 100);
  return {
    stop: () => clearInterval(timer),
    send(m) {
      if (m.t === 'ev') event(m.n, m.v);
      else if (m.t === 'axis') { if (m.n in d) d[m.n] = m.v; }
      else if (m.t === 'in') changed[m.h] = m.v;
    },
  };
}
if (typeof module !== 'undefined') module.exports = { DEMO_PLANES, startDemo };
