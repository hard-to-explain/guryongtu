// 단체전: 한 방에 여럿이 들어와 라운드마다 1대1
// rooms/번호 = 단체전 정보, rooms/번호-회차-라운드-자리 = 각 경기
const LIMIT = 40;
const U = (location.search.match(/[?&]u=(\w+)/) || [])[1] || '';   // 한 기기에서 여러 명을 띄워 볼 때만 씀
const ids = () => { try { return JSON.parse(localStorage.getItem('gr-ids' + U)) || {} } catch(e){ return {} } };
function keep(on){
  try {
    const m = ids(); m[lgCode] = pid;
    localStorage.setItem('gr-ids' + U, JSON.stringify(m));
    if(on) localStorage.setItem('gr-lg' + U, lgCode); else localStorage.removeItem('gr-lg' + U);
  } catch(e){}
}
const newId = () => 'p' + Math.random().toString(36).slice(2, 10);
const isHost = () => lg && lg.host === pid;
const nameOf = p => p && lg.players[p] ? lg.players[p].name : '';
const pairsOf = r => (lg.sched[r] || []).map(x => x.split(','));
const resOf = (r, i) => lg.results[r + '_' + i];
let tab = 0, viewR = null, lastR = null, lastG = null, party = false;

function fillLeague(v){
  if(!v) return null;
  ['players','sched','results','live','gone'].forEach(k => { v[k] = v[k] || {}; });
  v.order = v.order || []; v.round = v.round || 0; v.gid = v.gid || 1;
  return v;
}
function createLeague(){ return run(async alive => {
  const me = newId();
  for(let i = 0; i < 20; i++){
    const c = String(1000 + Math.floor(Math.random()*9000));
    const res = await db.ref('rooms/'+c).transaction(r => r === null ? {league:true, host:me, best:1, rounds:5, state:'lobby', gid:1} : undefined);
    if(!alive()) return;
    if(res.committed){ pid = me; openLeague(c); return; }
  }
  say('방을 만들지 못했습니다');
}); }
function joinLeague(c, v){
  v = fillLeague(v);
  const had = ids()[c];
  if(had && (v.players[had] || v.host === had)){ pid = had; openLeague(c); return; }
  askName(async name => {
    const cur = fillLeague((await db.ref('rooms/'+c).get()).val());
    if(!cur) return '없는 방입니다';
    const same = Object.keys(cur.players).find(p => cur.players[p].name === name);
    if(cur.state !== 'lobby'){
      // 기기를 바꾸거나 다시 들어온 사람은 같은 이름으로 이어서
      if(!same) return '이미 시작한 단체전입니다';
      if(!cur.gone[same] && !await new Promise(ok => dlg(esc(name) + ' 이름으로 이어서 할까요?', [['이어서 하기', () => ok(true)]], '취소', () => ok(false)))) return '';
      pid = same; openLeague(c); return null;
    }
    if(same) return '이미 있는 이름입니다';
    if(Object.keys(cur.players).length >= LIMIT) return '방이 꽉 찼습니다';
    pid = newId();
    await db.ref('rooms/'+c+'/players/'+pid).set({name, t:Date.now()});
    openLeague(c); return null;
  });
}
function askName(done){
  naming = done;
  app.className = 'menu';
  app.innerHTML = `<h1>단체전</h1><div class="row"><input id="nm" maxlength="8" placeholder="이름" autocomplete="off"></div>
    <div class="row"><button class="main" onclick="sendName()">입장</button><button onclick="naming=null;render()">취소</button></div>`;
  document.getElementById('nm').focus();
}
let sending = false;
async function sendName(){
  const n = document.getElementById('nm').value.trim().replace(/\s+/g, ' ').slice(0, 8);
  if(!n) return say('이름을 입력하세요');
  if(sending) return;
  sending = true;
  try {
    const f = naming, err = await f(n);
    if(err) say(err);
    if(err === null || err === undefined){ naming = null; render(); }
  } catch(e){ say('온라인 연결이 안 됩니다'); } finally { sending = false; }
}
function hostJoin(){
  askName(async name => {
    if(Object.keys(lg.players).some(p => lg.players[p].name === name)) return '이미 있는 이름입니다';
    await lgRef.child('players/'+pid).set({name, t:Date.now()});
    return null;
  });
}

