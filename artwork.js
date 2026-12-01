(() => {
  'use strict';
  const L = globalThis.Lab ||= {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sizes = {board:[144,238], breadboard:[214,108], resistor:[102,25], led:[45,65],rgb:[58,66],buzzer:[77,72],relay:[94,68],button:[56,52],switch:[68,43],pot:[63,72],dht:[65,82],pir:[74,75],ldr:[65,69],oled:[91,72]};
  const size = t => sizes[t] || [60,54];
  const defaultPins = {board:['3V3','EN','VP','VN','34','35','32','33','25','26','27','14','12','GND','13','VIN','23','22','TX','RX','21','19','18','5','17','16','4','2','15'],resistor:['A','B'],led:['A','K'],rgb:['R','G','B','K'],button:['SIG','GND'],switch:['SIG','GND'],dht:['VCC','DATA','GND'],oled:['VCC','GND','SDA','SCL']};
  function terminals(t) {
    const pins = L.defs?.[t]?.pins || defaultPins[t] || ['VCC','SIG','GND'];
    const [w,h] = size(t), out = [];
    if (t === 'board') {
      const left = ['VIN','23','22','1','3','21','19','18','5','17','16','4','0','2','15'], right = ['3V3','EN','36','39','34','35','32','33','25','26','27','14','12','13','GND'];
      const remaining = pins.filter(p=>!left.includes(p)&&!right.includes(p));
      for (const p of remaining) (left.length<=right.length?left:right).push(p);
      [left,right].forEach((side,i)=>side.forEach((pin,j)=>out.push({pin,x:(i?1:-1)*65,y:-91+j*182/(side.length-1),dx:i?1:-1,dy:0,active:pins.includes(pin)})));
    } else if (t === 'resistor') pins.forEach((pin,i)=>out.push({pin,x:i?49:-49,y:0,dx:i?1:-1,dy:0}));
    else if (t === 'breadboard') {
      const rows='ABCDE+FGHIJ-';
      pins.forEach((pin,i)=>{
        const m=/^([A-J+-])(\d+)$/.exec(pin),n=m?Number(m[2])-1:i%8,k=m?rows.indexOf(m[1]):Math.floor(i/8)%12;
        const y=k===5?-43:k===11?43:k<5?-31+k*6:7+(k-6)*6;
        out.push({pin,x:-76+n*21.5,y,dx:0,dy:y<0?-1:1});
      });
    } else pins.forEach((pin,i)=>out.push({pin,x:(i-(pins.length-1)/2)*(t==='rgb'?10:t==='led'?17:13),y:h/2-2,dx:0,dy:1}));
    return out;
  }
  const rect=(x,y,w,h,r,fill,stroke='',sw=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${stroke?` stroke="${stroke}" stroke-width="${sw}"`:''}/>`;
  const cir=(x,y,r,fill,stroke='',sw=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${stroke?` stroke="${stroke}" stroke-width="${sw}"`:''}/>`;
  const line=(d,stroke,w,more='')=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${more}/>`;
  const txt=(x,y,s,n,fill,anchor='middle',more='')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}" font-family="ui-monospace,Menlo,monospace" font-size="${n}" ${more}>${esc(s)}</text>`;
  const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const tones={red:'#ff524d',green:'#50ef91',blue:'#509eff',yellow:'#ffd353',orange:'#ff9345',white:'#eff9ff',purple:'#bd87ff'};
  function ledLight(type,props,output){
    if(type==='rgb'){
      const m=/^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/.exec(output);
      const channels=m?m.slice(1).map(n=>Math.min(255,Number(n))):[0,0,0];
      const peak=Math.max(...channels);
      const color=peak?'#'+channels.map(n=>Math.round(255*n/peak).toString(16).padStart(2,'0')).join(''):'#c0b9cf';
      return {color,level:peak/255};
    }
    const name=String(props.color).toLowerCase();
    const color=/^#[0-9a-f]{6}$/.test(name)?name:Object.hasOwn(tones,name)?tones[name]:tones.red;
    return {color,level:Math.max(0,Math.min(255,Number(output)||0))/255};
  }
  let serial=0;
  function art(t, props={},output=0){
    const [w,h]=size(t),uid=`labart${++serial}`,url=k=>`url(#${uid+k})`;
    const grad=(k,colors,vertical=false)=>`<linearGradient id="${uid+k}" x2="${vertical?'0%':'100%'}" y2="${vertical?'100%':'0%'}">${colors.map(([pos,color])=>`<stop offset="${pos}%" stop-color="${color}"/>`).join('')}</linearGradient>`;
    const defs=grad('metal',[[0,'#67737a'],[11,'#e1e4dc'],[33,'#a5b0b4'],[58,'#e5e6db'],[79,'#abb4b6'],[100,'#717a82']])+grad('shield',[[0,'#e0e1d8'],[23,'#c0c6c2'],[63,'#adb5b4'],[94,'#d7d9ca'],[100,'#8d9695']],true)+grad('res',[[0,'#87633c'],[15,'#ddbe82'],[38,'#f3d9a1'],[72,'#d0a76e'],[100,'#775036']],true)+grad('black',[[0,'#343c40'],[45,'#1c2023'],[100,'#0e1114']])+grad('gold',[[0,'#7e602c'],[35,'#ebd593'],[67,'#a58a4c'],[100,'#e6c978']]);
    const metal=url('metal'), shield=url('shield'), gold=url('gold'), dark=url('black'),pins=terminals(t);
    const pad=(x,y)=>cir(x,y,3.8,'#af9b6b')+cir(x,y,2.4,'#272c2b','#d4cda9',.7);
    const smd=(x,y,width=8)=>rect(x,y,width,4,.5,'#c6c7b9')+rect(x+1.6,y,width-3.2,4,0,'#786952');
    let b='';
    if(t==='board'){
      b=rect(-69,-115,138,230,8,'#151c1c','#687171',1.8)+rect(-61,-112,122,224,6,'#202727','#384342',.8);
      for(let j=0;j<15;j++){
        const x=-45+(j%8)*5,y=4+Math.floor(j/8)*12;
        b+=line(`M${j%2?54:-54} ${-89+j*13}h${j%2?-6:6}L${x} ${y}v${19+j*2}`,'#36443e',.9);
      }
      for(const x of [-55,55])for(const y of [-104,104])b+=cir(x,y,4.4,'#a9a38a')+cir(x,y,2.8,'#101719','#454c47',.8);
      b+=rect(-39,-109,78,109,2,'#303a32','#778070',.8)+rect(-35,-106,70,25,0,'#292d29');
      b+=line('M-32 -84v-17h11v13h9v-13h9v13h9v-13h9v13h8v-13h10v17','#c6a85e',2.4);
      b+=rep(12,i=>rect(-41,-74+i*6,4,3,.6,gold)+rect(37,-74+i*6,4,3,.6,gold));
      b+=rect(-37,-80,74,78,3,'#626d6a')+rect(-36,-80,72,76,3,shield,'#e4e6d9',.9)+rect(-33.5,-77,67,70.5,2,'none','#a0aaa4',.7);
      b+=`<g transform="translate(-22 -67)">${line('M0 10A10 10 0 0 0 10 20 M0 6a14 14 0 0 0 14 14 M1 2a18 18 0 0 0 17 17 M4 0a19 19 0 0 0 16 15','#53615b',1.7)}</g>`;
      b+=txt(0,-39,'ESPRESSIF',6.9,'#45514d','middle','font-weight="700" letter-spacing=".65"')+txt(0,-27,'ESP32-WROOM-32',6.5,'#45514d')+txt(0,-16,'Wi-Fi + BT • MCU',4.4,'#65706a');
      b+=rect(-15,19,30,28,2,dark,'#646d6c',.75)+cir(-10,24,1.3,'#747f7c')+txt(0,37,'CP2102',4.3,'#87928e');
      for(let i=0;i<8;i++)b+=rect(-18,20+i*3.4,3,1.4,0,metal)+rect(15,20+i*3.4,3,1.4,0,metal);
      for (let i=0;i<16;i++)b+=smd((i%2?25:-36)+(i%3)*1.5,5+Math.floor(i/2)*7,i%3?7:10);
      b+=txt(0,63,'ESP32 DEVKIT V1',6,'#c2cac4','middle','font-weight="600" letter-spacing=".55"');
      for(const x of [-41,28])b+=rect(x,72,14,16,2,metal)+rect(x+2,74,10,12,2,'#303635')+cir(x+7,80,4,'#252b2a')+txt(x+7,96,x<0?'EN':'BOOT',4.8,'#d0d5c9');
      b+=rect(-17,88,34,29,3,metal,'#777e7a',1)+rect(-13,94,26,17,1,'#b4bab5')+rect(-14,110,28,7,2,'#202628','#e2e4da',1.4)+rect(-9,113,18,1.8,0,'#c2bea8')+rect(-24,72,5,3,.5,'#c6af55')+rect(19,72,5,3,.5,output?'#7dffa1':'#a32f26');
      pins.forEach(p=>{
        const left=p.x<0, y=p.y;
        b+=rect(left?-71:60,y-4.1,11,8.2,1.3,'#0e1314','#535b56',.65)+rect(left?-70:61,y-2.7,9,5.4,.7,metal)+cir(p.x,y,1.45,'#797c70')+txt(left?-57:57,y+2,p.pin==='GND2'?'GND':p.pin,5.7,'#cad2ca',left?'start':'end');
      });
    }else if(t==='resistor'){
      b=line('M-49 0H49','#36393a',4.6)+line('M-49 -1H49','#c5ccca',2.4)+`<path d="M-26 -7Q-24 -10 -19 -9L-13 -6.5H13L19 -9Q25 -10 26 -6V6Q24 10 19 9L13 6.5H-13L-19 9Q-25 10 -26 6Z" fill="${url('res')}" stroke="#886e46" stroke-width="1"/>`;
      const val=Math.max(1,Number(props.resistance||props.ohms||props.value)||220),ex=Math.floor(Math.log10(val))-1,digits=Math.round(val/10**ex),bands=['#242626','#775033','#ba4737','#dd842e','#f4bd46','#427951','#4167ad','#925997','#777f82','#e3e3d6'];
      [-17,-9,-1,16].forEach((x,i)=>b+=rect(x,i===0||i===3?-8:-6.6,4,i===0||i===3?16:13.2,.3,[bands[Math.floor(digits/10)%10],bands[digits%10],bands[Math.max(0,Math.min(9,ex))],gold][i]));
      b+=line('M-23 -4H22','#fff1c7',1,'opacity=".35"');
    }else if(t==='led'||t==='rgb'){
      const {color:c,level}=ledLight(t,props,output);
      pins.forEach((p,i)=>b+=line(`M${p.x} ${p.y}V${1-i%2*4}`, '#737c7e',3.8)+line(`M${p.x-.7} ${p.y}V1`,'#d7dbd5',1.8));
      b+=`<path d="M-17 1v-12a17 17 0 0 1 34 0V1Z" fill="#2c292b" stroke="${c}" stroke-width="1.5"/>`+line('M-8 6v-17l6 8h6l6-9V6','#b0a7a4',2.2)+`<path d="M-17 2v-13a17 17 0 0 1 34 0V2Z" fill="${c}" opacity="${.40+.58*level}"/>`+rect(-20,0,40,7,3,c)+line('M-11 -9q0 -10 7 -13','#fff0e5',3.3,'opacity=".83"')+line('M-15 3h26','#fff0df',1,'opacity=".62"');
      if(level)b+=`<circle cx="1" cy="-9" r="6" fill="#fff3df" opacity="${level}"/>`;
    }else if(t==='breadboard'){
      b=rect(-105,-52,210,104,5,'#d4d8cf','#8f9b97',1.5)+rect(-100,-3,200,7,2,'#acb7ae')+line('M-98 -44H98','#be5b52',1.5)+line('M-98 45H98','#4e86a2',1.5);
      for(let j=0;j<8;j++)b+=txt(-76+j*21.5,2,j+1,4.7,'#536259');
      for(const pin of pins){b+=rect(pin.x-2,pin.y-2,4,4,.6,'#5d655b')+rect(pin.x-1.1,pin.y-1.1,2.2,2.2,.3,'#222b26');if(pin.pin.endsWith('1'))b+=txt(-95,pin.y+1.5,pin.pin[0],4.6,'#424e45');}
    }else{
      const pcb=['#125061','#176576','#225f54'][t==='relay'?0:t==='dht'?1:2];
      b=rect(-w/2+3,-h/2+2,w-6,h-12,4,pcb,'#61978c',1)+cir(-w/2+10,-h/2+9,3.1,'#18302f','#abb69b',1.4);
      pins.forEach(p=>b+=rect(p.x-1.6,p.y-13,3.2,13,.4,metal)+pad(p.x,p.y-12));
      const header=(s,y)=>txt(0,y,s,5,'#cddcd2','middle','letter-spacing=".9"');
      if(t==='oled') b+=rect(-39,-27,78,44,2,'#1c2125','#9dadae',1)+rect(-34,-23,68,31,1,'#0d202a')+(Array.isArray(output)?output.slice(0,8).map((s,i)=>txt(-31,-19+i*3.6,String(s??'').slice(0,21),3.7,'#63dcfc','start')).join(''):txt(0,-3,'OLED',8,'#35515d'))+header('128 × 64',15);
      if(t==='buzzer') b+=cir(0,-6,25,'#101719','#65716b',2)+cir(-1,-8,21,dark)+cir(0,-7,7,'#0b0f10','#3a4141',1.4)+txt(12,-18,'+',7,'#aaa');
      if(t==='relay') b+=rect(-39,-25,54,38,3,'#247cb0','#62afd6',1.4)+txt(-12,-9,'SRD–05VDC',6,'#dcebf0')+txt(-12,1,'10A  250VAC',4.6,'#dcebf0')+rep(3,i=>rect(20,-25+i*12,18,11,1,'#408668')+cir(29,-19+i*12,4,metal)+line(`M26 ${-17+i*12}l6 -4`,'#515950',1.3));
      if(t==='button') b+=rect(-16,-20,32,31,2,metal)+cir(0,-5,props.value?9:11,props.value?'#525a54':dark,'#909b97',1.6)+rep(4,i=>cir(i%2?12:-12,i<2?-16:7,1.6,'#353d3c'));
      if(t==='switch') b+=rect(-23,-14,46,19,3,metal)+rect(-18,-10,36,11,2,'#252a29')+rect(props.value?3:-17,-11,15,13,1.2,'#333b37','#727e75',1)+rep(4,i=>line(`M${(props.value?6:-14)+i*2.7} -9v8`,'#818982',.7));
      if(t==='pot') b+=cir(0,-7,22,metal)+cir(0,-7,18,'#3e94ad','#245668',2)+cir(0,-7,13,'#6fb9c9')+line('M0 -18V3','#245a69',3.6,`transform="rotate(${Math.min(4095,Math.max(0,Number(props.value)||0))*270/4095-135} 0 -7)"`);
      if(t==='dht') b+=rect(-22,-34,44,50,3,'#3f9fbd','#91d3e2',1.4)+rep(6,i=>rep(4,j=>rect(-17+j*9,-28+i*6.8,6,3,.6,'#245d76')))+header(L.defs?.dht?.name||'DHT11',24);
      if(t==='pir') b+=cir(0,-7,26,'#dce2d5','#9aa79f',2)+rep(3,i=>`<ellipse cx="0" cy="-7" rx="${8+i*7}" ry="24" fill="none" stroke="#b8c2b7" stroke-width="1"/>`)+rep(4,i=>line(`M${i===0||i===3?-19:-24} ${-24+i*11}q18 5 ${i===0||i===3?38:48} 0`,'#b9c3b9',1));
      if(t==='ldr') b+=cir(0,-8,21,'#c69865','#dcb17d',2)+line('M-14 -20H5q7 0 7 4t-7 4H-7q-6 0 -6 4t6 4H8q6 0 6 4t-6 4H-9','#814c39',2.6);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" class="lab-part-art" role="img" aria-label="${esc(L.defs?.[t]?.name||t)}" viewBox="${-w/2} ${-h/2} ${w} ${h}" width="${w}" height="${h}" style="display:block;max-width:100%;max-height:100%"><defs>${defs}</defs>${b}</svg>`;
  }
  Object.assign(L,{art,ledLight,partSize:size,terminals,escapeArt:esc});
})();
