/* Parametric solids of revolution attached to the 3D Kakeya chapter.
   No WebGL or network is needed; both bodies share an orthographic camera. */
(function () {
  'use strict';
  if (!document.getElementById('space-lab')) return;
  const { $, TAU, clamp, paper, surface, segment, disc, playback } = window.HarmonicLabs;
  const canvases = [$('space-ball'),$('space-body')], field = $('space-angle'), tilt = $('space-tilt');
  const pi = Math.PI, rad = pi/180;
  const initialView = [-0.67, 0.38];
  let [yaw,pitch] = initialView, dragging = null, lastAngle = Number(field.value);
  function mix(a,b,k) {
    const rgb = c => [1,3,5].map(i => parseInt(c.slice(i,i+2),16));
    const x=rgb(a), y=rgb(b);
    return 'rgb(' + x.map((v,j) => Math.round(v+(y[j]-v)*k)).join(',') + ')';
  }
  // Right half of each profile, from the upper to the lower point on the
  // axis. The second profile dips below its last point and has a hollow base.
  const profiles = [0,1].map(mode => Array.from({length: 73},(_,j) => {
    const t = j*pi/72;
    return [0.5*Math.sin(t) - 0.25*mode*Math.sin(2*t),
            0.5*Math.cos(t) + 0.25*mode*Math.cos(2*t)];
  }));
  function draw(canvas, model, degrees, beta, colors) {
    const {ctx:c,w,h} = surface(canvas);
    if (w < 50 || h < 50) return;
    const tint = model ? colors.teal : colors.bronze;
    const profile = profiles[model];
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    // Reserve room for the projected base ring at every camera angle.
    // Both panes use the same bounds, including in a low, underside view.
    const below = Math.max(0.7*cp, 0.59*cp + 0.684*Math.abs(sp));
    const above = Math.max(0.7*cp, 0.595);
    const scale = Math.min((w-19)/1.4,(h-24)/Math.max(1.4,below+above));
    const cx = w/2, center = model ? 0.185 : 0, y0 = h/2 + (above-below)*scale/2;
    const sweep = degrees*rad;
    const mobile = w < 260;
    // Positive depth faces the viewer.
    function point(r,z,phi) {
      const a = Math.cos(phi), b = Math.sin(phi);
      const depth = r*(a*sy + b*cy);
      return [cx + scale*r*(a*cy - b*sy),
              y0 - scale*((z-center)*cp - sp*depth),
              (z-center)*sp + depth*cp];
    }
    function profileAt(phi) {
      const X = Math.cos(phi+yaw)*scale, Y = Math.sin(phi+yaw);
      return profile.map(([r,z]) => [cx+X*r, y0-scale*((z-center)*cp-sp*r*Y),
        (z-center)*sp+r*Y*cp]);
    }
    function polygon(points,fill,stroke,width,alpha,close=false) {
      c.beginPath(); c.moveTo(points[0][0],points[0][1]);
      for (let j=1; j<points.length; ++j) c.lineTo(points[j][0],points[j][1]);
      if (close) c.closePath();
      c.globalAlpha = alpha;
      if (fill) { c.fillStyle=fill; c.fill(); }
      if (stroke) { c.lineWidth=width; c.strokeStyle=stroke; c.stroke(); }
      c.globalAlpha = 1;
    }
    function page(phi) {
      return [...profileAt(phi),...profileAt(phi+pi).reverse()];
    }
    c.save();
    c.lineJoin='round'; c.lineCap='round';
    const floor = model ? -0.405 : -0.53;
    const track = (angle,base=0) => Array.from({length:101},(_,j) =>
      point(0.684, floor, base+j/100*angle));
    c.setLineDash([2,4]);
    polygon(track(TAU),null,colors.rule,0.95,0.72);
    c.setLineDash([]);
    for (const base of [0,pi]) {
      polygon(track(sweep,base),null,tint,1.6,0.65);
      const dot = point(0.684,floor,sweep+base);
      disc(c,dot[0],dot[1],mobile?1.8:2.8,tint);
    }
    // The first section stays faintly visible while the second moves.
    polygon(page(0),tint,tint,1.4,0.24,true);
    const density = mobile ? 16 : 26;
    const increment = pi/density;
    const cuts = [];
    for (let a=0; a<sweep-1e-5; a+=increment) cuts.push(a);
    cuts.push(sweep);
    const grids = [0,pi].map(offset => cuts.map(a => profileAt(a+offset)));
    const strips=[];
    // Averaged depth separates the near and far surfaces. Use narrow strips
    // and transparent ruled lines so the interior slice remains readable.
    const wash = Array.from({length:15},(_,k) => mix(colors.ground,tint,0.08+0.39*k/14));
    for (const grid of grids) {
      for (let j=1; j<grid.length; ++j) {
        const first=grid[j-1], next=grid[j];
        const phi=(cuts[j-1]+cuts[j])/2+yaw+(grid===grids[1]?pi:0);
        const value=clamp(Math.round((0.5+0.5*Math.sin(phi+0.88))*14),0,14);
        for (let t=0; t<72; t+=12) {
          strips.push({depth:(first[t+6][2]+next[t+6][2])/2,
            vertices:first.slice(t,t+13).concat(next.slice(t,t+13).reverse()),
            light:value});
        }
      }
    }
    strips.sort((a,b)=>a.depth-b.depth);
    for (const strip of strips) polygon(strip.vertices,wash[strip.light],null,1,0.73,true);
    for (const grid of grids) {
      for (let j=0; j<grid.length-1; ++j) {
        const near=grid[j][36][2]>0;
        polygon(grid[j],null,tint,near?1:0.7,near?0.56:0.22);
      }
      for (let i=mobile?12:6; i<72; i+=mobile?12:6) {
        const row=grid.map(points=>points[i]);
        polygon(row,null,tint,0.85,0.46);
      }
    }

    const axis1 = point(0,center+0.70,0), axis2 = point(0,center-0.70,0);
    c.setLineDash([3,4]); segment(c,axis1[0],axis1[1],axis2[0],axis2[1],colors.rule,1); c.setLineDash([]);
    const slice = page(sweep);
    polygon(slice,colors.ground,null,0,0.44,true);
    polygon(slice,tint,null,0,0.2,true);
    polygon(slice,null,tint,mobile?1.45:2,0.98,true);
    // All selected endpoints really do lie on the leading section.
    const m = 0.25*model*Math.sin(2*beta), z = 0.25*model*Math.cos(2*beta);
    const dx = -0.5*Math.sin(beta), dz = 0.5*Math.cos(beta);
    const A=point(m+dx,z+dz,sweep), B=point(m-dx,z-dz,sweep);
    const M=point(m,z,sweep);
    const k=mobile?0.79:1;
    segment(c,A[0],A[1],B[0],B[1],colors.ground,6*k);
    segment(c,A[0],A[1],B[0],B[1],colors.ink,3.2*k);
    disc(c,B[0],B[1],4.7*k,colors.ink,colors.ground,1.3);
    disc(c,M[0],M[1],4.3*k,colors.ground,tint,2);
    disc(c,A[0],A[1],6.9*k,colors.ground);
    disc(c,A[0],A[1],5.6*k,'#edac3d','#664011',1.35);
    c.restore();
  }
  function render(degrees) {
    lastAngle = degrees;
    const colors = paper(), beta = Number(tilt.value)*rad;
    canvases.forEach((canvas,model) => draw(canvas,model,degrees,beta,colors));
    const shown = Math.floor(degrees);
    $('space-degrees').value = shown+'°';
    $('space-elevation').value = tilt.value+'°';
    field.setAttribute('aria-valuetext',shown+' 度');
    tilt.setAttribute('aria-valuetext',tilt.value+' 度');
    const msg = shown === 0 ? '起点是两张平面图。先改变页内针角，看看两根针怎样在各自的平面里转动。' :
      shown === 180 ? '转过 180°，所有方向都已包含在内。试着从下面看右侧立体，底部有一块凹陷。' :
      '纸页扫过了 ' + Math.round(shown/1.8) + '% 的竖直平面方向。拖动视角，看看两根平行的针分别落在什么位置。';
    if ($('space-reading').textContent !== msg) $('space-reading').textContent=msg;
  }
  const player = playback(document.querySelector('.space-pair'),$('space-play'),field,
    180,15,49,render,{play:'展开立体',start:'再转一次',step:'前进 15°'},true);
  tilt.addEventListener('input', () => render(lastAngle));
  $('space-all').addEventListener('click', () => player.seek(180));
  $('space-reset').addEventListener('click', () => {
    [yaw,pitch]=initialView; tilt.value=52; player.seek(0);
  });
  for (const canvas of canvases) {
    window.HarmonicLabs.ownTouch(canvas);
    canvas.addEventListener('pointerdown',e=>{
      if (e.button!==0 || dragging) return;
      canvas.setPointerCapture(e.pointerId);
      dragging={pointer:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
    });
    canvas.addEventListener('pointermove',e=>{
      if (!dragging || e.pointerId!==dragging.pointer) return;
      const d = 3.8/canvas.clientWidth;
      yaw=dragging.yaw-(e.clientX-dragging.x)*d;
      pitch=clamp(dragging.pitch+(e.clientY-dragging.y)*d,-1.18,1.18);
      render(lastAngle);
    });
    canvas.addEventListener('lostpointercapture',e=>{
      if (dragging && e.pointerId===dragging.pointer) dragging=null;
    });
    canvas.addEventListener('keydown',e=>{
      const steps={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[1,0],ArrowRight:[-1,0]};
      const d=steps[e.key];
      if (!Array.isArray(d)) return;
      e.preventDefault();
      yaw+=d[0]*0.13; pitch=clamp(pitch+d[1]*0.13,-1.18,1.18);
      render(lastAngle);
    });
  }
})();