let conn = null, gone = null;
function openLeague(c){
  lgCode = c; lgRef = db.ref('rooms/'+c); naming = null; keep(true);
  lastR = lastG = viewR = null; party = false;
  try { history.replaceState(null, '', location.pathname + (U ? '?u='+U : '')) } catch(e){}
  gone = lgRef.child('gone/'+pid); conn = db.ref('.info/connected');
  conn.on('value', s => { if(s.val() && gone){ gone.onDisconnect().set(true); gone.remove(); } });
  lgRef.on('value', s => {
    const v = fillLeague(s.val());
    if(!v || (!v.players[pid] && v.host !== pid)){ dropLeague(); return; }   // 없어졌거나 내보내짐
    const was = lg && lg.state;
    lg = v;
    if(lg.state === 'play'){
      const key = lg.gid + '/' + lg.round;
      if(lastR !== key){ lastR = key; viewR = lg.round; closeMatch(); enter(true); }
      else if(at){ const x = resOf(at.r, at.i); if(x && x.f && !(room && room.match)) closeMatch(); }
    } else if(at) closeMatch();
    if(lg.state === 'done' && was === 'play'){ party = true; closeMatch(); play('end-win'); setTimeout(() => { party = false; }, 7500); }
    if(!room) render();
  });
}
function dropLeague(){
  if(at) closeMatch();
  if(lgRef) lgRef.off(); if(conn) conn.off();
  if(gone) gone.onDisconnect().cancel();
  if(lgCode) keep(false);
  lg = lgRef = lgCode = pid = conn = gone = null;
  document.getElementById('vs').className = ''; closeDlg();
  render();
}
function leaveLeague(){ dlg('단체전에서 나갈까요?', [['나가기', quitLeague]]); }
function quitLeague(){
  if(lg.state === 'lobby'){
    if(isHost()) lgRef.remove(); else { const r = lgRef.child('players/'+pid), g = gone; dropLeague(); g.remove(); r.remove(); }
    return;
  }
  const g = gone; dropLeague(); g.set(true);
}

// 내 경기로 들어가기
function myMatch(){
  if(!lg || lg.state !== 'play') return null;
  const ps = pairsOf(lg.round), i = ps.findIndex(p => p.includes(pid));
  return i < 0 ? null : {r:lg.round, i, p:ps[i]};
}
async function enter(intro){
  const m = myMatch();
  if(!m || m.p.length < 2 || resOf(m.r, m.i)) return;
  const names = m.p.map(nameOf), s = m.p.indexOf(pid), gid = lg.gid, best = lg.best;
  const spot = at = {r:m.r, i:m.i, names};
  if(intro) versus(m.r, names, s);
  const mr = db.ref(`rooms/${lgCode}-${gid}-${m.r}-${m.i}`);
  await mr.transaction(r => {
    if(r !== null) return;
    const g = newGame(); g.joined = true; g.best = best; g.lead = g.first = Math.random() < .5 ? 0 : 1;
    return g;
  });
  if(at !== spot) return;
  seat = s; listen(mr);
}
function versus(r, names, s){
  const v = document.getElementById('vs');
  v.innerHTML = `<div class="r">${r}라운드</div><div class="n a s${s}">${esc(names[s])}</div><div class="v">대</div><div class="n z s${1-s}">${esc(names[1-s])}</div>`;
  v.className = 'show'; start('put');
  setTimeout(() => { v.className = ''; }, 2300);
}
// 공개된 라운드까지의 점수와 최종 결과를 단체전에 적음
function report(){
  if(!at || !room || !lgRef) return;
  const k = at.r + '_' + at.i;
  if(room.match){
    if(resOf(at.r, at.i)) return;
    const a = room.best === 1 ? room.score : room.wins;
    lgRef.child('results/'+k).set({w: a[0] > a[1] ? 0 : a[0] < a[1] ? 1 : -1, g:room.wins, s:room.sum});
  } else if(seat === 0){
    const n = p => room.history.slice(0, shown).filter(x => x.win === p).length;
    lgRef.child('live/'+k).set([n(0), n(1), room.wins[0], room.wins[1]]);
  }
}

