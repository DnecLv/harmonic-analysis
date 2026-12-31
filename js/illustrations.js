// Small plates in the margins and paired views in the text.
// Coordinates in each SVG are local to its viewBox. No animation runs on page load.
(() => {
  'use strict';
  const pi = Math.PI, tau = 2 * pi;
  const { sin, cos, exp, sqrt, abs, round, floor, min, max } = Math;
  const green = 'var(--viridian)', rust = 'var(--accent)', ink = 'var(--ink)';
  const soft = 'var(--muted)', rule = 'var(--hairline)', paper = 'var(--paper)', deep = 'var(--paper-deep)';
  const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const fmt = n => String(+n.toFixed(3)).replace('-', '−');
  const pt = (x,y) => x.toFixed(2) + ',' + y.toFixed(2);
  const color = (c, opacity) => `fill="${c}" opacity="${opacity}"`;
  const path = (d, c=green, sw=2, dash='', fill='none') =>
    `<path d="${d}" stroke="${c}" stroke-width="${sw}" fill="${fill}"${dash ? ' stroke-dasharray="'+dash+'"' : ''}/>`;
  const line = (x,y,u,v,c=rule,w=1,dash='') => path('M'+pt(x,y)+'L'+pt(u,v),c,w,dash);
  const box = (x,y,w,h,c,alpha=1) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${color(c,alpha)}/>`;
  const dot = (x,y,r=3,c=green,stroke='none',sw=1) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}" stroke-width="${sw}"/>`;
  const label = (x,y,s,c=ink,anchor='middle',size=15) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${c}" font-size="${size}">${s}</text>`;
  const trace = (n, x, y) => 'M' + many(n+1,i=>(i?'L':'')+pt(x(i/n),y(i/n)));
  const arrow = (x,y,u,v,c=ink,sw=2) => {
    const angle = Math.atan2(v-y,u-x);
    const tip = a => pt(u-8*cos(angle+a),v-8*sin(angle+a));
    return line(x,y,u,v,c,sw)+path('M'+tip(.48)+'L'+pt(u,v)+' '+tip(-.48),c,sw);
  };

  const get = id => document.getElementById('scene-'+id);
  const plot = (el, i=0) => el.querySelectorAll('.scene-svg')[i];
  const set = (el, text) => {
    const result = el.querySelector('.scene-result');
    if (result.textContent !== text) result.textContent = text;
  };
  const read = (el,value) => {
    el.querySelector('.scene-value').textContent = value;
    el.querySelector('input').setAttribute('aria-valuetext',value);
  };
  function options(id, draw) {
    const el = get(id), buttons = [...el.querySelectorAll('.scene-options button')];
    function select(i) {
      buttons.forEach((button,j) => button.setAttribute('aria-pressed',String(i===j)));
      draw(el,i);
    }
    buttons.forEach((button,i) => button.addEventListener('click',()=>select(i)));
    select(buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
  }
  function slider(id, draw) {
    const el=get(id), input=el.querySelector('input');
    const render=()=>draw(el,input.valueAsNumber);
    input.addEventListener('input',render);
    window.addEventListener('pageshow',render);
    render();
  }

  // The scrubber and playback share one time coordinate. With reduced motion the
  // same button steps between stills, including the turning point or focus.
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function film(id, duration, steps, frame, distanceControl=false) {
    const el=get(id), input=el.querySelector('input'), button=el.querySelector('.scene-play');
    const icon=button.querySelector('path'), caption=button.querySelector('span');
    const start=button.dataset.start, low=+input.min, span=input.max-low;
    const initial = () => distanceControl ? 0 : (+input.value-low)/span;
    let t=initial(), run=0, previous=0, started=false;
    const paint = () => {
      if (!distanceControl) input.value = low+t*span;
      frame(el, t, +input.value);
    };
    function announce() {
      const text = reduce.matches ? (t>=1?'回到起点':'下一步') : run ? '暂停' :
        (t>0 && t<1 && started ? '继续' : start);
      caption.textContent = text;
      icon.setAttribute('d',run ? 'M3 2H7V14H3ZM9 2H13V14H9Z' :
        reduce.matches ? 'M2 2L11 8 2 14ZM12 2H14V14H12Z' : 'M3 1L14 8 3 15Z');
    }
    function stop() {
      cancelAnimationFrame(run);
      run=0;
      announce();
    }
    function tick(now) {
      if (previous) t = min(1, t+min(80,now-previous)/duration(+input.value));
      previous=now;
      paint();
      if (t>=1) stop();
      else run=requestAnimationFrame(tick);
    }
    function seek() {
      started=!distanceControl;
      t=initial();
      stop();
      paint();
    }
    button.addEventListener('click',()=>{
      if (run) return stop();
      if (reduce.matches) {
        t = steps.find(s=>s>t+1e-7) ?? 0;
        started=true;
        paint();
        announce();
      } else {
        if (!started || t>=1) t=0;
        previous=0;
        started=true;
        run=requestAnimationFrame(tick);
      }
      announce();
    });
    input.addEventListener('input',seek);
    input.addEventListener('pointerdown',stop);
    reduce.addEventListener('change',stop);
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) stop(); });
    window.addEventListener('pagehide',stop);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e])=>{if(!e.isIntersecting && run) stop();}).observe(el);
    }
    announce();
    paint();
  }

  // The two tangent forces at a symmetric crest.
  {
    const y=x=>35+0.0043*(x-150)**2;
    const force=(x,d)=> {
      const tip=x+76*d, bottom=y(x)+76*.0086*36;
      return line(tip,y(x),tip,bottom,soft,1,'3 4')+line(x,y(x),tip,y(x),soft,1,'3 4')+
        arrow(x,y(x),tip,bottom,rust,2.6)+dot(x,y(x),3.5,green);
    };
    plot(get('tension')).innerHTML =
      line(12,127,288,127,rule,1,'4 5')+
      path(trace(90,t=>8+284*t,t=>y(8+284*t)),soft,2)+
      path(trace(50,t=>114+72*t,t=>y(114+72*t)),green,5)+
      force(114,-1)+force(186,1)+arrow(150,43,150,90,green,3)+
      label(150,21,'一小段弦',green)+label(150,111,'合力',green)+
      label(49,31,'张力',rust)+label(251,31,'张力',rust);
  }

  // The first nodal diameter: J₁(j₁,₁ r) cos(θ). Draw the level sets by solving for θ at each radius.
  {
    const j1=x=>{
      let term=x/2, sum=term;
      for (let n=1;n<=14;n++) { term*=-x*x/(4*n*(n+1)); sum+=term; }
      return sum;
    };
    const drum=plot(get('drum'));
    const half=(dir,c)=>many(14,i=>{
      const edge=[], depth=(i+.5)/14;
      for(let j=1;j<150;j++) {
        const radius=j*76/150, q=depth*.581865/j1(3.83170597*j/150);
        if (q>1) continue;
        edge.push([150+(dir?1:-1)*q*radius,sqrt(1-q*q)*radius]);
      }
      const top=edge.map(([x,y])=>pt(x,100-y));
      const bottom=edge.reverse().map(([x,y])=>pt(x,100+y));
      return '<polygon points="'+top.concat(bottom).join(' ')+'" '+color(c,.095)+'/>';
    });
    drum.innerHTML=dot(150,100,78,deep)+half(0,rust)+half(1,green)+dot(150,100,77,'none',ink,1.7)+
      line(150,23,150,177,ink,1.7)+line(150,38,229,19,soft,1)+label(235,22,'节径',soft,'start')+
      label(43,105,'向下',rust)+label(257,105,'向上',green)+
      '<g class="strike">'+dot(0,100,6,ink,paper,2)+dot(0,100,10,'none',ink,1)+'</g>';
    options('drum',(el,i)=>{
      const r=[0,.5,.94][i];
      drum.querySelector('.strike').setAttribute('transform',`translate(${150+76*r} 0)`);
      const fraction=round(100*j1(3.83170597*r)/.581865);
      set(el,i===0?'落在节径上，这一振型不被激起。':
        `同样用力，这一振型的振幅约为最大值的 ${fraction}%。`);
    });
  }

  slider('flux',(el,t)=>{
    const l=80-t,r=t-20;
    const flow=(x,n)=>arrow(x-.72*n,63,x+.72*n,63,green,2.5);
    plot(el).innerHTML=
      many(3,i=>box(12+i*92,76,92,35,rust,.08+.5*([80,t,20][i]-20)/60)+
        label(58+92*i,99,[80,t,20][i]+' °C',ink))+
      line(12,76,288,76,soft)+line(12,111,288,111,soft)+
      line(104,72,104,114,ink)+line(196,72,196,114,ink)+
      flow(104,l)+flow(196,r)+label(88,39,'温差 '+l+' °C',green)+label(215,39,'温差 '+r+' °C',green)+
      label(150,135,'两边各取相同的距离',soft);
    read(el,t+' °C');
    set(el,l===r?'流入和流出一样多，中段温度暂时不变。':l>r?'流入比流出多，中段升温。':'流出比流入多，中段降温。');
  });

  // Compare both methods on the very same pixels. Mirror across cell boundaries
  // so finite images have no spurious wraparound seam.
  {
    const w=192, h=128, scan=26;
    const rgb=Uint8Array.from(atob(beaconSamples),x=>x.charCodeAt(0));
    const channels=Array.from({length:3},(_,j)=>Float64Array.from({length:w*h},(_,k)=>rgb[3*k+j]));
    const luma=(c,k)=>.299*c[0][k]+.587*c[1][k]+.114*c[2][k];
    const original=Float64Array.from({length:w*h},(_,k)=>luma(channels,k));
    function show(canvas,pixels) {
      const ctx=canvas.getContext('2d');
      const im=ctx.createImageData(w,h);
      const [red,greenChannel,blue]=Array.isArray(pixels)?pixels:[pixels,pixels,pixels];
      for (let k=0;k<w*h;k++) {
        im.data[k*4]=red[k]; im.data[k*4+1]=greenChannel[k]; im.data[k*4+2]=blue[k];
        im.data[k*4+3]=255;
      }
      ctx.putImageData(im,0,0);
    }
    function gaussian(pixels) {
      // Standard deviation 2 pixels. Truncate at five standard deviations.
      const kernel=Array.from({length:21},(_,i)=>exp(-((i-10)**2)/8));
      const norm=kernel.reduce((a,b)=>a+b,0);
      const mirror=(i,len)=>i<0 ? -1-i : i>=len ? 2*len-1-i : i;
      for(const horizontal of [true,false]) {
        const tmp=new Float64Array(pixels.length);
        for(let y=0;y<h;y++) for(let x=0;x<w;x++){
          let value=0;
          for(let i=-10;i<=10;i++){
            const j=horizontal ? y*w+mirror(x+i,w) : mirror(y+i,h)*w+x;
            value+=pixels[j]*kernel[i+10];
          }
          tmp[y*w+x]=value/norm;
        }
        pixels=tmp;
      }
      return pixels;
    }
    const blur=get('blur').querySelectorAll('canvas');
    show(blur[0],channels);
    const versions=[channels];
    options('blur',(el,i)=>{
      const n=[0,1,2,4][i];
      while(versions.length<=n) versions.push(versions[versions.length-1].map(gaussian));
      show(blur[1],versions[n]);
      const brightness=p=>trace(w-1,u=>11+458*u,u=>66-luma(p,w*scan+round((w-1)*u))*.203);
      plot(el).innerHTML=line(11,66,469,66)+line(11,40,469,40)+
        path(brightness(channels),soft,1.3,'4 3')+path(brightness(versions[n]),green,2.1);
      set(el,n===0?'还没有模糊，两条亮度曲线完全重合。':
        `扩散 ${2*n} 秒，标准差${n===2?'约':''}为 ${fmt(2*sqrt(n))} 像素。`);
    });

    // Projection onto dyadic block constants. The residual of two successive
    // projections is the recombined horizontal, vertical and diagonal Haar detail.
    function means(b) {
      const result=new Float64Array(w*h);
      for(let y=0;y<h;y+=b) for(let x=0;x<w;x+=b) {
        let sum=0;
        for(let j=y;j<y+b;j++) for(let k=x;k<x+b;k++) sum+=original[j*w+k];
        for(let j=y;j<y+b;j++) result.fill(sum/(b*b),j*w+x,j*w+x+b);
      }
      return result;
    }
    options('haar',(el,i)=>{
      const b=8>>i, coarse=means(2*b), fine=means(b);
      const images=el.querySelectorAll('canvas');
      show(images[0],fine);
      show(images[1],fine.map((v,j)=>128+2.5*(v-coarse[j])));
      set(el,`把 ${2*b} × ${2*b} 的块细分成 ${b} × ${b}。`);
    });
  }

  options('residue',(el,i)=>{
    let out=label(190,21,'13',ink)+label(258,21,'19',ink);
    const rows=[[1,1],[1,-1],i?[0,1]:[1,0]], names=['χ₀','χ₄',i?'(χ₀ − χ₄) / 2':'(χ₀ + χ₄) / 2'];
    out+=box(i?228:160,106,60,41,green,.14)+line(12,31,288,31)+line(12,104,288,104,soft);
    rows.forEach((v,j)=>{
      const y=[54,89,133][j];
      out+=label(20,y,names[j],j===2?green:ink,'start',16);
      v.forEach((s,k)=>{out+=label(190+68*k,y,j===2?String(s):s===1?'+1':'−1',s===1?green:s===0?soft:rust,'middle',17);});
    });
    plot(el).innerHTML=out;
    set(el,`${i?'相减':'相加'}留下除以 4 余 ${i?3:1} 的数。`);
  });
  options('theta',(el,i)=>{
    const t=[.25,1,4][i];
    const comb=(v,y,c,title)=>{
      const f=n=>exp(-pi*v*n*n);
      let s=1;
      for(let j=1;j<16;j++) s+=2*f(j);
      return label(12,y-61,title,c,'start')+label(285,y-61,'和 ≈ '+s.toFixed(4),c,'end',14)+
        line(14,y,286,y,soft)+path(trace(160,u=>150+258*(u-.5),u=>y-45*f(9*u-4.5)),c,1.3)+
        many(9,j=>{
          const x=150+(j-4)*258/9, h=y-45*f(j-4);
          return line(x,y,x,h,c,2)+dot(x,h,3,c);
        });
    };
    plot(el).innerHTML=comb(t,82,green,'原来的和')+comb(1/t,171,rust,'倒数参数')+
      many(5,j=>label(150+(j-2)*258/4.5,190,fmt(2*j-4),soft,'middle',13));
    let total=1;
    for(let j=1;j<16;j++) total+=2*exp(-pi*t*j*j);
    set(el,`下图的和乘以 ${1/sqrt(t)}，得到 ${total.toFixed(4)}，与上图一致。`);
  });

  // A single delayed tap. The illustration is stationary; the marker and the
  // trace on the same clock make the two trips observable.
  {
    const el=get('echo'), art=plot(el), chart=plot(el,1);
    art.innerHTML=
      line(69,84,225,89,'#fff7df',2.8)+line(225,89,69,94,'#fff7df',2.8)+
      arrow(69,84,225,89,'#075451',1.4)+arrow(225,89,69,94,'#904211',1.4)+
      dot(225,89,3,'#8f3f18','#fff8e8',1)+
      '<g class="travel">'+dot(0,0,5,'#b64618','#fff6e3',1.6)+'</g>';
    const screenTime=t=>30+t*202;
    let lastDelay=-1;
    film('echo',d=>d/170*4000,[.25,.5,.75,1],(figure,t,d)=>{
      const delay=d/170, x=69+156*(1-abs(1-2*t)), y=84+10*t;
      if (delay!==lastDelay) {
        read(el,d+' 米');
        const burst=(origin,amplitude)=>trace(180,u=>screenTime(origin+.16*u),
          u=>42-amplitude*sin(tau*5*u)*sin(pi*u)**2);
        chart.innerHTML=line(9,42,468,42,soft)+
          many(5,i=>line(screenTime(.5*i),14,screenTime(.5*i),66,rule,1,'3 4')+
            label(screenTime(.5*i),84,fmt(.5*i)+(i===4?' 秒':''),soft,'middle',15))+
          path(burst(0,32),green,1.8)+path(burst(delay,16),rust,1.8)+
          label(76,22,'原声',green,'start')+
          label(screenTime(delay)+15,22,'回声',rust)+
          '<g class="clock">'+line(0,24,0,66,ink,1.4)+dot(0,66,2.7,ink)+'</g>';
        set(el,`往返 ${2*d} 米，回声晚到 ${fmt(delay)} 秒。`);
        lastDelay=delay;
      }
      art.querySelector('.travel').setAttribute('transform',`translate(${x} ${y})`);
      chart.querySelector('.clock').setAttribute('transform',`translate(${screenTime(t*delay)} 0)`);
    },true);
  }

  options('peak',(el,i)=>{
    const h=[1,2,4,10][i], w=1/(h*h);
    plot(el).innerHTML=
      many(3,n=>line(23,20+41*n,277,20+41*n,rule,1,'2 5'))+
      box(150-127*w,102-8.2*h,254*w,8.2*h,green,.66)+line(23,102,277,102,soft)+
      label(18,24,'10',soft,'end',13)+label(18,106,'0',soft,'end',13)+
      label(12,139,'平方积分',rust,'start')+box(87,127,155,12,rust,.77)+label(267,139,'1',rust);
    set(el,`高 ${h}，宽 ${i===0?'1':'1/'+(h*h)}。平均绝对值为 ${fmt(1/h)}。`);
  });

  // Both books are real rigid cuboids in a fixed world frame. Project every
  // face after applying the two rotations in the requested order.
  {
    const rx=([x,y,z],a)=>[x,y*cos(a)-z*sin(a),y*sin(a)+z*cos(a)];
    const ry=([x,y,z],a)=>[x*cos(a)+z*sin(a),y,z*cos(a)-x*sin(a)];
    const az=.64, elev=.48;
    function pages(u,reverse){
      const a=min(1,u*2)*pi/2,b=max(0,u*2-1)*pi/2;
      const project=p=>{
        const v=reverse?rx(ry(p,a),-b):ry(rx(p,-a),b);
        const [x,y,z]=rx(ry(v,-az),elev);
        return [150+x,97-y,z];
      };
      const corners=Array.from({length:8},(_,i)=>project([i&1?53:-53,i&2?69:-69,i&4?10:-10]));
      const panel=(points,c,stroke=ink,width=1.2)=>
        path('M'+points.map(v=>pt(v[0],v[1])).join('L')+'Z',stroke,width,'',c);
      const cover=(x,y,w,h,f,s='none',sw=1)=>panel(
        [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>project([...p,10])),f,s,sw);
      const faces=[[0,1,3,2],[2,3,7,6],[0,1,5,4],[1,3,7,5],[0,2,6,4],[4,5,7,6]];
      let out=faces.map((indices,j)=>{
        const v=indices.map(i=>corners[i]), depth=v.reduce((sum,q)=>sum+q[2],0);
        if(depth<=0) return '';
        let result=panel(v,['#474437','#f6eacb','#d6c19a','#e5d5af','#995226','#1a6359'][j],'#332619');
        if(j===5){
          result+=cover(-53,-69,14,138,'#95552b','#372d21')+
            cover(-32,-61,78,122,'none','#ebca87',1.4)+cover(-29,-58,72,116,'none','#ebca87',.55)+
            cover(-18,5,50,26,'#ead7aa','#382d19')+cover(-10,19,34,2,'#63351e')+cover(-5,13,24,1,'#63351e');
          for(const y of [-55,-48,46,53])result+=cover(-52,y,12,2.5,'#e3bc72');
        }
        if(j===3 || j===1 || j===2) {
          for(const z of [-8,-4,1,4,8]){
            const pts=j===3?[[53,-69,z],[53,69,z]]:[[-53,j===1?69:-69,z],[53,j===1?69:-69,z]];
            const [p,q]=pts.map(project);
            result+=line(p[0],p[1],q[0],q[1],'#8f7954',.6);
          }
        }
        return result;
      }).join('');
      out+=arrow(25,165,25+cos(az)*36,165-sin(az)*sin(elev)*36,soft,1.5)+arrow(25,165,25,130,soft,1.5)+
        label(20,124,'竖',soft,'middle',13)+label(62,155,'横',soft,'start',13);
      return out;
    }
    film('book',()=>4200,[.25,.5,.75,1],(el,t)=>{
      for (let j=0;j<2;j++) plot(el,j).innerHTML=pages(t,j);
      const first=t<=.5;
      read(el,`第 ${first?1:2} 步 · ${round(180*t)-(first?0:90)}°`);
      set(el,t===0?'两本书从同一个朝向出发。':t===1?
        '左图封面朝上，右图封面朝向横轴箭头。':first?'现在分别绕横轴和竖轴转动。':'现在交换转轴，把第二步做完。');
    });
  }

  // The singularity is outside the open interval of integration, x > 1.
  options('edge',(el,i)=>{
    const d=[.1,.01,.001][i];
    const response=t=>Math.log1p(1/t)/pi;
    const y=t=>153-55*response(t);
    plot(el).innerHTML=line(20,153,289,153,soft)+line(83,13,83,157,soft,1,'3 4')+
      path('M20 98H83V153H289',rust,1.8,'4 4')+label(44,88,'高 1',rust)+
      label(83,173,'1',ink)+label(283,173,'x',soft)+
      path(trace(126,t=>83+195*(.0004+.9996*t**3),t=>y(.0004+.9996*t**3)),green,2.4)+
      line(83+195*d,y(d),165,y(d),soft,1,'3 4')+dot(83+195*d,y(d),4,green)+
      label(169,y(d)+4,response(d).toFixed(3),green,'start');
    set(el,`离开边缘 ${d}，输出约为 ${response(d).toFixed(3)}。`);
  });

  options('envelope',(el,i)=>{
    const mid=75, gain=t=>42*(1+.4*cos(tau*3*t)), x=t=>14+272*t;
    plot(el).innerHTML=line(14,mid,286,mid,soft)+
      many(4,j=>line(x(j/3),12,x(j/3),139,rule,1,'3 3'))+
      (i?'':path(trace(1300,x,t=>mid-gain(t)*cos(tau*80*t)),rust,.95))+
      path(trace(240,x,t=>mid-gain(t)),green,2.5)+
      path(trace(240,x,t=>mid+gain(t)),green,1.3,'4 3')+
      label(14,154,'0',soft,'start',13)+label(286,154,'1 秒',soft,'end',13);
  });

  options('lap',(el,i)=>{
    const offset=i-1;
    const start=dot(150,60,43,'none',rule,7)+dot(150,60,43,'none',ink,1.2)+
      dot(150,17,4,green)+line(150,26,150,43,soft,1,'4 4')+line(150,75,150,133,soft,1,'4 4');
    const tour=offset===0?dot(150,17,8,'none',green,1.5):
      path(`M150 17a43 43 0 1 ${i/2} ${-offset*13} 2`,green,2.6)+
      arrow(150-offset*24,24,150-offset*6,17,green,2.2);
    plot(el).innerHTML=start+tour+label(150,65,['−1 圈','0 圈','+1 圈'][i],ink)+
      line(11,137,289,137,soft)+many(3,j=>{
        const x=150+115*(j-1);
        return dot(x,137,j===i?5:3,j===i?green:soft)+label(x,164,['−L','0','L'][j],j===i?green:ink);
      })+(offset?arrow(150,124,150+offset*115,124,green,1.7):'');
  });

  // Only one asymmetric mark. A wheel with identical visible spokes would
  // introduce a different sampling period.
  {
    const el=get('wheel');
    for(const svg of el.querySelectorAll('.scene-svg')){
      const engraved=many(60,i=>{
        const dx=sin(tau*i/60),dy=-cos(tau*i/60),r=i%5===0?87:83;
        return line(150+dx*80,94+dy*80,150+dx*r,94+dy*r,soft,i%5===0?1.6:.85);
      });
      const left=svg===plot(el);
      const angle=left?315:-45, hue=left?green:rust;
      const dx=a=>150+41*sin(a*pi/180), dy=a=>94-41*cos(a*pi/180);
      // The pale starting mark and directed arc explain the difference even
      // with motion reduced to a sequence of individual exposures.
      const arc=path(trace(90,u=>dx(u*angle),u=>dy(u*angle)),hue,3.3)+
        arrow(dx(angle*.975),dy(angle*.975),dx(angle),dy(angle),hue,3.3);
      svg.innerHTML=engraved+dot(150,94,74,deep,ink,1.5)+
        dot(150,94,69,'none',rule,1.5)+dot(150,94,48,'none',rule,1)+
        '<g class="wheel-arc">'+dot(150,34,7,paper,soft,1.4)+arc+'</g><g class="wheel-mark">'+line(150,94,150,34,rust,1.7)+dot(150,34,9,rust,paper,2)+'</g>'+
        dot(150,94,11,paper,ink,1.6)+dot(150,94,4,green);
    }
    const marks=el.querySelectorAll('.wheel-mark');
    const paths=el.querySelectorAll('.wheel-arc');
    film('wheel',()=>8000,Array.from({length:8},(_,i)=>(i+1)/8),(figure,t)=>{
      const snap=min(8,floor(t*8+1e-7));
      marks[0].setAttribute('transform',`rotate(${t*2520} 150 94)`);
      marks[1].setAttribute('transform',`rotate(${-45*snap} 150 94)`);
      const segment=max(0,Math.ceil(t*8-1e-7)-1);
      for(const arc of paths) {
        arc.setAttribute('transform', 'rotate('+(-45*segment)+' 150 94)');
        arc.setAttribute('visibility',t===0?'hidden':'visible');
      }
      const range=el.querySelector('input');
      range.value=snap;
      read(el,snap===8?'1 秒':snap?snap+'/8 秒':'0 秒');
      set(el,snap===8?'一秒后，真轮转了 7 圈。按每帧的最短转角看，像倒转了 1 圈。':
        `第 ${snap+1} 次快门。标记落在从正上方逆时针数 ${snap*45}° 的位置。`);
    });
  }

  options('maximum',(el,i)=>{
    let drawing='';
    for (let col=0;col<3;col++) {
      const x=12+94*col;
      drawing+=box(x,22,88,118,ink,.10)+box(x+5,26,78,110,paper)+
        box(x+9,30,70,102,ink,.84)+box(x+11,32,66,98,deep)+
        box(x+11,32,66,98,i===col || i===3?'#f9ce71':'#2e4e50')+
        line(x+44,29,x+44,132,ink,3)+line(x+9,80,x+79,80,ink,3)+
        box(x+1,138,86,3,soft);
    }
    plot(el).innerHTML=drawing;
  });

  slider('strata',(el,d)=>{
    // The two paths are vertical; horizontal separation makes the arrows legible.
    const y=z=>19+.190*z, lower=y(d);
    const bed=(from,to,c,tilt)=>{
      let result=box(0,from,300,to-from,c,.16);
      for(let row=from+7;row<to-2;row+=8){
        result+=many(8,j=>line(2+j*39+(floor(row)%3)*2,row,23+j*39,row+tilt,c,.5));
      }
      return result;
    };
    plot(el).innerHTML=bed(19,57,rust,0)+bed(57,lower,soft,-2)+bed(lower,205,green,2)+
      line(0,19,300,19,ink,1.8)+line(0,57,300,57,rust,2)+line(0,lower,300,lower,green,2)+
      path('M90 9H181V18H90Z',ink,1,'',ink)+
      arrow(101,20,101,55,rust)+arrow(119,55,119,21,rust)+
      arrow(152,20,152,lower-2,green)+arrow(170,lower-2,170,21,green)+
      box(195,30,102,26,paper)+label(246,51,'200 米',rust)+
      box(195,lower-27,102,26,paper)+label(246,lower-6,d+' 米',green);
    const pulse=z=>(1-2*z*z)*exp(-z*z);
    const returns=t=>pulse((t-.2)/.031)+.84*pulse((t-d/1000)/.072);
    plot(el,1).innerHTML=line(136,14,136,195,soft)+
      line(12,57,206,57,rust,1.4,'4 4')+line(12,lower,206,lower,green,1.4,'4 4')+
      path(trace(440,t=>136+70*returns(t*.93),t=>y(t*930)),ink,2)+
      dot(136+70*returns(.2),57,3.6,rust)+dot(136+70*returns(d/1000),lower,3.6,green)+
      label(210,62,'0.20 秒',rust,'start')+label(210,lower+5,(d/1000).toFixed(3).replace(/0$/,'')+' 秒',green,'start');
    read(el,d+' 米');
    set(el,`下一层深 ${d} 米，往返时间为 ${fmt(d/1000)} 秒。`);
  });

  options('prefix',(el,i)=>{
    const first=i?'D':'前',symbols=[first,'A','B','C','D'];
    const sample=(j,k,s,color)=>{
      const x=37+48*j, y=17+64*k;
      return box(x,y,44,34,color,.14)+label(x+22,y+23,s,color,'middle',17);
    };
    plot(el).innerHTML=
      label(10,39,'发',soft,'start',14)+label(10,103,'回',soft,'start',14)+
      many(5,j=>sample(j,0,symbols[j],j===0?(i?green:rust):ink))+
      many(4,j=>sample(j+1,1,symbols[j],j===0?(i?green:rust):soft))+
      arrow(60,53,102,78,i?green:rust,2)+path('M83 10H276V124H83Z',soft,1.2,'5 4')+
      label(146,150,i?'第一拍收到 A + 0.5 D':'第一拍收到 A + 0.5 × 前段末样本',i?green:rust);
    set(el,i?'复制 D 后，第一拍混入本段末尾的 D。':'没有前缀，第一拍会混入上一段。');
  });

  // Four exact travelling profiles g(n·x − t), with |n|=1. Tabulation over x
  // and y avoids four exponential calls per pixel on each animation frame.
  {
    const canvas=get('focus').querySelector('canvas'), ctx=canvas.getContext('2d');
    const w=canvas.width,h=canvas.height, values=ctx.createImageData(w,h);
    const wx=new Float64Array(w), wy=new Float64Array(h);
    const profile=z=>exp(-24*z*z);
    const palette=Array.from({length:1025},(_,j)=>{
      const s=j/1024;
      const mix=(a,b,c)=>round(s<.35?a+(b-a)*s/.35:b+(c-b)*(s-.35)/.65);
      return [mix(13,84,255),mix(51,168,240),mix(55,153,179)];
    });
    const chart=plot(get('focus'));
    chart.innerHTML=many(5,i=>line(38,166-35*i,286,166-35*i)+label(24,171-35*i,i,soft,'end',14))+
      path(trace(180,u=>38+248*u,u=>166-140*profile(2*u-1)),green,2.4)+
      many(3,j=>label(38+124*j,189,['−1','0','1'][j],soft,'middle',14))+
      '<g class="focus-clock">'+line(0,18,0,166,soft,1,'4 4')+dot(0,0,5,rust,paper,1.5)+'</g>';
    film('focus',()=>4600,[.25,.4,.5,.6,.75,1],(el,u)=>{
      const t=2*u-1;
      for(let j=0;j<w;j++){
        const x=(j-w/2)/86;
        wx[j]=profile(x+t)+profile(x-t);
        if(j<h){
          const y=(j-h/2)/86;
          wy[j]=profile(y+t)+profile(y-t);
        }
      }
      for(let k=0,y=0;y<h;y++) for(let x=0;x<w;x++){
        const rgb=palette[round((wx[x]+wy[y])*256)];
        values.data[k++]=rgb[0]; values.data[k++]=rgb[1]; values.data[k++]=rgb[2]; values.data[k++]=255;
      }
      ctx.putImageData(values,0,0);
      ctx.beginPath();
      ctx.arc(w/2,h/2,5,0,tau);
      ctx.strokeStyle='#fff7dd'; ctx.lineWidth=3; ctx.stroke();
      ctx.strokeStyle='#152f2a'; ctx.lineWidth=1.5; ctx.stroke();
      const clock=chart.querySelector('.focus-clock');
      clock.setAttribute('transform',`translate(${38+248*u} 0)`);
      clock.querySelector('circle').setAttribute('cy',166-140*profile(t));
      read(el,t.toFixed(2).replace('-','−'));
      const amplitude = 4*profile(t);
      if (abs(t)>1e-7 && amplitude>=3.995) {
        set(el,'接近峰顶，中心振幅约为 4.00。');
      } else {
        const phase = abs(t)<=1e-7 ? '相遇时刻' : t<0 ? '相遇前' : '相遇后';
        set(el,phase+'，中心振幅为 '+amplitude.toFixed(2)+'。');
      }
    });
  }

  slider('points',(el,x)=>{
    const roots=k=>Array.from({length:5},(_,v)=>v).filter(y=>(y*y-k*k*k+k)%5===0);
    const px=i=>55+48*i,py=j=>160-32*j;
    let out=box(px(x)-19,15,38,161,green,.10)+label(13,21,'y',soft)+label(280,166,'x',soft);
    for(let j=0;j<5;j++){
      out+=line(32,py(j),266,py(j))+label(21,py(j)+5,j,soft)+line(px(j),13,px(j),176)+
        label(px(j),199,j,j===x?green:soft);
    }
    for(let j=0;j<5;j++) for(const y of roots(j)) out+=dot(px(j),py(y),j===x?7:5,green,paper,1.1);
    plot(el).innerHTML=out;
    read(el,'x = '+x);
    set(el,`x = ${x} 时，y 可以取 ${roots(x).join(' 或 ')}。这一列有 ${roots(x).length} 个点。`);
  });

  options('sums',(el,i)=>{
    const [m,n]=[[1,3],[2,2],[2,3]][i];
    let out=label(25,21,'数对',soft,'middle',14);
    for(let k=1;k<=3;k++){
      out+=label(1+81*k,23,k,soft)+label(21,15+49*k,k,soft);
      for(let j=1;j<=3;j++){
        const same=k+j===m+n && k*k+j*j===m*m+n*n;
        const x=1+81*j,y=10+k*49;
        out+=box(x-39,y-23,78,46,same?green:deep,same?.19:1)+
          label(x,y+5,(k+j)+'，'+(k*k+j*j),same?green:soft,'middle',16);
        if(same) out+=line(x-24,y+14,x+24,y+14,green,1.6);
      }
    }
    plot(el).innerHTML=out;
    set(el,m===n?'选 (2, 2)，只有它自己同时满足两个条件。':
      `选 (${m}, ${n})，右边能填 (${m}, ${n}) 或 (${n}, ${m})。`);
  });

  options('rope',(el,i)=>{
    const [m,n]=[[2,4],[102,104],[2,3]][i];
    const x=(a,r=72)=>150+r*cos(a*pi/6),y=(a,r=72)=>97-r*sin(a*pi/6);
    const ray=(a,c)=>arrow(150,97,x(a),y(a),c,2.6)+label(x(a,91),y(a,83)+5,a,c);
    plot(el).innerHTML=dot(150,97,72,'none',rule,1.5)+line(53,97,250,97)+
      many(12,k=>line(x(k,67),y(k,67),x(k,72),y(k,72),soft,1.3))+
      path(trace(24,t=>x(m+t*(n-m),28),t=>y(m+t*(n-m),28)),soft,1.6)+
      ray(m,green)+ray(n,rust)+dot(150,97,3,ink);
    set(el,`相距 ${n-m} 步，夹角 ${30*(n-m)}°，内积 ${cos((n-m)*pi/6).toFixed(3)}。`);
  });

  {
    const pulse=(d,f,y,c)=>{
      const a=t=>t-d, g=t=>exp(-80*a(t)**2);
      let out=line(67,y,295,y)+line(67+226*d,y-26,67+226*d,y+26,soft,1,'3 4');
      for(const sign of [-1,1])out+=path(trace(116,t=>67+226*t,t=>y+sign*g(t)*23),soft,1,'3 4');
      return out+path(trace(500,t=>67+226*t,t=>y-23*g(t)*cos(tau*f*a(t))),c,1.6);
    };
    plot(get('shift')).innerHTML=pulse(.36,9,32,green)+pulse(.66,9,95,rust)+pulse(.36,18,158,rust)+
      label(31,37,'原波',ink)+label(31,100,'推迟',ink)+label(31,163,'调高',ink);
  }

  // Average over the same discrete set of offsets for each orientation.
  {
    const canvas=get('tubes').querySelector('canvas'),ctx=canvas.getContext('2d');
    const w=canvas.width,h=canvas.height,pixels=ctx.createImageData(w,h);
    const band=(u,s)=>exp(-(u*u)/(2*s*s));
    const intensity=(x,y)=>.56*band(y+.51*x-9,7)+.27*band(y-.69*x+28,8)+.17*band(y-.18*x+4,4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const l=intensity(x-w/2,y-h/2),j=(y*w+x)*4;
      pixels.data[j]=14+236*l; pixels.data[j+1]=47+196*l;
      pixels.data[j+2]=48+139*l; pixels.data[j+3]=255;
    }
    slider('tubes',(el,degrees)=>{
      const a=-degrees*pi/180, s=sin(a), c=cos(a);
      let best=-1, index=0;
      for(let v=-40;v<=40;v++){
        let sum=0;
        for(let i=-54;i<54;i++)for(let j=-8;j<8;j++){
          const x=i+.5,y=v+j+.5;
          sum+=intensity(c*x-s*y,s*x+c*y);
        }
        if(sum>best){best=sum; index=v;}
      }
      ctx.putImageData(pixels,0,0);
      ctx.save();
      ctx.translate(w/2,h/2);
      ctx.rotate(a);
      for(const k of [-40,40]){
        ctx.setLineDash([4,4]);ctx.strokeStyle='#f5efc99c';ctx.lineWidth=1;
        ctx.strokeRect(-54,k-8,108,16);
      }
      ctx.setLineDash([]);
      ctx.strokeStyle='#33291b';ctx.lineWidth=4;ctx.strokeRect(-54,index-8,108,16);
      ctx.strokeStyle='#fff6dd';ctx.lineWidth=2.4;ctx.strokeRect(-54,index-8,108,16);
      ctx.restore();
      read(el,fmt(degrees)+'°');
      set(el,`实线框内的平均亮度最高，约为 ${(best/(16*108)).toFixed(3)}。虚线标出搜索的两端。`);
    });
  }

  options('mirror',(el,i)=>{
    const a=k=>sin(k*pi/3)/sin(pi/3)/(k*k);
    const coeff=(k,r)=>i?abs(a(k)):a(k)*(r && k%2===0?-1:1);
    let out=line(13,61,287,61,soft)+path('M13 61L104 10L287 61',green,2.1)+
      path('M13 61L196 10L287 61',rust,2.1,'5 3')+line(13,131,287,131,soft);
    for(let k=1;k<=5;k++){
      const x=55*k-15;
      for(let r=0;r<=1;r++){
        const v=coeff(k,r),x0=x+(r?6:-6),y=131-v*48;
        out+=line(x0,131,x0,y,r?rust:green,4)+dot(x0,y,3.2,r?rust:green);
      }
      out+=label(x,170,k+'阶',soft);
    }
    plot(el).innerHTML=out;
  });
})();
