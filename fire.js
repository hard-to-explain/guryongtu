// 이긴 용이 불을 뿜고, 진 용이 타서 뼛가루로 무너지는 연출
// 타일 안쪽 좌표는 100 x 130, 용 그림은 그 안에 DRAW 위치로 놓임
const FIRE = {outline:'#4a0f0c', red:'#d8321f', orange:'#f5871f', yellow:'#ffd64a'};
const DRAW = {x:6, y:14, s:.505};              // 용 그림(175 x 200)의 위치와 배율
const MOUTH = {x:DRAW.x + 11*DRAW.s, y:DRAW.y + 76*DRAW.s};

// 뼛가루 더미: 늘 같은 모양이 되게 정해진 난수를 씀
const rng = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; });
const pile = x => 31*Math.exp(-Math.pow((x - 47)/21, 2)) + 9*Math.exp(-Math.pow((x - 74)/10, 2)) + 2.5;
const ASH = (() => {
  const r = rng(7), a = [];
  while(a.length < 620){
    const x = 50 + (r() + r() + r() - 1.5)*58; if(x < 7 || x > 93) continue;
    const h = pile(x), k = Math.pow(r(), .8);
    a.push({x, y:121 - h*k, s:1.1 + r()*1.5, dark:r() < .2 + .55*(1 - k)});
  }
  return a.sort((p, q) => p.y - q.y);
})();
const dots = dark => ASH.filter(p => p.dark === dark).map(p => `M${(p.x - p.s/2).toFixed(1)} ${(p.y - p.s/2).toFixed(1)}h${p.s.toFixed(1)}v${p.s.toFixed(1)}h-${p.s.toFixed(1)}z`).join('');
// 더미에 박힌 뼛조각
const BITS = `<path d="M30 104C27 99 29 90 36 86C34 92 35 97 38 101Z"/><path d="M52 96l12-9c-1-3 2-5 4-3c1-3 5-2 4 1c3 0 3 4 0 4c1 3-2 4-4 2l-13 9Z"/><path d="M69 112c4-6 10-8 15-6c-5 1-8 4-10 8Z"/><path d="M43 112l3-8l4 7Z"/>`;
// 금색 망점
const HALF = (() => { let d = ''; for(let j = 0; j < 11; j++) for(let i = 0; i < 10; i++){ const r = 4.1*Math.pow(j/10, 1.1); if(r > .7) d += `M${6 + i*10 + (j % 2)*5 - r} ${50 + j*7.6}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2*r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 -${(2*r).toFixed(1)} 0`; } return d; })();

document.querySelector('#art').innerHTML = `<defs><path id="ash1" d="${dots(true)}"/><path id="ash2" d="${dots(false)}"/><path id="half" d="${HALF}"/><g id="bits">${BITS}</g>
  <use id="body" href="#dragon" x="${DRAW.x}" y="${DRAW.y}" width="${175*DRAW.s}" height="${200*DRAW.s}"/></defs>`;
const pic = (x, c) => `<svg class="pic ${c}" viewBox="0 0 100 130">${x}</svg>`;
const WON = flip => pic(`<g ${flip ? 'transform="translate(100 0) scale(-1 1)"' : ''}><use class="gold" href="#half"/><use class="gold" href="#body" x="4.5" y="4"/><use href="#body"/></g>`, 'won');
const DUST = flip => pic(`<use class="mark" href="#body" ${flip ? 'transform="translate(100 0) scale(-1 1)"' : ''}/><g class="ash"><use class="a1" href="#ash1"/><use class="a2" href="#ash2"/><use class="bits" href="#bits"/></g>`, 'dust');

