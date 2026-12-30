// Exposures use their own measured cells. No scaling or bending of anatomy
// between pictures. Each tuple is source left, top, width and height.
const exposure = {
  turn:  [0,362,6,362],
  toes:  [362,362,6,362],
  bound: [0,280,4,313.5],
  hop:   [281,334,4,313.5],
  cheer: [619,352,4,313.5],
  greet: [977,276,4,313.5],
  nestle:[0,304,4,313.5],
  stamp: [316,297,4,313.5],
  squeeze:[630,303,4,313.5],
  mix:   [941,312,4,313.5],
  fold:  [0,309,4,313.5],
  point: [628,294,4,313.5],
  lift:  [933,320,4,313.5],
  dawn:  [0,311,4,313.5],
  ice:   [316,296,4,313.5],
  peek:  [621,299,4,313.5],
  moon:  [929,324,4,313.5]
};
const sheets={
  movement:['turn','toes'], play:['bound','hop','cheer','greet'],
  hands:['fold','point','lift'], banana:['strip'], change:['nestle','stamp','squeeze','mix'],
  nature:['dawn','ice','peek','moon']
};
const sheetOf=Object.fromEntries(Object.entries(sheets).flatMap(([sheet,list])=>list.map(n=>[n,sheet])));
function cell(name,n,x=384,y=256,k=1.55,a=0){
  const [top,height,,size]=exposure[name];
  const left=Math.round(size*n), width=Math.round(size*(n+1))-left;
  pose(x,y,a,k,()=>region(sheetOf[name],[left,top,width,height],-width/2,-height/2,width,height));
}
function indexAt(t,starts){return starts.filter(v=>t>=v).length}
function groundShadow(x,y,width,opacity){
  pose(x,y,0,1,()=>{
    pen.scale(width,10);
    const tint=pen.createRadialGradient(0,0,0,0,0,1);
    tint.addColorStop(0,'#937044');tint.addColorStop(1,'#99744500');
    pen.fillStyle=tint;pen.globalAlpha=opacity;pen.fillRect(-1,-1,2,2);
  });
}
function dissolve(draw,a){
  pen.save();pen.globalCompositeOperation='source-over';pen.globalAlpha=clamp(a);
  draw();pen.restore();
}
function progression(name,t){
  // Align horizons and the stationary oak leaf in the painted time lapses.
  const offsets={dawn:[-10,-9,-3,5],ice:[-9,-1,6,12],moon:[-7,0,6,11]}[name];
  const u=windowed(t,.04,.91)*3;
  const i=Math.floor(u),f=u-i;
  const frame=j=>cell(name,j,384+offsets[j],256,1.49);
  frame(i);
  if(i<3)dissolve(()=>frame(i+1),ease(f));
  if(name==='ice' && t<.5){
    pose(384,256,0,1.49,()=>ring(20,-29,10+40*t*2,.5*(1-ease(2*t)),'#455f7d'));
  }
}
function peekDoor(t){
  // Keep the door fixed. Only the portion beyond its edge is revealed.
  const v=windowed(t,.09,.36)*(1-windowed(t,.55,.74))+.74*windowed(t,.80,.96);
  pose(388,259,0,1.58,()=>{
    pen.save();pen.beginPath();pen.rect(4,-148,134,289);pen.clip();
    region('nature',[1086,627,140,276],4-119*(1-v),-137,140,276);
    pen.restore();
    region('nature',[17,627,151,276],-147,-137,151,276);
    if(v>.63)dissolve(()=>{
      pen.clip(new Path2D('M5 40 Q-2 39 -10 49 Q-25 56 -12 65 Q-20 78 -10 81 Q-9 97 13 97 L19 53Z'));
      region('nature',[1056,806,47,65],-21,42,47,65);
    },ease((v-.63)/.24));
  });
}
function walk(name,t){
  if(name==='turn'){
    // First supporting foot, first hand, second hand and finishing foot.
    // Offsets compensate for each painted contact's location in the cell.
    const n=indexAt(t,[.19,.30,.445,.59,.76]);
    const xs=[162,238,376,492,556,617], ys=[257,258,257,257,257,257];
    cell(name,n,xs[n],ys[n],1.13);return;
  }
  const u=windowed(t,.06,.94)*2;
  const n=indexAt(u%1,[.095,.25,.455,.65,.86]);
  const i=u===2?5:n;
  const offset=[0,38,50,64,157,188][i];
  const step=u===2?1:Math.floor(u);
  cell(name,i,153+step*235+offset*1.25,249+[0,1,1,0,0,2][i],1.25);
}
function jump(name,t){
  if(name==='bound'){
    const u=clamp((t-.2)/.55),lift=4*u*(1-u),x=154+460*u;
    groundShadow(x,411,110-55*lift,.32-.24*lift);
    if(!u)cell(name,0,x,314,.98);
    else if(u<.29)cell(name,1,x,301-187*lift,.98,-.12+.24*u);
    else if(u<1)cell(name,2,x,315-187*lift,.98,(u-.54)*1.26);
    else cell(name,3,x,312+5*pulse(clamp((t-.75)*8)),.98);
  }else{
    const u=clamp((t-.29)/.45),lift=4*u*(1-u);
    const n=t<.15?0:t<.29?1:t<.74?2:3;
    groundShadow(384,461,133-46*lift,.31-.21*lift);
    cell('cheer',n,384,273-66*lift+(n===2?9:0),1.25);
  }
}
// Remove white sheet margins at draw time. A chalk line must be
// occluded by the jumper rather than projected onto her clothes.
const jumpers=[];
function hopPose(n){
  if(jumpers[n])return jumpers[n];
  const tile=document.createElement('canvas');
  tile.width=313; tile.height=334;
  const ctx=tile.getContext('2d');
  ctx.drawImage(images.play,Math.round(313.5*n),281,313,334,0,0,313,334);
  const pixels=ctx.getImageData(0,0,313,334);
  for(let p=0;p<pixels.data.length;p+=4){
    const rgb=pixels.data;
    rgb[p+3]=255*clamp((249-Math.min(rgb[p],rgb[p+1],rgb[p+2]))/24);
  }
  ctx.putImageData(pixels,0,0);
  jumpers[n]=tile;
  return tile;
}
function hop(t){
  // The chalk court is viewed from above. Each landing is on a single
  // square or a pair, with feet aligned to the corresponding centerline.
  region('art',[0,0,418,418],106,62,544,471);
  const stops=[[383,447,0],[371,370,3],[364,315,2],[374,265,3],[364,214,2]];
  const u=clamp((t-.07)/.84)*4, i=Math.min(3,Math.floor(u)),f=clamp((u-i-.21)/.79);
  const [x0,y0,first]=stops[i], [x1,y1,last]=stops[i+1];
  const k=.87-.055*u;
  const x=x0+(x1-x0)*f, y=y0+(y1-y0)*f;
  const n=f===0?first:f===1?last:1;
  groundShadow(x,y,56,.24-.18*4*f*(1-f));
  pen.globalCompositeOperation='source-over';
  const girl=hopPose(n);
  pen.drawImage(girl,x-k*girl.width/2,y-k*(n===1?278:320)-38*4*f*(1-f),girl.width*k,girl.height*k);
}
function shake(t){
  const v=windowed(t,.04,.32)*(1-windowed(t,.79,.97));
  if(v<.965){
    const gap=48*(1-v);
    pose(384,260,0,1.65,()=>{
      region('play',[0,1000,169,197],-169-gap,-98,169,197);
      region('play',[169,1000,144,197],gap,-98,144,197);
    });
    return;
  }
  const u=clamp((t-.28)/.56);
  cell('greet',2,384,278+21*Math.sin(u*TAU*2)*pulse(u),1.74,.055*Math.sin(2*TAU*u));
}
function manual(name,t){
  const timings={
    nestle:[.23,.44,.76],stamp:[.2,.28,.54],squeeze:[.23,.39,.73],
    lift:[.23,.51,.75],fold:[.22,.48,.7],point:[.17,.43,.76]
  };
  const offsets={
    fold:[[8,0],[5,0],[5,12],[1,13]],lift:[[2,0],[2,0],[2,0],[1,0]],
    point:[[0,0],[0,-4],[0,-3],[4,0]]
  };
  const i=indexAt(t,timings[name]);
  const [dx,dy]=offsets[name]?.[i]||[0,0];
  let angle=0;
  if(name==='point'&&(i===1||i===2))angle=.05*Math.sin(10*TAU*t);
  cell(name,i,384+dx,256+dy,1.53,angle);
  if(name==='stamp'&&t>.28){
    const r=clamp((t-.28)/.61);
    ring(384,410,62+102*Math.sqrt(r),.7*pulse(r),'#667f8e');
    spray(384,410,r,10,138,112);
  }
  if(name==='squeeze'&&i===2)spray(336,365,clamp((t-.39)/.34),4,46,0);
  if(name==='lift'&&i===3){
    for(let j=0;j<5;j++){
      const a=clamp((t-.76-j*.024)/.10);
      pen.save();pen.globalAlpha=pulse(a);pen.fillStyle='#c89a4e';
      pen.beginPath();pen.ellipse(306+j*13,227+60*a*a,4,7,j+a*3,0,TAU);pen.fill();pen.restore();
    }
  }
}
function mix(t){
  const u=windowed(t,.03,.95)*3;
  const n=Math.floor(u*4+.5)%4;
  cell('mix',n,384,254,1.54);
  const a=u*TAU;
  pen.save(); pen.globalCompositeOperation='source-over';
  pen.beginPath();pen.ellipse(384,269,96,29,0,a,a+1.9);
  pen.strokeStyle='#fff3c39c';pen.lineWidth=7;pen.stroke();pen.restore();
}
function banana(t){
  const n=indexAt(t,[.14,.27,.42,.58,.75]);
  region('banana',[n%3*512,n<3?0:512,512,512],104,0,512,512);
}
const sequences={
  strip:banana,
  turn:t=>walk('turn',t),toes:t=>walk('toes',t),bound:t=>jump('bound',t),cheer:t=>jump('cheer',t),
  hop,greet:shake,mix,peek:peekDoor,
  ...Object.fromEntries(['nestle','stamp','squeeze','lift','fold','point'].map(n=>[n,t=>manual(n,t)])),
  ...Object.fromEntries(['dawn','ice','moon'].map(n=>[n,t=>progression(n,t)]))
};
