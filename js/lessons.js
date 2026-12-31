// Worked examples. The text and its equations stay readable independently of the diagrams.
(() => {
  'use strict';
  const pi = Math.PI, tau = 2 * pi;
  const { sin, cos, sqrt, abs, min, max, round, floor } = Math;
  const { green, rust, ink, soft, rule, paper, deep, many, fmt, pt, color, path, line, box, dot, label, trace, arrow, plot, set, read, options, slider } = folioPlots('');
  function controls(el, draw) {
    const groups = [...el.querySelectorAll('.scene-options')].map(g => [...g.querySelectorAll('button')]);
    const inputs = [...el.querySelectorAll('input')];
    const render = () => draw(
      ...groups.map(buttons => buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true')),
      ...inputs.map(input=>input.valueAsNumber)
    );
    groups.forEach(buttons => buttons.forEach(button => button.addEventListener('click', () => {
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b===button)));
      render();
    })));
    inputs.forEach(input=>input.addEventListener('input',render));
    window.addEventListener('pageshow',render);
    render();
  }

  // Start with 20 °C on the whole ring and add 60 °C on (0,a).
  // S_N(x) = 20 + 60a/(2π) + (60/π) Σ [sin(kx)+sin(k(a−x))]/k.
  // The isolated value assigned at x = 0 never enters a Fourier coefficient.
  function jumpExperiment() {
    const el=document.getElementById('jump-lab'), upper=plot(el), lower=plot(el,1);
    const order=el.querySelector('input'), given=el.querySelector('[data-given]');
    const value=el.querySelector('[data-sum]'), target=el.querySelector('[data-limit]');
    const limitN=+order.max, positions=[-pi/3,0,pi/3];
    let width=560, redraw;
    const series=(a,x,n)=>{
      const values=[20+60*a/tau];
      for(let k=1;k<=n;k++) values.push(values[k-1]+60*(sin(k*x)+sin(k*(a-x)))/(pi*k));
      return values;
    };
    // Keep the text and point sizes legible at either reading measure.
    const W=()=>min(760,max(290,round(upper.getBoundingClientRect().width)));
    const left=34, end=16;
    const buttons=el.querySelectorAll('.jump-order button');
    buttons.forEach((button,i)=>{
      button.addEventListener('click',()=>{
        if(i)order.stepUp();else order.stepDown();
        order.dispatchEvent(new Event('input',{bubbles:true}));
      });
      // Some touch browsers suppress the click right after a fast swipe.
      // Claim a single tap on release, leaving all other input native.
      let start=null;
      button.addEventListener('touchstart',e=>{
        start=e.touches.length===1 ? e.touches[0] : null;
      },{passive:true});
      button.addEventListener('touchcancel',()=>{start=null;});
      button.addEventListener('touchend',e=>{
        const from=start, to=e.changedTouches[0];
        start=null;
        if(!from || button.disabled || !e.cancelable || e.touches.length ||
           from.identifier!==to.identifier ||
           Math.hypot(to.clientX-from.clientX,to.clientY-from.clientY)>10 ||
           document.elementFromPoint(to.clientX,to.clientY)!==button)return;
        e.preventDefault();
        button.click();
      },{passive:false});
    });
    controls(el,(heat,probe,mark,N,offset)=>{
      buttons[0].disabled=N===0;
      buttons[1].disabled=N===limitN;
      const a=heat ? pi : tau/3, assigned=20+mark*30, pos=positions[probe];
      const limit=20+30*probe, values=series(a,pos,limitN);
      given.textContent=probe===1 ? assigned : limit;
      value.textContent=values[N].toFixed(2);
      target.textContent=limit;
      read(el,N+' 阶');
      redraw=()=>{
        width=W();
        const right=width-end, span=right-left;
        const X=x=>left+span*(x/tau+1/3), Y=t=>171-t*1.62;
        const start=-tau/3, stop=2*tau/3, first=X(0), last=X(a);
        const focus=X(pos), step=Y(20)-Y(80);
        upper.setAttribute('viewBox','0 0 '+width+' 199');
        let out=box(first,Y(80),last-first,step,rust,0.09);
        for(const t of [20,50,80]) {
          out+=line(left,Y(t),right,Y(t))+label(left-7,Y(t)+5,t,soft,'end',14);
        }
        out+=label(7,16,'°C',soft,'start',13)+
          line(left,Y(20),first,Y(20),rust,1.9,'5 4')+
          line(first,Y(80),last,Y(80),rust,1.9,'5 4')+
          line(last,Y(20),right,Y(20),rust,1.9,'5 4')+
          line(first,Y(80),first,Y(20),rust,1,'2 4')+
          line(last,Y(80),last,Y(20),rust,1,'2 4');
        const x=u=>start+u*(stop-start);
        out+=line(focus,14,focus,166,ink,1,'2 4')+
          path(trace(1200,u=>X(x(u)),u=>Y(series(a,x(u),N)[N])),green,2.1);
        for(const t of [20,80]) out+=dot(first,Y(t),3,deep,rust,1.25);
        out+=dot(first,Y(assigned),6,deep,rust,2)+dot(last,Y(50),3.4,rust)+
          dot(focus,Y(values[N]),4.6,green,paper,1.6);
        positions.forEach((point,i)=>{
          out+=label(X(point),186,['−π/3','0','π/3'][i],i===probe?green:soft,'middle',14);
        });
        out+=label(last,186,heat?'π':'2π/3',soft,'middle',14);
        upper.innerHTML=out;
        // Each stem is one integer cutoff, with a fixed vertical scale per probe.
        const lo=[8,37,34][probe], hi=[55,63,99][probe];
        const y=t=>94-(t-lo)/(hi-lo)*74, xN=k=>left+span*k/limitN;
        lower.setAttribute('viewBox','0 0 '+width+' 124');
        let seq=label(7,16,'°C',soft,'start',13)+label(left-7,y(limit)+5,limit,rust,'end',14)+
          line(left,y(limit),right,y(limit),rust,1.4,'4 3');
        seq+=line(left,98,right,98,rule)+line(xN(N),11,xN(N),98,ink,1,'2 4');
        values.forEach((t,k)=>{
          const active=k<=N, color=active?green:soft;
          seq+=line(xN(k),y(limit),xN(k),y(t),color,active?1.6:1)+
            dot(xN(k),y(t),active?2.35:1.6,active?green:deep,color,1.1);
        });
        for(let k=0;k<=limitN;k+=10) seq+=label(xN(k),116,k,soft,'middle',13.5);
        seq+=dot(xN(N),y(values[N]),5,green,paper,1.5);
        lower.innerHTML=seq;
      };
      redraw();

      // Units are 15°. Sample at odd offsets so neither end hits a jump.
      const angle=(probe-1)*4, arc=heat?12:8;
      const temp=t=>(angle+t+24)%24<arc?80:20;
      const markX=t=>150+11.5*t;
      let strip=many(24,i=>box(markX(i-12),40,11.5,15,temp(i-11.5)===20?green:rust,0.52));
      for(let i=-12;i<=12;i++)strip+=line(markX(i),40,markX(i),55,paper,1);
      strip+=line(150,29,150,62,ink,1.5)+label(150,83,'读数位置',soft);
      for(const i of [-offset,offset]){
        const x=markX(i);
        strip+=line(x,47,150,47,ink,1.6)+line(x,30,x,47,ink,1.2)+
          dot(x,47,4,ink,paper,1.2)+label(i<0?min(x,113):max(x,187),22,temp(i)+'°C',ink);
      }
      plot(el,2).innerHTML=strip;
      el.querySelector('.figure-note .scene-value').textContent=(offset*15)+'°';
      el.querySelector('.figure-note input').setAttribute('aria-valuetext',(offset*15)+'°');
      el.querySelector('.jump-mean').textContent='（'+temp(-offset)+' + '+temp(offset)+'）÷ 2 = '+((temp(-offset)+temp(offset))/2)+' °C';
      const notes=[
        '左边取 x = −π/3。这里附近都是冷区，级数读数趋于 20 °C。',
        heat ? '两边各占半圈，每一对等距的温度都平均为 50 °C。每一阶读数都已经等于极限。' :
          '整圈平均是 40 °C。两侧紧邻交界点的温度平均为 50 °C，级数读数向这个数靠近。',
        '右边取 x = π/3。这里附近都是热区，级数读数趋于 80 °C。'
      ];
      set(el,notes[probe]+' 改交界点值，曲线保持不变。');
    });
    if ('ResizeObserver' in window) new ResizeObserver(()=>{
      if(W()!==width) redraw();
    }).observe(upper);
    // Pointer editing on the second graph is an alternative to the native range.
    function scrub(e) {
      const rect=lower.getBoundingClientRect();
      const px=(e.clientX-rect.left)*width/rect.width;
      const k=round(limitN*(px-left)/(width-left-end));
      if(k!==order.valueAsNumber){
        order.value=String(k);
        order.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }
    // A vertical swipe on the plot scrolls the page without changing N.
    let start=null;
    const moved=(x,y)=>start && Math.hypot(x-start.x,y-start.y)>5;
    lower.addEventListener('pointerdown',e=>{
      if(e.button!==0 || !e.isPrimary)return;
      lower.setPointerCapture(e.pointerId);
      if(e.pointerType==='touch')start={x:e.clientX,y:e.clientY};
      else scrub(e);
    });
    lower.addEventListener('pointermove',e=>{
      if(!lower.hasPointerCapture(e.pointerId))return;
      if(start && (!moved(e.clientX,e.clientY) ||
          abs(e.clientX-start.x)<abs(e.clientY-start.y)))return;
      scrub(e);
    });
    lower.addEventListener('pointerup',e=>{
      if(e.isPrimary && start) {
        if(!moved(e.clientX,e.clientY))scrub(e);
        start=null;
      }
    });
    lower.addEventListener('pointercancel',()=>{start=null;});
  }
  jumpExperiment();

  // At the interface of the one-third hot ring, A(t)-L differs from zero
  // only on (2π/3,π). Integrate each lobe analytically between successive
  // zeros of D_N. The SVG samples serve only to draw the curve.
  function tailExperiment() {
    const el=document.getElementById('tail-plot'), svg=plot(el);
    const start=tau/3, span=pi/3, scale=-30/pi;
    const first=37, inset=20, mid=74;
    const input=el.querySelector('input');
    const measure=()=>max(270,min(760,round(svg.getBoundingClientRect().width)));
    let width=0;
    function paint(){
      width=measure();
      const n=input.valueAsNumber, omega=n+.5;
      const F=t=>{
        let s=t;
        for(let k=1;k<=n;k++) s+=2*sin(k*t)/k;
        return scale*s;
      };
      const X=t=>first+(width-first-inset)*(t-start)/span;
      const Y=t=>mid-5.65*scale*sin(omega*t)/sin(t/2);
      const end=width-inset;
      svg.setAttribute('viewBox','0 0 '+width+' 172');
      let layers='', above=0, below=0;
      for (const h of [10,0,-10]) {
        const y=mid-5.65*h;
        layers+=line(first,y,end,y,h?rule:ink,1,h?'3 4':'')+
          label(first-7,y+5,h===10?'+10':h?'−10':'0',soft,'end',13.5);
      }
      let a=start, prior=F(start);
      const steps=max(24,Math.ceil(660/omega));
      for(let j=floor(start*omega/pi)+1;j<=n+1;j++){
        const b=j===n+1?pi:j*pi/omega, next=F(b), d=next-prior;
        if(d>0)above+=d;else below+=d;
        const t=u=>a+(b-a)*u, c=d>0?green:rust;
        const curve=trace(steps,u=>X(t(u)),u=>Y(t(u)));
        layers+='<g opacity=".26">'+path(curve+'L'+pt(X(b),mid)+'L'+pt(X(a),mid)+'Z',c,0,'',c)+'</g>'+
          path(curve,c,2.1);
        a=b;
        prior=next;
      }
      svg.innerHTML=layers+['2π/3','5π/6','π'].map((s,i)=>label(X(start+i*span/2),163,s,soft,'middle',14)).join('');
      read(el,n+' 阶');
      const signed=x=>(x>0?'+':'')+x.toFixed(2).replace('-','−');
      el.querySelector('[data-pos]').textContent=signed(above);
      el.querySelector('[data-neg]').textContent=signed(below);
      set(el,'总误差'+(n?'约为':'为')+' '+signed(above+below)+' °C，交界处读数'+
        (n?'约为':'为')+' '+(50+above+below).toFixed(2)+' °C。');
    }
    input.addEventListener('input',paint);
    window.addEventListener('pageshow',paint);
    if('ResizeObserver' in window)new ResizeObserver(()=>{
      if(measure()!==width)paint();
    }).observe(svg);
    el.querySelector('a').addEventListener('click',event=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
      const main=document.getElementById('jump-lab');
      const groups=main.querySelectorAll('.scene-options');
      main.querySelector('input').value=input.value;
      groups[0].querySelector('button').click();
      groups[1].querySelectorAll('button')[1].click();
    });
    paint();
  }
  tailExperiment();

  // Unit complex numbers multiply by adding angles. Keep the original
  // direction visible on the second circle while the angle changes.
  slider('angle-plot',(el,deg)=>{
    const a=deg*pi/180;
    const compass=(x,theta,c)=>{
      const X=t=>x+54*cos(t),Y=t=>76-54*sin(t);
      return dot(x,76,54,'none',soft,1.1)+line(x-62,76,x+62,76)+line(x,14,x,138)+
        many(8,i=>line(x+50*cos(i*pi/4),76-50*sin(i*pi/4),X(i*pi/4),Y(i*pi/4),soft))+
        (x>150?line(x,76,X(a),Y(a),rust,1.7,'4 3'):'')+
        path(trace(60,t=>x+25*cos(t*theta),t=>76-25*sin(t*theta)),c,1.6)+
        arrow(x,76,X(theta),Y(theta),c,2.1)+dot(x,76,2.7,ink)+
        dot(X(theta),Y(theta),3.2,c,paper,0.9);
    };
    const component=x=>fmt(abs(x)<1e-9?0:x);
    plot(el).innerHTML=compass(74,a,rust)+compass(226,2*a,green)+
      label(74,158,'z　'+deg+'°',rust)+label(226,158,'z²　'+2*deg+'°',green);
    read(el,deg+'°');
    set(el,'平方后的坐标为 ('+component(cos(2*a))+', '+component(sin(2*a))+')。'+
      (deg===45?'横坐标为 0，纵坐标为 1，正是 i。':deg===90?'也就是 i² = −1。':deg===180?'转满一圈，回到 1。':'横坐标是倍角的余弦，纵坐标是倍角的正弦。'));
  });

  options('product-plot',(el,i)=>{
    const k=i===2?2:1, m=i===1?1:2;
    const X=t=>16+268*t, wave=n=>t=>cos(n*tau*t);
    const f=wave(k), g=wave(m), prod=t=>f(t)*g(t);
    const graph=(fn,y,c,w=2,dash='')=>path(trace(240,X,t=>y-28*fn(t)),c,w,dash);
    const area=(fn,c)=>'<g opacity="0.32">'+path(
      trace(240,X,t=>141-28*fn(t))+'L284 141H16Z',c,0,'',c)+'</g>';
    plot(el).innerHTML=label(15,20,k===m?'两条波完全重合':'慢波与快波',ink,'start',14)+
      line(16,58,284,58)+graph(f,58,green,2.25)+graph(g,58,rust,1.8,'4 4')+
      label(15,106,'逐点相乘',ink,'start',14)+line(16,141,284,141,soft)+
      area(t=>max(0,prod(t)),green)+area(t=>min(0,prod(t)),rust)+graph(prod,141,ink,1.6)+
      many(3,j=>label(16+134*j,184,['0','π','2π'][j],soft,'middle',13));
    set(el,i===0?'半圈后慢波反号，快波不变。乘积前后两半互相抵消，平均为 0。':
      (i===1?'慢波':'快波')+'乘自己，乘积始终非负，平均为 1/2。');
  });

  options('energy-plot',(el,n)=>{
    const f=t=>3*cos(tau*t)+4*sin(2*tau*t);
    const keep=t=>n===0?0:n===1?3*cos(tau*t):f(t);
    const err=t=>(f(t)-keep(t))**2;
    const X=t=>13+274*t;
    const residual=[12.5,8,0][n], w=274*(1-residual/12.5);
    plot(el).innerHTML=label(13,19,'原波与近似',ink,'start',14)+
      line(13,56,287,56)+
      path(trace(300,X,t=>56-4.6*keep(t)),green,2.2)+
      path(trace(300,X,t=>56-4.6*f(t)),rust,1.75,'5 3')+
      label(13,106,'误差的平方',ink,'start',14)+
      label(287,106,'平均 '+residual,rust,'end',14)+
      line(13,173,287,173,soft)+
      '<g opacity="0.25">'+path(trace(300,X,t=>173-1.25*err(t))+'L287 173H13Z',rust,0,'',rust)+'</g>'+
      path(trace(300,X,t=>173-1.25*err(t)),ink,1.6)+
      line(13,173-1.25*residual,287,173-1.25*residual,rust,1.6,'4 3')+
      box(13,184,w,3,green)+box(13+w,184,274-w,3,rust)+
      label(13,205,'保留 '+(12.5-residual),green,'start',14)+label(287,205,'舍去 '+residual,rust,'end',14);
    set(el,['原波平均为 0，保留零阶得到一条水平线。均方根误差约 3.54。',
      '舍去快波，误差的平方平均为 8，均方根误差约 2.83。',
      '两条波都保留，实线与虚线重合。舍去的能量为零。'][n]);
  });

  options('comb-plot',(el,i)=>{
    const P=2**(i+1), n=2*P;
    const X=t=>150+15*t, F=h=>150+66*h;
    const transform=h=>h===0?1:sin(pi*h)/(pi*h);
    const Y=h=>178-58*transform(h);
    let out=label(15,19,'重复的脉冲',ink,'start',14)+
      line(15,68,285,68,soft)+label(150,89,'0',soft,'middle',13)+
      label(30,89,'−8 秒',soft,'middle',13)+label(270,89,'8 秒',soft,'middle',13);
    for(let j=-floor(8/P);j<=floor(8/P);j++) {
      const center=j*P;
      out+=box(X(center-.5),31,15,37,rust,.18)+
        path('M'+pt(X(center-.5),68)+'v-37h15v37',rust,1.7);
    }

    out+=label(15,113,'连续频谱与 P × 系数',ink,'start',14)+
      line(14,178,286,178,soft)+path(trace(320,t=>F(4*t-2),t=>Y(4*t-2)),rust,1.65)+
      many(2*n+1,k=>{
        const nu=(k-n)/P;
        return line(F(nu),178,F(nu),Y(nu),green,1.5)+dot(F(nu),Y(nu),P>8?1.75:2.7,green,paper,.55);
      })+many(5,j=>label(F(j-2),214,['−2','−1','0','1','2'][j],soft,'middle',13))+
      label(285,113,'频率 / Hz',soft,'end',13);
    plot(el).innerHTML=out;
    set(el,'每 '+P+' 秒一次，相邻谱线隔 '+1/P+' Hz。零频系数是 1/'+P+'，乘以周期后为 1。');
  });

  // Frames 1..2, 3..6, 7..14 and 15..30 sweep successively finer partitions.
  {
    const el=document.getElementById('moving-plot');
    controls(el,(position,n)=>{
      const x=[.3,.6,.9][position];
      const j=floor(Math.log2(n+1)), cells=2**j, col=n+1-cells;
      const X=u=>20+260*u, width=260/cells;
      const hit=col===floor(cells*x);
      let out=label(16,21,'区间长度 1/'+cells,ink,'start',14)+
        label(284,21,'点上读数 '+Number(hit),hit?green:ink,'end',14)+
        box(20,44,260,22,paper)+box(X(col/cells),44,width,22,ink)+
        many(cells+1,i=>line(X(i/cells),42,X(i/cells),69,soft,1))+
        line(X(x),34,X(x),73,rust,1.8)+dot(X(x),55,4,ink,paper,1.5)+
        label(20,84,'0',soft)+label(280,84,'1',soft)+label(min(240,X(x)),87,'x = '+x,rust)+
        line(14,99,286,99)+label(16,119,'涂到观察点的次数',ink,'start',14);
      for(let r=1;r<=4;r++){
        const total=2**r, dx=205/total, index=floor(x*total), y=131+(r-1)*26;
        out+=label(14,y+13,'第 '+r+' 轮',r===j?green:soft,'start',14);
        out+=many(total,k=>box(78+k*dx,y,dx-3,15,k===index?green:soft,k===index?1:.17));
        if(r===j)out+=path('M'+pt(76+col*dx,y-3)+'h'+(dx+1)+'v21h-'+(dx+1)+'Z',rust,1.65);
      }
      plot(el).innerHTML=out;
      read(el,'第 '+n+' 次');
      set(el,'第 '+j+' 轮第 '+(col+1)+' 步，'+(hit?'盖住了':'没盖住')+' '+x+'。本轮每一步的均方误差都是 1/'+cells+'。');
    });
  }

  options('character-plot',(el,k)=>{
    const roots=['1','i','−1','−i'];
    let out=label(150,23,'每步乘 '+(k>=2?'('+roots[k]+')':roots[k]),ink);
    for(let i=0;i<=4;i++){
      const x=34+58*i, index=(i*k)%4, a=index*pi/2, c=i===4?rust:green;
      out+=dot(x,71,23,'none',soft,1)+line(x-23,71,x+23,71)+line(x,48,x,94)+
        arrow(x,71,x+21*cos(a),71-21*sin(a),c,2.2)+
        label(x,116,roots[index],c,'middle',17)+label(x,143,i===0?'起点':i===4?'回到 1':i+' 步',soft,'middle',13.5);
    }
    plot(el).innerHTML=out+line(236,39,236,153,rust,1,'2 4');
    set(el,['四个位置全是 1，和为 4，这一列表示常数。',
      '每步逆时针转 90°，1 和 −1、i 和 −i 分别抵消，和为 0。',
      '每步转 180°，正负交替，四项的和为 0。',
      '每步顺时针转 90°，与乘 i 时相比，虚部变号，和仍为 0。'][k]);
  });

  options('principal-plot',(el,i)=>{
    const t=[0.5,0.1,0.01,0.001][i], n=round(3/t);
    const X=u=>150+205*u, Y=u=>52-49*u;
    const sample=(s,c)=>line(X(s),Y(s),X(s),90,c,1,'3 3')+dot(X(s),Y(s),4.6,c,paper,1.35);
    plot(el).innerHTML=line(15,90,285,90,soft)+line(150,14,150,92,soft,1,'4 4')+
      line(X(-.58),Y(-.58),X(.58),Y(.58),ink,1.75)+sample(-t,green)+sample(t,rust)+
      label(16,21,'左侧 '+fmt(3-2*t),green,'start',14)+
      label(284,74,'右侧 '+fmt(3+2*t),rust,'end',14)+
      label(76,119,'('+n+' − 2)',green)+label(224,119,'(−'+n+' − 2)',rust)+
      label(150,119,'+',ink)+
      path('M76 132V139H224V132',soft,1.25)+
      label(150,166,(n-2)+' − '+(n+2)+' = −4',ink,'middle',17);
    set(el,'t = '+t+'。两边的 '+n+' 和 −'+n+' 正好相消。'+
      (i>=2?'图上的取样点几乎重合，算出的和仍是 −4。':'把两点移近，看看哪两项变大了。'));
  });

  options('shell-plot',(el,i)=>{
    const d=[0.2,0.1,0.05,0.01][i], r=48;
    const X=u=>222+123*(u-1);
    let out=label(76,22,'过球心的截面',ink)+label(222,22,'沿半径读数',ink)+
      '<g opacity="0.5">'+dot(76,97,r,'none',green,2*d*r)+'</g>'+dot(76,97,r*(1+d),'none',green,1)+
      dot(76,97,r*(1-d),'none',green,1)+dot(76,97,2,ink)+line(76,97,76+r,97,ink,1.2)+
      '<circle cx="76" cy="97" r="'+r+'" stroke="'+ink+'" stroke-dasharray="4 4" fill="none" stroke-width="1.45"/>'+
      line(155,143,289,143,soft)+line(222,32,222,145,soft,1,'4 4')+
      box(X(1-d),58,X(1+d)-X(1-d),85,green,.24)+
      path('M155 143H'+X(1-d)+'V58H'+X(1+d)+'V143H289',green,2)+
      dot(222,58,4,ink,paper,1.3)+label(234,48,'1',ink,'start',14)+
      label(222,166,'半径 1',soft,'middle',14)+label(76,171,'厚度 '+fmt(2*d),soft,'middle',14);
    plot(el).innerHTML=out;
    const volume=4*pi/3*((1+d)**3-(1-d)**3);
    set(el,'球面上的值一直是 1。整层的平方积分约为 '+volume.toFixed(3)+'。');
  });

  // Discrete projections. Read the masses on each ray, not areas of pixels.
  options('ct-plot',(el,dir)=>{
    const v=[[0,1],[1,0],[Math.SQRT1_2,Math.SQRT1_2]][dir];
    const u=dir===1?[0,1]:[v[1],-v[0]];
    const rays=dir===2?[-27*sqrt(2),0,27*sqrt(2)]:[-27,27];
    const results=[];
    function scan(cx,right) {
      const points=[[-27,-27],[27,-27],[-27,27],[27,27]];
      const active=points.map(([x,y])=>right?x!==y:x===y);
      const cy=93;
      let diagram=label(cx,19,right?'乙':'甲',ink)+
        path('M'+pt(cx-27,cy-27)+'h54v54h-54Z',rule,1.1);
      const sums=rays.map((q,index)=>{
        const onLine=([x,y])=>abs(x*u[0]+y*u[1]-q)<1e-5;
        const total=points.filter((p,j)=>active[j] && onLine(p)).length;
        const reach=sqrt(57*57-q*q);
        const x=t=>cx+q*u[0]+t*v[0], y=t=>cy+q*u[1]+t*v[1];
        diagram+=line(x(-reach),y(-reach),x(reach),y(reach),soft,1.3,'3 4')+
          dot(x(-reach),y(-reach),9,paper,soft,1)+
          label(x(-reach),y(-reach)+4.2,index+1,soft,'middle',12);
        const pos=cx+(index-(rays.length-1)/2)*43, c=right?rust:green;
        diagram+=label(pos,170,index+1,soft,'middle',12)+
          box(pos-20,176,40,25,c,total ? .12 : .035)+label(pos,194,total,c,'middle',17);
        return total;
      });
      results.push(sums.join('、'));
      return diagram+points.map(([x,y],j)=>dot(cx+x,cy+y,active[j]?8:4.6,
        active[j]?(right?rust:green):deep,active[j]?paper:soft,1.2)).join('');
    }
    plot(el).innerHTML=scan(89,false)+line(179,9,179,198)+scan(269,true);
    set(el,dir<2?(dir?'按行':'按列')+'计数，甲乙都是 '+results[0]+'。':
      '沿斜线数，甲是 '+results[0]+'，乙是 '+results[1]+'。中间那条线上相差两个点。');
  });

  slider('two-tones-plot',(el,t)=>{
    const phase=t*tau/100, x=84+34*cos(phase), y=88-34*sin(phase);
    const amp=u=>2*abs(cos(pi*u)), X=u=>168+116*u, Y=u=>139-47*amp(u);
    // At half a turn the second needle retraces the first. Separate the
    // two strokes slightly and join at the true endpoints with guide lines.
    const gap=4*max(0,1-abs(t-50)/5);
    const guides=gap ? line(50,88-gap,50,88+gap,ink,1)+line(84,88-gap,84,88+gap,ink,1):'';
    plot(el).innerHTML=label(69,20,'两根指针',ink,'middle',14)+label(223,20,'合成长度',ink,'middle',14)+
      line(14,88,135,88)+line(50,37,50,139)+dot(84,88,34,'none',soft,1)+
      line(50,88,x,y,ink,1.3,'3 3')+guides+
      arrow(50,88-gap,84,88-gap,rust,2.4)+arrow(84,88+gap,x,y+gap,green,2.4)+
      dot(50,88,3.3,ink)+dot(x,y,t===50?2.7:4.2,green,paper,1.4)+
      label(70,165,'t = '+(t/100).toFixed(2)+' 秒',soft,'middle',14)+
      line(168,45,284,45)+line(168,139,284,139,soft)+
      label(155,50,'2',soft,'middle',13)+label(155,144,'0',soft,'middle',13)+
      path(trace(160,X,Y),ink,1.9)+line(X(t/100),41,X(t/100),143,soft,1,'3 3')+
      dot(X(t/100),Y(t/100),4.6,green,paper,1.2)+
      label(168,165,'0',soft,'middle',14)+label(226,165,'0.5',soft,'middle',14)+label(284,165,'1',soft,'middle',14);
    read(el,(t/100).toFixed(2)+' 秒');
    set(el,t===50?'0.50 秒时，两根指针方向相反，合成长度是 0。':
      (t/100).toFixed(2)+' 秒时，合成长度'+(t===0||t===100?'等于 2，方向相同。':'约为 '+amp(t/100).toFixed(3)+'，两项没有完全抵消。'));
  });

  // DFT values at the same bin for impulses four samples apart.
  slider('sparse-plot',(el,k)=>{
    const points=(y,n,c)=>many(8,i=>box(30*i+37,y,28,18,c,i===n ? 1 : .1));
    let out=label(15,28,'甲',green)+points(14,1,green)+label(15,52,'乙',rust)+points(38,5,rust)+
      many(8,i=>label(30*i+51,75,i,soft,'middle',14));
    for(const m of [1,5]) {
      const x=m===1?79:221,c=m===1?green:rust,t=-tau*k*m/8;
      out+=dot(x,134,41,'none',soft,1)+line(x-46,134,x+46,134)+line(x,88,x,180)+
        arrow(x,134,x+40*cos(t),134-40*sin(t),c,2.5)+dot(x,134,2.5,c)+
        label(x,203,'位置 '+m,c);
    }
    plot(el).innerHTML=out+label(150,139,k%2?'相反':'相同',ink,'middle',14);
    read(el,String(k));
    const common=['1','−i','−1','i'];
    set(el,'第 '+k+' 号频点，'+(k%2?'两根指针相反，复系数能区分甲乙。':
      '两个系数都是 '+common[k/2]+'，无法区分。'));
  });

  options('orbit-plot',(el,i)=>{
    const moves=[[1,0,2],[2,1,0],[0,2,1]][i];
    const X=j=>70+82*j;
    let out=label(12,34,'原来',soft,'start',14)+label(12,138,'交换后',soft,'start',14);
    moves.forEach((dest,j)=>{
      const c=j===dest?green:rust;
      out+=arrow(X(j),50,X(dest),112,c,2.25)+
        dot(X(j),30,16,paper,c,1.6)+label(X(j),35,j+1,c)+
        dot(X(j),132,16,paper,c,1.6)+label(X(j),137,j+1,c);
    });
    plot(el).innerHTML=out+label(150,176,'测试值　'+(moves[0]===0?1:0),ink,'middle',16);
    set(el,(moves[0]===0?'1 号不动，记 1。':'1 号移到 '+(moves[0]+1)+' 号，记 0。')+'三种交换的测试值相加为 1。');
  });

  options('fno-plot',(el,i)=>{
    const [a,b]=[[8,0],[0,16],[6,8]][i];
    const X=t=>32+248*t;
    const graph=(y,h,k,caption,c)=>label(14,y-49,caption,c,'start',14)+
      label(284,y-49,'振幅 '+h+'、'+k,c,'end',14)+
      line(32,y,280,y,soft,1,'4 4')+
      line(32,y-38,32,y+38,soft,1)+
      label(27,y-32,'16',soft,'end',12)+label(27,y+41,'−16',soft,'end',12)+
      path(trace(240,X,t=>y-2.375*(h*cos(t*tau)+k*cos(2*t*tau))),c,2.2);
    plot(el).innerHTML=graph(68,a,b,'初温减去均温',rust)+
      graph(188,a/2,b/16,'一分钟后',green);
    set(el,['输入第一阶 8 度，输出 4 度，读出倍率 1/2。',
      '输入第二阶 16 度，输出 1 度，读出倍率 1/16。',
      '第一阶 6 度变成 3 度，第二阶 8 度变成 0.5 度。一分钟后，环上原点的温度是 53.5 度。'][i]);
  });

  // The strict inequality is intentional. A marker is a trial real part, not a zero.
  {
    const el=document.getElementById('zero-lab'), input=el.querySelector('input');
    const show=()=>{
      const val=input.valueAsNumber, s=(val/200).toFixed(3), mirror=((200-val)/200).toFixed(3);
      const edge=val===25||val===175, outside=val<25||val>175;
      read(el,s);
      el.style.setProperty('--chosen',val/2+'%');
      el.querySelector('.mirror').hidden=val===100;
      const answer=outside?'这两个位置都已被 7/8 界和对称性排除。':
        edge?'恰好在边界上。单凭严格大于 7/8 的无零结论，还排除不了边界。':
        '两者都在带内，7/8 界未排除，黎曼猜想不允许。';
      set(el,val===100?'0.500 关于中线的对称位置还是它自己。两种说法都允许这个实部。':
        '试选 '+s+'，对称位置是 '+mirror+'。'+answer);
      for(const b of el.querySelectorAll('button')) b.setAttribute('aria-pressed',String(+b.dataset.sigma===val));
    };
    el.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
      input.value=b.dataset.sigma;
      show();
    }));
    input.addEventListener('input',show);
    window.addEventListener('pageshow',show);
    show();
  }

  slider('loss-plot',(el,m)=>{
    const X=u=>42+9.7*u,Y=u=>165-18*u;
    const full=2**(m/3), small=2**(m/12);
    let out=many(9,j=>line(42,Y(j),275,Y(j))+
        (j%2?'':label(35,Y(j)+5,2**j,soft,'end',13.5)))+
      many(5,j=>label(X(j*6),190,j*6,soft,'middle',14))+
      line(X(m),14,X(m),165,ink,1,'2 4')+
      line(X(0),Y(0),X(24),Y(8),green,2.2)+
      line(X(0),Y(0),X(24),Y(2),rust,2.2,'6 4')+
      dot(X(m),Y(m/3),4.2,green,paper,1.5)+dot(X(m),Y(m/12),4.2,rust,paper,1.5)+
      label(99,40,'三次方根',green)+label(99,65,'十二次方根',rust);
    plot(el).innerHTML=out;
    read(el,m+' 次');
    set(el,'R = '+2**m+'，两个幂因子'+(m%12?'约':'')+'为 '+fmt(full)+' 与 '+fmt(small)+'。');
  });

  // Each topic has three destinations in the same chapter. Change the link
  // targets without losing the reader's place in the index or the search term.
  {
    const index=document.getElementById('learning-index');
    const buttons=[...index.querySelectorAll('button[data-mode]')];
    const search=document.getElementById('lesson-find');
    const count=document.getElementById('lesson-count');
    const empty=document.getElementById('lesson-empty');
    const normal=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
    const entries=[...index.querySelectorAll('li a')].map(link=>{
      const title=link.lastChild.textContent.trim();
      const names=[link.hash.slice(1),link.dataset.plot,link.dataset.proof];
      const tags=normal(title+' '+link.parentElement.dataset.terms);
      const proof=document.getElementById(names[2]);
      // Compact return links help a reader compare a long proof with its example.
      if(proof.matches('details')){
        const nav=document.createElement('nav');
        nav.className='lesson-return';
        nav.setAttribute('aria-label',title+'的相关内容');
        for(const [i,label] of ['回看例子','对照图示'].entries()){
          const a=document.createElement('a');
          a.href='#'+names[i];
          a.textContent=label;
          nav.append(a);
        }
        proof.append(nav);
      }
      return {link,title,names,tags};
    });
    let mode=0;
    function showKind(i){
      mode=i;
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
      entries.forEach(({link,names,title})=>{
        link.href='#'+names[mode];
        link.setAttribute('aria-label',title+'的'+buttons[mode].textContent);
      });
    }
    function filter(){
      const words=search.value.trim().split(/\s+/).map(normal);
      let found=0;
      for(const {link,tags} of entries){
        const show=words.every(w=>tags.includes(w));
        link.parentElement.hidden=!show;
        if(show)found++;
      }
      count.textContent=found+' 组';
      empty.hidden=found!==0;
    }
    function current(){
      const id=location.hash.slice(1);
      for(const {link,names} of entries){
        const i=names.indexOf(id);
        link.classList.toggle('active-topic',i!==-1);
        if(i!==-1)showKind(i);
      }
    }
    buttons.forEach((button,i)=>button.addEventListener('click',()=>showKind(i)));
    search.addEventListener('input',()=>{filter();index.scrollTop=0;});
    window.addEventListener('pageshow',filter);
    window.addEventListener('hashchange',current);
    showKind(0);
    filter();
    current();
  }
})();
