// 타일에 새겨진 용이 살아 움직임: 이긴 용은 몸을 말았다가 불을 뿜고, 진 용은 뼈로 굳어 가루 산이 됨
// 타일 안쪽 좌표는 100 x 130. 용 그림(175 x 200)을 바라보는 쪽에 맞춰 놓음: U 위, D 아래, L 왼쪽, R 오른쪽
const POSE = {
  U:[0, .445, .445, 0, 5.5, 21], D:[0, -.445, .445, 0, 5.5, 109],
  L:[.475, 0, 0, .475, 9, 18], R:[-.475, 0, 0, .475, 91, 18]
};
const LOOK = {U:[0,-1], D:[0,1], L:[-1,0], R:[1,0]};
const at4 = (m, x, y) => [m[0]*x + m[2]*y + m[4], m[1]*x + m[3]*y + m[5]];
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3 - 2*x);
const back3 = x => { x = Math.max(0, Math.min(1, x)); return 1 + 2.4*Math.pow(x - 1, 3) + 1.4*Math.pow(x - 1, 2); };   // 살짝 지나쳤다 돌아옴
const mix = (a, b, k) => a + (b - a)*k;
const rng = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; });
// 부드러운 잡음
const NO = (() => { const r = rng(3), a = Array.from({length:4096}, r); return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u*u*(3 - 2*u), t = v*v*(3 - 2*v), q = (i, j) => a[((i & 63) + (j & 63)*64)]; return (q(i, j)*(1 - s) + q(i+1, j)*s)*(1 - t) + (q(i, j+1)*(1 - s) + q(i+1, j+1)*s)*t; }; })();

