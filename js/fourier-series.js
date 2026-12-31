/* A single real Fourier series drives the curve, the vector chain and the
   signed spectrum. Angles are in radians. There is no animation timer. */
(function () {
  'use strict';
  const { $, TAU, clamp, paper, surface, segment, disc, label, watch, scrub } = window.HarmonicLabs;
  const plot = $('series-curve'), dial = $('series-vectors'), spectrum = $('series-cut');
  if (!plot || !dial || !spectrum) return;
  const slider = $('series-n'), pencil = $('series-pencil');
  const options = [...$('series-presets').querySelectorAll('[data-wave]')];
  const pi = Math.PI, maxN = +slider.max, m = 256, resolution = 960;
  const a = new Float64Array(maxN+1), b = new Float64Array(maxN+1);
  const sample = new Float64Array(m);
  const sums = new Float64Array(resolution+1);
  const history = [];
  let wave='square', pen=false, angle=pi/3, n=+slider.value, meanSquare=1;
  let error=0, count=0, ceiling=1.55;
  let lastStroke=null, pending=0, dirty=true;
  const fmt = (x,d=4) => Math.abs(x) < 0.5*10**-d ? '0' : String(+x.toFixed(d)).replace('-','−');
  const gross = v => Number.isFinite(v) ? clamp(v,-1,1) : 0;

  function piText(x) {
    if (Math.abs(x)<1e-7) return '0';
    for (const d of [1,2,3,4,5,6,8,10,12,16]) {
      const k = Math.round(d*Math.abs(x)/pi);
      if (Math.abs(k*pi/d-Math.abs(x))<1e-7) {
        return (x<0?'−':'')+(k===1?'':k)+'π'+(d===1?'':'/'+d);
      }
    }
    return fmt(x/pi,3)+'π';
  }
  function target(x) {
    switch (wave) {
      case 'square': return Math.abs(Math.cos(x))<1e-10 ? 0 : Math.sign(Math.cos(x));
      case 'triangle': return 1-2*Math.abs(x)/pi;
      case 'saw': return Math.abs(Math.abs(x)-pi)<1e-10 ? 0 : x/pi;
      case 'mix': return 0.2+0.5*Math.cos(x)+0.3*Math.sin(3*x);
      default: {
        const u=(x+pi)/TAU*m, i=Math.floor(u), t=u-i;
        return sample[i%m]*(1-t)+sample[(i+1)%m]*t;
      }
    }
  }
  // A periodic linear interpolant is a sum of translated hat functions.
  // Its Fourier coefficient is the DFT of the heights times sinc²(k/m).
  const hats = Array.from({length:maxN+1},(_,k)=>{
    const u=pi*k/m;
    const gain = k ? 2*(Math.sin(u)/u)**2 / m : 1/m;
    return {
      cos: Float64Array.from({length:m},(_,j)=>gain*Math.cos(k*(TAU*j/m-pi))),
      sin: Float64Array.from({length:m},(_,j)=>gain*Math.sin(k*(TAU*j/m-pi)))
    };
  });
  function project() {
    a.fill(0); b.fill(0);
    if (wave==='draw') {
      meanSquare=0;
      for (let j=0; j<m; ++j) {
        const u=sample[j], v=sample[(j+1)%m];
        meanSquare+=(u*u+u*v+v*v)/(3*m);
      }
      for (let k=0;k<=maxN;++k) {
        const hat=hats[k];
        for(let j=0;j<m;++j){
          a[k]+=sample[j]*hat.cos[j]; b[k]+=sample[j]*hat.sin[j];
        }
      }
    } else if (wave==='mix') {
      a[0]=0.2; a[1]=0.5; b[3]=0.3;
      meanSquare=0.2**2+(0.5**2+0.3**2)/2;
    } else {
      meanSquare=wave==='square'?1:1/3;
      for(let k=1;k<=maxN;++k) {
        if (wave==='square' && k%2) a[k]=4*Math.sin(k*pi/2)/(pi*k);
        if (wave==='triangle' && k%2) a[k]=8/(pi*k)**2;
        if (wave==='saw') b[k]=(k%2?2:-2)/(pi*k);
      }
    }
    for (let k=0;k<=maxN;k++) {
      if (Math.abs(a[k])<1e-12) a[k]=0;
      if (Math.abs(b[k])<1e-12) b[k]=0;
    }
    dirty=true;
  }
  const term=(k,x) => a[k]*Math.cos(k*x)+b[k]*Math.sin(k*x);
  function value(x) {
    let sum=a[0];
    for (let k=1;k<=n;++k) sum+=term(k,x);
    return sum;
  }
  function rebuild() {
    let residual=meanSquare-a[0]*a[0];
    count=0;
    for(let k=1;k<=n;++k) {
      residual-=(a[k]*a[k]+b[k]*b[k])/2;
      if(a[k]||b[k]) count++;
    }
    error=residual<1e-14?0:Math.sqrt(residual);
    ceiling=1.55;
    for (let j=0; j<=resolution; ++j) {
      sums[j]=value(j*TAU/resolution-pi);
      ceiling=Math.max(ceiling,Math.abs(sums[j])+0.09);
    }
    dirty=false;
  }
  function gold(c,x,y) {
    disc(c,x,y,7.8,'#ffecb7','#634519',0.8);
    disc(c,x,y,4.5,'#e9ab39','#764b15',1.2);
  }
  function bounds(w,h) {
    const left=32,right=w-22,top=15,bottom=h-33;
    const mid=(top+bottom)/2,unit=(bottom-top)/(2*ceiling);
    return {left,right,top,bottom,mid,unit,
      x:t=>left+(t+pi)/TAU*(right-left), y:v=>mid-v*unit};
  }

  function drawCurve(colors) {
    const {ctx:c,w,h}=surface(plot);
    if (w<=70||h<=60) return;
    const {left,right,top,bottom,mid,x,y}=bounds(w,h);
    for (let j=-2;j<=2;++j) {
      const k=j*pi/2;
      segment(c,x(k),top,x(k),bottom,j?colors.line:colors.rule,0.9);
      label(c,piText(k),x(k),bottom+17,colors.muted,'center',12);
    }
    for(const v of [-1,-0.5,0,0.5,1]) {
      segment(c,left,y(v),right,y(v),v?colors.line:colors.rule,0.9);
      if(Number.isInteger(v))label(c,fmt(v),left-8,y(v),colors.muted,'right');
    }
    if (pen) {
      c.save(); c.globalAlpha=0.065; c.fillStyle=colors.teal;
      c.fillRect(left,y(1),right-left,y(-1)-y(1)); c.restore();
    }
    c.save(); c.setLineDash([6,4]); c.lineWidth=1.8;
    c.strokeStyle=colors.muted; c.beginPath();
    if (wave==='square') {
      c.moveTo(left,y(-1));c.lineTo(x(-pi/2),y(-1));
      c.moveTo(x(-pi/2),y(1));c.lineTo(x(pi/2),y(1));
      c.moveTo(x(pi/2),y(-1));c.lineTo(right,y(-1));
    } else if (wave==='saw') {
      c.moveTo(left,y(-1)); c.lineTo(right,y(1));
    } else {
      for (let j=0;j<=m;j++) {
        const t=j*TAU/m-pi;
        if (!j)c.moveTo(x(t),y(target(t)));else c.lineTo(x(t),y(target(t)));
      }
    }
    c.stroke(); c.restore();
    if (wave==='square'||wave==='saw') {
      for (const t of wave==='square'?[-pi/2,pi/2]:[-pi,pi]) {
        for(const v of [-1,1])disc(c,x(t),y(v),3.2,colors.ground,colors.muted,1.25);
        disc(c,x(t),mid,2.8,colors.muted);
      }
    }
    // Signed area between the target and the sum is just a visual aid.
    c.save(); c.globalAlpha=0.105; c.fillStyle=colors.teal;
    c.beginPath();
    for(let j=0;j<=resolution;++j) {
      const u=left+j/resolution*(right-left);
      if(j)c.lineTo(u,y(sums[j]));else c.moveTo(u,y(sums[j]));
    }
    for(let j=resolution;j>=0;--j) {
      const t=j*TAU/resolution-pi;
      c.lineTo(x(t),y(target(t)));
    }
    c.closePath(); c.fill(); c.restore();
    c.beginPath();
    c.moveTo(left,y(sums[0]));
    for (let j=1;j<=resolution;++j)c.lineTo(left+(right-left)*j/resolution,y(sums[j]));
    c.strokeStyle=colors.teal; c.lineWidth=2.55; c.lineJoin='round'; c.stroke();
    const sx=x(angle), fy=y(target(angle)), sy=y(value(angle));
    segment(c,sx,top,sx,bottom,colors.bronze,1.1);
    disc(c,sx,fy,4.2,colors.ground,colors.muted,1.7);
    if (Math.abs(sy-fy)>10) segment(c,sx,fy,sx,sy,colors.bronze,2.8);
    gold(c,sx,sy);
  }

  function drawDial(colors,dial,a,b,n,angle,dc,fejer) {
    const {ctx:c,w,h}=surface(dial);
    const r=Math.min(w,h)/2-11, cx=w/2, cy=h/2;
    if(r<=1)return;
    const weight=k=>fejer?1-k/(n+1):1;
    let length=Math.abs(dc),arms=0;
    for (let k=1;k<=n;++k) {
      const amp=weight(k)*Math.hypot(a[k],b[k]);
      length+=amp;
      if (amp>1e-10) arms++;
    }
    const scale=(r-9)/Math.max(1.1,length);
    for(let i=0; i<48; i++) {
      const t=TAU*i/48, d=(i%4===0?6:3);
      segment(c,cx+(r-d)*Math.sin(t),cy-(r-d)*Math.cos(t),
        cx+r*Math.sin(t),cy-r*Math.cos(t),i%4?colors.line:colors.rule,i%4?0.85:1.4);
    }
    segment(c,cx-r+5,cy,cx+r-5,cy,colors.rule,0.9);
    segment(c,cx,cy-r+5,cx,cy+r-5,colors.line,1);
    const hx=cx+(r-2)*Math.sin(angle),hy=cy-(r-2)*Math.cos(angle);
    c.setLineDash([2,4]);segment(c,cx,cy,hx,hy,colors.rule,1);c.setLineDash([]);
    disc(c,hx,hy,4,colors.bronze,colors.ground);
    let u=cx,v=cy-dc*scale;
    if(dc)segment(c,cx,cy,u,v,colors.muted,2);
    disc(c,u,v,3.2,colors.ink);
    let arm=0;
    for (let k=1;k<=n;++k) {
      const armScale=scale*weight(k), size=armScale*Math.hypot(a[k],b[k]);
      if (!size) continue;
      const s=armScale*Math.sin(k*angle),co=armScale*Math.cos(k*angle);
      const x=u+a[k]*s-b[k]*co, y=v-(a[k]*co+b[k]*s);
      const tint=arm++%2?colors.bronze:colors.teal;
      if(size>1.4){
        c.save();c.globalAlpha=0.54;
        disc(c,u,v,size,null,tint,1.2);c.restore();
      }
      segment(c,u,v,x,y,tint,arm<=3?2.4:1.65);
      if(size>16) {
        const dx=(x-u)/size, dy=(y-v)/size;
        c.beginPath();c.moveTo(x,y);
        c.lineTo(x-7*dx+3*dy,y-7*dy-3*dx);
        c.lineTo(x-7*dx-3*dy,y-7*dy+3*dx);
        c.closePath();c.fillStyle=tint;c.fill();
      }
      if(size>6)disc(c,u,v,3.2,colors.ground,tint,1.6);
      u=x;v=y;
    }
    const end=Math.min(w-14,cx+r+12);
    c.setLineDash([3,3]);segment(c,u,v,end,v,colors.bronze,1.2);c.setLineDash([]);
    segment(c,end,cy,end,v,colors.bronze,1.7);
    for (const y of [cy,v])segment(c,end-3,y,end+3,y,colors.bronze,1.6);
    gold(c,u,v);
    dial.setAttribute('aria-label',arms+' 根向量首尾相接。从均值 '+fmt(dc)+
      ' 出发，末端高度 '+fmt((cy-v)/scale)+'。');
  }

  // The Gibbs plate uses the same vectors, including the mean and the Fejér weights.
  window.HarmonicLabs.drawSeriesDial = (node,series,order,theta,average) => {
    drawDial(paper(),node,series.a,series.b,order,theta,series.a0,average);
  };

  function bandBox(w,h) {
    const left=36, right=w-15, gap=(right-left)/(maxN+1);
    // Fixed coefficient scale, even while the reader draws a new target.
    const base=h*0.47, unit=(base-12)/1.36;
    return {left,right,gap,base,unit,x:k=>left+gap*(k+0.5),y:t=>base-t*unit};
  }
  function drawSpectrum(colors) {
    const {ctx:c,w,h}=surface(spectrum);
    if(w<70||h<40)return;
    const {left,right,gap,base,x,y}=bandBox(w,h);
    const edge=x(n)+gap/2;
    const arm=Math.min(4.6,Math.max(1.65,gap*0.215));
    const thick=Math.min(4.6,Math.max(1.5,gap*0.15));
    c.save(); c.globalAlpha=0.065; c.fillStyle=colors.teal;
    c.fillRect(left,0,edge-left,h); c.restore();
    for(const v of [1,0,-1]) {
      segment(c,left,y(v),right,y(v),v?colors.line:colors.rule,1);
      label(c,fmt(v),left-9,y(v),colors.muted,'right');
    }
    const stride=gap>22?1:gap>12?2:4;
    for(let k=0;k<=maxN;++k) {
      const u=x(k);
      // Leave space for the final tick even when it falls between regular labels.
      if (k===maxN || (k%stride===0 && (maxN-k)*gap>=22)) label(c,k,u,h-13,k===n?colors.teal:colors.muted,'center',11.5,k===n?700:400);
      c.save(); c.globalAlpha=k>n?0.36:1;
      const ua=u-(k?arm:0), ub=u+arm;
      if (a[k]) {
        const color=k?colors.teal:colors.ink;
        segment(c,ua,base,ua,y(a[k]),color,thick);
        c.fillStyle=color;c.fillRect(ua-thick*0.69,y(a[k])-thick*0.69,thick*1.38,thick*1.38);
      }
      if (b[k]) {
        segment(c,ub,base,ub,y(b[k]),colors.bronze,thick);
        disc(c,ub,y(b[k]),thick*0.81,colors.bronze);
      }
      if(!a[k]&&!b[k])disc(c,u,base,clamp(gap*0.14,1.1,2.6),colors.ground,colors.muted,1);
      c.restore();
    }
    segment(c,edge,0,edge,h-24,colors.bronze,1.8);
    gold(c,edge,base);
    spectrum.setAttribute('aria-label','截断于第 '+n+' 阶，含 '+count+' 个非零谐波。可用下方滑块逐阶查看系数。');
  }


  function description() {
    if(wave==='draw'&&meanSquare<1e-12) return pen ?
      '画布已清空。在波形区画一段高低起伏的线，再拖动截断线。' :
      '目前是一条零线。选“手绘”继续画，或选择预设波形。';
    if(n===0) return '只剩下平均值 '+fmt(a[0])+'，所以部分和是一条水平线。';
    if(wave==='mix') return n>=3 ?
      '两阶叠加只含均值 0.2、第一阶余弦和第三阶正弦。三项都已保留，两条曲线完全重合。' :
      '这一条由 0.2 + 0.5 cos θ + 0.3 sin 3θ 组成。保留到第 3 阶，误差会降到零。';
    if((wave==='square'||wave==='triangle')&&n%2===0) {
      return '这一阶的两个系数都是零。把最高阶从 '+(n-1)+' 调到 '+n+'，部分和与误差都保持不变。';
    }
    if(wave==='square'&&Math.abs(Math.abs(angle)-pi/2)<1e-8)
      return '正好在交界处。所有奇数阶余弦在这里都是零，部分和停在冷、热两个值的中点。';
    if(wave==='square') return '只有奇数阶余弦有贡献。把金点移到 π/2，再改变最高阶，观察冷热交界处的高度。';
    if(wave==='triangle') return '三角波的奇数阶余弦系数按阶数平方的倒数衰减。用相同的最高阶和半热半冷的图比较误差。';
    if(wave==='saw') return '锯齿波关于原点呈奇对称，只留下正弦项。两端接到一起时有一次跳变。';
    return '手绘的首尾会接成一个周期。降低最高阶，细小的弯折会先消失。第 0 项记录曲线的平均高度。';
  }
  const put=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
  function present() {
    const where=piText(angle);
    const reading=fmt(value(angle));
    put('series-x',where);put('series-original',fmt(target(angle)));put('series-summed',reading);
    put('series-error',error.toFixed(4));put('series-order',String(n));
    put('series-tip', count+' 个非零谐波，末端高度 '+reading);
    const inDegrees=wave==='square' ?
      '原温度 '+(50+30*target(angle)).toFixed(0)+' °C，部分和折合 '+(50+30*value(angle)).toFixed(2)+' °C。' : '';
    put('series-observation',inDegrees+description());
    const coeff=$('series-term');
    const bits=n?['第 '+n+' 阶', 'a = '+fmt(a[n]),'b = '+fmt(b[n]), '此处贡献 '+fmt(term(n,angle))]:
      ['常数项','a₀ = '+fmt(a[0]),'全周期的平均值'];
    if(coeff.dataset.reading!==bits.join('/')){
      coeff.dataset.reading=bits.join('/');
      coeff.replaceChildren(...bits.map((text,i)=>{
        const el=document.createElement(i===0?'b':'span');el.textContent=text;
        return el;
      }));
    }
    slider.value=n;
    slider.setAttribute('aria-valuetext','第 '+n+' 阶，均方根误差 '+error.toFixed(4));
    plot.setAttribute('aria-valuenow',(angle*180/pi).toFixed(2));
    plot.setAttribute('aria-valuetext','位置 '+where+'，原值 '+fmt(target(angle))+'，部分和 '+reading);
    $('series-minus').disabled=n<=0;
    $('series-plus').disabled=n>=maxN;
    $('series-undo').disabled=history.length===0;
    $('series-tools').hidden=!pen;
    pencil.setAttribute('aria-pressed',String(pen));
    plot.classList.toggle('is-pencil',pen);
    put('series-help',pen ?
      '在 −1 到 1 之间按住画线。往回画会覆盖旧值。用键盘时，左右键选点，上下键改变高度。':
      '横拖金点或转动圆盘读数。拖下图的金线选阶数，浅色项不参与相加。');
    for(const btn of options)btn.setAttribute('aria-pressed',btn.dataset.wave===wave);
  }
  function draw() {
    if (pending) cancelAnimationFrame(pending);
    pending=0;
    if(dirty)rebuild();
    const colors=paper();
    present();
    drawCurve(colors);
    drawDial(colors,dial,a,b,n,angle,a[0],false);
    drawSpectrum(colors);
  }
  function queue() {if(!pending)pending=requestAnimationFrame(draw);}
  function choose(name) {
    pen=false; wave=name; history.length=0;
    project();draw();
  }
  function order(next) {n=clamp(Math.round(next),0,maxN);dirty=true;draw();}
  function record() {
    history.push({wave,heights:sample.slice(),angle});
    if(history.length>32)history.shift();
    if(wave!=='draw'){
      for(let j=0;j<m;++j)sample[j]=target(j*TAU/m-pi);
      wave='draw';
    }
  }
  function ink(j,v) {
    if(lastStroke) {
      const distance=Math.abs(j-lastStroke.j);
      const step=Math.sign(j-lastStroke.j);
      for(let k=1; k<distance; ++k) {
        const q=(lastStroke.j+k*step)%m;
        sample[q]=lastStroke.v+(v-lastStroke.v)*k/distance;
      }
    }
    sample[j%m]=v;
    lastStroke={j,v};
    angle=j*TAU/m-pi;
    project();queue();
  }


  function pickAngle(t, snap) {
    const q=clamp(t,-pi,pi);
    const mark=Math.round(q*12/pi)*pi/12;
    angle=snap&&Math.abs(mark-q)<snap ? mark : q;
    queue();
  }
  function finishGesture() {
    lastStroke=null;
    if (pending) draw();
  }
  scrub(plot,(x,y,w,h)=>{
    const {left,right,mid,unit}=bounds(w,h), part=clamp((x-left)/(right-left),0,1);
    if(pen)ink(Math.round(m*part),gross((mid-y)/unit));
    else pickAngle(TAU*part-pi,Math.min(0.061,TAU*4/(right-left)));
  },{free:()=>pen, start:()=>{ if(pen)record(); }, end:finishGesture});
  scrub(dial,(x,y,w,h)=>{
    if(Math.hypot(x-w/2,y-h/2)>4)pickAngle(Math.atan2(x-w/2,h/2-y),0.056);
  },{free:()=>true, end:finishGesture});
  let grabOffset=0;
  scrub(spectrum,(x,y,w,h,first)=>{
    const g=bandBox(w,h);
    const slot=(x-g.left)/g.gap;
    // Grabbing the gold line preserves the point of contact. Elsewhere
    // the whole slot, including either signed coefficient, selects its order.
    if (first) grabOffset=Math.abs(slot-n-1)<Math.min(0.24,8/g.gap) ? slot-n : 0.5;
    const next=clamp(Math.round(slot-grabOffset),0,maxN);
    if (n===next) return;
    n=next;
    dirty=true;queue();
  },{end:finishGesture});
  plot.addEventListener('keydown',e=>{
    const inc=pen?TAU/m:(e.shiftKey?pi/12:pi/180);
    const k=e.key;
    if(k==='ArrowLeft')pickAngle(angle-inc);
    else if(k==='ArrowRight')pickAngle(angle+inc);
    else if(k==='Home')pickAngle(-pi);
    else if(k==='End')pickAngle(pi);
    else if(k==='ArrowUp'||k==='ArrowDown') {
      if(pen) {
        record();lastStroke=null;
        const j=Math.round((angle+pi)*m/TAU);
        ink(j,gross(sample[j%m]+(k==='ArrowUp'?0.1:-0.1)));
      } else pickAngle(angle+(k==='ArrowUp'?pi/12:-pi/12));
    } else return;
    e.preventDefault();draw();
  });
  for(const btn of options)btn.addEventListener('click',()=>choose(btn.dataset.wave));
  slider.addEventListener('input',()=>order(+slider.value));
  $('series-minus').addEventListener('click',()=>order(n-1));
  $('series-plus').addEventListener('click',()=>order(n+1));
  $('series-first').addEventListener('click',()=>order(1));
  $('series-reset').addEventListener('click',()=>{n=5;angle=pi/3;choose('square');});
  pencil.addEventListener('click',()=>{pen=!pen;draw();});
  $('series-done').addEventListener('click',()=>{pen=false;draw();pencil.focus({preventScroll:true});});
  $('series-clear').addEventListener('click',()=>{record();sample.fill(0);project();draw();});
  $('series-undo').addEventListener('click',()=>{
    const last=history.pop();
    if(!last)return;
    sample.set(last.heights);wave=last.wave;angle=last.angle;project();draw();
  });
  project();
  watch($('series-lab'),draw);
})();
