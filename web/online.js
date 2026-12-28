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
  let me = store.get('me', null), tok = null, until = 0;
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
    // Asks for the password again, then removes the scores, the PC address and the account itself.
    async removeAccount(password) {
      keep(await post('signInWithPassword', { email: nameToLogin(me.name), password, returnSecureToken: true }), me.name);
      const uid = me.uid, body = { [`mine/${uid}`]: null, [`pc/${uid}`]: null };
      for (const b in await db('mine/' + uid, { own: true }) || {}) body[`boards/${b}/${uid}`] = null;
      await db('', { method: 'PATCH', body });
      await post('delete', { idToken: tok }); signOut();
    },
  };
}

// ---- challenges
const planeKey = n => n.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
const makeChallenge = (airport, title, runway, nm, plane) => ({ id: `c_${airport}-${runway}-${nm}-${planeKey(plane) || 'any'}`, airport, title: title.slice(0, 100), runway, nm, plane });
const WEEKLY = [
  ['KJFK', 'John F. Kennedy International Airport', '04L', 3, 'Boeing 737 MAX 8'],
  ['TNCM', 'St. Maarten (Princess Juliana) Airport', '10', 3, 'Airbus A320neo'],
  ['KASE', 'Aspen-Pitkin County Airport', '15', 3, 'Cessna Citation CJ4'],
  ['KSEZ', 'Sedona Airport', '03', 3, 'Cessna 172 Skyhawk'],
  ['EGLC', 'London City Airport', '09', 3, ''],
  ['LPMA', 'Madeira (Cristiano Ronaldo) Airport', '05', 3, 'Airbus A320neo'],
  ['KDCA', 'Ronald Reagan Washington National Airport', '19', 3, 'Boeing 737 MAX 8'],
  ['TFFJ', 'St. Barts (St. Jean) Airport', '10', 3, 'De Havilland Canada DHC-6 Twin Otter'],
  ['NZQN', 'Queenstown Airport', '23', 3, ''],
  ['LOWI', 'Innsbruck Airport', '26', 3, 'Airbus A320neo'],
  ['VNLK', 'Lukla (Tenzing-Hillary) Airport', '06', 3, 'De Havilland Canada DHC-6 Twin Otter'],
  ['EGLL', 'London Heathrow Airport', '27R', 10, 'Boeing 747-8 Intercontinental'],
];
// Weeks start on Monday, in universal time, so everyone gets the same one.
function weekly(now = Date.now()) {
  const w = Math.floor((now / 864e5 + 3) / 7), c = makeChallenge(...WEEKLY[w % WEEKLY.length]);
  return { ...c, id: 'w' + w, ends: ((w + 1) * 7 - 3) * 864e5 };
}
// Did this landing complete the challenge that was started?
const meets = (c, l, runway, plane) => !!c && !!runway && Date.parse(l.time) > (Date.parse(c.after) || 0) && runway.airport[0] === c.airport && runway.name === c.runway && (!c.plane || c.plane === plane);
if (typeof module !== 'undefined') module.exports = { CLOUD, makeCloud, nameProblem, planeKey, makeChallenge, WEEKLY, weekly, meets };
