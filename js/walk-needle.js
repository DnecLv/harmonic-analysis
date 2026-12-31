/* Two views of the same rotation, plus a probability experiment. */
(function () {
  'use strict';
  const { $, TAU, clamp, reduced, paper, surface, segment, disc, label, watch } = window.HarmonicLabs;

  /* Pausing never advances the timeline. Hidden chapters cannot keep a
     requestAnimationFrame loop alive. Reduced motion replaces play by a step. */
  function playback(stage, button, slider, maximum, increment, msPerUnit, render, names, smooth = false) {
    let playing = false, raf = 0, start = 0, initial = 0, visible = false;
    function number() { return Number(slider.value); }
    function announce() {
      button.classList.toggle('running', playing);
      button.classList.toggle('manual', reduced.matches);
      button.querySelector('span').textContent =
        reduced.matches ? (number() >= maximum ? names.start : names.step) :
        playing ? '暂停' : number() >= maximum ? '重新播放' : names.play;
    }
    function set(value) {
      slider.value = value;
      announce(); render(number());
    }
    function pause() {
      playing = false;
      cancelAnimationFrame(raf); raf = 0; announce();
    }
    function seek(value) { pause(); set(value); }
    function tick(time) {
      if (!playing || !visible || reduced.matches) { pause(); return; }
      const moment = clamp(initial + (time - start) / msPerUnit, initial, maximum);
      const value = Math.floor(moment);
      if (smooth) {
        if (value !== number()) slider.value = value;
        render(moment);
      } else if (value !== number()) set(value);
      if (value === maximum) pause();
      else raf = requestAnimationFrame(tick);
    }
    button.addEventListener('click', () => {
      if (reduced.matches) {
        seek(number() >= maximum ? Number(slider.min) : Math.min(maximum, number() + increment));
        return;
      }
      if (playing) { pause(); return; }
      if (number() >= maximum) set(Number(slider.min));
      playing = true; start = performance.now(); initial = number();
      announce(); raf = requestAnimationFrame(tick);
    });
    slider.addEventListener('input', () => seek(number()));
    watch(stage, () => {
      if (reduced.matches) pause();
      announce(); render(number());
    }, on => { visible = on; if (!on) pause(); });
    return { seek, pause, value: number, redraw: () => render(number()) };
  }

  window.HarmonicLabs.playback = playback;

  function needleLab() {
    const canvases = [$('needle-fixed'), $('needle-moving')];
    const trail = $('needle-trail'), field = $('needle-angle');
    // In the drawings, positive real is up. The two ends are m ± exp(it)/2.
    function needle(t, sliding) {
      const x = sliding ? Math.sin(2*t)/4 : 0;
      const y = sliding ? -Math.cos(2*t)/4 : 0;
      const u = -Math.sin(t)/2, v = -Math.cos(t)/2;
      return { x, y, a:x + u, b:y + v, c:x - u, d:y - v };
    }
    const models = [false, true].map(sliding => {
      const samples = Array.from({length: 721}, (_, j) => needle(j * Math.PI / 720, sliding));
      const outline = new Path2D();
      for (let i = 0; i <= 720; ++i) {
        const q = needle(i * TAU / 720, sliding);
        if (i === 0) outline.moveTo(q.a, q.b); else outline.lineTo(q.a, q.b);
      }
      outline.closePath();
      return { sliding, samples, outline };
    });
    // Split a swept strip into two lobes at the instantaneous point of
    // contact. Give both triangles the same winding so overlaps stay filled.
    function swept(samples, start, end) {
      const path = new Path2D();
      function triangle(x, y, u, v, a, b) {
        path.moveTo(x, y);
        if ((u - x) * (b - y) > (v - y) * (a - x)) {
          path.lineTo(u,v); path.lineTo(a,b);
        } else { path.lineTo(a,b); path.lineTo(u,v); }
        path.closePath();
      }
      for (let i = start + 1; i <= end; i++) {
        const p = samples[i-1], q = samples[i];
        const du = q.c - q.a, dv = q.d - q.b;
        const part = ((q.a-p.a)*dv - (q.b-p.b)*du) / ((p.c-p.a)*dv - (p.d-p.b)*du);
        const x = p.a + part * (p.c-p.a), y = p.b + part * (p.d-p.b);
        triangle(x, y, p.a, p.b, q.a, q.b);
        triangle(x, y, p.c, p.d, q.c, q.d);
      }
      return path;
    }
    // A growing self-intersecting path makes the browser recompute the
    // winding of every previous crossing every frame. Accumulate a union
    // instead: opaque strips in a small offscreen mask, one translucent
    // composite. The same mask works for autoplay and precise scrubbing.
    function reveal(c, model, current, unit, tint) {
      const edge = Math.ceil(unit * 1.56 * 2);
      let cache = model.mask;
      if (!cache || cache.edge !== edge || cache.tint !== tint) {
        const layer = document.createElement('canvas');
        layer.width = layer.height = edge;
        const ctx = layer.getContext('2d');
        ctx.setTransform(unit*2,0,0,unit*2,edge/2,edge/2);
        ctx.strokeStyle = ctx.fillStyle = tint;
        ctx.lineJoin = 'round'; ctx.lineWidth = 0.68/unit;
        cache = model.mask = { layer, ctx, edge, tint, end:0, unit };
      }
      if (current < cache.end) {
        cache.ctx.clearRect(-1,-1,2,2);
        cache.end = 0;
      }
      while (cache.end < current) {
        const end = Math.min(current,cache.end+16);
        const region = swept(model.samples,cache.end,end);
        cache.ctx.fill(region);
        // Close subpixel seams between the boundaries of adjacent strips.
        cache.ctx.stroke(region);
        cache.end = end;
      }
      const side = edge/(cache.unit*2);
      c.drawImage(cache.layer,-side/2,-side/2,side,side);
    }
    function drawPanel(canvas, model, angle, colors) {
      const {ctx:c, w, h} = surface(canvas);
      if (!w || !h) return;
      const unit = Math.min((w - 22)/1.32, (h - 22)/1.14);
      if (unit <= 0) return;
      const { samples, outline, sliding } = model;
      const tint = sliding ? colors.teal : colors.bronze, current = Math.round(angle * 4);
      const cx = w/2, cy = h/2 + (sliding ? 0.1875*unit : 0);
      const q = needle(angle*Math.PI/180, sliding);
      c.save(); c.translate(cx, cy); c.scale(unit, unit);
      c.lineWidth = 1.2 / unit; c.strokeStyle = tint;
      c.setLineDash([3/unit, 4/unit]); c.globalAlpha = 0.7; c.stroke(outline);
      c.setLineDash([]);
      if (trail.checked && angle > 0) {
        c.globalAlpha = 0.19;
        c.fillStyle = tint;
        if (current === 720) c.fill(outline);
        else reveal(c, model, current, unit, tint);
        // Reference marks are deliberately sparse even though the fill
        // uses quarter-degree samples.
        c.globalAlpha = 0.42;
        c.lineWidth = 0.84 / unit; c.beginPath();
        for (let j = 0; j <= current; j += w < 260 ? 24 : 12) {
          const p = samples[j];
          c.moveTo(p.a,p.b); c.lineTo(p.c,p.d);
        }
        c.stroke();
      }
      c.restore();
      if (sliding) {
        c.setLineDash([3, 4]);
        disc(c, cx, cy, unit/4, null, colors.muted, 1);
        c.setLineDash([]);
      }
      const x1 = cx + unit * q.a, y1 = cy + unit * q.b;
      const x2 = cx + unit * q.c, y2 = cy + unit * q.d;
      const size = w < 240 ? 0.78 : 1;
      c.lineCap = 'round';
      segment(c, x1,y1,x2,y2,colors.ground,6 * size);
      segment(c, x1,y1,x2,y2,colors.ink,3 * size);
      disc(c, x2,y2,4.9 * size,colors.ink,colors.ground,1.5);
      disc(c, cx+unit*q.x,cy+unit*q.y,4.2 * size,colors.paper,tint,2.25 * size);
      disc(c, x1,y1,7.7 * size,colors.ground);
      disc(c, x1,y1,5.8 * size,'#edac3d','#664011',1.4);
      canvas.setAttribute('aria-label', (sliding ? '移动中点，三尖内摆线' : '固定中点，圆盘') +
        '。已转 ' + Math.floor(angle) + ' 度。' + (angle === 180 ? '两端互换。' : ''));
    }
    function paint(angle) {
      const colors = paper();
      canvases.forEach((el, i) => drawPanel(el, models[i], angle, colors));
      angle = Math.floor(angle);
      $('needle-degrees').value = angle + '°';
      field.setAttribute('aria-valuetext', angle + ' 度');
      const msg = !trail.checked ? '只看中点。右侧中点的转角总是针转角的两倍，方向相反。' :
        angle === 0 ? '从同样的竖直方向出发。实心金点是针尖，空心圆是中点。' :
        angle < 60 ? '左边的针尖沿圆周走，右边的针尖从尖角出发，沿弯曲的边界走。' :
        angle < 120 ? '转到 90°，第二根针水平放置，中点已经绕过半圈。它碰到了哪一段边界？' :
        angle < 180 ? '注意右边的深色交叉线。不同角度的针在那里共用了一块地方。' :
        '两根针都已掉头。右侧中点也回到起点，扫过的三尖形只有左侧圆盘的一半大。';
      if ($('needle-reading').textContent !== msg) $('needle-reading').textContent = msg;
    }
    const player = playback(document.querySelector('.needle-pair'), $('needle-play'), field,
      180, 15, 44, paint, {play:'播放转针', start:'再转一次', step:'前进 15°'}, true);
    $('needle-start').addEventListener('click', () => player.seek(0));
    $('needle-end').addEventListener('click', () => { trail.checked = true; player.seek(180); });
    trail.addEventListener('change', player.redraw);
  }
  if ($('needle-lab')) needleLab();

  function walkLab() {
    const count = $('walk-trials'), steps = $('walk-steps'), maxSteps = Number(steps.max);
    const total = 5000;
    const paths = Array.from({length: total}, () => new Int16Array(maxSteps + 1));
    // Generate once per batch. Moving the slider replays prefixes of the
    // same paths; changing the sample size takes a prefix of the same batch.
    let state = 619027;
    function prepare() {
      for (const row of paths) {
        for (let j = 1; j <= maxSteps; ++j) {
          state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
          row[j] = row[j-1] + (state >= 0 ? 1 : -1);
        }
      }
    }
    prepare();
    function pathView(n, colors, end, direction) {
      const canvas = $('walk-path'), {ctx:c, w, h} = surface(canvas);
      if (w < 70 || h < 70) return;
      const left = 39, right = w - 31, top = 22, bottom = h - 33;
      // Leave the future blank. Advancing by one toss should always move
      // the marker one tick to the right, even at steps 17 and 41.
      const row = paths[0], limit = maxSteps;
      const extent = Math.max(4, ...Array.from(row, Math.abs));
      const bound = Math.ceil((extent + 1) / 2) * 2;
      const x = k => left + (right-left)*k/limit;
      const y = j => (top+bottom)/2 - j*(bottom-top)/(2*bound);
      for (const j of [-bound, -bound/2, 0, bound/2, bound]) {
        segment(c, left,y(j),right,y(j),j ? colors.line : colors.rule, 1);
        label(c, (j > 0 ? '+' : '') + j, left-10, y(j), colors.muted,'right');
      }
      for (let i = 0; i <= 4; ++i) {
        const j = i*limit/4;
        segment(c, x(j),top,x(j),bottom,colors.line,0.7);
        label(c, j + (i === 4 ? ' 步' : ''), x(j),bottom+17,colors.muted);
      }
      c.save();
      c.beginPath(); c.rect(left,top,right-left,bottom-top); c.clip();
      c.strokeStyle = colors.teal; c.globalAlpha = 0.135; c.lineWidth = 1;
      for (let k = 1; k < 21; ++k) {
        c.beginPath(); c.moveTo(left,y(0));
        for (let i = 1; i <= n; ++i) c.lineTo(x(i),y(paths[k][i]));
        c.stroke();
      }
      c.restore();
      c.lineJoin = 'round';
      c.beginPath(); c.moveTo(left,y(0));
      for (let i = 1; i <= n; ++i) c.lineTo(x(i),y(row[i]));
      c.lineWidth = 2.55; c.strokeStyle = colors.teal; c.stroke();
      disc(c,left,y(0),3.6,colors.ground,colors.teal,1.6);
      const X = x(n), Y = y(end);
      disc(c,X,Y,13,colors.ground);
      disc(c,X,Y,11.5,'#e7ad47','#805421',1.15);
      disc(c,X,Y,8.8,null,'#ffe397',1.15);
      label(c,direction,X,Y+0.3,'#513312','center',11.5,700);
      canvas.setAttribute('aria-label','第一条路走了 ' + n + ' 步，位移 ' + end + '。浅色为另外 20 条路径。');
    }
    function distribution(n, trials) {
      const actual = new Uint16Array(n + 1);
      const exact = new Float64Array(n + 1);
      for (let k = 0; k < trials; ++k) actual[(paths[k][n] + n) / 2]++;
      // Probability of r positive steps from that of r − 1. n ≤ 80.
      exact[0] = 2 ** (-n);
      for (let r = 1; r <= n; ++r) exact[r] = exact[r-1] * (n-r+1) / r;
      return { actual, exact };
    }
    function histView(n, trials, counts, colors, end) {
      const {actual, exact} = counts;
      const canvas = $('walk-hist'), {ctx:c, w, h} = surface(canvas);
      if (w < 70 || h < 70) return;
      const left = 42, right = w - 19, top = 17, bottom = h - 33;
      const root = Math.sqrt(n), bin = 2 / root;
      const range = Math.max(3.55, Math.abs(end)/root + bin * 0.65);
      const peak = Math.max(...actual)/trials/bin;
      const ceiling = Math.max(0.5, Math.ceil((peak + 0.015)*10)/10);
      const x = u => (left+right)/2 + (right-left)*u/(2*range);
      const y = v => bottom - v*(bottom-top)/ceiling;
      for (let j = 0; j <= Math.floor(ceiling*10); j += ceiling > 0.6 ? 2 : 1) {
        const v = j/10;
        segment(c, left,y(v),right,y(v),v ? colors.line : colors.rule,1);
        label(c,v.toFixed(1),left-9,y(v),colors.muted,'right');
      }
      for (let j = -3; j <= 3; ++j) label(c,j,x(j),bottom+17,colors.muted);
      segment(c,x(0),top,x(0),bottom,colors.line,1);
      c.save(); c.beginPath(); c.rect(left,top,right-left,bottom-top); c.clip();
      for (let r = 0; r <= n; ++r) {
        const u = (2*r-n)/root;
        const lo = x(u-bin/2), hi = x(u+bin/2);
        const height = y(actual[r]/trials/bin);
        c.fillStyle = colors.teal;
        c.globalAlpha = (2*r-n === end) ? 0.9 : 0.57;
        c.fillRect(lo+0.5,height,Math.max(1,hi-lo-1),bottom-height);
        c.globalAlpha = 1;
        const expected = y(exact[r]/bin);
        segment(c,lo+0.6,expected,hi-0.6,expected,colors.soft,1.65);
      }
      c.beginPath();
      for (let j = 0; j <= 250; ++j) {
        const u = range * (j/125-1), v = Math.exp(-0.5*u*u)/Math.sqrt(TAU);
        if (j) c.lineTo(x(u),y(v)); else c.moveTo(x(u),y(v));
      }
      c.strokeStyle = colors.bronze; c.lineWidth = 2.3; c.stroke();
      c.restore();
      const slot = (end+n)/2;
      disc(c,x(end/root),y(actual[slot]/trials/bin),5.4,'#efb64f','#744511',1.2);
      canvas.setAttribute('aria-label', trials + ' 条路径的终点分布。第一条到达 ' + end +
        '，同一终点共有 ' + actual[slot] + ' 条，理论概率 ' + (exact[slot]*100).toFixed(2) + '%。');
    }
    function paint(n) {
      const trials = Number(count.value), colors = paper();
      const end = paths[0][n], direction = end > paths[0][n-1] ? '正' : '反';
      const counts = distribution(n,trials);
      pathView(n, colors, end, direction);
      histView(n, trials, counts, colors, end);
      $('walk-count').value = n;
      steps.setAttribute('aria-valuetext', n + ' 步');
      $('walk-position').textContent = direction + '面 · ' + (end === 0 ? '回到原点' :
        '向' + (end > 0 ? '右' : '左') + '偏了 ' + Math.abs(end) + ' 步');
      const k = (n+end)/2;
      const prefix = n === 2 ? '两步后有三个落点，理论概率依次为 25%、50%、25%。' :
        (n % 2 ? '奇数步只会落在奇数位置。' : '偶数步只会落在偶数位置。');
      $('walk-reading').textContent = prefix + '有 ' + counts.actual[k] + ' 条路和金点在同一格，占 ' +
        (counts.actual[k]*100/trials).toFixed(2) + '%，理论值为 ' + (counts.exact[k]*100).toFixed(2) + '%。';
      $('walk-step').disabled = n === maxSteps;
    }
    const player = playback(document.querySelector('.walk-pair'), $('walk-play'), steps,
      maxSteps, 10, 176, paint, {play:'播放游走', start:'回到第 1 步', step:'前进 10 步'});
    $('walk-two').addEventListener('click', () => player.seek(2));
    $('walk-step').addEventListener('click', () => player.seek(player.value()+1));
    count.addEventListener('change', player.redraw);
    $('walk-new').addEventListener('click', () => { player.pause(); prepare(); player.redraw(); });
  }
  if ($('walk-lab')) walkLab();
})();
