// Accounts, leaderboards and challenges, kept in Firebase. Plain web requests, no SDK.
// This key only names the project; firebase/database.rules.json decides who may do what.
const CLOUD = {
  key: 'AIzaSyC0U8sWEluDVHED2szpU0TzBgbrK4VLWYU',
  auth: 'https://identitytoolkit.googleapis.com/v1/accounts:',
  token: 'https://securetoken.googleapis.com/v1/token',
  db: 'https://sim-remote-default-rtdb.firebaseio.com/',
};
// Firebase signs people in by email. Nobody here has to give one, so a username
// becomes an address at the project's own domain, which receives no mail.
const nameToLogin = n => n.toLowerCase() + '@sim-remote.firebaseapp.com';
const NAME_BAD = /fuck|shit|cunt|nigg|fagg|rape|nazi|hitler|porn|bitch|penis|vagina|whore/i;
const nameProblem = n => !/^[A-Za-z0-9_]{3,20}$/.test(n) ? 'Usernames are 3 to 20 letters, numbers or underscores.' : NAME_BAD.test(n) ? 'Please choose a different username.' : '';
const WORDS = {
  EMAIL_EXISTS: 'That username is taken. Try another.',
  INVALID_LOGIN_CREDENTIALS: 'That username and password don’t match.', EMAIL_NOT_FOUND: 'That username and password don’t match.', INVALID_PASSWORD: 'That username and password don’t match.',
  WEAK_PASSWORD: 'Use a longer password.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Use a longer password.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes, then try again.',
  USER_DISABLED: 'This account has been turned off.', USER_NOT_FOUND: 'Please sign in again.', TOKEN_EXPIRED: 'Please sign in again.', INVALID_REFRESH_TOKEN: 'Please sign in again.',
};
class CloudError extends Error { constructor(code, text) { super(text); this.code = code; } }

