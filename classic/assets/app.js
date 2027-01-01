'use strict';

/* DOMINION — client. Renders state from the server and sends intents.
   It never decides a rule outcome: every number on screen comes from /api. */

const $ = (s) => document.querySelector(s);
const APP_VERSION = '1.1.0';
const COLOR_KEYS = ['amber', 'cyan', 'rose', 'violet', 'lime', 'orange'];
const HEXC = {
  amber: '#f0a92b', cyan: '#2ad4e6', rose: '#f2506e',
  violet: '#9a7bff', lime: '#8fd14f', orange: '#ff8a3d',
};

const I18N = {
  ar: {
    dir: 'rtl', langBtn: 'English',
    tagline: 'لعبة سيطرة بالأدوار. من ٤ لـ ٦ لاعبين، كل واحد من موبايله، ومفيش حظ — اللي بيخطط صح بيكسب.',
    nameLabel: 'اسمك', colorLabel: 'لونك', create: 'اعمل غرفة',
    joinLabel: 'عندك كود من صاحبك؟', join: 'دخول', howto: 'إزاي بتتلعب؟',
    foot: 'لعبة أونلاين بالسيرفر — كل حركة بتتحقق عليه، مفيش غش.',
    roomCode: 'كود الغرفة', copy: 'انسخ الكود', copied: 'اتنسخ', share: 'ابعت الدعوة', leave: 'خروج',
    invite: 'العب معايا DOMINION — كود الغرفة {code}',
    players: 'اللاعبين', readyOn: 'أنا جاهز', readyOff: 'إلغاء الجاهزية', start: 'ابدأ المباراة',
    needMore: 'محتاجين {n} لاعبين على الأقل', allReady: 'كل اللاعبين جاهزين — ابدأ',
    hostStarts: 'مستنيين صاحب الغرفة يبدأ', youHost: 'انت صاحب الغرفة',
    waiting: 'مستنيين باقي الشباب…',
    yourTurn: 'دورك', theirTurn: 'دور {name}', roundOf: 'الجولة {a} من {b}',
    influence: 'نفوذ', energy: 'طاقة', selectTile: 'اختار منطقة من الخريطة',
    yourTurnHint: 'دورك — اختار منطقة من عندك وابدأ.',
    endTurn: 'أنهي دوري', chooseTarget: 'اختار هدف {act}', cancel: 'إلغاء',
    confirm: 'تأكيد', send: 'هترسل', theirDefense: 'دفاعهم',
    willCapture: 'النتيجة: هتستولي على المنطقة', willRepel: 'النتيجة: الهجوم هيتصد ومش هتاخد حاجة',
    moveUnits: 'هتنقل {n} وحدة',
    actExpand: 'توسّع', actAttack: 'هجوم', actDefend: 'تحصين', actMove: 'تحريك', actSpecial: 'قدرة',
    tileNeutral: 'أرض محايدة', tileCapital: 'عاصمة', tileFort: 'حصن', tileOasis: 'واحة', tileCenter: 'القلب',
    tilePlain: 'أرض', strength: 'قوة', defense: 'تحصين', income: 'دخل',
    eNoEnergy: 'طاقتك مش كفاية', eNotAdjacent: 'المنطقة مش جارة', eNotNeutral: 'المنطقة مش محايدة',
    eNotRival: 'المنطقة مش لخصم', eNoUnits: 'محتاج وحدة زيادة على الأقل في المنطقة',
    eMaxDefense: 'التحصين وصل آخره', eSpecialUsed: 'استخدمت القدرة في الدور ده',
    eNotTurn: 'مش دورك', eBusy: 'الخادم مشغول، جرّب تاني', eGeneric: 'حصلت مشكلة، جرّب تاني',
    gameOver: 'خلصت المباراة', winner: '{name} كسب', finalStandings: 'الترتيب النهائي',
    rematch: 'مباراة تانية', shareResult: 'ابعت النتيجة', backHome: 'الرئيسية',
    onlyHostRematch: 'صاحب الغرفة هو اللي يبدأ مباراة تانية',
    howtoTitle: 'قواعد DOMINION',
    rules: [
      '<b>هدفك</b> تجمع أكبر نفوذ قبل آخر جولة. النفوذ بيزيد كل دور من المناطق اللي بتسيطر عليها، والحصون والقلب بيدّوا أكتر.',
      '<b>الطاقة</b> هي اللي بتحدد حركاتك في الدور: توسّع ١، هجوم ٢، تحصين ١، تحريك ١، قدرة ٢. مش هتقدر تعمل كل حاجة — لازم تختار.',
      '<b>التوسّع</b> بياخد وحدة من منطقتك وينقلها لجار محايد. <b>الهجوم</b> بيبعت وحداتك ضد جار خصم: لو الوحدات المرسلة أكبر من قوته + تحصينه، المنطقة بتبقى لك.',
      '<b>مفيش نرد.</b> الأرقام كلها ظاهرة قبل ما تأكد، فالهجوم اللي بتخسره انت اللي اخترته. التحصين بيحمي وبيتصد الأول.',
      '<b>محدش بيخرج.</b> لو وصلت لآخر منطقة، بتصمد وتاخد طاقة زيادة الدور اللي بعده. واللي متأخر بياخد دعم «نهضة».',
    ],
    howtoClose: 'فهمت، يلا',
    roomFull: 'الغرفة مليانة', noRoom: 'مفيش غرفة بالكود ده', matchStarted: 'المباراة بدأت خلاص',
    no_store: 'السيرفر لسه بيتظبط — جرّب بعد شوية',
    notAllReady: 'لسه فيه لاعبين مش جاهزين', needPlayers: 'محتاجين ٤ لاعبين على الأقل',
    online: 'متصل', offline: 'منقطع', you: 'انت', host: 'المضيف', readyTag: 'جاهز', notReadyTag: 'مستني',
    emptySlot: 'مكان فاضي', joinByCode: 'اكتب الكود اللي صاحبك بعته',
    round: 'جولة', turn: 'الدور', gained: '+{n} نفوذ',
    timeUp: 'الوقت خلص', notPlaying: 'المباراة مش شغالة',
    reconnecting: 'الاتصال اتقطع — بحاول أرجع…', back: 'رجعنا',
    myRecord: 'سجلّي', matches: 'مباريات', wins: 'فوز', winRate: 'نسبة الفوز',
    noMatches: 'لسه مفيش مباريات مسجّلة. العب أول واحدة وسجلّك هيتكتب هنا لوحده.',
    placeOf: 'المركز {a} من {b}', youWon: 'كسبت', wonBy: '{name} كسب',
    savedNote: 'المباراة اتسجلت في سجلّك', viewRecord: 'شوف سجلّك', backHome: 'رجوع',
    version: 'الإصدار {v}',
  },
  en: {
    dir: 'ltr', langBtn: 'العربية',
    tagline: 'Turn-based territory control. 4–6 players, each on their own phone, no dice — the better planner wins.',
    nameLabel: 'Your name', colorLabel: 'Your colour', create: 'Create a room',
    joinLabel: 'Got a code from a friend?', join: 'Join', howto: 'How to play',
    foot: 'Online and server-run: every move is validated on the server, so nobody can cheat.',
    roomCode: 'Room code', copy: 'Copy code', copied: 'Copied', share: 'Send invite', leave: 'Leave',
    invite: 'Play DOMINION with me — room code {code}',
    players: 'Players', readyOn: "I'm ready", readyOff: 'Not ready', start: 'Start match',
    needMore: 'Need at least {n} players', allReady: 'Everyone is ready — start',
    hostStarts: 'Waiting for the host to start', youHost: 'You are the host',
    waiting: 'Waiting for the others…',
    yourTurn: 'Your turn', theirTurn: "{name}'s turn", roundOf: 'Round {a} of {b}',
    influence: 'influence', energy: 'energy', selectTile: 'Pick a region on the map',
    yourTurnHint: 'Your turn — pick one of your regions to act.',
    endTurn: 'End turn', chooseTarget: 'Pick a target to {act}', cancel: 'Cancel',
    confirm: 'Confirm', send: 'You send', theirDefense: 'their defence',
    willCapture: 'Result: you take the region', willRepel: 'Result: the attack is repelled, you gain nothing',
    moveUnits: 'Move {n} units',
    actExpand: 'Expand', actAttack: 'Attack', actDefend: 'Fortify', actMove: 'Move', actSpecial: 'Surge',
    tileNeutral: 'Neutral land', tileCapital: 'Capital', tileFort: 'Fortress', tileOasis: 'Oasis', tileCenter: 'The Heart',
    tilePlain: 'Land', strength: 'strength', defense: 'defence', income: 'income',
    eNoEnergy: 'Not enough energy', eNotAdjacent: 'That region is not adjacent', eNotNeutral: 'That region is not neutral',
    eNotRival: "That region isn't an enemy's", eNoUnits: 'That region needs at least one spare unit',
    eMaxDefense: 'Fortification is maxed', eSpecialUsed: 'Surge already used this turn',
    eNotTurn: 'Not your turn', eBusy: 'Server busy, try again', eGeneric: 'Something went wrong, try again',
    gameOver: 'Match over', winner: '{name} wins', finalStandings: 'Final standings',
    rematch: 'Rematch', shareResult: 'Share result', backHome: 'Home',
    onlyHostRematch: 'The host starts the rematch',
    howtoTitle: 'DOMINION rules',
    rules: [
      '<b>Goal</b> — hold the most influence when the last round ends. Influence grows each turn from the regions you hold; fortresses and the Heart pay more.',
      '<b>Energy</b> limits what you do in a turn: expand 1, attack 2, fortify 1, move 1, surge 2. You cannot do everything — choose.',
      '<b>Expand</b> sends one unit from your region to a neutral neighbour. <b>Attack</b> throws units at a rival: if what you send beats their strength plus fortification, the region is yours.',
      '<b>No dice.</b> Every number is shown before you confirm, so an attack you lose is one you chose. Fortification soaks damage first.',
      '<b>Nobody is knocked out.</b> Down to your last region you hold out and gain energy next turn, and a player who falls behind gets a comeback boost.',
    ],
    howtoClose: 'Got it',
    roomFull: 'Room is full', noRoom: 'No room with that code', matchStarted: 'The match already started',
    no_store: 'The server is still being set up — try again shortly',
    notAllReady: 'Not everyone is ready yet', needPlayers: 'Need at least 4 players',
    online: 'online', offline: 'offline', you: 'you', host: 'host', readyTag: 'ready', notReadyTag: 'waiting',
    emptySlot: 'Empty seat', joinByCode: 'Type the code your friend sent',
    round: 'Round', turn: 'Turn', gained: '+{n} influence',
    timeUp: 'Time is up', notPlaying: 'The match is not running',
    reconnecting: 'Connection lost — reconnecting…', back: 'Back online',
    myRecord: 'My record', matches: 'Matches', wins: 'Wins', winRate: 'Win rate',
    noMatches: 'No matches recorded yet. Play one and your record appears here by itself.',
    placeOf: 'Place {a} of {b}', youWon: 'You won', wonBy: '{name} won',
    savedNote: 'The match was saved to your record', viewRecord: 'See your record', backHome: 'Back',
    version: 'Version {v}',
  },
};
const ERRKEY = {
  no_energy: 'eNoEnergy', not_adjacent: 'eNotAdjacent', not_neutral: 'eNotNeutral', not_rival: 'eNotRival',
  no_units: 'eNoUnits', max_defense: 'eMaxDefense', special_used: 'eSpecialUsed', not_turn: 'eNotTurn',
  busy: 'eBusy', room_full: 'roomFull', no_room: 'noRoom', match_started: 'matchStarted',
  no_store: 'no_store',
  already_started: 'matchStarted', not_all_ready: 'notAllReady', need_players: 'needPlayers',
};

