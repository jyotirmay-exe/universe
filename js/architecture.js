/* Orthographic models in plot units. The same geometry drives the city, picking and catalogue. */
(function (root) {
  const FS = root.FS;
  const project = (x, y, z = 0) => [(x - y) * 35, (x + y) * 17.5 - z * 44];
  const mix = (a, b, t) => {
    const channel = (i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0');
    return '#' + channel(1) + channel(3) + channel(5);
  };
  const hash = (n) => { n = Math.imul(n ^ (n >>> 16), 0x21f0aaad); n = Math.imul(n ^ (n >>> 15), 0x735a2d97); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  const box = (x, y, w, h, cut = 0) => cut ? [
    [x + cut, y], [x + w - cut, y], [x + w, y + cut], [x + w, y + h - cut],
    [x + w - cut, y + h], [x + cut, y + h], [x, y + h - cut], [x, y + cut]
  ] : [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const circle = (x, y, rx, ry, n = 20) => Array.from({length: n}, (_, i) => {
    const a = i * Math.PI * 2 / n; return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
  });
  function contains(points, x, y) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function path(ctx, points) {
    ctx.beginPath(); ctx.moveTo(...points[0]); for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  }
  function model(b, light = 1) {
    const d = FS.engine.design(b.design), w = b.w, h = b.h, seed = b.seed | 0;
    const [base, accent, second] = d.pal, cx = w / 2, cy = h / 2;
    const ink = mix(base, '#172940', .55), metal = mix(base, '#a4b7ca', .46);
    const glass = mix(base, '#487899', .59), trim = mix(metal, '#cedee9', .47);
    const neon = mix('#425770', accent, .35 + .65 * light), lamp = mix('#6e7385', '#ffdda2', .2 + .8 * light);
    const faces = [], solids = [], beacons = []; let lx = Infinity, ly = Infinity, hx = -Infinity, hy = -Infinity;
    function add(pts, fill, solid = false, stroke = false, width = 1) {
      faces.push({pts, fill, stroke, width}); if (solid) solids.push(pts);
      for (const [x, y] of pts) { lx = Math.min(lx, x); ly = Math.min(ly, y); hx = Math.max(hx, x); hy = Math.max(hy, y); }
    }
    const top = (ring, z, col, solid) => add(ring.map(([x, y]) => project(x, y, z)), col, solid);
    const line = (coords, col, width) => add(coords.map(([x,y,z]) => project(x,y,z)), col, false, true, width);
    function volume(ring, z, height, paint, glazing = false, roof = null, taper = 1) {
      const mx = ring.reduce((s,p)=>s+p[0],0)/ring.length, my = ring.reduce((s,p)=>s+p[1],0)/ring.length;
      const upper = ring.map(([x,y])=>[mx+(x-mx)*taper,my+(y-my)*taper]);
      for (let i=0; i<ring.length; i++) {
        const j=(i+1)%ring.length, a=ring[i], b=ring[j], A=upper[i], B=upper[j], dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy);
        if (dy-dx < .00001) continue;
        const at = (u,v) => project(a[0]+u*dx+(A[0]-a[0]+u*(B[0]-A[0]-dx))*v, a[1]+u*dy+(A[1]-a[1]+u*(B[1]-A[1]-dy))*v, z+v*height);
        const face = (u,v,U,V,col) => add([at(u,v),at(U,v),at(U,V),at(u,V)],col);
        const tint=(dy/len+1)/2;
        add([at(0,0),at(1,0),at(1,1),at(0,1)], mix(mix(paint,'#080e23',.66),paint,tint), true);
        if (glazing && len > .23 && height > .22) {
          const cols=Math.max(2,Math.round(len*5)), rows=Math.max(1,Math.floor(height*4.5));
          for(let row=0;row<rows;row++) for(let c=0;c<cols;c++) {
            const r=hash(seed+827*c+7919*row+193*i+Math.round(z*913));
            const reflection=.14*Math.max(0,1-Math.abs((c+.5)/cols+row/rows*.27-.61)*5);
            const col=r>.86 ? lamp : r>.69 ? mix(paint,neon,.32+r*.27) : mix(paint,'#b1dbe8',.04+tint*.15+r*.09+reflection);
            face((c+.12)/cols,(row+.23)/rows,(c+.89)/cols,(row+.77)/rows,col);
          }
        }
        face(0,.965,1,1,mix(paint,trim,.40));
      }
      top(upper,z+height,roof || mix(paint,'#c7cddd',.35),true);
    }
    const rect=(x,y,W,H,z,v,col,win=false,cut=0,roof=null) => volume(box(x,y,W,H,cut),z,v,col,win,roof);
    const round=(x,y,rx,ry,z,v,col,taper=1) => volume(circle(x,y,rx,ry),z,v,col,false,null,taper);
    const plate=(x,y,W,H,z,col) => top(box(x,y,W,H),z,col);
    const mast=(x,y,z,H) => { line([[x,y,z],[x,y,z+H]],trim,1.35); line([[x,y,z+H*.87],[x,y,z+H]],lamp,2); beacons.push(project(x,y,z+H)); };
    const podium=.13, z=.38, W=w*.86,H=h*.86,X=w*.07,Y=h*.07, height=.28+d.h*.51;
    rect(.024,.024,w-.048,h-.048,0,podium,metal,false,.055);
    rect(X,Y,W,H,podium,z-podium,ink,true,.06);
    if(['block','capsule','arcology'].includes(d.style)) {
      const tiers=d.style==='arcology'?4:d.key==='skyflats'?3:2, v=height/tiers;
      for(let i=0;i<tiers;i++) {
        const f=i*.105, x=X+W*f,y=Y+H*f,W1=W*(1-f-.025*i),H1=H*(1-f-.025*i),Z=z+i*v;
        rect(x,y,W1,H1,Z,v, i%2?glass:metal,true,.055);
        rect(x-.025,y-.025,W1+.05,H1+.05,Z+v-.08,.085,trim,false,.05);
        plate(x+.045,y+H1-.14,W1*.69,.09,Z+v+.01,d.style==='arcology'?'#477e72':neon);
      }
      const Z=z+height; rect(cx-.15,cy-.12,.32,.25,Z,.15,ink);
      for(let i=0;i<4;i++) plate(cx-.125+i*.073,cy-.11,.034,.20,Z+.152,metal);
      mast(cx+.14,cy-.08,Z+.15,.39);
      const y=Y+H+.022;
      add([[X+W*.72,y,z+.08],[X+W*.91,y,z+.08],[X+W*.91,y,z+height*.56],[X+W*.72,y,z+height*.56]].map(p=>project(...p)),neon);
      for(let i=0;i<3;i++) line([[X+W*.76,y+.004,z+.15+i*.12],[X+W*.865,y+.004,z+.15+i*.12]],ink,1.6);
    } else if (['tower','spire','cathedral','elevator'].includes(d.style)) {
      const tall=height*(d.style==='spire'?1.46:1.16);
      const tower=(x,y,tw,th,Z,ht,pointed) => {
        const ring=box(x,y,tw,th,Math.min(tw,th)*.18);
        volume(ring,Z,ht,glass,true,null,pointed?.72:.90);
        for(const k of [2,3,4,5]) {
          const [a,b]=ring[k], ratio=pointed?.72:.9;
          line([[a,b,Z+.05],[x+tw/2+(a-x-tw/2)*ratio,y+th/2+(b-y-th/2)*ratio,Z+ht]],neon,1.3);
        }
        const crown=box(x+tw*.23,y+th*.23,tw*.54,th*.54,tw*.07);
        volume(crown,Z+ht,ht*(pointed?.27:.11),metal,false,pointed?neon:trim,pointed?.055:.85);
        if(!pointed){
          const X=x+tw*.5,Y=y+th*.5,R=Math.min(tw,th)*.15,deck=Z+ht*1.11+.003;
          top(circle(X,Y,R,R),deck,ink);line([...circle(X,Y,R*.86,R*.86),[X+R*.86,Y]].map(([u,v])=>[u,v,deck]),lamp,.8);
          for(const f of [-.25,.25])line([[X+R*f,Y-R*.4,deck],[X+R*f,Y+R*.4,deck]],trim,.9);
          line([[X-R*.25,Y,deck],[X+R*.25,Y,deck]],trim,.9);
        }
        mast(x+tw*.5,y+th*.5,Z+ht*(pointed?1.27:1.11),.30);
      };
      if(d.style==='cathedral') { tower(X,Y,W*.49,H*.48,z,tall,true); tower(cx,Y+H*.34,W*.42,H*.56,z,tall*.60,true); tower(X,cy,W*.41,H*.48,z,tall*.48,true); }
      else if(d.style==='elevator') {
        round(cx,cy,W*.46,H*.46,z,.42,metal); tower(cx-W*.16,cy-H*.16,W*.32,H*.32,z+.42,tall,false);
        for(const f of [.28,.68,.94]) round(cx,cy,W*.23,H*.23,z+.42+tall*f,.10,neon);
      } else {
        rect(X,Y,W,H,z,tall*.22,metal,true,.11);
        tower(X+W*.12,Y+H*.12,W*.76,H*.76,z+tall*.22,tall*.78,d.style==='spire');
      }
    } else if(['arcade','mall','transit','club'].includes(d.style)) {
      const v=d.style==='mall'?.92:d.style==='club'?.70:.47, Z=z+v;
      rect(X,Y,W,H,z,v,glass,true,.06);
      if(d.style==='transit'||d.style==='mall') {
        for(let i=0;i<6;i++) rect(X+W*(.025+i*.16),Y+H*.07,W*.15,H*.85,Z,.13,i%2?glass:metal,false,.025);
      } else {
        rect(X+.035,Y+.035,W*.66,H*.65,Z,.13,ink,false,.028);
        round(X+W*.24,Y+H*.31,W*.12,H*.16,Z+.13,.045,metal);
      }
      for(let i=0;i<6;i++) rect(X+i*W/6,Y+H*.79,W/6,H*.29,Z-.18,.075,i%2?trim:neon);
      if(d.style==='arcade'||d.style==='club'){
        const sx=X+W*.15, sy=Y+H*.69, sw=W*.61;
        rect(sx,sy,sw,.085,Z+.03,.22,ink);
        for(let i=0;i<4;i++){const u=sx+sw*(.09+i*.22);line([[u,sy+.087,Z+.09],[u,sy+.087,Z+.20],[u+sw*.11,sy+.087,Z+.20],[u+sw*.07,sy+.087,Z+.14]],i%2?lamp:neon,1.3);}
      }
      if(d.style==='club') { round(cx,cy,W*.26,H*.26,Z+.14,.12,neon); mast(cx,cy,Z+.26,.5); }
    } else if (d.style==='gate') {
      for(const f of [.17,.72]) rect(X+W*f,Y+H*.38,W*.105,H*.22,z,height*.73,neon);
      rect(X+W*.045,Y+H*.31,W*.91,H*.32,z+height*.69,height*.14,ink,false,.09);
      rect(X,Y+H*.28,W,H*.38,z+height*.83,.10,lamp,false,.12);
      for(const f of [.26,.63]) round(X+W*f,cy,.10,.10,z+height*.51,.32,neon);
    } else if (d.style==='colosseum'||d.style==='singularity'||d.style==='lab') {
      round(cx,cy,W*.49,H*.49,z,height*.39,glass,.87);
      const Z=z+height*.39;
      if(d.style==='lab') {
        let radius=.40;
        for(let i=1;i<=5;i++) { const next=.4*Math.cos(i*Math.PI/10); round(cx,cy,W*radius,H*radius,Z+(i-1)*.12,.12,mix(glass,neon,i*.12),Math.max(.018,next/radius)); radius=next; }
      } else if(d.style==='colosseum') {
        top(circle(cx,cy,W*.37,H*.37),Z+.007,neon,true); top(circle(cx,cy,W*.33,H*.33),Z+.015,ink,true); top(circle(cx,cy,W*.22,H*.22),Z+.021,second,true);
        for(let i=0;i<12;i++){const a=i*Math.PI/6; mast(cx+Math.cos(a)*W*.40,cy+Math.sin(a)*H*.40,Z,.20);}
      } else {
        for(let i=0;i<3;i++) { const a=i*2.094; rect(cx+W*.33*Math.cos(a)-.08,cy+H*.33*Math.sin(a)-.08,.16,.16,Z,.72,metal); }
        const orb=project(cx,cy,Z+1.12);
        const oval=(rx,ry,tilt,col) => add(circle(0,0,rx,ry,38).map(([x,y])=>[orb[0]+x*Math.cos(tilt)-y*Math.sin(tilt),orb[1]+x*Math.sin(tilt)+y*Math.cos(tilt)]),col,true);
        oval(W*17,W*6,-.32,lamp); oval(W*10,W*10,0,neon); oval(W*8.4,W*8.4,0,'#100e23');
      }
    } else {
      const count=d.style==='array'?3:2;
      for(let i=0;i<count;i++){
        const x=X+W*((i+.5)/count), y=cy+(i%2?.08:-.08)*H, r=Math.min(W/count,H)*.39;
        const v=d.style==='plant'?1.08:d.style==='array'?.72:.41;
        round(x,y,r,r,z,v,metal,.72);
        round(x,y,r*.72,r*.72,z+v,.13,neon,d.style==='array'?1.55:1.12);
        top(circle(x,y,r*.56,r*.56),z+v+.14,ink,true); if(d.style==='array') mast(x,y,z+v+.14,.31);
      }
    }
    if(b.rarity!=='common' && FS.engine.RARITY[b.rarity]) line([[.1,h-.04,podium],[w-.08,h-.04,podium],[w-.04,h-.1,podium]],FS.engine.RARITY[b.rarity].color,2);
    return {faces, solids, beacons, bounds:[lx-3,ly-3,hx+3,hy+3]};
  }
  const cache=new Map();
  function sprite(b, light, density=2) {
    const seed=density===1?0:b.seed,band=Math.round(light*3)/3, key=[b.design,b.w,b.h,seed,b.rarity,band,density].join(':');
    if(cache.has(key)) return cache.get(key);
    const m=model({...b,seed},band), [x,y,r,d]=m.bounds, canvas=document.createElement('canvas');
    canvas.width=Math.ceil((r-x)*density); canvas.height=Math.ceil((d-y)*density);
    const ctx=canvas.getContext('2d'); ctx.setTransform(density,0,0,density,-x*density,-y*density);
    ctx.lineJoin='round';
    for(const f of m.faces){path(ctx,f.pts); if(f.stroke){ctx.strokeStyle=f.fill;ctx.lineWidth=f.width;ctx.stroke();}else{ctx.closePath();ctx.fillStyle=f.fill;ctx.fill();}}
    const result={canvas,solids:m.solids,beacons:m.beacons,bounds:m.bounds};
    if(cache.size>=128) cache.delete(cache.keys().next().value); cache.set(key,result); return result;
  }
  function drawPreview(canvas,design,rarity,size=120) {
    const d=FS.engine.design(design); if(!d)return;
    const [w,h]=d.fp[0], s=sprite({design,rarity,w,h,seed:4242},1), [x,y,r,b]=s.bounds;
    const dpr=Math.min(2,root.devicePixelRatio||1); canvas.width=canvas.height=Math.round(size*dpr); canvas.style.width=canvas.style.height=size+'px';
    const ctx=canvas.getContext('2d'), scale=Math.min(size*.82/(r-x),size*.83/(b-y));
    ctx.scale(dpr,dpr); const g=ctx.createLinearGradient(0,0,0,size);g.addColorStop(0,'#1b243c');g.addColorStop(1,'#0b1528');ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
    ctx.drawImage(s.canvas,(size-(r-x)*scale)/2,(size-(b-y)*scale)/2,(r-x)*scale,(b-y)*scale);
  }
  FS.architecture={project,box,circle,mix,hash,path,contains,model,sprite};
  FS.drawPreview=drawPreview;
})(typeof window!=='undefined'?window:globalThis);