function makeCloud(store, C = CLOUD) {
  let me = store.get('me', null), tok = null, until = 0, skew = 0;
  const call = async (url, opt) => {
    let r, j;
    try { r = await fetch(url, opt); } catch { throw new CloudError('OFFLINE', 'Couldn’t reach the leaderboard. Check the internet connection.'); }
    try { j = await r.json(); } catch { j = null; }
    if (r.ok) return j;
    const code = String(j?.error?.message || j?.error || r.status).split(' ')[0];
    const denied = r.status === 401 || r.status === 403;
    throw new CloudError(denied ? 'DENIED' : code, WORDS[code] || (denied ? 'The leaderboard didn’t accept that.' : 'Something went wrong with the leaderboard. Try again.'));
  };
  const post = (what, body) => call(`${C.auth}${what}?key=${C.key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const keep = (r, name) => { me = { uid: r.localId, name: r.displayName || name, refresh: r.refreshToken }; tok = r.idToken; until = Date.now() + r.expiresIn * 1000 - 6e4; store.set('me', me); return me; };
  const signOut = () => { me = tok = null; store.set('me', null); };
  async function token() {
    if (!me) throw new CloudError('SIGNED_OUT', 'Sign in first.');
    if (tok && Date.now() < until) return tok;
    try {
      const r = await call(`${C.token}?key=${C.key}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(me.refresh) });
      me.refresh = r.refresh_token; store.set('me', me); until = Date.now() + r.expires_in * 1000 - 6e4;
      return tok = r.id_token;
    } catch (e) {
      if (/^(TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED)$/.test(e.code)) signOut();
      throw e;
    }
  }
  // A database request. Reads of public lists need no sign-in.
  async function db(path, { method = 'GET', body, own, query = {} } = {}) {
    const q = new URLSearchParams(query);
    if (own || method !== 'GET') q.set('auth', await token());
    return call(`${C.db}${path}.json?${q}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  const NOW = { '.sv': 'timestamp' };
  return {
    get me() { return me; }, signOut, db,
    signIn: async (name, password) => keep(await post('signInWithPassword', { email: nameToLogin(name), password, returnSecureToken: true }), name),
    signUp: async (name, password) => { const r = await post('signUp', { email: nameToLogin(name), password, displayName: name, returnSecureToken: true }); return keep({ ...r, displayName: name }, name); },
    // Sends one landing to several boards, only where it beats what is there. Returns the boards it went to.
    async submit(entry, boards) {
      const uid = (await token(), me.uid), had = await Promise.all(boards.map(b => db(`boards/${b}/${uid}`)));
      const better = boards.filter((b, i) => !had[i] || entry.score > had[i].score), body = {};
      for (const b of better) { body[`boards/${b}/${uid}`] = { ...entry, name: me.name, at: NOW }; body[`mine/${uid}/${b}`] = true; }
      if (better.length) await db('', { method: 'PATCH', body });
      return better;
    },
    top: async (board, n = 100) => Object.entries(await db('boards/' + board, { query: { orderBy: '"score"', limitToLast: n } }) || {})
      .map(([uid, e]) => ({ uid, ...e })).sort((a, b) => b.score - a.score || a.at - b.at),
    challenges: async () => Object.entries(await db('challenges', { query: { orderBy: '"at"', limitToLast: 60 } }) || {})
      .map(([id, c]) => ({ id, ...c })).sort((a, b) => b.at - a.at),
    async addChallenge(c) {
      const { id, ...rest } = c;
      if (await db('challenges/' + id)) return false;
      await db('challenges/' + id, { method: 'PUT', body: { ...rest, by: me?.name, at: NOW } }); return true;
    },
    savePc: (urls, pin) => db('pc/' + me?.uid, { method: 'PUT', body: { urls: urls.join(' '), pin, at: NOW } }),
    async findPc() {
      await token(); const p = await db('pc/' + me.uid, { own: true });
      return p && { at: p.at, links: String(p.urls).split(' ').filter(u => /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(u)).map(u => `${u}/#pin=${p.pin}`) };
    },
    // ---- friends. Two people are friends once one asks and the other accepts.
    clock: () => Date.now() + skew,       // the server's time, for telling who is online
    async hello(findable) {
      if (!findable) return db('users/' + me?.uid, { method: 'DELETE' });
      const r = await db('users/' + me?.uid, { method: 'PUT', body: { name: me?.name, key: me?.name.toLowerCase(), at: NOW } });
      skew = r.at - Date.now();
    },
    // Pilots whose name starts with the text, or those here most recently.
    async people(text) {
      const k = text.toLowerCase().replace(/[^a-z0-9_]/g, '');
      const all = await db('users', { own: true, query: k ? { orderBy: '"key"', startAt: JSON.stringify(k), endAt: JSON.stringify(k + '~'), limitToFirst: 20 } : { orderBy: '"at"', limitToLast: 30 } }) || {};
      return Object.entries(all).map(([uid, u]) => ({ uid, name: u.name, at: u.at })).filter(u => u.uid !== me.uid).sort((a, b) => k ? a.name.length - b.name.length : b.at - a.at);
    },
    async social() {
      await token(); const get = p => db(`${p}/${me.uid}`, { own: true }).then(x => x || {});
      const [friends, requests, inbox] = await Promise.all(['friends', 'requests', 'inbox'].map(get));
      return { friends, requests, inbox };
    },
    blocked: async () => await db('blocks/' + me?.uid, { own: true }) || {},
    async ask(uid) { await token(); await db('', { method: 'PATCH', body: { [`requests/${uid}/${me.uid}`]: { name: me.name, at: NOW }, [`mine/${me.uid}/r_${uid}`]: true } }); },
    async accept(uid, name) { await token(); await db('', { method: 'PATCH', body: { [`friends/${me.uid}/${uid}`]: name, [`friends/${uid}/${me.uid}`]: me.name, [`requests/${me.uid}/${uid}`]: null } }); },
    // Ends a friendship or request in both directions, and with a name, blocks new requests too.
    async drop(uid, block) {
      await token(); const m = me.uid, body = {};
      for (const [a, b] of [[m, uid], [uid, m]]) body[`friends/${a}/${b}`] = body[`requests/${a}/${b}`] = body[`inbox/${a}/${b}`] = null;
      if (block) body[`blocks/${m}/${uid}`] = block;
      await db('', { method: 'PATCH', body });
    },
    unblock: uid => db(`blocks/${me?.uid}/${uid}`, { method: 'DELETE' }),
    say: (uid, n, c) => db(`inbox/${uid}/${me?.uid}`, { method: 'PUT', body: { n, ...(c && { c }), at: NOW } }),
    heard: uid => db(`inbox/${me?.uid}/${uid}`, { method: 'DELETE' }),
    share: p => db('pos/' + me?.uid, p ? { method: 'PUT', body: { ...p, at: NOW } } : { method: 'DELETE' }).then(r => { if (r?.at) skew = r.at - Date.now(); }),
    where: uid => db('pos/' + uid, { own: true }),
    // Asks for the password again, then removes the scores, the PC address and the account itself.
    async removeAccount(password) {
      keep(await post('signInWithPassword', { email: nameToLogin(me.name), password, returnSecureToken: true }), me.name);
      const uid = me.uid, body = {};
      for (const k of ['mine', 'pc', 'users', 'pos', 'blocks']) body[`${k}/${uid}`] = null;
      const both = f => { for (const [a, b] of [[uid, f], [f, uid]]) for (const k of ['friends', 'requests', 'inbox']) body[`${k}/${a}/${b}`] = null; };
      for (const k of ['friends', 'requests']) for (const f in await db(`${k}/${uid}`, { own: true }) || {}) both(f);
      for (const b in await db('mine/' + uid, { own: true }) || {}) if (b.startsWith('r_')) both(b.slice(2)); else body[`boards/${b}/${uid}`] = null;
      await db('', { method: 'PATCH', body });
      await post('delete', { idToken: tok }); signOut();
    },
  };
}