let lang = localStorage.getItem('dom:lang') || 'ar';
let V = null;
let code = null, token = null, seq = 0;
let sel = null, mode = null, pending = null;
let offset = 0, pollTimer = null, clockTimer = null;
let prevOwners = {};
let mapNodes = null;
let soundOn = true;
let hadGesture = false;
document.addEventListener('pointerdown', () => { hadGesture = true; }, { once: true, capture: true });

const T = (k, vars) => {
  let s = (I18N[lang][k] ?? I18N.ar[k] ?? k);
  if (typeof s === 'string' && vars) for (const [key, val] of Object.entries(vars)) s = s.replaceAll('{' + key + '}', val);
  return s;
};
const save = (k, v) => localStorage.setItem('dom:' + k, v);
const colorOf = (i) => (V && V.players[i] ? HEXC[V.players[i].color] : '#6b7899');
const nameOf = (i) => (V && V.players[i] ? V.players[i].name : '—');

async function api(route, body) {
  try {
    const res = await fetch('/api/' + route, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return await res.json();
  } catch (e) {
    return { ok: false, error: 'network' };
  }
}

/* ── audio: tiny synthesized blips, no assets ── */
let actx = null;
function blip(kind) {
  if (!soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const now = actx.currentTime;
    const play = (f, t, d, type, g) => {
      const o = actx.createOscillator(), gn = actx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, now + t);
      gn.gain.setValueAtTime(0, now + t);
      gn.gain.linearRampToValueAtTime(g, now + t + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
      o.connect(gn).connect(actx.destination);
      o.start(now + t); o.stop(now + t + d + 0.02);
    };
    if (kind === 'tap') play(520, 0, 0.07, 'triangle', 0.05);
    if (kind === 'good') { play(523, 0, 0.12, 'triangle', 0.06); play(784, 0.09, 0.16, 'triangle', 0.06); }
    if (kind === 'bad') { play(220, 0, 0.12, 'sawtooth', 0.05); play(160, 0.1, 0.16, 'sawtooth', 0.045); }
    if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => play(f, i * 0.11, 0.3, 'triangle', 0.055)); }
    if (kind === 'turn') { play(660, 0, 0.1, 'sine', 0.05); play(880, 0.1, 0.14, 'sine', 0.045); }
  } catch (e) { /* audio is a nicety */ }
}

