// Small inline diagrams share SVG primitives and the article’s paper and ink.
function folioPlots(prefix) {
  'use strict';
  const { sin, cos } = Math;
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

  const get = id => document.getElementById(prefix+id);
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

  return { green, rust, ink, soft, rule, paper, deep, many, fmt, pt, color, path, line, box, dot, label, trace, arrow, get, plot, set, read, options, slider };
}