// 대진: 참가자를 섞어 한 번씩 만나게 돌린 뒤 라운드 순서도 섞음
function schedule(list, count){
  const a = shuffle(list.slice());
  if(a.length % 2) a.push(null);
  const n = a.length, all = [];
  for(let r = 0; r < n-1; r++){
    const ps = [];
    for(let i = 0; i < n/2; i++) ps.push(shuffle([a[i], a[n-1-i]]));
    const byes = ps.filter(p => p.includes(null)).map(p => p.filter(x => x));
    all.push(shuffle(ps.filter(p => !p.includes(null))).concat(byes).map(p => p.join(',')));
    a.splice(1, 0, a.pop());
  }
  return shuffle(all).slice(0, count);
}
const maxRounds = n => n % 2 ? n : n - 1;
// 부전승과 기권은 라운드가 시작될 때 바로 처리
function autoResults(ps, r, players){
  const o = {};
  ps.forEach((x, i) => {
    const p = x.split(','), out = p.map(q => !!(players[q] && players[q].out));
    if(p.length === 1) o[`results/${r}_${i}`] = out[0] ? {w:-2, f:true} : {w:0, bye:true};
    else if(out[0] || out[1]) o[`results/${r}_${i}`] = {w: out[0] && out[1] ? -2 : out[0] ? 1 : 0, f:true};
  });
  return o;
}
function begin(){
  const list = Object.keys(lg.players);
  if(list.length < 2) return;
  const count = Math.min(lg.rounds, maxRounds(list.length)), sc = schedule(list, count), sched = {};
  sc.forEach((x, i) => { sched[i+1] = x; });
  lgRef.update({state:"play", round:1, total:count, order:list, sched, live:null, results:null})
    .then(() => lgRef.update(autoResults(sc[0], 1, lg.players)));
}
const doneCount = r => pairsOf(r).filter((p, i) => resOf(r, i)).length;
let moving = false;
async function nextRound(){
  if(moving || doneCount(lg.round) < pairsOf(lg.round).length) return;
  moving = true;
  try {
    const r = lg.round, n = pairsOf(r).length, base = `${lgCode}-${lg.gid}-${r}-`;
    if(r >= lg.total) await lgRef.update({state:'done'});
    else await lgRef.update(Object.assign({round:r+1}, autoResults(lg.sched[r+1], r+1, lg.players)));
    for(let i = 0; i < n; i++) db.ref('rooms/'+base+i).remove();   // 끝난 경기 정리
  } finally { moving = false; }
}
function resetLeague(){
  const keepP = {};
  Object.keys(lg.players).forEach(p => { keepP[p] = {name:lg.players[p].name, t:lg.players[p].t || 0}; });
  lgRef.update({state:'lobby', gid:lg.gid+1, round:0, sched:null, order:null, results:null, live:null, players:keepP});
}

// 순위: 승점(승 3, 무 1) → 라운드 득실 → 이긴 라운드 수
function standings(){
  const t = {};
  lg.order.forEach(p => { t[p] = {p, w:0, d:0, l:0, pt:0, f:0, a:0}; });
  for(let r = 1; r <= lg.round; r++) pairsOf(r).forEach((p, i) => {
    const x = resOf(r, i); if(!x || x.w === -2) return;
    p.forEach((q, k) => {
      const e = t[q]; if(!e) return;
      if(x.w === -1){ e.d++; e.pt++; } else if(x.w === k){ e.w++; e.pt += 3; } else e.l++;
      if(x.s){ e.f += x.s[k] || 0; e.a += x.s[1-k] || 0; }
    });
  });
  const cmp = (a, b) => b.pt - a.pt || (b.f-b.a) - (a.f-a.a) || b.f - a.f;
  const list = Object.values(t).sort((a, b) => cmp(a, b) || nameOf(a.p).localeCompare(nameOf(b.p), 'ko'));
  list.forEach((e, i) => { e.rank = i && !cmp(list[i-1], e) ? list[i-1].rank : i+1; });
  return list;
}

function closeDlg(){ const d = document.getElementById('dlg'); d.className = ''; d.innerHTML = ''; }
function dlg(title, btns, no = '취소', off){
  const d = document.getElementById('dlg');
  d.innerHTML = `<div class="box"><div>${title}</div>${btns.map((b, i) => `<button data-i="${i}">${b[0]}</button>`).join('')}<button data-i="-1">${no}</button></div>`;
  d.className = 'show';
  d.onclick = e => { const b = e.target.closest('button'); if(!b) return; closeDlg(); if(+b.dataset.i >= 0) btns[+b.dataset.i][1](); else if(off) off(); };
}
// 진행자: 멈춘 경기 판정, 결과 고치기
function judgeMatch(r, i){
  const p = pairsOf(r)[i];
  if(!isHost() || lg.state !== 'play' || p.length < 2) return;
  const set = w => () => lgRef.child(`results/${r}_${i}`).set({w, f:true});
  dlg('결과 정하기', [[esc(nameOf(p[0])) + ' 승', set(0)], ['무승부', set(-1)], [esc(nameOf(p[1])) + ' 승', set(1)]]);
}
function outPlayer(p){
  if(!isHost() || lg.state !== 'play') return;
  if(lg.players[p].out) return dlg(esc(nameOf(p)), [['기권 취소', () => lgRef.child('players/'+p+'/out').remove()]]);
  dlg(esc(nameOf(p)), [['기권 처리', () => {
    const up = {['players/'+p+'/out']:true};
    pairsOf(lg.round).forEach((q, i) => {
      if(q.includes(p) && !resOf(lg.round, i)){
        const other = q.find(x => x !== p);
        up[`results/${lg.round}_${i}`] = {w: !other || lg.players[other].out ? -2 : q.indexOf(other), f:true};
      }
    });
    lgRef.update(up);
  }]]);
}
function kick(p){ if(isHost()) dlg(esc(nameOf(p)), [['내보내기', () => lgRef.child('players/'+p).remove()]]); }
function step(d){ lgRef.child('rounds').set(Math.max(1, Math.min(LIMIT-1, lg.rounds + d))); }