function showNet(on) {
  const el = $('#netbar');
  if (!el) return;
  el.textContent = on ? T('reconnecting') : T('back');
  el.classList.toggle('hidden', !on);
  if (!on) setTimeout(() => el.classList.add('hidden'), 1400);
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 2100);
}

/* ── screens ── */
function show(id) {
  for (const s of ['s-home', 's-lobby', 's-game', 's-record']) $('#' + s).classList.toggle('hidden', s !== id);
  if (id !== 's-game') $('#s-result').classList.add('hidden');
}

function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = I18N[lang].dir;
  $('#tagline').textContent = T('tagline');
  $('#lbl-name').textContent = T('nameLabel');
  $('#btn-create').textContent = T('create');
  $('#lbl-code').textContent = T('joinLabel');
  $('#btn-join').textContent = T('join');
  $('#btn-howto').textContent = T('howto');
  $('#btn-lang').textContent = T('langBtn');
  $('#foot-note').textContent = T('foot');
  $('#lbl-room').textContent = T('roomCode');
  $('#btn-copy').textContent = T('copy');
  $('#btn-share').textContent = T('share');
  $('#btn-leave').textContent = T('leave');
  $('#btn-record').textContent = T('myRecord');
  $('#btn-record2').textContent = T('viewRecord');
  $('#btn-record-back').textContent = T('backHome');
  $('#record-title').textContent = T('myRecord');
  $('#version').textContent = T('version', { v: APP_VERSION });
  $('#howto-title').textContent = T('howtoTitle');
  $('#btn-howto-close').textContent = T('howtoClose');
  $('#howto-body').innerHTML = I18N[lang].rules
    .map((r, i) => `<div class="rule"><div class="ic">${i + 1}</div><p>${r}</p></div>`).join('');
  save('lang', lang);
  render();
}

/* ── home ── */
function buildColors() {
  const wrap = $('#colors');
  wrap.innerHTML = '';
  const chosen = localStorage.getItem('dom:color') || '';
  COLOR_KEYS.forEach((k) => {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.style.setProperty('--c', HEXC[k]);
    b.dataset.color = k;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(k === chosen));
    b.addEventListener('click', () => {
      [...wrap.children].forEach((c) => c.setAttribute('aria-checked', String(c.dataset.color === k)));
      save('color', k);
      blip('tap');
    });
    wrap.appendChild(b);
  });
}
const myColor = () => localStorage.getItem('dom:color') || '';
// A stable id for this player across matches: the record of finished games is
// kept against it. No account, no email — the phone remembers it.
function pid() {
  let p = localStorage.getItem('dom:pid');
  if (!p) {
    p = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem('dom:pid', p);
  }
  return p;
}
const myName = () => ($('#name').value || '').trim();

async function doCreate() {
  const name = myName();
  if (!name) { $('#name').focus(); toast(T('nameLabel')); return; }
  save('name', name);
  const out = await api('create', { name, color: myColor(), pid: pid() });
  if (!out.ok) { toast(T(ERRKEY[out.error] || 'eGeneric')); return; }
  enterMatch(out.code, out.token, out.state);
}

async function doJoin() {
  const c = ($('#code').value || '').trim().toUpperCase();
  const name = myName();
  if (c.length < 4) { $('#code').focus(); return; }
  if (!name) { $('#name').focus(); toast(T('nameLabel')); return; }
  save('name', name);
  const out = await api('join', { code: c, name, color: myColor(), pid: pid() });
  if (!out.ok) { toast(T(ERRKEY[out.error] || 'eGeneric')); return; }
  enterMatch(out.code, out.token, out.state);
}