// ---- flying together. Messages are picked, never typed, because strangers can sign up.
const SAY = { join: 'Come fly with me!', follow: 'Follow me.', wait: 'Wait for me.', race: 'Race you to the runway!', ready: 'I’m ready.', nice: 'Nice landing!', break: 'Back in a minute.', bye: 'Got to go. Bye!' };
const ONLINE = 25000;                    // a flight not heard from for this long, in ms, is over
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
// Distance in nautical miles and true direction from one place to another.
function between(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  const y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r), z = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
  const dir = (Math.atan2(y, z) / r + 360) % 360;
  return { nm: 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(x))), dir, word: COMPASS[Math.round(dir / 45) % 8] };
}
// Where to arrive next to a friend: behind them and a little to the right, allowing for how far they've flown since we heard.
function beside(f, age) {
  const r = Math.PI / 180, on = f.gnd ? 0 : f.gs * .5144 * Math.min(age, 30000) / 1000, back = on - (f.gnd ? 80 : 400), side = f.gnd ? 0 : 120;
  const n = back * Math.cos(f.hdg * r) - side * Math.sin(f.hdg * r), e = back * Math.sin(f.hdg * r) + side * Math.cos(f.hdg * r);
  return { lat: f.lat + n / 111320, lon: ((f.lon + e / (111320 * Math.cos(f.lat * r)) + 540) % 360) - 180, alt: f.alt, hdg: f.hdg, spd: f.gnd ? 0 : f.spd, ground: f.gnd };
}

