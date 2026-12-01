(() => {
  'use strict';
  const L=globalThis.Lab ||= {}, E=s=>L.escapeArt(s);
  const refs={board:'U',resistor:'R',led:'D',rgb:'D',breadboard:'BB',button:'SW',switch:'SW',buzzer:'BZ',relay:'K',pot:'RV',dht:'TH',pir:'PIR',ldr:'LDR',oled:'DISP'};
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), rad=n=>n*Math.PI/180;
  const path=ps=>ps.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
  const point=(x,y)=>({x,y});
  const same=(a,b)=>a?.id===b?.id&&a?.pin===b?.pin;
  function local(c,x,y){const r=rad(Number(c.rotation)||0);return point(c.x+x*Math.cos(r)-y*Math.sin(r),c.y+x*Math.sin(r)+y*Math.cos(r));}
  function rounded(points,r=6){
    if(points.length<3)return path(points);
    let d=path([points[0]]);
    for(let i=1;i<points.length-1;i++){
      const a=points[i-1],b=points[i],c=points[i+1],l=Math.hypot(a.x-b.x,a.y-b.y),m=Math.hypot(c.x-b.x,c.y-b.y);
      if(!l||!m)continue;
      const k=Math.min(r,l/2,m/2);
      d+=`L${b.x+(a.x-b.x)*k/l},${b.y+(a.y-b.y)*k/l} Q${b.x},${b.y} ${b.x+(c.x-b.x)*k/m},${b.y+(c.y-b.y)*k/m}`;
    }
    return d+`L${points.at(-1).x},${points.at(-1).y}`;
  }
  function palette(w,cs){
    const pins=[w.a.pin,w.b.pin];
    if(pins.includes('GND')||pins.includes('K'))return '#6798c7';
    if(pins.includes('VCC')||pins.includes('3V3'))return '#f28c77';
    if([w.a.id,w.b.id].some(id=>cs.find(c=>c.id===id)?.type==='led'))return '#edb76b';
    return '#6dd9af';
  }
  const height=t=>({board:7,resistor:5,led:5,rgb:5,breadboard:10,pir:9,relay:8,pot:8}[t]||6);
  class Workspace {
    constructor(container,callbacks={}){
      this.el=container; this.cb=callbacks;this.mode='2d';this.activeTool='select';this.yaw=-.48;this.tilt=.88;this.k=1;this.cx=425;this.cy=210;this.project={components:[],wires:[]};this.snap=true;
      this.host=document.createElement('div');this.host.className='lw-space';this.host.tabIndex=0;
      this.host.setAttribute('aria-label','Circuit editor. Select a component to move it, or select two terminals to connect them.');
      this.host.innerHTML=`<svg class="lw-sheet" xmlns="http://www.w3.org/2000/svg" aria-label="Circuit workspace"></svg><div class="lw-ruler" aria-hidden="true"><i></i><span>40 units</span></div><div class="lw-pop" hidden></div>`;
      container.append(this.host); this.svg=this.host.firstElementChild;this.menu=this.host.lastElementChild;
      this.host.addEventListener('pointerdown',e=>this.down(e));this.host.addEventListener('pointermove',e=>this.motion(e));this.host.addEventListener('pointerup',e=>this.up(e));this.host.addEventListener('pointercancel',e=>this.up(e,true));
      this.host.addEventListener('lostpointercapture',e=>this.up(e,true));
      window.addEventListener('blur',()=>this.up(null,true));
      this.host.addEventListener('wheel',e=>{e.preventDefault();this.scale(Math.exp(-clamp(e.deltaY,-150,150)*.002),this.at(e));},{passive:false});
      this.host.addEventListener('contextmenu',e=>{e.preventDefault();this.context(e);});this.host.addEventListener('keydown',e=>this.key(e));
      this.host.addEventListener('dragover',e=>e.preventDefault());this.host.addEventListener('drop',e=>{e.preventDefault();const p=this.ground(this.at(e)),t=e.dataTransfer.getData('application/x-esp32-part')||e.dataTransfer.getData('text/plain');if(Object.hasOwn(L.defs,t))this.cb.drop?.(t,this.grid(p.x),this.grid(p.y));});
      this.menu.addEventListener('click',e=>{const act=e.target.closest('button')?.dataset.act;if(!act)return;const id=this.menuId;this.close();
        if(act==='reconnectA'||act==='reconnectB'){const w=this.project.wires.find(w=>w.id===id);if(!w)return;this.pending={...(act==='reconnectA'?w.b:w.a)};this.replace=id;this.cb.message?.('Choose the new terminal. Escape cancels.');this.draw();}
        else if(act==='snap'){this.snap=!this.snap;this.cb.message?.(`Grid snap ${this.snap?'on':'off'}`);}else if(act==='fit')this.fit();else this.cb.action?.(act,id);
      });
      this.ro=new ResizeObserver(()=>this.draw());this.ro.observe(this.host);
    }
    grid(n){return this.snap?Math.round(n/5)*5:Math.round(n);}
    render(project,selectedId,outputs={}){
      this.project=project;this.selected=selectedId;this.outputs=outputs||{};
      if(!this.hasInitial&&project?.components?.length){this.hasInitial=true;this.frame(false);}
      this.draw();
    }
    setMode(m){this.mode=m==='3d'?'3d':'2d';this.cancel();this.draw();}
    tool(t){this.activeTool=t;this.cancel();this.draw();}
    zoomBy(f){this.scale(f);}
    scale(f,at){const before=at&&this.ground(at);this.k=clamp(this.k*f,.2,5);if(at){const after=this.ground(at);this.cx+=before.x-after.x;this.cy+=before.y-after.y;}this.cb.zoom?.(Math.round(this.k*100));this.draw();}
    frame(report=true){
      const cs=this.project.components;if(!cs.length){this.cx=425;this.cy=210;this.span=[525,345];}else{
        const xs=[],ys=[];for(const c of cs){const [w,h]=L.partSize(c.type);for(const x of [-w/2,w/2])for(const y of [-h/2,h/2]){const p=local(c,x,y);xs.push(p.x);ys.push(p.y);}ys.push(c.y+h/2+27,c.y-h/2-24);}
        const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
        this.cx=(l+r)/2;this.cy=(t+b)/2;this.span=[Math.max(330,r-l+100),Math.max(260,b-t+66)];
      }this.k=1;if(report)this.cb.zoom?.(100);
    }
    fit(){this.frame();this.draw();}
    get s(){return this.k*Math.min(this.w/(this.span?.[0]||525),this.h/(this.span?.[1]||345),1.9);}
    projectPt(x,y,z=0){
      const a=x-this.cx,b=y-this.cy,k=this.s;
      if(this.mode==='2d')return point(this.w/2+a*k,this.h/2+b*k);
      const c=Math.cos(this.yaw),s=Math.sin(this.yaw);
      return point(this.w/2+(a*c-b*s)*k,this.h/2+((a*s+b*c)*Math.cos(this.tilt)-z*Math.sin(this.tilt))*k);
    }
    ground(p,z=0){
      const a=(p.x-this.w/2)/this.s,b=(p.y-this.h/2)/this.s;
      if(this.mode==='2d')return point(this.cx+a,this.cy+b);
      const yy=(b+z*Math.sin(this.tilt))/Math.cos(this.tilt),c=Math.cos(this.yaw),s=Math.sin(this.yaw);
      return point(this.cx+a*c+yy*s,this.cy-a*s+yy*c);
    }
    matrix(origin,x,y){return `matrix(${x.x-origin.x} ${x.y-origin.y} ${y.x-origin.x} ${y.y-origin.y} ${origin.x} ${origin.y})`;}
    comp(id){return this.cs?.find(c=>c.id===id);}
    terminal(e){
      const c=this.comp(e?.id);if(!c)return;const p=L.terminals(c.type).find(p=>p.pin===e.pin);if(!p)return;
      const xy=local(c,p.x,p.y),d=local(c,p.x+p.dx,p.y+p.dy);
      return {...xy,dx:d.x-xy.x,dy:d.y-xy.y,z:height(c.type),c};
    }
    route(w){
      let a=this.terminal(w.a),b=this.terminal(w.b);if(!a||!b)return [];
      if(b.c.type==='board'||a.c.type==='led'&&b.c.type==='resistor')[a,b]=[b,a];
      const stub=(p,d)=>({...point(p.x+p.dx*d,p.y+p.dy*d),z:p.z});
      const aa=stub(a,16),bb=stub(b,12),mid=(a.z+b.z)/2;
      let bend=[];
      if(a.c.type==='resistor'&&['led','rgb'].includes(b.c.type)&&Math.abs(a.dy)<.1&&Math.abs(b.dx)<.1){
        const x=(aa.x+b.x)/2;bend=[{x,y:aa.y,z:mid},{x,y:bb.y,z:mid}];
      }else if(Math.abs(a.dx)>.1&&Math.abs(b.dx)>.1){const x=(aa.x+bb.x)/2;bend=[{x,y:aa.y,z:mid},{x,y:bb.y,z:mid}];}
      else if(Math.abs(a.dy)>.1&&Math.abs(b.dy)>.1){const y=Math.max(aa.y,bb.y)+14;bend=[{x:aa.x,y,z:mid},{x:bb.x,y,z:mid}];}
      else if(a.c.type==='board'&&(w.a.pin==='GND'||w.b.pin==='GND')&&Math.abs(b.dy)>.1){
        const y=Math.max(aa.y,bb.y)+7;bend=[{x:aa.x+12*a.dx,y:aa.y,z:mid},{x:aa.x+12*a.dx,y,z:mid},{x:bb.x,y,z:mid}];
      }else bend=[{x:Math.abs(a.dx)>.1?bb.x:aa.x,y:Math.abs(a.dx)>.1?aa.y:bb.y,z:mid}];
      return [a,aa,...bend,bb,b].filter((p,i,v)=>!i||Math.hypot(p.x-v[i-1].x,p.y-v[i-1].y)>.01);
    }
    draw(){
      this.w=this.host.clientWidth;this.h=this.host.clientHeight;if(!this.w||!this.h)return;
      const pr=this.project;this.cs=pr.components.map(c=>this.drag?.kind==='move'&&this.drag.id===c.id&&this.drag.pos?{...c,...this.drag.pos}:c);
      this.host.dataset.tool=this.activeTool;this.host.dataset.mode=this.mode;
      const o=this.projectPt(0,0),px=this.projectPt(1,0),py=this.projectPt(0,1),matrix=this.matrix(o,px,py);
      let html=`<defs><pattern id="lw-dots" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="${matrix}"><circle cx="0" cy="0" r=".86" fill="#43504f"/></pattern><pattern id="lw-crosses" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="${matrix}"><path d="M0 3V0H3 M60 57v3h-3 M0 57v3h3 M57 0h3v3" fill="none" stroke="#54615e" stroke-width=".75"/></pattern></defs><rect width="100%" height="100%" fill="url(#lw-dots)"/><rect width="100%" height="100%" fill="url(#lw-crosses)"/>`;
      const cs=this.cs;this.colors=new Map();
      for(const w of pr.wires){
        const route=this.route(w);if(!route.length)continue;
        const col=palette(w,cs),d=rounded(route.map(p=>this.projectPt(p.x,p.y,p.z)),6*this.s);
        this.colors.set(JSON.stringify([w.a.id,w.a.pin]),col);this.colors.set(JSON.stringify([w.b.id,w.b.pin]),col);
        html+=`<g data-wire="${E(w.id)}" class="lw-wire"><path d="${d}" fill="none" stroke="transparent" stroke-width="14"/><path d="${d}" class="lw-wire-shadow" fill="none" stroke="#101716" stroke-width="${5*this.s}" transform="translate(0 1.5)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${2.7*this.s}" stroke-linecap="round"/></g>`;
        const net=this.comp(w.a.id)?.type==='board'?w.a.pin:this.comp(w.b.id)?.type==='board'?w.b.pin:null;
        if(net&&this.mode==='2d'&&pr.wires.length<=5){
          const segments=route.slice(1).map((b,i)=>({a:route[i],b,len:Math.hypot(b.x-route[i].x,b.y-route[i].y)})).sort((a,b)=>b.len-a.len);
          const seg=segments[0];if(seg?.len>62){const vertical=Math.abs(seg.a.x-seg.b.x)<.1,p=this.projectPt((seg.a.x+seg.b.x)/2+(vertical?7:0),(seg.a.y+seg.b.y)/2+(vertical?0:-6));
            html+=`<text class="lw-net" x="${p.x}" y="${p.y}" text-anchor="${vertical?'start':'middle'}" fill="${col}" font-size="${8.5*clamp(this.s,.7,1.5)}">${E(/^\d+$/.test(net)?`GPIO ${net}`:net)}</text>`;}
        }
      }
      if(this.pending&&this.pointer){const a=this.terminal(this.pending);if(a)html+=`<path d="${path([this.projectPt(a.x,a.y,a.z),this.pointer])}" stroke="#8be4c0" stroke-width="2" fill="none" stroke-dasharray="5 4" pointer-events="none"/>`;}
      const counter={},labels=[],sorted=cs.map(c=>{const pref=refs[c.type]||'U';const n=counter[pref]=(counter[pref]||0)+1;return {c,ref:pref+n,depth:this.projectPt(c.x,c.y).y};}).sort((a,b)=>a.depth-b.depth);
      for(const {c,ref} of sorted){
        const [w,h]=L.partSize(c.type),z=height(c.type),p=(x,y,z)=>{const a=local(c,x,y);return this.projectPt(a.x,a.y,z);},M=z=>this.matrix(p(0,0,z),p(1,0,z),p(0,1,z));
        const selected=this.selected===c.id;
        const lamp=this.mode==='3d'&&(c.type==='led'||c.type==='rgb')?this.lens(p,c,z,ref,this.outputs?.[c.id]||0):null;
        const pressable=c.type==='button'&&this.cb.running?.()&&this.activeTool==='select';
        html+=`<g data-id="${E(c.id)}" class="lw-piece${pressable?' lw-pressable':''}"><title>${E(c.name)} · ${ref}${pressable?' · Press and hold':''}</title>`;
        if(this.mode==='3d'&&!lamp){
          const ww=c.type==='resistor'?54:w-6,hh=c.type==='resistor'?15:h-6;
          html+=this.solid(p,-ww/2,-hh/2,ww,hh,0,z,'#454e4c','#273332','#626c67');
        }
        html+=`<g transform="${M(z)}">`;
        if(selected)html+=`<rect class="lw-selection" x="${-w/2-7}" y="${-h/2-7}" width="${w+14}" height="${h+14}" rx="7"/><path d="M${-w/2-7} ${-h/2+2}v-9h9 M${w/2-2} ${-h/2-7}h9v9 M${w/2+7} ${h/2-2}v9h-9 M${-w/2+2} ${h/2+7}h-9v-9" fill="none" stroke="#79cdb3" stroke-width="1.25"/>`;
        if(!lamp)html+=`<g transform="translate(${-w/2} ${-h/2})">${L.art(c.type,c.props,this.outputs?.[c.id]||0)}</g>`;
        html+='</g>';
        if(this.mode==='3d'){
          if(c.type==='board'){
            html+=this.solid(p,-36,-80,72,76,z,z+6,'#a6afa8','#7c8581','#c4c9bf')+`<g transform="${M(z+6)}"><rect x="-32" y="-76" width="64" height="67" rx="3" fill="none" stroke="#929b94"/><text x="0" y="-46" text-anchor="middle" fill="#495750" font-family="monospace" font-size="7.5">ESPRESSIF</text><text x="0" y="-33" text-anchor="middle" fill="#52615b" font-family="monospace" font-size="6">ESP32-WROOM-32</text></g>`+this.solid(p,-17,90,34,27,z,z+11,'#89908d','#555e5b','#d3d6ce');
          }else if(lamp)html+=lamp.svg;
          else if(c.type==='button'){
            const center=p(0,-5,z),ry=11*Math.cos(this.tilt),top=-(c.props.value?1.4:7)*Math.sin(this.tilt);
            html+=`<g transform="translate(${center.x} ${center.y}) scale(${this.s})"><path d="M-11 0V${top}h22V0a11 ${ry} 0 0 1 -22 0Z" fill="#1a211f"/><ellipse cx="0" cy="${top}" rx="11" ry="${ry}" fill="${c.props.value?'#354840':'#424b48'}" stroke="#85908b" stroke-width="1"/></g>`;
          }
          else if(c.type==='pir'||c.type==='pot'||c.type==='buzzer')html+=this.dome(p,0,-7,z,c.type==='pir'?24:17,c.type==='pir'?18:9,c.type==='pir'?'#dce4d9':c.type==='pot'?'#58a3bc':'#434a48');
          else if(c.type==='relay')html+=this.solid(p,-38,-24,52,36,z,z+16,'#226391','#16527a','#428cc0');
        }
        html+=`<g transform="${M(z)}">`;
        for(const pin of L.terminals(c.type)){
          if(pin.active===false)continue;const col=this.colors.get(JSON.stringify([c.id,pin.pin])),pending=same(this.pending,{id:c.id,pin:pin.pin});
          html+=`<g class="lw-pin" data-pin="${E(pin.pin)}"><title>${E(c.name)} · ${E(pin.pin)}</title><circle cx="${pin.x}" cy="${pin.y}" r="${c.type==='breadboard'?3:c.type==='board'?5:6.5}" fill="transparent"/>`;
          if(col||pending)html+=`<circle cx="${pin.x}" cy="${pin.y}" r="3.3" fill="${col||'#96e9c2'}" stroke="#183a32" stroke-width="1.1"/>`;
          html+=`<circle class="lw-pin-ring" cx="${pin.x}" cy="${pin.y}" r="4.3" fill="none" stroke="#a2ffe0" stroke-width="1.4"/></g>`;
        }
        html+='</g></g>';
        const bound=Math.abs(Math.sin(rad(c.rotation||0)))*w/2+Math.abs(Math.cos(rad(c.rotation||0)))*h/2;
        const below=c.type==='board'||c.type==='breadboard';const pos=lamp?.label||this.projectPt(c.x,c.y+(below?bound+20:-bound-16),0);
        const text=c.name||L.defs?.[c.type]?.name||c.type;
        labels.push(`<g class="lw-label" pointer-events="none" transform="translate(${pos.x} ${pos.y}) scale(${clamp(this.s,.62,1.48)})"><text text-anchor="middle" y="0"><tspan class="lw-ref">${E(ref)}</tspan><tspan dx="6">${E(text)}</tspan>${c.type==='resistor'?`<tspan dx="5" class="lw-param">${E(c.props?.resistance||220)} Ω</tspan>`:''}</text></g>`);
      }
      this.svg.innerHTML=html+labels.join('');this.host.querySelector('.lw-ruler i').style.width=`${40*this.s}px`;
    }
    solid(p,x,y,w,h,lo,hi,a,b,top){
      const corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],low=corners.map(v=>p(...v,lo)),high=corners.map(v=>p(...v,hi));
      const poly=(ps,col)=>`<path d="${path(ps)}Z" fill="${col}" stroke="#38413f" stroke-width=".55"/>`;
      return low.map((v,i)=>({i,depth:v.y+low[(i+1)%4].y})).sort((a,b)=>a.depth-b.depth).map(({i})=>{const j=(i+1)%4;return poly([low[i],low[j],high[j],high[i]],i%2?a:b);}).join('')+poly(high,top);
    }
    lens(p,c,z,ref,output){
      const {color,level}=L.ledLight(c.type,c.props,output);
      const bytes=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
      const tint=(gain,white=0)=>`rgb(${bytes.map(v=>Math.round(v*gain*(1-white)+255*white)).join(',')})`;
      const base=p(0,-9,z+5),r=c.type==='rgb'?18:16;
      const sin=Math.sin(this.tilt),ry=r*Math.cos(this.tilt),shoulder=-7*sin;
      // Silhouette of an upright half ellipsoid in orthographic projection.
      const cap=Math.hypot(ry,19*sin),hotY=shoulder-cap*.25;
      const pkg=`M${-r} 0v${shoulder}a${r} ${cap} 0 0 1 ${2*r} 0V0a${r} ${ry} 0 0 1 ${-2*r} 0Z`;
      const leads=L.terminals(c.type).map(pin=>{
        const d=path([p(pin.x,pin.y,z),p(pin.x,4,z),p(pin.x*.72,-9,z+5)]);
        return `<path d="${d}" fill="none" stroke="#828e8d" stroke-width="${3*this.s}" stroke-linejoin="round"/>`;
      }).join('');
      const id=`lw-lamp-${ref}`;
      const defs=`<defs><radialGradient id="${id}" cx="43%" cy="35%" r="74%">
        <stop stop-color="${tint(.65+.35*level,.11+.75*level)}"/><stop offset=".52" stop-color="${tint(.44+.56*level,.025+.08*level)}"/><stop offset="1" stop-color="${tint(.22+.46*level)}"/>
      </radialGradient>${level?`<radialGradient id="${id}-spill"><stop offset=".2" stop-color="${color}" stop-opacity=".64"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`:''}</defs>`;
      const svg=`${leads}<g role="img" aria-label="${E(c.name)}: ${level?`${Math.round(level*100)}% brightness`:'off'}" transform="translate(${base.x} ${base.y}) scale(${this.s})">${defs}
        ${level?`<ellipse cx="0" cy="${hotY}" rx="${r*2.15}" ry="${r*2.05}" fill="url(#${id}-spill)" opacity="${level}" pointer-events="none"/>`:''}
        <ellipse cx="0" cy="1" rx="${r+2}" ry="${ry+1}" fill="${tint(.32+.45*level)}" stroke="${tint(.56+.36*level)}"/>
        <path d="${pkg}" fill="url(#${id})" stroke="${tint(.57+.36*level)}" stroke-width=".8"/>
        <path d="M${-r*.64} ${shoulder-cap*.31}q1 -${cap*.30} ${r*.40} -${cap*.43}" fill="none" stroke="#fff" stroke-opacity="${.3+.32*level}" stroke-width="2.1" stroke-linecap="round"/></g>`;
      return {svg,label:point(base.x,base.y+(shoulder-cap-8)*this.s)};
    }
    dome(p,x,y,z,r,h,col){
      const faces=[];for(let j=0;j<4;j++)for(let i=0;i<16;i++){
        const ring=(i,j)=>{const a=i*Math.PI/8,t=j*Math.PI/8;return p(x+r*Math.cos(t)*Math.cos(a),y+r*Math.cos(t)*Math.sin(a),z+h*Math.sin(t));};
        const ps=[ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1)],a=i*Math.PI/8,t=j*Math.PI/8,light=.66+.25*Math.sin(t)-.17*Math.cos(a)*Math.cos(t);
        const color=[1,3,5].map(k=>clamp(Math.round(parseInt(col.slice(k,k+2),16)*light),0,255)).join(',');
        faces.push({d:ring(i,0).y,svg:`<path d="${path(ps)}Z" fill="rgb(${color})" stroke="rgb(${color})" stroke-width=".5"/>`});
      }return faces.sort((a,b)=>a.d-b.d).map(f=>f.svg).join('');
    }
    at(e){const r=this.host.getBoundingClientRect();return point(e.clientX-r.left,e.clientY-r.top);}
    close(){this.menu.hidden=true;}
    cancel(){this.pending=null;this.replace=null;this.pointer=null;this.close();}
    connect(end){
      if(!this.pending){this.pending=end;this.cb.message?.(`From ${end.pin}: choose a destination terminal`);}
      else if(!same(this.pending,end)){
        const a=this.pending,old=this.replace;
        const duplicate=this.project.wires.some(w=>w.id!==old&&(same(w.a,a)&&same(w.b,end)||same(w.b,a)&&same(w.a,end)));
        if(duplicate)this.cb.message?.('These terminals are already connected.');
        else{this.cancel();if(old)this.cb.action?.('deleteWire',old);this.cb.wire?.(a,end);}
      }else this.cancel();this.draw();
    }
    down(e){
      if(this.menu.contains(e.target)||this.drag)return;
      this.close();this.host.focus({preventScroll:true});if(e.button===2)return;
      const p=this.at(e),id=e.target.closest('[data-id]')?.dataset.id,pin=e.target.closest('[data-pin]')?.dataset.pin,wire=e.target.closest('[data-wire]')?.dataset.wire;
      if(e.button===1||this.activeTool==='pan'||e.shiftKey){this.drag={kind:'pan',p,cx:this.cx,cy:this.cy};}
      else if(id&&pin){this.pointer=p;this.connect({id,pin});return;}
      else if(id){const c=this.comp(id);if(!c)return;this.cb.select?.(id);if(this.activeTool==='wire'){this.cb.message?.('Click a terminal on the component.');return;}
        const press=c.type==='button'&&this.cb.running?.();
        this.drag={kind:press?'press':'move',p,id,x:c.x,y:c.y,ground:this.ground(p),interactive:['button','switch','pir'].includes(c.type)};if(this.drag.interactive)this.cb.interact?.(id,true);
      }else if(wire){this.context(e);return;}
      else if(this.mode==='3d'){this.drag={kind:'orbit',p,angle:this.yaw,tilt:this.tilt};}
      else {this.cb.select?.(null);this.cancel();this.draw();return;}
      this.drag.pointerId=e.pointerId;this.host.setPointerCapture?.(e.pointerId);e.preventDefault();
    }
    motion(e){const p=this.at(e),d=this.drag;if(!d){if(this.pending){this.pointer=p;this.draw();}return;}
      if(d.pointerId!==e.pointerId||d.kind==='press')return;
      if(d.kind==='orbit'){this.yaw=d.angle+(p.x-d.p.x)*.008;this.tilt=clamp(d.tilt+(p.y-d.p.y)*.006,.15,1.25);}
      else if(d.kind==='pan'){this.cx=d.cx;this.cy=d.cy;const a=this.ground(d.p),b=this.ground(p);this.cx+=a.x-b.x;this.cy+=a.y-b.y;}
      else if(Math.hypot(p.x-d.p.x,p.y-d.p.y)>3){const q=this.ground(p);d.pos=point(this.grid(d.x+q.x-d.ground.x),this.grid(d.y+q.y-d.ground.y));}
      this.draw();
    }
    up(e,cancel=false){const d=this.drag;if(!d||(e&&d.pointerId!==e.pointerId))return;this.drag=null;
      if(d.interactive)this.cb.interact?.(d.id,false);
      if(d.kind==='move'&&d.pos&&!cancel)this.cb.move?.(d.id,d.pos.x,d.pos.y);
      this.draw();
    }
    context(e){
      const p=this.at(e),id=e.target.closest('[data-id]')?.dataset.id,w=e.target.closest('[data-wire]')?.dataset.wire;
      if(id)this.cb.select?.(id);this.menuId=id||w||null;
      const actions=id?[['rotate','Rotate 90°'],['duplicate','Duplicate'],['disconnect','Disconnect all wires'],['delete','Delete component']]:w?[['reconnectA','Reconnect first terminal'],['reconnectB','Reconnect second terminal'],['deleteWire','Delete wire']]:[['fit','Fit circuit'],['snap',`Grid snap: ${this.snap?'on':'off'}`]];
      this.menu.innerHTML=actions.map(([key,label])=>`<button type="button" data-act="${key}">${label}</button>`).join('');
      this.menu.hidden=false;this.menu.style.left=`${clamp(p.x,2,Math.max(2,this.w-this.menu.offsetWidth-4))}px`;this.menu.style.top=`${clamp(p.y,2,Math.max(2,this.h-this.menu.offsetHeight-4))}px`;
    }
    key(e){if(e.target.closest('input,textarea'))return;const k=e.key.toLowerCase(),id=this.selected;
      if(k==='escape'){this.cancel();this.draw();}
      else if(k==='f')this.fit();else if(k==='+'||k==='=')this.zoomBy(1.2);else if(k==='-')this.zoomBy(1/1.2);
      else if(id&&k==='r')this.cb.action?.('rotate',id);else if(id&&k==='d')this.cb.action?.('duplicate',id);else if(id&&['delete','backspace'].includes(k))this.cb.action?.('delete',id);
      else if(id&&k.startsWith('arrow')){const c=this.comp(id),n=e.shiftKey?20:5;if(c)this.cb.move?.(id,c.x+(k==='arrowright'?n:k==='arrowleft'?-n:0),c.y+(k==='arrowdown'?n:k==='arrowup'?-n:0));}
      else return;e.preventDefault();e.stopPropagation();
    }
  }
  L.Workspace=Workspace;
})();