function enterMatch(c, t, state) {
  code = c; token = t; seq = 0; sel = null; mode = null; pending = null; prevOwners = {}; mapNodes = null;
  save('match', JSON.stringify({ code, token }));
  V = state;
  history.replaceState(null, '', '/?r=' + c);
  startPolling();
  render();
}

function leaveMatch() {
  localStorage.removeItem('dom:match');
  code = null; token = null; V = null; sel = null; mode = null; pending = null;
  stopPolling();
  history.replaceState(null, '', '/');
  show('s-home');
}

/* ── polling ── */
function startPolling() {
  stopPolling();
  pollTimer = setInterval(poll, 2000);
  clockTimer = setInterval(tickClock, 250);
}
function stopPolling() {
  clearInterval(pollTimer); clearInterval(clockTimer);
  pollTimer = null; clockTimer = null;
}
let pollFails = 0;
async function poll() {
  if (!code || !token) return;
  let out;
  try {
    out = await api('state', { code, token });
  } catch (e) {
    out = { ok: false, error: 'network' };
  }
  if (!out.ok && out.error === 'network') {
    pollFails++;
    if (pollFails >= 3) showNet(true);
    return;
  }
  if (out.ok && pollFails) { pollFails = 0; showNet(false); }
  if (!out.ok) {
    if (out.error === 'no_room' || out.error === 'not_in_match') {
      toast(T(ERRKEY[out.error] || 'eGeneric'));
      leaveMatch();
    }
    return;
  }
  applyState(out.state);
}
function applyState(state) {
  const wasTurn = V && V.phase === 'playing' && V.turnIndex === V.me?.index;
  V = state;
  offset = state.serverNow - Date.now();
  const isTurn = state.phase === 'playing' && state.turnIndex === state.me?.index;
  if (isTurn && !wasTurn) {
    blip('turn');
    try { if (hadGesture && navigator.vibrate) navigator.vibrate([40, 60, 40]); } catch (e) { /* no haptics */ }
  }
  const wantTitle = state.phase === 'playing' && isTurn
    ? (lang === 'ar' ? 'دورك · DOMINION' : 'Your turn · DOMINION')
    : 'DOMINION · دومينيون';
  if (document.title !== wantTitle) document.title = wantTitle;
  if (state.phase === 'ended' && (!wasTurn || true)) { /* handled in render */ }
  if (state.phase !== 'playing') { sel = null; mode = null; pending = null; }
  render();
}

/* ── render dispatcher ── */
function render() {
  if (!V) { show('s-home'); return; }
  if (V.phase === 'lobby') { show('s-lobby'); renderLobby(); }
  else { show('s-game'); renderGame(); }
}

/* ── lobby ── */
function renderLobby() {
  $('#roomcode').textContent = V.code;
  const n = V.players.length;
  $('#lobby-sub').textContent = `${n}/${V.maxPlayers} · ${T('needMore', { n: V.minPlayers })}`;
  const wrap = $('#lobby-players');
  wrap.innerHTML = '';
  V.players.forEach((p) => {
    const row = document.createElement('div');
    row.className = 'prow' + (p.ready ? ' ready' : '') + (p.online ? '' : ' off');
    row.innerHTML = `<span class="dot" style="color:${HEXC[p.color]};background:${HEXC[p.color]}"></span>
      <span class="pname">${esc(p.name)}${p.index === V.me?.index ? ' · ' + T('you') : ''}</span>
      ${p.index === V.hostIndex ? `<span class="ptag">${T('host')}</span>` : ''}
      <span class="ptag">${p.ready ? T('readyTag') : T('notReadyTag')}</span>`;
    wrap.appendChild(row);
  });
  for (let i = V.players.length; i < V.minPlayers; i++) {
    const row = document.createElement('div');
    row.className = 'prow empty';
    row.textContent = T('emptySlot');
    wrap.appendChild(row);
  }
  const me = V.players[V.me?.index];
  $('#btn-ready').textContent = me && me.ready ? T('readyOff') : T('readyOn');
  $('#btn-start').textContent = T('start');
  const isHost = V.me?.index === V.hostIndex;
  $('#btn-start').classList.toggle('hidden', !isHost);
  $('#btn-start').disabled = !(V.players.length >= V.minPlayers && V.players.every((p) => p.ready));
  const hint = $('#lobby-hint');
  if (V.players.length < V.minPlayers) hint.textContent = T('needMore', { n: V.minPlayers });
  else if (!V.players.every((p) => p.ready)) hint.textContent = T('waiting');
  else hint.textContent = isHost ? T('allReady') : T('hostStarts');
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ── game ── */
function renderGame() {
  const me = V.me;
  const turnIdx = V.turnIndex;
  const turnPlayer = V.players[turnIdx];
  const myTurn = turnIdx === me?.index && V.phase === 'playing';

  const badge = $('#turnbadge');
  badge.querySelector('.dot').style.color = turnPlayer ? HEXC[turnPlayer.color] : '#888';
  badge.querySelector('.dot').style.background = turnPlayer ? HEXC[turnPlayer.color] : '#888';
  $('#turnname').textContent = myTurn ? T('yourTurn') : T('theirTurn', { name: turnPlayer ? turnPlayer.name : '—' });
  $('#roundline').textContent = `${T('roundOf', { a: Math.min(V.round, V.rounds), b: V.rounds })} · ${T('influence')} ${me ? me.influence : 0}`;

  const maxPips = Math.max(8, me ? me.energy : 0);
  $('#pips').innerHTML = Array.from({ length: maxPips }, (_, i) =>
    `<span class="pip${me && i < me.energy ? ' on' : ''}"></span>`).join('');
  $('#score').innerHTML = `${T('influence')} <b>${me ? me.influence : 0}</b>`;

  buildOrUpdateMap();
  renderTicker();
  renderStandings();
  renderPanel();
  renderActions();
  renderResult();
  tickClock();
}

function logText(e) {
  const who = e.who !== undefined ? esc(nameOf(e.who)) : '';
  const by = e.by !== undefined ? esc(nameOf(e.by)) : '';
  const from = e.from !== undefined ? esc(nameOf(e.from)) : '';
  const map = {
    ar: {
      capture: `<b>${who}</b> خد منطقة من ${from}`,
      repel: `${who} صد هجوم ${by}`,
      expand: `<b>${who}</b> وسّع أرضه`,
      defend: `<b>${who}</b> حصّن`,
      move: `<b>${who}</b> نقل وحدات`,
      rally: `<b>${who}</b> استخدم قدرته`,
      laststand: `${who} صمد في آخر منطقة`,
      comeback: `${who} واخد دعم النهضة`,
      round: `الجولة ${e.n}`,
      timeout: `${who} الوقت خلص عليه`,
      start: 'المباراة بدأت',
      join: `${who} دخل الغرفة`,
      end: `المباراة خلصت — ${who} كسب`,
    },
    en: {
      capture: `<b>${who}</b> took a region from ${from}`,
      repel: `${who} repelled ${by}'s attack`,
      expand: `<b>${who}</b> expanded`,
      defend: `<b>${who}</b> fortified`,
      move: `<b>${who}</b> moved units`,
      rally: `<b>${who}</b> used their surge`,
      laststand: `${who} held out on their last region`,
      comeback: `${who} gets the comeback boost`,
      round: `Round ${e.n}`,
      timeout: `${who} ran out of time`,
      start: 'The match started',
      join: `${who} joined the room`,
      end: `Match over — ${who} wins`,
    },
  };
  return (map[lang] || map.ar)[e.k] || '';
}

function renderTicker() {
  const el = $('#ticker');
  if (!V || !V.log) { el.innerHTML = ''; return; }
  const last = V.log.slice(-2).reverse().map((e) => logText(e)).filter(Boolean);
  el.innerHTML = last.length ? `<span class="ico">◈</span> ${last[0]}` : '';
}

function renderStandings() {
  const wrap = $('#standings');
  wrap.innerHTML = V.players.map((p) => `<div class="sbox${p.index === V.me?.index ? ' me' : ''}" style="color:${HEXC[p.color]}">
      <span class="dot"></span><span style="color:#e8eefc">${esc(p.name)}</span><b style="color:${HEXC[p.color]}">${p.influence}</b>
      <span style="color:#93a0bd">${p.regions}</span></div>`).join('');
}

/* map geometry: pointy-top hexes, axial coords */
const SZ = 25;
const center = (q, r) => ({ x: SZ * Math.sqrt(3) * (q + r / 2), y: SZ * 1.5 * r });
function hexPoints(cx, cy) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push((cx + SZ * Math.cos(a)).toFixed(2) + ',' + (cy + SZ * Math.sin(a)).toFixed(2));
  }
  return pts.join(' ');
}

