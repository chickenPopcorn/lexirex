// A common 240-unit painting space lets a single water/impact treatment
// serve objects at different scales. Only the moving elements are redrawn.
function paint240(draw){
  pose(146,18,0,1.98,draw);
}
function cut(path,x=0,y=0){
  pen.save();
  pen.translate(x,y);
  if(path)pen.clip(new Path2D(path));
  pen.drawImage(images.art,0,0,240,240);
  pen.restore();
}
function stroke(points,color,width=1){
  pen.beginPath();pen.moveTo(...points[0]);
  for(const p of points.slice(1))pen.lineTo(...p);
  pen.strokeStyle=color;pen.lineWidth=width;pen.lineCap='round';pen.stroke();
}
function bead(x,y,r,slant=0){
  if(r<=0)return;
  pen.save();pen.globalCompositeOperation='source-over';
  pen.beginPath();pen.ellipse(x,y,r,r*1.52,slant,0,TAU);
  pen.fillStyle='#87aec7ac';pen.fill();
  pen.strokeStyle='#6385958f';pen.lineWidth=.4;pen.stroke();
  pen.beginPath();pen.arc(x-r*.34,y-r*.38,r*.5,0,TAU);
  pen.fillStyle='#fffef5e0';pen.fill();pen.restore();
}
function spray(x,y,u,count,spread,height){
  for(let j=0;j<count;j++){
    const v=clamp((u-.018*j)*1.29);
    const r=height*(.55+.45*Math.sin(18.3*j));
    const dx=(j%2?1:-1)*spread*(.55+.52*Math.sin(j*27));
    bead(x+dx*(.5+v),y-4*r*v*(1-v)+(height===0?110*v*v:0),
         (spread>40?4.8:2.1)*Math.sin(v*Math.PI),Math.atan2(dx,Math.max(1,4*r))*(1-2*v));
  }
}
function drips(t,anchors,rate=2,size=2.5){
  for(const [i,[x,y,end]] of anchors.entries()){
    const u=(t*rate+.217*i)%1;
    const v=clamp((u-.35)/.65);
    bead(x,y+(end-y)*v*v,size*windowed(u,0,.3)*(1-windowed(u,.9,1)));
  }
}
function rain(t){
  cut();
  const canopy=new Path2D('M13 128 Q57 -54 221 91 Q124 161 13 128');
  pen.save();pen.globalCompositeOperation='source-over';
  for(let j=0;j<46;j++){
    const v=(t*(2+j%3)+.423*j)%1;
    const y=v*211-10,x=22+(57*j)%218-y*.2;
    const pt=pen.getTransform().transformPoint({x,y});
    if(pen.isPointInPath(canopy,pt.x,pt.y))continue;
    if(y>88 && x>40 && x<187)continue;
    pen.globalAlpha=.82*pulse(v)*Math.sin(Math.PI*t);
    stroke([[x,y],[x+3,y-10]],'#638faa',1.6);
  }
  pen.restore();
  drips(t,[[16,130,203],[44,140,222],[91,136,209],[180,112,198],[203,108,183]],2,2.2);
}
function melt(t){
  cut('M0 0H240V196H0Z');
  const v=t*2.1%1;
  const fall=clamp((v-.62)/.38),size=windowed(v,0,.59);
  if(fall>.70)return;
  pen.globalAlpha=1-windowed(fall,.49,.70);
  pose(108,193+size*3+fall*fall*57,0,size,()=>{
    region('art',[165,343,44,51],-13,0,25,29);
  });
}
function glide(t){
  const u=windowed(t,0,1);
  pose(-39+72*u,20+2*Math.sin(4*Math.PI*u),.008*Math.sin(TAU*t),.87,()=>{
    cut();
    for(let j=0;j<4;j++){
      const a=(2*t+j*.25)%1;
      pen.save();pen.globalAlpha=pulse(a);
      stroke([[38-68*a,187+12*a],[78-68*a,186+5*a],[114-63*a,186]],'#658ba491',1.6);
      pen.restore();
    }
  });
}
function wings(t){
  // Each half is a hinged wing. Orthographic projection changes visible
  // span by cos(angle), while the hinge and thorax stay in place.
  const u=windowed(t,.02,.98);
  const angle=(.5-.5*Math.cos(8*Math.PI*u))*(.92+.24*Math.sin(Math.PI*u));
  pose(120+12*Math.sin(TAU*u),127-26*pulse(u),.09*Math.sin(2*TAU*u),.88,()=>{
    pen.translate(-120,-120);
    for(const side of [-1,1]){
      const x=120+7*side;
      pen.save();pen.translate(x,92);
      pen.transform(Math.cos(angle),.16*side*Math.sin(angle),0,1,0,0);pen.translate(-x,-92);
      cut(side<0?'M0 61L105 75L115 105L115 191H0Z':'M240 61L131 75L125 105L125 191H240Z');
      pen.restore();
    }
    pen.globalCompositeOperation='source-over';
    cut('M25 13H212V65L143 75L134 76L136 98L130 112L128 189H112L110 113L103 91L106 77L25 62Z');
  });
}
function bathe(t){
  cut();
  for(let n=0;n<3;n++){
    const v=clamp(t*3-n);
    spray(120,88,v,10,33,54);
    ring(120,88,14+42*v,.58*pulse(v),'#668898');
  }
}
function snow(t){
  cut();
  const strength=Math.sin(Math.PI*t);
  pen.save();pen.globalCompositeOperation='source-over';
  for(let j=0;j<130;j++){
    const a=(t*(1+j%3)+.363*j)%1;
    const y=10+168*a, x=(j*57.31)%308+19-156*a-8*strength;
    const opacity=clamp((105-Math.hypot(x-120,y-108))/28);
    pen.globalAlpha=opacity*strength*(.49+j%3*.18);
    const length=(3+j%7)*(1+.4*strength);
    stroke([[x,y],[x+length,y-length*.7]],'#fffffb',.6+j%3*.55);
  }
  pen.restore();
}
function current(t){
  cut();
  const path=[[119,82],[144,95],[93,117],[82,132],[125,152],[83,172],[121,186],[178,194]];
  function point(v){
    const x=clamp(v)*(path.length-1),i=Math.min(path.length-2,Math.floor(x));
    return path[i].map((c,j)=>c+(path[i+1][j]-c)*(x-i));
  }
  pen.save();pen.globalCompositeOperation='source-over';
  for(let n=0;n<12;n++){
    const a=(t*1.76+n*.08)%1,[x,y]=point(a),[xx,yy]=point(a+.045);
    const d=Math.sin(31*n)*11;
    pen.globalAlpha=.8*Math.sin(Math.PI*a)*Math.sin(Math.PI*t);
    stroke([[x+d,y],[xx+d,yy]],'#fffdf7',.5+a*1.7);
  }
  pen.restore();
  const u=windowed(t,.02,.96),[x,y]=point(u);
  pose(x,y,Math.sin(TAU*2*u)+u*3,.48+u*.57,()=>{
    pen.save();pen.globalCompositeOperation='source-over';
    pen.beginPath();pen.moveTo(-9,0);pen.quadraticCurveTo(0,-8,9,0);pen.quadraticCurveTo(-1,7,-9,0);
    pen.fillStyle='#bc7737';pen.fill();stroke([[-10,0],[6,0]],'#f8d47e',.8);pen.restore();
  });
}
function pour(t){
  cut();
  pen.save();pen.globalCompositeOperation='source-over';
  for(let j=0;j<4;j++){
    const v=clamp(t*5-j);
    const y=93+42*v*v;
    pen.globalAlpha=.78*pulse(v);
    stroke([[95,y-4],[96,y+2]],'#bb6927',5);
    stroke([[94,y-3],[95,y+1]],'#f7ca71',1.2);
    pen.globalAlpha=1;
    const r=clamp(t*5-j-1);
    ring(97,136,6+22*r,.72*pulse(r),'#a86122');
  }
  pen.restore();
}
function beam(t){
  const light=windowed(t,.18,.27)*(1-.8*windowed(t,.58,.65)+.8*windowed(t,.7,.78));
  cut();
  // Cover only the beam outside the rim until the light comes on.
  pen.save();
  pen.globalCompositeOperation='source-over';
  pen.globalAlpha=.96*(1-light);
  pen.fillStyle='#fff';
  pen.fill(new Path2D('M168 106 Q164 175 107 175 L115 240H240V126Z'));
  pen.restore();
  pen.save();
  pen.globalCompositeOperation='source-over';
  pen.beginPath();pen.ellipse(132,131,23,43,.66,0,TAU);
  pen.globalAlpha=.66*(1-light);pen.fillStyle='#5c7080';pen.fill();pen.restore();
  const glow=pen.createRadialGradient(134,131,0,134,131,63);
  glow.addColorStop(0,'#fffbd9');glow.addColorStop(1,'#ffc54400');
  pen.globalCompositeOperation='source-over';pen.globalAlpha=light*.92;
  pen.fillStyle=glow;pen.fillRect(69,66,130,130);
}
function wash(t){
  cut();
  drips(t,[[158,173,227],[122,178,232],[96,190,223],[171,142,204],[148,174,238]],4,2.65);
  pen.globalCompositeOperation='source-over';
  for(let j=0;j<7;j++){
    const v=(t*6+j*.24)%1,x=121+j*3,y=70+39*v;
    pen.globalAlpha=pulse(v)*.95;stroke([[x,y-5],[x-.6,y+5]],j%2?'#fffefe':'#a3b4bd',1.8);
  }
  pen.globalAlpha=1;spray(134,113,(t*4)%1,9,19,16);
}
// Keep the paint at the outer edge of the water fixed. The interior
// carries the cork and its painted reflection together as one exposure.
let floatingWash;
function floatLayer(art){
  if(floatingWash?.source===art.src)return floatingWash.image;
  const image=document.createElement('canvas');
  image.width=art.naturalWidth;
  image.height=art.naturalHeight;
  const ctx=image.getContext('2d');
  ctx.drawImage(art,0,0);
  ctx.globalCompositeOperation='destination-in';
  ctx.scale(image.width/240,image.height/240);
  ctx.translate(120,125);
  ctx.scale(108,79);
  const wash=ctx.createRadialGradient(0,0,0,0,0,1);
  // Fully opaque beyond the entire cork silhouette. The transition
  // falls in the pale water and eases to zero before the paper edge.
  for(let i=0;i<=16;i++){
    const k=i/16;
    wash.addColorStop(.69+.31*k,`rgba(0,0,0,${1-ease(k)})`);
  }
  ctx.fillStyle=wash;
  ctx.fillRect(-2,-2,4,4);
  floatingWash={source:art.src,image};
  return image;
}
function bob(t){
  cut();
  if(t<=0||t>=1)return;
  const phase=2*TAU*t, swell=pulse(t);
  const height=3.7*Math.sin(phase)*swell;
  const roll=.048*Math.sin(phase-.85)*swell;
  // Pivot at the waterline. The small delay between heave and roll
  // keeps one end lifting just after the other.
  pose(120+2.5*Math.sin(phase/2)*swell,132+height,roll,1,()=>{
    pen.globalCompositeOperation='source-over';
    pen.drawImage(floatLayer(images.art),-120,-132,240,240);
  });
}
function bells(t){
  const q=TAU*3*t;
  pivot(105,86,.36*Math.sin(q)*Math.sin(Math.PI*t),()=>{
    cut('M0 104L78 101L93 92L110 91L130 104H240V240H0Z');
  });
  pen.globalCompositeOperation='source-over';
  cut('M0 0H240V82L117 94L103 89L93 94L75 92L0 91Z');
}
function soak(t){
  cut();
  drips(t,[[41,94,191],[101,89,209],[177,85,193],[149,177,214]],2,2.8);
  const u=t*2%1;
  ring(116,209,19+43*u,.53*pulse(u),'#67808d');
}
const details={rain,melt,glide,wings,bathe,snow,current,pour,beam,wash,bob,bells,soak};
const stories={...sequences,leap:t=>leap(t,'story'),wobbly:t=>wobbly(t,'story'),leaky:t=>leaky(t,'story')};
for(const [name,fn] of Object.entries(details))stories[name]=t=>paint240(()=>fn(t));
