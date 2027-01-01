// 마주 본 두 용 중 이긴 쪽이 불을 뿜고, 진 쪽은 뼛빛으로 바랬다가 고운 가루로 날아감
// 타일 안쪽 좌표는 100 x 130. 용 그림(175 x 200)을 바라보는 쪽에 맞춰 놓음: U 위, D 아래, L 왼쪽, R 오른쪽
const POSE = {
  U:[0, .55, .55, 0, -5, 11], D:[0, -.55, .55, 0, -5, 119],
  L:[.52, 0, 0, .52, 3, 13], R:[-.52, 0, 0, .52, 97, 13]
};
const LOOK = {U:[0,-1], D:[0,1], L:[-1,0], R:[1,0]};
const at4 = (m, x, y) => [m[0]*x + m[2]*y + m[4], m[1]*x + m[3]*y + m[5]];
const rng = (a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; });
// 날아가고 남은 가루: 불을 맞은 반대편에 얇게 깔림 (아래쪽 기준, 늘 같은 자리)
const REST = (() => { const r = rng(11), a = []; while(a.length < 230){ const k = Math.pow(r(), 2.4), x = 4 + r()*92; if(r() < .35 + .65*Math.sin(x*.09 + 1)) a.push([x, 127 - k*46, .5 + r()*.75]); } return a; })();
const restAt = (p, look) => look === 'U' ? [p[0], p[1]] : look === 'D' ? [100 - p[0], 130 - p[1]] : look === 'R' ? [(130 - p[1])*.9 + 1, p[0]*1.26] : [99 - (130 - p[1])*.9, p[0]*1.26];
const restPath = look => REST.map(p => { const [x, y] = restAt(p, look), s = p[2]; return `M${x.toFixed(1)} ${y.toFixed(1)}h${s.toFixed(1)}v${s.toFixed(1)}h-${s.toFixed(1)}z`; }).join('');
document.querySelector('#art').innerHTML = '<defs>' + Object.keys(POSE).map(k => `<path id="rest${k}" d="${restPath(k)}"/><g id="look${k}" transform="matrix(${POSE[k]})"><path fill="currentColor" fill-rule="evenodd" d="${document.querySelector('#dragon path').getAttribute('d')}"/></g>`).join('') + '</defs>';
const pic = x => `<svg class="pic" viewBox="0 0 100 130">${x}</svg>`;
const WHOLE = look => pic(`<use href="#look${look}"/>`);
const DUST = look => pic(`<use class="mark" href="#look${look}"/><use class="rest" href="#rest${look}"/>`);

let fireId = 0;
const fireCv = document.createElement('canvas'); fireCv.id = 'fire'; document.body.appendChild(fireCv);
function fireStop(){ fireId++; fireCv.style.display = 'none'; }
// 불 소리: 잡음을 걸러서 만듦
function whoosh(vol, len){
  if(!ac || ac.state !== 'running' || document.hidden || muted) return;
  const n = Math.floor(ac.sampleRate*len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  let v = 0; for(let i = 0; i < n; i++){ v = .93*v + .07*(Math.random()*2 - 1); d[i] = v*2.6; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(2400, t + len*.3); f.frequency.linearRampToValueAtTime(260, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len*.18); g.gain.linearRampToValueAtTime(0, t + len);
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
}
// 부드러운 잡음
const NO = (() => { const r = rng(3), a = Array.from({length:4096}, r); return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u*u*(3 - 2*u), t = v*v*(3 - 2*v), q = (i, j) => a[((i & 63) + (j & 63)*64)]; return (q(i, j)*(1 - s) + q(i+1, j)*s)*(1 - t) + (q(i, j+1)*(1 - s) + q(i+1, j+1)*s)*t; }; })();
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3 - 2*x);