function buildOrUpdateMap() {
  if (!V.tiles) return;
  const svg = $('#map');
  const key = V.code + ':' + V.tiles.length;
  if (!mapNodes || mapNodes.key !== key) {
    svg.innerHTML = '';
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const nodes = [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    V.tiles.forEach((t) => {
      const c = center(t.q, t.r);
      minX = Math.min(minX, c.x - SZ); maxX = Math.max(maxX, c.x + SZ);
      minY = Math.min(minY, c.y - SZ); maxY = Math.max(maxY, c.y + SZ);
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      el.setAttribute('class', 'hex');
      el.dataset.i = t.i;
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      poly.setAttribute('points', hexPoints(c.x, c.y));
      const gl = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      gl.setAttribute('class', 'gl');
      const st = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      st.setAttribute('class', 'st');
      st.setAttribute('x', c.x); st.setAttribute('y', c.y + 1);
      const df = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      df.setAttribute('class', 'df');
      df.setAttribute('x', c.x); df.setAttribute('y', c.y + 12);
      el.append(poly, gl, st, df);
      el.addEventListener('click', () => onTile(t.i));
      g.appendChild(el);
      nodes.push({ el, poly, gl, st, df, cx: c.x, cy: c.y });
    });
    svg.appendChild(g);
    const pad = 6;
    svg.setAttribute('viewBox', `${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${(maxX - minX + pad * 2).toFixed(1)} ${(maxY - minY + pad * 2).toFixed(1)}`);
    mapNodes = { key, nodes };
    prevOwners = {};
  }

  const targets = new Set(mode && sel != null ? targetList(mode, sel) : []);
  V.tiles.forEach((t, i) => {
    const nd = mapNodes.nodes[i];
    if (!nd) return;
    const owned = t.owner !== null;
    const col = owned ? HEXC[V.players[t.owner].color] : '#1a2337';
    nd.poly.setAttribute('fill', owned ? col : '#1a2337');
    nd.poly.setAttribute('fill-opacity', owned ? '0.88' : '1');
    nd.poly.setAttribute('stroke', owned ? 'rgba(255,255,255,.34)' : 'rgba(255,255,255,.10)');
    nd.poly.setAttribute('stroke-width', owned ? '1.6' : '1');
    if (owned) nd.poly.style.filter = `drop-shadow(0 3px 10px ${col}55)`;
    else nd.poly.style.filter = 'none';
    nd.el.classList.toggle('sel', sel === i);
    nd.el.classList.toggle('tgt', targets.has(i));
    const myTurn = V.phase === 'playing' && V.me && V.turnIndex === V.me.index;
    nd.el.classList.toggle('hint', Boolean(myTurn && sel == null && t.owner === V.me.index));
    nd.st.textContent = owned || t.strength ? String(t.strength) : '';
    nd.st.style.fill = owned ? '#0b1020' : '#e8eefc';
    nd.df.textContent = t.defense ? '⛨'.repeat(Math.min(t.defense, 3)) : '';
    nd.gl.innerHTML = glyph(t, nd.cx, nd.cy);
    if (prevOwners[i] !== undefined && prevOwners[i] !== t.owner) {
      nd.el.classList.remove('pop');
      void nd.el.offsetWidth;
      nd.el.classList.add('pop');
    }
    prevOwners[i] = t.owner;
  });
}

function glyph(t, cx, cy) {
  const y = cy - 12;
  const gold = '#ffe6a8';
  if (t.type === 'capital') return `<path d="M${cx - 7},${y + 3} l0,-5 3,3 4,-5 4,5 3,-3 0,5z" fill="${gold}" opacity=".95"/>`;
  if (t.type === 'fort') return `<path d="M${cx},${y - 3} l4.5,4.5 -4.5,4.5 -4.5,-4.5z" fill="${gold}" opacity=".9"/>`;
  if (t.type === 'oasis') return `<path d="M${cx},${y - 3.5} c4,4.5 4,7 0,8 -4,-1 -4,-3.5 0,-8z" fill="#7ee7ff" opacity=".9"/>`;
  if (t.type === 'center') return `<path d="M${cx},${y - 4} l1.6,3.4 3.7,.5 -2.7,2.6 .7,3.7 -3.3,-1.8 -3.3,1.8 .7,-3.7 -2.7,-2.6 3.7,-.5z" fill="${gold}"/>`;
  return '';
}

/* ── actions ── */
const ACTS = [
  { k: 'expand', icon: '<path d="M12 19V5M5 12l7-7 7 7"/>' },
  { k: 'attack', icon: '<path d="M4 20l7-7M14 4l6 0 0 6M20 4l-8 8M9 15l-4 4"/>' },
  { k: 'defend', icon: '<path d="M12 3l7 3v6c0 5-3.5 7.5-7 9-3.5-1.5-7-4-7-9V6z"/>' },
  { k: 'move', icon: '<path d="M4 12h16M14 6l6 6-6 6"/>' },
  { k: 'special', icon: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>' },
];
const COST = { expand: 1, attack: 2, defend: 1, move: 1, special: 2 };
const ACTNAME = { expand: 'actExpand', attack: 'actAttack', defend: 'actDefend', move: 'actMove', special: 'actSpecial' };

function renderActions() {
  const me = V.me;
  const myTurn = V.phase === 'playing' && V.turnIndex === me?.index;
  const t = sel != null && V.tiles ? V.tiles[sel] : null;
  const mine = t && t.owner === me?.index;
  const wrap = $('#actions');
  wrap.innerHTML = ACTS.map((a) => {
    let dis = true;
    if (myTurn && mine) {
      if (a.k === 'defend') dis = t.defense >= (t.type === 'center' ? 3 : 2) || me.energy < 1;
      else if (a.k === 'special') dis = me.specialUsed || me.energy < 2;
      else dis = !targetList(a.k, sel).length || me.energy < COST[a.k];
    }
    return `<button class="act${mode === a.k ? ' on' : ''}" data-act="${a.k}" ${dis ? 'disabled' : ''}>
      <svg viewBox="0 0 24 24">${a.icon}</svg>
      <span>${T(ACTNAME[a.k])}</span><span class="cost">${COST[a.k]}</span></button>`;
  }).join('');
  wrap.querySelectorAll('.act').forEach((b) => b.addEventListener('click', () => chooseAction(b.dataset.act)));
}

function targetList(kind, src) {
  if (!V || !V.tiles || src == null || !V.mapMeta) return [];
  const nb = V.mapMeta.neighbors[src] || [];
  const me = V.me?.index;
  if (kind === 'expand') return nb.filter((i) => V.tiles[i].owner === null);
  if (kind === 'attack') return nb.filter((i) => V.tiles[i].owner !== null && V.tiles[i].owner !== me);
  if (kind === 'move') return nb.filter((i) => V.tiles[i].owner === me);
  return [];
}

function chooseAction(kind) {
  const me = V.me;
  if (!me || V.turnIndex !== me.index) return;
  const t = V.tiles[sel];
  if (!t || t.owner !== me.index) return;
  if (kind === 'defend' || kind === 'special') {
    sendAction({ type: kind, source: sel });
    return;
  }
  mode = kind; pending = null;
  blip('tap');
  render();
}

async function sendAction(action) {
  const out = await api('action', { code, token, seq: ++seq, action });
  if (out.ok) {
    blip(action.type === 'attack' ? 'good' : 'tap');
    mode = null; pending = null; sel = null;
    applyState(out.state);
  } else {
    blip('bad');
    toast(T(ERRKEY[out.error] || 'eGeneric'));
    if (out.state) applyState(out.state);
    mode = null; pending = null;
    render();
  }
}

function onTile(i) {
  if (!V || V.phase !== 'playing') return;
  const me = V.me;
  if (pending) return;
  if (mode && sel != null) {
    const valid = targetList(mode, sel);
    if (!valid.includes(i)) {
      const t = V.tiles[i];
      if (t.owner === me.index) { sel = i; mode = null; blip('tap'); render(); return; }
      toast(T('eNotAdjacent'));
      return;
    }
    const src = V.tiles[sel];
    if (mode === 'expand') {
      const from = sel;
      mode = null;
      sendAction({ type: 'expand', source: from, target: i });
      return;
    }
    pending = { kind: mode, src: sel, dst: i, units: src.strength };
    mode = null;
    blip('tap');
    render();
    return;
  }
  sel = i;
  mode = null;
  blip('tap');
  render();
}

function renderPanel() {
  const p = $('#panel');
  const me = V.me;
  const myTurn = V.phase === 'playing' && V.turnIndex === me?.index;
  if (pending) {
    const src = V.tiles[pending.src], dst = V.tiles[pending.dst];
    const max = Math.max(1, src.strength);
    pending.units = Math.max(1, Math.min(pending.units, max));
    let extra = '';
    if (pending.kind === 'attack') {
      const dmg = Math.max(0, pending.units - dst.defense);
      const cap = dmg >= dst.strength;
      extra = `<div class="outcome ${cap ? 'win' : 'lose'}">${cap ? T('willCapture') : T('willRepel')}
        <div style="font-weight:600;opacity:.85;margin-top:2px">${T('send')} ${pending.units} · ${T('theirDefense')} ${dst.strength}+${dst.defense}</div></div>`;
    } else {
      extra = `<div class="outcome win">${T('moveUnits', { n: pending.units })}</div>`;
    }
    p.innerHTML = `<h3>${T(ACTNAME[pending.kind])} · ${nameOf(dst.owner ?? me.index)}</h3>
      <div class="stepper"><button data-step="-1">−</button><div class="val">${pending.units}</div><button data-step="1">+</button></div>
      ${extra}
      <div class="panelrow"><button class="btn" data-x="cancel">${T('cancel')}</button>
      <button class="btn primary" data-x="go">${T('confirm')}</button></div>`;
    p.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
      pending.units = Math.max(1, Math.min(max, pending.units + Number(b.dataset.step)));
      blip('tap');
      renderPanel();
    }));
    p.querySelector('[data-x="cancel"]').addEventListener('click', () => { pending = null; render(); });
    p.querySelector('[data-x="go"]').addEventListener('click', () => {
      sendAction({ type: pending.kind, source: pending.src, target: pending.dst, units: pending.units });
    });
    return;
  }

  if (sel == null) {
    p.innerHTML = `<h3>${myTurn ? T('yourTurn') : T('selectTile')}</h3>
      <div class="meta">${myTurn ? T('yourTurnHint') : T('theirTurn', { name: nameOf(V.turnIndex) })}</div>
      ${myTurn ? `<div class="panelrow"><button class="btn" data-x="end">${T('endTurn')}</button></div>` : ''}`;
  } else {
    const t = V.tiles[sel];
    const owner = t.owner === null ? T('tileNeutral') : `${nameOf(t.owner)} · ${T(t.type === 'plain' ? 'tilePlain' : 'tile' + t.type[0].toUpperCase() + t.type.slice(1))}`;
    const yieldOf = { plain: 1, capital: 2, fort: 3, oasis: 1, center: 5 }[t.type] || 1;
    p.innerHTML = `<h3 style="color:${t.owner !== null ? HEXC[V.players[t.owner].color] : '#cdd6ea'}">${owner}</h3>
      <div class="meta">${T('strength')} ${t.strength} · ${T('defense')} ${t.defense} · ${T('income')} +${yieldOf}</div>
      ${mode ? `<div class="meta" style="color:#ffe6a8;margin-top:6px">${T('chooseTarget', { act: T(ACTNAME[mode]) })}</div>` : ''}
      <div class="panelrow">
        ${mode ? `<button class="btn" data-x="cancelmode">${T('cancel')}</button>` : ''}
        ${myTurn && t.owner === me.index ? `<button class="btn" data-x="end">${T('endTurn')}</button>` : ''}
      </div>`;
  }
  const end = p.querySelector('[data-x="end"]');
  if (end) end.addEventListener('click', async () => {
    const out = await api('endturn', { code, token });
    if (out.ok) { blip('tap'); sel = null; mode = null; applyState(out.state); }
    else toast(T(ERRKEY[out.error] || 'eGeneric'));
  });
  const cm = p.querySelector('[data-x="cancelmode"]');
  if (cm) cm.addEventListener('click', () => { mode = null; render(); });
}

