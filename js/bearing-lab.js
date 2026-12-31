/* CWRU drive-end records. Run examples/bearing_wavelet.py to repeat the
   calculations independently with NumPy, or to read the original .mat files. */
(function () {
  'use strict';
  const { $, TAU, clamp, reduced, paper, surface, segment, disc, label, gradient, watch } = window.HarmonicLabs;
  const data = window.CWRU_SAMPLES;
  const { fft1d, ifft1d } = window.HarmonicCore.FFT;
  const lab = $('bearing-lab');
  if (!lab || !data) return;
  const { fs, n } = data;
  const milliseconds = 50, lastBin = Math.floor(400*n/fs);
  const records = [...lab.querySelectorAll('[data-record]')];
  const bands = [...lab.querySelectorAll('[data-band]')];
  const slider = $('bearing-start'), spectrum = $('bearing-spectrum');
  const captions = {
    normal: '正常轴承，未加工凹坑',
    outer: '外圈下方有一处凹坑',
    inner: '内圈凹坑随轴旋转'
  };
  const bandNames = {raw:'原始信号',d12:'D₁ + D₂',d1:'D₁',d2:'D₂',d3:'D₃'};
  const ranges = {raw:'未分频 · 去均值',d12:'1.5 – 6 kHz',d1:'3 – 6 kHz',d2:'1.5 – 3 kHz',d3:'0.75 – 1.5 kHz'};
  const spinButton = $('bearing-spin');
  let which = 'outer', band = 'd12', index = 1;
  let angle = 0, spinFrame = 0, playing = false, inView = false;
  let selected = -1, result;
  const freq = k => fs*k/n;
  const hz = f => f.toFixed(2) + ' Hz';
  const bytes = Uint8Array.from(atob(data.samples), ch => ch.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  // Browsers may navigate to a sibling .py on file:// even with download.
  // Reuse the identical base64 payload so the script remains self-contained.
  if (location.protocol === 'file:' && URL.createObjectURL) {
    const rows = data.samples.match(/.{1,92}/g).map(s => '    "' + s + '"\n');
    const body = data.pyHead + rows.join('') + data.pyTail;
    const file = URL.createObjectURL(new Blob([body], {type:'text/plain;charset=utf-8'}));
    for (const a of document.querySelectorAll('a[href="examples/bearing_wavelet.py"]')) {
      a.download = 'bearing_wavelet.py';
      a.href = file;
    }
  }
  const signals = data.keys.map((_, i) =>
    Float64Array.from({length:n}, (v,k) => view.getFloat32((i*n+k)*4,true)));
  const mean = a => a.reduce((p,v) => p+v, 0)/a.length;
  const windowHann = Float64Array.from({length:n}, (_,k) => 0.5-0.5*Math.cos(TAU*k/(n-1)));
  const scaleFFT = 2 / windowHann.reduce((p,v) => p+v, 0);

  function low(u) {
    const t = Math.sin(Math.PI*u) ** 2;
    return (1-t)**4 * (1 + 4*t + 10*t*t + 20*t**3);
  }
  // MODWT multiresolution detail reconstructions. Analysis and synthesis
  // together give the squared magnitude response, with no decimation.
  const gains = Array.from({length:n/2+1}, (_,k) => {
    const q1 = low(k/n), q2 = low(2*k/n), q3 = low(4*k/n);
    return { d12:1-q1*q2, d1:1-q1, d2:q1*(1-q2), d3:q1*q2*(1-q3) };
  });
  function analyze(x, mode) {
    const average = mean(x);
    const line = x.map(v => v-average);
    let envelope = null;
    if (mode !== 'raw') {
      const imaginary = new Float64Array(n);
      fft1d(line, imaginary);
      for (let k = 0; k <= n/2; ++k) {
        const gain = gains[k][mode] * (k === 0 || k === n/2 ? 1 : 2);
        line[k] *= gain; imaginary[k] *= gain;
      }
      line.fill(0,n/2+1); imaginary.fill(0,n/2+1);
      ifft1d(line, imaginary);
      envelope = line.map((v,k) => Math.hypot(v,imaginary[k]));
    }
    const input = envelope || line, dc = mean(input);
    const re = input.map((v,k) => (v-dc)*windowHann[k]), im = new Float64Array(n);
    fft1d(re,im);
    const amp = Float64Array.from({length:lastBin+2}, (_,k) =>
      Math.hypot(re[k],im[k])*scaleFFT*(k === 0 ? 0.5 : 1));
    const peaks = [];
    for (let k = Math.ceil(20*n/fs); k <= lastBin; ++k) {
      if (amp[k] > amp[k-1] && amp[k] >= amp[k+1]) peaks.push(k);
    }
    peaks.sort((a,b) => amp[b]-amp[a]);
    const max = (values, start=0, end=values.length) => {
      let m = 0;
      for (let k = start; k < end; k++) m = Math.max(m,Math.abs(values[k]));
      return m;
    };
    return { line, envelope, amp, top:peaks.slice(0,3),
      height:max(envelope || line), spectrumMax:max(amp,0,lastBin+1) };
  }


  // Kinematic illustration, independent of the phase of the accelerometer.
  // Pitch radius is 68. With the outer ring fixed, 9 * cage/shaft = BPFO/fr.
  function drawBearing() {
    const {ctx:c, w, h} = surface($('bearing-cut'));
    if (!w || !h) return;
    const colors = paper();
    const scale = Math.min(w/225,h/210), cage = angle*(3.5848/9);
    const defect = which === 'inner' ? Math.PI*0.68 + angle : Math.PI/2;
    c.save(); c.translate(w/2,h/2); c.scale(scale,scale);
    const dark = '#202a2a', shine = '#f2f3e9';
    function steel(r) {
      return gradient(c.createLinearGradient(-r,-r,r,r),[
        [0,'#3e5152'],[0.15,'#9baba6'],[0.265,'#f1f3e7'],[0.35,'#a9b7b0'],[0.47,'#526369'],
        [0.62,'#455259'],[0.78,'#d6ded7'],[0.88,'#8e9c9a'],[1,'#36434a']]);
    }
    // Outer race, chamfers and rolling track
    c.shadowColor = '#190e0538'; c.shadowBlur = 6*scale; c.shadowOffsetY = 4*scale;
    disc(c,0,0,97,dark);
    c.shadowColor = 'transparent'; c.shadowOffsetY = 0;
    disc(c,0,0,95,steel(95),'#d2d1bf',1.15);
    disc(c,0,0,92,null,'#384847',0.95);
    disc(c,0,0,89,null,'#e1e5dd',0.65);
    disc(c,0,0,84,'#263434','#e1e3d7',1.25);
    disc(c,0,0,82,'#172124',steel(82),2.1);
    disc(c,0,0,79,'#2b3433','#3e4948');
    // Brass cage seen between balls
    const brass = gradient(c.createLinearGradient(-64,-56,55,70),
      [[0,'#573a1e'],[0.22,'#dab269'],[0.39,'#ffe8ad'],[0.64,'#7c5732'],[0.83,'#e8c681'],[1,'#75512d']]);
    disc(c,0,0,68,null,brass,15.5);
    disc(c,0,0,77,null,'#aa8644',0.75);
    disc(c,0,0,59,null,'#aa8644',0.75);
    for (let j=0; j<9; j++) {
      const t = TAU*j/9 + Math.PI/2 + cage;
      const x = 68*Math.cos(t), y = 68*Math.sin(t);
      const pin = t+Math.PI/9;
      disc(c,68*Math.cos(pin),68*Math.sin(pin),3.2,'#533829','#f1d894',1);
      disc(c,68*Math.cos(pin)-0.65,68*Math.sin(pin)-0.72,1.45,'#d5b876');
      disc(c,x,y,16.8,'#171b19',brass,1);
      const ball = gradient(c.createRadialGradient(x-5.8,y-6.5,0.1,x,y,14.3),[
        [0,'#fffff9'],[0.19,'#f5f4eb'],[0.43,'#b4c4c1'],[0.64,'#6b7b7f'],
        [0.83,'#354141'],[0.98,'#8a9492'],[1,'#bbc5c1']]);
      disc(c,x,y,13.85,ball,'#172425',0.5);
      if (which !== 'normal') {
        const distance = Math.acos(clamp(Math.cos(t-defect),-1,1));
        if (distance < 0.23) {
          c.globalAlpha = 1-distance/0.23;
          disc(c,x,y,14.7,null,'#ffd67b',2);
          c.globalAlpha = 1;
        }
      }
    }
    disc(c,0,0,54.1,steel(54),'#f3f6eb',0.85);
    disc(c,0,0,51.5,null,'#4d5957',1.4);
    disc(c,0,0,40.5,null,'#f3f2ec',0.9);
    disc(c,0,0,38,'#364345','#1e272a',1.6);
    disc(c,0,0,35,colors.ground,'#abbbb9',1.6);
    // A small engraved witness mark rotates with the shaft.
    c.save(); c.rotate(angle);
    segment(c,0,-42.5,0,-49.5,dark,3.4);
    segment(c,0,-43.1,0,-49.2,shine,1.35);
    c.restore();
    c.strokeStyle=colors.muted; c.lineWidth = 1.25;
    c.beginPath(); c.arc(0,0,19,0.87*Math.PI,2.23*Math.PI); c.stroke();
    c.beginPath(); c.moveTo(10.3,10.4); c.lineTo(13.1,15.4); c.lineTo(19.8,13.5);
    c.lineJoin='round'; c.stroke();
    disc(c,0,0,2.5,colors.muted);
    if (which !== 'normal') {
      const inner = which === 'inner';
      c.save(); c.rotate(defect);
      const r = inner ? 54 : 82;
      c.beginPath();
      c.arc(r,0,5,-Math.PI/2,Math.PI/2,inner);
      c.lineTo(r,-5); c.closePath();
      c.fillStyle = '#1b1b16'; c.fill(); c.strokeStyle='#ffb839'; c.lineWidth=3.5; c.stroke();
      const edge = inner ? 41 : 96;
      c.fillStyle='#ffb639'; c.strokeStyle='#5a3c14'; c.lineWidth=0.7;
      c.beginPath(); c.moveTo(edge,-5); c.lineTo(edge,5); c.lineTo(edge+(inner ? 6:-6),0); c.closePath();
      c.fill(); c.stroke(); c.restore();
    }
    c.restore();
  }


  let startAngle = 0, endAngle = TAU, startTime = 0;
  function spinLabel() {
    spinButton.classList.toggle('running',playing);
    spinButton.classList.toggle('manual',reduced.matches);
    spinButton.querySelector('span').textContent = reduced.matches ? '前进 45°' :
      playing ? '暂停' : angle > 0 && angle < endAngle ? '继续慢放' : '慢放一圈';
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(spinFrame); spinFrame = 0;
    spinLabel();
  }
  function tick(time) {
    if (!playing || reduced.matches || !inView) { stop(); return; }
    angle = Math.min(endAngle,startAngle+Math.max(time-startTime,0)/4600*TAU);
    drawBearing();
    if (angle >= endAngle) stop(); else spinFrame = requestAnimationFrame(tick);
  }
  spinButton.addEventListener('click', () => {
    if (reduced.matches) {
      angle += Math.PI/4; endAngle = angle; drawBearing();
      return;
    }
    if (playing) { stop(); return; }
    if (angle >= endAngle) endAngle = angle + TAU;
    startAngle = angle; startTime = performance.now();
    playing = true; spinLabel(); spinFrame = requestAnimationFrame(tick);
  });

  function niceHeight(v) {
    const d = Math.pow(10,Math.floor(Math.log10(v)));
    return d * Math.ceil(v/d * 5.16)/5;
  }
  function axisValue(v) {
    if (v === 0) return '0';
    return Number(v.toPrecision(3)).toString();
  }
  function trace() {
    const begin = Number(slider.value)*fs/1000;
    const samples = milliseconds*fs/1000;
    const stop = begin + samples;
    const {ctx:c,w,h} = surface($('bearing-trace'));
    if (w < 120 || h < 60) return;
    const colors = paper();
    const top = 17, bottom = h-29, left = 51, right = w-31;
    const span = niceHeight(result.height);
    const x = k => left + (right-left)*(k-begin)/samples;
    const y = a => (top+bottom)/2 - a*(bottom-top)/(2*span);
    for (const v of [-span,0,span]) {
      segment(c,left,y(v),right,y(v),v === 0 ? colors.rule : colors.line);
      label(c,axisValue(v),left-8,y(v),colors.muted,'right',11.5);
    }
    for (let k = 0; k <= 5; k++) {
      const xpos = left+(right-left)*k/5;
      segment(c,xpos,top,xpos,bottom,colors.line,0.75);
      label(c,k*10+(k === 5 ? ' ms' : ''),xpos,bottom+15,colors.muted);
    }
    function plot(values, color, stroke) {
      c.beginPath();
      for (let k = begin; k < stop; ++k) {
        if (k === begin) c.moveTo(x(k),y(values[k])); else c.lineTo(x(k),y(values[k]));
      }
      c.strokeStyle = color; c.lineWidth = stroke; c.lineJoin = 'round'; c.stroke();
    }
    plot(result.line,colors.teal,0.95);
    if (result.envelope) plot(result.envelope,colors.bronze,1.85);
    $('bearing-time').value = slider.value + ' ms';
    slider.setAttribute('aria-valuetext',slider.value + ' 毫秒');
    $('bearing-trace').setAttribute('aria-label', captions[which] + '。从片段第 ' + slider.value +
      ' 毫秒起的 50 毫秒，显示' + bandNames[band] + (result.envelope ? ' 细节和包络' : '') +
      '。纵轴范围为正负 ' + axisValue(span) + '。');
  }


  function referenceFrequencies() {
    const shaft = data.rpm[index]/60;
    const outer = shaft*3.5848, inner = shaft*5.4152;
    if (which === 'normal') return [outer,inner];
    const first = which === 'outer' ? outer : inner;
    return [first,2*first,3*first].filter(f => f <= 400);
  }
  function graphGeometry(w) {
    const left = 53, right = w-35;
    return { left, right, x:f => left + (right-left)*f/400 };
  }
  function plotSpectrum() {
    const {ctx:c,w,h} = surface(spectrum);
    if (w < 120 || h < 60) return;
    const colors = paper();
    const {left, right, x} = graphGeometry(w), top = 39, bottom = h-29;
    const span = niceHeight(result.spectrumMax), y = a => bottom-a/span*(bottom-top);
    for (const v of [0,span/2,span]) {
      segment(c,left,y(v),right,y(v),v === 0 ? colors.rule : colors.line);
      label(c,axisValue(v),left-8,y(v),colors.muted,'right',11.4);
    }
    for (let i = 0; i <= 4; ++i) {
      const f = i*100;
      segment(c,x(f),top,x(f),bottom,colors.line,0.75);
      label(c,f+(i === 4 ? ' Hz' : ''),x(f),bottom+15,colors.muted);
    }
    c.setLineDash([4,4]);
    for (const f of referenceFrequencies()) segment(c,x(f),top,x(f),bottom,colors.bronze,1.5);
    c.setLineDash([]);
    c.beginPath(); c.moveTo(x(0),y(result.amp[0]));
    for (let k = 1; k <= lastBin; ++k) c.lineTo(x(freq(k)),y(result.amp[k]));
    c.strokeStyle = colors.teal; c.lineWidth = 1.55; c.lineJoin = 'round'; c.stroke();
    c.lineTo(x(freq(lastBin)),bottom); c.lineTo(left,bottom); c.closePath();
    c.globalAlpha = 0.14; c.fillStyle = colors.teal; c.fill(); c.globalAlpha = 1;
    for (const k of result.top) disc(c,x(freq(k)),y(result.amp[k]),3.25,colors.teal,colors.ground,1);
    const X = x(freq(selected)), Y = y(result.amp[selected]);
    segment(c,X,top-4,X,bottom,colors.rule,1.1);
    disc(c,X,Y,4.9,'#efb655','#6a481d',1.3);
    const readout = hz(freq(selected)) + '  ·  幅值 ' + result.amp[selected].toFixed(5);
    const size = w < 340 ? 12 : 13;
    const tx = clamp(X,Math.min(111,w/2),w-Math.min(111,w/2));
    label(c,readout,tx,17,colors.ink,'center',size,600);
    spectrum.setAttribute('aria-valuenow',selected);
    spectrum.setAttribute('aria-valuetext',readout);
    for (const button of $('bearing-peaks').querySelectorAll('button')) {
      button.setAttribute('aria-pressed',selected === Number(button.dataset.bin));
    }
  }
  function pointTo(bin) {
    selected = clamp(bin,0,lastBin);
    plotSpectrum();
  }
  spectrum.setAttribute('role','slider');
  spectrum.setAttribute('tabindex','0');
  spectrum.setAttribute('aria-label','读取谱线。左右箭头每次移动一个频点');
  spectrum.setAttribute('aria-valuemin','0');
  spectrum.setAttribute('aria-valuemax',lastBin);
  spectrum.addEventListener('keydown', e => {
    const next = { ArrowRight:selected+1, ArrowUp:selected+1, ArrowLeft:selected-1,
      ArrowDown:selected-1, End:lastBin, Home:0, PageUp:selected+10, PageDown:selected-10 };
    if (Object.prototype.hasOwnProperty.call(next,e.key)) {
      e.preventDefault(); pointTo(next[e.key]);
    }
  });
  function pick(e) {
    const r = spectrum.getBoundingClientRect(), {left,right} = graphGeometry(r.width);
    const exact = clamp(Math.round((e.clientX-r.left-left)*400*n/fs/(right-left)),0,lastBin);
    // On a narrow screen several bins share a pixel. Prefer a nearby
    // maximum when the user taps a spike; arrow keys step by exactly one.
    const radius = Math.ceil((e.pointerType === 'touch' ? 5 : 2.5)*lastBin/(right-left));
    let best = exact;
    for (let k = Math.max(1,exact-radius); k <= Math.min(lastBin,exact+radius); ++k) {
      if (result.amp[k] > result.amp[best] && result.amp[k] > result.amp[k-1] &&
          result.amp[k] >= result.amp[k+1]) best = k;
    }
    pointTo(best);
  }
  spectrum.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    spectrum.setPointerCapture(e.pointerId); pick(e);
  });
  spectrum.addEventListener('pointermove', e => { if (spectrum.hasPointerCapture(e.pointerId)) pick(e); });


  function explanation() {
    const messages = {
      normal: {
        raw:'这段正常记录也有多个峰。切到合并细节，看看它们是否仍然排在相同的位置。',
        d3:'这条线接近外圈参考值，但幅值很小。原本正常的记录也可能有频率碰巧接近的弱峰。',
        d2:'这个弱峰离内圈参考值很近。比较幅值和其他层，就会发现单独一个峰容易误导。',
        combined:'这段正常记录也有周期性起伏。对照两条参考线，再与外圈样本的峰高和倍频比较。'
      },
      outer: {
        raw:'它恰好靠近内圈参考值。试着合并 D₁、D₂，看哪些冲击节奏从高频里显露出来。',
        d3:'这层以接近轴转频率的成分为主。换回高频细节，外圈通过频率会更突出。',
        combined:'它靠近外圈参考值。再读第二个峰，它的频率约是第一峰的两倍。'
      },
      inner: {
        raw:'外圈缺陷样本的原始低频谱也在这里有峰。试试比较两段记录的包络谱。',
        combined:'这组峰靠近内圈参考值。随轴转动的缺陷经过不同载荷区，冲击的强弱也会改变。'
      }
    };
    const note = messages[which];
    return '20–400 Hz 内最强峰在 ' + hz(freq(result.top[0])) + '。' + (note[band] || note.combined);
  }
  function update() {
    index = data.keys.indexOf(which);
    result = analyze(signals[index],band);
    selected = result.top[0];
    records.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.record === which)));
    bands.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.band === band)));
    $('bearing-fault').textContent = captions[which];
    $('bearing-cut').setAttribute('aria-label','九颗滚珠的轴承剖面。' + captions[which]);
    $('bearing-file').textContent = data.ids[index] + '.mat · ' + data.rpm[index] + ' 转/分';
    const shaft = data.rpm[index]/60;
    $('bearing-shaft').textContent = hz(shaft);
    $('bearing-bpfo').textContent = hz(3.5848*shaft);
    $('bearing-bpfi').textContent = hz(5.4152*shaft);
    $('bearing-bpfo').parentElement.classList.toggle('relevant',which === 'outer');
    $('bearing-bpfi').parentElement.classList.toggle('relevant',which === 'inner');
    $('bearing-time-title').textContent = band === 'raw' ? '原始振动' : bandNames[band] + ' 细节与包络';
    $('bearing-range').textContent = ranges[band];
    $('bearing-freq-title').textContent = band === 'raw' ? '原始幅值谱' : '包络谱';
    $('bearing-rule').textContent = which === 'normal' ? '虚线为外圈和内圈参考' :
      '虚线为' + (which === 'outer' ? '外圈' : '内圈') + '参考与倍频';
    const node = $('bearing-peaks'), intro = document.createElement('span');
    intro.textContent = '前三峰';
    node.replaceChildren(intro);
    result.top.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.bin = k;
      b.textContent = hz(freq(k));
      b.setAttribute('aria-label',hz(freq(k)) + '，幅值 ' + result.amp[k].toFixed(6));
      b.addEventListener('click', () => pointTo(k));
      node.appendChild(b);
    });
    $('bearing-reading').textContent = explanation();
    drawBearing(); trace(); plotSpectrum();
  }
  function exportCSV() {
    const env = result.envelope;
    const rows = [env ? 'time_s,raw,detail,envelope' : 'time_s,raw,centered'];
    for (let j=0; j<n; ++j) {
      const row = [j/fs,signals[index][j],result.line[j]];
      if (env) row.push(env[j]);
      rows.push(row.map(v => v.toPrecision(12)).join(','));
    }
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([rows.join('\r\n')+'\r\n'], {type:'text/csv;charset=utf-8'}));
    link.href = url;
    link.download = 'CWRU_' + data.ids[index] + '_' + which + '_' + band + '.csv';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url),15000);
  }
  records.forEach(b => b.addEventListener('click', () => {
    if (which !== b.dataset.record) {
      stop(); angle = 0; endAngle = TAU; spinLabel();
      which = b.dataset.record; update();
    }
  }));
  bands.forEach(b => b.addEventListener('click', () => { band = b.dataset.band; update(); }));
  slider.addEventListener('input',trace);
  $('bearing-csv').addEventListener('click', exportCSV);
  update();
  watch($('bearing-cut'), () => {
    if (reduced.matches) stop();
    spinLabel(); drawBearing();
  }, visible => { inView = visible; if (!visible) stop(); });
  watch($('bearing-trace'),trace);
  watch(spectrum,plotSpectrum);
})();