// ---- 용의 뼈대. 그림의 점마다 가까운 마디를 찾아 묶어 두고, 마디를 움직여 몸 전체를 휘게 함
const SPINE = [[20,70],[33,66],[46,63],[58,60],[70,50],[82,40],[96,32],[112,29],[128,30],[142,36],[152,47],[157,60],[154,72],[144,80],[130,85],[112,88],[94,92],[76,95],[58,99],[44,105],[33,115],[25,128],[24,142],[32,153],[46,160],[62,161],[77,154],[89,143],[99,130],[110,120],[123,114],[137,115],[147,122],[150,133],[144,142],[130,146],[115,150],[100,156],[90,165],[88,177],[96,186],[108,188],[120,182],[127,172],[131,166]];
const NORM = SPINE.map((p, i) => { const a = SPINE[Math.max(0, i-1)], b = SPINE[Math.min(SPINE.length-1, i+1)], l = Math.hypot(b[0]-a[0], b[1]-a[1]); return [-(b[1]-a[1])/l, (b[0]-a[0])/l]; });
const RIG = (() => {
  const cmd = [], xs = [], ys = [], sub = [], raw = document.querySelector('#dragon path').getAttribute('d'), re = /([MLCZ])([^MLCZ]*)/g;
  let m, k = -1;
  while((m = re.exec(raw))){
    if(m[1] === 'M') k++;
    cmd.push(m[1]); const v = (m[2].match(/-?[\d.]+/g) || []).map(Number);
    for(let i = 0; i < v.length; i += 2){ xs.push(v[i]); ys.push(v[i+1]); sub.push(k); }
  }
  // 머리가 들어 있는 조각
  let best = 1e9, headSub = 0; xs.forEach((x, i) => { const d = Math.hypot(x - 10, ys[i] - 73); if(d < best){ best = d; headSub = sub[i]; } });
  const pts = xs.map((x, i) => {
    const y = ys[i], own = sub[i] === headSub, horn = x < 68 && y < 60, w = [];
    let sum = 0;
    SPINE.forEach((q, n) => { if(own && n > 15) return; const d2 = (x-q[0])**2 + (y-q[1])**2, e = Math.exp(-d2/300); if(e > .004){ w.push([n, e]); sum += e; } });
    if(!w.length){ let b = 0, bd = 1e9; SPINE.forEach((q, n) => { const d = Math.hypot(x-q[0], y-q[1]); if(d < bd){ bd = d; b = n; } }); w.push([b, 1]); sum = 1; }
    w.forEach(e => e[1] /= sum);
    const head = own || horn;
    const tuck = own && x < 54, tx = tuck ? 54 + (x - 54)*.05 : x, ty = tuck ? 63 + Math.max(-7, Math.min(7.5, y - 63))*.9 : y;
    return {x:tx, y:ty, w, rot:head ? 1 - ease((x - 44)/24) : 0, mov:head ? 1 - ease((x - 40)/62) : 0};
  });
  return {cmd, pts};
})();
// 머리: 목에 붙는 점을 중심으로 돌고, 아래턱과 수염은 따로 움직임
const PIVOT = [57, 63], HINGE = [47, 66];
const HEAD = {
  top:'M63 71C67 66 73 64 81 66C75 60 70 57 66 56C72 51 80 50 88 52C80 44 70 41 62 43C65 35 73 28 86 25C70 21 56 27 49 39C46 34 41 30 33 29C37 33 39 37 39 41C32 42 27 46 22 50C18 47 13 45 7 46C10 48 10 50 9 52C3 52 -1 57 0 62C1 66 4 67 7 66L9 73L13 66C18 66.5 22 66 26 65L28.5 71L32 64.5C38 64 43 66 47 70C52 75 58 75 63 71Z',
  eye:'M28 52.5C32 47.5 39 45.8 46 47.5C43 53.5 35 56.5 28 52.5Z', lid:'M26 51C31 45 39 42.5 48 44.5',
  nose:'M5 56.5C7 54.2 10.5 54.6 12 57C9.8 58.6 7 58.6 5 56.5Z', cheek:'M50 61C55 59 58 54 57.5 48M44 60C40 61.5 35 61 31 59',
  jaw:'M52 60C57 67 56 76 50 80C50 86 52 92 57 97C48 95 42 89 40 82.5C37 87 37 92 39 98C31 94 28 87 28.5 80C25 83 23 87 23 91C18 87 17 82 18 78C12 77.5 7 75.5 3 71.5L6 69L9.5 63.5L12 71C17 72.5 21 72.3 24 71.5L26.5 66L29.5 71C37 71.5 45 69 52 60Z'
};
const HP = {}; for(const k in HEAD) HP[k] = new Path2D(HEAD[k]);
// wave 몸의 물결 크기, ph 물결 위상, ang 머리 각도(+ 들기), fx 머리 앞뒤(- 앞으로), jaw 입 벌림, coil 몸을 움츠림, hair 나부낌, big 머리 크기, lidk 눈 찌푸림
const REST0 = {wave:0, ph:0, ang:0, fx:0, jaw:0, coil:0, hair:0, big:1, hop:0, tilt:0, turn:1, fat:1, zoom:1};
const headMat = s => { const c = Math.cos(s.ang)*s.big, n = Math.sin(s.ang)*s.big, y = Math.abs(s.fx)*.06; return [c, n, -n, c, PIVOT[0] + s.fx - PIVOT[0]*c + PIVOT[1]*n, PIVOT[1] + y - PIVOT[0]*n - PIVOT[1]*c]; };
const spin = (o, a) => { const c = Math.cos(a), n = Math.sin(a); return [c, n, -n, c, o[0] - o[0]*c + o[1]*n, o[1] - o[0]*n - o[1]*c]; };
const headPt = (x, y, s) => at4(headMat(s), x, y);
function bend(s){
  const off = SPINE.map((p, i) => {
    const env = .2 + Math.min(1, i/9)*.8 + (i > 34 ? (i - 34)*.07 : 0), v = s.wave*env*Math.sin(i*.5 - s.ph);
    return [NORM[i][0]*v + (92 - p[0])*s.coil*.2*Math.min(1, i/5), NORM[i][1]*v + (104 - p[1])*s.coil*.15*Math.min(1, i/5)];
  }), o = [], c = Math.cos(s.ang), n = Math.sin(s.ang);
  for(const q of RIG.pts){
    let x = q.x, y = q.y, dx = 0, dy = 0;
    for(const [i, e] of q.w){ dx += off[i][0]*e; dy += off[i][1]*e; }
    if(q.rot > 0){ const a = x - PIVOT[0], b = y - PIVOT[1]; x = mix(x, PIVOT[0] + a*c - b*n, q.rot); y = mix(y, PIVOT[1] + a*n + b*c, q.rot); dx *= 1 - q.rot; dy *= 1 - q.rot; }
    o.push(x + s.fx*q.mov + dx, y + Math.abs(s.fx)*.06*q.mov + dy);
  }
  return o;
}
function bodyPath(s){
  const P = new Path2D(), o = bend(s); let i = 0;
  for(const c of RIG.cmd){
    if(c === 'M'){ P.moveTo(o[i], o[i+1]); i += 2; } else if(c === 'L'){ P.lineTo(o[i], o[i+1]); i += 2; }
    else if(c === 'C'){ P.bezierCurveTo(o[i], o[i+1], o[i+2], o[i+3], o[i+4], o[i+5]); i += 6; } else P.closePath();
  }
  return P;
}
function bodyText(){
  const o = bend(REST0).map(v => v.toFixed(1)); let i = 0;
  return RIG.cmd.map(c => { const n = {M:2, L:2, C:6, Z:0}[c], t = c + o.slice(i, i + n).join(' '); i += n; return t; }).join('');
}
// 끝으로 갈수록 가늘어지며 말리는 긴 수염
function whisker(x, y, a, turn, len, w, s, k){
  const l = [], r = [], N = 14, st = len/N;
  for(let i = 0; i <= N; i++){
    const f = i/N, W = w*(1 - f)*.5 + .18; l.push([x - Math.sin(a)*W, y + Math.cos(a)*W]); r.unshift([x + Math.sin(a)*W, y - Math.cos(a)*W]);
    a += turn/N*(.35 + 1.5*f*f) + s.hair*.018*Math.sin(s.ph*1.7 + k - i*.55)*(.3 + f); x += Math.cos(a)*st; y += Math.sin(a)*st;
  }
  return l.concat(r);
}
const WHISK = s => { const b = Math.min(1, s.hair/12)*Math.max(0, s.jaw); return [whisker(6, 62, mix(2.25, .95, b), mix(-2.7, -.5, b), 40, 3.2, s, 0), whisker(4, 53, mix(3.9, 5.2, b), mix(3.6, 1.1, b), 33, 2.8, s, 2)]; };
function drawDragon(g, look, s, ink, paper){
  const line = (P, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(P); };
  g.save();
  if(s.hop || s.tilt || s.turn !== 1 || s.fat !== 1 || s.zoom !== 1){ g.translate(50, 65 - s.hop); g.rotate(s.tilt); g.scale(s.turn*s.fat*s.zoom, (2 - s.fat)*s.zoom); g.translate(-50, -65); }
  g.transform(...POSE[look]); g.lineJoin = g.lineCap = 'round';
  g.fillStyle = ink; g.fill(bodyPath(s), 'evenodd');
  g.transform(...headMat(s));
  g.save(); g.transform(...spin(HINGE, -.78*s.jaw)); line(HP.jaw, 2.6, paper); g.fill(HP.jaw); g.restore();
  g.save(); g.transform(...spin(HINGE, .36*s.jaw)); line(HP.top, 2.6, paper); g.fillStyle = ink; g.fill(HP.top);
  g.fillStyle = paper; g.fill(HP.eye); g.fill(HP.nose); line(HP.cheek, 1.7, paper); line(HP.lid, 1.5, paper);
  g.fillStyle = ink; g.beginPath(); g.arc(36.5 - s.jaw, 50.6, 2.3, 0, 7); g.fill();
  for(const w of WHISK(s)){ g.beginPath(); w.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fill(); }
  g.restore(); g.restore();
}