function tickClock() {
  if (!V || V.phase !== 'playing') { return; }
  const ms = V.turnEndsAt - (Date.now() + offset);
  const secs = Math.max(0, Math.ceil(ms / 1000));
  const total = V.turnSeconds * 1000;
  const frac = Math.max(0, Math.min(1, ms / total));
  const ring = $('#ring');
  const C = 2 * Math.PI * 18;
  ring.style.strokeDasharray = C;
  ring.style.strokeDashoffset = C * (1 - frac);
  ring.style.stroke = frac < 0.25 ? '#ff5f78' : '#f5c24b';
  $('#timernum').textContent = secs;
}

/* ── my record ── */
let recordFrom = 'home';
let recordData = null;

async function openRecord(from) {
  recordFrom = from || 'home';
  if (recordFrom === 'result') $('#s-result').classList.add('hidden');
  show('s-record');
  $('#record-stats').innerHTML = '';
  $('#record-history').innerHTML = '<div class="emptyrec">…</div>';
  const out = await api('me', { pid: pid() });
  recordData = out && out.ok ? out.record : null;
  renderRecord();
}

function closeRecord() {
  if (recordFrom === 'result' && V && V.phase === 'ended') {
    show('s-game');
    $('#s-result').classList.remove('hidden');
    renderResult();
  } else {
    show('s-home');
  }
}