// ---- challenges
const planeKey = n => n.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
// What makes a challenge harder, as short codes kept at the end of its id:
// e1 one engine fails, eA all fail, a ailerons stuck, f flaps stuck up, w20L 20 knots from the left.
const makeChallenge = (airport, title, runway, nm, plane, mods = []) => ({ id: `c_${airport}-${runway}-${nm}-${planeKey(plane) || 'any'}${mods.length ? '-x-' + mods.join('-') : ''}`, airport, title: title.slice(0, 100), runway, nm, plane });
const modsOf = c => (c?.mods || (c?.id?.split('-x-')[1] || '').split('-')).filter(m => /^(e1|eA|a|f|w(10|15|20|25|30|40)[LRHT])$/.test(m));
const failuresOf = c => modsOf(c).filter(m => m[0] !== 'w');
const MOD_WORDS = { e1: 'one engine fails', eA: 'all engines fail', a: 'ailerons stuck', f: 'flaps stuck up' };
const SIDE = { L: ['from the left', 270], R: ['from the right', 90], H: ['headwind', 0], T: ['tailwind', 180] };
const modText = m => MOD_WORDS[m] || (([, kt, d]) => `${kt} knot ${d === 'H' || d === 'T' ? '' : 'wind '}${SIDE[d][0]}`)(m.match(/^w(\d+)(.)$/));
// The wind a challenge asks for: knots, and the true direction it blows from.
function windOf(c, runwayHdg) {
  const m = modsOf(c).join(' ').match(/w(\d+)([LRHT])/);
  return m && { kt: +m[1], from: Math.round(runwayHdg + SIDE[m[2]][1]) % 360 || 360 };
}
// Wind drops near the ground, so 60% of what was asked for, from that side, is enough.
const windOk = (want, kt, dir) => !want || kt * Math.cos((dir - want.from) * Math.PI / 180) >= want.kt * .6;
const WEEKLY = [
  ['KJFK', 'John F. Kennedy International Airport', '04L', 3, 'Boeing 737 MAX 8', ['e1']],
  ['TNCM', 'St. Maarten (Princess Juliana) Airport', '10', 3, 'Airbus A320neo'],
  ['KASE', 'Aspen-Pitkin County Airport', '15', 3, 'Cessna Citation CJ4', ['f']],
  ['KSEZ', 'Sedona Airport', '03', 3, 'Cessna 172 Skyhawk', ['eA']],
  ['EGLC', 'London City Airport', '09', 3, ''],
  ['LPMA', 'Madeira (Cristiano Ronaldo) Airport', '05', 3, 'Airbus A320neo'],
  ['KDCA', 'Ronald Reagan Washington National Airport', '19', 3, 'Boeing 737 MAX 8', ['a']],
  ['TFFJ', 'St. Barts (St. Jean) Airport', '10', 3, 'De Havilland Canada DHC-6 Twin Otter'],
  ['NZQN', 'Queenstown Airport', '23', 3, '', ['w20L']],
  ['LOWI', 'Innsbruck Airport', '26', 3, 'Airbus A320neo'],
  ['VNLK', 'Lukla (Tenzing-Hillary) Airport', '06', 3, 'De Havilland Canada DHC-6 Twin Otter'],
  ['EGLL', 'London Heathrow Airport', '27R', 10, 'Boeing 747-8 Intercontinental', ['e1', 'w15R']],
];
// Weeks start on Monday, in universal time, so everyone gets the same one.
function weekly(now = Date.now()) {
  const w = Math.floor((now / 864e5 + 3) / 7), c = makeChallenge(...WEEKLY[w % WEEKLY.length]);
  return { ...c, id: 'w' + w, mods: modsOf(c), ends: ((w + 1) * 7 - 3) * 864e5 };
}
// Is this a landing on the challenge's runway, after it was started? If so, says
// what was missed: '' means the challenge was completed.
function attempt(c, l, runway, plane) {
  if (!c || !runway || !(Date.parse(l.time) > (Date.parse(c.after) || 0)) || runway.airport[0] !== c.airport || runway.name !== c.runway || (c.plane && c.plane !== plane)) return null;
  for (const m of failuresOf(c)) if (!l.held?.includes(m))
    return { e1: 'the engine hadn’t failed or its power was used', eA: 'the engines hadn’t failed or their power was used', a: 'the ailerons were used', f: 'the flaps were used' }[m];
  const want = windOf(c, runway.hdg);
  return windOk(want, l.windKt || 0, l.windDir || 0) ? '' : `the wind wasn’t strong enough from ${String(want.from).padStart(3, '0')}°`;
}
const meets = (...a) => attempt(...a) === '';
if (typeof module !== 'undefined') module.exports = { CLOUD, makeCloud, nameProblem, planeKey, makeChallenge, WEEKLY, weekly, meets, attempt, modsOf, modText, windOf, windOk, SAY, between, beside };