// ---- 가루 산: 밑변 가운데(50, 130)를 기준으로 커짐
const HILL = (() => {
  const bump = (u, c, w) => Math.exp(-Math.pow((u - c)/w, 2)), prof = u => Math.max(0, (.74*bump(u, -.1, .3) + .3*bump(u, .34, .24) + .17*bump(u, -.52, .2) + .2*(1 - Math.abs(u)))*Math.min(1, (1 - Math.abs(u))*5) + .035*(NO(u*13 + 30, 2) - .5)*(1 - u*u)), W = 47, T = 56;
  let d = 'M5 0', r = '', shade = '';
  for(let i = 0; i <= 90; i++){ const u = -1 + i/45; d += `${i ? 'L' : 'M'}${(u*W).toFixed(1)} ${(-prof(u)*T).toFixed(1)}`; }
  d = d.replace('M5 0', '') + 'Z';
  // 해가 안 드는 오른쪽 비탈: 능선에서 톱니처럼 내려옴
  shade = `M${(-.1*W).toFixed(1)} ${(-prof(-.1)*T).toFixed(1)}`;
  for(let i = 1; i <= 45; i++){ const u = -.1 + i/45*1.1; shade += `L${(u*W).toFixed(1)} ${(-prof(u)*T).toFixed(1)}`; }
  for(const [u, k] of [[.72,0],[.6,.06],[.66,.13],[.47,.17],[.5,.27],[.36,.33],[.3,.25],[.2,.18],[.14,.3],[.17,.42],[.05,.5],[.08,.62],[-.03,.7],[-.02,.8]]) shade += `L${(u*W).toFixed(1)} ${(-k*T).toFixed(1)}`;
  const a = rng(5); let dots = '';
  for(let n = 0; n < 150; n++){ const u = (a() + a() - 1)*.95, y = Math.pow(a(), 1.3)*prof(u)*T*.94, z = .5 + a()*.8; dots += `M${(u*W).toFixed(1)} ${(-y).toFixed(1)}h${z.toFixed(1)}v${(z*.8).toFixed(1)}h-${z.toFixed(1)}z`; }
  return {d, shade:shade + 'Z', dots, prof, W, T, P:[new Path2D(d), new Path2D(shade + 'Z'), new Path2D(dots)]};
})();
const BONE = {w:['#c9bb98', '#a89873', '#8a7b59'], b:['#eee6d2', '#c2b696', '#978a6b']};
function drawHill(g, q, tone){
  if(q <= 0) return; const k = Math.sqrt(q);
  g.save(); g.translate(50, 130); g.scale(k, k); [0, 1, 2].forEach(i => { g.fillStyle = tone[i]; g.fill(HILL.P[i]); }); g.restore();
}

