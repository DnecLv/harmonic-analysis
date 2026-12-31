/* The illustrated chapters share the same paper, optical scale and motion policy. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2;
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const observers = [];
  function paper() {
    const style = getComputedStyle(document.body);
    const read = key => style.getPropertyValue('--' + key).trim();
    return { paper: read('paper'), ground: read('paper-deep'), ink: read('ink'),
      soft: read('ink-soft'), muted: read('muted'), teal: read('viridian'),
      bronze: read('accent'), line: read('hairline'), rule: read('hairline-strong') };
  }
  // Use CSS pixels everywhere. Only reset the backing store on a real resize.
  function surface(canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const scale = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(cw / (w || 1), 0, 0, ch / (h || 1), 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }
  function segment(c, x, y, x1, y1, color, width = 1) {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x1, y1);
    c.lineWidth = width; c.strokeStyle = color; c.stroke();
  }
  function disc(c, x, y, r, fill, stroke, width = 1) {
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }
  function label(c, s, x, y, color, align = 'center', size = 12, weight = 400) {
    c.font = weight + ' ' + size + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
    c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, x, y);
  }
  function gradient(g, stops) {
    stops.forEach(([where, value]) => g.addColorStop(where, value));
    return g;
  }
  function watch(node, redraw, visibility) {
    const resize = new ResizeObserver(redraw);
    resize.observe(node);
    observers.push(redraw);
    if (visibility) {
      let near = false;
      const update = () => visibility(near && !document.hidden);
      const observer = new IntersectionObserver(([e]) => {
        near = e.isIntersecting && e.intersectionRatio > 0;
        update();
      }, { threshold: [0, 0.01] });
      observer.observe(node);
      document.addEventListener('visibilitychange', update);
    }
    redraw();
  }
  const refresh = () => observers.forEach(fn => fn());
  new MutationObserver(refresh).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-paper', 'data-size', 'data-font']
  });
  window.addEventListener('resize', refresh, { passive: true });
  reduced.addEventListener('change', refresh);
  // Chromium can suppress the first tap following a simulated fling.
  // Dedicated drag surfaces own touch gestures. Text still scrolls.
  function ownTouch(node) {
    node.addEventListener('touchstart', e => {
      if (e.cancelable) e.preventDefault();
    }, {passive:false});
  }
  // A tap picks a value. A vertical swipe scrolls past a graph without
  // changing it. The dial and the pencil can opt into two-axis drawing.
  function scrub(node, update, { free = () => false, start, end } = {}) {
    let grab = null;
    function read(e, first = false) {
      const r = node.getBoundingClientRect();
      update(e.clientX - r.left, e.clientY - r.top, r.width, r.height, first);
    }
    function begin() {
      grab.pending = false;
      if (start) start();
      read(grab, true);
    }
    node.addEventListener('pointerdown', e => {
      if (e.button !== 0 || grab || !e.isPrimary) return;
      grab = { id:e.pointerId, clientX:e.clientX, clientY:e.clientY,
        pending:e.pointerType === 'touch' && !free() };
      node.setPointerCapture(e.pointerId);
      if (!grab.pending) begin();
    });
    node.addEventListener('pointermove', e => {
      if (!grab || e.pointerId !== grab.id) return;
      if (grab.pending) {
        const dx = Math.abs(e.clientX - grab.clientX), dy = Math.abs(e.clientY - grab.clientY);
        if (dx < 5 || dy >= dx) return;
        begin();
      }
      read(e);
    });
    function finish(e) {
      if (!grab || e.pointerId !== grab.id) return;
      if (grab.pending && e.type === 'pointerup' &&
          Math.hypot(e.clientX - grab.clientX, e.clientY - grab.clientY) < 8) begin();
      if (!grab.pending && end) end();
      grab = null;
    }
    for (const name of ['pointerup','pointercancel','lostpointercapture']) node.addEventListener(name, finish);
    // Stop Chromium mistaking a quick horizontal release for a fling and
    // consuming the next tap. A vertical pan still belongs to the browser.
    node.addEventListener('touchstart', e => {
      if (e.cancelable && free()) e.preventDefault();
    }, {passive:false});
    node.addEventListener('touchmove', e => {
      if (!grab || !e.cancelable || e.touches.length !== 1) return;
      const p = e.touches[0];
      if (free() || Math.abs(p.clientX-grab.clientX) > Math.abs(p.clientY-grab.clientY)) e.preventDefault();
    }, {passive:false});
  }
  window.HarmonicLabs = { $, TAU, clamp, reduced, paper, surface, segment, disc, label, gradient, watch, ownTouch, scrub };

  if (!$('zither')) return;
  const board = $('zither');
  const keys = [...board.querySelectorAll('[data-wire]')];
  const presets = [...document.querySelectorAll('[data-tone-position]')];
  const quiet = $('string-quiet');
  const f0 = [48, 50, 52, 55, 57, 60].map(n => 440 * 2 ** ((n - 69) / 12));
  const noteNames = keys.map(key => key.querySelector('span').textContent);
  const notes = new Map(), voices = new Map(), touches = new Map();
  const marks = [[1/4, '1/4'], [1/3, '1/3'], [1/2, '1/2'], [2/3, '2/3'], [3/4, '3/4']];
  let selected = 4, position = 1/3, audio, master, muted = false;
  let raf = 0, visible = false, hover = null;

  function geometry(w, h) {
    const l = Math.max(38, w * 0.093), r = w - l;
    const spacing = (h - 12) / 6;
    return { l, r, length: r - l, spacing, y: i => 6 + (i + 0.5) * spacing };
  }
  // The soundboard is static. Its grain, inlay, carved rosette and hardware
  // are drawn once at the current resolution, separately from the moving wires.
  function carve(c, x, y, radius) {
    c.save();
    c.translate(x, y); c.scale(radius / 70, radius / 70);
    const gilt = gradient(c.createLinearGradient(-35, -67, 36, 64),
      [[0, '#8d5823'], [0.36, '#f6dba0'], [0.69, '#b67c39'], [1, '#eec782']]);
    disc(c, 0, 0, 70, '#412211', '#d49a58', 1.2);
    disc(c, 0, 0, 67, '#663719', gilt, 1);
    disc(c, 0, 0, 63.5, '#25130a', gilt, 1.1);
    disc(c, 0, 0, 52, '#8f5427', gilt, 1.5);
    disc(c, 0, 0, 48, '#180f0a', '#362115', 2);
    c.save();
    for (let j = 0; j < 48; ++j) {
      c.rotate(TAU / 48);
      c.beginPath(); c.moveTo(-3.4, 57.5); c.lineTo(0, 62);
      c.lineTo(3.4, 57.5); c.lineTo(0, 53); c.closePath();
      c.fillStyle = j % 2 ? gilt : '#a86730'; c.fill();
    }
    c.restore();
    for (let j = 0; j < 12; ++j) {
      c.rotate(TAU / 12);
      c.beginPath(); c.moveTo(0, 7); c.bezierCurveTo(10, 17, 17, 33, 0, 49);
      c.bezierCurveTo(-17, 33, -10, 17, 0, 7);
      c.lineWidth = 3.1; c.strokeStyle = '#3b2413'; c.stroke();
      c.lineWidth = 1.2; c.strokeStyle = '#ac773c'; c.stroke();
    }
    disc(c, 0, 0, 9, '#442311', gilt, 1.5);
    disc(c, 0, 0, 4.8, '#170d09', '#c18e49');
    c.restore();
  }
  function paintWood() {
    const {ctx: c, w, h} = surface($('zither-wood'));
    if (!w || !h) return;
    const {l, r, length, y} = geometry(w, h);
    c.fillStyle = gradient(c.createLinearGradient(0, h, w * 0.38, -0.42 * h),
      [[0, '#552910'], [0.32, '#99542c'], [0.63, '#b4743c'], [1, '#6b321b']]);
    c.fillRect(0, 0, w, h);
    let seed = 82731;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let j = -8; j < h + 10; j += 0.29) {
      const skew = 3.7 * Math.sin(j * 0.12) + 4.2 * Math.sin(j * 0.039);
      c.beginPath(); c.moveTo(0, j + 2 * random());
      c.bezierCurveTo(w * 0.33, j - skew * 2 + random() * 4,
        w * 0.73, j + skew + random() * 2, w, j - 3 + 2 * random());
      c.lineWidth = 0.18 + random() * 1.35;
      c.strokeStyle = random() > 0.48 ? 'rgba(255,222,146,0.090)' : 'rgba(38,9,0,0.115)';
      c.stroke();
    }
    for (let j = 0; j < w * h / 170; ++j) {
      const x = random() * w, yy = random() * h;
      segment(c, x, yy, x + random() * 36, yy + random() - 0.5, 'rgba(50,16,5,0.18)', 0.5);
    }
    c.fillStyle = gradient(c.createLinearGradient(0, 0, w, 0),
      [[0, '#1a0b06b0'], [l / w, '#1d0a04a0'], [0.22, '#34110316'],
       [0.75, '#350e0805'], [r / w, '#1a0b0794'], [1, '#170904b0']]);
    c.fillRect(0, 0, w, h);
    c.fillStyle = gradient(c.createLinearGradient(0, 0, 0, h),
      [[0, '#2a0f07a9'], [0.1, '#41190408'], [0.86, '#41190400'], [1, '#2310069a']]);
    c.fillRect(0, 0, w, h);
    for (const d of [5.5, 8.5]) {
      c.strokeStyle = d === 5.5 ? '#cd9753' : '#b27c3f';
      c.lineWidth = 0.75; c.strokeRect(d, d, w - d * 2, h - d * 2);
    }
    for (const [p] of marks) {
      const x = l + length * p, side = p === 0.5 ? 5.5 : 3.9;
      for (const yy of [9, h - 9]) {
        c.save(); c.translate(x, yy); c.rotate(Math.PI / 4);
        c.fillStyle = '#f4d59a'; c.fillRect(-side / 2, -side / 2, side, side);
        c.restore();
      }
    }
    carve(c, l + 0.695 * length, h / 2, Math.min(0.17 * length, 0.247 * h));
    for (const x of [l, r]) {
      const dir = x === l ? -1 : 1;
      const base = x + 3 * dir;
      c.fillStyle = gradient(c.createLinearGradient(base - 6, 0, base + 7, 0),
        [[0, '#291006'], [0.22, '#7c4620'], [0.52, '#3b1e10'], [1, '#140b07']]);
      c.shadowColor = '#1607039e'; c.shadowOffsetX = 3; c.shadowBlur = 5;
      c.fillRect(base - 6, 12, 13, h - 24);
      c.shadowColor = 'transparent';
      segment(c, x, 15, x, h - 15, '#f7dca2', 2.8);
      for (let i = 0; i < 6; ++i) {
        const xx = x + dir * 8, yy = y(i);
        const metal = gradient(c.createRadialGradient(xx - 1, yy - 2, 1, xx, yy, 5.5),
          [[0, '#ffe0a2'], [0.6, '#b67a36'], [0.8, '#78502a'], [1, '#231106']]);
        disc(c, xx, yy + 1, 5, '#130d09a6');
        disc(c, xx, yy, 4.6, metal, '#dbb77a', 0.6);
        segment(c, xx - 1.9, yy + 1.7, xx + 1.9, yy - 1.7, '#45230f', 1.25);
        segment(c, xx, yy, x, yy, '#d7ae69', 1.2);
      }
    }
  }
  function harmonics(p) {
    return Array.from({length: 12}, (_, i) => {
      const n = i + 1;
      const b = Math.sin(n * Math.PI * p) / (n * n * Math.sin(Math.PI * p));
      return Math.abs(b) < 1e-9 ? 0 : b;
    });
  }
  function showPitch() {
    const coeff = harmonics(position);
    const name = noteNames[selected], hz = Number(f0[selected].toFixed(1));
    $('wire-name').textContent = name;
    $('wire-hz').textContent = hz + ' Hz';
    const marked = marks.find(m => m[0] === position);
    $('wire-ratio').textContent = '弦长的 ' + (marked ? marked[1] : (position * 100).toFixed(1) + '%');
    keys.forEach((k, i) => k.classList.toggle('selected', i === selected));
    presets.forEach(k => k.setAttribute('aria-pressed', position === 1 / Number(k.dataset.tonePosition)));
    const pitch = $('tone-plot');
    const layer = document.createDocumentFragment();
    function shape(tag, attrs, content) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const prop in attrs) el.setAttribute(prop, attrs[prop]);
      if (content != null) el.textContent = content;
      layer.appendChild(el);
    }
    const teal = 'var(--viridian)', bronze = 'var(--accent)', mutedInk = 'var(--muted)';
    for (const pct of [0, 25, 50]) {
      const y = 119 - pct * 2;
      shape('line', {x1: 44, x2: 316, y1:y, y2:y, stroke: 'var(--hairline-strong)',
        'stroke-dasharray': pct ? '3 4' : 'none'});
      shape('text', {x: 36, y:y + 4, fill: mutedInk, 'text-anchor':'end'}, pct + '%');
    }
    const bars = [];
    for (let n = 2; n <= 8; n++) {
      const pct = Math.abs(coeff[n-1]) * 100;
      const x = 65 + 38.3 * (n-2), y = 119 - pct * 2;
      const color = pct ? teal : bronze;
      const title = n + ' 阶 · ' + Number((n * f0[selected]).toFixed(1)) + ' Hz · ' + Number(pct.toFixed(2)) + '%';
      bars.push(title);
      if (pct) shape('line', {x1:x, x2:x, y1:119, y2:y, stroke: color,'stroke-width':3.1});
      shape('circle', {cx:x, cy:y, r:4.2, fill:pct ? color : 'var(--paper)', stroke:color, 'stroke-width':1.6});
      const tip = document.createElementNS('http://www.w3.org/2000/svg','title');
      tip.textContent = title; layer.lastChild.appendChild(tip);
      shape('text', {x, y:141, fill:color, 'text-anchor':'middle'}, n + '阶');
    }
    pitch.replaceChildren(layer);
    pitch.setAttribute('aria-label', name + ' 相对于基频的振幅。' + bars.join('。'));
    const zeros = coeff.map((b, i) => b ? '' : i + 1).filter(Boolean).filter(n => n <= 8);
    const second = Number((100 * Math.abs(coeff[1])).toFixed(1));
    const text = zeros.length ? '第 ' + zeros.join('、') + ' 阶消失。' : '第 2 到 8 阶都有振动。';
    $('wire-reading').textContent = text + (second ? '第二阶振幅是基频的 ' + second + '%。' :
      '只剩奇数阶，第三阶的振幅约为基频的 1/9。');
  }
  function stopVoice(i, fade = 0.034) {
    const voice = voices.get(i);
    if (!voice || !audio) return;
    const now = audio.currentTime;
    voice.gain.gain.setTargetAtTime(0, now, fade / 4);
    voice.oscs.forEach(osc => { try { osc.stop(now + fade); } catch (_) {} });
    voices.delete(i);
  }
  function silence() {
    for (const i of voices.keys()) stopVoice(i);
  }
  function unavailable() {
    document.querySelector('.tone-status').textContent = '当前浏览器无法发声，仍可拨动琴弦观察频谱。';
  }
  function unlock() {
    if (muted) return false;
    try {
      if (!audio) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        audio = new Audio();
        // Preserve the first few milliseconds of the attack. A memoryless
        // soft limit only colours peaks from several simultaneous strings.
        master = audio.createWaveShaper();
        master.curve = Float32Array.from({length:4097}, (_, j) => {
          const x = 4 * (j/2048 - 1);
          if (Math.abs(x) <= 0.72) return x;
          return Math.sign(x) * (0.72 + 0.22 * Math.tanh((Math.abs(x)-0.72)/0.22));
        });
        master.connect(audio.destination);
      }
      if (audio.state === 'suspended') audio.resume().catch(unavailable);
      return true;
    } catch (_) { unavailable(); return false; }
  }
  // Each gesture plays one mathematical string. There is no loop or recorded audio.
  function sound(i, coeff) {
    if (!unlock()) return;
    stopVoice(i);
    const t = audio.currentTime, gain = audio.createGain();
    gain.gain.value = 0.155/4;
    gain.connect(master);
    const voice = { oscs: [], gain };
    voices.set(i, voice);
    coeff.forEach((b, j) => {
      if (!b) return;
      const osc = audio.createOscillator(), env = audio.createGain();
      const life = 3.75 / (1 + 0.19 * j);
      osc.frequency.value = f0[i] * (j + 1);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(b, t + 0.005);
      env.gain.setTargetAtTime(0, t + 0.006, life / 6.5);
      env.gain.setValueAtTime(b * Math.exp(-6.5), t + life + 0.006);
      env.gain.linearRampToValueAtTime(0, t + life + 0.04);
      osc.connect(env); env.connect(gain);
      voice.oscs.push(osc);
      osc.onended = () => {
        osc.disconnect(); env.disconnect();
        if (osc === voice.oscs[0]) {
          gain.disconnect();
          if (voices.get(i) === voice) voices.delete(i);
        }
      };
      osc.start(t); osc.stop(t + life + 0.05);
    });
  }
  function drawWires(now) {
    const {ctx: c, w, h} = surface($('zither-wires'));
    const {l, r, length, y, spacing} = geometry(w, h);
    if (!w || !h || length <= 0) return;
    const xMark = l + position * length;
    c.setLineDash([2, 5]);
    segment(c, xMark, 12, xMark, h - 12, '#fff6bc77', 1.1);
    c.setLineDash([]);
    c.lineJoin = 'round';
    const held = Array.from(touches.values());
    for (let i = 0; i < 6; ++i) {
      const note = notes.get(i), pull = held.find(t => t.index === i);
      const age = note ? (now - note.start) / 1000 : 10;
      if (age > 2.4 || reduced.matches) notes.delete(i);
      const ringing = notes.has(i) && !pull;
      const cy = y(i), depth = Math.min(17, spacing * 0.36);
      let markY = cy;
      c.beginPath(); c.moveTo(l, cy);
      if (pull) {
        markY = cy + pull.pull;
        c.lineTo(l + pull.p * length, markY);
      } else if (ringing) {
        // Standing waves at 1/80 speed. Partial n starts with the signed
        // coefficient of the triangular displacement and decays faster.
        const factor = 2 * Math.sin(Math.PI * note.p) / (Math.PI ** 2 * note.p * (1 - note.p));
        const weights = note.b.map((b, j) => b * factor * note.pull *
          Math.cos(TAU * (j + 1) * f0[i] * age / 80) * Math.exp(-age * (1.86 + j * 0.32)));
        function v(u) {
          let d = 0;
          for (let j = 0; j < weights.length; j++) d += weights[j] * Math.sin(Math.PI * (j + 1) * u);
          return clamp(d, -depth, depth);
        }
        for (let j = 1; j < 120; j++) c.lineTo(l + j * length / 120, cy + v(j / 120));
        markY = cy + v(position);
      }
      c.lineTo(r, cy);
      const thick = 1.12 + (5 - i) * 0.165;
      c.save(); c.translate(0, 3.4);
      c.shadowColor = '#140501c4'; c.shadowBlur = 3.4; c.shadowOffsetY = 3.7;
      c.lineWidth = thick + 1; c.strokeStyle = '#301608e0'; c.stroke(); c.restore();
      c.lineWidth = thick;
      c.strokeStyle = (i === selected || pull || ringing) ? '#ffed9e' :
        i < 3 ? '#ecc88b' : '#f1e4ce';
      c.stroke();
      if (selected === i) {
        disc(c, xMark, markY, 9.4, '#4727056b', '#fff5c7b0', 1.15);
        disc(c, xMark, markY, 5.3, '#ffe199', '#6c4818', 1.3);
      }
      if (hover && !pull && i === hover.index) {
        disc(c, l + hover.p * length, cy, 6.4, '#fefbe94d', '#fffada', 1.4);
      }
    }
  }
  function frame(now) {
    raf = 0;
    drawWires(now);
    if (notes.size && visible && !reduced.matches) raf = requestAnimationFrame(frame);
  }
  function queue() { if (!raf) raf = requestAnimationFrame(frame); }
  function pick(i, p) {
    if (i !== selected || position !== p) {
      selected = i; position = p; showPitch();
    }
  }
  function pluck(i, p, pull = -15) {
    const b = harmonics(p);
    pick(i, p);
    if (!reduced.matches) notes.set(i, { start: performance.now(), p, pull, b });
    sound(i, b);
    queue();
  }
  function locate(e) {
    const rect = board.getBoundingClientRect(), g = geometry(rect.width, rect.height);
    const index = clamp(Math.floor((e.clientY - rect.top - 6) / g.spacing), 0, 5);
    const ratio = clamp((e.clientX - rect.left - g.l) / g.length, 0.04, 0.96);
    const snap = marks.find(m => Math.abs(m[0] - ratio) < 0.016);
    const p = snap ? snap[0] : ratio;
    return { index, p, pull: clamp(e.clientY - rect.top - g.y(index), -16, 16) };
  }
  ownTouch(board);
  board.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault(); board.setPointerCapture(e.pointerId);
    unlock();
    const point = locate(e);
    if (Math.abs(point.pull) < 4) point.pull = -8;
    touches.set(e.pointerId, point);
    notes.delete(point.index); stopVoice(point.index);
    hover = null; pick(point.index, point.p); queue();
  });
  board.addEventListener('pointermove', e => {
    const next = locate(e), prev = touches.get(e.pointerId);
    if (!prev) {
      if (e.pointerType === 'mouse') { hover = next; queue(); }
      return;
    }
    const step = Math.sign(next.index - prev.index);
    for (let i = prev.index; i !== next.index; i += step) pluck(i, prev.p, step * 15);
    touches.set(e.pointerId, next);
    pick(next.index, next.p); queue();
  });
  board.addEventListener('pointerup', e => {
    const point = touches.get(e.pointerId);
    if (!point) return;
    touches.delete(e.pointerId);
    pluck(point.index, point.p, Math.abs(point.pull) >= 11 ? point.pull : -15);
  });
  board.addEventListener('lostpointercapture', e => { touches.delete(e.pointerId); queue(); });
  board.addEventListener('pointerleave', () => { hover = null; queue(); });
  keys.forEach((key, i) => key.addEventListener('click', e => {
    if (e.detail === 0) pluck(i, position);
  }));
  document.addEventListener('keydown', e => {
    if (!visible || !$('settings').hidden || $('toc-dock').classList.contains('is-open') ||
        e.isComposing || e.repeat || e.altKey || e.ctrlKey || e.metaKey ||
        e.defaultPrevented || e.target.isContentEditable ||
        e.target.closest('input,select,textarea,[role=dialog],dialog')) return;
    if (e.key.length !== 1) return;
    const index = 'asdfgh'.indexOf(e.key.toLowerCase());
    if (index >= 0) { e.preventDefault(); pluck(index, position); }
  });
  presets.forEach(key => key.addEventListener('click', () => pluck(selected, 1 / Number(key.dataset.tonePosition))));
  quiet.addEventListener('click', () => {
    muted = !muted;
    quiet.setAttribute('aria-pressed', String(muted));
    quiet.querySelector('span').textContent = muted ? '已静音' : '静音';
    if (muted) silence();
  });
  window.addEventListener('pagehide', silence);
  watch(board, () => { paintWood(); queue(); }, on => {
    visible = on;
    if (!on) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; touches.clear(); notes.clear(); hover = null; silence();
    } else queue();
  });
  showPitch();
})();
