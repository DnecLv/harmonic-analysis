/* ==========================================================================
   调和分析简史 · 右栏 3D 可交互边图渲染器（纯 Canvas2D，无额外 WebGL 上下文）
   ========================================================================== */
(function () {
  'use strict';

  var PALETTES = {
    paper: {
      bg: '#F6F1E4',
      bgDeep: '#EDE6D4',
      grid: '#DDD4C0',
      border: '#9F9582',
      ink: '#221E17',
      inkSoft: '#3D372B',
      muted: '#6A6150',
      accent: '#8A5A2B',
      alert: '#A43728',
      secondary: '#1D685E'
    },
    warm: {
      bg: '#EDE2C8',
      bgDeep: '#E3D6B8',
      grid: '#D4C5A3',
      border: '#8F7E62',
      ink: '#241E14',
      inkSoft: '#3A3223',
      muted: '#6B5B43',
      accent: '#7F5326',
      alert: '#9E3426',
      secondary: '#1B6057'
    },
    dusk: {
      bg: '#1B1915',
      bgDeep: '#232019',
      grid: '#2E2A22',
      border: '#5E5646',
      ink: '#E8E1D0',
      inkSoft: '#CBC3B0',
      muted: '#A59C87',
      accent: '#C89B63',
      alert: '#D96A58',
      secondary: '#58B4A7'
    }
  };

  function getPalette() {
    var tone = document.documentElement.getAttribute('data-paper') || 'paper';
    return PALETTES[tone] || PALETTES.paper;
  }

  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  function mixRgb(c1, c2, t, alpha) {
    var u = Math.max(0, Math.min(1, t));
    var r = Math.round(c1[0] + (c2[0] - c1[0]) * u);
    var g = Math.round(c1[1] + (c2[1] - c1[1]) * u);
    var b = Math.round(c1[2] + (c2[2] - c1[2]) * u);
    return alpha === undefined
      ? 'rgb(' + r + ',' + g + ',' + b + ')'
      : 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(3) + ')';
  }

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function project3D(x, y, z, yaw, pitch, cx, cy, scale) {
    var cyaw = Math.cos(yaw);
    var syaw = Math.sin(yaw);
    var cp = Math.cos(pitch);
    var sp = Math.sin(pitch);

    // Rotate around vertical axis (Z-up in math -> Y-up in camera)
    var rx = x * cyaw - y * syaw;
    var ry = x * syaw + y * cyaw;
    var rz = z;

    // Tilt by pitch around screen X
    var py = rz * cp - ry * sp;
    var pz = rz * sp + ry * cp;

    var camDist = 5.4;
    var persp = camDist / Math.max(1.8, camDist - pz);
    return {
      x: cx + rx * scale * persp,
      y: cy - py * scale * persp,
      depth: pz
    };
  }

  function attach3DStage(canvas, initialState, drawFn) {
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    var state = {
      yaw: initialState.yaw,
      pitch: initialState.pitch,
      dragging: false,
      lastX: 0,
      lastY: 0,
      visible: true,
      width: 336,
      height: 252,
      dpr: 1,
      timeSec: 0,
      rafId: 0,
      lastTs: 0,
      destroyed: false
    };

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var w = rect.width > 10 ? rect.width : (canvas.clientWidth || 336);
      var h = rect.height > 10 ? rect.height : Math.round(w * 0.75);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.width = w;
      state.height = h;
      state.dpr = dpr;
      var bw = Math.max(1, Math.round(w * dpr));
      var bh = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      renderNow();
    }

    function renderNow() {
      if (state.destroyed) return;
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      drawFn(ctx, state.width, state.height, state, getPalette());
    }

    function tick(ts) {
      if (state.destroyed) return;
      if (!state.visible) {
        state.rafId = 0;
        return;
      }
      if (!state.lastTs) state.lastTs = ts;
      var dt = Math.min(0.05, Math.max(0, (ts - state.lastTs) * 0.001));
      state.lastTs = ts;

      if (!prefersReducedMotion()) {
        state.timeSec += dt;
        if (!state.dragging) {
          state.yaw += dt * initialState.spinSpeed;
        }
      }
      renderNow();
      state.rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (!state.rafId && state.visible && !state.destroyed) {
        state.lastTs = 0;
        state.rafId = window.requestAnimationFrame(tick);
      }
    }

    canvas.addEventListener('pointerdown', function (e) {
      state.dragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (err) {}
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!state.dragging) return;
      var dx = e.clientX - state.lastX;
      var dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.yaw += dx * 0.012;
      state.pitch = Math.max(-1.25, Math.min(1.25, state.pitch + dy * 0.01));
      renderNow();
    });

    function stopDrag(e) {
      if (!state.dragging) return;
      state.dragging = false;
      if (canvas.releasePointerCapture && e && e.pointerId !== undefined) {
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch (err) {}
      }
    }
    canvas.addEventListener('pointerup', stopDrag);
    canvas.addEventListener('pointercancel', stopDrag);

    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(resize);
      ro.observe(canvas);
    } else {
      window.addEventListener('resize', resize);
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(
        function (entries) {
          for (var i = 0; i < entries.length; i++) {
            state.visible = entries[i].isIntersecting;
          }
          if (state.visible) {
            renderNow();
            startLoop();
          }
        },
        { rootMargin: '120px' }
      );
      io.observe(canvas);
    }

    window.addEventListener('folio-theme-change', renderNow);

    resize();
    renderNow();
    startLoop();
    return { renderNow: renderNow };
  }

  /* ========================================================================
   * 3D Margin Figure A: Fourier Heat Ring T(theta, t) + Arc Element d(theta)
   * ======================================================================== */
  function tempHeight(theta, t) {
    return (
      0.55 * Math.cos(theta) * Math.exp(-0.25 * t) +
      0.38 * Math.cos(2 * theta) * Math.exp(-1.0 * t) +
      0.30 * Math.cos(3 * theta) * Math.exp(-2.25 * t)
    );
  }

  function drawHeatRing3D(ctx, w, h, state, pal) {
    ctx.fillStyle = pal.bgDeep;
    ctx.fillRect(0, 0, w, h);

    // Subtle paper grid
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = 28; gx < w; gx += 28) {
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, h);
    }
    for (var gy = 28; gy < h; gy += 28) {
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(w, gy + 0.5);
    }
    ctx.stroke();

    var cycleT = (state.timeSec * 0.22) % 1.4;
    var cx = w * 0.5;
    var cy = h * 0.56;
    var scale = Math.min(w, h) * 0.34;
    var radius = 1.08;
    var baseZ = -0.22;

    var rgbHot = hexToRgb(pal.alert);
    var rgbMid = hexToRgb(pal.accent);
    var rgbCool = hexToRgb(pal.secondary);

    function tempColor(val, alpha) {
      var u = Math.max(-1, Math.min(1, val / 1.05));
      if (u >= 0) return mixRgb(rgbMid, rgbHot, u, alpha);
      return mixRgb(rgbMid, rgbCool, -u, alpha);
    }

    var N = 64;
    var panels = [];
    for (var i = 0; i < N; i++) {
      var a0 = (i / N) * Math.PI * 2;
      var a1 = ((i + 1) / N) * Math.PI * 2;
      var amid = (a0 + a1) * 0.5;
      var h0 = tempHeight(a0, cycleT);
      var h1 = tempHeight(a1, cycleT);
      var hmid = (h0 + h1) * 0.5;

      var x0 = radius * Math.cos(a0);
      var y0 = radius * Math.sin(a0);
      var x1 = radius * Math.cos(a1);
      var y1 = radius * Math.sin(a1);

      var b0 = project3D(x0, y0, baseZ, state.yaw, state.pitch, cx, cy, scale);
      var b1 = project3D(x1, y1, baseZ, state.yaw, state.pitch, cx, cy, scale);
      var t0 = project3D(x0, y0, baseZ + h0 * 0.58 + 0.35, state.yaw, state.pitch, cx, cy, scale);
      var t1 = project3D(x1, y1, baseZ + h1 * 0.58 + 0.35, state.yaw, state.pitch, cx, cy, scale);

      panels.push({
        i: i,
        amid: amid,
        hmid: hmid,
        b0: b0,
        b1: b1,
        t0: t0,
        t1: t1,
        depth: (b0.depth + b1.depth + t0.depth + t1.depth) * 0.25
      });
    }

    panels.sort(function (a, b) {
      return a.depth - b.depth;
    });

    // Draw thermal ribbon segments
    for (var k = 0; k < panels.length; k++) {
      var p = panels[k];
      var isArcSlice = p.amid > 0.35 && p.amid < 0.72;
      ctx.beginPath();
      ctx.moveTo(p.b0.x, p.b0.y);
      ctx.lineTo(p.b1.x, p.b1.y);
      ctx.lineTo(p.t1.x, p.t1.y);
      ctx.lineTo(p.t0.x, p.t0.y);
      ctx.closePath();

      ctx.fillStyle = tempColor(p.hmid, isArcSlice ? 0.85 : 0.42);
      ctx.fill();

      ctx.strokeStyle = isArcSlice ? pal.ink : pal.border;
      ctx.lineWidth = isArcSlice ? 1.4 : 0.65;
      ctx.stroke();

      // Top wave curve highlight
      ctx.beginPath();
      ctx.moveTo(p.t0.x, p.t0.y);
      ctx.lineTo(p.t1.x, p.t1.y);
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Base ring outline
      ctx.beginPath();
      ctx.moveTo(p.b0.x, p.b0.y);
      ctx.lineTo(p.b1.x, p.b1.y);
      ctx.strokeStyle = pal.inkSoft;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // Highlighted arc element d(theta) & heat flux arrows
    var arcMid = 0.53;
    var arcP = project3D(
      (radius + 0.22) * Math.cos(arcMid),
      (radius + 0.22) * Math.sin(arcMid),
      baseZ + 0.05,
      state.yaw,
      state.pitch,
      cx,
      cy,
      scale
    );
    var arcIn = project3D(
      radius * Math.cos(0.18),
      radius * Math.sin(0.18),
      baseZ,
      state.yaw,
      state.pitch,
      cx,
      cy,
      scale
    );
    var arcIn2 = project3D(
      radius * Math.cos(0.35),
      radius * Math.sin(0.35),
      baseZ,
      state.yaw,
      state.pitch,
      cx,
      cy,
      scale
    );

    ctx.strokeStyle = pal.alert;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(arcIn.x, arcIn.y);
    ctx.lineTo(arcIn2.x, arcIn2.y);
    ctx.stroke();

    // Small crisp annotations
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.fillText('t = ' + cycleT.toFixed(2), 10, 18);

    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'center';
    var labelX = Math.max(36, Math.min(w - 36, arcP.x));
    var labelY = Math.max(34, Math.min(h - 12, arcP.y));
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = pal.bgDeep;
    ctx.strokeText('微元 dθ', labelX, labelY);
    ctx.fillText('微元 dθ', labelX, labelY);
  }

  /* ========================================================================
   * 3D Margin Figure B: Spherical Harmonic Y_3^2(theta, phi) on S^2
   * ======================================================================== */
  function sphereHarmonicVal(theta, phi) {
    // Normalized P_3^2(cos theta) * cos(2 phi): max |cos t * sin^2 t| = 2/(3*sqrt(3))
    var st = Math.sin(theta);
    var ct = Math.cos(theta);
    var norm = 2.598076211;
    return norm * ct * st * st * Math.cos(2 * phi);
  }

  function drawSphereHarmonic3D(ctx, w, h, state, pal) {
    ctx.fillStyle = pal.bgDeep;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = 28; gx < w; gx += 28) {
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, h);
    }
    for (var gy = 28; gy < h; gy += 28) {
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(w, gy + 0.5);
    }
    ctx.stroke();

    var cx = w * 0.5;
    var cy = h * 0.52;
    var scale = Math.min(w, h) * 0.34;
    var rgbPos = hexToRgb(pal.accent);
    var rgbNeg = hexToRgb(pal.secondary);
    var rgbPaper = hexToRgb(pal.bgDeep);

    var nTheta = 18;
    var nPhi = 32;
    var amp = 0.38;

    function surfPt(th, ph) {
      var val = sphereHarmonicVal(th, ph);
      var r = 1.0 + amp * val;
      var x = r * Math.sin(th) * Math.cos(ph);
      var y = r * Math.sin(th) * Math.sin(ph);
      var z = r * Math.cos(th);
      var pr = project3D(x, y, z, state.yaw, state.pitch, cx, cy, scale);
      pr.val = val;
      return pr;
    }

    var grid = [];
    for (var it = 0; it <= nTheta; it++) {
      var th = (it / nTheta) * Math.PI;
      var row = [];
      for (var ip = 0; ip <= nPhi; ip++) {
        var ph = (ip / nPhi) * Math.PI * 2;
        row.push(surfPt(th, ph));
      }
      grid.push(row);
    }

    var quads = [];
    for (var i = 0; i < nTheta; i++) {
      for (var j = 0; j < nPhi; j++) {
        var p00 = grid[i][j];
        var p10 = grid[i + 1][j];
        var p11 = grid[i + 1][j + 1];
        var p01 = grid[i][j + 1];
        var depth = (p00.depth + p10.depth + p11.depth + p01.depth) * 0.25;
        var val = (p00.val + p10.val + p11.val + p01.val) * 0.25;
        quads.push({
          pts: [p00, p10, p11, p01],
          depth: depth,
          val: val
        });
      }
    }

    quads.sort(function (a, b) {
      return a.depth - b.depth;
    });

    for (var q = 0; q < quads.length; q++) {
      var qd = quads[q];
      // Simple front-side emphasis via depth shading
      var shade = Math.max(0.25, Math.min(1.0, (qd.depth + 1.35) / 2.5));
      var baseCol = qd.val >= 0 ? rgbPos : rgbNeg;
      var mag = Math.min(1, Math.abs(qd.val) * 1.15 + 0.2);

      ctx.beginPath();
      ctx.moveTo(qd.pts[0].x, qd.pts[0].y);
      ctx.lineTo(qd.pts[1].x, qd.pts[1].y);
      ctx.lineTo(qd.pts[2].x, qd.pts[2].y);
      ctx.lineTo(qd.pts[3].x, qd.pts[3].y);
      ctx.closePath();

      ctx.fillStyle = mixRgb(rgbPaper, baseCol, mag * (0.45 + 0.45 * shade), 0.92);
      ctx.fill();

      ctx.strokeStyle = mixRgb(hexToRgb(pal.border), hexToRgb(pal.ink), shade * 0.65, 0.55);
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }

    // Labels
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.fillText('Re Y₃²(θ, φ)', 10, 18);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var ringCanvas = document.getElementById('canvas-margin-3d-ring');
    if (ringCanvas) {
      attach3DStage(
        ringCanvas,
        { yaw: 0.62, pitch: 0.58, spinSpeed: 0.16 },
        drawHeatRing3D
      );
    }

    var sphereCanvas = document.getElementById('canvas-margin-3d-sphere');
    if (sphereCanvas) {
      attach3DStage(
        sphereCanvas,
        { yaw: 0.45, pitch: 0.42, spinSpeed: 0.24 },
        drawSphereHarmonic3D
      );
    }
  });
})();