document.querySelector('#art').innerHTML = `<defs><g id="hill"><path class="h0" d="${HILL.d}"/><path class="h1" d="${HILL.shade}"/><path class="h2" d="${HILL.dots}"/></g><g id="wyrm" stroke-linejoin="round" stroke-linecap="round" fill="currentColor"><path fill-rule="evenodd" d="${bodyText()}"/><path class="edge" d="${HEAD.jaw}"/><path d="${HEAD.jaw}"/><path class="edge" d="${HEAD.top}"/><path d="${HEAD.top}"/><path class="cut" d="${HEAD.eye}${HEAD.nose}"/><path class="nick" stroke-width="1.7" d="${HEAD.cheek}"/><path class="nick" stroke-width="1.5" d="${HEAD.lid}"/><circle cx="36.5" cy="50.6" r="2.3"/>${WHISK(REST0).map(w => `<path d="M${w.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L')}Z"/>`).join('')}</g>` + Object.keys(POSE).map(k => `<g id="look${k}" transform="matrix(${POSE[k]})"><use href="#wyrm"/></g>`).join('') + '</defs>';
const pic = x => `<svg class="pic" viewBox="0 0 100 130">${x}</svg>`;
const WHOLE = look => pic(`<use href="#look${look}"/>`);
const DUST = () => pic('<use href="#hill" x="50" y="130"/>');