function qr(){
  try {
    const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '?r=' + lgCode); q.make();
    return `<div class="qr">${q.createSvgTag({cellSize:4, margin:0, scalable:true})}</div>`;
  } catch(e){ return ''; }
}
function renderLobby(){
  const list = Object.keys(lg.players).sort((a, b) => (lg.players[a].t||0) - (lg.players[b].t||0)), n = list.length, host = isHost();
  const cls = p => lg.gone[p] ? 'off' : '';
  const top = Math.max(1, maxRounds(n));
  app.className = 'lg lobby';
  app.innerHTML = corner() + `<div class="label">방 번호</div><h1>${lgCode}</h1>${host ? qr() : ''}
    ${host ? `<div class="set"><span>방식</span><div class="step"><button class="${lg.best === 1 ? 'main' : ''}" style="width:auto;font-size:18px;padding:10px 16px" onclick="lgRef.child('best').set(1)">단판</button><button class="${lg.best === 3 ? 'main' : ''}" style="width:auto;font-size:18px;padding:10px 16px" onclick="lgRef.child('best').set(3)">3판 2선</button></div>
      <span>1인당 경기 수</span><div class="step"><button aria-label="줄이기" onclick="step(-1)">−</button><b>${lg.rounds}</b><button aria-label="늘리기" onclick="step(1)">+</button></div></div>
      ${n > 1 && lg.rounds > top ? `<div class="label">${n}명이면 최대 ${top}경기</div>` : ''}`
    : `<div class="label">${lg.best === 1 ? '단판' : '3판 2선'} · 1인당 ${n > 1 ? Math.min(lg.rounds, top) : lg.rounds}경기</div>`}
    <div class="label">참가자 ${n}명</div>
    <div class="chips">${list.map(p => host && p !== pid ? `<button class="${cls(p)}" onclick="kick('${p}')">${esc(nameOf(p))}</button>` : `<span class="${cls(p)} ${p === pid ? 'me' : ''}">${esc(nameOf(p))}</span>`).join('')}</div>`
    + (host ? `<div class="bar">${lg.players[pid] ? `<button onclick="lgRef.child('players/'+pid).remove()">진행만 하기</button>` : '<button onclick="hostJoin()">나도 참가</button>'}<button class="main" ${n < 2 ? 'disabled' : ''} onclick="begin()">시작</button></div>` : '<div class="bar"><span>시작 대기 중</span></div>');
}
function matchList(){
  const r = viewR || lg.round, host = isHost() && lg.state === 'play';
  let h = `<div class="rounds">${Array.from({length:lg.round}, (_, i) => `<button class="${i+1 === r ? 'main' : ''}" onclick="viewR=${i+1};render()">${i+1}R</button>`).join('')}</div>`;
  pairsOf(r).forEach((p, i) => {
    const x = resOf(r, i), l = lg.live[r + '_' + i], c = k => !x || x.w < 0 ? '' : x.w === k ? 'win' : 'lost';
    let mid = '';
    if(p.length === 1) mid = '부전승';
    else if(x) mid = x.f || !x.s ? (x.w === -1 ? '무승부' : x.w === -2 ? '취소' : '판정') : lg.best === 1 ? `${x.s[0]} : ${x.s[1]}` : `${x.g[0]} : ${x.g[1]}`;
    else mid = l ? `<span class="live">${lg.best === 3 ? `${l[2]} : ${l[3]} <small>(${l[0]}:${l[1]})</small>` : `${l[0]} : ${l[1]}`}</span>` : '<span class="live">경기 중</span>';
    h += `<div class="m ${p.includes(pid) ? 'me' : ''}" ${host && p.length > 1 ? `onclick="judgeMatch(${r},${i})"` : ''}><div class="${c(0)}">${esc(nameOf(p[0]))}</div><div class="mid">${mid}</div><div class="${c(1)}">${esc(nameOf(p[1]))}</div></div>`;
  });
  return h;
}
function rankTable(all, wide){
  const h = Math.ceil(all.length/2);
  return wide ? `<div class="two">${rankPart(all.slice(0, h))}${rankPart(all.slice(h))}</div>` : rankPart(all);
}
function rankPart(list){
  const host = isHost() && lg.state === 'play';
  return `<table class="rank"><thead><tr><th style="width:12%">순위</th><th class="nm">이름</th><th>승</th><th>무</th><th>패</th><th>득실</th><th>승점</th></tr></thead><tbody>${list.map(e => {
    const d = e.f - e.a, pl = lg.players[e.p] || {};
    return `<tr class="${e.p === pid ? 'mine2' : ''} ${lg.gone[e.p] || pl.out ? 'off' : ''}" ${host ? `onclick="outPlayer('${e.p}')"` : ''}><td>${e.rank}</td><td class="nm">${esc(nameOf(e.p))}${pl.out ? ' (기권)' : ''}</td><td>${e.w}</td><td>${e.d}</td><td>${e.l}</td><td>${d > 0 ? '+' : ''}${d}</td><td class="pt">${e.pt}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function podium(list){
  const c = [1, 0, 2].filter(i => list[i]);
  const bits = party ? `<div class="bitbox">${Array.from({length:44}, (_, i) => `<i style="left:${Math.random()*100}%;background:${['#ffc93c','#1f6fd1','#c92a35'][i%3]};--r:${300+Math.random()*600}deg;animation-delay:${Math.random()*2}s"></i>`).join('')}</div>` : '';
  if(party) party = false;
  return bits + `<div class="podium">${c.map(i => `<div class="p${i+1}"><div class="t w s${i%2}"><svg class="face"><use href="#win${i%2}"/></svg></div>${esc(nameOf(list[i].p))}<small>${list[i].rank}위 · ${list[i].pt}점</small></div>`).join('')}</div>`;
}
function renderLeague(){
  if(lg.state === 'lobby') return renderLobby();
  const list = standings(), n = list.length, done = lg.state === 'done';
  const all = pairsOf(lg.round).length, fin = doneCount(lg.round), m = myMatch();
  const open = m && m.p.length > 1 && !resOf(m.r, m.i);
  const old = document.querySelector('.rounds'), sx = old ? old.scrollLeft : 0, bits = document.querySelector('.bitbox');
  app.className = 'lg';
  const wide = innerWidth >= 1150 && n > 12, rows = wide ? Math.ceil(n/2) : n, my = list.find(e => e.p === pid);
  app.style.setProperty('--rh', innerWidth > 820 ? `clamp(26px, calc((100dvh - ${done ? 440 : 200}px)/${rows} - 4px), 50px)` : '42px');
  app.innerHTML = corner() + `<div class="top"><b>${done ? '최종 순위' : `${lg.round} / ${lg.total}라운드`}</b><span>${done ? `${lg.total}라운드` : `${fin} / ${all} 경기 끝남`}</span><span>${lg.best === 1 ? '단판' : '3판 2선'}</span>${my ? `<span>내 순위 ${my.rank}위</span>` : ''}</div>
    ${done ? podium(list) : ''}
    <div class="tabs"><button class="${tab === 0 ? 'main' : ''}" onclick="tab=0;render()">순위</button><button class="${tab === 1 ? 'main' : ''}" onclick="tab=1;render()">경기</button></div>
    <div class="cols t${tab} ${wide ? 'wide' : ''}"><div>${matchList()}</div><div>${rankTable(list, wide)}</div></div>`
    + (isHost() && done ? '<div class="bar"><button class="main" onclick="resetLeague()">새 단체전</button></div>'
      : open ? `<div class="bar"><button class="main" onclick="enter()">내 경기로</button></div>`
      : isHost() ? `<div class="bar"><button class="main" ${fin < all ? 'disabled' : ''} onclick="nextRound()">${lg.round < lg.total ? '다음 라운드' : '최종 결과'}</button></div>`
      : done ? '' : `<div class="bar"><span>${fin < all ? '다른 경기 진행 중' : '다음 라운드 대기 중'}</span></div>`);
  if(bits && done) app.prepend(bits);
  const now = document.querySelector('.rounds'); if(now) now.scrollLeft = sx || now.scrollWidth;
}

// 새로고침해도 이어서, QR로 들어오면 바로 입장
(function(){
  if(!db) return;
  const q = location.search.match(/[?&]r=(\d{4})/);
  if(q) return joinCode(q[1]);
  let c = null; try { c = localStorage.getItem('gr-lg' + U) } catch(e){}
  if(c && ids()[c]){ pid = ids()[c]; openLeague(c); }
})();

let rsT = null;
addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if(lg && !room) render(); }, 150); });