function renderRecord() {
  const r = recordData || { matches: 0, wins: 0, history: [] };
  const rate = r.matches ? Math.round((r.wins / r.matches) * 100) : 0;
  $('#record-stats').innerHTML =
    '<div class="stat"><b>' + (r.matches || 0) + '</b><span>' + T('matches') + '</span></div>' +
    '<div class="stat"><b>' + (r.wins || 0) + '</b><span>' + T('wins') + '</span></div>' +
    '<div class="stat"><b>' + rate + '%</b><span>' + T('winRate') + '</span></div>';
  const hist = r.history || [];
  if (!hist.length) {
    $('#record-history').innerHTML = '<div class="emptyrec">' + T('noMatches') + '</div>';
    return;
  }
  // Latin digits even in Arabic: the board, the scores and the dates read the
  // same way then, which is how he asked for numbers elsewhere.
  const loc = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  $('#record-history').innerHTML = hist.map((h) => {
    const d = new Date(h.at);
    const when = d.toLocaleDateString(loc, { day: 'numeric', month: 'short' }) + ' · '
      + d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
    const won = h.rank === 1;
    return '<div class="hrow' + (won ? ' first' : '') + '">'
      + '<span class="place">' + h.rank + '</span>'
      + '<div class="hmain">'
      + '<div class="htop">' + (won ? T('youWon') : esc(T('wonBy', { name: h.winnerName || '—' }))) + '</div>'
      + '<div class="hsub">' + when + ' · ' + esc(T('placeOf', { a: h.rank, b: h.players })) + ' · ' + esc(h.code || '') + '</div>'
      + '</div><span class="hinf">' + h.influence + '</span></div>';
  }).join('');
}

