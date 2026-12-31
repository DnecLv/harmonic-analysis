'use strict';

(function () {
  function hexToVec3(hex) {
    var h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
  }

  function makeThemeEntry(spec) {
    return {
      hex: spec,
      vec: {
        bg: hexToVec3(spec.bg),
        grid: hexToVec3(spec.grid),
        border: hexToVec3(spec.border),
        ink: hexToVec3(spec.ink),
        accent: hexToVec3(spec.accent),
        alert: hexToVec3(spec.alert),
        secondary: hexToVec3(spec.secondary)
      }
    };
  }

  var THEME_PALETTES = {
    paper: makeThemeEntry({
      bg: '#F6F1E4',
      grid: '#DDD4C0',
      border: '#9F9582',
      ink: '#221E17',
      accent: '#8A5A2B',
      alert: '#A43728',
      secondary: '#1D685E'
    }),
    warm: makeThemeEntry({
      bg: '#EDE2C8',
      grid: '#D4C5A3',
      border: '#8F7E62',
      ink: '#241E14',
      accent: '#7F5326',
      alert: '#9E3426',
      secondary: '#1B6057'
    }),
    dusk: makeThemeEntry({
      bg: '#1B1915',
      grid: '#2E2A22',
      border: '#5E5646',
      ink: '#E8E1D0',
      accent: '#C89B63',
      alert: '#D96A58',
      secondary: '#58B4A7'
    })
  };

  function getCurrentToneName() {
    var attr = document.documentElement.getAttribute('data-paper');
    return THEME_PALETTES[attr] ? attr : 'paper';
  }

  var activeTheme = THEME_PALETTES[getCurrentToneName()];
  var activeStages = [];

  function syncThemeFromDOM() {
    activeTheme = THEME_PALETTES[getCurrentToneName()];
    for (var i = 0; i < activeStages.length; i++) {
      if (activeStages[i] && activeStages[i].triggerRender) {
        activeStages[i].triggerRender();
      }
    }
  }

  window.addEventListener('folio-theme-change', function (evt) {
    var tone = evt && evt.detail && evt.detail.tone;
    if (tone && THEME_PALETTES[tone]) {
      activeTheme = THEME_PALETTES[tone];
      for (var i = 0; i < activeStages.length; i++) {
        if (activeStages[i] && activeStages[i].triggerRender) {
          activeStages[i].triggerRender();
        }
      }
    } else {
      syncThemeFromDOM();
    }
  });

  function uploadThemeUniforms(ctx) {
    var v = activeTheme.vec;
    ctx.setUniform3f('u_colBg', v.bg[0], v.bg[1], v.bg[2]);
    ctx.setUniform3f('u_colGrid', v.grid[0], v.grid[1], v.grid[2]);
    ctx.setUniform3f('u_colBorder', v.border[0], v.border[1], v.border[2]);
    ctx.setUniform3f('u_colInk', v.ink[0], v.ink[1], v.ink[2]);
    ctx.setUniform3f('u_colAccent', v.accent[0], v.accent[1], v.accent[2]);
    ctx.setUniform3f('u_colAlert', v.alert[0], v.alert[1], v.alert[2]);
    ctx.setUniform3f('u_colSecondary', v.secondary[0], v.secondary[1], v.secondary[2]);
  }

  var GL_PALETTE_DECL = [
    'uniform vec3 u_colBg;',
    'uniform vec3 u_colGrid;',
    'uniform vec3 u_colBorder;',
    'uniform vec3 u_colInk;',
    'uniform vec3 u_colAccent;',
    'uniform vec3 u_colAlert;',
    'uniform vec3 u_colSecondary;'
  ].join('\n');

  var GL_PRECISION_HEADER = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec2 v_uv;'
  ].join('\n');

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerpChannel(a, b, t) {
    return Math.round(a + (b - a) * clamp(t, 0, 1));
  }

  function hexWithAlpha(hex, a) {
    var v = hexToVec3(hex);
    return (
      'rgba(' +
      Math.round(v[0] * 255) +
      ',' +
      Math.round(v[1] * 255) +
      ',' +
      Math.round(v[2] * 255) +
      ',' +
      clamp(a, 0, 1).toFixed(3) +
      ')'
    );
  }

  function updatePlayButton(btn, playing) {
    if (!btn) return;
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    btn.classList.toggle('is-playing', playing);
    btn.classList.toggle('is-paused', !playing);
    var label = playing ? '暂停' : '播放';
    var span = btn.querySelector('span');
    if (span) {
      span.textContent = label;
      return;
    }
    var svg = btn.querySelector('svg');
    if (!svg) {
      btn.textContent = label;
      return;
    }
    for (var i = 0; i < btn.childNodes.length; i++) {
      var node = btn.childNodes[i];
      if (node.nodeType === 3 && node.nodeValue.trim().length > 0) {
        node.nodeValue = ' ' + label;
        return;
      }
    }
    btn.setAttribute('aria-label', label);
  }

  function setActiveButton(buttons, targetBtn) {
    for (var i = 0; i < buttons.length; i++) {
      var active = buttons[i] === targetBtn;
      buttons[i].classList.toggle('is-active', active);
      buttons[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function drawPanelGrid2D(ctx2d, x, y, w, h, cols, rows) {
    var p = activeTheme.hex;
    ctx2d.save();
    ctx2d.strokeStyle = p.grid;
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    for (var c = 1; c < cols; c++) {
      var gx = x + (w * c) / cols;
      ctx2d.moveTo(gx, y);
      ctx2d.lineTo(gx, y + h);
    }
    for (var r = 1; r < rows; r++) {
      var gy = y + (h * r) / rows;
      ctx2d.moveTo(x, gy);
      ctx2d.lineTo(x + w, gy);
    }
    ctx2d.stroke();
    ctx2d.strokeStyle = p.border;
    ctx2d.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx2d.restore();
  }

  /* ========================================================================
   * Plate 3: Heisenberg-Weyl Time-Frequency Phase Space
   * ======================================================================== */
  function initPlate3(Core) {
    var canvas = document.getElementById('canvas-uncertainty-lab');
    if (!canvas) return;

    var sigmaSlider = document.getElementById('unc-sigma-slider');
    var sigmaValEl = document.getElementById('unc-sigma-val');
    var omegaSlider = document.getElementById('unc-omega-slider');
    var omegaValEl = document.getElementById('unc-omega-val');
    var playBtn = document.getElementById('unc-play-btn');
    var productValEl = document.getElementById('unc-product-val');

    var testDtInput = document.getElementById('unc-test-dt');
    var testDwInput = document.getElementById('unc-test-dw');
    var testBtn = document.getElementById('unc-test-btn');
    var testResultEl = document.getElementById('unc-test-result');

    var state = {
      sigma: sigmaSlider ? clamp(parseFloat(sigmaSlider.value) || 0.9, 0.25, 2.5) : 0.9,
      omega: omegaSlider ? clamp(parseFloat(omegaSlider.value) || 6.0, 2.0, 14.0) : 6.0,
      testActive: 0.0,
      testDt: 0.0,
      testDw: 0.0
    };

    function syncReadouts() {
      var dt = state.sigma / Math.SQRT2;
      var dw = 1.0 / (state.sigma * Math.SQRT2);
      var prod = dt * dw;
      if (sigmaValEl) sigmaValEl.textContent = state.sigma.toFixed(2);
      if (omegaValEl) omegaValEl.textContent = state.omega.toFixed(1);
      if (productValEl) {
        productValEl.textContent =
          'Δt = ' + dt.toFixed(2) + ', Δω = ' + dw.toFixed(2) + ', Δt·Δω = ' + prod.toFixed(3);
      }
    }

    syncReadouts();

    var fragmentSrc = [
      GL_PRECISION_HEADER,
      GL_PALETTE_DECL,
      'uniform vec2 u_res;',
      'uniform float u_time;',
      'uniform float u_sigma;',
      'uniform float u_omega;',
      'uniform vec3 u_testBox;',
      '',
      'float gridLine(float coord, float stepSize, float px) {',
      '  float g = abs(fract(coord / stepSize - 0.5) - 0.5) * stepSize;',
      '  return 1.0 - smoothstep(0.0, px * 1.4, g);',
      '}',
      '',
      'float gaborEnv(float t, float s) {',
      '  return pow(3.14159265 * s * s, -0.25) * exp(-0.5 * t * t / (s * s));',
      '}',
      '',
      'float specMag(float w, float w0, float s) {',
      '  float d = w - w0;',
      '  return pow(s * s / 3.14159265, 0.25) * exp(-0.5 * s * s * d * d);',
      '}',
      '',
      'void main() {',
      '  vec2 uv = v_uv;',
      '  vec2 res = max(u_res, vec2(320.0, 180.0));',
      '  vec3 col = u_colBg;',
      '',
      '  float splitX = 0.495;',
      '  float splitY = 0.500;',
      '  float pxU = 1.0 / res.x;',
      '  float pxV = 1.0 / res.y;',
      '',
      '  float dtStd = u_sigma * 0.70710678;',
      '  float dwStd = 0.70710678 / u_sigma;',
      '  float phaseShift = u_time * 3.0;',
      '',
      '  // 1. Top-Left: Time-domain Gabor wave packet Re(g(t)) inside +/- |g(t)|',
      '  if (uv.x < splitX && uv.y > splitY + 0.006) {',
      '    float lx = uv.x / splitX;',
      '    float ly = (uv.y - (splitY + 0.006)) / (1.0 - (splitY + 0.006));',
      '    float tSpan = 10.0;',
      '    float t = (lx - 0.5) * tSpan;',
      '    float yNorm = (ly - 0.5) * 2.0;',
      '    float pxT = tSpan / (splitX * res.x);',
      '    float pxY = 2.0 / ((1.0 - splitY - 0.006) * res.y);',
      '',
      '    float g = max(gridLine(t, 1.0, pxT), gridLine(yNorm, 0.5, pxY));',
      '    col = mix(col, u_colGrid, g * 0.85);',
      '    float axis0 = 1.0 - smoothstep(0.0, pxY * 1.4, abs(yNorm));',
      '    float axisT = 1.0 - smoothstep(0.0, pxT * 1.4, abs(t));',
      '    col = mix(col, u_colBorder, max(axis0, axisT) * 0.90);',
      '',
      '    float inBand = 1.0 - smoothstep(dtStd - pxT, dtStd + pxT, abs(t));',
      '    col = mix(col, u_colSecondary, clamp(0.085 * inBand, 0.0, 1.0));',
      '    float bandEdge = 1.0 - smoothstep(0.0, pxT * 1.6, abs(abs(t) - dtStd));',
      '    col = mix(col, u_colAlert, bandEdge * 0.65 * step(0.15, fract(ly * 14.0)));',
      '',
      '    float yScale = 0.54;',
      '    float env = gaborEnv(t, u_sigma) * yScale;',
      '    float arg = u_omega * t - phaseShift;',
      '    float wave = env * cos(arg);',
      '    float dEnvDt = (-t / (u_sigma * u_sigma)) * env;',
      '    float dWaveDt = dEnvDt * cos(arg) - env * u_omega * sin(arg);',
      '',
      '    float insideEnv = 1.0 - smoothstep(env - pxY * 1.5, env + pxY * 1.5, abs(yNorm));',
      '    float envTint = 0.14 * insideEnv * (0.35 + 0.65 * clamp(abs(yNorm) / max(env, 0.01), 0.0, 1.0));',
      '    col = mix(col, u_colSecondary, clamp(envTint, 0.0, 1.0));',
      '',
      '    float envSlope = abs(dEnvDt) * (pxT / pxY);',
      '    float distEnv = abs(abs(yNorm) - env) / sqrt(1.0 + envSlope * envSlope);',
      '    float envStroke = 1.0 - smoothstep(0.7 * pxY, 2.0 * pxY, distEnv);',
      '    col = mix(col, u_colAccent, envStroke * 0.85);',
      '',
      '    float waveSlope = abs(dWaveDt) * (pxT / pxY);',
      '    float distWave = abs(yNorm - wave) / sqrt(1.0 + waveSlope * waveSlope);',
      '    float waveGlow = exp(-distWave / max(pxY * 4.5, 1e-4));',
      '    float waveCore = 1.0 - smoothstep(0.9 * pxY, 2.3 * pxY, distWave);',
      '    col = mix(col, u_colInk, clamp(waveGlow * 0.16, 0.0, 1.0));',
      '    col = mix(col, u_colInk, clamp(waveCore, 0.0, 1.0));',
      '  }',
      '  // 2. Bottom-Left: Frequency magnitude spectrum |g_hat(omega)|',
      '  else if (uv.x < splitX && uv.y < splitY - 0.006) {',
      '    float lx = uv.x / splitX;',
      '    float ly = uv.y / (splitY - 0.006);',
      '    float wMin = -3.0;',
      '    float wSpan = 21.0;',
      '    float w = wMin + lx * wSpan;',
      '    float pxW = wSpan / (splitX * res.x);',
      '    float pxY = 1.0 / ((splitY - 0.006) * res.y);',
      '',
      '    float g = max(gridLine(w, 2.0, pxW), gridLine(ly - 0.12, 0.25, pxY));',
      '    col = mix(col, u_colGrid, g * 0.85);',
      '    float baseLine = 1.0 - smoothstep(0.0, pxY * 1.5, abs(ly - 0.12));',
      '    float wZeroLine = 1.0 - smoothstep(0.0, pxW * 1.5, abs(w));',
      '    col = mix(col, u_colBorder, max(baseLine, wZeroLine) * 0.90);',
      '',
      '    float inBandW = 1.0 - smoothstep(dwStd - pxW, dwStd + pxW, abs(w - u_omega));',
      '    col = mix(col, u_colAccent, clamp(0.10 * inBandW, 0.0, 1.0));',
      '    float w0Line = 1.0 - smoothstep(0.0, pxW * 1.5, abs(w - u_omega));',
      '    col = mix(col, u_colAlert, w0Line * 0.65 * step(0.35, fract(ly * 18.0)));',
      '',
      '    float sScale = 0.64;',
      '    float amp = specMag(w, u_omega, u_sigma) * sScale;',
      '    float specY = 0.12 + amp;',
      '    float dAmpDw = (-u_sigma * u_sigma * (w - u_omega)) * amp;',
      '    float slope = abs(dAmpDw) * (pxW / pxY);',
      '',
      '    if (ly >= 0.12 && ly <= specY) {',
      '      float hFrac = clamp((ly - 0.12) / max(amp, 1e-4), 0.0, 1.0);',
      '      col = mix(col, u_colAccent, clamp(0.12 + 0.24 * hFrac, 0.0, 1.0));',
      '    }',
      '    float distSpec = abs(ly - specY) / sqrt(1.0 + slope * slope);',
      '    float specGlow = exp(-distSpec / max(pxY * 4.5, 1e-4));',
      '    float specCore = 1.0 - smoothstep(0.9 * pxY, 2.3 * pxY, distSpec);',
      '    col = mix(col, u_colAccent, clamp(specGlow * 0.18, 0.0, 1.0));',
      '    col = mix(col, mix(u_colAccent, u_colInk, 0.35), clamp(specCore, 0.0, 1.0));',
      '  }',
      '  // 3. Right Half: 2D Wigner / Gabor Phase Space Density',
      '  else if (uv.x > splitX + 0.008) {',
      '    float rx = (uv.x - (splitX + 0.008)) / (1.0 - (splitX + 0.008));',
      '    float ry = uv.y;',
      '    float tSpan = 10.0;',
      '    float wMin = -3.0;',
      '    float wSpan = 21.0;',
      '    float t = (rx - 0.5) * tSpan;',
      '    float w = wMin + ry * wSpan;',
      '    float pxT = tSpan / ((1.0 - splitX - 0.008) * res.x);',
      '    float pxW = wSpan / res.y;',
      '',
      '    float g = max(gridLine(t, 1.0, pxT), gridLine(w, 2.0, pxW));',
      '    col = mix(col, u_colGrid, g * 0.82);',
      '',
      '    float axisT0 = 1.0 - smoothstep(0.0, pxT * 1.4, abs(t));',
      '    float axisW0 = 1.0 - smoothstep(0.0, pxW * 1.4, abs(w));',
      '    float axisWc = 1.0 - smoothstep(0.0, pxW * 1.2, abs(w - u_omega));',
      '    col = mix(col, u_colBorder, max(axisT0, axisW0) * 0.88);',
      '    col = mix(col, u_colAccent, axisWc * 0.45 * step(0.4, fract(rx * 28.0)));',
      '',
      '    float s2 = u_sigma * u_sigma;',
      '    float dw = w - u_omega;',
      '    float q = (t * t) / s2 + s2 * (dw * dw);',
      '    float wigner = exp(-q);',
      '',
      '    vec3 heat = mix(u_colBg, u_colSecondary, smoothstep(0.03, 0.42, wigner));',
      '    heat = mix(heat, u_colAccent, smoothstep(0.38, 0.78, wigner));',
      '    heat = mix(heat, u_colInk, smoothstep(0.76, 1.0, wigner) * 0.82);',
      '    col = mix(col, heat, clamp(smoothstep(0.015, 0.08, wigner) * 0.88 + 0.08 * wigner, 0.0, 1.0));',
      '',
      '    float dqDt = 2.0 * t / s2;',
      '    float dqDw = 2.0 * s2 * dw;',
      '    float gradLen = max(length(vec2(dqDt * pxT, dqDw * pxW)), 1e-5);',
      '',
      '    float distOuter = abs(q - 2.0) / gradLen;',
      '    float outerStroke = 1.0 - smoothstep(0.5, 1.6, distOuter);',
      '    float safeAx = (abs(t) + abs(dw) < 1e-4) ? 1.0 : (t / u_sigma);',
      '    float theta = atan(dw * u_sigma, safeAx);',
      '    col = mix(col, u_colInk, outerStroke * 0.55 * step(0.35, fract((theta + 3.14159265) * 6.0)));',
      '',
      '    float distCell = abs(q - 0.5) / gradLen;',
      '    float cellGlow = exp(-distCell * 0.38);',
      '    float cellCore = 1.0 - smoothstep(0.8, 2.2, distCell);',
      '    col = mix(col, u_colAlert, clamp(cellGlow * 0.22, 0.0, 1.0));',
      '    col = mix(col, u_colAlert, clamp(cellCore, 0.0, 1.0));',
      '',
      '    if (u_testBox.z > 0.5) {',
      '      float bx = abs(t) / max(u_testBox.x, 1e-4);',
      '      float by = abs(dw) / max(u_testBox.y, 1e-4);',
      '      float boxDistPx = max(abs(t) - u_testBox.x, 0.0) / pxT;',
      '      float boxDistPy = max(abs(dw) - u_testBox.y, 0.0) / pxW;',
      '      float dEdgeX = abs(abs(t) - u_testBox.x) / pxT;',
      '      float dEdgeY = abs(abs(dw) - u_testBox.y) / pxW;',
      '      float onBox = 0.0;',
      '      if (bx <= 1.02 && by <= 1.02) {',
      '        float edgeDist = min(bx <= 1.01 ? dEdgeY : 99.0, by <= 1.01 ? dEdgeX : 99.0);',
      '        onBox = 1.0 - smoothstep(0.7, 2.0, edgeDist);',
      '      }',
      '      vec3 testCol = (u_testBox.x * u_testBox.y < 0.5 - 1e-6) ? u_colAlert : u_colSecondary;',
      '      if (boxDistPx < 0.5 && boxDistPy < 0.5) {',
      '        col = mix(col, testCol, 0.14);',
      '      }',
      '      col = mix(col, testCol, clamp(onBox * 0.92, 0.0, 1.0));',
      '    }',
      '  }',
      '',
      '  float divV = 1.0 - smoothstep(0.0, pxU * 2.5, abs(uv.x - (splitX + 0.004)));',
      '  float divH = (uv.x < splitX) ? (1.0 - smoothstep(0.0, pxV * 2.5, abs(uv.y - splitY))) : 0.0;',
      '  col = mix(col, u_colBorder, max(divV, divH));',
      '',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    function renderFallback(ctx2d, width, height, timeSec) {
      var p = activeTheme.hex;
      ctx2d.fillStyle = p.bg;
      ctx2d.fillRect(0, 0, width, height);

      var pad = 10;
      var leftW = width * 0.48 - pad;
      var rightX = width * 0.51;
      var rightW = width - rightX - pad;
      var topH = height * 0.48 - pad;
      var botY = height * 0.52;
      var botH = height - botY - pad;

      drawPanelGrid2D(ctx2d, pad, pad, leftW, topH, 8, 4);
      drawPanelGrid2D(ctx2d, pad, botY, leftW, botH, 8, 4);
      drawPanelGrid2D(ctx2d, rightX, pad, rightW, height - 2 * pad, 8, 6);

      var sigma = state.sigma;
      var omega = state.omega;
      var dtStd = sigma / Math.SQRT2;
      var dwStd = 1.0 / (sigma * Math.SQRT2);
      var phase = timeSec * 3.0;

      // Top-left: time packet
      var tMidY = pad + topH * 0.5;
      var tAmpScale = topH * 0.27;
      var normT = Math.pow(Math.PI * sigma * sigma, -0.25);
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.rect(pad, pad, leftW, topH);
      ctx2d.clip();

      ctx2d.strokeStyle = p.accent;
      ctx2d.lineWidth = 1.3;
      ctx2d.beginPath();
      for (var i = 0; i <= 160; i++) {
        var u = i / 160;
        var t = (u - 0.5) * 10.0;
        var env = normT * Math.exp((-t * t) / (2 * sigma * sigma)) * tAmpScale;
        var px = pad + u * leftW;
        if (i === 0) ctx2d.moveTo(px, tMidY - env);
        else ctx2d.lineTo(px, tMidY - env);
      }
      for (var j = 160; j >= 0; j--) {
        var u2 = j / 160;
        var t2 = (u2 - 0.5) * 10.0;
        var env2 = normT * Math.exp((-t2 * t2) / (2 * sigma * sigma)) * tAmpScale;
        ctx2d.lineTo(pad + u2 * leftW, tMidY + env2);
      }
      ctx2d.stroke();

      ctx2d.strokeStyle = p.ink;
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      for (var k = 0; k <= 240; k++) {
        var uk = k / 240;
        var tk = (uk - 0.5) * 10.0;
        var envk = normT * Math.exp((-tk * tk) / (2 * sigma * sigma));
        var yk = tMidY - envk * Math.cos(omega * tk - phase) * tAmpScale;
        if (k === 0) ctx2d.moveTo(pad + uk * leftW, yk);
        else ctx2d.lineTo(pad + uk * leftW, yk);
      }
      ctx2d.stroke();
      ctx2d.restore();

      // Bottom-left: spectrum
      var specBaseY = botY + botH * 0.88;
      var specScale = botH * 0.64;
      var normW = Math.pow((sigma * sigma) / Math.PI, 0.25);
      ctx2d.strokeStyle = p.accent;
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      for (var m = 0; m <= 160; m++) {
        var um = m / 160;
        var wm = -3.0 + um * 21.0;
        var diff = wm - omega;
        var mag = normW * Math.exp(-0.5 * sigma * sigma * diff * diff);
        var py = specBaseY - mag * specScale;
        if (m === 0) ctx2d.moveTo(pad + um * leftW, py);
        else ctx2d.lineTo(pad + um * leftW, py);
      }
      ctx2d.stroke();

      // Right: Wigner ellipse
      var rH = height - 2 * pad;
      var cx = rightX + rightW * 0.5;
      var cy = pad + rH * (1.0 - (omega + 3.0) / 21.0);
      var rxPx = (dtStd / 10.0) * rightW;
      var ryPx = (dwStd / 21.0) * rH;
      // The level sets of exp(-t²/σ² - σ²(ω-ω₀)²) have the same aspect
      // ratio as the red standard-deviation contour, also in the CPU renderer.
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.rect(rightX, pad, rightW, rH);
      ctx2d.clip();
      ctx2d.strokeStyle = hexWithAlpha(p.border, 0.5);
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(cx, pad);
      ctx2d.lineTo(cx, pad + rH);
      ctx2d.moveTo(rightX, pad + rH * 18 / 21);
      ctx2d.lineTo(rightX + rightW, pad + rH * 18 / 21);
      ctx2d.stroke();
      ctx2d.strokeStyle = hexWithAlpha(p.accent, 0.6);
      ctx2d.setLineDash([4, 4]);
      ctx2d.beginPath();
      ctx2d.moveTo(rightX, cy);
      ctx2d.lineTo(rightX + rightW, cy);
      ctx2d.stroke();
      ctx2d.save();
      ctx2d.translate(cx, cy);
      ctx2d.scale(rxPx, ryPx);
      var grad = ctx2d.createRadialGradient(0, 0, 0, 0, 0, 3.5);
      for (var step = 0; step <= 24; step++) {
        var u = step / 24;
        var alpha = Math.exp(-0.5 * 3.5 * 3.5 * u * u);
        grad.addColorStop(u, hexWithAlpha(u < 0.22 ? p.accent : p.secondary, alpha * 0.83));
      }
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(-3.5, -3.5, 7, 7);
      ctx2d.restore();
      ctx2d.strokeStyle = hexWithAlpha(p.ink, 0.64);
      ctx2d.beginPath();
      ctx2d.ellipse(cx, cy, rxPx * 2, ryPx * 2, 0, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
      ctx2d.strokeStyle = p.alert;
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.ellipse(cx, cy, rxPx, ryPx, 0, 0, Math.PI * 2);
      ctx2d.stroke();
      if (state.testActive) {
        var dx = Math.min(rightW * 2, state.testDt / 10 * rightW);
        var dy = Math.min(rH * 2, state.testDw / 21 * rH);
        var tint = state.testDt * state.testDw < 0.5 - 1e-6 ? p.alert : p.secondary;
        ctx2d.strokeStyle = tint;
        ctx2d.lineWidth = 1.5;
        ctx2d.fillStyle = hexWithAlpha(tint, 0.13);
        ctx2d.fillRect(cx - dx, cy - dy, 2 * dx, 2 * dy);
        ctx2d.strokeRect(cx - dx, cy - dy, 2 * dx, 2 * dy);
      }
      ctx2d.restore();
    }

    var stage = Core.createGLStage(canvas, {
      fragmentSrc: fragmentSrc,
      autoPlay: true,
      onRender: function (ctx, timeSec) {
        if (!ctx.isWebGL) return;
        uploadThemeUniforms(ctx);
        ctx.setUniform2f('u_res', ctx.width, ctx.height);
        ctx.setUniform1f('u_time', timeSec);
        ctx.setUniform1f('u_sigma', state.sigma);
        ctx.setUniform1f('u_omega', state.omega);
        ctx.setUniform3f('u_testBox', state.testDt, state.testDw, state.testActive);
        ctx.drawQuad();
      },
      onFallback: renderFallback
    });
    if (stage) activeStages.push(stage);

    if (sigmaSlider) {
      sigmaSlider.addEventListener('input', function () {
        state.sigma = clamp(parseFloat(sigmaSlider.value) || 0.9, 0.25, 2.5);
        syncReadouts();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    if (omegaSlider) {
      omegaSlider.addEventListener('input', function () {
        state.omega = clamp(parseFloat(omegaSlider.value) || 6.0, 2.0, 14.0);
        syncReadouts();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    var isPlaying = true;
    if (playBtn) {
      updatePlayButton(playBtn, isPlaying);
      playBtn.addEventListener('click', function () {
        if (stage && typeof stage.isPaused === 'function' && typeof stage.setPaused === 'function') {
          stage.setPaused(!stage.isPaused());
          isPlaying = !stage.isPaused();
        } else {
          isPlaying = !isPlaying;
        }
        updatePlayButton(playBtn, isPlaying);
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    function runBoundVerification() {
      var dt = testDtInput ? parseFloat(testDtInput.value) : NaN;
      var dw = testDwInput ? parseFloat(testDwInput.value) : NaN;
      if (!isFinite(dt) || !isFinite(dw) || dt <= 0 || dw <= 0) {
        state.testActive = 0.0;
        if (testResultEl) {
          testResultEl.classList.remove('is-correct');
          testResultEl.classList.add('is-wrong');
          testResultEl.textContent = '请输入大于 0 的有效正数 Δt 与 Δω。';
        }
        if (stage && stage.triggerRender) stage.triggerRender();
        return;
      }

      state.testActive = 1.0;
      state.testDt = dt;
      state.testDw = dw;
      var product = dt * dw;

      if (testResultEl) {
        if (product < 0.5 - 1e-6) {
          testResultEl.classList.remove('is-correct');
          testResultEl.classList.add('is-wrong');
          testResultEl.textContent =
            'Δt · Δω = ' +
            product.toFixed(4) +
            '，小于 0.5。这对宽度无法由同一个非零信号同时达到。';
        } else {
          testResultEl.classList.remove('is-wrong');
          testResultEl.classList.add('is-correct');
          var ratio = product / 0.5;
          if (Math.abs(product - 0.5) <= 1e-4) {
            testResultEl.textContent =
              'Δt · Δω = ' +
              product.toFixed(4) +
              '，达到高斯波包的最小宽度乘积。';
          } else {
            testResultEl.textContent =
              'Δt · Δω = ' +
              product.toFixed(4) +
              '，是下界 0.5 的 ' +
              ratio.toFixed(2) +
              ' 倍。';
          }
        }
      }
      if (stage && stage.triggerRender) stage.triggerRender();
    }

    if (testBtn) {
      testBtn.addEventListener('click', runBoundVerification);
    }
    var onEnterTest = function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        runBoundVerification();
      }
    };
    if (testDtInput) testDtInput.addEventListener('keydown', onEnterTest);
    if (testDwInput) testDwInput.addEventListener('keydown', onEnterTest);
  }

  /* ========================================================================
   * Plate 4: 8-Point Convolution & Plancherel Verifier
   * ======================================================================== */
  function initPlate4(Core) {
    var canvas = document.getElementById('canvas-convolution-lab');
    if (!canvas) return;

    var xInputs = [];
    for (var i = 0; i < 8; i++) {
      xInputs.push(document.getElementById('conv-x-' + i));
    }

    var presetBtns = document.querySelectorAll('.conv-preset-btn');
    var kernelSelect = document.getElementById('conv-kernel-select');
    var playBtn = document.getElementById('conv-play-btn');
    var energyTimeEl = document.getElementById('conv-energy-time');
    var energyFreqEl = document.getElementById('conv-energy-freq');
    var diffValEl = document.getElementById('conv-diff-val');
    var output = document.getElementById('conv-output');
    var outputCells = Array.from({ length: 8 }, function () {
      var cell = document.createElement('span');
      if (output) output.appendChild(cell);
      return cell;
    });

    var PRESETS = {
      impulse: [1, 0, 0, 0, 0, 0, 0, 0],
      cosine: [2, 1.4, 0, -1.4, -2, -1.4, 0, 1.4],
      box: [2, 2, 2, 2, 0, 0, 0, 0],
      ramp: [-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2]
    };

    var KERNELS = {
      lowpass: [0.34, 0.33, 0, 0, 0, 0, 0, 0.33],
      highpass: [1, -0.5, 0, 0, 0, 0, 0, -0.5],
      gaussian: [0.45, 0.22, 0.05, 0.005, 0, 0.005, 0.05, 0.22],
      shift: [0, 0, 1, 0, 0, 0, 0, 0]
    };

    var xArr = new Array(8);
    var yArr = new Array(8);
    var magX = new Array(8);
    var magH = new Array(8);
    var texBytes = new Uint8Array(8 * 4);

    var metrics = {
      rangeXY: 5.0,
      specMax: 8.0,
      hMax: 1.25,
      eTime: 0,
      eFreq: 0,
      diff: 0,
      texDirty: true
    };

    function readInputsIntoX() {
      var hasAnyInput = false;
      for (var n = 0; n < 8; n++) {
        var inp = xInputs[n];
        if (inp) {
          hasAnyInput = true;
          var val = parseFloat(inp.value);
          xArr[n] = isFinite(val) ? clamp(val, -5, 5) : 0;
        } else {
          xArr[n] = PRESETS.impulse[n];
        }
      }
      if (!hasAnyInput) {
        for (var m = 0; m < 8; m++) xArr[m] = PRESETS.impulse[m];
      }
    }

    function applyPreset(name) {
      var vals = PRESETS[name] || PRESETS.impulse;
      for (var n = 0; n < 8; n++) {
        xArr[n] = vals[n];
        if (xInputs[n]) xInputs[n].value = String(vals[n]);
      }
    }

    function recompute() {
      var kName = kernelSelect && KERNELS[kernelSelect.value] ? kernelSelect.value : 'lowpass';
      var h = KERNELS[kName];

      var xRe = new Array(8);
      var xIm = new Array(8);
      var hRe = new Array(8);
      var hIm = new Array(8);
      for (var n = 0; n < 8; n++) {
        xRe[n] = xArr[n];
        xIm[n] = 0;
        hRe[n] = h[n];
        hIm[n] = 0;
      }

      Core.FFT.fft1d(xRe, xIm);
      Core.FFT.fft1d(hRe, hIm);

      var yRe = new Array(8);
      var yIm = new Array(8);
      var eTime = 0;
      var eFreqSum = 0;
      var maxAbsX = 0;
      var maxMagX = 0;
      var maxMagH = 0;

      for (var k = 0; k < 8; k++) {
        eTime += xArr[k] * xArr[k];
        var mx2 = xRe[k] * xRe[k] + xIm[k] * xIm[k];
        eFreqSum += mx2;
        magX[k] = Math.sqrt(mx2);
        magH[k] = Math.sqrt(hRe[k] * hRe[k] + hIm[k] * hIm[k]);
        if (Math.abs(xArr[k]) > maxAbsX) maxAbsX = Math.abs(xArr[k]);
        if (magX[k] > maxMagX) maxMagX = magX[k];
        if (magH[k] > maxMagH) maxMagH = magH[k];

        yRe[k] = xRe[k] * hRe[k] - xIm[k] * hIm[k];
        yIm[k] = xRe[k] * hIm[k] + xIm[k] * hRe[k];
      }

      Core.FFT.ifft1d(yRe, yIm);

      var maxAbsY = 0;
      for (var m = 0; m < 8; m++) {
        yArr[m] = yRe[m];
        outputCells[m].textContent = 'y[' + m + '] ' + Number(yRe[m].toFixed(4));
        if (Math.abs(yArr[m]) > maxAbsY) maxAbsY = Math.abs(yArr[m]);
      }

      metrics.eTime = eTime;
      metrics.eFreq = eFreqSum / 8.0;
      metrics.diff = Math.abs(metrics.eTime - metrics.eFreq);
      metrics.rangeXY = Math.max(5.0, maxAbsX, maxAbsY);
      metrics.specMax = Math.max(6.0, maxMagX * 1.12);
      metrics.hMax = Math.max(1.25, maxMagH * 1.12);

      for (var j = 0; j < 8; j++) {
        var normX = clamp(xArr[j] / metrics.rangeXY, -1.0, 1.0) * 0.5 + 0.5;
        var normY = clamp(yArr[j] / metrics.rangeXY, -1.0, 1.0) * 0.5 + 0.5;
        var normMX = clamp(magX[j] / metrics.specMax, 0.0, 1.0);
        var normMH = clamp(magH[j] / metrics.hMax, 0.0, 1.0);

        texBytes[j * 4 + 0] = Math.round(normX * 254);
        texBytes[j * 4 + 1] = Math.round(normMX * 255);
        texBytes[j * 4 + 2] = Math.round(normMH * 255);
        texBytes[j * 4 + 3] = Math.round(normY * 254);
      }
      metrics.texDirty = true;

      if (energyTimeEl) energyTimeEl.textContent = metrics.eTime.toFixed(4);
      if (energyFreqEl) energyFreqEl.textContent = metrics.eFreq.toFixed(4);
      if (diffValEl) diffValEl.textContent = metrics.diff.toFixed(6);
    }

    readInputsIntoX();
    recompute();

    var fragmentSrc = [
      GL_PRECISION_HEADER,
      GL_PALETTE_DECL,
      'uniform vec2 u_res;',
      'uniform float u_time;',
      'uniform sampler2D u_convTex;',
      'uniform float u_hUnity;',
      'uniform float u_playing;',
      '',
      'float gridLine(float coord, float stepSize, float px) {',
      '  float g = abs(fract(coord / stepSize - 0.5) - 0.5) * stepSize;',
      '  return 1.0 - smoothstep(0.0, px * 1.4, g);',
      '}',
      '',
      'float decodeSigned(float v) {',
      '  return (v * 255.0 / 254.0) * 2.0 - 1.0;',
      '}',
      '',
      'vec3 drawBiBars(vec2 luv, vec2 panelPx, vec3 barCol, float isInput) {',
      '  vec3 c = u_colBg;',
      '  float gx = gridLine(luv.x * 8.0, 1.0, panelPx.x * 8.0);',
      '  float gy = gridLine(luv.y - 0.5, 0.2, panelPx.y);',
      '  c = mix(c, u_colGrid, max(gx * 0.65, gy * 0.85));',
      '',
      '  float zeroAxis = 1.0 - smoothstep(0.0, panelPx.y * 1.6, abs(luv.y - 0.5));',
      '  c = mix(c, u_colBorder, zeroAxis);',
      '',
      '  float bin = clamp(floor(luv.x * 8.0), 0.0, 7.0);',
      '  float cellX = fract(luv.x * 8.0);',
      '  vec4 tex = texture2D(u_convTex, vec2((bin + 0.5) / 8.0, 0.5));',
      '  float val = isInput > 0.5 ? decodeSigned(tex.r) : decodeSigned(tex.a);',
      '  float barY = 0.5 + val * 0.42;',
      '  float yLo = min(0.5, barY);',
      '  float yHi = max(0.5, barY);',
      '',
      '  float inX = smoothstep(0.14, 0.19, cellX) * (1.0 - smoothstep(0.81, 0.86, cellX));',
      '  float inY = smoothstep(yLo - panelPx.y, yLo + panelPx.y, luv.y) * (1.0 - smoothstep(yHi - panelPx.y, yHi + panelPx.y, luv.y));',
      '  float nonZero = smoothstep(0.004, 0.015, abs(val));',
      '  float body = inX * inY * nonZero;',
      '  float grad = 0.22 * (1.0 - clamp(abs(luv.y - 0.5) / max(abs(barY - 0.5), 0.02), 0.0, 1.0));',
      '  c = mix(c, mix(barCol, u_colInk, grad), body * 0.88);',
      '',
      '  if (abs(val) > 0.012) {',
      '    float capDist = abs(luv.y - barY);',
      '    float cap = inX * (1.0 - smoothstep(0.0, panelPx.y * 2.2, capDist));',
      '    c = mix(c, u_colInk, cap * 0.88);',
      '  }',
      '  float stemDist = length(vec2((cellX - 0.5) / (panelPx.x * 8.0), (luv.y - 0.5) / panelPx.y));',
      '  float dotMask = 1.0 - smoothstep(2.2, 3.6, stemDist);',
      '  c = mix(c, u_colInk, dotMask * 0.78);',
      '  return c;',
      '}',
      '',
      'void main() {',
      '  vec2 uv = v_uv;',
      '  vec2 res = max(u_res, vec2(320.0, 180.0));',
      '  float pxU = 1.0 / res.x;',
      '  float pxV = 1.0 / res.y;',
      '  vec3 col = u_colBg;',
      '',
      '  float b1 = 0.324;',
      '  float b2 = 0.340;',
      '  float b3 = 0.660;',
      '  float b4 = 0.676;',
      '',
      '  if (uv.x < b1) {',
      '    vec2 luv = vec2(uv.x / b1, uv.y);',
      '    vec2 pPx = vec2(1.0 / (b1 * res.x), pxV);',
      '    col = drawBiBars(luv, pPx, u_colAccent, 1.0);',
      '  } else if (uv.x > b2 && uv.x < b3) {',
      '    vec2 luv = vec2((uv.x - b2) / (b3 - b2), uv.y);',
      '    float panelW = (b3 - b2) * res.x;',
      '    float pxX = 1.0 / panelW;',
      '    float gx = gridLine(luv.x * 8.0, 1.0, pxX * 8.0);',
      '    float gy = gridLine(luv.y - 0.14, 0.20, pxV);',
      '    col = mix(col, u_colGrid, max(gx * 0.65, gy * 0.85));',
      '',
      '    float baseY = 0.14;',
      '    float plotH = 0.74;',
      '    float baseLine = 1.0 - smoothstep(0.0, pxV * 1.6, abs(luv.y - baseY));',
      '    float dcAxis = 1.0 - smoothstep(0.0, pxX * 1.6, abs(luv.x - (4.5 / 8.0)));',
      '    col = mix(col, u_colBorder, max(baseLine, dcAxis * 0.75));',
      '',
      '    float unityY = baseY + u_hUnity * plotH;',
      '    float unityLine = 1.0 - smoothstep(0.0, pxV * 1.3, abs(luv.y - unityY));',
      '    col = mix(col, u_colAlert, unityLine * step(0.42, fract(luv.x * 32.0)) * 0.72);',
      '',
      '    float bin = clamp(floor(luv.x * 8.0), 0.0, 7.0);',
      '    float sbin = mod(bin + 4.0, 8.0);',
      '    float cellX = fract(luv.x * 8.0);',
      '    vec4 tex = texture2D(u_convTex, vec2((sbin + 0.5) / 8.0, 0.5));',
      '',
      '    float sweepX = fract(u_time * 0.38);',
      '    float dSweep = (luv.x - sweepX) * 5.0;',
      '    float pulse = u_playing > 0.5 ? exp(-dSweep * dSweep) : 0.0;',
      '',
      '    float barTop = baseY + tex.g * plotH;',
      '    float inX = smoothstep(0.14, 0.19, cellX) * (1.0 - smoothstep(0.81, 0.86, cellX));',
      '    float inY = smoothstep(baseY - pxV, baseY + pxV, luv.y) * (1.0 - smoothstep(barTop - pxV, barTop + pxV, luv.y));',
      '    float hFrac = clamp((luv.y - baseY) / max(barTop - baseY, 0.02), 0.0, 1.0);',
      '    vec3 specCol = mix(u_colAccent, u_colInk, 0.16 * (1.0 - hFrac));',
      '    specCol = mix(specCol, u_colAlert, pulse * 0.35);',
      '    col = mix(col, specCol, inX * inY * 0.78);',
      '',
      '    float attenH = clamp(tex.b / max(u_hUnity, 0.01), 0.0, 1.25);',
      '    float prodTop = baseY + min(tex.g * attenH, 1.05) * plotH;',
      '    float inProdX = smoothstep(0.32, 0.37, cellX) * (1.0 - smoothstep(0.63, 0.68, cellX));',
      '    float inProdY = smoothstep(baseY - pxV, baseY + pxV, luv.y) * (1.0 - smoothstep(prodTop - pxV, prodTop + pxV, luv.y));',
      '    col = mix(col, u_colSecondary, inProdX * inProdY * 0.82);',
      '',
      '    float fIdx = clamp(luv.x * 8.0 - 0.5, 0.0, 7.0);',
      '    float i0 = floor(fIdx);',
      '    float i1 = min(i0 + 1.0, 7.0);',
      '    float f = fIdx - i0;',
      '    float sb0 = mod(i0 + 4.0, 8.0);',
      '    float sb1 = mod(i1 + 4.0, 8.0);',
      '    float h0 = texture2D(u_convTex, vec2((sb0 + 0.5) / 8.0, 0.5)).b;',
      '    float h1 = texture2D(u_convTex, vec2((sb1 + 0.5) / 8.0, 0.5)).b;',
      '    float hCurve = baseY + mix(h0, h1, f) * plotH;',
      '    float slope = abs(h1 - h0) * plotH * 8.0 * (pxX / pxV);',
      '    float distH = abs(luv.y - hCurve) / sqrt(1.0 + slope * slope);',
      '    float hGlow = exp(-distH / max(pxV * 4.5, 1e-4));',
      '    float hStroke = 1.0 - smoothstep(1.0 * pxV, 2.5 * pxV, distH);',
      '    vec3 curveCol = mix(u_colInk, u_colSecondary, 0.25 + 0.35 * pulse);',
      '    col = mix(col, curveCol, clamp(hGlow * 0.16, 0.0, 1.0));',
      '    col = mix(col, curveCol, clamp(hStroke, 0.0, 1.0));',
      '',
      '    col = mix(col, u_colAccent, clamp(pulse * 0.08 * step(baseY, luv.y), 0.0, 1.0));',
      '  } else if (uv.x > b4) {',
      '    vec2 luv = vec2((uv.x - b4) / (1.0 - b4), uv.y);',
      '    vec2 pPx = vec2(1.0 / ((1.0 - b4) * res.x), pxV);',
      '    col = drawBiBars(luv, pPx, u_colSecondary, 0.0);',
      '  } else {',
      '    float midX = (uv.x < 0.5) ? 0.332 : 0.668;',
      '    float dLine = 1.0 - smoothstep(0.0, pxU * 2.0, abs(uv.x - midX));',
      '    col = mix(col, u_colBorder, dLine);',
      '    if (u_playing > 0.5) {',
      '      float travel = fract(u_time * 0.55 + (uv.x > 0.5 ? 0.5 : 0.0));',
      '      float dotY = 0.5 + 0.25 * sin(travel * 6.28318);',
      '      float dDot = length(vec2((uv.x - midX) / pxU, (uv.y - dotY) / pxV));',
      '      vec3 dotCol = uv.x < 0.5 ? u_colAccent : u_colSecondary;',
      '      col = mix(col, dotCol, clamp(exp(-dDot * 0.38) * 0.65, 0.0, 1.0));',
      '    }',
      '  }',
      '',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    function renderFallback(ctx2d, width, height, timeSec) {
      var p = activeTheme.hex;
      ctx2d.fillStyle = p.bg;
      ctx2d.fillRect(0, 0, width, height);

      var pad = 10;
      var gap = 12;
      var boxW = (width - pad * 2 - gap * 2) / 3;
      var boxH = height - pad * 2;
      var x0 = pad;
      var x1 = pad + boxW + gap;
      var x2 = pad + (boxW + gap) * 2;

      drawPanelGrid2D(ctx2d, x0, pad, boxW, boxH, 8, 4);
      drawPanelGrid2D(ctx2d, x1, pad, boxW, boxH, 8, 4);
      drawPanelGrid2D(ctx2d, x2, pad, boxW, boxH, 8, 4);

      function drawBars2D(bx, arr, color) {
        var zeroY = pad + boxH * 0.5;
        ctx2d.strokeStyle = p.border;
        ctx2d.beginPath();
        ctx2d.moveTo(bx, zeroY);
        ctx2d.lineTo(bx + boxW, zeroY);
        ctx2d.stroke();

        var bw = (boxW / 8) * 0.64;
        ctx2d.fillStyle = color;
        for (var n = 0; n < 8; n++) {
          var v = arr[n] / metrics.rangeXY;
          var bh = v * boxH * 0.42;
          var rx = bx + (n + 0.18) * (boxW / 8);
          if (bh >= 0) {
            ctx2d.fillRect(rx, zeroY - bh, bw, bh);
          } else {
            ctx2d.fillRect(rx, zeroY, bw, -bh);
          }
        }
      }

      drawBars2D(x0, xArr, p.accent);
      drawBars2D(x2, yArr, p.secondary);

      var baseY = pad + boxH * 0.86;
      var plotH = boxH * 0.72;
      var bw = (boxW / 8) * 0.64;
      var sweep = (timeSec * 0.38) % 1;
      for (var i = 0; i < 8; i++) {
        var sbin = (i + 4) % 8;
        var hMag = (magX[sbin] / metrics.specMax) * plotH;
        var rx = x1 + (i + 0.18) * (boxW / 8);
        var dist = Math.abs((i + 0.5) / 8 - sweep);
        ctx2d.fillStyle = dist < 0.12 ? p.alert : p.accent;
        ctx2d.fillRect(rx, baseY - hMag, bw, hMag);
      }

      ctx2d.strokeStyle = p.ink;
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      for (var j = 0; j < 8; j++) {
        var sb = (j + 4) % 8;
        var px = x1 + (j + 0.5) * (boxW / 8);
        var py = baseY - (magH[sb] / metrics.hMax) * plotH;
        if (j === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.stroke();
    }

    var convTex = null;
    var isPlaying = true;

    var stage = Core.createGLStage(canvas, {
      fragmentSrc: fragmentSrc,
      autoPlay: true,
      onInit: function (ctx) {
        if (!ctx.isWebGL) return;
        ctx.gl.pixelStorei(ctx.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
        convTex = ctx.createDataTexture(8, 1, texBytes, 'NEAREST');
        metrics.texDirty = false;
      },
      onRender: function (ctx, timeSec) {
        if (!ctx.isWebGL) return;
        if (metrics.texDirty && convTex) {
          ctx.updateDataTexture(convTex, 8, 1, texBytes);
          metrics.texDirty = false;
        }
        uploadThemeUniforms(ctx);
        ctx.setUniform2f('u_res', ctx.width, ctx.height);
        ctx.setUniform1f('u_time', timeSec);
        ctx.setUniform1f('u_hUnity', 1.0 / metrics.hMax);
        ctx.setUniform1f('u_playing', isPlaying ? 1.0 : 0.0);
        if (convTex) ctx.setUniformTexture('u_convTex', convTex, 0);
        ctx.drawQuad();
      },
      onFallback: renderFallback
    });
    if (stage) activeStages.push(stage);

    for (var idx = 0; idx < xInputs.length; idx++) {
      if (!xInputs[idx]) continue;
      xInputs[idx].addEventListener('input', function () {
        setActiveButton(presetBtns, null);
        readInputsIntoX();
        recompute();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
      xInputs[idx].addEventListener('change', function () {
        this.value = String(xArr[xInputs.indexOf(this)]);
      });
    }

    for (var b = 0; b < presetBtns.length; b++) {
      presetBtns[b].addEventListener('click', function () {
        var name = this.getAttribute('data-preset');
        setActiveButton(presetBtns, this);
        applyPreset(name);
        recompute();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    if (kernelSelect) {
      kernelSelect.addEventListener('change', function () {
        recompute();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    if (playBtn) {
      updatePlayButton(playBtn, isPlaying);
      playBtn.addEventListener('click', function () {
        if (stage && typeof stage.isPaused === 'function' && typeof stage.setPaused === 'function') {
          stage.setPaused(!stage.isPaused());
          isPlaying = !stage.isPaused();
        } else {
          isPlaying = !isPlaying;
        }
        updatePlayButton(playBtn, isPlaying);
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }
  }

  /* ========================================================================
   * Plate 5: 2D Fourier / MRI k-Space & DNA Diffraction
   * ======================================================================== */
  function initPlate5(Core) {
    var canvas = document.getElementById('canvas-kspace-lab');
    if (!canvas) return;

    var specimenBtns = document.querySelectorAll('.kspace-specimen-btn');
    var filterBtns = document.querySelectorAll('.kspace-filter-btn');
    var radiusSlider = document.getElementById('kspace-radius-slider');
    var radiusValEl = document.getElementById('kspace-radius-val');
    var strideSlider = document.getElementById('kspace-stride-slider');
    var strideValEl = document.getElementById('kspace-stride-val');
    var clearPaintBtn = document.getElementById('kspace-clear-paint-btn');
    var playBtn = document.getElementById('kspace-play-btn');
    var energyRetainedEl = document.getElementById('kspace-energy-retained');

    var SIZE = 64;
    var TOTAL = SIZE * SIZE;

    var state = {
      specimen: 'mri',
      filterMode: 'lowpass',
      radius: radiusSlider ? clamp(parseFloat(radiusSlider.value) || 18, 4, 32) : 18,
      stride: strideSlider ? clamp(Math.round(parseFloat(strideSlider.value) || 1), 1, 4) : 1
    };

    for (var sb = 0; sb < specimenBtns.length; sb++) {
      if (specimenBtns[sb].classList.contains('is-active')) {
        state.specimen = specimenBtns[sb].getAttribute('data-specimen') || 'mri';
      }
    }
    for (var fb = 0; fb < filterBtns.length; fb++) {
      if (filterBtns[fb].classList.contains('is-active')) {
        state.filterMode = filterBtns[fb].getAttribute('data-filter') || 'lowpass';
      }
    }

    var src = new Float32Array(TOTAL);
    var origRe = new Float32Array(TOTAL);
    var origIm = new Float32Array(TOTAL);
    var shiftRe = new Float32Array(TOTAL);
    var shiftIm = new Float32Array(TOTAL);
    var logSpecNorm = new Float32Array(TOTAL);
    var filtShiftRe = new Float32Array(TOTAL);
    var filtShiftIm = new Float32Array(TOTAL);
    var recon = new Float32Array(TOTAL);
    var activeMask = new Uint8Array(TOTAL);
    var paintZeroMask = new Uint8Array(TOTAL);
    var texBytes = new Uint8Array(TOTAL * 4);

    var totalEnergy = 1.0;
    var texDirty = true;
    var isPlaying = true;

    function smoothstepJS(edge0, edge1, x) {
      var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
      return t * t * (3 - 2 * t);
    }

    function ellipseDist(px, py, cx, cy, rx, ry, angle) {
      var dx = px - cx;
      var dy = py - cy;
      var c = Math.cos(angle);
      var s = Math.sin(angle);
      var u = (dx * c + dy * s) / rx;
      var v = (-dx * s + dy * c) / ry;
      return Math.sqrt(u * u + v * v);
    }

    function buildSpecimen(kind) {
      for (var y = 0; y < SIZE; y++) {
        var ny = (y - 31.5) / 32.0;
        for (var x = 0; x < SIZE; x++) {
          var nx = (x - 31.5) / 32.0;
          var val = 0.0;

          if (kind === 'mri') {
            var skull = ellipseDist(nx, ny, 0, 0, 0.78, 0.88, 0);
            var outer = 1.0 - smoothstepJS(0.95, 1.03, skull);
            var inner = 1.0 - smoothstepJS(0.79, 0.86, skull);
            var skullRing = Math.max(0, outer - inner);

            var brainCore = 1.0 - smoothstepJS(0.74, 0.81, skull);
            var cortex = 0.44 + 0.08 * Math.cos(13.0 * nx) * Math.cos(13.0 * ny);
            var whiteMatter = 1.0 - smoothstepJS(0.56, 0.66, ellipseDist(nx, ny, 0, 0.02, 0.54, 0.64, 0));
            val = skullRing * 0.92 + brainCore * cortex + whiteMatter * 0.16;

            var vL = 1.0 - smoothstepJS(0.85, 1.05, ellipseDist(nx, ny, -0.15, -0.05, 0.10, 0.24, 0.32));
            var vR = 1.0 - smoothstepJS(0.85, 1.05, ellipseDist(nx, ny, 0.15, -0.05, 0.10, 0.24, -0.32));
            val -= (vL + vR) * 0.48;

            var lesion = 1.0 - smoothstepJS(0.65, 1.05, ellipseDist(nx, ny, 0.22, 0.24, 0.11, 0.09, -0.4));
            var ridge = 1.0 - smoothstepJS(0.6, 1.05, ellipseDist(nx, ny, -0.22, 0.18, 0.05, 0.18, 0.6));
            val += lesion * 0.42 + ridge * 0.22;
          } else if (kind === 'dna') {
            var amp = 0.19;
            var kHelix = 2.6 * Math.PI;
            var x1 = amp * Math.sin(kHelix * ny);
            var x2 = amp * Math.sin(kHelix * ny + 0.75 * Math.PI);
            var d1 = Math.abs(nx - x1);
            var d2 = Math.abs(nx - x2);
            var strand1 = 1.0 - smoothstepJS(0.032, 0.068, d1);
            var strand2 = 1.0 - smoothstepJS(0.032, 0.068, d2);
            var vEnv = 1.0 - smoothstepJS(0.76, 0.88, Math.abs(ny));
            var rungs = 0.5 + 0.5 * Math.cos(20.0 * Math.PI * ny);
            var insideHelix = 1.0 - smoothstepJS(Math.max(0.04, Math.abs(x1 - x2) * 0.5), Math.max(0.06, Math.abs(x1 - x2) * 0.5 + 0.04), Math.abs(nx - 0.5 * (x1 + x2)));
            val = vEnv * Math.max(Math.max(strand1, strand2), insideHelix * rungs * 0.68);
          } else if (kind === 'lattice') {
            var c = Math.cos(0.18);
            var s = Math.sin(0.18);
            var rx = nx * c + ny * s;
            var ry = -nx * s + ny * c;
            var pitch = 0.25;
            var gx = ((rx / pitch + 10.5) % 1.0) - 0.5;
            var gy = ((ry / pitch + 10.5) % 1.0) - 0.5;
            var dAtom = Math.sqrt(gx * gx + gy * gy) * pitch;
            var atom = Math.exp(-(dAtom * dAtom) / (2.0 * 0.034 * 0.034));
            var win = 1.0 - smoothstepJS(0.78, 0.90, Math.sqrt(nx * nx + ny * ny));
            val = atom * win;
          } else {
            var r = Math.sqrt(nx * nx + ny * ny);
            var winR = 1.0 - smoothstepJS(0.80, 0.90, r);
            val = (0.5 + 0.5 * Math.cos(28.0 * r * r)) * winR;
          }

          src[y * SIZE + x] = clamp(val, 0.0, 1.0);
        }
      }

      for (var i = 0; i < TOTAL; i++) {
        origRe[i] = src[i];
        origIm[i] = 0;
      }
      Core.FFT.fft2d(origRe, origIm, SIZE);
      shiftRe = Core.FFT.fftShift2d(origRe, SIZE);
      shiftIm = Core.FFT.fftShift2d(origIm, SIZE);

      totalEnergy = 0;
      var maxMag = 0;
      var mags = new Float32Array(TOTAL);
      for (var k = 0; k < TOTAL; k++) {
        var m2 = shiftRe[k] * shiftRe[k] + shiftIm[k] * shiftIm[k];
        totalEnergy += m2;
        var m = Math.sqrt(m2);
        mags[k] = m;
        if (m > maxMag) maxMag = m;
      }
      var logMax = Math.log(1.0 + 4.0 * maxMag);
      if (logMax < 1e-6) logMax = 1.0;
      for (var p = 0; p < TOTAL; p++) {
        logSpecNorm[p] = clamp(Math.log(1.0 + 4.0 * mags[p]) / logMax, 0.0, 1.0);
      }
    }

    function applyFilterAndIFFT() {
      var rLimit = state.radius;
      var stride = state.stride;
      var mode = state.filterMode;
      if (strideSlider) strideSlider.disabled = mode !== 'undersample';
      if (radiusSlider) radiusSlider.disabled = mode === 'undersample';
      var keptEnergy = 0;

      for (var ky = 0; ky < SIZE; ky++) {
        var dy = ky - 32;
        var lineKept = Math.abs(dy) % stride === 0;
        for (var kx = 0; kx < SIZE; kx++) {
          var idx = ky * SIZE + kx;
          var dx = kx - 32;
          var r = Math.sqrt(dx * dx + dy * dy);
          var keep = true;

          if (mode === 'lowpass') {
            keep = r <= rLimit;
          } else if (mode === 'highpass') {
            keep = r >= rLimit;
          } else {
            keep = lineKept;
          }

          if (paintZeroMask[idx]) keep = false;
          activeMask[idx] = keep ? 1 : 0;

          if (keep) {
            var re = shiftRe[idx];
            var im = shiftIm[idx];
            filtShiftRe[idx] = re;
            filtShiftIm[idx] = im;
            keptEnergy += re * re + im * im;
          } else {
            filtShiftRe[idx] = 0;
            filtShiftIm[idx] = 0;
          }
        }
      }

      var unshiftRe = Core.FFT.fftShift2d(filtShiftRe, SIZE);
      var unshiftIm = Core.FFT.fftShift2d(filtShiftIm, SIZE);
      Core.FFT.ifft2d(unshiftRe, unshiftIm, SIZE);

      var isHighpass = mode === 'highpass';
      for (var i = 0; i < TOTAL; i++) {
        var rv = unshiftRe[i];
        var disp = isHighpass ? clamp(Math.abs(rv) * 2.2, 0.0, 1.0) : clamp(rv, 0.0, 1.0);
        recon[i] = disp;
        texBytes[i * 4 + 0] = Math.round(disp * 255);
        texBytes[i * 4 + 1] = Math.round(logSpecNorm[i] * 255);
        texBytes[i * 4 + 2] = activeMask[i] ? 255 : 60;
        texBytes[i * 4 + 3] = 255;
      }

      texDirty = true;

      var pct = totalEnergy > 0 ? (100.0 * keptEnergy) / totalEnergy : 0.0;
      if (energyRetainedEl) energyRetainedEl.textContent = '保留谱能量 ' + pct.toFixed(1) + '%';
      if (radiusValEl) radiusValEl.textContent = String(state.radius);
      if (strideValEl) strideValEl.textContent = String(state.stride);
    }

    buildSpecimen(state.specimen);
    applyFilterAndIFFT();

    var fragmentSrc = [
      GL_PRECISION_HEADER,
      GL_PALETTE_DECL,
      'uniform vec2 u_res;',
      'uniform float u_time;',
      'uniform sampler2D u_ktex;',
      'uniform float u_filterMode;',
      'uniform float u_radius;',
      'uniform float u_stride;',
      'uniform float u_playing;',
      '',
      'void main() {',
      '  vec2 uv = v_uv;',
      '  vec2 res = max(u_res, vec2(320.0, 180.0));',
      '  float pxU = 1.0 / res.x;',
      '  float pxV = 1.0 / res.y;',
      '  vec3 col = u_colBg;',
      '',
      '  // Left chamber: Spatial Domain Reconstruction f(x, y)',
      '  if (uv.x < 0.49) {',
      '    vec2 luv = vec2(uv.x / 0.49, 1.0 - uv.y);',
      '    float reconVal = texture2D(u_ktex, luv).r;',
      '',
      '    col = mix(u_colBg, u_colInk, smoothstep(0.02, 0.96, reconVal));',
      '    if (u_filterMode > 0.5 && u_filterMode < 1.5) {',
      '      col = mix(col, u_colSecondary, smoothstep(0.08, 0.45, reconVal) * (1.0 - smoothstep(0.55, 0.92, reconVal)) * 0.25);',
      '    }',
      '',
      '    float gx = abs(fract(luv.x * 8.0 - 0.5) - 0.5) / 8.0;',
      '    float gy = abs(fract(luv.y * 8.0 - 0.5) - 0.5) / 8.0;',
      '    float grid = 1.0 - smoothstep(0.0, pxU * 2.5, min(gx, gy));',
      '    col = mix(col, u_colGrid, grid * 0.35);',
      '  }',
      '  // Right chamber: Centered 2D k-Space Spectrum |F(kx, ky)|',
      '  else if (uv.x > 0.51) {',
      '    vec2 ruv = vec2((uv.x - 0.51) / 0.49, 1.0 - uv.y);',
      '    vec4 tex = texture2D(u_ktex, ruv);',
      '    float spec = tex.g;',
      '    float mask = tex.b;',
      '',
      '    vec3 specCol = mix(u_colBg, u_colSecondary, smoothstep(0.02, 0.36, spec));',
      '    specCol = mix(specCol, u_colAccent, smoothstep(0.34, 0.72, spec));',
      '    specCol = mix(specCol, u_colInk, smoothstep(0.70, 0.98, spec));',
      '',
      '    float kept = smoothstep(0.45, 0.75, mask);',
      '    float hatchA = step(0.84, fract((ruv.x + ruv.y) * 26.0));',
      '    float hatchB = step(0.84, fract((ruv.x - ruv.y) * 26.0));',
      '    float crossHatch = max(hatchA, hatchB);',
      '    vec3 mutedCol = mix(u_colBg, specCol, 0.22);',
      '    mutedCol = mix(mutedCol, u_colBorder, crossHatch * 0.32);',
      '    mutedCol = mix(mutedCol, u_colAlert, 0.06);',
      '    col = mix(mutedCol, specCol, kept);',
      '',
      '    if (u_playing > 0.5) {',
      '      float sweepY = fract(u_time * 0.22);',
      '      float dSweep = abs(ruv.y - sweepY);',
      '      dSweep = min(dSweep, 1.0 - dSweep);',
      '      float beam = exp(-dSweep * 52.0);',
      '      col = mix(col, mix(u_colSecondary, u_colAccent, kept), clamp(beam * (0.14 + 0.14 * kept), 0.0, 1.0));',
      '    }',
      '',
      '    vec2 dc = vec2(32.5 / 64.0, 32.5 / 64.0);',
      '    float axisX = 1.0 - smoothstep(0.0, pxU * 2.2, abs(ruv.x - dc.x));',
      '    float axisY = 1.0 - smoothstep(0.0, pxV * 1.4, abs(ruv.y - dc.y));',
      '    col = mix(col, u_colBorder, max(axisX, axisY) * 0.55);',
      '',
      '    if (u_filterMode < 1.5) {',
      '      float rPx = length((ruv - dc) * 64.0);',
      '      float ringDist = abs(rPx - u_radius);',
      '      float ring = 1.0 - smoothstep(0.45, 1.15, ringDist);',
      '      vec3 ringCol = (u_filterMode < 0.5) ? u_colSecondary : u_colAlert;',
      '      col = mix(col, ringCol, ring * 0.90);',
      '    } else if (u_stride > 1.5) {',
      '      float ky = ruv.y * 64.0 - 32.5;',
      '      float linePhase = abs(fract(ky / u_stride + 0.5) - 0.5) * u_stride;',
      '      float guide = 1.0 - smoothstep(0.0, 0.25, linePhase);',
      '      col = mix(col, u_colAccent, clamp(guide * 0.22 * kept, 0.0, 1.0));',
      '    }',
      '  }',
      '  else {',
      '    float dCenter = abs(uv.x - 0.50);',
      '    float line = 1.0 - smoothstep(0.0, pxU * 2.0, dCenter);',
      '    col = mix(col, u_colBorder, line);',
      '  }',
      '',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    var offscreenSpatial = null;
    var offscreenSpec = null;

    function evalGradient4(v0, v1, v2, v3, t) {
      var out = [0, 0, 0];
      var a, b, u;
      if (t < 0.36) {
        a = v0;
        b = v1;
        u = clamp((t - 0.02) / 0.34, 0, 1);
      } else if (t < 0.72) {
        a = v1;
        b = v2;
        u = clamp((t - 0.36) / 0.36, 0, 1);
      } else {
        a = v2;
        b = v3;
        u = clamp((t - 0.72) / 0.26, 0, 1);
      }
      for (var c = 0; c < 3; c++) {
        out[c] = lerpChannel(a[c] * 255, b[c] * 255, u);
      }
      return out;
    }

    function renderFallback(ctx2d, width, height, timeSec) {
      var p = activeTheme.hex;
      var tv = activeTheme.vec;
      ctx2d.fillStyle = p.bg;
      ctx2d.fillRect(0, 0, width, height);

      if (!offscreenSpatial && typeof document !== 'undefined') {
        offscreenSpatial = document.createElement('canvas');
        offscreenSpatial.width = SIZE;
        offscreenSpatial.height = SIZE;
        offscreenSpec = document.createElement('canvas');
        offscreenSpec.width = SIZE;
        offscreenSpec.height = SIZE;
      }

      if (offscreenSpatial && offscreenSpec) {
        var sCtx = offscreenSpatial.getContext('2d');
        var kCtx = offscreenSpec.getContext('2d');
        var sImg = sCtx.createImageData(SIZE, SIZE);
        var kImg = kCtx.createImageData(SIZE, SIZE);

        for (var i = 0; i < TOTAL; i++) {
          var v = recon[i];
          var o = i * 4;
          sImg.data[o + 0] = lerpChannel(tv.bg[0] * 255, tv.ink[0] * 255, v);
          sImg.data[o + 1] = lerpChannel(tv.bg[1] * 255, tv.ink[1] * 255, v);
          sImg.data[o + 2] = lerpChannel(tv.bg[2] * 255, tv.ink[2] * 255, v);
          sImg.data[o + 3] = 255;

          var sp = logSpecNorm[i];
          var rgb = evalGradient4(tv.bg, tv.secondary, tv.accent, tv.ink, sp);
          if (activeMask[i]) {
            kImg.data[o + 0] = rgb[0];
            kImg.data[o + 1] = rgb[1];
            kImg.data[o + 2] = rgb[2];
          } else {
            var px = i % SIZE;
            var py = Math.floor(i / SIZE);
            var hatch = ((px + py) % 4 === 0) || ((px - py + 64) % 4 === 0);
            var mR = lerpChannel(tv.bg[0] * 255, rgb[0], 0.22);
            var mG = lerpChannel(tv.bg[1] * 255, rgb[1], 0.22);
            var mB = lerpChannel(tv.bg[2] * 255, rgb[2], 0.22);
            if (hatch) {
              mR = lerpChannel(mR, tv.border[0] * 255, 0.32);
              mG = lerpChannel(mG, tv.border[1] * 255, 0.32);
              mB = lerpChannel(mB, tv.border[2] * 255, 0.32);
            }
            kImg.data[o + 0] = mR;
            kImg.data[o + 1] = mG;
            kImg.data[o + 2] = mB;
          }
          kImg.data[o + 3] = 255;
        }
        sCtx.putImageData(sImg, 0, 0);
        kCtx.putImageData(kImg, 0, 0);

        var leftW = width * 0.49;
        var rightX = width * 0.51;
        var rightW = width - rightX;

        ctx2d.imageSmoothingEnabled = true;
        ctx2d.drawImage(offscreenSpatial, 0, 0, leftW, height);
        ctx2d.drawImage(offscreenSpec, rightX, 0, rightW, height);

        if (isPlaying) {
          var sy = ((timeSec * 0.22) % 1) * height;
          ctx2d.strokeStyle = hexWithAlpha(p.accent, 0.35);
          ctx2d.lineWidth = 2;
          ctx2d.beginPath();
          ctx2d.moveTo(rightX, sy);
          ctx2d.lineTo(rightX + rightW, sy);
          ctx2d.stroke();
        }

        if (state.filterMode !== 'undersample') {
          var cx = rightX + (32.5 / 64) * rightW;
          var cy = (32.5 / 64) * height;
          ctx2d.strokeStyle = state.filterMode === 'lowpass' ? p.secondary : p.alert;
          ctx2d.lineWidth = 1.5;
          ctx2d.beginPath();
          ctx2d.ellipse(
            cx,
            cy,
            (state.radius / 64) * rightW,
            (state.radius / 64) * height,
            0,
            0,
            Math.PI * 2
          );
          ctx2d.stroke();
        }
      }

      ctx2d.strokeStyle = p.border;
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(width * 0.5, 0);
      ctx2d.lineTo(width * 0.5, height);
      ctx2d.stroke();
    }

    var kTex = null;
    var stage = Core.createGLStage(canvas, {
      fragmentSrc: fragmentSrc,
      autoPlay: true,
      onInit: function (ctx) {
        if (!ctx.isWebGL) return;
        ctx.gl.pixelStorei(ctx.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
        kTex = ctx.createDataTexture(SIZE, SIZE, texBytes, 'LINEAR');
        texDirty = false;
      },
      onRender: function (ctx, timeSec) {
        if (!ctx.isWebGL) return;
        if (texDirty && kTex) {
          ctx.updateDataTexture(kTex, SIZE, SIZE, texBytes);
          texDirty = false;
        }
        uploadThemeUniforms(ctx);
        var modeNum = state.filterMode === 'lowpass' ? 0.0 : (state.filterMode === 'highpass' ? 1.0 : 2.0);
        ctx.setUniform2f('u_res', ctx.width, ctx.height);
        ctx.setUniform1f('u_time', timeSec);
        ctx.setUniform1f('u_filterMode', modeNum);
        ctx.setUniform1f('u_radius', state.radius);
        ctx.setUniform1f('u_stride', state.stride);
        ctx.setUniform1f('u_playing', isPlaying ? 1.0 : 0.0);
        if (kTex) ctx.setUniformTexture('u_ktex', kTex, 0);
        ctx.drawQuad();
      },
      onFallback: renderFallback
    });
    if (stage) activeStages.push(stage);

    var painting = false;
    var prevGrid = null;

    function clientToKSpaceGrid(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      var uvX = (clientX - rect.left) / rect.width;
      var uvY = (clientY - rect.top) / rect.height;
      if (uvX < 0.51 || uvX > 1.0 || uvY < 0.0 || uvY > 1.0) return null;
      var localX = (uvX - 0.51) / 0.49;
      return {
        gx: clamp(localX * SIZE, 0, SIZE - 1),
        gy: clamp(uvY * SIZE, 0, SIZE - 1)
      };
    }

    function stampBrush(x0, y0, x1, y1) {
      var brushR = 3.2;
      var r2 = brushR * brushR;
      var steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      var changed = false;

      for (var s = 0; s <= steps; s++) {
        var t = s / steps;
        var cx = x0 + (x1 - x0) * t;
        var cy = y0 + (y1 - y0) * t;
        var minX = Math.max(0, Math.floor(cx - brushR));
        var maxX = Math.min(SIZE - 1, Math.ceil(cx + brushR));
        var minY = Math.max(0, Math.floor(cy - brushR));
        var maxY = Math.min(SIZE - 1, Math.ceil(cy + brushR));

        for (var py = minY; py <= maxY; py++) {
          var dy = py + 0.5 - cy;
          for (var px = minX; px <= maxX; px++) {
            var dx = px + 0.5 - cx;
            if (dx * dx + dy * dy <= r2) {
              var idx = py * SIZE + px;
              if (!paintZeroMask[idx]) {
                paintZeroMask[idx] = 1;
                // A real-valued specimen has conjugate frequency pairs.
                // Erasing both leaves the inverse transform real-valued.
                var opposite = ((SIZE - py) % SIZE) * SIZE + (SIZE - px) % SIZE;
                paintZeroMask[opposite] = 1;
                changed = true;
              }
            }
          }
        }
      }
      return changed;
    }

    canvas.addEventListener('pointerdown', function (e) {
      var pt = clientToKSpaceGrid(e.clientX, e.clientY);
      if (!pt) return;
      if (e.cancelable) e.preventDefault();
      painting = true;
      prevGrid = pt;
      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (err) {
          // Ignore if synthetic event has no active pointerId
        }
      }
      if (stampBrush(pt.gx, pt.gy, pt.gx, pt.gy)) {
        applyFilterAndIFFT();
        if (stage && stage.triggerRender) stage.triggerRender();
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      var pt = clientToKSpaceGrid(e.clientX, e.clientY);
      canvas.style.cursor = pt ? 'crosshair' : 'default';
      if (!painting || !pt) return;
      var from = prevGrid || pt;
      prevGrid = pt;
      if (stampBrush(from.gx, from.gy, pt.gx, pt.gy)) {
        applyFilterAndIFFT();
        if (stage && stage.triggerRender) stage.triggerRender();
      }
    });

    var endPaint = function () {
      painting = false;
      prevGrid = null;
    };
    canvas.addEventListener('pointerup', endPaint);
    canvas.addEventListener('pointercancel', endPaint);

    for (var sIdx = 0; sIdx < specimenBtns.length; sIdx++) {
      specimenBtns[sIdx].addEventListener('click', function () {
        var specName = this.getAttribute('data-specimen');
        if (!specName) return;
        state.specimen = specName;
        paintZeroMask.fill(0);
        setActiveButton(specimenBtns, this);
        buildSpecimen(state.specimen);
        applyFilterAndIFFT();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    for (var fIdx = 0; fIdx < filterBtns.length; fIdx++) {
      filterBtns[fIdx].addEventListener('click', function () {
        var fName = this.getAttribute('data-filter');
        if (!fName) return;
        state.filterMode = fName;
        setActiveButton(filterBtns, this);
        applyFilterAndIFFT();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    if (radiusSlider) {
      radiusSlider.addEventListener('input', function () {
        state.radius = clamp(parseFloat(radiusSlider.value) || 18, 4, 32);
        applyFilterAndIFFT();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    if (strideSlider) {
      strideSlider.addEventListener('input', function () {
        state.stride = clamp(Math.round(parseFloat(strideSlider.value) || 1), 1, 4);
        applyFilterAndIFFT();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    if (clearPaintBtn) {
      clearPaintBtn.addEventListener('click', function () {
        paintZeroMask.fill(0);
        applyFilterAndIFFT();
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }

    if (playBtn) {
      updatePlayButton(playBtn, isPlaying);
      playBtn.addEventListener('click', function () {
        if (stage && typeof stage.isPaused === 'function' && typeof stage.setPaused === 'function') {
          stage.setPaused(!stage.isPaused());
          isPlaying = !stage.isPaused();
        } else {
          isPlaying = !isPlaying;
        }
        updatePlayButton(playBtn, isPlaying);
        if (stage && stage.triggerRender) stage.triggerRender();
      });
    }
  }

  function initAll() {
    var Core = window.HarmonicCore;
    if (!Core) return;
    activeTheme = THEME_PALETTES[getCurrentToneName()];
    initPlate3(Core);
    initPlate4(Core);
    initPlate5(Core);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