let fireId = 0;
const fireCv = document.createElement('canvas'); fireCv.id = 'fire'; document.body.appendChild(fireCv);
function fireStop(){ fireId++; fireCv.style.display = 'none'; }
// 불 소리: 잡음을 걸러서 만듦
function whoosh(vol, len){
  if(!ac || ac.state !== 'running' || document.hidden || muted) return;
  const n = Math.floor(ac.sampleRate*len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  let v = 0; for(let i = 0; i < n; i++){ v = .93*v + .07*(Math.random()*2 - 1); d[i] = v*(2.6 + (Math.random() < .0012 ? 5 : 0)); }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(2600, t + len*.3); f.frequency.linearRampToValueAtTime(260, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len*.18); g.gain.linearRampToValueAtTime(0, t + len);
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
}
// win, lose: 타일. slow: 전체 길이 배율, face: 이긴 용이 보는 쪽 (-1 왼쪽, 1 오른쪽)
function blaze(win, lose, {slow = 1, face = -1, flipLose = false} = {}){
  if(!win || !lose) return;
  const id = ++fireId, W = win.getBoundingClientRect(), L = lose.getBoundingClientRect(), u = W.width/100, ul = L.width/100;
  const dpr = Math.min(devicePixelRatio || 1, 2), cv = fireCv, g = cv.getContext('2d');
  cv.width = innerWidth*dpr; cv.height = innerHeight*dpr; cv.style.display = 'block';
  const ink = getComputedStyle(lose).color, white = lose.classList.contains('w') || lose.classList.contains('big');
  const body = new Path2D(document.querySelector('#dragon path').getAttribute('d'));
  const A = white ? ['#6f6553', '#a2967d'] : ['#a0957d', '#e9dfc6'];
  // 입에서 상대 타일까지의 길
  const mx = W.left + (face < 0 ? MOUTH.x : 100 - MOUTH.x)*u, my = W.top + MOUTH.y*u;
  const tx = L.left + L.width/2, ty = L.top + L.height*.5, side = Math.abs(tx - mx) > Math.abs(ty - my);
  const cx = side ? (mx + tx)/2 : mx + face*12*u, cy = side ? my - 10*u : my + (ty - my)*.35;
  // 진 용을 가루로 쪼갬
  const q = document.createElement('canvas'), k = 2; q.width = 100*k; q.height = 130*k;
  const c = q.getContext('2d', {willReadFrequently:true});
  c.scale(k, k); if(flipLose){ c.translate(100, 0); c.scale(-1, 1); } c.translate(DRAW.x, DRAW.y); c.scale(DRAW.s, DRAW.s); c.fill(body, 'evenodd');
  const px = c.getImageData(0, 0, 100*k, 130*k).data, grains = [], step = ul > 1.3 ? 1.7 : 2.1;
  for(let y = 8; y < 126; y += step) for(let x = 3; x < 97; x += step)
    if(px[(Math.floor(y*k)*100*k + Math.floor(x*k))*4 + 3] > 100) grains.push({x, y});
  // 아래쪽 알갱이가 먼저 쌓이도록 짝을 지음
  const spots = ASH.slice().sort((a, b) => b.y - a.y);
  grains.sort((a, b) => b.y - a.y);
  const HIT = 420*slow, dx0 = side ? (mx < tx ? 0 : 100) : 50, dy0 = side ? 50 : my < ty ? 0 : 130;
  grains.forEach((p, i) => {
    const s = spots[Math.floor(i*spots.length/grains.length)];
    p.to = s; p.hot = HIT + Math.hypot(p.x - dx0, p.y - dy0)*3.1*slow + Math.random()*90*slow;
    p.go = p.hot + (150 + Math.random()*170)*slow; p.len = (260 + Math.sqrt(Math.max(4, s.y - p.y))*34 + Math.random()*120)*slow;
    p.w = (Math.random() - .5)*16; p.c = A[s.dark ? 0 : 1];
  });
  const last = Math.max(...grains.map(p => p.go + p.len)), EMIT = 860*slow, t0 = performance.now(), flames = [], smoke = [];
  let prev = t0, debt = 0;
  win.animate([{transform:'none'}, {transform:`translate(${side ? -face*5 : 0}px,${side ? 0 : ty > my ? -4 : 4}px) scale(1.05)`, offset:.18}, {transform:'scale(1.07)', offset:.6}, {transform:'none'}], {duration:EMIT + 250, easing:'ease-in-out'});
  setTimeout(() => { if(id === fireId) lose.animate([0, -2, 2, -2, 1.5, -1, 0].map(x => ({transform:`translateX(${x*Math.min(2, ul)}px)`})), {duration:420*slow}); }, HIT);
  whoosh(slow > 1 ? .5 : .32, (EMIT + 500)/1000);
  const drop = (x, y, r, a) => {          // 끝이 뾰족한 불꽃 하나
    const X = Math.cos(a), Y = Math.sin(a);
    g.moveTo(x + X*r*2.1, y + Y*r*2.1);
    g.quadraticCurveTo(x + X*r*.7 - Y*r, y + Y*r*.7 + X*r, x - Y*r, y + X*r);
    g.arc(x, y, r, a + Math.PI/2, a - Math.PI/2);
    g.quadraticCurveTo(x + X*r*.7 + Y*r, y + Y*r*.7 - X*r, x + X*r*2.1, y + Y*r*2.1);
  };
  (function frame(now){
    if(id !== fireId) return;
    const t = now - t0, dt = Math.min(50, now - prev); prev = now;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    // 진 용
    g.save(); g.translate(L.left, L.top); g.scale(ul, ul);
    g.beginPath(); g.rect(0, 0, 100, 130); g.clip();
    if(t < HIT){ g.save(); if(flipLose){ g.translate(100, 0); g.scale(-1, 1); } g.translate(DRAW.x, DRAW.y); g.scale(DRAW.s, DRAW.s); g.fillStyle = ink; g.fill(body, 'evenodd'); g.restore(); }
    else for(const p of grains){
      let x = p.x, y = p.y, s = step + .25;
      if(t < p.hot) g.fillStyle = ink;
      else if(t < p.go) { const h = (t - p.hot)/(p.go - p.hot); g.fillStyle = h < .3 ? FIRE.orange : h < .65 ? '#3a211a' : p.c; }
      else {
        const f = Math.min(1, (t - p.go)/p.len);
        x += (p.to.x - p.x)*f + Math.sin(f*Math.PI)*p.w; y += (p.to.y - p.y)*f*f; s += (p.to.s - s)*f; g.fillStyle = p.c;
      }
      g.fillRect(x - s/2, y - s/2, s, s);
    }
    g.restore();
    // 불
    if(t > 130*slow && t < EMIT) for(debt += dt*.13/slow; debt > 1; debt--) flames.push({b:t, l:(300 + Math.random()*170)*slow, j:(Math.random() - .5), r:.75 + Math.random()*.6, z:0});
    if(t > HIT && t < EMIT + 200*slow && Math.random() < dt*.05) flames.push({b:t, l:(280 + Math.random()*200)*slow, x:L.left + (15 + Math.random()*70)*ul, y:L.top + (35 + Math.random()*80)*ul, r:.5 + Math.random()*.5, z:1});
    if(t > HIT + 250*slow && t < EMIT + 500*slow && Math.random() < dt*.018) smoke.push({b:t, l:700*slow, x:L.left + (20 + Math.random()*60)*ul, y:L.top + 40*ul, r:2.5 + Math.random()*3});
    for(const s of smoke){ const f = (t - s.b)/s.l; if(f > 1) continue; g.fillStyle = white ? '#8d8577' : '#77736b'; g.beginPath(); g.arc(s.x + Math.sin(f*5 + s.r)*5*ul, s.y - f*55*ul, s.r*ul*(1 - f), 0, 7); g.fill(); }
    const live = [];
    for(const p of flames){
      const f = (t - p.b)/p.l; if(f >= 1) continue;
      let x, y, a, r;
      if(p.z){ x = p.x + Math.sin(f*7 + p.x)*3*ul; y = p.y - f*42*ul; a = -Math.PI/2 + Math.sin(f*9 + p.x)*.4; r = 9*ul*p.r*Math.sin(Math.PI*Math.min(1, f*.9 + .1)); }
      else {
        const e = f*1.06, n = 1 - e; x = n*n*mx + 2*n*e*cx + e*e*tx; y = n*n*my + 2*n*e*cy + e*e*ty;
        a = Math.atan2(2*n*(cy - my) + 2*e*(ty - cy), 2*n*(cx - mx) + 2*e*(tx - cx));
        const sp = p.j*(8 + 62*f)*u + Math.sin(t*.02 + p.j*20)*3*u*f; x -= Math.sin(a)*sp; y += Math.cos(a)*sp; a += p.j*f*1.1;
        r = u*p.r*(3.2 + 13*Math.sin(Math.PI*Math.min(1, f*.85 + .05)));
      }
      if(r > .3) live.push([x, y, r, a]);
    }
    for(const [col, m, add] of [[FIRE.outline, 1, 1.3*Math.min(2, u)], [FIRE.red, 1, 0], [FIRE.orange, .68, 0], [FIRE.yellow, .36, 0]]){
      g.fillStyle = col; for(const [x, y, r, a] of live){ g.beginPath(); drop(x, y, r*m + add, a); g.fill(); }
    }
    if(t < Math.max(last, EMIT + 800*slow)) requestAnimationFrame(frame); else fireStop();
  })(t0);
  return last;
}
addEventListener('resize', fireStop);