/* ── result ── */
function renderResult() {
  const overlay = $('#s-result');
  if (V.phase !== 'ended') { overlay.classList.add('hidden'); return; }
  const ranked = [...V.players].sort((a, b) => b.influence - a.influence || b.regions - a.regions);
  const winner = V.players[V.winner];
  $('#result-head').innerHTML = `<div class="crown"><svg viewBox="0 0 48 32" width="52" height="34" aria-hidden="true"><path d="M4 26h40l-2-16-10 7-6-12-6 12-10-7z" fill="#f5c24b"/><rect x="6" y="27" width="36" height="3" rx="1.5" fill="#e08b2c"/></svg></div>
    <h2 class="win">${T('winner', { name: esc(winner.name) })}</h2>
    <div class="meta" style="color:#93a0bd;font-size:.85rem">${T('finalStandings')}</div>`;
  $('#result-list').innerHTML = ranked.map((p, i) => `<div class="rrow${i === 0 ? ' first' : ''}" style="color:${HEXC[p.color]}">
      <span class="pos">${i + 1}</span><span class="dot"></span>
      <span class="nm" style="color:#eef3ff">${esc(p.name)}${p.index === V.me?.index ? ' · ' + T('you') : ''}</span>
      <span class="inf">${p.influence}</span>
      <span style="color:#93a0bd;font-size:.8rem">${p.regions}</span></div>`).join('');
  const isHost = V.me?.index === V.hostIndex;
  $('#btn-rematch').textContent = T('rematch');
  $('#btn-rematch').disabled = !isHost;
  $('#btn-share2').textContent = T('shareResult');
  $('#result-hint').textContent = T('savedNote');
  overlay.classList.remove('hidden');
  if (!renderResult._shown) { blip('win'); renderResult._shown = true; }
}

/* ── wiring ── */
function inviteText() {
  return T('invite', { code }) + ' — ' + location.origin + '/?r=' + code;
}
async function shareInvite() {
  const text = inviteText();
  if (navigator.share) {
    try { await navigator.share({ title: 'DOMINION', text }); return; } catch (e) { /* cancelled */ }
  }
  try { await navigator.clipboard.writeText(text); toast(T('copied')); } catch (e) { toast(text); }
}

function init() {
  $('#name').value = localStorage.getItem('dom:name') || '';
  buildColors();
  applyLang();

  $('#btn-create').addEventListener('click', doCreate);
  $('#btn-join').addEventListener('click', doJoin);
  $('#code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('#btn-lang').addEventListener('click', () => { lang = lang === 'ar' ? 'en' : 'ar'; applyLang(); });
  $('#btn-record').addEventListener('click', () => openRecord('home'));
  $('#btn-record2').addEventListener('click', () => openRecord('result'));
  $('#btn-record-back').addEventListener('click', closeRecord);
  $('#btn-howto').addEventListener('click', () => $('#s-howto').classList.remove('hidden'));
  $('#btn-help2').addEventListener('click', () => $('#s-howto').classList.remove('hidden'));
  $('#btn-sound').addEventListener('click', () => {
    soundOn = !soundOn;
    $('#btn-sound').classList.toggle('off', !soundOn);
    if (soundOn) blip('tap');
  });
  $('#btn-howto-close').addEventListener('click', () => $('#s-howto').classList.add('hidden'));
  $('#btn-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); toast(T('copied')); } catch (e) { toast(code); }
  });
  $('#btn-share').addEventListener('click', shareInvite);
  $('#btn-leave').addEventListener('click', async () => {
    if (!code || !token) return leaveMatch();
    await api('leave', { code, token });
    leaveMatch();
  });
  $('#btn-share2').addEventListener('click', shareInvite);
  $('#btn-ready').addEventListener('click', async () => {
    const me = V.players[V.me.index];
    const out = await api('ready', { code, token, ready: !me.ready });
    if (out.ok) applyState(out.state); else toast(T(ERRKEY[out.error] || 'eGeneric'));
  });
  $('#btn-start').addEventListener('click', async () => {
    const out = await api('start', { code, token });
    if (out.ok) { applyState(out.state); if (!localStorage.getItem('dom:seenHowto')) { $('#s-howto').classList.remove('hidden'); localStorage.setItem('dom:seenHowto', '1'); } }
    else toast(T(ERRKEY[out.error] || 'eGeneric'));
  });
  $('#btn-rematch').addEventListener('click', async () => {
    const out = await api('rematch', { code, token });
    if (out.ok) { renderResult._shown = false; prevOwners = {}; mapNodes = null; applyState(out.state); }
    else toast(T(ERRKEY[out.error] || 'eGeneric'));
  });

  const params = new URLSearchParams(location.search);
  const room = params.get('r');
  if (room) $('#code').value = room.toUpperCase();

  const saved = localStorage.getItem('dom:match');
  if (saved) {
    try {
      const m = JSON.parse(saved);
      code = m.code; token = m.token;
      startPolling();
      poll();
    } catch (e) { localStorage.removeItem('dom:match'); }
  }

  if (location.protocol === 'https:') {
    fetch('/api/health', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
      .then((r) => r.json())
      .then((h) => { if (h && h.ok && h.store !== 'redis') { const el = $('#foot-note'); if (el) el.textContent = T('no_store'); } })
      .catch(() => {});
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// test hook: lets the verification script read what the UI is showing
window.__dom = { get view() { return V; }, get sel() { return sel; }, get mode() { return mode; }, get pending() { return pending; } };

document.addEventListener('DOMContentLoaded', init);