let fireId = 0, grown = null;
const fireCv = document.createElement('canvas'); fireCv.id = 'fire'; document.body.appendChild(fireCv);
function fireStop(){
  fireId++; fireCv.style.display = 'none'; document.body.classList.remove('stir');
  if(grown){ grown.style.transform = grown.style.zIndex = ''; grown = null; }
  burnLen = 0;
  document.querySelectorAll('.burning').forEach(e => e.classList.remove('burning'));
}
function stage(){
  const dpr = Math.min(devicePixelRatio || 1, 2), g = fireCv.getContext('2d');
  fireCv.width = innerWidth*dpr; fireCv.height = innerHeight*dpr; fireCv.style.display = 'block';
  return [g, dpr, () => { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight); }];
}
// 타일 안쪽에만 그림. 타일이 커지거나 움직이면 따라감
function onTile(g, e, f){
  const r = e.getBoundingClientRect(), k = e.offsetWidth ? r.width/100 : 1;
  g.save(); g.translate(r.left, r.top); g.scale(k, k); g.beginPath(); g.rect(0, 0, 100, e.offsetHeight/e.offsetWidth*100); g.clip(); f(g); g.restore();
}
// 승리의 용춤. 네 박자마다 한 번씩 뒤로 돌고, 나머지 박자에는 좌우로 기울며 튀어오름. k: 춤의 세기
const BEAT = 430;
function dance(s, a, k){
  const b = a/BEAT, n = Math.floor(b), f = b - n, side = n % 2 ? 1 : -1, up = Math.sin(Math.PI*f), bar = (n % 4) + f;
  const spin = bar > 2.5 ? Math.cos(ease((bar - 2.5)/1.5)*Math.PI*2) : 1;
  const sway = side*Math.sin(Math.PI*f);
  return {...s, wave:mix(s.wave, 7, k), ph:mix(s.ph, a*.0146, k > 0 ? 1 : 0), hop:k*9*up, tilt:k*.15*sway, turn:mix(1, spin, k), fat:1 + k*(.05*Math.cos(Math.PI*2*f)) - k*.07,
    ang:mix(s.ang, .1 + .3*Math.sin(Math.PI*2*b/2 + .6), k), fx:mix(s.fx, 7 + 4*Math.cos(Math.PI*2*b), k), jaw:mix(s.jaw, Math.max(0, Math.sin(Math.PI*2*f - .5))*.6, k), coil:mix(s.coil, .22 - .2*up, k), hair:mix(s.hair, 9, k), big:mix(s.big, 1.05, k)};
}
// 라운드마다 추는 짧은 춤 네 가지. 라운드 번호로 정해서 두 기기에 같은 춤이 나옴
const STEPS = [
  // 덩실덩실: 크게 좌우로 기울며 어깨춤
  (b, f, side, up) => ({wave:5, hop:7*up, tilt:.3*side*Math.sin(Math.PI*f), ang:-.3*side*Math.sin(Math.PI*f) + .1, fx:8, jaw:.35*up, hair:8, fat:1 + .07*Math.cos(Math.PI*2*f), zoom:.9}),
  // 헤드뱅잉: 머리를 두 배 빠르게 흔듦
  (b, f) => { const h = Math.sin(Math.PI*4*b); return {wave:3, hop:2.5*Math.abs(h), ang:.16 + .62*h, fx:9 - 5*h, jaw:.75, hair:13, coil:.15 + .12*h, fat:1 - .04*h, zoom:.95}; },
  // 빙글빙글: 두 박자 돌고 두 박자 뽐냄
  (b, f, side, up) => { const c = Math.min(b, 3.999), r = c < 2 ? ease(c/2) : 1; return {wave:4, hop:c < 2 ? 0 : 6*up, tilt:r*Math.PI*2, ang:c < 2 ? .25 : .45, fx:8, jaw:c < 2 ? .2 : .9*up, hair:12, zoom:c < 2 ? .9 - .16*Math.sin(Math.PI*c/2) : .9}; },
  // 트위스트: 몸을 좌우로 빠르게 비틂
  (b, f) => { const h = Math.sin(Math.PI*4*b); return {wave:8, turn:.72 + .28*Math.cos(Math.PI*4*b), tilt:.13*h, hop:3*(1 - Math.cos(Math.PI*4*b)), ang:.15 - .2*h, fx:8, jaw:.3, hair:9, fat:1 + .05*h, zoom:.93}; }
];
function jig(s, a, k, kind){
  const b = a/BEAT, n = Math.floor(b), f = b - n, d = STEPS[kind % STEPS.length](b, f, n % 2 ? 1 : -1, Math.sin(Math.PI*f)), o = {...s, ph:mix(s.ph, a*.0135, k > 0 ? 1 : 0)};
  // 한 바퀴를 다 돈 각도는 제자리와 같으므로 섞지 않음
  for(const q in d) o[q] = q === 'tilt' && d.tilt > 6 ? 0 : mix(s[q], d[q], k);
  return o;
}
const inkOf = e => { const c = getComputedStyle(e); return [c.color, c.backgroundColor]; };

