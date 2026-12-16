gsap.registerPlugin(ScrollTrigger);

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const slides = $$('.slide');
const total = slides.length;
const pad = n => String(n).padStart(2, '0');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dialogs = $$('dialog');

// Độ dài "cảnh dừng" (vh) của khung được ghim trước khi khung sau trượt lên đè
const HOLD = { s1: 170, s3: 110, s7: 110, s10: 110, s11: 80, s13: 170 };
// Điểm dừng khi bấm phím, theo tỉ lệ trong cảnh dừng. Khung 13 dừng ở từng trạng thái của cái cân.
const STOPS = { s1: [0, .8], s3: [.62], s7: [.62], s10: [.62], s11: [1], s13: [0, .25, .61, .95] };

history.scrollRestoration = 'manual';

function fit() {
  document.documentElement.style.setProperty('--s', Math.min($('#deck').clientWidth / 1600, innerHeight / 900));
}
fit();
addEventListener('resize', fit);

// ---------- Lenis nối vào nhịp GSAP ----------
const lenis = new Lenis({ lerp: reduce ? 1 : .09, wheelMultiplier: .8, smoothWheel: !reduce });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(t => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

slides.forEach(s => {
  const cam = document.createElement('div');
  cam.className = 'cam';
  cam.append(...s.childNodes);
  const dim = document.createElement('div');
  dim.className = 'dim';
  s.append(cam, dim);
  s.hold = reduce ? 0 : HOLD[s.id] || 0;
  if (s.hold) {
    const h = document.createElement('div');
    h.className = 'hold';
    h.style.height = s.hold + 'vh';
    s.after(h);
  }
});

function split(el) {
  const walk = node => [...node.childNodes].forEach(c => {
    if (c.nodeType === 3) {
      const f = document.createDocumentFragment();
      c.textContent.split(/(\s+)/).forEach(p => {
        if (!p) return;
        if (/^\s+$/.test(p)) return f.append(' ');
        const w = document.createElement('span'), i = document.createElement('span');
        w.className = 'w';
        i.textContent = p;
        w.append(i);
        f.append(w);
      });
      c.replaceWith(f);
    } else if (c.nodeType === 1 && c.tagName !== 'BR' && !c.classList.contains('seal')) walk(c);
  });
  walk(el);
  return $$('.w > span', el);
}

// from() kèm stagger trong timeline chỉ đặt trạng thái đầu cho phần tử đầu tiên (gây chớp), nên nối từng tween riêng
function seq(els, vars, each) {
  const t = gsap.timeline();
  els.forEach((e, k) => t.from(e, { ...vars }, k * each));
  return t;
}

// ---------- Hoa văn guilloche (đường hypotrochoid như trên tờ tiền) ----------
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
function hypo(R, r, d, rad) {
  const T = 2 * Math.PI * r / gcd(R, r), k = rad / (R - r + d), N = 2400;
  let s = '';
  for (let i = 0; i <= N; i++) {
    const t = T * i / N, a = (R - r) / r * t;
    s += (i ? 'L' : 'M') + (((R - r) * Math.cos(t) + d * Math.cos(a)) * k).toFixed(1) + ' ' + (((R - r) * Math.sin(t) - d * Math.sin(a)) * k).toFixed(1);
  }
  return `<path d="${s}"/>`;
}
const ROS = {
  cover: [[96, 36, 58, 186], [90, 35, 50, 150], [60, 22, 30, 116], [88, 32, 26, 74]],
  ch: [[96, 36, 58, 194], [60, 22, 30, 150], [90, 35, 50, 100]],
  toc: [[90, 35, 50, 192], [60, 22, 30, 128]],
  portrait: [[60, 22, 30, 198], [96, 36, 58, 170]],
  coin: [[60, 22, 30, 196], [88, 32, 26, 140]],
  orbit: [[60, 22, 30, 198], [96, 36, 58, 160], [90, 35, 50, 110]],
};
const rosCache = {};
$$('svg[data-rosette]').forEach(svg => {
  const k = svg.dataset.rosette;
  rosCache[k] ??= ROS[k].map(l => hypo(...l)).join('') + '<circle r="199"/><circle r="196"/>';
  svg.innerHTML = rosCache[k];
});

// ---------- Ghim từng khung; khung sau trượt lên đè khung trước ----------
const pins = slides.map((s, i) => {
  const len = s.hold + (i === total - 1 ? 0 : 100);
  return ScrollTrigger.create({ trigger: s, start: 'top top', end: '+=' + Math.max(len, 1) + '%', pin: !reduce && len > 0, pinSpacing: false });
});

// Vị trí cuộn tính bằng số từ điểm ghim (v = vh so với lúc khung chạm đỉnh). Không dùng chính khung bị ghim làm
// trigger: GSAP sẽ cộng thời lượng ghim vào vị trí.
const at = (s, v) => () => pins[slides.indexOf(s)].start + v * innerHeight / 100;

// ---------- Cái cân cung – cầu ----------
const s13 = $('#s13');
const beam = $('.scale__beam'), panL = $('.scale__pan--l'), panR = $('.scale__pan--r'), gauge = $('.scale__price');
const GAUGE = ['Giá cả và giá trị', 'Giá < giá trị', 'Giá > giá trị', 'Giá = giá trị'];
let stateNow = null;
function setScale(a, k) {
  beam.setAttribute('transform', `rotate(${a} 300 120)`);
  panL.setAttribute('transform', `rotate(${-a} 110 120)`);
  panR.setAttribute('transform', `rotate(${-a} 490 120)`);
  if (k === stateNow) return;
  stateNow = k;
  gauge.textContent = GAUGE[k + 1];
  $$('.state', s13).forEach(li => li.classList.toggle('on', +li.dataset.k === k));
}

// ---------- Máy tính M = P·Q/V (P nghìn đồng × Q triệu đơn vị = tỷ đồng) ----------
function calc() {
  const P = +$('#cP').value, Q = +$('#cQ').value, V = +$('#cV').value;
  $('#oP').value = P; $('#oQ').value = Q; $('#oV').value = V;
  $('#oM').value = Math.round(P * Q / V).toLocaleString('vi-VN');
}
$$('.calc input').forEach(i => i.addEventListener('input', calc));
calc();

if (reduce) {
  setScale(0, 2);
} else {
  setScale(0, -1);
  slides.forEach((s, i) => {
    if (i === total - 1) return;
    gsap.timeline({ scrollTrigger: { start: at(s, s.hold), end: at(s, s.hold + 100), scrub: true } })
      .to($('.cam', s), { scale: .9, yPercent: -5, ease: 'none' }, 0)
      .to($('.dim', s), { opacity: .72, ease: 'none' }, 0);
  });

  // ---------- 01: tờ phiếu tách đôi ----------
  const c = slides[0];
  const titleWords = split($('.cover__title'));
  gsap.timeline({ delay: .2 })
    .from('.rosette--cover', { scale: .55, autoAlpha: 0, duration: 1.8, ease: 'power3.out' })
    .from('.cover__logo', { scale: .5, rotation: -120, autoAlpha: 0, duration: 1.3, ease: 'back.out(1.6)' }, .1)
    .from('.cover__meta', { autoAlpha: 0, y: 20, duration: .8, ease: 'power3.out' }, .3)
    .add(seq(titleWords, { yPercent: 115, duration: 1, ease: 'power4.out' }, .06), .45)
    .from('.cover__group', { autoAlpha: 0, y: 20, duration: .8, ease: 'power3.out' }, 1)
    .from('.cover__cta', { autoAlpha: 0, y: 12, duration: .8 }, 1.3);

  // Cán cân: vẽ nét, rồi hàng hóa (cung) và tiền (cầu) lần lượt rơi vào hai đĩa, cân nghiêng rồi về thăng bằng
  const cs = $('.cscale'), cBeam = $('.cscale__beam', cs), cPanL = $('.cscale__pan--l', cs), cPanR = $('.cscale__pan--r', cs);
  const tilt = { a: 0 };
  const setTilt = () => {
    cBeam.setAttribute('transform', `rotate(${tilt.a} 240 50)`);
    cPanL.setAttribute('transform', `rotate(${-tilt.a} 70 50)`);
    cPanR.setAttribute('transform', `rotate(${-tilt.a} 410 50)`);
  };
  const strokes = $$('.cs-d', cs);
  strokes.forEach(p => { const l = p.getTotalLength(); gsap.set(p, { strokeDasharray: l, strokeDashoffset: l }); });
  const boxes = $$('.cscale__box', cs), coins = $$('.cscale__coin', cs);
  // góc dương = quay thuận chiều kim đồng hồ = đĩa trái nhấc lên; bên nào nặng thì bên đó hạ
  const drop = (el, a) => gsap.timeline()
    .fromTo(el, { y: -120, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .5, ease: 'power2.in' })
    .to(tilt, { a, duration: 1.1, ease: 'elastic.out(1, .4)', onUpdate: setTilt });
  const cLoop = gsap.timeline({ paused: true, repeat: -1, repeatDelay: .3 });
  boxes.forEach((b, k) => cLoop.add(drop(b, -5 * (k + 1)), k * .8));
  coins.forEach((c, k) => cLoop.add(drop(c, -5 * (boxes.length - k - 1)), boxes.length * .8 + .5 + k * .8));
  cLoop.to('.cscale__pivot', { attr: { r: 12 }, duration: .25, yoyo: true, repeat: 3, ease: 'sine.inOut' }, '+=.2')
    .to([...boxes, ...coins], { autoAlpha: 0, duration: .5 }, '+=1.4');
  gsap.timeline({ delay: 1.2 })
    .to(strokes, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut', stagger: .1 })
    .from(['.cscale__dish', '.cscale__pivot', '.cscale g > text'], { autoAlpha: 0, duration: .5 }, '-=.5')
    .add(() => cLoop.play());

  const qWords = split($('.cover__q'));
  gsap.timeline({ scrollTrigger: { start: at(c, 0), end: at(c, c.hold), scrub: true }, defaults: { ease: 'none' } })
    .to('.cover__front', { autoAlpha: 0, scale: 1.05, duration: .1 }, 0)
    .to('.note--l', { xPercent: -112, rotation: -4, transformOrigin: '0% 100%', duration: .5, ease: 'sine.inOut' }, .03)
    .to('.note--r', { xPercent: 112, rotation: 4, transformOrigin: '100% 0%', duration: .5, ease: 'sine.inOut' }, .03)
    .fromTo('.cover__bg', { scale: 1.35 }, { scale: 1, duration: 1 }, 0)
    .add(seq(qWords, { yPercent: 115, duration: .14, ease: 'power2.out' }, .022), .34)
    .from('.cover__a', { autoAlpha: 0, y: 24, duration: .12 }, .64);

  // ---------- Khung chuyển chương: hoa văn xoáy vào, số khắc nét, chữ trượt lên, đóng dấu ----------
  $$('.s-chapter').forEach(s => {
    const words = split($('.chapter__title', s));
    const ros = $('.rosette', s), num = $('.chapter__num', s);
    gsap.timeline({ scrollTrigger: { start: at(s, 0), end: at(s, s.hold), scrub: true }, defaults: { ease: 'none' } })
      .fromTo($('.bg', s), { scale: 1.3 }, { scale: 1.02, duration: 1 }, 0)
      .fromTo(ros, { scale: .35, rotation: -120, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: .5, duration: .5, ease: 'sine.out' }, 0)
      .to(ros, { scale: 1.12, rotation: 30, duration: .5 }, .5)
      .from(num, { scale: 1.6, autoAlpha: 0, duration: .34, ease: 'power2.out' }, .06)
      .add(seq(words, { yPercent: 115, duration: .2, ease: 'power3.out' }, .022), .24)
      .from($('.chapter__title .seal', s), { scale: 2.8, rotation: -30, autoAlpha: 0, duration: .08, ease: 'back.out(2)' }, .5)
      .fromTo($('.chapter__rule', s), { scaleX: 0 }, { scaleX: 1, duration: .14, ease: 'power2.out' }, .5)
      .from($('.chapter__lead', s), { autoAlpha: 0, y: 30, duration: .12 }, .54)
      .to(num, { opacity: .35, scale: 1.06, duration: .38 }, .62);
  });

  // ---------- 11: đường giá cả vẽ dần, chấm đỏ chạy theo, dao động quanh đường giá trị ----------
  const s11 = $('#s11'), price = $('.wave__price'), dot = $('.wave__dot'), L = price.getTotalLength();
  gsap.set(price, { strokeDasharray: L, strokeDashoffset: L });
  const w = { p: 0 };
  gsap.timeline({ scrollTrigger: { start: at(s11, -40), end: at(s11, s11.hold), scrub: true }, defaults: { ease: 'none' } })
    .to(w, { p: 1, duration: 1, onUpdate: () => {
      price.style.strokeDashoffset = L * (1 - w.p);
      const pt = price.getPointAtLength(L * w.p);
      dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
    } }, 0)
    .fromTo('.wave__tag--up', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .08 }, .1)
    .fromTo('.wave__tag--down', { autoAlpha: 0, y: -10 }, { autoAlpha: 1, y: 0, duration: .08 }, .28);

  // ---------- 13: cân nghiêng theo từng trạng thái cung – cầu ----------
  const sc = { a: 0 };
  const scaleTl = gsap.timeline({ scrollTrigger: { start: at(s13, 0), end: at(s13, s13.hold), scrub: true }, defaults: { ease: 'sine.inOut' },
    onUpdate: () => { const p = scaleTl.progress(); setScale(sc.a, p < .08 ? -1 : p < .44 ? 0 : p < .78 ? 1 : 2); } })
    .to(sc, { a: -12, duration: .16 }, .04)
    .to(sc, { a: 12, duration: .18 }, .4)
    .to(sc, { a: 0, duration: .16 }, .74)
    .set({}, {}, 1);

  // ---------- Parallax ảnh trong khung ----------
  $$('.ph:not(.ph--still)').forEach(ph => {
    const s = ph.closest('.slide');
    gsap.fromTo(ph, { yPercent: -9 }, { yPercent: 9, ease: 'none', scrollTrigger: { start: at(s, -100), end: at(s, s.hold + 100), scrub: true } });
  });

  // ---------- Chuyển động lặp nhẹ ----------
  [['.rosette--cover', 120], ['.rosette--toc', 160], ['.rosette--portrait', -140], ['.rosette--coin', 90], ['.rosette--orbit', 110], ['.rosette--end', 200]]
    .forEach(([q, d]) => gsap.to(q, { rotation: d > 0 ? 360 : -360, duration: Math.abs(d), repeat: -1, ease: 'none' }));
  $$('.flow-dot').forEach((d, k) => gsap.fromTo(d, { attr: { cx: 96 } }, { attr: { cx: 204 }, duration: 2.4, repeat: -1, ease: 'none', delay: -k * .8 }));
  gsap.to('.gear--a', { rotation: 360, transformOrigin: '50% 50%', duration: 8, repeat: -1, ease: 'none' });
  gsap.to('.gear--b', { rotation: -360, transformOrigin: '50% 50%', duration: 8 * 18 / 26, repeat: -1, ease: 'none' });
  $$('.split').forEach(p => {
    const l = p.getTotalLength();
    gsap.fromTo(p, { strokeDasharray: l, strokeDashoffset: l }, { strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', repeat: -1, yoyo: true, repeatDelay: 1 });
  });
  gsap.to('.move-arc', { strokeDashoffset: -26, duration: 1.1, repeat: -1, ease: 'none' });
  $$('.orbit__law').forEach((e, k) => gsap.to(e, { y: -8, duration: 2.2, delay: k * .5, repeat: -1, yoyo: true, ease: 'sine.inOut' }));

  slides.filter(s => !s.matches('.s-cover, .s-chapter')).forEach(reveal);

  // Giải mã sẵn ảnh để lần đầu cuộn tới không bị khựng
  addEventListener('load', () => $$('[style*="--img"]').forEach(el => {
    const m = el.style.getPropertyValue('--img').match(/url\((.*?)\)/);
    if (m) { const im = new Image(); im.src = m[1]; im.decode().catch(() => {}); }
  }));
}

function reveal(s) {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out', duration: 1 } });
  $$('.title, .end__big', s).forEach(t => tl.add(seq(split(t), { yPercent: 115, duration: 1.1, ease: 'power4.out' }, .05), 0));
  const kick = $$('.kicker', s);
  if (kick.length) tl.from(kick, { autoAlpha: 0, x: -24 }, 0);

  $$('.rv', s).filter(e => !e.matches('.title, .kicker, .end__big')).forEach((e, k) => {
    const t = .15 + k * .08;
    if (e.matches('.drop')) tl.from(e, { y: -130, autoAlpha: 0, rotation: k % 2 ? 4 : -4, transformOrigin: 'top center', duration: 1.6, ease: 'elastic.out(1, .55)' }, t);
    else if (e.matches('.zoom')) tl.from(e, { scale: 1.15, autoAlpha: 0, duration: 1.4 }, t);
    else if (e.matches('.bar')) tl.from(e, { scaleX: 0, autoAlpha: 0, duration: 1, ease: 'power3.inOut' }, t);
    else tl.from(e, { y: 46, autoAlpha: 0 }, t);
  });

  // Đóng dấu: mộc đỏ dập xuống sau khi thẻ vào chỗ
  const seals = $$('.seal', s);
  if (seals.length) tl.add(seq(seals, { scale: 2.3, autoAlpha: 0, rotation: -22, duration: .5, ease: 'back.out(2.4)' }, .1), '-=.6');

  if (s.id === 's1b') {
    // Thanh năng lượng nạp đầy, số % chạy theo
    $$('.meter', s).forEach((m, k) => {
      const t = .5 + k * .04, o = { v: 0 }, pct = $('.pct', m);
      tl.fromTo($('.energy i', m), { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'power2.inOut' }, t)
        .to(o, { v: 100, duration: 1.4, ease: 'power2.inOut', onUpdate: () => (pct.textContent = Math.round(o.v) + '%') }, t);
    });
  }
  if (s.id === 's9') tl.from('.coin__mid', { rotationY: 180, transformPerspective: 900, duration: 1.8, ease: 'power3.out' }, .3);
  if (s.id === 's14') { const o = { v: 0 }, M = $('#oM'); tl.to(o, { v: 1, duration: 1.4, onUpdate: () => (M.value = Math.round(o.v * $('#cP').value * $('#cQ').value / $('#cV').value).toLocaleString('vi-VN')) }, .6); }
  if (s.id === 's17') tl.add(seq($$('.orbit__law'), { scale: .4, autoAlpha: 0, duration: .6, ease: 'back.out(2)' }, .12), .8);
  if (s.id === 's18') tl.fromTo($('.bg', s), { scale: 1.25 }, { scale: 1, duration: 3, ease: 'power2.out' }, 0);

  ScrollTrigger.create({ start: at(s, -55), end: at(s, s.hold + 100), onEnter: () => tl.play(), onLeaveBack: () => tl.reverse() });
}

// ---------- Điều hướng: danh sách điểm dừng (khung, vị trí cuộn) ----------
const points = () => pins.flatMap((p, i) => (STOPS[slides[i].id] || [0]).map(f => ({ i, y: p.start + f * slides[i].hold * innerHeight / 100 })));
const pointAt = (y, slack) => { let k = 0; points().forEach((p, j) => { if (p.y <= y + slack) k = j; }); return k; };

function scrollToY(y) {
  const dist = Math.abs(y - lenis.scroll) / innerHeight;
  lenis.scrollTo(y, { duration: Math.min(3.4, 1 + dist * .55), easing: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
}
const go = i => scrollToY(points().find(p => p.i === Math.max(0, Math.min(total - 1, i))).y);
const step = dir => { const pts = points(), k = Math.max(0, Math.min(pts.length - 1, pointAt(lenis.targetScroll, 4) + dir)); scrollToY(pts[k].y); };
const next = () => step(1);
const prev = () => step(-1);

const menu = $('#menu'), list = $('#menuList');
slides.forEach((s, i) => {
  const li = document.createElement('li');
  li.innerHTML = '<button></button>';
  li.firstChild.textContent = s.getAttribute('aria-label');
  li.firstChild.onclick = () => { menu.close(); go(i); };
  list.append(li);
});
$('#menuBtn').onclick = () => menu.showModal();
$('#refsBtn').onclick = () => $('#refs').showModal();
$('#creditsBtn').onclick = () => $('#credits').showModal();
dialogs.forEach(d => {
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => lenis.start());
  new MutationObserver(() => d.open && lenis.stop()).observe(d, { attributes: true, attributeFilter: ['open'] });
});
$$('[data-close]').forEach(b => (b.onclick = () => b.closest('dialog').close()));
$$('[data-go]').forEach(b => (b.onclick = () => go(+b.dataset.go - 1)));
$('#openCover').onclick = next;
$('#nextBtn').onclick = next;
$('#prevBtn').onclick = prev;

addEventListener('keydown', e => {
  // Phím mũi tên trên thanh trượt của máy tính khung 14 thuộc về thanh trượt
  if (dialogs.some(d => d.open) || e.target.closest?.('input')) return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); prev(); }
  else if (e.key === 'Home') { e.preventDefault(); go(0); }
  else if (e.key === 'End') { e.preventDefault(); go(total - 1); }
});

let shown = -1;
function updateRail() {
  gsap.set('#progress', { scaleY: lenis.progress || 0 });
  let i = 0;
  pins.forEach((p, k) => { if (p.start <= lenis.scroll + innerHeight * .5) i = k; });
  if (i === shown) return;
  shown = i;
  const name = $('#chapterName');
  gsap.fromTo(name, { autoAlpha: 0, y: 10 }, { autoAlpha: .8, y: 0, duration: .5 });
  name.textContent = slides[i].dataset.chapter;
  $('#counter').innerHTML = pad(i + 1) + '<br>' + pad(total);
  history.replaceState(null, '', '#s-' + (i + 1));
  $$('#menuList button').forEach((b, k) => b.toggleAttribute('aria-current', k === i));
}
lenis.on('scroll', updateRail);

if (!reduce) {
  const layers = $$('[data-depth]').map(el => ({ el, k: +el.dataset.depth }));
  addEventListener('mousemove', e => {
    const mx = e.clientX / innerWidth - .5, my = e.clientY / innerHeight - .5;
    layers.forEach(l => (l.el.style.translate = `${(-mx * l.k).toFixed(1)}px ${(-my * l.k).toFixed(1)}px`));
  });
}

const startAt = +(location.hash.match(/^#s-(\d+)$/) || [])[1];
addEventListener('load', () => {
  ScrollTrigger.refresh();
  if (startAt > 1 && startAt <= total) lenis.scrollTo(points().find(p => p.i === startAt - 1).y, { immediate: true, force: true });
  updateRail();
});
