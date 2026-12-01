(function (root) {
  const FS=root.FS, L=FS.engine.layout, P=L.PITCH, A=FS.architecture, H=FS.harbor;
  const {project:p,box,contains,sprite,hash}=A, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const waterfront=[
    ['kairo',1,1,3,3],['prism',4,1,2,2],['helix',1,4,2,2],['capsule',1,6,2,1],
    ['bazaar',4,4,3,2],['noodle',4,6,1,1],['substation',6,2,1,1]
  ].map(([design,x,y,w,h],i)=>{
    const d=FS.engine.design(design);
    return {design,x,y,w,h,seed:781+i*713,id:'model-'+design,rarity:d.rar,name:d.name,category:d.cat,sample:true};
  });
  // When footprints are separated on one axis, their shared visible edges decide depth.
  function depth(a,b) {
    const ab=a.x+a.w<=b.x || a.y+a.h<=b.y, ba=b.x+b.w<=a.x || b.y+b.h<=a.y;
    if(ab!==ba)return ab?-1:1;
    return (a.x+a.y+(a.w+a.h)*.5)-(b.x+b.y+(b.w+b.h)*.5);
  }
  class CityView {
    constructor(canvas,options={}) {
      this.c=canvas;this.ctx=canvas.getContext('2d');this.o={interactive:true,maxFit:2.1,...options};
      this.cam={x:0,y:0,z:1};this.goal={...this.cam};this.hits=[];this.ptrs=new Map();this.dirty=true;
      this.motion=root.matchMedia('(prefers-reduced-motion: reduce)');
      this.loop=this.loop.bind(this);this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(canvas.parentElement);
      this.visible=true;this.io=new IntersectionObserver(([entry])=>{this.visible=entry.isIntersecting;this.dirty=true;});this.io.observe(canvas);
      if(this.o.interactive)this.bind();this.resize();
    }
    st(){return FS.store.state;}
    setShowcase(value){this.showcase=value;this.g=null;this.landKey=null;this.hits=[];this.select(null);this.fit(true);}
    anim(){return this.st().settings.ambience.animations&&!this.motion.matches;}
    start(){if(!this.running){this.running=true;this.raf=requestAnimationFrame(this.loop);}}
    stop(){this.running=false;cancelAnimationFrame(this.raf);}
    destroy(){this.stop();this.io.disconnect();this.ro.disconnect();}
    resize(){
      const {width,height}=this.c.parentElement.getBoundingClientRect(), dpr=Math.min(2,root.devicePixelRatio||1);
      const w=Math.max(1,Math.round(width)),h=Math.max(1,Math.round(height));
      if(this.W===w&&this.H===h&&this.dpr===dpr)return;
      this.W=w;this.H=h;this.dpr=dpr;this.c.width=w*dpr;this.c.height=h*dpr;
      this.fit(true);
    }
    geo(){
      const state=this.showcase?{city:{unlocked:1}}:this.st(),n=state.city.unlocked;
      if(this.g?.n===n)return this.g;
      const b=L.cityBounds(state),x=b.minBx*P,y=b.minBy*P,w=(b.maxBx-b.minBx+1)*P+1,h=(b.maxBy-b.minBy+1)*P+1;
      return this.g={n,x,y,w,h,blocks:L.SPIRAL.slice(0,n)};
    }
    anchor(){return this.H*(this.o.interactive?.57:.55);}
    fit(snap=false){
      const g=this.geo(), [cx,cy]=p(g.x+g.w/2,g.y+g.h/2);
      const z=clamp(Math.min(this.W*.86/((g.w+g.h+.9)*35),this.H*.72/((g.w+g.h)*17.5+128)),.05,this.o.maxFit);
      this.aim({x:cx+12,y:cy-24,z},snap);
    }
    aim(goal,snap){this.goal=goal;if(snap||!this.anim())this.cam={...goal};this.dirty=true;}
    focusBlock(i){const xy=L.SPIRAL[i];if(!xy)return;const [x,y]=p(xy[0]*P+4,xy[1]*P+4,.48);this.aim({x,y,z:clamp(Math.min(this.W/470,this.H/285),.35,2.4)});}
    zoomBy(f,sx=this.W/2,sy=this.anchor()){
      const a=this.goal,z=clamp(a.z*f,.05,4);
      this.aim({z,x:a.x+(sx-this.W/2)*(1/a.z-1/z),y:a.y+(sy-this.anchor())*(1/a.z-1/z)});
    }
    select(b){this.selected=b?.id||null;this.dirty=true;if(this.o.onSelect)this.o.onSelect(b||null);}
    construct(b,done){
      this.cons={b,start:performance.now(),done,duration:this.anim()?2400:0};
      const [x,y]=p(b.x+b.w/2,b.y+b.h/2,FS.engine.design(b.design).h*.24);
      this.aim({x,y,z:Math.min(2.4,this.W/175,this.H/240)});
    }
    bind(){
      const c=this.c;c.style.touchAction='none';c.style.cursor='grab';
      c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);this.ptrs.set(e.pointerId,[e.offsetX,e.offsetY]);this.travel=this.ptrs.size===1?0:100;});
      c.addEventListener('pointermove',e=>{
        const old=this.ptrs.get(e.pointerId),x=e.offsetX,y=e.offsetY;
        if(!old){c.style.cursor=this.hit(x,y)?'pointer':'grab';return;}
        const other=[...this.ptrs.entries()].find(([id])=>id!==e.pointerId)?.[1];
        if(other){const a=Math.hypot(old[0]-other[0],old[1]-other[1]),b=Math.hypot(x-other[0],y-other[1]);if(a&&b)this.zoomBy(b/a,(x+other[0])/2,(y+other[1])/2);this.travel=100;}
        else{const dx=x-old[0],dy=y-old[1];this.travel+=Math.abs(dx)+Math.abs(dy);this.aim({z:this.cam.z,x:this.cam.x-dx/this.cam.z,y:this.cam.y-dy/this.cam.z},true);c.style.cursor='grabbing';}
        this.ptrs.set(e.pointerId,[x,y]);
      });
      const release=e=>{if(!this.ptrs.has(e.pointerId))return;const tap=this.ptrs.size===1&&this.travel<6&&e.type==='pointerup';this.ptrs.delete(e.pointerId);if(tap)this.select(this.hit(e.offsetX,e.offsetY));c.style.cursor='grab';};
      for(const type of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(type,release);
      c.addEventListener('wheel',e=>{e.preventDefault();this.zoomBy(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY);},{passive:false});
    }
    hit(sx,sy){
      const x=(sx-this.W/2)/this.cam.z+this.cam.x,y=(sy-this.anchor())/this.cam.z+this.cam.y;
      for(let i=this.hits.length-1;i>=0;i--){
        const h=this.hits[i],px=x-h.x,py=y-h.y,[l,t,r,b]=h.sprite.bounds;
        if(px>=l&&px<=r&&py>=t&&py<=b&&h.sprite.solids.some(poly=>contains(poly,px,py)))return h.b;
      }
      return null;
    }
    transform(c){
      const {x,y,z}=this.cam,d=this.dpr;
      c.setTransform(z*d,0,0,z*d,(this.W/2-x*z)*d,(this.anchor()-y*z)*d);
    }
    terrain(g){
      const k=[this.W,this.H,this.dpr,this.cam.x,this.cam.y,this.cam.z,g.n].join(':');
      if(this.landKey!==k){
        if(!this.land)this.land=document.createElement('canvas');
        if(this.land.width!==this.c.width||this.land.height!==this.c.height){this.land.width=this.c.width;this.land.height=this.c.height;}
        const c=this.land.getContext('2d');c.resetTransform();c.clearRect(0,0,this.land.width,this.land.height);this.transform(c);H.ground(c,g,P,this.cam.z);this.landKey=k;
      }
      return this.land;
    }
    onScreen(x,y,w,h){
      const [X,Y]=p(x,y),z=this.cam.z,sx=(X-this.cam.x)*z+this.W/2,sy=(Y-this.cam.y)*z+this.anchor();
      return sx+w*35*z>=0&&sx-h*35*z<=this.W&&sy+(w+h)*17.5*z>=-40&&sy-245*z<=this.H;
    }
    scenery(g,buildings){
      if(this.props?.count===buildings.length&&this.props.ref===buildings&&this.props.n===g.n)return this.props.items;
      const occupied=new Set(buildings.flatMap(b=>L.cellsOf(b))),items=[];
      g.blocks.forEach(([bx,by],i)=>{
        for(const [a,b,type] of [[2,4,0],[4,2,1],[1,5,2],[5,4,3],[3,5,1]]) {
          const x=bx*P+1+a,y=by*P+1+b;
          if(!occupied.has(`${x},${y}`))items.push({x,y,w:1,h:1,kind:'garden',type:type+i%2});
        }
      });
      this.props={items,count:buildings.length,ref:buildings,n:g.n};return items;
    }
    traffic(g,t,out){
      g.blocks.slice(0,25).forEach(([bx,by],i)=>{
        for(let j=0;j<4;j++){
          const u=((hash(i*253+j*83+11)*4*P+t*(.00085+j*.00008))%(P*4)),leg=Math.floor(u/P),v=u%P;
          const x=bx*P+.5+[v,P+.18,P-v,-.18][leg],y=by*P+.5+[-.18,v,P+.18,P-v][leg];
          out.push({kind:'car',x,y,w:leg%2?.13:.32,h:leg%2?.32:.13,col:['#f3bd83','#92d8e1','#d18cae','#b3c2d7'][j],leg});
        }
      });
    }
    asset(c,b,light,now){
      const m=sprite(b,light,this.cam.z>1.8?3:this.cam.z<.48?1:2),[l,t,r,bt]=m.bounds,[x,y]=p(b.x,b.y);
      const constructing=this.cons?.b.id===b.id, elapsed=constructing?(this.cons.duration?clamp((now-this.cons.start)/this.cons.duration,0,1):1):1;
      if(this.selected===b.id||constructing){
        const outline=box(b.x+.015,b.y+.015,b.w-.03,b.h-.03);
        H.flat(c,outline,.085,'rgba(100,246,233,.55)');H.line(c,[...outline,outline[0]].map(([X,Y])=>[X,Y,.09]),'#a4fff3',2);
      }
      const rise=clamp((elapsed-.12)/.73,0,1), roof=t+(bt-t)*(1-rise);
      c.save();if(rise<1){c.beginPath();c.rect(x+l,y+roof,r-l,bt-roof);c.clip();}
      c.drawImage(m.canvas,x+l,y+t,r-l,bt-t);c.restore();
      if(rise===1&&light>.3&&this.cam.z>.55&&this.anim()){
        const pulse=(1+Math.cos(now*.002+b.seed))*.5;
        if(pulse>.70)for(const [u,v] of m.beacons){c.beginPath();c.arc(x+u,y+v,1.8,0,Math.PI*2);c.fillStyle=`rgba(255,195,172,${(pulse-.70)*3})`;c.fill();}
      }
      if(constructing&&rise>0&&rise<1){c.fillStyle='#b8fff5';c.fillRect(x+l,y+roof,r-l,1.3);}
      if(elapsed>=.85)this.hits.push({b,sprite:m,x,y});
    }
    atmosphere(c,t,weather,fly){
      if(fly){
        const phase=(t/19000+.29)%1,X=phase*(this.W+120)-60,Y=this.H*(.22+phase*.10);
        c.strokeStyle='rgba(152,226,242,.5)';c.lineWidth=1;c.beginPath();c.moveTo(X-25,Y-1.6);c.lineTo(X,Y);c.stroke();
        c.fillStyle='#d2e8eb';c.fillRect(X,Y-1,8,2);c.fillStyle='#ebad95';c.fillRect(X+1,Y-2.5,3,1.5);
      }
      if(weather==='fog'||weather==='storm'){
        const f=c.createLinearGradient(0,this.H*.23,0,this.H);f.addColorStop(0,'rgba(189,192,218,.18)');f.addColorStop(.7,'rgba(150,181,198,.04)');c.fillStyle=f;c.fillRect(0,0,this.W,this.H);
      }
      if(weather==='rain'||weather==='storm'){c.beginPath();for(let i=0;i<85;i++){
        const phase=(hash(i+753)+t*.00051)%1,x=hash(i+277)*(this.W+80)-phase*65,y=phase*(this.H+15)-15;c.moveTo(x,y);c.lineTo(x-2,y+9);
      }c.strokeStyle='rgba(199,226,250,.35)';c.lineWidth=1;c.stroke();}
      if(weather==='storm'&&t>0&&t%13700<150){c.fillStyle=`rgba(222,231,255,${.18*(1-t%13700/150)})`;c.fillRect(0,0,this.W,this.H);}
    }
    draw(now){
      const c=this.ctx,s=this.st(),opt=s.settings.ambience,g=this.geo(),anim=this.anim(),t=anim?now:0;
      const {night,warm}=H.lighting(opt.daynight,t),n=Math.round(night*8)/8,warmth=Math.round(warm*8)/8;
      const k=[this.W,this.H,n,warmth,this.dpr].join(':');
      if(this.skyKey!==k){this.sky=H.backdrop(this.W,this.H,n,warmth,this.dpr);this.skyKey=k;}
      c.resetTransform();c.drawImage(this.sky,0,0);c.drawImage(this.terrain(g),0,0);this.transform(c);
      const buildings=this.showcase?waterfront:s.buildings;
      const items=this.scenery(g,buildings).concat(buildings).filter(b=>this.onScreen(b.x,b.y,b.w,b.h));
      if(opt.traffic)this.traffic(g,t,items);
      // The line runs beyond the rear seawall, behind the earned architecture.
      H.bridge(c,g,t,opt.traffic);
      for(const b of items)if(b.design)H.flat(c,box(b.x+.17,b.y+.11,b.w-.03,b.h-.06),.078,'rgba(21,31,53,.28)');
      this.hits=[];items.sort(depth);
      for(const b of items){
        if(b.kind==='garden')H.garden(c,b.x,b.y,b.type);
        else if(b.kind==='car'){
          H.slab(c,b.x,b.y,b.w,b.h,.02,.08,b.col,'#54697a','#384655');
          H.flat(c,box(b.x+b.w*.23,b.y+b.h*.23,b.w*.46,b.h*.48),.102,'#344e64');
        }else this.asset(c,b,opt.lights?.57+.43*night:.04,now);
      }
      c.setTransform(this.dpr,0,0,this.dpr,0,0);this.atmosphere(c,t,opt.weather,opt.flying);
      if(this.cons&&(!this.cons.duration||now>=this.cons.start+this.cons.duration)){const job=this.cons;this.cons=null;if(job.done)job.done(job.b);}
    }
    loop(now){
      if(!this.running)return;this.raf=requestAnimationFrame(this.loop);if(document.hidden||!this.visible)return;
      const anim=this.anim(),changed=this.lastMotion!==anim;
      if(!changed&&!this.dirty&&!this.cons&&(!anim||now-(this.last||0)<33))return;
      this.lastMotion=anim;const dt=Math.min(.12,(now-(this.last||now-17))/1000);this.last=now;
      for(const k of ['x','y','z']){const d=this.goal[k]-this.cam[k];this.cam[k]=!anim||Math.abs(d)<.001?this.goal[k]:this.cam[k]+d*(1-Math.exp(-9*dt));}
      this.draw(now);this.dirty=false;
    }
  }
  FS.CityView=CityView;
})(typeof window!=='undefined'?window:globalThis);
