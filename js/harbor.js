/* Harbour scenery is civic infrastructure, never part of the player's building inventory. */
(function (root) {
  const {project:p, box, circle, path, mix, hash}=root.FS.architecture;
  function flat(c,ring,z,col) { path(c,ring.map(([x,y])=>p(x,y,z)));c.closePath();c.fillStyle=col;c.fill(); }
  function line(c,coords,col,width=1) {path(c,coords.map(a=>p(...a)));c.strokeStyle=col;c.lineWidth=width;c.stroke();}
  function slab(c,x,y,w,h,z,v,roof,left,right) {
    const r=box(x,y,w,h),bottom=r.map(a=>p(...a,z)),top=r.map(a=>p(...a,z+v));
    for(const [a,b,col] of [[2,3,left],[1,2,right]]){path(c,[bottom[a],bottom[b],top[b],top[a]]);c.closePath();c.fillStyle=col;c.fill();}
    path(c,top);c.closePath();c.fillStyle=roof;c.fill();
  }
  function lighting(mode,t) {
    const date=new Date(), hour=mode==='sim'?t/10000%24:date.getHours()+date.getMinutes()/60;
    const sun=mode==='day'?1:mode==='night'?-1:mode==='dusk'?0:Math.sin((hour-6)*Math.PI/12);
    return {night:Math.min(1,Math.max(0,.5-sun)),warm:1-Math.min(1,Math.abs(sun)*1.8)};
  }
  function backdrop(w,h,n,warm,dpr) {
    const cv=document.createElement('canvas');cv.width=Math.ceil(w*dpr);cv.height=Math.ceil(h*dpr);
    const c=cv.getContext('2d');c.scale(dpr,dpr);
    const hz=h*.355, edge=mix(mix('#c9aeb6','#52416c',n),'#f4a38d',warm*.68);
    const sky=c.createLinearGradient(0,0,0,hz);sky.addColorStop(0,mix('#273e60','#10152e',n));sky.addColorStop(.68,mix('#8e89ae','#35385b',n));sky.addColorStop(1,edge);c.fillStyle=sky;c.fillRect(0,0,w,hz+1);
    for(let i=0;i<100;i++){c.fillStyle=`rgba(215,232,255,${.06+n*.42})`;c.fillRect(hash(i+99)*w,hash(i+719)*hz,.7+hash(i+479),1);}
    const mx=w*.76,my=hz*.49,mr=Math.min(w*.066,h*.067);
    const aura=c.createRadialGradient(mx,my,0,mx,my,mr*3.7);aura.addColorStop(0,'rgba(255,215,179,.32)');aura.addColorStop(1,'rgba(255,201,187,0)');c.fillStyle=aura;c.fillRect(mx-mr*4,my-mr*4,mr*8,mr*8);
    c.beginPath();c.arc(mx,my,mr,0,Math.PI*2);c.fillStyle=mix('#ffe4ca','#d6d4eb',n);c.fill();
    c.save();c.clip();for(let i=0;i<5;i++){c.fillStyle='rgba(113,119,164,.20)';c.fillRect(mx-mr,my+mr*(.2+i*.15),mr*2,1+i*.36);}c.restore();
    for(let layer=0;layer<3;layer++){
      const step=Math.max(9,w/(45-layer*8)), color=mix(edge,mix('#273c58','#151d3a',n),.3+layer*.22);
      for(let j=-1;j*step<w;j++){
        const k=(j+5)*97+layer*293, x=j*step, bw=step*(.80+.42*hash(k)), hill=.54+.5*Math.pow(Math.sin(j*.19+layer),2);
        const bh=hz*(.09+.35*hash(k+4))*hill*(.66+layer*.18), y=hz-bh;
        c.fillStyle=color;c.fillRect(x,y,bw,bh+1);c.fillRect(x+bw*.16,y-bh*.14,bw*.68,bh*.17);
        if(hash(k+7)>.66){c.fillRect(x+bw*.42,y-bh*.34,bw*.18,bh*.22);c.fillRect(x+bw*.49,y-bh*.53,1,bh*.23);}
        if(layer===2){for(let a=2;a<bw-2;a+=4)for(let b=3;b<bh;b+=6)if(hash(k+51*a+b)>.72){c.fillStyle=hash(k+a)>.6?'rgba(234,186,164,.62)':'rgba(139,192,218,.48)';c.fillRect(x+a,y+b,1.4,1.6);}}
      }
    }
    const sea=c.createLinearGradient(0,hz,0,h);sea.addColorStop(0,mix('#50687d','#32354e',n));sea.addColorStop(.28,mix('#29495e','#1a2c43',n));sea.addColorStop(1,mix('#102a3a','#0d192e',n));c.fillStyle=sea;c.fillRect(0,hz,w,h-hz);
    for(let i=0;i<1200;i++){
      const f=hash(i+4321)**1.65,x=hash(i+2309)*w,y=hz+f*(h-hz),refl=Math.abs(x-mx)<mr*(.22+f*2.7)*hash(i+118);
      c.fillStyle=refl?`rgba(255,204,182,${.18*(1-f)+.04})`:`rgba(147,201,219,${.04+hash(i+51)*.12})`;
      c.fillRect(x,y,1+hash(i+90)*(4+f*24),.4+f*.9);
    }
    return cv;
  }
  function pavement(c,bx,by,P,idx,detail) {
    const x=bx*P+1,y=by*P+1,s=P-1;
    slab(c,x-.065,y-.065,s+.13,s+.13,0,.065,'#8192a3','#465b73','#43556e');
    flat(c,box(x,y,s,s),.068,idx%2?'#576d80':'#61778a');
    for(let i=0;i<s;i++)for(let j=0;j<s;j++){
      flat(c,box(x+i+.034,y+j+.034,.932,.932),.07,mix('#516779','#788898',hash(i*812+j*19+idx)*.76));
      if(detail){for(const [a,b] of [[.12,.12],[.82,.82]])flat(c,box(x+i+a,y+j+b,.055,.055),.073,'#9babb0');}
    }
    for(let i=0;i<s;i++){
      flat(c,box(x+i+.25,y-.052,.48,.034),.07,'#b4d7d2');
      flat(c,box(x+s+.022,y+i+.22,.028,.54),.07,'#d7c6a9');
    }
  }
  function ground(c,g,P,z) {
    const {x,y,w,h}=g;
    slab(c,x,y,w,h,-.62,.62,'#344457','#263950','#35485d');
    for(let i=0;i<w;i++){
      slab(c,x+i+.18,y+h-.035,.13,.09,-.59,.48,'#667180','#39485a','#44576a');
      line(c,[[x+i+.42,y+h,-.14],[x+i+.75,y+h,-.14]],i%3?'#7b8490':'#ffb77a',1.8);
    }
    for(let j=0;j<h;j++){slab(c,x+w-.04,y+j+.19,.10,.12,-.57,.45,'#667180','#334357','#40596b');line(c,[[x+w,y+j+.42,-.14],[x+w,y+j+.75,-.14]],'#8dafb6',1.8);}
    for(let j=y;j<y+h;j+=P)for(let i=x;i<x+w;i++) {
      if((i-x)%P===0)continue;
      flat(c,box(i+.18,j+.49,.55,.027),.005,'#d5bb89');
      if(z>.40 && ((i-x)%P===1||(i-x)%P===P-1))for(let k=0;k<5;k++)flat(c,box(i+((i-x)%P===1?.06:.79),j+.14+k*.15,.12,.068),.01,'#a8b8bf');
    }
    for(let i=x;i<x+w;i+=P)for(let j=y;j<y+h;j++) {
      if((j-y)%P===0)continue;
      flat(c,box(i+.49,j+.18,.027,.55),.005,'#d5bb89');
      if(z>.40 && ((j-y)%P===1||(j-y)%P===P-1))for(let k=0;k<5;k++)flat(c,box(i+.14+k*.15,j+((j-y)%P===1?.06:.79),.068,.12),.01,'#a8b8bf');
    }
    g.blocks.forEach(([bx,by],i)=>pavement(c,bx,by,P,i,z>.42));
  }
  function garden(c,x,y,type) {
    if(type===0){
      slab(c,x+.09,y+.09,.81,.81,.075,.09,'#8796a7','#586c80','#5e7184');flat(c,circle(x+.50,y+.50,.34,.34),.169,'#4ba7ad');
      flat(c,circle(x+.50,y+.50,.26,.26),.17,'#6795a4');line(c,[[x+.5,y+.5,.18],[x+.5,y+.5,.64]],'#a7f2ee',2);
    }else{
      slab(c,x+.09,y+.14,.80,.52,.074,.115,'#869ba7','#566778','#435970');
      flat(c,box(x+.14,y+.19,.70,.41),.19,'#405f65');
      for(let k=0;k<3;k++){
        const X=x+.27+k*.21,Y=y+.39,H=.30+hash(k+type)*.21;
        slab(c,X-.025,Y-.025,.05,.05,.19,.12,'#666058','#59555a','#4d545e');
        const ring=circle(X,Y,.13,.14,7), tip=p(X-.03,Y-.025,.23+H);
        for(let i=0;i<7;i++){const j=(i+1)%7;path(c,[p(...ring[i],.28+H*.28),p(...ring[j],.28+H*.28),tip]);c.closePath();c.fillStyle=['#5f9388','#6fa193','#76ae9e','#60958b','#4a7778','#447270','#538b80'][i];c.fill();}
      }
      slab(c,x+.2,y+.77,.60,.115,.10,.07,'#c29d82','#7c7170','#8c776d');
    }
  }
  function bridge(c,g,t,traffic) {
    const x=g.x+.1,y=g.y-.85,len=g.w-.20;
    for(let i=.55;i<len;i+=2.45)slab(c,x+i,y+.15,.18,.22,-.65,1.38,'#9ba4b4','#566579','#40566d');
    slab(c,x,y,len,.57,.65,.16,'#aab5c2','#575e76','#708297');
    for(const f of [.12,.42])line(c,[[x,y+f,.83],[x+len,y+f,.83]],'#39485f',1.6);
    for(let s=0;s<len;s+=7) {
      const end=Math.min(len-s,7), start=x+s;
      if(end<2)continue;
      for(const f of [.24,.76]) {
        const X=start+f*end,Z=2.27;
        slab(c,X-.045,y+.01,.09,.10,.8,Z-.8,'#e5c4b8','#b7878f','#877692');
        slab(c,X-.045,y+.47,.09,.10,.8,Z-.8,'#ead2bd','#bf9697','#89798e');
        line(c,[[X,y+.02,Z],[X,y+.55,Z]],'#f6d5bd',2);
        for(let k=1;k<=4;k++)for(const dir of [-1,1])line(c,[[X,y+.50,Z-.08*k],[X+dir*k*end*.055,y+.50,.85]],'#d3bec1',.9);
      }
    }
    if(traffic){
      const track=Math.max(.1,len-2.02), shift=(1-Math.cos(t/4200))*.5*track;
      for(let i=0;i<3;i++){const X=x+shift+i*.63;slab(c,X,y+.14,.59,.27,.85,.23,'#d3d9db','#79b6cb','#a1b3c5');slab(c,X+.035,y+.403,.49,.012,.94,.085,'#3a6680','#23475e','#3d6175');}
    }
  }
  root.FS.harbor={flat,line,slab,lighting,backdrop,ground,garden,bridge};
})(typeof window!=='undefined'?window:globalThis);
