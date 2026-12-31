// Compare a standing mode released from rest with the same initial heat profile.
// Time is measured in periods of this particular standing mode.
(() => {
  'use strict';
  const slider = document.getElementById('pair-time');
  const plot = document.getElementById('mode-pair-plot');
  function update() {
    const t = slider.valueAsNumber / 100;
    const wave = Math.cos(2 * Math.PI * t);
    document.getElementById('pair-zero').setAttribute('visibility', Math.abs(wave) < 1e-12 ? 'visible' : 'hidden');
    const heat = 2 ** (-2 * t);
    const number = a => (Math.abs(a) < 1e-12 ? 0 : a).toFixed(2).replace('-', '−');
    document.getElementById('pair-readout').textContent = number(t) + ' T';
    document.getElementById('pair-string-factor').textContent = '× ' + number(wave);
    document.getElementById('pair-heat-factor').textContent = '× ' + number(heat);
    document.getElementById('pair-string').setAttribute('transform', 'translate(0 57) scale(1 ' + wave + ')');
    document.getElementById('pair-heat').setAttribute('transform', 'translate(0 149) scale(1 ' + heat + ')');
    const description = number(t) + ' 个周期，弦的位移为初始值的 ' + number(wave) +
      ' 倍，温差为初始值的 ' + number(heat) + ' 倍。';
    slider.setAttribute('aria-valuetext', description);
    plot.setAttribute('aria-label', '虚线标出初始形状。' + description);
  }
  slider.addEventListener('input', update);
  window.addEventListener('pageshow', update);
  update();
})();