// 판정을 기다리는 동안: 낸 타일의 두 용이 깨어나 서로 노려봄
function stir(len){
  const id = ++fireId, [g, , wipe] = stage(), t0 = performance.now();
  document.body.classList.add('stir');
  (function frame(now){
    if(id !== fireId) return;
    const t = now - t0, k = Math.min(1, t/len), e = document.querySelectorAll('.slot .t:not(.hole)');
    wipe();
    e.forEach((el, i) => {
      const snap = Math.pow(Math.max(0, Math.sin(t*.0052 + i*2.4)), 6)*k, on = ease(t/500);
      const s = {...REST0, wave:on*mix(1.2, 4.6, k*k), ph:t*mix(.0028, .0062, k) + i*2, ang:on*(.1*Math.sin(t*.0021 + i*1.7) + .12*k), fx:on*(3*Math.sin(t*.0017 + i) + 4*k - 9*snap), jaw:.75*snap, hair:on*5};
      const [ink, paper] = inkOf(el); onTile(g, el, g => drawDragon(g, i ? 'U' : 'D', s, ink, paper));
    });
    if(t < len + 400) requestAnimationFrame(frame); else fireStop();
  })(t0);
}
// 불 소리: 잡음을 걸러서 만듦
function whoosh(vol, len, wait = 0){
  if(!ac || ac.state !== 'running' || document.hidden || muted) return;
  const n = Math.floor(ac.sampleRate*len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  let v = 0; for(let i = 0; i < n; i++){ v = .93*v + .07*(Math.random()*2 - 1); d[i] = v*2.6; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + wait;
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(2400, t + len*.3); f.frequency.linearRampToValueAtTime(260, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len*.18); g.gain.linearRampToValueAtTime(0, t + len);
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t);
}
// 튀어나오는 중이어도 원래 크기로 잼
function box(e){ const r = e.getBoundingClientRect(), width = e.offsetWidth, height = e.offsetHeight, left = (r.left + r.right - width)/2, top = (r.top + r.bottom - height)/2; return {width, height, left, top, right:left + width, bottom:top + height}; }
// getWin, getLose: 타일을 찾는 함수, look: 이긴 용이 보는 쪽, slow: 길이 배율, stay: 끝난 뒤에도 계속 숨 쉬게
function blaze(getWin, getLose, look, slow = 1, stay = false, kind = 0){
  const win = getWin(), lose = getLose();
  if(!win || !lose) return;
  fireStop();
  [win, lose].forEach(e => e.classList.contains('big') && e.classList.add('burning'));
  const id = fireId, W = box(win), L = box(lose), u = W.width/100, [g, dpr, wipe] = stage();
  const foe = {U:'D', D:'U', L:'R', R:'L'}[look], [ax, ay] = LOOK[look];
  const [inkW, paperW] = inkOf(win), [inkL, paperL] = inkOf(lose), tone = lose.classList.contains('b') ? BONE.b : BONE.w;
  const mp = at4(POSE[look], ...headPt(15, 69, {...REST0, fx:2, big:1.16})), mx = W.left + mp[0]*u, my = W.top + mp[1]*u;
  const far = ax ? Math.abs((ax > 0 ? L.right : L.left) - mx) : Math.abs((ay > 0 ? L.bottom : L.top) - my);
  // 차례: 웅크림 → 내지르며 불 → 진 용이 굳음 → 무너짐
  const IN = 430*slow, GO = IN + 130*slow, HIT = GO + 130*slow, FREEZE = HIT + 330*slow, OUT = GO + 820*slow, END = OUT + 330*slow, DANCE = OUT + 200*slow, REST = DANCE + BEAT*4, FIN = REST + 320*slow;
  let mouth = [mx, my], aim = Math.atan2(ay, ax), made = null;
  // 불길: 앞으로 흐르는 잡음을 잘라 세 단계 색으로만 칠함
  const hw = 62*u, sc = u > 1.3 ? 1 : 1.6, FW = Math.ceil((far + 8*u)*sc), FH = Math.ceil(hw*2*sc), fq = document.createElement('canvas'); fq.width = FW; fq.height = FH;
  const fo = fq.getContext('2d'), im = fo.createImageData(FW, FH), rgb = c => { const o = document.createElement('canvas').getContext('2d'); o.fillStyle = c; o.fillRect(0, 0, 1, 1); return o.getImageData(0, 0, 1, 1).data; };
  const C1 = rgb('#b92a17'), C2 = rgb('#ee6c1f'), C3 = rgb('#fbd678'), seed = Math.random()*40;
  function fire(a, b, clock){
    const D = im.data, q = 1/(sc*u), F = far/u, bu = b/u, au = a/u; D.fill(0);
    for(let i = 0; i < FW; i++){
      const x = i*q; if(x < au || x > bu) continue;
      const k = x/F, h = 2.4 + 60*Math.pow(k, 1.15), gate = Math.min(1, (bu - x)/(8 + 34*k))*Math.min(1, (x - au)/(3 + 30*au/F)), rough = .22 + 1.25*Math.min(1, k*1.7), sway = (NO(x*.018 - clock*.0022, 7) - .5)*22*k;
      for(let j = 0; j < FH; j++){
        const y = (j/sc - hw)/u - sway, e = 1 - Math.abs(y)/h; if(e <= 0) continue;
        const wy = y + (NO(x*.05 - clock*.005 + seed, y*.07) - .5)*34*Math.min(1, k*1.6);
        const n = .5 + 1.55*(NO(x*.036 - clock*.0088 + seed, wy*.085 + 20)*.66 + NO(x*.085 - clock*.0125, wy*.19 + seed)*.34 - .5);
        const v = Math.pow(e, .8)*gate*1.42 - Math.max(0, n)*rough; if(v <= 0) continue;
        const c = v > .56 ? C3 : v > .17 ? C2 : C1, o = (j*FW + i)*4;
        D[o] = c[0]; D[o+1] = c[1]; D[o+2] = c[2]; D[o+3] = Math.min(255, v*(u > 1.3 ? 9 : 7)*255);
      }
    }
    fo.putImageData(im, 0, 0);
    g.save(); g.translate(mouth[0], mouth[1]); g.rotate(aim); g.drawImage(fq, 0, -hw, FW/sc, FH/sc); g.restore();
  }

  const winner = t => {
    const a = t/slow, rear = back3(t/IN), dash = back3((t - IN)/(GO - IN)), done = ease((t - OUT)/(480*slow)), firing = t > GO && t < OUT ? 1 : 0;
    const live = 1 - ease((t - OUT - 200*slow)/(700*slow)), idle = stay ? 1 - live : 0;
    const s = {...REST0,
      wave:live*(4*ease(a/200) + 2*dash) + idle*2.6, ph:a*.0078,
      big:1 + .16*dash*(1 - done), ang:mix(mix(.55*rear, -.1, dash), 0, done) + firing*.035*Math.sin(a*.045) + idle*.05*Math.sin(a*.0016),
      fx:mix(mix(24*rear, 2, dash), 0, done) + firing*1.2*Math.sin(a*.06) + idle*1.6*Math.sin(a*.0019 + 1),
      jaw:mix(.18*rear, 1, ease((t - IN)/(90*slow)))*(1 - ease((t - OUT)/(200*slow))), coil:mix(rear, -.28, dash)*(1 - done), hair:live*mix(3, 11, dash) + idle*3};
    const k = ease((t - DANCE)/(260*slow))*(stay ? 1 : 1 - ease((t - REST)/(300*slow)));
    return k > 0 ? stay ? dance(s, (t - DANCE)/1.12, k) : jig(s, t - DANCE, k, kind) : s;
  };
  const loser = t => {                       // 움찔 물러났다가 불을 맞고 몸부림침
    const a = t/slow, fear = ease(t/IN), hit = ease((t - HIT)/(90*slow));
    return {...REST0, wave:2.5 + 2*fear + 5*hit, ph:a*mix(.006, .0135, hit), ang:mix(.16*fear, .62, hit) + hit*.12*Math.sin(a*.05), fx:mix(10*fear, 24, hit), jaw:mix(0, .9, hit), coil:mix(.25*fear, .8, hit), hair:mix(3, 13, hit)};
  };
  // 굳는 순간의 모습을 본떠 알갱이로 나눔
  function petrify(){
    const s = loser(FREEZE), R = Math.ceil(u*dpr*100)/100;
    const layer = (c, hole) => { const q = document.createElement('canvas'); q.width = Math.ceil(100*R); q.height = Math.ceil(130*R); const o = q.getContext('2d', {willReadFrequently:true}); o.scale(R, R); drawDragon(o, foe, s, c, hole); return o; };
    const A = layer(inkL, paperL), B = layer(tone[0], paperL), D = B.getImageData(0, 0, B.canvas.width, B.canvas.height).data, grains = [], step = Math.max(.82, 1.05/u);
    A.globalCompositeOperation = B.globalCompositeOperation = 'destination-out';
    for(let y = 0; y < 130; y += step) for(let x = 0; x < 100; x += step){
      if(D[(Math.min(B.canvas.height - 1, Math.floor(y*R))*B.canvas.width + Math.min(B.canvas.width - 1, Math.floor(x*R)))*4 + 3] < 20) continue;
      const d = ax ? (ax > 0 ? x : 100 - x)*1.3 : ay > 0 ? y : 130 - y, n = NO(x*.08, y*.08)*.7 + NO(x*.24 + 9, y*.24)*.3;
      grains.push({x, y, hot:FREEZE + (d*.9 + n*130 - 60)*slow, go:FREEZE + (170 + Math.max(0, 118 - y)*5.2 + (n - .5)*420 + Math.random()*90)*slow, c:Math.random() < .68 ? 0 : Math.random() < .75 ? 1 : 2, r:(.5 + Math.random()*.5)*(u > 1.3 ? .72 : 1)});
    }
    const byHot = grains.slice().sort((a, b) => a.hot - b.hot); grains.sort((a, b) => a.go - b.go);
    grains.forEach((p, i) => {
      const q = Math.sqrt((i + 1)/grains.length), v = (Math.random() + Math.random() - 1)*.72;
      p.tx = 50 + v*HILL.W*q; p.ty = 130 - HILL.prof(v)*HILL.T*q;
      if(p.ty < p.y) p.ty = Math.min(130, p.y + 3);
      p.len = (150 + Math.sqrt(p.ty - p.y)*44)*slow; p.end = p.go + p.len;
      p.sx = p.tx + Math.sign(v || 1)*(3 + Math.random()*7)*q; p.sy = 130 - HILL.prof((p.sx - 50)/(HILL.W*q))*HILL.T*q;   // 비탈을 타고 미끄러짐
    });
    return {A, B, byHot, grains, ih:0, ig:0, step, ends:grains.map(p => p.end).sort((a, b) => a - b), n:0};
  }
  const SLIDE = 170*slow, t0 = performance.now(), guess = Math.max(FIN, FREEZE + 2150*slow);
  let last = guess, full = guess;
  whoosh(slow > 1 ? .5 : .32, (END - GO + 200*slow)/1000, GO/1000);
  (function frame(now){
    if(id !== fireId) return;
    const t = now - t0, w = getWin(), l = getLose(); if(!w || !l){ fireStop(); return; }
    wipe();
    const s = winner(t);
    if(!stay){ const k = ease((t - DANCE)/(260*slow))*(1 - ease((t - REST)/(300*slow))); w.style.zIndex = k ? 3 : ''; w.style.transform = k ? `scale(${1 + .42*k})` : ''; grown = w; }
    if(stay || t < last) onTile(g, w, g => drawDragon(g, look, s, inkW, paperW));
    const wb = box(w), hp = at4(POSE[look], ...headPt(15, 69, s));
    mouth = [wb.left + hp[0]*u, wb.top + hp[1]*u];
    if(t < FREEZE) onTile(g, l, g => drawDragon(g, foe, loser(t), inkL, paperL));
    else {
      if(!made){ made = petrify(); full = made.ends[made.ends.length-1] + SLIDE; last = Math.max(full, FIN); }
      const m = made, z = m.step;
      for(; m.ih < m.byHot.length && m.byHot[m.ih].hot < t; m.ih++){ const p = m.byHot[m.ih]; m.A.fillRect(p.x - z*.6, p.y - z*.6, z*2.2, z*2.2); }
      for(; m.ig < m.grains.length && m.grains[m.ig].go < t; m.ig++){ const p = m.grains[m.ig]; m.B.fillRect(p.x - z*.6, p.y - z*.6, z*2.2, z*2.2); }
      if(m.ih === m.byHot.length) m.A.clearRect(-9, -9, 300, 300); if(m.ig === m.grains.length) m.B.clearRect(-9, -9, 300, 300);
      while(m.n < m.ends.length && m.ends[m.n] < t) m.n++;
      onTile(g, l, g => {
        g.drawImage(m.B.canvas, 0, 0, 100, 130); g.drawImage(m.A.canvas, 0, 0, 100, 130);
        drawHill(g, t >= full ? 1 : m.n/m.ends.length, tone);
        for(const c of [0, 1, 2]){
          g.fillStyle = tone[c]; g.beginPath();
          for(let i = 0; i < m.ig; i++){
            const p = m.grains[i]; if(p.c !== c || t > p.end + SLIDE) continue;
            let x, y; const f = (t - p.go)/p.len;
            if(f < 1){ x = mix(p.x, p.tx, f) + Math.sin(f*3.1)*(p.r - .8)*14; y = p.y + (p.ty - p.y)*f*f; }
            else { const h = 1 - Math.pow(1 - (t - p.end)/SLIDE, 2); x = mix(p.tx, p.sx, h); y = mix(p.ty, p.sy, h) - .5; }
            g.moveTo(x + p.r, y); g.arc(x, y, p.r, 0, 6.3);
          }
          g.fill();
        }
      });
    }
    if(t > GO && t < END){
aim = Math.atan2(ay || (L.top + L.height*.52 - mouth[1])/far*.5, ax || (L.left + L.width/2 - mouth[0])/far*.6);
      fire(far*1.05*ease((t - OUT)/(END - OUT)), (far + 7*u)*ease((t - GO)/(200*slow)), t/slow);
    }
    if(stay || t < last) requestAnimationFrame(frame); else fireStop();
  })(t0);
  return guess;
}
// 주소창이 접혔다 펴질 때는 이어서 하고, 화면을 돌리면 멈춤
let wide = innerWidth;
addEventListener('resize', () => { if(innerWidth !== wide){ wide = innerWidth; fireStop(); } else if(fireCv.style.display === 'block') stage(); });
