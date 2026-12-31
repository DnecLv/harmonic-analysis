(function () {
  'use strict';

  var TWO_PI = Math.PI * 2;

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
      if (activeStages[i]) activeStages[i].triggerRender();
    }
  }

  window.addEventListener('folio-theme-change', function (evt) {
    var tone = evt && evt.detail && evt.detail.tone;
    if (tone && THEME_PALETTES[tone]) {
      activeTheme = THEME_PALETTES[tone];
      for (var i = 0; i < activeStages.length; i++) {
        if (activeStages[i]) activeStages[i].triggerRender();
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

  var GLSL_HEADER = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec2 v_uv;',
    'const float PI = 3.14159265359;',
    'uniform vec3 u_colBg;',
    'uniform vec3 u_colGrid;',
    'uniform vec3 u_colBorder;',
    'uniform vec3 u_colInk;',
    'uniform vec3 u_colAccent;',
    'uniform vec3 u_colAlert;',
    'uniform vec3 u_colSecondary;',
    'float sdSegment(vec2 p, vec2 a, vec2 b) {',
    '  vec2 pa = p - a, ba = b - a;',
    '  float denom = dot(ba, ba);',
    '  float h = denom > 1e-8 ? clamp(dot(pa, ba) / denom, 0.0, 1.0) : 0.0;',
    '  return length(pa - ba * h);',
    '}'
  ].join('\n');

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function wrapPi(x) {
    return ((x + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
  }

  function lerpChannel(a, b, t) {
    return Math.round(a + (b - a) * clamp(t, 0, 1));
  }

  // Keep blends in hex form so a mixed neutral color can itself be mixed
  // with the warm and cool pigments in the 2D heat-ring renderer.
  function mixHexRGB(hexA, hexB, t) {
    var a = hexToVec3(hexA);
    var b = hexToVec3(hexB);
    return '#' + a.map(function (c, i) {
      return lerpChannel(c * 255, b[i] * 255, t).toString(16).padStart(2, '0');
    }).join('');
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

  function setPlayButtonState(btn, isPlaying) {
    if (!btn) return;
    btn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
    btn.classList.toggle('is-playing', isPlaying);
    btn.classList.toggle('is-paused', !isPlaying);
    var label = isPlaying ? '暂停' : '播放';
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
    var updated = false;
    for (var i = 0; i < btn.childNodes.length; i++) {
      var node = btn.childNodes[i];
      if (node.nodeType === 3 && node.nodeValue.trim().length > 0) {
        node.nodeValue = ' ' + label;
        updated = true;
        break;
      }
    }
    if (!updated) {
      btn.appendChild(document.createTextNode(' ' + label));
    }
  }

  function setActiveButton(buttons, matchFn) {
    for (var i = 0; i < buttons.length; i++) {
      var active = matchFn(buttons[i]);
      buttons[i].classList.toggle('is-active', active);
      buttons[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function drawGrid2D(ctx2d, w, h, cols, rows) {
    var p = activeTheme.hex;
    ctx2d.fillStyle = p.bg;
    ctx2d.fillRect(0, 0, w, h);
    ctx2d.strokeStyle = p.grid;
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    for (var c = 1; c < cols; c++) {
      var x = (w * c) / cols;
      ctx2d.moveTo(x, 0);
      ctx2d.lineTo(x, h);
    }
    for (var r = 1; r < rows; r++) {
      var y = (h * r) / rows;
      ctx2d.moveTo(0, y);
      ctx2d.lineTo(w, y);
    }
    ctx2d.stroke();
  }

  function thermalColorRGBA(T) {
    var p = activeTheme.hex;
    var neutral = mixHexRGB(p.bg, p.grid, 0.55);
    if (T >= 0) {
      if (T < 0.9) return mixHexRGB(neutral, p.accent, T / 0.9);
      if (T < 2.0) return mixHexRGB(p.accent, p.alert, (T - 0.9) / 1.1);
      return mixHexRGB(p.alert, p.ink, (T - 2.0) / 1.5 * 0.42);
    }
    var c = clamp(-T / 1.8, 0, 1);
    return mixHexRGB(neutral, p.secondary, c);
  }

  /* =========================================================================
   * Plate 0: Hero Chladni & Harmonic Interference (#canvas-hero-chladni)
   * ========================================================================= */
  function initPlate0Hero() {
    var canvas = document.getElementById('canvas-hero-chladni');
    if (!canvas) return;

    var modeButtons = document.querySelectorAll('.hero-mode-btn');
    var nSlider = document.getElementById('hero-n-slider');
    var mSlider = document.getElementById('hero-m-slider');
    var nValEl = document.getElementById('hero-n-val');
    var mValEl = document.getElementById('hero-m-val');
    var playBtn = document.getElementById('hero-play-btn');
    var readoutEl = document.getElementById('hero-mode-readout');

    var state = {
      mode: 'chladni',
      n: nSlider ? parseInt(nSlider.value, 10) || 3 : 3,
      m: mSlider ? parseInt(mSlider.value, 10) || 5 : 5,
      playing: true,
      mouseX: 0.5,
      mouseY: 0.5,
      hoverTarget: 0,
      hoverSmooth: 0
    };

    var MODE_INDEX = { chladni: 0.0, standing: 1.0, radial: 2.0 };
    var MODE_LABEL = {
      chladni: '克拉尼板模态',
      standing: '琴弦驻波叠加',
      radial: '圆形鼓膜共振'
    };

    // Positive zeros of J_m, rows m=0..7, columns n=1..7 (scipy.special.jn_zeros).
    // The rim is the nth zero. The n-1 smaller zeros give the interior circles.
    var drumZeros = [
      [2.40482556, 5.52007811, 8.65372791, 11.79153444, 14.93091771, 18.07106397, 21.21163663],
      [3.83170597, 7.01558667, 10.17346814, 13.32369194, 16.47063005, 19.61585851, 22.76008438],
      [5.13562230, 8.41724414, 11.61984117, 14.79595178, 17.95981949, 21.11699705, 24.27011231],
      [6.38016190, 9.76102313, 13.01520072, 16.22346616, 19.40941523, 22.58272959, 25.74816670],
      [7.58834243, 11.06470949, 14.37253667, 17.61596605, 20.82693296, 24.01901952, 27.19908777],
      [8.77148382, 12.33860420, 15.70017408, 18.98013388, 22.21779990, 25.43034115, 28.62661831],
      [9.93610952, 13.58929017, 17.00381967, 20.32078921, 23.58608444, 26.82015198, 30.03372239],
      [11.08637002, 14.82126873, 18.28758283, 21.64154102, 24.93492789, 28.19118846, 31.42279419]
    ];
    var drumTexture, uploadedDrum, drum;
    function drumProfile(n, m) {
      if (drum && drum.n === n && drum.m === m) return drum;
      var root = drumZeros[m][n - 1];
      var amplitude = new Float64Array(512);
      var distance = new Float64Array(512);
      var bytes = new Uint8Array(512 * 4);
      var peak = 0;
      // NIST DLMF 10.9.2, midpoint quadrature on [0, pi]. Integrate once
      // per mode change and use the same radial table in both renderers.
      for (var i = 0; i < amplitude.length; i++) {
        var r = i / (amplitude.length - 1);
        var sum = 0;
        for (var j = 0; j < 64; j++) {
          var a = (j + 0.5) * Math.PI / 64;
          sum += Math.cos(m * a - root * r * Math.sin(a));
        }
        amplitude[i] = i === 511 || (m > 0 && i === 0) ? 0 : sum / 64;
        peak = Math.max(peak, Math.abs(amplitude[i]));
        distance[i] = 1 - r;
        for (var k = 0; k < n - 1; k++) {
          distance[i] = Math.min(distance[i], Math.abs(r - drumZeros[m][k] / root));
        }
      }
      for (var q = 0; q < amplitude.length; q++) {
        amplitude[q] /= peak;
        var value = Math.round((0.5 + 0.5 * amplitude[q]) * 65535);
        var dst = Math.round(distance[q] * 65535);
        bytes[q * 4] = value >> 8;
        bytes[q * 4 + 1] = value & 255;
        bytes[q * 4 + 2] = dst >> 8;
        bytes[q * 4 + 3] = dst & 255;
      }
      drum = { n: n, m: m, root: root, amplitude: amplitude, distance: distance, bytes: bytes };
      return drum;
    }

    function updateReadout() {
      if (nValEl) nValEl.textContent = String(state.n);
      if (mValEl) mValEl.textContent = String(state.m);
      if (readoutEl) {
        var counts = 'n=' + state.n + ', m=' + state.m;
        readoutEl.textContent = state.mode === 'radial'
          ? counts + ' · ' + (state.n - 1) + ' 个内节圆，' + state.m + ' 条节径'
          : MODE_LABEL[state.mode] + ' (' + counts + ')';
      }
      document.querySelectorAll('[data-hero-guide]').forEach(function (item) {
        item.hidden = item.dataset.heroGuide !== state.mode;
      });
    }

    var fragmentSrc = [
      GLSL_HEADER,
      'uniform vec2 u_resolution;',
      'uniform float u_time;',
      'uniform vec2 u_mouse;',
      'uniform float u_hover;',
      'uniform float u_mode;',
      'uniform float u_n;',
      'uniform float u_m;',
      'uniform sampler2D u_drum;',
      'uniform float u_root;',

      'float chladniVal(vec2 p, float n, float m) {',
      '  float a = n * PI;',
      '  float b = m * PI;',
      '  if (abs(n - m) < 0.1) {',
      '    return cos(a * p.x) * cos(b * p.y);',
      '  }',
      '  return cos(a * p.x) * cos(b * p.y) - cos(b * p.x) * cos(a * p.y);',
      '}',

      'vec2 chladniGrad(vec2 p, float n, float m) {',
      '  float a = n * PI;',
      '  float b = m * PI;',
      '  if (abs(n - m) < 0.1) {',
      '    return vec2(-a * sin(a * p.x) * cos(b * p.y), -b * cos(a * p.x) * sin(b * p.y));',
      '  }',
      '  return vec2(',
      '    -a * sin(a * p.x) * cos(b * p.y) + b * sin(b * p.x) * cos(a * p.y),',
      '    -b * cos(a * p.x) * sin(b * p.y) + a * cos(b * p.x) * sin(a * p.y)',
      '  );',
      '}',

      'vec3 renderChladni(vec2 centered, float aspect, float px, vec3 baseCol) {',
      '  float plateScale = min(0.42, 0.44 * aspect);',
      '  vec2 p = centered / plateScale;',
      '  vec2 boxD = abs(p) - vec2(1.0);',
      '  float plateDist = length(max(boxD, 0.0)) + min(max(boxD.x, boxD.y), 0.0);',
      '  float pxPlate = px / plateScale;',
      '  float inside = smoothstep(pxPlate * 1.5, -pxPlate * 1.5, plateDist);',

      '  float u = chladniVal(p, u_n, u_m);',
      '  vec2 g = chladniGrad(p, u_n, u_m);',
      '  float gLen = max(length(g), 0.85);',

      '  vec2 mouseP = vec2((u_mouse.x - 0.5) * aspect, u_mouse.y - 0.5) / plateScale;',
      '  float dm = length(p - mouseP);',
      '  float ripple = u_hover * 0.22 * exp(-dm * 3.6) * cos(dm * 26.0 - u_time * 5.2);',

      '  float phaseOsc = cos(u_time * 1.4);',
      '  float uInst = u * phaseOsc + ripple;',
      '  float uNodal = u + 0.14 * ripple;',
      '  float nodalDist = abs(uNodal) / gLen;',

      '  vec3 plateBase = mix(u_colBg, u_colGrid, 0.24);',
      '  vec3 plateCol = mix(plateBase, u_colSecondary, smoothstep(0.0, 1.45, uInst) * 0.34);',
      '  plateCol = mix(plateCol, u_colAccent, smoothstep(0.0, 1.45, -uInst) * 0.30);',
      '  plateCol = mix(plateCol, u_colAlert, smoothstep(1.15, 1.95, abs(uInst)) * 0.18);',

      '  float contours = 0.5 + 0.5 * cos(u * 14.0 - phaseOsc * 1.6);',
      '  plateCol = mix(plateCol, u_colBorder, smoothstep(0.84, 0.99, contours) * 0.26);',

      '  float sandCore = smoothstep(pxPlate * 3.0, pxPlate * 0.45, nodalDist);',
      '  float sandHalo = exp(-nodalDist / (pxPlate * 7.5)) * 0.32;',
      '  plateCol = mix(plateCol, u_colAccent, clamp(sandHalo, 0.0, 1.0));',
      '  plateCol = mix(plateCol, u_colInk, clamp(sandCore, 0.0, 1.0));',

      '  float rim = smoothstep(pxPlate * 3.0, pxPlate * 0.6, abs(plateDist));',
      '  vec3 col = mix(baseCol, plateCol, inside);',
      '  col = mix(col, u_colInk, clamp(rim * 0.85, 0.0, 1.0));',
      '  return col;',
      '}',

      'vec3 renderStanding(float aspect, float px, vec3 baseCol) {',
      '  vec3 col = baseCol;',
      '  float x0 = 0.08, x1 = 0.92, span = x1 - x0;',
      '  float sx = (v_uv.x - x0) / span;',
      '  float inSpan = smoothstep(-0.005, 0.0, sx) * smoothstep(1.005, 1.0, sx);',
      '  float sxc = clamp(sx, 0.0, 1.0);',

      '  float yBase1 = 0.77, yBase2 = 0.51, yBase3 = 0.22;',
      '  float bridgeLine = smoothstep(px * 2.0, px * 0.4, min(abs(v_uv.x - x0), abs(v_uv.x - x1)) * aspect);',
      '  col = mix(col, u_colInk, clamp(bridgeLine * smoothstep(0.06, 0.12, v_uv.y) * smoothstep(0.94, 0.88, v_uv.y) * 0.75, 0.0, 1.0));',

      '  float axisDist = min(abs(v_uv.y - yBase1), min(abs(v_uv.y - yBase2), abs(v_uv.y - yBase3)));',
      '  col = mix(col, u_colBorder, clamp(smoothstep(px * 1.5, px * 0.3, axisDist) * inSpan * 0.85, 0.0, 1.0));',

      '  float osc1 = cos(u_time * 0.72 * u_n);',
      '  float osc2 = cos(u_time * 0.72 * u_m);',

      '  float a1 = 0.11, a2 = 0.11;',
      '  float w1 = sin(u_n * PI * sxc) * osc1;',
      '  float w2 = sin(u_m * PI * sxc) * osc2;',
      '  float y1 = yBase1 + a1 * w1;',
      '  float y2 = yBase2 + a2 * w2;',
      '  float y3 = yBase3 + 0.085 * w1 + 0.075 * w2;',

      '  float dy1 = (a1 * u_n * PI * cos(u_n * PI * sxc) * osc1) / (span * aspect);',
      '  float dy2 = (a2 * u_m * PI * cos(u_m * PI * sxc) * osc2) / (span * aspect);',
      '  float dy3 = ((0.085 * u_n * PI * cos(u_n * PI * sxc) * osc1) + (0.075 * u_m * PI * cos(u_m * PI * sxc) * osc2)) / (span * aspect);',

      '  float env1 = min(abs(v_uv.y - (yBase1 + a1 * abs(sin(u_n * PI * sxc)))), abs(v_uv.y - (yBase1 - a1 * abs(sin(u_n * PI * sxc)))));',
      '  float env2 = min(abs(v_uv.y - (yBase2 + a2 * abs(sin(u_m * PI * sxc)))), abs(v_uv.y - (yBase2 - a2 * abs(sin(u_m * PI * sxc)))));',
      '  col = mix(col, u_colSecondary, clamp(smoothstep(px * 1.8, px * 0.4, env1) * inSpan * 0.34, 0.0, 1.0));',
      '  col = mix(col, u_colAccent, clamp(smoothstep(px * 1.8, px * 0.4, env2) * inSpan * 0.34, 0.0, 1.0));',

      '  float d1 = abs(v_uv.y - y1) / sqrt(1.0 + dy1 * dy1);',
      '  float d2 = abs(v_uv.y - y2) / sqrt(1.0 + dy2 * dy2);',
      '  float d3 = abs(v_uv.y - y3) / sqrt(1.0 + dy3 * dy3);',

      '  float aLine1 = clamp((exp(-d1 / (px * 6.0)) * 0.22 + smoothstep(px * 2.8, px * 0.6, d1)) * inSpan, 0.0, 1.0);',
      '  float aLine2 = clamp((exp(-d2 / (px * 6.0)) * 0.22 + smoothstep(px * 2.8, px * 0.6, d2)) * inSpan, 0.0, 1.0);',
      '  float aLine3 = clamp((exp(-d3 / (px * 6.5)) * 0.24 + smoothstep(px * 3.0, px * 0.7, d3)) * inSpan, 0.0, 1.0);',
      '  vec3 sumCol = mix(u_colInk, u_colAlert, smoothstep(0.10, 0.165, abs(y3 - yBase3)));',

      '  col = mix(col, u_colSecondary, aLine1);',
      '  col = mix(col, u_colAccent, aLine2);',
      '  col = mix(col, sumCol, aLine3);',

      '  for (int k = 0; k <= 7; k++) {',
      '    float fk = float(k);',
      '    if (fk <= u_n + 0.1) {',
      '      vec2 np = vec2((v_uv.x - (x0 + span * (fk / u_n))) * aspect, v_uv.y - yBase1);',
      '      float nd = length(np);',
      '      col = mix(col, u_colInk, smoothstep(px * 5.2, px * 3.0, nd));',
      '      col = mix(col, u_colBg, smoothstep(px * 2.6, px * 1.4, nd));',
      '    }',
      '    if (fk <= u_m + 0.1) {',
      '      vec2 mp = vec2((v_uv.x - (x0 + span * (fk / u_m))) * aspect, v_uv.y - yBase2);',
      '      float md = length(mp);',
      '      col = mix(col, u_colInk, smoothstep(px * 5.2, px * 3.0, md));',
      '      col = mix(col, u_colBg, smoothstep(px * 2.6, px * 1.4, md));',
      '    }',
      '  }',
      '  return col;',
      '}',

      'vec3 renderRadial(vec2 centered, float aspect, float px, vec3 baseCol) {',
      '  float radius = min(0.43, 0.45 * aspect);',
      '  vec2 p = centered / radius;',
      '  float r = length(p);',
      '  float pxR = px / radius;',
      '  float inside = smoothstep(1.0 + pxR * 1.5, 1.0 - pxR * 1.5, r);',

      '  vec4 profile = texture2D(u_drum, vec2((r * 511.0 + 0.5) / 512.0, 0.5));',
      '  vec2 unpackWeights = vec2(256.0, 1.0) / 257.0;',
      '  float radial = 2.0 * dot(profile.rg, unpackWeights) - 1.0;',
      '  float theta = r < 1e-6 ? 0.0 : atan(p.y, p.x);',
      '  float angular = cos(theta * u_m);',
      '  float w = radial * angular * cos(u_root * 0.21 * u_time);',
      '  float nodalDist = dot(profile.ba, unpackWeights);',
      '  if (u_m > 0.5) nodalDist = min(nodalDist, r * abs(angular) / u_m);',

      '  vec3 drumBase = mix(u_colBg, u_colGrid, 0.22);',
      '  vec3 drumCol = mix(drumBase, u_colSecondary, smoothstep(0.0, 0.95, w) * 0.40);',
      '  drumCol = mix(drumCol, u_colAccent, smoothstep(0.0, 0.95, -w) * 0.36);',
      '  drumCol = mix(drumCol, u_colAlert, smoothstep(0.75, 1.05, abs(w)) * 0.22);',

      '  float nodalCore = smoothstep(pxR * 2.8, pxR * 0.5, nodalDist);',
      '  float nodalHalo = exp(-nodalDist / (pxR * 7.5)) * 0.30;',
      '  drumCol = mix(drumCol, u_colAccent, clamp(nodalHalo, 0.0, 1.0));',
      '  drumCol = mix(drumCol, u_colInk, clamp(nodalCore * 0.92, 0.0, 1.0));',

      '  float rim = smoothstep(pxR * 3.4, pxR * 0.6, abs(r - 1.0));',
      '  vec3 col = mix(baseCol, drumCol, inside);',
      '  col = mix(col, u_colInk, clamp(rim * 0.88, 0.0, 1.0));',
      '  return col;',
      '}',

      'void main() {',
      '  float aspect = u_resolution.x / max(u_resolution.y, 1.0);',
      '  float px = 1.0 / max(u_resolution.y, 1.0);',
      '  vec2 centered = vec2((v_uv.x - 0.5) * aspect, v_uv.y - 0.5);',

      '  vec2 gridCoord = centered * 10.0;',
      '  vec2 gridCell = abs(fract(gridCoord - 0.5) - 0.5) / 10.0;',
      '  float gLine = smoothstep(px * 1.3, px * 0.2, min(gridCell.x, gridCell.y));',
      '  vec3 baseCol = mix(u_colBg, u_colGrid, gLine * 0.85);',

      '  vec3 col = baseCol;',
      '  if (u_mode < 0.5) {',
      '    col = renderChladni(centered, aspect, px, baseCol);',
      '  } else if (u_mode < 1.5) {',
      '    col = renderStanding(aspect, px, baseCol);',
      '  } else {',
      '    col = renderRadial(centered, aspect, px, baseCol);',
      '  }',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    // Rasterize the two opposite phases once per mode. Interpolating them
    // varies the sign and strength of the field without moving its nodes.
    var modeImages;
    function getModeImages(size, model) {
      var n = state.n;
      var m = state.m;
      var key = [state.mode, n, m, size, activeTheme.hex.bg].join('/');
      if (modeImages && modeImages.key === key) return modeImages;
      var palette = activeTheme.vec;
      var layers = [document.createElement('canvas'), document.createElement('canvas')];
      var images = layers.map(function (layer) {
        layer.width = layer.height = size;
        return layer.getContext('2d').createImageData(size, size);
      });
      var phase0 = images[0].data;
      var phase1 = images[1].data;
      var radius = size * 0.5;
      var cn = new Float64Array(size);
      var cm = new Float64Array(size);
      var sn = new Float64Array(size);
      var sm = new Float64Array(size);
      for (var a = 0; a < size; a++) {
        var angle = Math.PI * ((a + 0.5) / radius - 1);
        cn[a] = Math.cos(n * angle);
        cm[a] = Math.cos(m * angle);
        sn[a] = n * Math.PI * Math.sin(n * angle);
        sm[a] = m * Math.PI * Math.sin(m * angle);
      }
      for (var j = 0; j < size; j++) {
        var y = (j + 0.5) / radius - 1;
        for (var i = 0; i < size; i++) {
          var x = (i + 0.5) / radius - 1;
          var u, dist;
          if (model) {
            var r = Math.sqrt(x * x + y * y);
            if (r > 1) continue;
            var pos = r * 511;
            var index = Math.min(510, Math.floor(pos));
            var frac = pos - index;
            var azimuth = Math.cos(m * Math.atan2(y, x));
            u = (model.amplitude[index] * (1 - frac) + model.amplitude[index + 1] * frac) * azimuth;
            dist = model.distance[index] * (1 - frac) + model.distance[index + 1] * frac;
            if (m) dist = Math.min(dist, r * Math.abs(azimuth) / m);
          } else {
            u = cn[i] * cm[j];
            var dx = -sn[i] * cm[j];
            var dy = -cn[i] * sm[j];
            if (n !== m) {
              u -= cm[i] * cn[j];
              dx += sm[i] * cn[j];
              dy += cm[i] * sn[j];
            }
            dist = Math.abs(u) / Math.max(0.85, Math.sqrt(dx * dx + dy * dy));
          }
          var shade = Math.min(1, Math.abs(u) * (model ? 1 : 0.69));
          var line = clamp(2.2 - dist * radius, 0, 1);
          var contour = model ? 0 : Math.pow(0.5 + 0.5 * Math.cos(u * 14), 8);
          var offset = 4 * (j * size + i);
          for (var channel = 0; channel < 3; channel++) {
            var base = palette.bg[channel] + (palette.grid[channel] - palette.bg[channel]) * 0.2;
            base += (palette.border[channel] - base) * contour * 0.24;
            var posColor = base + (palette.secondary[channel] - base) * shade * 0.42;
            var negColor = base + (palette.accent[channel] - base) * shade * 0.38;
            phase0[offset + channel] = 255 * (line * palette.ink[channel] + (1 - line) * (u > 0 ? posColor : negColor));
            phase1[offset + channel] = 255 * (line * palette.ink[channel] + (1 - line) * (u > 0 ? negColor : posColor));
          }
          phase0[offset + 3] = phase1[offset + 3] = 255;
        }
      }
      layers.forEach(function (layer, index) {
        layer.getContext('2d').putImageData(images[index], 0, 0);
      });
      modeImages = { key: key, layers: layers };
      return modeImages;
    }

    function renderFallback2D(ctx2d, w, h, timeSec) {
      var p = activeTheme.hex;
      drawGrid2D(ctx2d, w, h, 10, 6);
      var n = state.n;
      var m = state.m;

      if (state.mode === 'standing') {
        var x0 = w * 0.08;
        var span = w * 0.84;
        var bases = [h * 0.23, h * 0.49, h * 0.78];
        var osc1 = Math.cos(timeSec * 0.72 * n);
        var osc2 = Math.cos(timeSec * 0.72 * m);
        var colors = [p.secondary, p.accent, p.ink];

        for (var b = 0; b < 3; b++) {
          ctx2d.strokeStyle = p.border;
          ctx2d.lineWidth = 1;
          ctx2d.beginPath();
          ctx2d.moveTo(x0, bases[b]);
          ctx2d.lineTo(x0 + span, bases[b]);
          ctx2d.stroke();

          ctx2d.strokeStyle = colors[b];
          ctx2d.lineWidth = b === 2 ? 2.4 : 2;
          ctx2d.beginPath();
          for (var s = 0; s <= 180; s++) {
            var uPos = s / 180;
            var w1 = Math.sin(n * Math.PI * uPos) * osc1;
            var w2 = Math.sin(m * Math.PI * uPos) * osc2;
            var yOff =
              b === 0
                ? -h * 0.11 * w1
                : b === 1
                ? -h * 0.11 * w2
                : -h * (0.085 * w1 + 0.075 * w2);
            var xp = x0 + span * uPos;
            var yp = bases[b] + yOff;
            if (s === 0) ctx2d.moveTo(xp, yp);
            else ctx2d.lineTo(xp, yp);
          }
          ctx2d.stroke();
          if (b < 2) {
            var order = b === 0 ? n : m;
            for (var node = 0; node <= order; node++) {
              ctx2d.beginPath();
              ctx2d.arc(x0 + span * node / order, bases[b], 3, 0, TWO_PI);
              ctx2d.fillStyle = p.bg;
              ctx2d.fill();
              ctx2d.strokeStyle = p.ink;
              ctx2d.stroke();
            }
          }
        }
      } else {
        var model = state.mode === 'radial' ? drumProfile(n, m) : null;
        var side = Math.min(w * 0.88, h * (model ? 0.86 : 0.84));
        var size = clamp(Math.round(side * (window.devicePixelRatio || 1)), 140, 640);
        var layers = getModeImages(size, model).layers;
        var ox = (w - side) / 2;
        var oy = (h - side) / 2;
        var oscillation = Math.cos(timeSec * (model ? model.root * 0.21 : 1.4));
        ctx2d.drawImage(layers[0], ox, oy, side, side);
        ctx2d.globalAlpha = (1 - oscillation) / 2;
        ctx2d.drawImage(layers[1], ox, oy, side, side);
        ctx2d.globalAlpha = 1;
        ctx2d.strokeStyle = p.ink;
        ctx2d.lineWidth = 1.6;
        if (model) {
          ctx2d.beginPath();
          ctx2d.arc(w / 2, h / 2, side / 2, 0, TWO_PI);
          ctx2d.stroke();
        } else {
          ctx2d.strokeRect(ox, oy, side, side);
        }
      }
    }

    var stage = window.HarmonicCore.createGLStage(canvas, {
      fragmentSrc: fragmentSrc,
      autoPlay: true,
      onInit: function (ctx) {
        if (!ctx.isWebGL) return;
        uploadedDrum = null;
        drumTexture = ctx.createDataTexture(512, 1, new Uint8Array(512 * 4));
      },
      onRender: function (ctx, timeSec, dtSec) {
        if (!ctx.isWebGL) return;
        var dt = clamp(dtSec || 0.016, 0, 0.05);
        state.hoverSmooth += (state.hoverTarget - state.hoverSmooth) * Math.min(1, dt * 10);
        if (state.mode === 'radial') {
          var model = drumProfile(state.n, state.m);
          if (uploadedDrum !== model) {
            ctx.updateDataTexture(drumTexture, 512, 1, model.bytes);
            uploadedDrum = model;
          }
          ctx.setUniform1f('u_root', model.root);
        }
        ctx.setUniformTexture('u_drum', drumTexture, 0);
        uploadThemeUniforms(ctx);
        ctx.setUniform2f('u_resolution', ctx.width, ctx.height);
        ctx.setUniform1f('u_time', timeSec);
        ctx.setUniform2f('u_mouse', state.mouseX, state.mouseY);
        ctx.setUniform1f('u_hover', state.hoverSmooth);
        ctx.setUniform1f('u_mode', MODE_INDEX[state.mode] || 0.0);
        ctx.setUniform1f('u_n', state.n);
        ctx.setUniform1f('u_m', state.m);
        ctx.drawQuad();
      },
      onFallback: renderFallback2D
    });
    if (stage) activeStages.push(stage);

    for (var i = 0; i < modeButtons.length; i++) {
      modeButtons[i].addEventListener('click', function () {
        var mode = this.getAttribute('data-mode') || 'chladni';
        state.mode = mode;
        mSlider.min = mode === 'radial' ? '0' : '1';
        state.m = Math.max(Number(mSlider.min), state.m);
        mSlider.value = state.m;
        setActiveButton(modeButtons, function (b) {
          return b.getAttribute('data-mode') === mode;
        });
        updateReadout();
        if (stage) stage.triggerRender();
      });
    }

    function bindSlider(slider, key) {
      if (!slider) return;
      var handler = function () {
        state[key] = clamp(Number(slider.value), Number(slider.min), Number(slider.max));
        updateReadout();
        if (stage) stage.triggerRender();
      };
      slider.addEventListener('input', handler);
      slider.addEventListener('change', handler);
    }

    bindSlider(nSlider, 'n');
    bindSlider(mSlider, 'm');

    if (playBtn && stage) {
      setPlayButtonState(playBtn, state.playing);
      playBtn.addEventListener('click', function () {
        state.playing = !state.playing;
        stage.setPaused(!state.playing);
        setPlayButtonState(playBtn, state.playing);
        if (state.playing) stage.triggerRender();
      });
    }

    canvas.addEventListener('pointermove', function (e) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      state.mouseX = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      state.mouseY = clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1);
      state.hoverTarget = 1;
      if (stage && (!state.playing || stage.isPaused())) {
        state.hoverSmooth = 1;
        stage.triggerRender();
      }
    });

    canvas.addEventListener('pointerleave', function () {
      state.hoverTarget = 0;
      if (stage && (!state.playing || stage.isPaused())) {
        state.hoverSmooth = 0;
        stage.triggerRender();
      }
    });

    updateReadout();
  }

  /* =========================================================================
   * Plate 1: Fourier Heat Diffusion on a Circular Ring (#canvas-heat-ring)
   * ========================================================================= */
  function initPlate1Heat() {
    var canvas = document.getElementById('canvas-heat-ring');
    if (!canvas) return;

    var presetButtons = document.querySelectorAll('.heat-preset-btn');
    var inputA1 = document.getElementById('heat-a1');
    var inputA2 = document.getElementById('heat-a2');
    var inputA3 = document.getElementById('heat-a3');
    var inputA5 = document.getElementById('heat-a5');
    var ampInputs = [inputA1, inputA2, inputA3, inputA5];
    var timeSlider = document.getElementById('heat-time-slider');
    var timeValEl = document.getElementById('heat-time-val');
    var heatValues = document.getElementById('heat-values');
    var modes = [1, 2, 3, 5];
    var modeLabels = modes.map(function (k) {
      var label = document.createElement('span');
      if (heatValues) heatValues.appendChild(label);
      return label;
    });
    var playBtn = document.getElementById('heat-play-btn');
    var resetBtn = document.getElementById('heat-reset-btn');

    var PRESETS = {
      impulse: [1.0, 0.9, 0.8, 0.7],
      square: [1.27, 0.0, -0.42, 0.25],
      saw: [1.0, -0.5, 0.33, 0.2],
      pair: [1.0, 0.0, 0.0, 1.0]
    };

    function readNum(el, fallback) {
      if (!el) return fallback;
      var v = parseFloat(el.value);
      return Number.isFinite(v) ? clamp(v, -2, 2) : fallback;
    }

    var state = {
      preset: 'impulse',
      amps: [
        readNum(inputA1, 1.0),
        readNum(inputA2, 0.9),
        readNum(inputA3, 0.8),
        readNum(inputA5, 0.7)
      ],
      t: timeSlider ? clamp(parseFloat(timeSlider.value) || 0, 0, 1.5) : 0.0,
      playing: false,
      lastFallbackTime: null
    };

    function syncTimeUI() {
      var t = state.t.toFixed(2);
      if (timeSlider) timeSlider.value = t;
      if (timeValEl) timeValEl.textContent = 't = ' + t;
      modes.forEach(function (k, i) {
        var v = state.amps[i] * Math.exp(-k * k * state.t);
        var label = 'k=' + k + '　' + (Math.abs(v) < 0.00005 ? 0 : v).toFixed(4);
        if (modeLabels[i].textContent !== label) modeLabels[i].textContent = label;
      });
    }

    function pauseHeat() {
      state.playing = false;
      setPlayButtonState(playBtn, false);
      if (stage) stage.setPaused(true);
    }

    function evalTemp(theta, t) {
      var a = state.amps;
      return (
        a[0] * Math.exp(-1.0 * t) * Math.cos(theta) +
        a[1] * Math.exp(-4.0 * t) * Math.cos(2.0 * theta) +
        a[2] * Math.exp(-9.0 * t) * Math.cos(3.0 * theta) +
        a[3] * Math.exp(-25.0 * t) * Math.cos(5.0 * theta)
      );
    }

    var fragmentSrc = [
      GLSL_HEADER,
      'uniform vec2 u_resolution;',
      'uniform float u_time;',
      'uniform float u_t;',
      'uniform vec4 u_amps;',

      'float heatTemp(float theta, float t) {',
      '  return u_amps.x * exp(-1.0 * t) * cos(theta)',
      '       + u_amps.y * exp(-4.0 * t) * cos(2.0 * theta)',
      '       + u_amps.z * exp(-9.0 * t) * cos(3.0 * theta)',
      '       + u_amps.w * exp(-25.0 * t) * cos(5.0 * theta);',
      '}',

      'float heatDeriv(float theta, float t) {',
      '  return -1.0 * u_amps.x * exp(-1.0 * t) * sin(theta)',
      '       - 2.0 * u_amps.y * exp(-4.0 * t) * sin(2.0 * theta)',
      '       - 3.0 * u_amps.z * exp(-9.0 * t) * sin(3.0 * theta)',
      '       - 5.0 * u_amps.w * exp(-25.0 * t) * sin(5.0 * theta);',
      '}',

      'vec3 thermalColor(float T) {',
      '  vec3 coolZero = mix(u_colBg, u_colGrid, 0.55);',
      '  if (T >= 0.0) {',
      '    vec3 c = mix(coolZero, u_colAccent, smoothstep(0.0, 0.9, T));',
      '    c = mix(c, u_colAlert, smoothstep(0.8, 2.0, T));',
      '    c = mix(c, u_colInk, smoothstep(2.0, 3.5, T) * 0.42);',
      '    return c;',
      '  }',
      '  return mix(coolZero, u_colSecondary, smoothstep(0.0, 1.8, -T));',
      '}',

      'void main() {',
      '  float aspect = u_resolution.x / max(u_resolution.y, 1.0);',
      '  float px = 1.0 / max(u_resolution.y, 1.0);',
      '  vec2 uv = v_uv;',

      '  vec2 gridCoord = vec2(uv.x * aspect, uv.y) * 9.0;',
      '  vec2 gCell = abs(fract(gridCoord - 0.5) - 0.5) / 9.0;',
      '  float gLine = smoothstep(px * 1.2, px * 0.2, min(gCell.x, gCell.y));',
      '  vec3 col = mix(u_colBg, u_colGrid, gLine * 0.85);',

      '  float splitX = 0.44;',
      '  float divV = smoothstep(px * 1.6, px * 0.3, abs(uv.x - splitX) * aspect);',
      '  col = mix(col, u_colBorder, divV);',

      // Left chamber: Circular metal ring
      '  vec2 center = vec2(0.22 * aspect, 0.50);',
      '  vec2 dp = vec2(uv.x * aspect, uv.y) - center;',
      '  float r = length(dp);',
      '  float ringR = min(0.17 * aspect, 0.31);',
      '  float ringHalfW = ringR * 0.21;',
      '  float theta = atan(dp.x, abs(dp.x) < 1e-6 && abs(dp.y) < 1e-6 ? 1e-6 : dp.y);',
      '  float T_ring = heatTemp(theta, u_t);',
      '  vec3 tCol = thermalColor(T_ring);',

      '  float radialDist = abs(r - ringR);',
      '  float halo = exp(-radialDist / (ringHalfW * 1.65)) * (0.14 + 0.32 * smoothstep(0.0, 2.2, abs(T_ring)));',
      '  float leftMask = smoothstep(splitX * aspect, (splitX - 0.04) * aspect, uv.x * aspect);',
      '  col = mix(col, tCol, clamp(halo * leftMask, 0.0, 0.55));',

      '  float ringMask = smoothstep(ringHalfW + px * 1.5, ringHalfW - px * 1.5, radialDist);',
      '  float edgeShade = 0.22 * pow(clamp(radialDist / max(ringHalfW, 1e-4), 0.0, 1.0), 2.0);',
      '  col = mix(col, mix(tCol, u_colInk, edgeShade), ringMask);',

      '  float rimDist = min(abs(r - (ringR + ringHalfW)), abs(r - (ringR - ringHalfW)));',
      '  col = mix(col, u_colInk, smoothstep(px * 1.8, px * 0.4, rimDist) * 0.72);',

      // Polar crosshairs & theta=0 notch
      '  float crossD = min(abs(dp.x), abs(dp.y));',
      '  col = mix(col, u_colBorder, smoothstep(px * 1.3, px * 0.3, crossD) * smoothstep(ringR * 0.72, ringR * 0.1, r) * 0.55);',
      '  float zeroMark = sdSegment(dp, vec2(0.0, ringR + ringHalfW + px * 3.0), vec2(0.0, ringR + ringHalfW + px * 12.0));',
      '  col = mix(col, u_colAlert, smoothstep(px * 2.0, px * 0.5, zeroMark));',

      // Right upper chamber: T(theta, t) vs dashed T(theta, 0)
      '  float wx0 = 0.485, wx1 = 0.955, wSpan = wx1 - wx0;',
      '  float wyMid = 0.72, wyScale = min(0.056, 0.22 / max(1.0, dot(abs(u_amps), vec4(1.0))));',
      '  float inWaveX = smoothstep(wx0 - 0.004, wx0, uv.x) * smoothstep(wx1 + 0.004, wx1, uv.x);',
      '  float divH = smoothstep(px * 1.5, px * 0.3, abs(uv.y - 0.47)) * step(splitX, uv.x);',
      '  col = mix(col, u_colBorder, divH);',

      '  float zeroAxis = smoothstep(px * 1.3, px * 0.3, abs(uv.y - wyMid)) * inWaveX;',
      '  col = mix(col, u_colBorder, zeroAxis);',

      '  float th = ((uv.x - wx0) / wSpan * 2.0 - 1.0) * PI;',
      '  float T0 = heatTemp(th, 0.0);',
      '  float dT0 = heatDeriv(th, 0.0);',
      '  float y0 = wyMid + T0 * wyScale;',
      '  float slope0 = (dT0 * 2.0 * PI * wyScale) / (wSpan * aspect);',
      '  float dist0 = abs(uv.y - y0) / sqrt(1.0 + slope0 * slope0);',
      '  float dash = step(0.42, fract(uv.x * 46.0));',
      '  col = mix(col, u_colBorder, smoothstep(px * 2.0, px * 0.5, dist0) * inWaveX * dash * 0.88);',

      '  float Tt = heatTemp(th, u_t);',
      '  float dTt = heatDeriv(th, u_t);',
      '  float yt = wyMid + Tt * wyScale;',
      '  float slopet = (dTt * 2.0 * PI * wyScale) / (wSpan * aspect);',
      '  float distt = abs(uv.y - yt) / sqrt(1.0 + slopet * slopet);',
      '  vec3 waveCol = thermalColor(Tt);',

      '  float fillMask = step(min(wyMid, yt), uv.y) * step(uv.y, max(wyMid, yt)) * inWaveX;',
      '  col = mix(col, waveCol, clamp(fillMask * 0.22, 0.0, 1.0));',
      '  col = mix(col, waveCol, clamp(exp(-distt / (px * 6.0)) * 0.24 * inWaveX, 0.0, 1.0));',
      '  col = mix(col, mix(waveCol, u_colInk, 0.42), smoothstep(px * 2.8, px * 0.65, distt) * inWaveX);',

      // Right lower chamber: 4 decaying harmonic bars (k = 1, 2, 3, 5)
      '  float bx0 = 0.50, bx1 = 0.94;',
      '  float by0 = 0.105, byMax = 0.39;',
      '  float maxAmp = max(max(abs(u_amps.x), abs(u_amps.y)), max(abs(u_amps.z), max(abs(u_amps.w), 1.0)));',
      '  float barBase = smoothstep(px * 1.4, px * 0.3, abs(uv.y - by0)) * step(wx0, uv.x) * step(uv.x, wx1);',
      '  col = mix(col, u_colBorder, barBase);',

      '  for (int i = 0; i < 4; i++) {',
      '    float fi = float(i);',
      '    float cx = mix(bx0 + 0.045, bx1 - 0.045, fi / 3.0);',
      '    float halfW = 0.032;',
      '    float aInit = (i == 0) ? abs(u_amps.x) : (i == 1) ? abs(u_amps.y) : (i == 2) ? abs(u_amps.z) : abs(u_amps.w);',
      '    float kFreq = (i == 0) ? 1.0 : (i == 1) ? 2.0 : (i == 2) ? 3.0 : 5.0;',
      '    float aCurr = aInit * exp(-kFreq * kFreq * u_t);',
      '    float hInit = clamp(aInit / maxAmp, 0.0, 1.0) * (byMax - by0);',
      '    float hCurr = clamp(aCurr / maxAmp, 0.0, 1.0) * (byMax - by0);',
      '    vec3 barCol = (i == 0) ? u_colSecondary : (i == 1) ? u_colAccent : (i == 2) ? u_colInk : u_colAlert;',

      '    float inColX = step(cx - halfW, uv.x) * step(uv.x, cx + halfW);',
      '    float inGhostY = step(by0, uv.y) * step(uv.y, by0 + hInit);',
      '    col = mix(col, u_colGrid, inColX * inGhostY * 0.55);',

      '    vec2 gBox = abs(vec2((uv.x - cx) * aspect, uv.y - (by0 + hInit * 0.5))) - vec2(halfW * aspect, hInit * 0.5);',
      '    float gRim = smoothstep(px * 1.6, px * 0.3, abs(length(max(gBox, 0.0)) + min(max(gBox.x, gBox.y), 0.0)));',
      '    col = mix(col, u_colBorder, gRim * 0.85);',

      '    float inLiveY = step(by0, uv.y) * step(uv.y, by0 + hCurr);',
      '    float gradY = clamp((uv.y - by0) / max(hCurr, 1e-4), 0.0, 1.0);',
      '    col = mix(col, mix(barCol, u_colInk, 0.14 * (1.0 - gradY)), inColX * inLiveY * 0.92);',

      '  }',

      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    function renderFallback2D(ctx2d, w, h, timeSec) {
      var p = activeTheme.hex;
      if (state.playing) {
        var dt = state.lastFallbackTime === null ? 0.016 : clamp(timeSec - state.lastFallbackTime, 0, 0.05);
        state.lastFallbackTime = timeSec;
        state.t += dt * 0.28;
        if (state.t > 1.5) state.t -= 1.5;
        syncTimeUI();
      } else {
        state.lastFallbackTime = timeSec;
      }

      drawGrid2D(ctx2d, w, h, 10, 6);
      var splitX = w * 0.44;
      ctx2d.strokeStyle = p.border;
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(splitX, 0);
      ctx2d.lineTo(splitX, h);
      ctx2d.moveTo(splitX, h * 0.53);
      ctx2d.lineTo(w, h * 0.53);
      ctx2d.stroke();

      // Left ring
      var cx = w * 0.22;
      var cy = h * 0.5;
      var ringR = Math.min(w * 0.16, h * 0.31);
      var ringW = Math.max(8, ringR * 0.38);
      var segs = 180;
      for (var s = 0; s < segs; s++) {
        var th = (s / segs) * TWO_PI - Math.PI;
        var a0 = th - Math.PI / 2;
        var a1 = a0 + TWO_PI / segs + 0.01;
        ctx2d.strokeStyle = thermalColorRGBA(evalTemp(th, state.t));
        ctx2d.lineWidth = ringW;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, ringR, a0, a1);
        ctx2d.stroke();
      }

      // Upper-right unwrapped temperature wave
      var wx0 = w * 0.485;
      var wx1 = w * 0.955;
      var wyMid = h * 0.28;
      var maxT = state.amps.reduce(function (s, a) { return s + Math.abs(a); }, 0);
      var wyScale = h * Math.min(0.056, 0.22 / Math.max(1, maxT));

      ctx2d.strokeStyle = p.border;
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(wx0, wyMid);
      ctx2d.lineTo(wx1, wyMid);
      ctx2d.stroke();

      ctx2d.save();
      ctx2d.setLineDash([4, 4]);
      ctx2d.strokeStyle = p.border;
      ctx2d.lineWidth = 1.4;
      ctx2d.beginPath();
      for (var i = 0; i <= 140; i++) {
        var u = i / 140;
        var theta0 = (u * 2 - 1) * Math.PI;
        var px0 = wx0 + (wx1 - wx0) * u;
        var py0 = wyMid - evalTemp(theta0, 0) * wyScale;
        if (i === 0) ctx2d.moveTo(px0, py0);
        else ctx2d.lineTo(px0, py0);
      }
      ctx2d.stroke();
      ctx2d.restore();

      ctx2d.strokeStyle = p.alert;
      ctx2d.lineWidth = 2.4;
      ctx2d.beginPath();
      for (var j = 0; j <= 140; j++) {
        var ut = j / 140;
        var thetat = (ut * 2 - 1) * Math.PI;
        var pxt = wx0 + (wx1 - wx0) * ut;
        var pyt = wyMid - evalTemp(thetat, state.t) * wyScale;
        if (j === 0) ctx2d.moveTo(pxt, pyt);
        else ctx2d.lineTo(pxt, pyt);
      }
      ctx2d.stroke();

      // Lower-right harmonic decay bars
      var ks = [1, 2, 3, 5];
      var barColors = [p.secondary, p.accent, p.ink, p.alert];
      var maxAmp = Math.max(
        1,
        Math.abs(state.amps[0]),
        Math.abs(state.amps[1]),
        Math.abs(state.amps[2]),
        Math.abs(state.amps[3])
      );
      var by0 = h * 0.89;
      var maxBarH = h * 0.28;
      var barW = w * 0.062;
      for (var b = 0; b < 4; b++) {
        var bx = w * (0.545 + b * 0.116) - barW * 0.5;
        var aInit = Math.abs(state.amps[b]);
        var aCurr = aInit * Math.exp(-ks[b] * ks[b] * state.t);
        var hInit = (aInit / maxAmp) * maxBarH;
        var hCurr = (aCurr / maxAmp) * maxBarH;

        ctx2d.fillStyle = hexWithAlpha(p.grid, 0.55);
        ctx2d.fillRect(bx, by0 - hInit, barW, hInit);
        ctx2d.strokeStyle = p.border;
        ctx2d.lineWidth = 1;
        ctx2d.strokeRect(bx, by0 - hInit, barW, hInit);

        ctx2d.fillStyle = barColors[b];
        ctx2d.fillRect(bx, by0 - hCurr, barW, hCurr);

      }
    }

    var stage = window.HarmonicCore.createGLStage(canvas, {
      fragmentSrc: fragmentSrc,
      autoPlay: false,
      onRender: function (ctx, timeSec, dtSec) {
        if (!ctx.isWebGL) return;
        if (state.playing) {
          var dt = clamp(dtSec || 0.016, 0, 0.05);
          state.t += dt * 0.28;
          if (state.t > 1.5) state.t -= 1.5;
          syncTimeUI();
        }
        uploadThemeUniforms(ctx);
        ctx.setUniform2f('u_resolution', ctx.width, ctx.height);
        ctx.setUniform1f('u_time', timeSec);
        ctx.setUniform1f('u_t', state.t);
        ctx.setUniform4f('u_amps', state.amps[0], state.amps[1], state.amps[2], state.amps[3]);
        ctx.drawQuad();
      },
      onFallback: renderFallback2D
    });
    if (stage) {
      stage.setPaused(true);
      activeStages.push(stage);
    }

    function applyPreset(name) {
      state.preset = name;
      setActiveButton(presetButtons, function (b) {
        return b.getAttribute('data-preset') === name;
      });
      if (PRESETS[name]) {
        pauseHeat();
        state.t = name === 'pair' ? 0.12 : 0;
        var vals = PRESETS[name];
        state.amps = vals.slice();
        for (var i = 0; i < ampInputs.length; i++) {
          if (ampInputs[i]) ampInputs[i].value = String(vals[i]);
        }
      }
      syncTimeUI();
      if (stage) stage.triggerRender();
    }

    for (var i = 0; i < presetButtons.length; i++) {
      presetButtons[i].addEventListener('click', function () {
        applyPreset(this.getAttribute('data-preset') || 'impulse');
      });
    }

    function onAmpInput() {
      state.amps = [
        readNum(inputA1, 0),
        readNum(inputA2, 0),
        readNum(inputA3, 0),
        readNum(inputA5, 0)
      ];
      state.preset = 'custom';
      pauseHeat();
      syncTimeUI();
      setActiveButton(presetButtons, function (b) {
        return b.getAttribute('data-preset') === 'custom';
      });
      if (stage) stage.triggerRender();
    }

    for (var j = 0; j < ampInputs.length; j++) {
      if (!ampInputs[j]) continue;
      ampInputs[j].addEventListener('input', onAmpInput);
      ampInputs[j].addEventListener('change', function () {
        this.value = String(readNum(this, 0));
        onAmpInput();
      });
    }

    if (timeSlider) {
      var onTimeSlide = function () {
        pauseHeat();
        state.t = clamp(parseFloat(timeSlider.value) || 0, 0, 1.5);
        syncTimeUI();
        if (stage) stage.triggerRender();
      };
      timeSlider.addEventListener('input', onTimeSlide);
      timeSlider.addEventListener('change', onTimeSlide);
    }

    if (playBtn) {
      setPlayButtonState(playBtn, false);
      playBtn.addEventListener('click', function () {
        state.playing = !state.playing;
        setPlayButtonState(playBtn, state.playing);
        if (stage) {
          stage.setPaused(!state.playing);
          stage.triggerRender();
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        pauseHeat();
        state.t = 0;
        syncTimeUI();
        if (stage) stage.triggerRender();
      });
    }

    syncTimeUI();
  }

  /* =========================================================================
   * Plate 2: Gibbs Phenomenon, Custom Formula & Epicycles (#canvas-gibbs-lab)
   * ========================================================================= */
  function initPlate2Gibbs() {
    var canvas = document.getElementById('canvas-gibbs-lab');
    if (!canvas) return;

    var presetButtons = document.querySelectorAll('.gibbs-preset-btn');
    var exprInput = document.getElementById('gibbs-expr-input');
    var exprApplyBtn = document.getElementById('gibbs-expr-apply');
    var exprStatusEl = document.getElementById('gibbs-expr-status');
    var nSlider = document.getElementById('gibbs-n-slider');
    var nValEl = document.getElementById('gibbs-n-val');
    var fejerToggle = document.getElementById('gibbs-fejer-toggle');
    var zoomToggle = document.getElementById('gibbs-zoom-toggle');
    var rotorToggle = document.getElementById('gibbs-rotors');
    var playBtn = document.getElementById('gibbs-play-btn');
    var overshootValEl = document.getElementById('gibbs-overshoot-val');
    var l2ValEl = document.getElementById('gibbs-l2-val');

    var peakBtn = document.getElementById('gibbs-peak');
    var probeX = document.getElementById('gibbs-x');
    var probeTarget = document.getElementById('gibbs-target');
    var probeSum = document.getElementById('gibbs-sum');
    var axes = document.getElementById('gibbs-axes');
    var modeEl = document.getElementById('gibbs-mode');
    var wheel = document.getElementById('gibbs-wheel');
    var orbit = document.getElementById('gibbs-orbit');

    var PRESETS = {
      square: 'step(sin(x)) * 2 - 1',
      sawtooth: 'saw(x)',
      triangle: '1 - 2 * abs(x) / pi',
      step: 'x > 0 ? 1 : 0'
    };

    var TEX_WIDTH = 2048;
    var curveBytes = new Uint8Array(TEX_WIDTH * 4);
    var curveF = new Float32Array(TEX_WIDTH);
    var curveS = new Float32Array(TEX_WIDTH);
    var curveTex = null;
    var curveDirty = true;

    var nValPrefix = nValEl && nValEl.textContent.indexOf('N') !== -1 ? 'N = ' : '';

    var state = {
      expr: (exprInput && exprInput.value.trim()) || PRESETS.square,
      fn: null,
      series: null,
      N: nSlider ? clamp(parseInt(nSlider.value, 10) || 11, 1, 80) : 11,
      playing: true,
      useFejer: fejerToggle ? Boolean(fejerToggle.checked) : false,
      zoom: zoomToggle ? Boolean(zoomToggle.checked) : false,
      scan: 0.5,
      following: false,
      lastTime: 0,
      zoomCenter: 0.0,
      fMin: -1.0,
      fMax: 1.0,
      yMin: -1.65,
      yMax: 1.65,
      overshootPct: 0.0,
      l2Err: 0.0
    };

    function evalPartialFast(series, N, x, useFejer) {
      var sum = series.a0;
      var c1 = Math.cos(x);
      var s1 = Math.sin(x);
      var ck = 1.0;
      var sk = 0.0;
      var a = series.a;
      var b = series.b;
      for (var k = 1; k <= N; k++) {
        var nextC = c1 * ck - s1 * sk;
        var nextS = s1 * ck + c1 * sk;
        ck = nextC;
        sk = nextS;
        var w = useFejer ? 1.0 - k / (N + 1) : 1.0;
        sum += w * (a[k] * ck + b[k] * sk);
      }
      return sum;
    }

    function analyzeFunction() {
      var samples = 1536;
      var fMin = Infinity;
      var fMax = -Infinity;
      var sMin = Infinity;
      var sMax = -Infinity;
      var prevF = 0;
      var maxJump = 0;
      var jumpX = 0;
      var zeroJump = 0;

      for (var i = 0; i < samples; i++) {
        var x = -Math.PI + ((i + 0.5) / samples) * TWO_PI;
        var fv = state.fn(x);
        if (!Number.isFinite(fv)) fv = 0;
        var sv = evalPartialFast(state.series, state.N, x, state.useFejer);
        if (!Number.isFinite(sv)) sv = 0;
        if (fv < fMin) fMin = fv;
        if (fv > fMax) fMax = fv;
        if (sv < sMin) sMin = sv;
        if (sv > sMax) sMax = sv;
        if (i > 0) {
          var jump = Math.abs(fv - prevF);
          if (Math.abs(x) < 0.08 && jump > zeroJump) zeroJump = jump;
          if (jump > maxJump) {
            maxJump = jump;
            jumpX = x;
          }
        }
        prevF = fv;
      }

      var fFirst = state.fn(-Math.PI + 0.002);
      var fLast = state.fn(Math.PI - 0.002);
      if (Number.isFinite(fFirst) && Number.isFinite(fLast)) {
        var wrapJump = Math.abs(fFirst - fLast);
        if (wrapJump > maxJump) {
          maxJump = wrapJump;
          jumpX = Math.PI;
        }
      }

      var range = Math.max(0, fMax - fMin);
      if (range > 1e-5 && maxJump > 0.15 * range) {
        state.zoomCenter = zeroJump >= maxJump * 0.92 ? 0.0 : jumpX;
      } else {
        state.zoomCenter = 0.0;
      }

      state.fMin = fMin;
      state.fMax = fMax;

      // Share the same bounds across the analytic readout, the CPU plot
      // and the packed 16-bit texture, including for offset user signals.
      var yMid = 0.5 * (fMin + fMax);
      var halfSpan = Math.max(0.25, range * 0.82, (sMax - yMid) * 1.08,
        (yMid - sMin) * 1.08);
      state.yMin = yMid - halfSpan;
      state.yMax = yMid + halfSpan;

      var over = Math.max(0, sMax - fMax, fMin - sMin);
      state.overshootPct = range > 1e-5 ? (over / range) * 100.0 : 0.0;
      // A grid can miss the narrowing first peak. For the two-level
      // presets use its exact location and Parseval's identity instead.
      if (state.expr === PRESETS.square || state.expr === PRESETS.step) {
        var M = Math.ceil(state.N / 2);
        var peak = evalPartialFast(state.series, state.N, Math.PI / (2 * M), false);
        state.overshootPct = state.useFejer ? 0 : 100 * (peak - fMax) / range;
        var errSq = range * range / 4;
        for (var j = 1; j <= state.N; j += 2) {
          var w = state.useFejer ? 1 - j / (state.N + 1) : 1;
          errSq -= 0.5 * w * (2 - w) * Math.pow(state.series.b[j], 2);
        }
        state.l2Err = Math.sqrt(Math.max(0, errSq));
      } else {
        state.l2Err = window.HarmonicCore.Fourier.l2Error(
          state.fn, state.series, state.N, state.useFejer, 4096
        );
      }

      if (overshootValEl) overshootValEl.textContent = '过冲 ' + state.overshootPct.toFixed(2) + '%';
      if (l2ValEl) l2ValEl.textContent = 'L² 误差 ' + state.l2Err.toFixed(4);
      if (nValEl) nValEl.textContent = nValPrefix + state.N;
    }

    function hasStep() {
      return state.expr === PRESETS.square || state.expr === PRESETS.step;
    }

    function peakX() {
      return Math.PI / (2 * Math.ceil(state.N / 2));
    }

    function currentXRange() {
      if (!state.zoom) return [-Math.PI, Math.PI];
      // At low orders the first maximum can lie outside the usual detail window.
      var halfW = hasStep() ? Math.max(0.6, peakX() * 1.33) : 0.6;
      return [state.zoomCenter - halfW, state.zoomCenter + halfW];
    }

    function tidy(number, decimals) {
      if (Math.abs(number) < Math.pow(10, -decimals) * 0.5) return '0';
      if (Math.abs(number) >= 10000) return number.toExponential(1).replace('-', '−');
      return String(+number.toFixed(decimals)).replace('-', '−');
    }

    function plotArea(w, h) {
      var length = Math.max(tidy(state.fMin, 2).length, tidy(state.fMax, 2).length,
        tidy((state.fMin + state.fMax) / 2, 2).length);
      var left = Math.min(w * 0.24, Math.max(35, length * 7 + 15));
      return { x0: left, x1: w - 24, y0: 10, y1: h - 30 };
    }

    // A common set of labels keeps WebGL and Canvas 2D in CSS-pixel alignment.
    var axesKey = '';
    function syncAxes(w, h, box, xr) {
      var key = [w, h, xr[0], xr[1], state.fMin, state.fMax, state.yMin, state.yMax].join('/');
      if (key === axesKey || !axes) return;
      axesKey = key;
      axes.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      axes.replaceChildren();
      function add(tag, attrs, content) {
        var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
        if (content !== undefined) node.textContent = content;
        axes.appendChild(node);
      }
      var steps = w < 320 && state.zoom ? 2 : 4;
      var names = ['−π', '−π/2', '0', 'π/2', 'π'];
      for (var i = 0; i <= steps; i++) {
        var x = box.x0 + (box.x1 - box.x0) * i / steps;
        var label = state.zoom ? tidy(xr[0] + (xr[1] - xr[0]) * i / steps, 2) : names[i * 4 / steps];
        add('line', { x1:x, x2:x, y1:box.y0, y2:box.y1 });
        add('text', { x:x, y:box.y1 + 18, 'text-anchor':'middle' }, label);
      }
      var mid = (state.fMin + state.fMax) / 2;
      var toY = function (v) {
        return box.y1 - (box.y1 - box.y0) * (v - state.yMin) / (state.yMax - state.yMin);
      };
      var ticks = Math.abs(toY(mid) - toY(state.fMin)) > 20 ? [state.fMin, mid, state.fMax] : [mid];
      ticks.forEach(function (v) {
        var y = toY(v);
        add('line', { x1:box.x0, x2:box.x1, y1:y, y2:y });
        add('text', { x:box.x0 - 9, y:y + 4, 'text-anchor':'end' }, tidy(v, 2));
      });
    }

    function followPeak(yes) {
      state.following = yes && hasStep();
      peakBtn.setAttribute('aria-pressed', String(state.following));
    }

    function syncProbe(timeSec, w, h) {
      var dt = Math.max(0, timeSec - state.lastTime);
      state.lastTime = timeSec;
      var xr = currentXRange();
      var box = plotArea(w, h);
      syncAxes(w, h, box, xr);
      if (state.following) state.scan = (peakX() - xr[0]) / (xr[1] - xr[0]);
      else if (state.playing && dt > 0) state.scan = (state.scan + dt * 0.08) % 1;
      var x = xr[0] + state.scan * (xr[1] - xr[0]);
      var v = evalPartialFast(state.series, state.N, x, state.useFejer);
      var jump = hasStep() && Math.abs(Math.sin(x)) < 1e-9;
      if (state.expr === PRESETS.sawtooth && Math.abs(Math.abs(wrapPi(x)) - Math.PI) < 1e-9) jump = true;
      var target = state.fn(wrapPi(x));
      var raw = jump ? '跳点' : Number.isFinite(target) ? tidy(target, 4) : '未定义';
      var xs = tidy(x, 4), vs = tidy(v, 4);
      function put(node, str) { if (node.textContent !== str) node.textContent = str; }
      put(probeX, xs);
      put(probeTarget, raw);
      put(probeSum, vs);
      put(modeEl, state.useFejer ? 'Fejér 平均' : '部分和');
      modeEl.toggleAttribute('data-mean', state.useFejer);
      canvas.setAttribute('aria-valuemin', xr[0].toFixed(6));
      canvas.setAttribute('aria-valuemax', xr[1].toFixed(6));
      canvas.setAttribute('aria-valuenow', x.toFixed(6));
      canvas.setAttribute('aria-valuetext', '位置 ' + xs + '，原函数 ' + raw + '，合成值 ' + vs);
      if (!wheel.hidden && window.HarmonicLabs && window.HarmonicLabs.drawSeriesDial) {
        window.HarmonicLabs.drawSeriesDial(orbit, state.series, state.N, x, state.useFejer);
      }
      return { box: box, value: v };
    }

    function rebuildCurveSamples() {
      if (!state.fn || !state.series) return;
      curveDirty = true;
      var xr = currentXRange();
      var xMin = xr[0];
      var xMax = xr[1];
      var span = xMax - xMin;
      for (var i = 0; i < TEX_WIDTH; i++) {
        var x = xMin + (i / (TEX_WIDTH - 1)) * span;
        var fv = state.fn(wrapPi(x));
        var sv = evalPartialFast(state.series, state.N, x, state.useFejer);
        if (!Number.isFinite(fv)) fv = 0;
        if (!Number.isFinite(sv)) sv = 0;
        curveF[i] = fv;
        curveS[i] = sv;

        var fNorm = clamp((fv - state.yMin) / (state.yMax - state.yMin), 0.0, 1.0);
        var sNorm = clamp((sv - state.yMin) / (state.yMax - state.yMin), 0.0, 1.0);
        var fq = Math.round(fNorm * 65535);
        var sq = Math.round(sNorm * 65535);
        var fHi = Math.floor(fq / 256);
        var sHi = Math.floor(sq / 256);
        var idx = i * 4;
        curveBytes[idx] = fHi;
        curveBytes[idx + 1] = sHi;
        curveBytes[idx + 2] = fq - fHi * 256;
        curveBytes[idx + 3] = sq - sHi * 256;
      }
    }

    function applyExpression(expr, syncPresetButtons) {
      var trimmed = (expr || '').trim();
      if (!trimmed) {
        if (exprStatusEl) {
          exprStatusEl.textContent = '请输入关于 x 的有效数学表达式';
          exprStatusEl.classList.add('is-error');
        }
        return false;
      }

      var compiled = window.HarmonicCore.SafeMathParser.compile(trimmed);
      if (!compiled || !compiled.ok) {
        if (exprStatusEl) {
          exprStatusEl.textContent = (compiled && compiled.error) || '公式解析失败，请检查语法';
          exprStatusEl.classList.add('is-error');
        }
        return false;
      }

      state.expr = trimmed;
      peakBtn.disabled = !hasStep();
      followPeak(state.following);
      state.fn = compiled.fn;
      if (trimmed === PRESETS.square || trimmed === PRESETS.step) {
        var isSquare = trimmed === PRESETS.square;
        state.series = { a0: isSquare ? 0 : 0.5, a: new Float64Array(81), b: new Float64Array(81) };
        for (var j = 1; j <= 80; j += 2) {
          state.series.b[j] = (isSquare ? 4 : 2) / (Math.PI * j);
        }
      } else {
        state.series = window.HarmonicCore.Fourier.computeSeries(state.fn, 80, 4096);
      }
      analyzeFunction();
      rebuildCurveSamples();

      if (exprStatusEl) {
        exprStatusEl.textContent = '公式已解析（N = ' + state.N + '）';
        exprStatusEl.classList.remove('is-error');
      }

      if (syncPresetButtons) {
        setActiveButton(presetButtons, function (b) {
          return PRESETS[b.getAttribute('data-preset')] === trimmed;
        });
      }
      return true;
    }

    wheel.hidden = !rotorToggle.checked;
    applyExpression(state.expr, true);

    var fragmentSrc = [
      GLSL_HEADER,
      'uniform vec2 u_resolution;',
      'uniform float u_probe;',
      'uniform vec2 u_plotX;',
      'uniform vec2 u_plotY;',
      'uniform sampler2D u_curveTex;',
      'uniform vec2 u_xRange;',
      'uniform vec2 u_yRange;',
      'uniform vec2 u_fRange;',
      'uniform float u_useFejer;',

      'vec2 sampleCurve(float u, out float jumpFlag) {',
      '  float idx = clamp(u * 2047.0, 0.0, 2046.999);',
      '  float i0 = floor(idx);',
      '  float f = idx - i0;',
      '  vec4 t0 = texture2D(u_curveTex, vec2((i0 + 0.5) / 2048.0, 0.5));',
      '  vec4 t1 = texture2D(u_curveTex, vec2((i0 + 1.5) / 2048.0, 0.5));',
      '  vec2 pair0 = mix(vec2(u_yRange.x), vec2(u_yRange.y), (t0.rg * 256.0 + t0.ba) / 257.0);',
      '  vec2 pair1 = mix(vec2(u_yRange.x), vec2(u_yRange.y), (t1.rg * 256.0 + t1.ba) / 257.0);',
      '  float f0 = pair0.x, s0 = pair0.y;',
      '  float f1 = pair1.x, s1 = pair1.y;',
      '  jumpFlag = step(max(0.00001, 0.15 * (u_fRange.y - u_fRange.x)), abs(f1 - f0));',
      '  float fv = jumpFlag > 0.5 ? (f < 0.5 ? f0 : f1) : mix(f0, f1, f);',
      '  float sv = mix(s0, s1, f);',
      '  return vec2(fv, sv);',
      '}',

      'void main() {',
      '  float aspect = u_resolution.x / max(u_resolution.y, 1.0);',
      '  float px = 1.0 / max(u_resolution.y, 1.0);',
      '  vec2 uv = v_uv;',

      '  vec3 col = u_colBg;',
      '  float x0 = u_plotX.x, x1 = u_plotX.y;',
      '  float y0 = u_plotY.x, y1 = u_plotY.y;',
      '  float plotW = x1 - x0, plotH = y1 - y0;',
      '  float u = clamp((uv.x - x0) / plotW, 0.0, 1.0);',
      '  float inPlotX = step(x0, uv.x) * step(uv.x, x1);',
      '  float inPlotY = step(y0, uv.y) * step(uv.y, y1);',
      '  float inPlot = inPlotX * inPlotY;',

      '  float ySpan = max(u_yRange.y - u_yRange.x, 0.2);',
      '  float yVal = mix(u_yRange.x, u_yRange.y, clamp((uv.y - y0) / plotH, 0.0, 1.0));',
      '  float yZeroUV = y0 + ((0.0 - u_yRange.x) / ySpan) * plotH;',
      '  float xZeroU = (0.0 - u_xRange.x) / max(u_xRange.y - u_xRange.x, 1e-4);',
      '  float xZeroUV = x0 + xZeroU * plotW;',

      '  if (yZeroUV >= y0 && yZeroUV <= y1) {',
      '    col = mix(col, u_colBorder, smoothstep(px * 1.4, px * 0.3, abs(uv.y - yZeroUV)) * inPlotX);',
      '  }',
      '  if (xZeroU >= 0.0 && xZeroU <= 1.0) {',
      '    col = mix(col, u_colBorder, smoothstep(px * 1.4, px * 0.3, abs(uv.x - xZeroUV) * aspect) * inPlotY);',
      '  }',

      '  float yMaxUV = y0 + ((u_fRange.y - u_yRange.x) / ySpan) * plotH;',
      '  float yMinUV = y0 + ((u_fRange.x - u_yRange.x) / ySpan) * plotH;',
      '  float boundLine = min(abs(uv.y - yMaxUV), abs(uv.y - yMinUV));',
      '  col = mix(col, u_colBorder, smoothstep(px * 1.2, px * 0.2, boundLine) * inPlotX * step(0.45, fract(uv.x * 48.0)) * 0.72);',

      '  float jumpFlag = 0.0;',
      '  vec2 cVal = sampleCurve(u, jumpFlag);',
      '  float du = 1.0 / 2047.0;',
      '  float jfL = 0.0, jfR = 0.0;',
      '  vec2 cL = sampleCurve(max(0.0, u - du), jfL);',
      '  vec2 cR = sampleCurve(min(1.0, u + du), jfR);',

      // Target curve f(x)
      '  float fSlope = (jfL + jfR) > 0.5 ? 0.0 : ((cR.x - cL.x) / ySpan * plotH) / (2.0 * du * plotW * aspect);',
      '  float fUV = y0 + ((cVal.x - u_yRange.x) / ySpan) * plotH;',
      '  float fDist = abs(uv.y - fUV) / sqrt(1.0 + fSlope * fSlope);',
      '  float vJump = (jumpFlag > 0.5) ? step(min(cL.x, cR.x), yVal) * step(yVal, max(cL.x, cR.x)) : 0.0;',
      '  float fStroke = max(1.0 - smoothstep(px * 0.32, px * 1.45, fDist), vJump * 0.35);',
      '  col = mix(col, mix(u_colBorder, u_colInk, 0.32), clamp(fStroke * inPlot * 0.95, 0.0, 1.0));',

      // Partial sum S_N(x)
      '  float sSlope = ((cR.y - cL.y) / ySpan * plotH) / (2.0 * du * plotW * aspect);',
      '  float sUV = y0 + ((cVal.y - u_yRange.x) / ySpan) * plotH;',
      '  float sDist = abs(uv.y - sUV) / sqrt(1.0 + sSlope * sSlope);',

      '  float overAmt = max(0.0, max(cVal.y - u_fRange.y, u_fRange.x - cVal.y));',
      '  float spikeAmt = smoothstep(0.008, 0.024, overAmt) * (1.0 - u_useFejer);',
      '  vec3 baseCurveCol = mix(u_colInk, u_colSecondary, u_useFejer);',
      '  vec3 curveCol = mix(baseCurveCol, u_colAlert, spikeAmt);',

      '  float halo = exp(-sDist / (px * 2.3)) * (0.05 + 0.04 * spikeAmt);',
      '  col = mix(col, curveCol, clamp(halo * inPlot, 0.0, 0.45));',
      '  col = mix(col, curveCol, clamp((1.0 - smoothstep(px * 0.65, px * 2.0, sDist)) * inPlot, 0.0, 1.0));',

      // Traveling Fourier scan cursor
      '  float scanU = u_probe;',
      '  float scanX = x0 + scanU * plotW;',
      '  float scanLine = smoothstep(px * 1.4, px * 0.3, abs(uv.x - scanX) * aspect) * inPlotY;',
      '  col = mix(col, u_colAccent, scanLine * 0.55);',
      '  float jDummy = 0.0;',
      '  vec2 cScan = sampleCurve(scanU, jDummy);',
      '  float scanY = y0 + ((cScan.y - u_yRange.x) / ySpan) * plotH;',
      '  float scanDot = length(vec2((uv.x - scanX) * aspect, uv.y - scanY));',
      '  col = mix(col, u_colAccent, clamp(exp(-scanDot / (px * 6.0)) * 0.25, 0.0, 1.0));',
      '  col = mix(col, u_colInk, smoothstep(px * 5.4, px * 3.2, scanDot));',
      '  col = mix(col, u_colAccent, smoothstep(px * 2.8, px * 1.4, scanDot));',

      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    function renderFallback2D(ctx2d, w, h, timeSec) {
      var p = activeTheme.hex;
      ctx2d.fillStyle = p.bg;
      ctx2d.fillRect(0, 0, w, h);
      var probe = syncProbe(timeSec, w, h);
      var x0 = probe.box.x0, x1 = probe.box.x1;
      var y0 = probe.box.y0, y1 = probe.box.y1;
      var plotW = x1 - x0;
      var plotH = y1 - y0;
      var ySpan = Math.max(0.2, state.yMax - state.yMin);

      function toCanvasY(v) {
        return y1 - ((v - state.yMin) / ySpan) * plotH;
      }

      var yZero = toCanvasY(0);
      if (yZero >= y0 && yZero <= y1) {
        ctx2d.strokeStyle = p.border;
        ctx2d.lineWidth = 1;
        ctx2d.beginPath();
        ctx2d.moveTo(x0, yZero);
        ctx2d.lineTo(x1, yZero);
        ctx2d.stroke();
      }

      // Target f(x)
      ctx2d.strokeStyle = p.border;
      ctx2d.lineWidth = 1.6;
      ctx2d.beginPath();
      for (var i = 0; i < TEX_WIDTH; i++) {
        var px = x0 + (i / (TEX_WIDTH - 1)) * plotW;
        var py = toCanvasY(curveF[i]);
        if (i === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.stroke();

      // Partial sum S_N(x)
      var baseCol = state.useFejer ? p.secondary : p.ink;
      ctx2d.lineWidth = 2.4;
      ctx2d.lineJoin = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(x0, toCanvasY(curveS[0]));
      var lastColor = null;
      for (var j = 1; j < TEX_WIDTH; j++) {
        var sv = curveS[j];
        var outside = !state.useFejer && (sv > state.fMax + 0.015 || sv < state.fMin - 0.015);
        var color = outside ? p.alert : baseCol;
        if (color !== lastColor) {
          if (lastColor !== null) {
            ctx2d.stroke();
            ctx2d.beginPath();
            ctx2d.moveTo(x0 + ((j - 1) / (TEX_WIDTH - 1)) * plotW, toCanvasY(curveS[j - 1]));
          }
          ctx2d.strokeStyle = color;
          lastColor = color;
        }
        ctx2d.lineTo(x0 + (j / (TEX_WIDTH - 1)) * plotW, toCanvasY(sv));
      }
      ctx2d.stroke();

      // Traveling scan cursor
      var scanX = x0 + state.scan * plotW;
      var scanY = toCanvasY(probe.value);
      ctx2d.strokeStyle = hexWithAlpha(p.accent, 0.55);
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(scanX, y0);
      ctx2d.lineTo(scanX, y1);
      ctx2d.stroke();
      ctx2d.fillStyle = p.accent;
      ctx2d.beginPath();
      ctx2d.arc(scanX, scanY, 4.5, 0, TWO_PI);
      ctx2d.fill();
    }

    var stage = window.HarmonicCore.createGLStage(canvas, {
      fragmentSrc: fragmentSrc,
      autoPlay: true,
      onInit: function (ctx) {
        if (!ctx.isWebGL) return;
        var gl = ctx.gl;
        curveTex = ctx.createDataTexture(TEX_WIDTH, 1, curveBytes);
        curveDirty = false;
        gl.bindTexture(gl.TEXTURE_2D, curveTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      },
      onRender: function (ctx, timeSec) {
        if (!ctx.isWebGL || !state.series) return;
        var w = ctx.cssWidth, h = ctx.cssHeight;
        var box = syncProbe(timeSec, w, h).box;
        if (curveTex) {
          if (curveDirty) {
            ctx.updateDataTexture(curveTex, TEX_WIDTH, 1, curveBytes);
            curveDirty = false;
          }
          ctx.setUniformTexture('u_curveTex', curveTex, 0);
        }
        uploadThemeUniforms(ctx);
        var xr = currentXRange();
        ctx.setUniform2f('u_resolution', w, h);
        ctx.setUniform1f('u_probe', state.scan);
        ctx.setUniform2f('u_plotX', box.x0 / w, box.x1 / w);
        ctx.setUniform2f('u_plotY', 1 - box.y1 / h, 1 - box.y0 / h);
        ctx.setUniform2f('u_xRange', xr[0], xr[1]);
        ctx.setUniform2f('u_yRange', state.yMin, state.yMax);
        ctx.setUniform2f('u_fRange', state.fMin, state.fMax);
        ctx.setUniform1f('u_useFejer', state.useFejer ? 1.0 : 0.0);
        ctx.drawQuad();
      },
      onFallback: renderFallback2D
    });
    if (stage) activeStages.push(stage);

    function freeze() {
      state.playing = false;
      stage.setPaused(true);
      setPlayButtonState(playBtn, false);
    }

    function seek(u) {
      freeze();
      followPeak(false);
      state.scan = clamp(u, 0, 1);
      stage.triggerRender();
    }

    window.HarmonicLabs.scrub(canvas, function (x, y, width, height) {
      if (!stage) return;
      var box = plotArea(width, height);
      seek((x - box.x0) / (box.x1 - box.x0));
    });
    canvas.addEventListener('keydown', function (e) {
      if (!stage) return;
      var delta = e.shiftKey ? 0.05 : 0.0025;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') seek(state.scan - delta);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') seek(state.scan + delta);
      else if (e.key === 'Home') seek(0);
      else if (e.key === 'End') seek(1);
      else return;
      e.preventDefault();
    });
    peakBtn.addEventListener('click', function () {
      if (!stage || !hasStep()) return;
      freeze();
      followPeak(!state.following);
      stage.triggerRender();
    });

    for (var i = 0; i < presetButtons.length; i++) {
      presetButtons[i].addEventListener('click', function () {
        var preset = this.getAttribute('data-preset') || 'square';
        var expr = PRESETS[preset] || PRESETS.square;
        if (exprInput) exprInput.value = expr;
        if (applyExpression(expr, false)) {
          setActiveButton(presetButtons, function (b) {
            return b.getAttribute('data-preset') === preset;
          });
          if (stage) stage.triggerRender();
        }
      });
    }

    function submitFormula() {
      if (!exprInput) return;
      if (applyExpression(exprInput.value, true) && stage) {
        stage.triggerRender();
      }
    }

    if (exprApplyBtn) {
      exprApplyBtn.addEventListener('click', submitFormula);
    }

    if (exprInput) {
      exprInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitFormula();
        }
      });
    }

    if (nSlider) {
      var onNSlide = function () {
        state.N = clamp(parseInt(nSlider.value, 10) || 1, 1, 80);
        analyzeFunction();
        rebuildCurveSamples();
        if (exprStatusEl && !exprStatusEl.classList.contains('is-error')) {
          exprStatusEl.textContent = '公式已解析（N = ' + state.N + '）';
        }
        if (stage) stage.triggerRender();
      };
      nSlider.addEventListener('input', onNSlide);
      nSlider.addEventListener('change', onNSlide);
    }

    if (fejerToggle) {
      fejerToggle.addEventListener('change', function () {
        state.useFejer = Boolean(fejerToggle.checked);
        analyzeFunction();
        rebuildCurveSamples();
        if (stage) stage.triggerRender();
      });
    }

    rotorToggle.addEventListener('change', function () {
      wheel.hidden = !rotorToggle.checked;
      if (stage) stage.triggerRender();
    });
    if (zoomToggle) {
      zoomToggle.addEventListener('change', function () {
        state.zoom = Boolean(zoomToggle.checked);
        rebuildCurveSamples();
        if (stage) stage.triggerRender();
      });
    }

    if (playBtn && stage) {
      setPlayButtonState(playBtn, state.playing);
      playBtn.addEventListener('click', function () {
        state.playing = !state.playing;
        if (state.playing) followPeak(false);
        stage.setPaused(!state.playing);
        setPlayButtonState(playBtn, state.playing);
        if (state.playing) stage.triggerRender();
      });
    }
  }

  function init() {
    if (!window.HarmonicCore) return;
    activeTheme = THEME_PALETTES[getCurrentToneName()];
    initPlate0Hero();
    initPlate1Heat();
    initPlate2Gibbs();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