// One circular averaging rule, in three different units.
(() => {
  'use strict';

  const lab = document.getElementById('mix-lab');
  const get = id => document.getElementById('mix-' + id);
  const chart = get('plot');
  const slider = get('rate');
  const data = [[8, 2, 4, 2], [6, 4, 2, 4]];
  const views = {
    heat: {
      unit: '温度（°C）',
      title: '热量怎样从一处传到另一处？',
      meaning: '把铁环分成四段，各段热容量相同。每段的温度变化取决于它和两侧的温差。这是把热方程离散化后算的一小步。',
      link: ['#heat-balance', '看连续铁环上的热方程']
    },
    walk: {
      unit: '在各点的概率（%）',
      title: '下一步会走到哪里？',
      meaning: '把两组数各除以 16，得到两种出发位置的概率分布。行人向左或向右各走一格的概率相同，也可能停在原地。表中每行的概率加起来总是 100%。',
      link: ['#random-walk', '看每步都走的硬币实验']
    },
    image: {
      unit: '像素亮度（0–8）',
      title: '黑白相间的细纹为什么消失？',
      meaning: '把表格的每一行当成首尾相接的四个像素。0 是黑，8 是白。甲比乙多出一层明暗交替的细纹。邻近像素混合后，整行的平均亮度不变。',
      link: ['#circular', '换一个卷积核观察模糊']
    }
  };

  const ticks = chart.querySelectorAll('text');
  const lines = chart.querySelectorAll('polyline');
  const rows = lab.querySelector('tbody').rows;
  const viewButtons = lab.querySelectorAll('[data-mix-view]');
  const rateButtons = lab.querySelectorAll('[data-mix-rate]');
  let view = 'heat';

  // Work in hundredths until converting to the requested units.
  function average(values, rate) {
    return values.map((v, i) =>
      ((100 - 2 * rate) * v + rate * (values[(i + 3) % 4] + values[(i + 1) % 4])) / 100
    );
  }

  function format(v) {
    const number = view === 'walk' ? v * 100 / 16 : v;
    return String(+number.toFixed(3)).replace('-', '−');
  }

  function draw(result) {
    // Position the points directly over the corresponding data columns.
    const bounds = chart.getBoundingClientRect();
    if (!bounds.width) return;
    const x = Array.from(rows[0].cells).slice(1).map(cell => {
      const rect = cell.getBoundingClientRect();
      return rect.left + rect.width / 2 - bounds.left;
    });
    const height = bounds.height;
    const y = v => 14 + (height - 28) * (1 - v / 8);
    chart.setAttribute('viewBox', [0, 0, bounds.width, height].join(' '));
    const grid = [];
    ticks.forEach((tick, i) => {
      const v = 8 - 4 * i;
      tick.textContent = format(v);
      tick.setAttribute('y', y(v) + 4);
      grid.push('M46 ' + y(v) + 'H' + (bounds.width - 10));
    });
    x.forEach(u => grid.push('M' + u + ' ' + y(8) + 'V' + y(0)));
    chart.querySelector('.mix-grid path').setAttribute('d', grid.join(''));
    result.forEach((row, i) => {
      const line = lines[i];
      line.setAttribute('points', row.map((v, j) => x[j] + ',' + y(v)).join(' '));
      const markers = line.parentNode.children;
      row.forEach((v, j) => {
        const mark = markers[j + 1];
        mark.setAttribute(i ? 'x' : 'cx', x[j] - (i ? 6 : 0));
        mark.setAttribute(i ? 'y' : 'cy', y(v) - (i ? 6 : 0));
      });
    });
  }

  function describe(rate, result) {
    const middle = 100 - 2 * rate;
    const value = format(result[0][0]);
    if (view === 'walk') {
      return '向左、向右各有 ' + rate + '% 的机会，原地停留的概率为 ' + middle +
        '%。甲在第一点的概率从 50% 变为 ' + value + '%。';
    }
    if (view === 'image') {
      return '第一点原有的亮度保留 ' + middle + '%，两侧各按 ' + rate +
        '% 混入。甲、乙在这里的亮度分别为 ' + value + ' 和 ' + format(result[1][0]) + '。';
    }
    return '以甲的第一段为例，新温度为 8 × ' + middle +
      '% + 2 × ' + rate + '% + 2 × ' + rate + '% = ' + value + ' °C。';
  }

  function update() {
    const rate = Number(slider.value);
    const result = data.map(d => average(d, rate));
    const gain = 100 - 4 * rate;
    get('value').textContent = rate + '%';
    slider.setAttribute('aria-valuetext', rate + '%');
    get('low').textContent = (100 - 2 * rate) + '%';
    get('high').textContent = gain + '%';
    // Repeat the first sample at the end to close the cycle in each modal sketch.
    const low = 11 * (1 - 2 * rate / 100);
    const high = 11 * gain / 100;
    get('low-line').setAttribute('d', `M2 ${14 - low}L17 14 32 ${14 + low} 47 14 62 ${14 - low}`);
    get('high-line').setAttribute('d', `M2 ${14 - high}L17 ${14 + high} 32 ${14 - high} 47 ${14 + high} 62 ${14 - high}`);
    rateButtons.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.mixRate === rate)));
    result.forEach((row, i) => row.forEach((v, j) => {
      const cell = rows[i].cells[j + 1];
      cell.textContent = format(v);
      if (view === 'image') {
        const gray = Math.round(255 * v / 8);
        cell.style.backgroundColor = 'rgb(' + [gray, gray, gray].join(',') + ')';
        cell.style.color = gray < 118 ? '#fff' : '#000';
      } else {
        cell.style.removeProperty('background-color');
        cell.style.removeProperty('color');
      }
    }));
    get('example').textContent = describe(rate, result);
    const difference = result[0].map((v, j) => format(v - result[1][j])).join('、');
    const suffix = view === 'walk' ? '（百分点）' : '';
    get('reading').textContent = gain === 0
      ? '甲乙的四个读数完全重合。两组输入的差只含交替起伏，这一项现在为零。'
      : '甲减乙，四个差值为 ' + difference + suffix + '。' +
        (rate ? '交替起伏还剩原来的 ' + gain + '%。' : '每走一格，正负号都反转。');
    draw(result);
  }

  function setView(key) {
    view = key;
    const info = views[view];
    get('unit').textContent = info.unit;
    get('model').textContent = info.title;
    get('meaning').textContent = info.meaning;
    get('link').href = info.link[0];
    get('link').textContent = info.link[1];
    viewButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mixView === view)));
    update();
  }

  viewButtons.forEach(b => b.addEventListener('click', () => setView(b.dataset.mixView)));
  rateButtons.forEach(b => b.addEventListener('click', () => {
    slider.value = b.dataset.mixRate;
    update();
  }));
  slider.addEventListener('input', update);
  setView(view);
  new ResizeObserver(() => draw(data.map(d => average(d, +slider.value)))).observe(chart);
  window.addEventListener('pageshow', update);
})();