// 튀어나오는 중이어도 원래 크기로 잼
function box(e){ const r = e.getBoundingClientRect(), width = e.offsetWidth, height = e.offsetHeight, left = (r.left + r.right - width)/2, top = (r.top + r.bottom - height)/2; return {width, height, left, top, right:left + width, bottom:top + height}; }
// win, lose: 타일, look: 이긴 용이 보는 쪽, slow: 길이 배율
function blaze(win, lose, look, slow = 1){
  if(!win || !lose) return;
  const id = ++fireId, W = box(win), L = box(lose), u = W.width/100;
  const foe = {U:'D', D:'U', L:'R', R:'L'}[look], [ax, ay] = LOOK[look], nx = -ay, ny = ax;
  const dpr = Math.min(devicePixelRatio || 1, 2), cv = fireCv, g = cv.getContext('2d');
  cv.width = innerWidth*dpr; cv.height = innerHeight*dpr; cv.style.display = 'block';
  const ink = getComputedStyle(lose).color, paper = getComputedStyle(lose).backgroundColor;
  const pale = !lose.classList.contains('b'), BONE = pale ? '#c4b799' : '#e6dcc4', GRAIN = pale ? ['#a99b7b', '#cfc4a8'] : ['#b9ad91', '#efe7d3'];
  const body = new Path2D(document.querySelector('#dragon path').getAttribute('d'));
  // 입 위치와 상대 타일까지의 거리
  const mp = at4(POSE[look], 14, 74), mx = W.left + mp[0]*u, my = W.top + mp[1]*u;
  const far = ax ? Math.abs((ax > 0 ? L.right : L.left) - mx) : Math.abs((ay > 0 ? L.bottom : L.top) - my), size = ax ? L.width : L.height, near = far - size;
  // 진 용을 두 겹(원래 색, 뼛빛)으로 그려 두고 불이 닿은 곳부터 지워 감
  const R = Math.ceil(u*dpr*100)/100, layer = c => { const q = document.createElement('canvas'); q.width = Math.ceil(100*R); q.height = Math.ceil(130*R); const o = q.getContext('2d', {willReadFrequently:true}); o.scale(R, R); o.save(); o.transform(...POSE[foe]); o.fillStyle = c; o.fill(body, 'evenodd'); o.restore(); return o; };
  const A = layer(ink), B = layer(BONE), px = A.getImageData(0, 0, A.canvas.width, A.canvas.height).data;
  A.globalCompositeOperation = B.globalCompositeOperation = 'destination-out';
  const step = Math.max(.72, 1/u*.95), grains = [], REACH = 330*slow;
  for(let y = 1; y < 129; y += step) for(let x = 1; x < 99; x += step){
    if(px[(Math.floor(y*R)*A.canvas.width + Math.floor(x*R))*4 + 3] < 20) continue;
    const d = ax ? (ax > 0 ? x : 100 - x)*1.3 : ay > 0 ? y : 130 - y;             // 불 쪽에서 잰 깊이
    const n = NO(x*.09, y*.09)*.6 + NO(x*.25 + 9, y*.25)*.3 + Math.random()*.1, hot = REACH + (d*2.6 + n*260)*slow;
    grains.push({x, y, hot, go:hot + (230 + n*330)*slow, len:(480 + Math.random()*560)*slow, v:.5 + Math.random()*.9, s:(.7 + Math.random()*.7), c:Math.random() < .45 ? 0 : 1, to:null});
  }
  // 몇 알은 타일에 남음
  for(let i = 0; i < REST.length && grains.length; i++) grains[Math.floor(Math.random()*grains.length)].to = [...restAt(REST[i], foe), REST[i][2]];
  const byHot = grains.slice().sort((a, b) => a.hot - b.hot), byGo = grains.slice().sort((a, b) => a.go - b.go);
  const last = Math.max(...grains.map(p => p.go + p.len)), OUT = 900*slow, END = 1250*slow, t0 = performance.now();
  let ih = 0, ig = 0;
  win.animate([{transform:'none'}, {transform:`translate(${-ax*3}px,${-ay*3}px)`, offset:.12}, {transform:`translate(${ax*2}px,${ay*2}px)`, offset:.25}, {transform:`translate(${ax*2}px,${ay*2}px)`, offset:.75}, {transform:'none'}], {duration:END, easing:'ease-in-out'});
  whoosh(slow > 1 ? .5 : .32, END/1000);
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
    g.save(); g.translate(mx, my); g.rotate(Math.atan2(ay, ax)); g.drawImage(fq, 0, -hw, FW/sc, FH/sc); g.restore();
  }
  (function frame(now){
    if(id !== fireId) return;
    const t = now - t0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    for(; ih < byHot.length && byHot[ih].hot < t; ih++){ const p = byHot[ih]; A.fillRect(p.x - step*.6, p.y - step*.6, step*2.2, step*2.2); }
    for(; ig < byGo.length && byGo[ig].go < t; ig++){ const p = byGo[ig]; B.fillRect(p.x - step*.6, p.y - step*.6, step*2.2, step*2.2); }
    if(ih === byHot.length) A.clearRect(-9, -9, 200, 200); if(ig === byGo.length) B.clearRect(-9, -9, 200, 200);
    g.drawImage(B.canvas, L.left, L.top, L.width, L.width*1.3); g.drawImage(A.canvas, L.left, L.top, L.width, L.width*1.3);
    // 가루: 불 방향으로 밀리며 소용돌이치다 사라짐
    for(const c of [0, 1]){
      g.fillStyle = GRAIN[c]; g.beginPath();
      for(const p of byGo){
        if(p.go > t) break; if(p.c !== c) continue;
        const f = (t - p.go)/p.len; if(f >= 1 && !p.to) continue;
        const e = 1 - Math.pow(1 - Math.min(1, f), 2.2), m = u*(1 + .25*e);
        let x = p.x, y = p.y, s = p.s*Math.max(.55, Math.min(1.25, u));
        const k = e*34*p.v, a1 = (NO(p.x*.035 + e*1.5, p.y*.035 + 5) - .5)*9*e;
        const ox = ax*k + Math.cos(a1)*e*9 - e*9 + nx*Math.sin(a1)*26*e, oy = ay*k + ny*Math.sin(a1)*26*e - (ay ? 0 : e*10*p.v);
        if(p.to){ const h = ease(f*1.15); x += (p.to[0] - x)*h + ox*(1 - h)*.5; y += (p.to[1] - y)*h + oy*(1 - h)*.5; s = s + (p.to[2]*u - s)*h; }
        else { x += ox; y += oy; s *= 1 - f*f; }
        g.rect(L.left + x*u, L.top + y*u, s, s);
      }
      g.fill();
    }
    // 불
    const b = (far + 7*u)*ease(t/(REACH*1.15)), a = far*1.05*ease((t - OUT)/(END - OUT));
    if(t < END) fire(a, b, t/slow);
    if(t < Math.max(last, END)) requestAnimationFrame(frame); else fireStop();
  })(t0);
  return last;
}
addEventListener('resize', fireStop);
