/* 与正文案例共用数据的小实验。图形直接使用纸本主题的 CSS 颜色。 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const PI = Math.PI;
  const ink = 'var(--ink)';
  const bronze = 'var(--accent)';
  const green = 'var(--viridian)';
  const rule = 'var(--hairline)';

  // Use the actual plot width as the horizontal viewBox so lettering stays
  // legible when the reader changes the viewport or zoom level.
  function plot(svg, height) {
    const width = Math.max(270, Math.round(svg.clientWidth));
    const layer = document.createDocumentFragment();
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    function shape(name, attrs) {
      const node = document.createElementNS('http://www.w3.org/2000/svg', name);
      Object.keys(attrs).forEach(key => node.setAttribute(key, attrs[key]));
      layer.appendChild(node);
      return node;
    }
    function path(d, stroke, thickness, dash) {
      shape('path', { d, fill: 'none', stroke, 'stroke-width': thickness,
        'stroke-linejoin': 'round', 'stroke-dasharray': dash || 'none' });
    }
    function line(x, y, endX, endY, color = rule, dash) {
      path('M' + x + ' ' + y + ' L' + endX + ' ' + endY, color, 1, dash);
    }
    function dot(cx, cy, fill, radius = 3.5, stroke = 'var(--paper)') {
      shape('circle', { cx, cy, r: radius, fill, stroke, 'stroke-width': 1.25 });
    }
    function label(x, y, value, anchor = 'middle', color = 'var(--muted)') {
      shape('text', { x, y, fill: color, 'text-anchor': anchor }).textContent = value;
    }
    function curve(count, x, y, color, dash, thickness = 2) {
      let d = '';
      for (let i = 0; i <= count; i++) {
        d += (i ? 'L' : 'M') + x(i).toFixed(2) + ' ' + y(i).toFixed(2);
      }
      path(d, color, thickness, dash);
    }
    function finish(description) {
      svg.setAttribute('aria-label', description);
      svg.replaceChildren(layer);
    }
    return { width, line, dot, label, path, curve, shape, finish };
  }

  function values(row, entries) {
    row.replaceChildren(...entries.map(([name, value]) => {
      const cell = document.createElement('span');
      const heading = document.createElement('small');
      heading.textContent = name;
      cell.append(heading, document.createTextNode(value));
      return cell;
    }));
  }

  // The chapter compares the exact solution with a finite sine series.
  // Force exact zeros at the nodes.
  function stringCoefficient(n, denom) {
    if (n % denom === 0) return 0;
    const p = 1 / denom;
    return 2 * Math.sin(n * PI * p) / ((PI * n) ** 2 * p * (1 - p));
  }

  function drawString() {
    const denom = Number($('pluck-position').value);
    const p = 1 / denom;
    const time = Number($('pluck-time').value);
    const distance = 2 * time; // ct/L over one period T = 2L/c
    const N = Number($('pluck-order').value);
    $('pluck-order-value').value = N;
    const coeffs = [0];
    for (let n = 1; n <= Math.max(N, 6); n++) {
      coeffs.push(stringCoefficient(n, denom));
    }
    function extended(u) {
      // Fold any point back into [-1,1) and use the odd extension.
      const v = u - 2 * Math.floor((u + 1) / 2);
      const a = Math.abs(v);
      return Math.sign(v) * (a <= p ? a / p : (1 - a) / (1 - p));
    }
    function travelling(u) {
      return (extended(u - distance) + extended(u + distance)) / 2;
    }
    const weights = coeffs.map((b, n) => b * Math.cos(n * PI * distance));
    function partial(u) {
      let sum = 0;
      for (let n = 1; n <= N; n++) sum += weights[n] * Math.sin(PI * n * u);
      return sum;
    }
    const g = plot($('pluck-plot'), 260);
    const x = u => 38 + u * (g.width - 62);
    const y = v => 132 - v * 98;
    [-1, -0.5, 0, 0.5, 1].forEach(v => {
      g.line(x(0), y(v), x(1), y(v), v === 0 ? 'var(--hairline-strong)' : rule);
      g.label(29, y(v) + 4, v, 'end');
    });
    [0, 0.25, 0.5, 0.75, 1].forEach((u, i) => {
      g.line(x(u), y(-1), x(u), y(1));
      g.label(x(u), 252, ['0', '1/4', '1/2', '3/4', '1'][i]);
    });
    g.line(x(p), y(-1), x(p), y(1), bronze, '2 4');
    g.label(x(p), 20, 'p = 1/' + denom, 'middle', bronze);
    // 480 intervals include all four pluck positions and their reflected corners.
    g.curve(480, i => x(i / 480), i => y(partial(i / 480)), green, null, 2.5);
    g.curve(480, i => x(i / 480), i => y(travelling(i / 480)), bronze, '6 4');
    g.dot(x(p), y(travelling(p)), bronze, 5);
    g.dot(x(p), y(partial(p)), green, 3);
    g.dot(x(0), y(0), ink);
    g.dot(x(1), y(0), ink);
    values($('pluck-coefficients'), coeffs.slice(1, 7).map((v, i) =>
      ['b' + '₁₂₃₄₅₆'[i], v ? v.toFixed(4) : '0']));
    const fmt = v => Math.abs(v) < 5e-5 ? '0.0000' : v.toFixed(4);
    const description = '拨在 1/' + denom + ' 处，第 ' + denom + ' 阶及其整数倍消失。'
      + (time === 0 ? '保留至第 ' + N + ' 阶，拨弦点高度 ' + fmt(partial(p))
        + '，还差 ' + fmt(1 - partial(p)) + '。'
        : '在原拨弦点，行波给出的位移为 ' + fmt(travelling(p))
        + '，保留至第 ' + N + ' 阶的驻波给出 ' + fmt(partial(p)) + '。');
    $('pluck-results').textContent = description;
    g.finish('行波解与驻波和，经过 ' + time + ' 个周期。' + description);
  }

  function drawSampling() {
    const fs = 1024;
    const freq = Number($('sample-frequency').value);
    const N = Number($('sample-size').value);
    const sine = $('sample-phase').value === 'sin';
    const hann = $('sample-window').value === 'hann';
    const wave = t => (sine ? Math.sin : Math.cos)(2 * PI * freq * t / fs);
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    let gain = 0;
    for (let n = 0; n < N; n++) {
      const w = hann ? 0.5 - 0.5 * Math.cos(2 * PI * n / N) : 1;
      gain += w;
      re[n] = w * wave(n);
    }
    window.HarmonicCore.FFT.fft1d(re, im);
    const amp = [];
    let peak = 0;
    for (let k = 0; k <= N / 2; k++) {
      const factor = k === 0 || k === N / 2 ? 1 : 2;
      amp[k] = Math.hypot(re[k], im[k]) * factor / gain;
      if (amp[k] > amp[peak]) peak = k;
    }
    const empty = amp[peak] < 1e-10;
    const df = fs / N;
    const g = plot($('sample-plot'), 350);
    const x = u => 38 + u * (g.width - 66);
    const y = v => 84 - 48 * v;
    const z = v => 310 - 94 * v;
    g.label(6, 17, '采样前的波形', 'start', ink);
    g.label(g.width - 5, 17, '样本序号 n', 'end');
    g.label(6, 194, '单边幅度谱', 'start', ink);
    g.label(g.width - 5, 194, '频率 / Hz', 'end');
    [0, 0.25, 0.5, 0.75, 1].forEach(u => {
      g.line(x(u), y(1), x(u), y(-1));
      g.label(x(u), 154, u * 16);
      g.line(x(u), z(0), x(u), z(1));
      g.label(x(u), 332, u * 512);
    });
    [-1, 0, 1].forEach(v => {
      g.line(x(0), y(v), x(1), y(v));
      g.label(29, y(v) + 4, v, 'end');
    });
    [0, 0.5, 1].forEach(v => {
      g.line(x(0), z(v), x(1), z(v));
      g.label(29, z(v) + 4, v, 'end');
    });
    g.curve(640, i => x(i / 640), i => y(wave(i / 40)), green, null, 1.65);
    for (let n = 0; n <= 16; n++) g.dot(x(n / 16), y(wave(n)), bronze, 3.8);
    // The first panel shows raw samples. Windowing is only applied to the DFT.
    let stems = '';
    for (let k = 0; k < amp.length; k++) {
      if (amp[k] < 1e-10) continue;
      stems += 'M' + x(2 * k / N) + ' ' + z(0) + 'V' + z(amp[k]);
    }
    if (stems) g.path(stems, ink, Math.min(3, (x(1) - x(0)) / N));
    if (!empty) {
      const px = x(peak * 2 / N);
      g.dot(px, z(amp[peak]), bronze, 4.2);
      const right = peak > N / 4;
      g.label(px + (right ? -9 : 9), z(amp[peak]) + 2, peak * df + ' Hz', right ? 'end' : 'start', bronze);
    } else {
      g.label(x(0.5), z(0.5) - 6, '全部样本为零', 'middle', bronze);
    }
    const metrics = '频点间隔 ' + df + ' Hz　' + (empty ? '无可测峰值' :
      '峰值 ' + peak * df + ' Hz　振幅 ' + amp[peak].toFixed(4));
    let observation;
    if (empty) {
      observation = '正弦波在每个采样时刻都过零。改选余弦，对比临界频率下的相位影响。';
    } else if (freq === fs / 2) {
      observation = '余弦样本在 1 和 −1 间交替。512 Hz 是单独的奈奎斯特频点，单边振幅不加倍。';
    } else if (freq > fs / 2) {
      observation = sine
        ? '904 Hz 正弦折成 −120 Hz。相对于 120 Hz 正弦，采样值反号，幅度谱仍相同。'
        : '904 Hz 与 120 Hz 余弦留下相同的样本。增加记录长度也无法解除混叠。';
    } else if (freq % df) {
      observation = '窗口装下 ' + freq / df + ' 个周期，真实频率位于两格之间。'
        + (hann ? '汉恩窗降低远端旁瓣，同时让主瓣变宽。' : '改为 256 点，检查能量是否重新集中。');
    } else {
      observation = '窗口装下 ' + freq / df + ' 个周期，频率落在第 ' + freq / df + ' 格。'
        + (hann ? '汉恩窗使相邻格也出现分量。' : '在矩形窗下，能量集中在一个单边频点。');
    }
    $('sample-metrics').value = metrics;
    $('sample-observation').textContent = observation;
    g.finish(freq + ' Hz，前 17 个样本与 ' + N + ' 点单边谱。' + metrics);
  }

  // The same samples, symmetric Hann window and hop as in Python example 10.
  // Changing the selected frame only moves the marker, so cache the FFTs.
  function spectrogram(length, reverse) {
    const fs = 1024;
    const hop = 32;
    const x = new Float64Array(fs);
    for (let n = 0; n < fs; n++) {
      const t = (reverse ? fs - 1 - n : n) / fs;
      x[n] = Math.sin(2 * PI * (t < 0.5 ? 64 : 192) * t);
    }
    const windowValues = Float64Array.from({ length }, (_, n) =>
      (1 - Math.cos(2 * PI * n / (length - 1))) / 2);
    const frames = [];
    let maximum = 0;
    for (let start = 0; start + length <= fs; start += hop) {
      const re = Float64Array.from(windowValues, (w, n) => x[start + n] * w);
      const im = new Float64Array(length);
      window.HarmonicCore.FFT.fft1d(re, im);
      const amplitudes = Array.from(re.subarray(0, length / 2 + 1), (v, k) =>
        Math.hypot(v, im[k]));
      const peak = Math.max(...amplitudes);
      const bins = [];
      amplitudes.forEach((v, k) => {
        if (v > 0.85 * peak) bins.push(k * fs / length);
      });
      frames.push({ center: start + length / 2, amplitudes, bins });
      maximum = Math.max(maximum, peak);
    }
    return { fs, hop, frames, maximum, length, reverse };
  }

  let spectrum;
  function drawSTFT() {
    const length = Number($('stft-length').value);
    const reverse = $('stft-order').value === 'reverse';
    if (!spectrum || spectrum.length !== length || spectrum.reverse !== reverse) {
      spectrum = spectrogram(length, reverse);
    }
    const { fs, hop, frames, maximum } = spectrum;
    const slider = $('stft-mid');
    slider.min = length / 2;
    slider.max = fs - length / 2;
    const center = Number(slider.value);
    const time = (center / fs).toFixed(3) + ' 秒';
    $('stft-time').value = time;
    slider.setAttribute('aria-valuetext', time);
    const selected = frames[(center - length / 2) / hop];
    const g = plot($('stft-plot'), 282);
    const left = 40, right = g.width - 21, top = 56, bottom = 234;
    const x = t => left + (right - left) * t / fs;
    const y = hz => bottom - (bottom - top) * hz / 256;
    const df = fs / length;
    g.label(3, 15, '频率 / Hz', 'start', ink);
    g.label(right, 15, '窗宽 ' + (length * 1000 / fs) + ' ms', 'end', bronze);
    g.label(right, 277, '时间 / 秒', 'end', ink);
    [0, 64, 128, 192, 256].forEach(hz => {
      g.line(left, y(hz), right, y(hz));
      g.label(left - 8, y(hz) + 4, hz, 'end');
    });
    [0, 0.25, 0.5, 0.75, 1].forEach(t => {
      g.line(x(t * fs), top, x(t * fs), bottom, rule, '3 3');
      g.label(x(t * fs), bottom + 20, t);
    });
    frames.forEach(frame => {
      for (let k = 0; k * df <= 256; k++) {
        const db = 20 * Math.log10(frame.amplitudes[k] / maximum);
        if (db <= -40) continue;
        const y1 = y(Math.min(256, (k + 0.5) * df));
        const y2 = y(Math.max(0, (k - 0.5) * df));
        g.shape('rect', {
          x: x(frame.center - hop / 2), y: y1,
          width: x(hop) - left, height: y2 - y1,
          fill: green, opacity: 1 + db / 40, 'shape-rendering': 'crispEdges'
        });
      }
    });
    const a = x(center - length / 2), b = x(center + length / 2);
    g.path('M' + a + ' 44V34H' + b + 'V44', bronze, 1.5);
    g.line(x(center), 34, x(center), bottom + 4, bronze);
    selected.bins.forEach(hz => g.dot(x(center), y(hz), bronze, 4.5));
    const metrics = '频点间隔 ' + df + ' Hz　超过本帧峰值 85% 的频点 ' +
      selected.bins.join('、') + ' Hz';
    $('stft-metrics').value = metrics;
    g.finish((reverse ? '先 192 Hz 后 64 Hz。' : '先 64 Hz 后 192 Hz。') +
      '选中 ' + time + '。' + metrics);
  }

  function drawHaar() {
    const original = [5, 7, 6, 6, 5, 13, 14, 12];
    const threshold = Number($('haar-threshold').value);
    $('haar-threshold-value').value = threshold.toFixed(1);
    const reconstructed = [];
    const details = [];
    let loss = 0;
    for (let i = 0; i < original.length; i += 2) {
      const a = (original[i] + original[i + 1]) / Math.SQRT2;
      const d = (original[i] - original[i + 1]) / Math.SQRT2;
      const discard = Math.abs(d) < threshold;
      const kept = discard ? 0 : d;
      reconstructed.push((a + kept) / Math.SQRT2, (a - kept) / Math.SQRT2);
      if (discard) loss += d * d;
      details.push(['第 ' + (i / 2 + 1) + ' 对', d.toFixed(2) + (discard && d ? ' → 0' : '')]);
    }
    const g = plot($('haar-plot'), 222);
    const x = i => 32 + (i + 0.5) * (g.width - 44) / 8;
    const y = v => 190 - 10.6 * v;
    [0, 4, 8, 12, 16].forEach(v => {
      g.label(24, y(v) + 4, v, 'end');
      g.line(x(-0.5), y(v), x(7.5), y(v));
    });
    [1.5, 3.5, 5.5].forEach(i => g.line(x(i), y(0), x(i), y(16), rule, '4 3'));
    g.curve(7, x, i => y(original[i]), bronze, '6 4');
    g.curve(7, x, i => y(reconstructed[i]), green);
    original.forEach((v, i) => {
      g.dot(x(i), y(v), 'var(--paper)', 4.7, bronze);
      g.dot(x(i), y(reconstructed[i]), green, 3.8);
      g.label(x(i), 209, i + 1);
      g.label(x(i), y(Math.max(v, reconstructed[i])) - 11, Math.round(reconstructed[i]), 'middle', green);
    });
    values($('haar-coefficients'), details);
    const result = '重建为 ' + reconstructed.map(Math.round).join('、') + '。均方误差 '
      + (loss / original.length).toFixed(3) + '。' + (threshold > 4 * Math.SQRT2
        ? '第 3 对的突变也消失了。' : threshold > Math.SQRT2
          ? '第 3 对的突变保留下来。' : '全部非零细节均保留。');
    $('haar-results').textContent = result;
    g.finish('原始读数与阈值 ' + threshold + ' 对应的重建。' + result);
  }

  // Multiply by (1 - q^m) in descending degree so the same factor is
  // never used twice. Intermediate coefficients need exact integer arithmetic.
  let normalizedTrace = 0;
  function drawHecke() {
    const p = Number($('hecke-prime').value);
    const limit = p * p;
    const a = Array(limit + 1).fill(0n);
    a[1] = 1n;
    for (let m = 1; m < limit; m++) {
      for (let power = 0; power < 24; power++) {
        for (let k = limit; k > m; k--) a[k] -= a[k - m];
      }
    }
    const det = BigInt(p) ** 11n;
    const fmt = n => String(n).replace('-', '−');
    const term = a[p] < 0n ? ' + ' + (-a[p]) : ' − ' + a[p];
    $('hecke-polynomial').textContent = '1' + term + 'T + ' + det + 'T²';
    values($('hecke-values'), [
      ['傅里叶系数 τ(p)', fmt(a[p])], ['行列式 p¹¹', fmt(det)], ['τ(p²)', fmt(a[limit])]
    ]);
    const match = a[p] ** 2n - det === a[limit];
    $('hecke-equality').textContent = 'τ(' + limit + ') = ' + fmt(a[limit]) +
      (match ? ' = ' : ' ≠ ') + '(' + fmt(a[p]) + ')² − ' + det;
    normalizedTrace = Number(a[p]) / (2 * Math.sqrt(Number(det)));
    $('roots-prime').value = String(p);
    drawRoots();
  }

  function drawRoots() {
    const g = plot($('roots-plot'), 213);
    const cx = g.width / 2, cy = 104, radius = 83;
    const x = cx + radius * normalizedTrace;
    const h = radius * Math.sqrt(1 - normalizedTrace ** 2);
    g.shape('circle', { cx, cy, r: radius, fill: 'none', stroke: 'var(--hairline-strong)' });
    g.line(cx, 5, cx, 202);
    g.line(12, cy, g.width - 12, cy);
    g.label(cx - radius - 7, cy + 5, '−1', 'end');
    g.label(cx + radius + 7, cy + 5, '1', 'start');
    g.line(x, cy - h, x, cy + h, bronze, '3 4');
    for (const sign of [-1, 1]) {
      const y = cy + sign * h;
      g.path('M' + cx + ' ' + cy + 'L' + x + ' ' + y, green, 1.8);
      g.dot(x, y, green, 4);
      g.label(x, y + (sign === 1 ? 17 : -10), sign === 1 ? 'β′' : 'α′', 'middle', green);
    }
    g.dot(cx, cy, ink, 2.6);
    g.dot(x, cy, bronze, 4);
    const result = 'p = ' + $('roots-prime').value + '，中点横坐标 ' +
      normalizedTrace.toFixed(4).replace('-', '−');
    $('roots-value').textContent = result;
    g.finish('归一化后的共轭特征值关于实轴对称。' + result);
  }

  function drawPacket() {
    const r = Number($('packet-size').value);
    const delta = 1 / r;
    const g = plot($('packet-plot'), 224);
    const mid = g.width / 2, ox = mid - 84, oy = 63, radius = 122;
    const x = t => ox + radius * Math.cos(t);
    const y = t => oy + radius * Math.sin(t);
    g.curve(64, i => x(i / 64 - 0.5), i => y(i / 64 - 0.5), 'var(--hairline-strong)');
    g.line(ox, oy, g.width - 10, oy, rule, '3 4');
    g.line(ox, oy, x(delta), y(delta), bronze);
    g.line(ox, oy, x(-delta), y(-delta), bronze);
    g.curve(32, i => x(delta * (i / 16 - 1)), i => y(delta * (i / 16 - 1)), green, '', 4);
    g.dot(ox, oy, ink, 3);
    g.label(3, 20, '频域截面', 'start');
    g.label(ox + 80, oy - 25, 'δ', 'middle', bronze);
    g.label(x(0) + 8, oy - 8, '球冠', 'start', green);
    g.line(0, 131, g.width, 131);
    const length = g.width - 22, w = length * delta, center = 176;
    g.shape('rect', { x: 11, y: center - w / 2, width: length, height: w,
      fill: green, 'fill-opacity': 0.09, stroke: green, 'stroke-width': 1.3 });
    for (let i = 1; i < 16; i++) {
      const s = 11 + i * length / 16;
      g.line(s, center - w / 2, s, center + w / 2, green);
    }
    g.label(mid, 220, '波包长宽比约 ' + r + ' ∶ 1');
    $('packet-label').textContent = '1/' + r;
    $('packet-size').setAttribute('aria-valuetext', '角半径为 1/' + r + ' 弧度');
    const result = '横向约 ' + r + '，纵向约 ' + r * r;
    $('packet-values').textContent = result;
    g.finish('球冠角半径为 1/' + r + ' 时，波包' + result + '。长宽比约 ' + r + ' 比 1。');
  }

  function drawBranch() {
    const degrees = Number($('branch-angle').value);
    const g = plot($('branch-plot'), 159);
    const radius = Math.min(54, g.width / 5.6), cy = 67;
    [1, 2].forEach(divisor => {
      const cx = g.width * (divisor === 1 ? 0.25 : 0.75);
      const color = divisor === 1 ? bronze : green;
      const angle = degrees / divisor * PI / 180;
      const x = t => cx + radius * Math.cos(t);
      const y = t => cy - radius * Math.sin(t);
      g.shape('circle', { cx, cy, r: radius, fill: 'none', stroke: 'var(--hairline-strong)' });
      g.line(cx - radius - 9, cy, cx + radius + 9, cy);
      g.line(cx, cy - radius - 9, cx, cy + radius + 9);
      g.curve(120, k => x(angle * k / 120), k => y(angle * k / 120), color, '', 2);
      g.line(cx, cy, x(angle), y(angle), color);
      g.dot(cx, cy, ink, 2.4);
      g.dot(x(0), y(0), 'var(--paper)', 3.2, color);
      g.dot(x(angle), y(angle), color, 5.1);
      g.label(cx, 148, (divisor === 1 ? 'z' : '√z') + '  ' + degrees / divisor + '°', 'middle', color);
    });
    const exact = { 0: '起点，平方根为 1', 180: '半圈，平方根为 i',
      360: '走完一圈，平方根变成 −1', 540: '一圈半，平方根为 −i', 720: '走完两圈，平方根回到 1' };
    const result = exact[degrees] || '平方根的转角为 ' + degrees / 2 + '°';
    $('branch-label').textContent = degrees + '°';
    $('branch-angle').setAttribute('aria-valuetext', degrees + ' 度');
    $('branch-values').textContent = result;
    g.finish('左边复数 z 从 1 逆时针转过 ' + degrees + '°。右边' + result + '。');
  }

  function drawGrid() {
    const m = Number($('grid-size').value);
    const g = plot($('grid-plot'), 190);
    const step = 152 / (m - 1);
    const x = i => g.width / 2 - 76 + i * step;
    const y = j => 19 + j * step;
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < m; i++) {
        if (i + 1 < m) g.path('M' + x(i) + ' ' + y(j) + 'H' + x(i + 1), bronze, 2);
        if (j + 1 < m) g.path('M' + x(i) + ' ' + y(j) + 'V' + y(j + 1), green, 2);
      }
    }
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < m; i++) g.dot(x(i), y(j), ink, 4.2);
    }
    const pairs = m * (m - 1);
    const result = m * m + ' 个点，' + pairs + ' + ' + pairs + ' = ' + 2 * pairs + ' 对';
    $('grid-label').textContent = m;
    $('grid-values').textContent = result;
    g.finish('每边 ' + m + ' 个等距点，边上相邻两点距离为一。' + result + '。');
  }

  const signButtons = Array.from(document.querySelectorAll('[data-sign-index]'));
  const signPatterns = {
    mixed: [1, -1, 1, -1, -1, 1, 1, 1],
    all: Array(8).fill(1),
    alternating: [1, -1, 1, -1, 1, -1, 1, -1]
  };
  let signs = signPatterns.mixed.slice();

  function drawLittlewood() {
    signButtons.forEach((button, k) => {
      button.setAttribute('aria-pressed', String(signs[k] < 0));
      button.textContent = signs[k] < 0 ? '−' : '+';
    });
    const count = 2048;
    const samples = new Float64Array(count);
    let min = Infinity, max = 0, squares = 0;
    for (let i = 0; i < count; i++) {
      const t = 2 * PI * i / count;
      let re = 0, im = 0;
      signs.forEach((a, k) => {
        re += a * Math.cos(k * t);
        im += a * Math.sin(k * t);
      });
      const amp = Math.hypot(re, im) / Math.sqrt(signs.length);
      samples[i] = amp;
      min = Math.min(min, amp);
      max = Math.max(max, amp);
      squares += amp * amp;
    }
    const rms = Math.sqrt(squares / count);
    const g = plot($('sign-plot'), 218);
    const x = i => 26 + (g.width - 48) * i / count;
    const y = a => 187 - 57 * a;
    [0, 1, 2, 3].forEach(a => {
      g.label(17, y(a) + 4, String(a), 'end');
      g.line(x(0), y(a), x(count), y(a), a === 1 ? bronze : rule, a === 1 ? '5 4' : null);
    });
    ['0', 'π/2', 'π', '3π/2', '2π'].forEach((s, j) => {
      const at = x(j * count / 4);
      g.line(at, y(0), at, y(3), rule, '2 4');
      g.label(at, 207, s);
    });
    g.curve(count, x, i => y(samples[i % count]), green);
    g.finish('从 0 到 2π 的归一化振幅。采样最小值为 ' + min.toFixed(3) +
      '，最大值为 ' + max.toFixed(3) + '，均方根为 1。');
    values($('sign-values'), [
      ['采样最小值', min.toFixed(3)], ['均方根', rms.toFixed(3)], ['采样最大值', max.toFixed(3)]
    ]);
  }

  function updateSigns(next) {
    signs = next;
    $('sign-preset').value = Object.keys(signPatterns).find(name =>
      signs.every((v, i) => signPatterns[name][i] === v)) || 'manual';
    drawLittlewood();
  }

  function initStudy(id, draw) {
    const figure = $(id);
    if (!figure) return;
    figure.addEventListener('input', draw);
    draw();
    if ('ResizeObserver' in window) {
      let width = figure.clientWidth;
      new ResizeObserver(() => {
        if (width === figure.clientWidth) return;
        width = figure.clientWidth;
        draw();
      }).observe(figure);
    } else {
      window.addEventListener('resize', draw);
    }
  }

  initStudy('string-study', drawString);
  initStudy('sampling-study', drawSampling);
  initStudy('stft-study', drawSTFT);
  initStudy('haar-study', drawHaar);
  $('hecke-prime').addEventListener('input', drawHecke);
  $('roots-prime').addEventListener('input', () => {
    $('hecke-prime').value = $('roots-prime').value;
    drawHecke();
  });
  initStudy('packet-study', drawPacket);
  initStudy('branch-study', drawBranch);
  initStudy('grid-study', drawGrid);
  initStudy('roots-study', drawRoots);
  drawHecke();
  $('sign-preset').addEventListener('input', event => {
    signs = signPatterns[event.target.value].slice();
  });
  signButtons.forEach((button, i) => button.addEventListener('click', () => {
    updateSigns(signs.map((s, k) => k === i ? -s : s));
  }));
  $('invert-signs').addEventListener('click', () => updateSigns(signs.map(s => -s)));
  initStudy('littlewood-study', drawLittlewood);
  $('haar-restore').addEventListener('click', () => {
    $('haar-threshold').value = 0;
    drawHaar();
  });

  // The inline SVGs contain the initial positions so each illustration can
  // still be read when this file is opened without scripting.
  // Both phasors have length A/2. The horizontal scale is 128 px per A.
  const eulerFigure = $('margin-fig-euler').querySelector('svg');
  const phase = $('euler-phase');
  const eulerParts = {};
  eulerFigure.querySelectorAll('[data-euler]').forEach(element => {
    eulerParts[element.dataset.euler] = element;
  });
  function composePhasors() {
    const degrees = Number(phase.value);
    const rad = degrees * PI / 180;
    const cos = Math.cos(rad);
    const dx = 64 * cos;
    const dy = 64 * Math.sin(rad);
    const time = 34 + 264 * degrees / 360;
    const value = Math.abs(cos) < 1e-10 ? '0' : cos.toFixed(2).replace('-', '−');
    const displacement = value === '0' ? '0' : value + ' A';
    $('euler-mark').textContent = degrees + '°';
    phase.setAttribute('aria-valuetext', degrees + ' 度，位移 ' + displacement);
    eulerParts.positive.setAttribute('transform', 'rotate(' + (-degrees) + ')');
    eulerParts.negative.setAttribute('transform', 'rotate(' + degrees + ')');
    eulerParts.sides.setAttribute('d', 'M' + (160 + dx) + ' ' + (112 - dy) +
      'L' + (160 + 2 * dx) + ' 112L' + (160 + dx) + ' ' + (112 + dy));
    eulerParts.sum.setAttribute('d', 'M0 0H' + (2 * dx));
    eulerParts.result.setAttribute('cx', 160 + 2 * dx);
    eulerParts.reading.textContent = displacement;
    eulerParts.cursor.setAttribute('d', 'M' + time + ' 231V299');
    eulerParts['on-curve'].setAttribute('cx', time);
    eulerParts['on-curve'].setAttribute('cy', 265 - 34 * cos);
    eulerFigure.setAttribute('aria-label', '两个反向旋转的向量相加。相位角 ' + degrees +
      ' 度，此时的合位移为 ' + displacement + '。下图的黑点标出同一时刻的余弦值。');
  }
  phase.addEventListener('input', composePhasors);
  composePhasors();

  const waveDiagram = $('margin-fig-string').querySelector('svg');
  const waveDistance = $('travel-distance');
  function travel() {
    const z = Number(waveDistance.value) / 100;
    $('travel-mark').textContent = z.toFixed(2) + ' L';
    waveDistance.setAttribute('aria-valuetext', '弦长的百分之' + waveDistance.value);
    function half(u) {
      // Odd 2-periodic extension of half a tent function on [0, 1].
      u = ((u + 1) % 2 + 2) % 2 - 1;
      return Math.sign(u) * Math.min(Math.abs(u), 1 - Math.abs(u));
    }
    // Each summand is affine between these exact corners.
    const cuts = [0, 1, 0.5 - z, 0.5 + z, z - 0.5, 1.5 - z]
      .filter(t => t >= 0 && t <= 1).sort((a, b) => a - b);
    for (const name of ['left', 'right', 'together']) {
      const d = cuts.map((t, i) => {
        const a = half(t + z), b = half(t - z);
        const f = name === 'left' ? a : name === 'right' ? b : a + b;
        return (i ? 'L' : 'M') + (24 + 272 * t).toFixed(2) + ' ' + (243 - 68 * f).toFixed(2);
      }).join('');
      waveDiagram.querySelector('[data-trace="' + name + '"]').setAttribute('d', d);
    }
    const h = Math.abs(1 - 2 * z) < 1e-8 ? '0' : (1 - 2 * z).toFixed(2);
    waveDiagram.setAttribute('aria-label', '初形与第 1、3、5 阶近似。下图两波各走过 ' + z.toFixed(2) +
      ' 倍弦长，合成后弦中点的相对位移为 ' + h + '。');
  }
  waveDistance.addEventListener('input', travel);
  travel();

  const slice = $('margin-fig-ct-wavelet').querySelector('svg');
  const sliceAngle = $('slice-angle');
  function tomography() {
    const deg = Number(sliceAngle.value), theta = deg * PI / 180;
    $('slice-mark').textContent = deg + '°';
    sliceAngle.setAttribute('aria-valuetext', deg + ' 度');
    // Screen y grows downwards. The beams run perpendicular to the slice.
    slice.querySelector('[data-ct="rays"]').setAttribute('transform', 'rotate(' + -deg + ' 77 91)');
    slice.querySelector('[data-ct="slice"]').setAttribute('transform', 'rotate(' + -deg + ' 243 91)');
    // Integrating a disk along a ray gives its chord length. The second
    // disk's center (14,12) projects to its dot product with the normal.
    const center = 14 * Math.cos(theta) + 12 * Math.sin(theta);
    function chord(s, r) { return 2 * Math.sqrt(Math.max(0, r*r - s*s)); }
    let d = '';
    for (let i = 0; i <= 300; i++) {
      const s = 104 * i / 300 - 52;
      const projection = chord(s, 44) + 1.45 * chord(s - center, 13);
      d += (i ? 'L' : 'M') + (22 + 276 * i / 300).toFixed(2) + ' ' + (256 - 0.48 * projection).toFixed(2);
    }
    slice.querySelector('[data-trace="projection"]').setAttribute('d', d);
    slice.setAttribute('aria-label', '投影轴和频谱切片都与水平轴成 ' + deg +
      ' 度，射线垂直于投影轴。小圆投影的中心在' +
      (Math.abs(center) < 0.5 ? '中间' : center > 0 ? '右侧' : '左侧') + '。');
  }
  sliceAngle.addEventListener('input', tomography);
  tomography();

  // Keep the explanation and controls with a magnified figure. Mirror changes
  // back to the original input so the reader returns to the same illustration.
  const viewer = $('diagram-viewer');
  if (typeof viewer.showModal === 'function') {
    const body = viewer.querySelector('.diagram-body');
    const extra = $('diagram-notes');
    const fit = $('diagram-fit');
    const setFit = on => {
      viewer.classList.toggle('is-fit', on);
      fit.textContent = on ? '看细节' : '看全图';
      fit.setAttribute('aria-pressed', String(on));
      body.scrollLeft = 0;
    };
    fit.addEventListener('click', () => setFit(!viewer.classList.contains('is-fit')));
    document.querySelectorAll('.margin-figure .margin-fig-svg').forEach(svg => {
      const figure = svg.parentNode;
      const header = figure.querySelector('.margin-fig-head');
      const title = header.querySelector('.margin-fig-label').textContent;
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'diagram-open';
      open.textContent = '放大';
      open.setAttribute('aria-label', '放大' + title);
      open.setAttribute('aria-haspopup', 'dialog');
      header.append(open);
      svg.classList.add('diagram-preview');
      function showDiagram() {
        function copyDrawing() {
          const copy = svg.cloneNode(true);
          copy.classList.remove('diagram-preview');
          body.replaceChildren(copy);
        }
        copyDrawing();
        extra.replaceChildren();
        const controls = figure.querySelector('.diagram-range');
        if (controls) {
          const duplicate = controls.cloneNode(true);
          const source = controls.querySelector('input');
          const target = duplicate.querySelector('input');
          const display = duplicate.querySelector('output');
          target.id = 'diagram-input';
          target.value = source.value;
          duplicate.htmlFor = target.id;
          display.removeAttribute('id');
          display.setAttribute('for', target.id);
          target.addEventListener('input', () => {
            source.value = target.value;
            source.dispatchEvent(new Event('input', { bubbles: true }));
            display.textContent = controls.querySelector('output').textContent;
            target.setAttribute('aria-valuetext', source.getAttribute('aria-valuetext'));
            copyDrawing();
          });
          extra.appendChild(duplicate);
        }
        const note = document.createElement('p');
        note.textContent = figure.querySelector('figcaption').textContent;
        extra.appendChild(note);
        $('diagram-title').textContent = title;
        open.focus({ preventScroll: true });
        setFit(false);
        viewer.showModal();
        viewer.scrollTop = 0;
      }
      open.addEventListener('click', showDiagram);
      svg.addEventListener('click', showDiagram);
    });
    $('diagram-close').addEventListener('click', () => viewer.close());
    viewer.addEventListener('close', () => { body.replaceChildren(); extra.replaceChildren(); });
    viewer.addEventListener('click', event => {
      if (event.target === viewer) viewer.close();
    });
  }

  // Copy and download the actual displayed source. No fetch is needed when
  // the article is opened directly from disk.
  function sourceUrl(body) {
    return URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
  }

  // file: links to other local files can ignore the download attribute.
  // Build the same notebook directly from the article in this case.
  if (location.protocol === 'file:' && URL.createObjectURL) {
    const examples = document.querySelectorAll('.code-example');
    const headings = document.querySelectorAll('.case-heading');
    const notebook = {
      nbformat: 4, nbformat_minor: 5,
      metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
      cells: []
    };
    // Capture the mathematics before the article typesets it with KaTeX.
    function markdownContent(element) {
      const clone = element.cloneNode(true);
      clone.querySelectorAll('code').forEach(code => {
        code.replaceWith(String.fromCharCode(96) + code.textContent + String.fromCharCode(96));
      });
      return clone.textContent.replace(/\\\((.*?)\\\)/g, (_, tex) => '$' + tex + '$');
    }
    function markdown(id, source) {
      notebook.cells.push({ cell_type: 'markdown', id, metadata: {}, source });
    }
    markdown('intro', '# 调和分析简史 · 实践笔记本\n\n' +
      '每一例都可以单独运行。先预测结果，按 Shift + Enter 运行代码，再按下方的提示改一处参数并比较输出。' +
      '示例使用 Python 3 和 NumPy，所需数据全部在代码中生成。若尚未安装 NumPy，可在单独的单元格中运行 %pip install numpy。');
    const cells = [
      '# 调和分析简史 · ' + examples.length + ' 个独立实践\n' +
      '# 可将每个 # %% 单元分别运行，也可以执行整个文件。\n' +
      '# 需要 Python 3 和 NumPy。安装依赖可用 python -m pip install numpy\n' +
      '# 每例只使用现场生成的数据，无需联网或额外文件。\n'
    ];
    examples.forEach((example, index) => {
      const title = example.querySelector('summary span').textContent.replace('　', ' · ');
      const body = example.querySelector('pre code').textContent;
      const result = example.querySelector('samp').textContent.trim();
      const output = result.replace(/\n/g, '\n# ');
      cells.push('# %% ' + title + '\nprint("\\n' + title + '")\n' + body +
        '\n\n# 预期结果\n# ' + output + '\n');
      const topic = headings[index];
      const heading = topic.lastChild.textContent.trim();
      const intro = markdownContent(example.querySelector('.example-body p'));
      markdown(topic.id + '-intro', '## ' + topic.firstElementChild.textContent +
        '　' + heading + '\n\n**' + title.split(' · ')[1] + '**\n\n' + intro);
      notebook.cells.push({
        cell_type: 'code', id: topic.id, metadata: {}, source: body,
        execution_count: index + 1,
        outputs: [{ output_type: 'stream', name: 'stdout', text: result + '\n' }]
      });
      markdown(topic.id + '-task', markdownContent(example.querySelector('.try-next'))
        .replace('再试一次　', '**再试一次**　'));
    });
    $('download-examples').href = sourceUrl(cells.join('\n\n'));
    $('download-notebook').href = sourceUrl(JSON.stringify(notebook, null, 1) + '\n');
  }

  function copySelected(source) {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(source);
    selection.removeAllRanges();
    selection.addRange(range);
    try {
      if (document.execCommand('copy')) {
        selection.removeAllRanges();
        return true;
      }
    } catch (err) {
      // In restricted browsers leave the text selected for a manual copy.
    }
    return false;
  }

  document.querySelectorAll('.code-example, .algorithm, #bearing-how').forEach(example => {
    const source = example.querySelector('pre code');
    const bar = document.createElement('div');
    bar.className = 'example-tools';
    const filename = example.dataset.file;
    const name = document.createElement('span');
    name.textContent = filename || example.dataset.language || '伪代码';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = '复制代码';
    copy.setAttribute('aria-label', '复制' + (filename || example.querySelector('summary').textContent));
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    let timer;
    copy.addEventListener('click', async () => {
      let copied = false;
      try {
        await navigator.clipboard.writeText(source.textContent);
        copied = true;
      } catch (err) {
        copied = copySelected(source);
      }
      status.textContent = copied ? '已复制' : '代码已选中，请手动复制';
      clearTimeout(timer);
      timer = setTimeout(() => { status.textContent = ''; }, 3500);
    });
    const wrap = document.createElement('button');
    const pre = source.parentNode;
    wrap.type = 'button';
    wrap.textContent = '自动换行';
    function setWrap(on) {
      pre.classList.toggle('line-wrap', on);
      wrap.setAttribute('aria-pressed', String(on));
    }
    setWrap(window.matchMedia('(max-width: 660px)').matches);
    wrap.addEventListener('click', () => setWrap(!pre.classList.contains('line-wrap')));
    bar.append(name, status, wrap, copy);
    if (filename) {
      const save = document.createElement('button');
      save.type = 'button';
      save.textContent = '下载 .py';
      save.setAttribute('aria-label', '下载 ' + filename);
      save.addEventListener('click', () => {
        const url = sourceUrl(source.textContent + '\n');
        const link = document.createElement('a');
        link.download = filename;
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      });
      bar.appendChild(save);
    }
    source.parentNode.before(bar);
  });
})();

