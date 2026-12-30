// Optional small actions on the existing K artwork. All coordinates below
// refer to a 240-square artboard with the original aspect ratio preserved.
const accents = new Map();
function detail(id,ms,description,paint){
  accents.set(id,{ms,description,paint});
}
function washArt(){
  const a=images.art;
  const k=240/Math.max(a.naturalWidth,a.naturalHeight);
  const w=a.naturalWidth*k,h=a.naturalHeight*k;
  pen.drawImage(a,120-w/2,120-h/2,w,h);
}
function layer(fn){
  pen.save();pen.globalCompositeOperation='source-over';fn();pen.restore();
}
function focus(t,x,y,amount=.08,roll=0){
  const s=pulse(t);
  pose(x,y,roll*s,1+amount*s,()=>{pen.translate(-x,-y);washArt()});
}
function flash(x,y,r,strength,rx=1,ry=1,angle=0){
  if(strength<.001)return;
  pose(x,y,angle,1,()=>{
    pen.scale(rx,ry);pen.globalCompositeOperation='screen';
    const g=pen.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,'#fff9db');g.addColorStop(.43,'#ffe8b699');g.addColorStop(1,'#fff8ca00');
    pen.globalAlpha=strength;pen.fillStyle=g;pen.fillRect(-r,-r,r*2,r*2);
  });
}
function sweep(t,x,y,dx,dy,width,height,angle,strength=.68){
  const u=windowed(t,.035,.96);
  flash(x+dx*u,y+dy*u,1,strength*Math.sin(Math.PI*u),width,height,angle);
}
function speck(x,y,r,c,alpha=1){
  if(alpha<=0||r<=0)return;
  pen.save();pen.globalAlpha=alpha;pen.fillStyle=c;
  pen.beginPath();pen.arc(x,y,r,0,TAU);pen.fill();pen.restore();
}
// A tiny floating seed or leaf. Angle and foreshortening follow its descent.
function drift(x,y,angle,size){
  pose(x,y,angle,size,()=>{
    const gradient=pen.createLinearGradient(-8,-4,6,3);
    gradient.addColorStop(0,'#b67527');gradient.addColorStop(.6,'#e6ae46');gradient.addColorStop(1,'#be7734');
    pen.fillStyle=gradient;pen.beginPath();pen.moveTo(-8,0);
    pen.bezierCurveTo(-2,-8,6,-4,10,0);pen.bezierCurveTo(4,3,-3,7,-8,0);pen.fill();
    stroke([[-11,1],[1,-1],[7,0]],'#865a39',.55);
  });
}
function dotsInAir(t,x,y,sign=1){
  layer(()=>{
    for(let j=0;j<3;j++){
      const u=clamp((t-j*.14)/.7),k=sign*(j%2?-.6:1);
      const cx=x+k*(u*19+5*Math.sin(TAU*u)),cy=y-u*69;
      const r=(3+j)*Math.sin(u*Math.PI);
      pen.globalAlpha=Math.sin(u*Math.PI);
      pen.beginPath();pen.arc(cx,cy,r,0,TAU);pen.strokeStyle='#739cae';pen.lineWidth=1;pen.stroke();
      speck(cx-.3*r,cy-.4*r,.24*r,'#fff');
    }
  });
}
function pathOfLight(t,points,r=9){
  const u=windowed(t,.04,.9)*(points.length-1);
  const j=Math.min(points.length-2,Math.floor(u));
  const interp=k=>points[j][k]+(points[j+1][k]-points[j][k])*(u-j);
  flash(interp(0),interp(1),r,.86*pulse(t));
}
function breeze(t,x,y,r,sign=1){
  layer(()=>{
    const a=Math.sin(t*Math.PI);
    for(let j=0;j<3;j++){
      const d=clamp((t-.08*j)/.78),s=x+sign*(d*26+j*4);
      pen.globalAlpha=.85*pulse(d);
      pen.beginPath();pen.moveTo(s,y+(j-1)*6);
      pen.quadraticCurveTo(s+sign*(6+r*a),y+(j-1)*10,s+sign*(12+r*a),y+(j-1)*12-5*d);
      pen.lineWidth=1.95;pen.lineCap='round';pen.strokeStyle='#7f9699';pen.stroke();
    }
  });
}
function bobble(t,x,y,angle){
  pivot(x,y,Math.sin(t*TAU)*Math.sin(t*Math.PI)*angle,washArt);
}
function puff(t,x,y,r){
  layer(()=>{
    for(let j=0;j<5;j++){
      const u=clamp((t-.07*j)/.7),size=r*(.35+u*.55);
      const dx=x+u*20+3*Math.sin(13*u+j),dy=y-42*u;
      const g=pen.createRadialGradient(dx,dy,0,dx,dy,size);
      g.addColorStop(0,'#8397aa77');g.addColorStop(1,'#a6b9c200');pen.fillStyle=g;
      pen.globalAlpha=pulse(u);pen.fillRect(dx-size,dy-size,2*size,2*size);
    }
  });
}
function falling(t,points,colors){
  layer(()=>points.forEach(([x,y],j)=>{
    const a=clamp((t-.035*j)/.56);
    const height=a<.76?Math.min(98,y+12)*(1-(a/.76)**2):4*Math.sin((a-.76)/.24*Math.PI);
    const size=(3.1+j%3*.78)*ease(a*3);
    const cx=x+(a-1)*(9+j%7);
    pose(cx,y-height,a*6+j,1,()=>{
      pen.fillStyle=colors[j%colors.length];
      pen.fillRect(-size*.6,-size*.45,size*1.2,size*.93);
      pen.lineWidth=.48;pen.strokeStyle='#976e42a8';pen.strokeRect(-size*.6,-size*.45,size*1.2,size*.93);
      stroke([[-size*.5,-size*.3],[size*.35,-size*.3]],'#fff4d3',.55);
    });
  }));
}
function litWindow(t,x,y,w,h){
  pen.save();pen.beginPath();pen.rect(x,y,w,h);pen.clip();
  flash(x+w/2,y+h/2,1.2,.94*windowed(t,.13,.48),w,h);pen.restore();
  flash(x+w/2,y+h/2,h,.24*windowed(t,.26,.74));
}
// Wind and wildlife
detail('sunflower.n.01',2450,'The flower sways and sheds a little pollen.',t=>{
  bobble(t,116,227,.064);
  layer(()=>{for(let j=0;j<13;j++){
    const u=clamp((t-j*.022)/.7);
    speck(137+82*u+5*Math.cos(7*u+j),91-39*u+10*Math.sin(j*3+u*9),1.15+j%3*.45,'#e4a335',pulse(u));
  }});
});
detail('groundhog.n.01',2040,'The groundhog’s whiskers twitch by the burrow.',t=>{
  focus(t,144,74,.053,-.021);
  for(let j=-1;j<2;j++){
    const v=4*Math.sin(5*TAU*t)*pulse(t);
    stroke([[164,48],[184,48+4*j+v/2],[201,49+10*j+v]],'#70583978',.8);
  }
});
detail('pretzel.n.01',1780,'A few grains of salt land on the twists.',t=>{
  washArt();falling(t,[[45,78],[109,54],[160,60],[119,111],[57,149],[149,133],[86,184],[198,114]],['#fffde9','#f2d7ab']);
});
detail('seahorse.n.01',2680,'The seahorse rises through tiny bubbles.',t=>{
  pose(118+12*Math.sin(t*TAU)*pulse(t),120-21*pulse(t),.06*Math.sin(t*TAU),.9,()=>{
    pen.translate(-120,-120);washArt();
  });
  dotsInAir(t,184,66);
});
detail('penguin.n.01',2320,'The penguin rocks from one foot to the other.',t=>{
  const u=Math.sin(2*TAU*t)*Math.sin(Math.PI*t);
  pivot(u<0?95:137,220,.075*u,washArt);
});
detail('horseshoe.n.01',2020,'A glint follows the curve of the iron.',t=>{
  washArt();pathOfLight(t,[[58,29],[34,100],[53,152],[111,191],[164,161],[190,92],[168,29]],33);
});
detail('moose.n.01',2240,'A little cloud of breath rises from the moose’s nose.',t=>{
  washArt();puff(t,209,95,16);
});
// The feet, not the center of the sprite cell, register each standing pose.
// Airborne poses use a virtual foot line to keep the breast on a single arc.
const robinFootline=[
  [218,317], [218,317], [218,317], [218,317],
  [218,295], [219,306], [204,280], [214,288],
  [218,305], [218,317], [218,317], [218,317]
];
const robinDuration=3240;
sheetOf['accent-robin.n.01']='robin';
detail('robin.n.01',robinDuration,'The robin blinks, looks down, hops with its wings open, then puffs its orange breast.',t=>{
  const ms=t*robinDuration;
  // Brief holds make the glance, weight transfer and two calls readable.
  const n=indexAt(ms,[285,367,606,722,1000,1130,1215,1375,1460,1560,
                       1720,1900,2080,2210,2330,2410,2530,2710,2800]);
  const frame=[0,1,0,2,3,4,5,6,7,8,2,9,10,11,10,11,10,9,1,0][n];
  const u=clamp((ms-1130)/330);
  const lift=4*u*(1-u);
  const x=107+62*u, y=209;
  const [ax,ay]=robinFootline[frame];
  groundShadow(x,y+1,47-17*lift,.24-.19*lift);
  pose(x,y-44*lift,.105*lift*(u-.5),.665,()=>{
    region('robin',[(frame%4)*362,Math.floor(frame/4)*362,362,362],-ax,-ay,362,362);
  });
});
// A perched animal moves against a fixed support. Reuse the original
// toes and twig for every exposure, leaving the blue flight feathers free.
const parrotDuration=3370;
const parrotPoses=[
  // Start time in ms, cell in the 4 x 3 sheet.
  [0,0],[245,1],[330,0],                         // blink
  [520,2],[636,3],[974,2],                      // inquisitive tilt
  [1102,4],[1230,5],[1495,4],[1580,6],          // preen and fluff
  [1760,7],[1870,8],[2050,7],[2155,9],[2250,6], // wing fan
  [2380,0],[2515,10],[2610,11],[2725,10],[2800,0],
  [2980,1],[3065,0]
];
sheetOf['accent-parrot.n.01']='parrot';
detail('parrot.n.01',parrotDuration,'The parrot tilts its head, preens its shoulder and spreads a blue wing on its perch.',t=>{
  const ms=t*parrotDuration;
  let frame=0;
  for(const [at,cell] of parrotPoses){
    if(ms<at)break;
    frame=cell;
  }
  const x=(frame%4)*362, y=Math.floor(frame/4)*362;
  pose(125,120,0,.69,()=>{
    pen.translate(-181,-181);
    region('parrot',[x,y,362,362],0,0,362,362);
    // Follow the lower belly and avoid cutting across the trailing wing.
    pen.clip(new Path2D('M141 239 L169 223 Q186 186 230 192 L281 198 V264 H141Z'));
    pen.globalCompositeOperation='source-over';
    region('parrot',[0,0,362,362],0,0,362,362);
  });
});
detail('lizard.n.01',1860,'A tiny forked tongue flicks out twice.',t=>{
  washArt();
  const a=pulse(clamp((t-.1)/.32))+pulse(clamp((t-.53)/.34));
  if(a>.01){
    stroke([[214,62],[214+21*a,62-5*a],[214+27*a,62-10*a]],'#94495b',2.35);
    stroke([[214+21*a,62-5*a],[214+28*a,62-4*a]],'#94495b',1.55);
  }
});
detail('piglet.n.01',1680,'The piglet gives its curled tail two quick wiggles.',t=>{
  cut('M0 0H240V240H0V83L33 83L50 74L63 57L0 54Z');
  pivot(46,79,.42*Math.sin(TAU*3*t)*pulse(t),()=>cut('M23 56H55L49 76L37 85L21 80Z'));
});
// Each pose is painted as a whole animal. Register on the seated haunch,
// keeping the same grounded hind feet and paddle tail throughout the action.
const beaverDuration=3430;
const beaverPoses=[
  [0,0],[232,1],[321,0],[545,2],                  // blink, inspect the twig
  [805,3],[931,4],[1040,5],[1170,6],[1320,8],     // lift, gnaw and release
  [1490,5],[1610,6],[1690,7],[1840,6],[1960,8],   // second bite
  [2150,4],[2260,3],[2380,9],[2540,11],           // lower the twig
  [2700,10],[2950,11],[3050,1],[3140,0]           // sniff and settle
];
sheetOf['accent-beaver.n.01']='beaver';
detail('beaver.n.01',beaverDuration,'The beaver lifts a twig in its paws, takes two bites and looks up.',t=>{
  const ms=t*beaverDuration;
  let frame=0;
  for(const [at,cell] of beaverPoses){
    if(ms<at)break;
    frame=cell;
  }
  const col=frame%4,row=Math.floor(frame/4);
  pose(122,121,0,.697,()=>{
    pen.translate(-181,-174);
    // Correct the small offsets between columns of the watercolor sheet.
    region('beaver',[col*362,row*362,362,362],col*2,row===2?-2:0,362,362);
    layer(()=>{
      pen.clip(new Path2D('M0 207L100 207Q142 245 195 249L331 254L362 362H0Z'));
      region('beaver',[0,0,362,362],0,0,362,362);
    });
    // A curl breaks loose at contact, then falls under gravity.
    for(const [start,dx,spin] of [[1195,38,5],[1650,58,8]]){
      const u=(ms-start)/535;
      if(u<=0||u>=1)continue;
      pose(275+dx*u+6*Math.sin(u*TAU),169-14*u+146*u*u,spin*u,1,()=>{
        pen.globalAlpha=windowed(u,0,.1)*(1-windowed(u,.74,1));
        pen.globalCompositeOperation='source-over';
        pen.beginPath();pen.moveTo(-6,-1);pen.quadraticCurveTo(-1,4,5,-2);
        pen.lineTo(3,2);pen.quadraticCurveTo(-1,5,-6,0);
        pen.fillStyle='#d59553';pen.fill();
        pen.strokeStyle='#ae7238';pen.lineWidth=.7;pen.stroke();
      });
    }
  });
});
// Give the eagle a deliberate scan and a single stretch on the perch.
// Paint the supporting toes and stone from one exposure throughout.
const eagleDuration=3460;
const eaglePoses=[
  [0,0],[265,1],[350,0],                           // blink
  [515,2],[685,3],[1080,2],[1210,0],[1390,4],       // look around and down
  [1600,5],[1740,6],[1840,7],[1950,8],              // unfurl
  [2270,7],[2380,9],[2510,6],[2610,5],[2720,10],    // tuck the primaries
  [2920,11],[3210,0]
];
sheetOf['accent-eagle.n.01']='eagle';
detail('eagle.n.01',eagleDuration,'The eagle looks around, stretches one wing and folds it back while gripping the rock.',t=>{
  let frame=0;
  for(const [at,cell] of eaglePoses){
    if(at>t*eagleDuration)break;
    frame=cell;
  }
  const x=frame%4*362, y=Math.floor(frame/4)*362;
  // The horizontal wing crosses the boundary between cells 6 and 7.
  const left=frame===7?-14:0;
  const width=frame===6?347:362-left;
  pose(114,122,0,.664,()=>{
    pen.translate(-181,-178);
    region('eagle',[x+left,y,width,362],left,0,width,362);
    layer(()=>{
      pen.clip(new Path2D('M151 274L182 255L213 257L240 255L322 271V350H103V309Z'));
      region('eagle',[0,0,362,362],0,0,362,362);
    });
  });
});
// Buildings and landscape
detail('pigpen.n.01',2150,'A pig stirs up dust inside the pen.',t=>{
  focus(t,110,130,.036);
  layer(()=>{for(let j=0;j<9;j++){
    const u=clamp((t-j*.053)/.51);
    speck(103+(j%2?-1:1)*u*(21+j),136-4*u*(1-u)*(j+10),1.4+j%3*.78,'#805329',pulse(u));
  }});
});
detail('firehouse.n.01',1970,'The lights of the parked fire engine come on.',t=>{
  washArt();flash(186,142,17,.86*pulse(t));flash(171,145,12,.9*pulse(t));
  for(const x of [176,202])flash(x,185,13,.9*windowed(t,.35,.78));
});
detail('trophy.n.01',1970,'The gold cup catches a traveling glint.',t=>{
  washArt();sweep(t,49,66,139,22,14,83,-.31,.9);flash(117,136,17,.72*pulse(clamp((t-.49)/.49)));
});
detail('farmyard.n.01',2320,'A leaf blows across the open yard past the hen.',t=>{
  washArt();layer(()=>drift(40+133*ease(t),156+34*t-10*Math.abs(Math.sin(3*Math.PI*t)),t*8,.88));
});
detail('farmhouse.n.01',2350,'Warm lights come on in the farmhouse windows.',t=>{
  washArt();litWindow(t,71,87,13,27);litWindow(windowed(t,.28,.9),90,87,13,27);
  litWindow(windowed(t,.53,1),172,99,11,21);
});
detail('rooftop.n.01',2230,'One leaf tumbles down the tiles and slips off the roof.',t=>{
  washArt();const u=windowed(t,.05,.92);
  layer(()=>drift(45+104*u,76+113*u+33*u**9-8*Math.abs(Math.sin(u*4*Math.PI)),u*12,.96));
});
detail('path.n.01',2410,'A trail of footprints leads around the bend.',t=>{
  washArt();
  const marks=[[94,192],[106,175],[93,158],[99,144],[115,133],[116,118],[130,109],[142,98],[141,85],[131,75],[114,66],[111,54],[122,47],[137,42]];
  layer(()=>marks.forEach(([x,y],j)=>{
    const a=windowed(t,j*.057,j*.057+.11);
    if(a<=0)return;
    const next=marks[j+1]||[153,37];
    pose(x,y,Math.atan2(next[0]-x,y-next[1]),(1-.044*j)*a,()=>{
      pen.fillStyle='#945d32aa';pen.beginPath();pen.ellipse(0,1,2.1,4,0,0,TAU);pen.fill();
      for(let k=0;k<4;k++)speck(k*1.36-2,-4+.18*k*k,.73,'#8a542dbb');
    });
  }));
});
detail('field.n.01',2450,'A breeze travels in waves through the field.',t=>{
  washArt();layer(()=>{
    for(let j=0;j<156;j++){
      const x=22+j*79%190,y=117+j*113%78-Math.abs(x-115)*.13;
      const sway=pulse(clamp((t-x/350)/.41));
      pen.globalAlpha=.8*sway;
      pen.beginPath();pen.moveTo(x,y);pen.quadraticCurveTo(x+2,y-10,x+12*sway,y-16);
      pen.lineWidth=1.2;pen.strokeStyle=j%2?'#80772d':'#fff2a2';pen.stroke();
    }
  });
});
detail('driveway.n.01',2290,'The parked car’s lights reflect along the driveway.',t=>{
  washArt();
  const u=windowed(t,.18,.35)*(1-windowed(t,.7,.96));
  for(const x of [130,183]){
    flash(x,126,11,u);flash(x,164,1,.48*u,15,38);
  }
});
detail('branch.n.01',2100,'The branch dips with the weight of its acorn.',t=>bobble(t,23,91,.102));
detail('treetop.n.01',2350,'A little leaf drifts down from the top of the tree.',t=>{
  washArt();const a=windowed(t,.06,.95);
  layer(()=>drift(126+95*a+11*Math.sin(3*TAU*a),49+117*a-22*Math.sin(Math.PI*a),8*a,1.06));
});
// Play the eight finished watercolor poses without rotating or rebuilding
// any chair parts. The horizontal offsets keep the runners from sliding.
const rockerDuration=3560;
const rockerOffsets=[-22,-19,-10,0,8,19,26,31];
const rockerFloor=[419,418,417,417,859,857,855,855];
const rockerFrames=[
  [0,3],[145,4],[223,5],[308,6],[414,7],
  [620,6],[725,5],[803,4],[881,3],[962,2],[1044,1],[1156,0],
  [1370,1],[1480,2],[1584,3],[1690,4],[1820,5],
  [2060,4],[2205,3],[2345,2],[2500,1],
  [2690,2],[2850,3],[3000,4],[3240,3]
];
sheetOf['accent-porch.n.01']='porch';
detail('porch.n.01',rockerDuration,'An empty rocking chair rocks on the porch, then settles.',t=>{
  pen.drawImage(images.porch,0,0,240,240);
  let frame=3;
  for(const [start,index] of rockerFrames){
    if(t*rockerDuration<start)break;
    frame=index;
  }
  const x=Math.round((frame%4)*443.5), y=frame<4?0:444;
  pose(0,0,0,240/418,()=>{
    const d=frame-3;
    groundShadow(261,284,65,.18);
    groundShadow(240+d*3.2,278-d,24,.36);
    groundShadow(282+d*3.2,286,22,.44);
    layer(()=>region('rocking',[x,y,443,443],200+.30*rockerOffsets[frame],
      286-.30*(rockerFloor[frame]-y),132.9,132.9));
  });
});
// Body parts and clothing
// Six paintings share the same inner corner. Close quickly, hold the
// lashes together for a beat, then ease back to the open pose.
const blinkDuration=1550;
sheetOf['accent-eyelash.n.01']='eyelash';
detail('eyelash.n.01',blinkDuration,'The eyelashes sweep down as the eye blinks and opens again.',t=>{
  const phase=indexAt(t*blinkDuration,[380,426,465,502,538,650,692,740,796,868]);
  const frame=phase<=5?phase:10-phase;
  const x=frame%3*512, y=Math.floor(frame/3)*512;
  region('eyelash',[x,y,512,512],0,0,240,240);
});
detail('wrist.n.01',1870,'The hand bends where it meets the forearm.',t=>{
  const joint='M0 53L118 79Q142 84 149 112L124 215L0 240Z';
  pivot(130,95,-.21*Math.sin(TAU*t)*pulse(t),()=>cut(joint));
  pen.globalCompositeOperation='source-over';
  cut('M0 0H240V226L144 114Q136 89 108 83H0Z');
});
detail('freckle.n.01',2200,'A little turn brings the freckles on the cheek into the light.',t=>{
  focus(t,101,123,.113,.038);sweep(t,61,123,70,-7,24,20,0,.34);
});
detail('fingertip.n.01',1810,'The ladybug pauses and tests the very tip of the finger.',t=>{
  focus(t,130,61,.095,.022);
  layer(()=>{
    const a=3*Math.sin(4*TAU*t)*pulse(t);
    stroke([[148,38],[155,33+a],[159,34+a]],'#47321c',.92);
    stroke([[147,39],[155,40-a],[157,43-a]],'#47321c',.85);
  });
});
detail('earlobe.n.01',2090,'A slight tilt brings the soft lobe into view.',t=>focus(t,90,153,.087,-.058));
detail('scarf.n.01',2320,'A breeze stirs the wool fringe.',t=>{
  washArt();layer(()=>{
    for(let j=0;j<18;j++){
      const x=j<9?30+j*6:122+(j-9)*7,y=j<9?146+j*2:181-(j-9)*1.5;
      const v=Math.sin(TAU*t*1.5-j*.2)*pulse(t);
      pen.beginPath();pen.moveTo(x,y);pen.quadraticCurveTo(x+4*v,y+18,x+12*v+(j<9?-5:10),y+30);
      pen.lineCap='round';pen.strokeStyle=j%2?'#d79739':'#f1bf64';pen.lineWidth=1.8;pen.stroke();
    }
  });
});
detail('vest.n.01',1950,'The buttons catch the light one after another.',t=>{
  washArt();[100,127,154,180].forEach((y,i)=>flash(125,y,12,.96*pulse(clamp((t-.175*i)/.42))));
});
detail('ribbon.n.01',2210,'The two tails of the bow sway below the knot.',t=>{
  const v=pulse(t)*Math.sin(t*TAU);
  pivot(98,89,.15*v,()=>cut('M0 95L87 73L111 74L104 142L71 225H0Z'));
  pivot(138,87,-.2*v,()=>cut('M122 72L166 92H228V240H133Z'));
  pen.globalCompositeOperation='source-over';
  cut('M0 0H240V91L165 94L136 87L125 89L91 79L40 103H0Z');
});
detail('ponytail.n.01',2010,'The ponytail sways from its tie.',t=>{
  const border='M0 0H90L98 40L83 61Q81 75 90 90L97 127L87 157L89 182L65 210H0Z';
  // A clean parting follows the inner edge from the elastic to the hair ends.
  pen.save();
  const outside=new Path2D(border);outside.rect(0,0,240,240);
  pen.clip(outside,'evenodd');washArt();pen.restore();
  pen.globalCompositeOperation='source-over';
  pivot(94,48,.072*(.4+Math.sin(TAU*1.3*t))*pulse(t),()=>{
    cut('M0 0H89L98 40L84 61Q82 74 95 87L99 126Q99 153 89 174L82 192L66 208H0Z');
  });
  cut('M85 52Q100 40 97 28L106 26L114 38L103 56L90 59Z');
});
// Three isolated slices slip off a small stack. Keep the intact
// cucumber fixed and always render the nearest slice last.
sheetOf['accent-cucumber.n.01']='cucumber';
const slices=[
  // cell, release time, center on stack, center at rest, radius
  [2,.37,166,150,190,150,34],
  [1,.23,159,142,150,161,37],
  [0,.09,152,134,107,181,41],
];
detail('cucumber.n.01',2190,'Three cucumber slices fan out, showing their pale centers and tiny seeds.',t=>{
  region('cucumber',[0,0,1254,790],-1,33,228,143.64);
  for(const [cell,delay,x0,y0,x1,y1,r] of slices){
    const u=clamp((t-delay)/.47);
    const slide=ease(u);
    const x=x0+(x1-x0)*slide;
    // The upper slices drop farther. Each slows as its lower rim meets
    // the surface and makes a short final roll before coming to rest.
    const fall=clamp(u/.76);
    const drop=fall*fall;
    const settle=clamp((u-.76)/.24);
    const y=y0+(y1-y0)*drop-(2-cell)*1.15*pulse(settle);
    const spin=(x1-x)/r*.58;
    const tilt=(2-cell)*.23*pulse(fall);
    groundShadow(x,y+r*.91,r*.88,.15*drop);
    pose(x,y,spin,1,()=>{
      pen.globalCompositeOperation='source-over';
      pen.scale(1,Math.cos(tilt));
      pen.shadowColor='#42472138';
      pen.shadowBlur=5+5*(1-drop);
      pen.shadowOffsetY=3+5*(1-drop);
      region('cucumber',[cell*418,800,418,418],-r*1.1,-r*1.1,r*2.2,r*2.2);
    });
  }
});
detail('celery.n.01',1990,'The leafy tops tip and spring back.',t=>bobble(t,57,219,.083));
detail('mustard.n.01',2110,'A glint travels down the spoon to the yellow mustard.',t=>{
  // The plate and spoon overlap in the painting, so the glint follows
  // the spoon from handle to dollop instead of pulling the dish with it.
  washArt();pathOfLight(t,[[216,131],[185,150],[160,164],[130,187],[95,200]],19);
});
detail('onion.n.01',2410,'Light traces the pale curved layers of the onion.',t=>{
  washArt();
  layer(()=>{
    for(let j=0;j<4;j++){
      const a=windowed(t,.12*j,.45+.12*j);
      pen.beginPath();pen.ellipse(157,150,17+8*j,29+8*j,.63,.2,.2+a*3.43);
      pen.globalAlpha=pulse(clamp((t-j*.11)/.64));
      pen.lineWidth=1.8;pen.strokeStyle='#c18a3e';pen.stroke();
    }
  });
});
detail('crust.n.01',2160,'A few crumbs break off the crust and tumble down.',t=>{
  washArt();layer(()=>{for(let i=0;i<6;i++){
    const u=clamp((t-.08*i)/.46);
    const y=156+5*i+u*u*(44-4*i)-6*Math.sin(Math.PI*u);
    pose(190-14*i+16*u,y,7*u,.36*ease(u*6),()=>region('art',[277,309,56,30],-10,-6,20,12));
  }});
});
detail('peppermint.n.01',2070,'The sprig nods and a dewdrop shines on the leaves.',t=>{
  bobble(t,82,191,.085);flash(154,61,11,.89*pulse(t));
});
detail('crumb.n.01',2040,'A few tiny flakes fall from the crumb.',t=>{
  focus(t,159,77,.045);layer(()=>{for(let n=0;n<5;n++){
    const a=clamp((t-.11*n)/.52);
    pose(179-6*n+18*a,86+91*a*a,5*a+n,1,()=>{
      pen.globalAlpha=pulse(a);pen.fillStyle=n%2?'#d48737':'#e4a842';
      pen.fillRect(-3,-2.5,6.8,5.3);
    });
  }});
});
detail('leftovers.n.01',2240,'A wisp of steam rises from the food in its open container.',t=>{
  washArt();puff(t,106,92,21);puff(windowed(t,.18,1),134,89,17);
});
// Home and everyday objects
detail('footstool.n.01',1920,'The view moves closer to the small stool in front of the chair.',t=>{
  focus(t,128,169,.105);flash(148,169,1,.28*pulse(t),56,24);
});
detail('lampshade.n.01',2260,'The lamp brightens and a soft pool of light spreads underneath.',t=>{
  washArt();const v=windowed(t,.08,.48)*(1-.22*windowed(t,.58,.86));
  flash(114,132,1,.75*v,95,81);flash(120,176,1,.9*v,92,36);
  layer(()=>{pen.globalAlpha=v;
    pen.save();pen.translate(121,201);pen.scale(1,.27);
    const h=pen.createRadialGradient(0,0,0,0,0,98);h.addColorStop(0,'#ffce6d88');h.addColorStop(1,'#ffe1a300');
    pen.fillStyle=h;pen.fillRect(-98,-98,196,196);pen.restore();
  });
});
detail('birdcage.n.01',2550,'The cage swings gently on its hanging ring.',t=>{
  pivot(120,25,.088*Math.sin(t*TAU*1.45)*Math.sin(Math.PI*t),washArt);
});
detail('bookcase.n.01',1980,'One blue spine comes forward and settles back into the row.',t=>{
  washArt();
  // Use the blue spine itself as the reference point, keeping shelf edges visible.
  const d=pulse(t);
  layer(()=>{
    pen.fillStyle='#57402b';
    pen.fillRect(121,130,14,53);
    pose(128,183+3*d,-.022*d,1+.067*d,()=>{
      region('art',[211,226,24,94],-7,-54,14,54);
    });
  });
});
detail('chalkboard.n.01',2380,'Chalk draws a little leaf on the board.',t=>{
  washArt();
  layer(()=>{
    region('art',[177,238,57,23],145,137,32,12);
    const lines=[[[83,125],[101,99],[120,76],[143,65],[160,58]],[[92,113],[89,95],[98,73],[119,63],[160,58],[150,82],[129,103],[109,109],[92,113]]];
    for(let j=0;j<2;j++){
      const ps=lines[j],u=windowed(t,j ? .36 : .04,j ? .91 : .36)*(ps.length-1);
      for(let i=1;i<ps.length&&i-1<u;i++){
        const start=ps[i-1],end=ps[i],a=clamp(u-i+1);
        const p=start.map((v,k)=>v+(end[k]-v)*a);
        stroke([start,p],'#fff8ded9',2.3);
        if(a<1){
          pen.save();
          pen.beginPath();pen.roundRect(p[0]-1,p[1]-3,22,5,2);pen.clip();
          region('art',[255,244,49,13],p[0]-1,p[1]-3,22,5);
          pen.restore();
        }
      }
    }
  });
});
detail('calendar.n.01',2260,'The date marker advances along the calendar.',t=>{
  washArt();
  layer(()=>{
    region('art',[208,245,22,22],138,140,14,14);
    const step=indexAt(t,[.18,.37,.56,.75]);
    const x=[64,84,104,125,145][step];
    speck(x,147,5.1,'#cd4e36');
  });
});
detail('newspaper.n.01',1930,'The folded paper rocks gently as a highlight follows its crease.',t=>{
  bobble(t,100,184,.04);sweep(t,69,78,113,77,20,73,-.31,.53);
});
detail('bandage.n.01',1910,'The view settles on the soft pad between the sticky ends.',t=>{
  focus(t,124,118,.091);flash(123,118,1,.96*pulse(t),50,26,-.51);
});
// Listening and social scenes keep the existing spoken word and definition.
// These movements suggest the action without adding synthetic sound effects.
detail('snore.v.01',2550,'The sleeping kitten breathes softly in two slow pulses.',t=>{
  const a=.5-.5*Math.cos(2*TAU*t);
  pose(121,173,0,1+.028*a,()=>{pen.translate(-121,-173);washArt()});
  if(t<.5)breeze(2*t,71,104,3,-1);else breeze(2*t-1,71,104,3,-1);
});
detail('whistle.v.01',1890,'A little breath curls away from the pursed lips.',t=>{
  washArt();breeze(t,159,106,12);
});
detail('squeak.v.01',1630,'The mouse lifts its nose and two quick puffs follow.',t=>{
  const f=clamp((t-.02)/.47),g=clamp((t-.48)/.42);
  pivot(117,198,-.048*(pulse(f)+pulse(g)),washArt);
  breeze(f,168,62,4);breeze(g,168,62,4);
});
detail('wavy.adj.01',2230,'A highlight follows the dips and rises of the ribbon.',t=>{
  washArt();pathOfLight(t,[[203,74],[163,63],[136,97],[97,112],[62,99],[31,106],[14,139],[35,161],[80,141],[128,155],[168,126],[210,139],[189,179],[150,201]],29);
});
// The head leads the shake and the coat follows. Register the drawings
// by the near front paw so the kitten keeps its weight on the ground.
const kittenDuration=3130;
const kittenPoses=[
  [0,0],[360,1],[745,2],                 // listen, cock the head, eyes shut
  [880,3],[973,4],[1057,5],[1140,4],     // shake, loose fur trailing
  [1218,3],[1295,4],[1370,5],[1450,6],   // the ruff fluffs out
  [1670,7],[1980,8],[2195,9],[2420,8],   // open eyes, curl the tail
  [2570,10],[2740,11],[2940,0]           // blink and rest
];
const kittenPaws=[
  [236,325],[234,325],[223,325],[221,325],
  [236,320],[231,320],[225,320],[221,320],
  [236,322],[231,322],[225,322],[221,322]
];
sheetOf['accent-furry.adj.01']='furry';
detail('furry.adj.01',kittenDuration,'The kitten shakes its fluffy coat, curls its tail and blinks.',t=>{
  let frame=0;
  for(const [start,index] of kittenPoses){
    if(t*kittenDuration<start)break;
    frame=index;
  }
  const [x,y]=kittenPaws[frame];
  const col=frame%4,row=Math.floor(frame/4);
  pose(154,219,0,.68,()=>{
    region('furry',[col*362,row*362,362,362],-x,-y,362,362);
  });
});
// Hold the expression longer than the gesture. The feet and contact
// shadow share a single exposure below the lowest point of the paws.
const grumpyDuration=3050;
sheetOf['accent-grumpy.adj.01']='grumpy';
detail('grumpy.adj.01',grumpyDuration,'The bear glances sideways, folds its arms, huffs and settles into a frown.',t=>{
  const frame=indexAt(t*grumpyDuration,[
    235,500,                    // glance and lower the brows
    770,870,975,1070,1170,      // lift the paws and fold the arms
    1530,1820,2070,2230         // look away, huff, tuck the chin, glare
  ]);
  const x=(frame%4)*362,y=Math.floor(frame/4)*362;
  pose(118,120,0,.694,()=>{
    pen.translate(-181,-181);
    region('grumpy',[x,y,362,362],0,0,362,362);
    layer(()=>{
      pen.clip(new Path2D('M0 290Q181 300 362 290V362H0Z'));
      region('grumpy',[0,0,362,362],0,0,362,362);
    });
  });
});
// Roll the grain around the axle, leaving each hub, beveled rim and
// painted contact shadow attached to the chassis. The two wheel faces
// have different projections because the rear axle is farther away.
const truckWheels=[
  [168,281,40,-7,-3,52],
  [330,256,30,-5,-3,43]
];
function wheelFace([x,y,a,b,c,d],angle){
  const det=a*d-b*c;
  layer(()=>{
    // In wheel coordinates the foreshortened face is a unit circle.
    pen.transform(a,b,c,d,x,y);
    pen.beginPath();
    pen.arc(0,0,.955,0,TAU);
    pen.arc(0,0,.475,0,TAU,true);
    pen.clip('evenodd');
    pen.rotate(angle);
    pen.save();
    pen.transform(d/det,-b/det,-c/det,a/det,0,0);
    pen.drawImage(images.art,-x,-y,418,418);
    pen.restore();
    // A small knot and grain lines turn with each wooden disk.
    pen.globalAlpha=.44;
    pen.strokeStyle='#885126';pen.lineWidth=.021;
    for(const r of [.062,.114,.163]){
      pen.beginPath();pen.ellipse(.68,.065,r*.67,r*1.58,.06,0,TAU);pen.stroke();
    }
    speck(.68,.065,.044,'#956235',.74);
  });
}
detail('wooden.adj.01',2210,'The wooden truck rolls forward, its wheels turn and it coasts to a stop.',t=>{
  // A short push followed by rolling resistance. Project rigid travel
  // toward the viewer along the axle line, including the painted shadow.
  const u=clamp((t-.07)/.80);
  const lead=.23;
  const distance=u<lead ? u*u/lead : 1-(1-u)**2/(1-lead);
  const depth=.122*(1-distance);
  const scale=1/(1+depth);
  const vanishingX=1065, horizon=116;
  pose(120,120,0,240/418,()=>{
    pen.translate(-221,-208);
    pen.translate(vanishingX,horizon);
    pen.scale(scale,scale);
    pen.translate(-vanishingX,-horizon);
    pen.drawImage(images.art,0,0,418,418);
    // Both axles rotate by the same angle for equal rolling radii.
    const angle=-distance*.122*(vanishingX-168)/40;
    for(const wheel of truckWheels)wheelFace(wheel,angle);
  });
});
detail('friendship.n.01',2500,'The friends sway together with arms around each other.',t=>{
  bobble(t,112,212,.034);flash(116,57,66,.22*pulse(t));
});
detail('thankful.adj.01',2410,'Light moves from the gift to the child’s smile.',t=>{
  focus(t,119,106,.046);sweep(t,136,153,3,-72,41,30,0,.4);
});
detail('mistake.n.01',2000,'The view moves down to the mismatched shoes.',t=>{
  focus(t,114,192,.098);
  const a=windowed(t,.12,.69);
  flash(92+42*a,191,31,.69*pulse(t));
});
// Eye landmarks in each of the ten 192 px flight exposures. The
// folded recovery stroke is faster than the long, extended downstroke.
const hawkEyes=[
  [143,104],[140,104],[129,104],[136,105],[133,105],
  [139,92],[136,92],[128,94],[137,94],[139,94]
];
const flightDuration=3840;
sheetOf['accent-adventure.n.01']='hawk';
detail('adventure.n.01',flightDuration,'A hawk beats its wings, rises over the mountain and glides into the distance.',t=>{
  washArt();
  // Two strokes on approach, a short coast and a final push up to the ridge.
  const ms=t*flightDuration;
  const cycles=ms<1220?clamp((ms-135)/1085)*2 : 2+clamp((ms-1480)/580);
  const phase=cycles%1;
  const frame=[2,3,4,5,6,7,8,9,0,1][indexAt(phase,[.12,.23,.34,.45,.54,.62,.70,.8,.9])];
  const [ex,ey]=hawkEyes[frame];
  const x=-20+320*t-39*t*t;
  const y=37-35*windowed(t,.04,.665)+24*windowed(t,.68,1);
  const pitch=.14-.23*pulse(clamp(t/.665))+.21*pulse(clamp((t-.68)/.32));
  const size=.214-.079*ease(t);
  pose(x,y+1.25*Math.sin(phase*TAU),pitch,size,()=>{
    pen.globalAlpha=windowed(t,.01,.13)*(1-windowed(t,.86,.99));
    region('hawk',[(frame%5)*192,frame<5?0:192,192,192],-ex,-ey,192,192);
  });
});
detail('laughter.n.01',1900,'The friends rock back with two little laughs.',t=>{
  const v=pulse(clamp((t-.09)/.31))+.87*pulse(clamp((t-.42)/.41));
  pose(120,212,.013*v,1+.056*v,()=>{pen.translate(-120,-212);washArt()});
});
detail('argue.v.01',2060,'The teddy catches the light between two people who disagree.',t=>{
  focus(t,132,130,.093);sweep(t,79,134,85,-5,31,30,-.24,.39);
});
// Keep the milk, its shadow and the table grain together in each
// exposure. The tip happens quickly, then the spreading pool slows.
const spillDuration=2790;
sheetOf['accent-accident.n.01']='accident';
detail('accident.n.01',spillDuration,'A child reaches out and accidentally tips a cup. Milk spills across the table.',t=>{
  const frame=indexAt(t*spillDuration,[
    335,535,685,785,860,953,1080,1240,1440,1680,1960
  ]);
  const x=frame%4*362,y=Math.floor(frame/4)*362;
  region('accident',[x,y,362,362],-2,-2,244,244);
});
// The fist and handle travel together around the hub. The jacket pivots
// at the shoulder, with the striped sleeve joining elbow to wrist.
sheetOf['accent-captain.n.01']='helm-clear';
detail('captain.n.01',2630,'The captain makes a small turn of the ship’s wheel and steadies the helm.',t=>{
  const key='helm-clear';
  const turn=9-14*windowed(t,.065,.47)+15.5*windowed(t,.53,.89)-1.5*windowed(t,.89,1);
  const angle=turn*Math.PI/180;
  // On the half-size grip layer the cuff (356,322) is offset (85,-290)
  // from the wheel axle, and the painted elbow is at (558,445).
  const wristX=390+85*Math.cos(angle)+290*Math.sin(angle);
  const wristY=746+85*Math.sin(angle)-290*Math.cos(angle);
  // The sleeve turns inward as the forearm comes across the chest.
  const swing=(10.5-turn)*.019;
  const elbowX=585+97*Math.cos(1.33+swing),elbowY=460+97*Math.sin(1.33+swing);
  const reach=Math.hypot(elbowY-wristY,elbowX-wristX);
  const forearm=Math.atan2(elbowY-wristY,elbowX-wristX);
  const coat=()=>region(key,[0,0,724,724],0,0,724,724);
  const grip=()=>region(key,[1448,0,724,724],0,0,724,724);
  pose(0,0,0,240/724,()=>{
    layer(()=>{
      pen.save();
      pen.clip(new Path2D('M0 0H724V385Q620 421 610 463L595 531L538 710H0Z'));
      coat();
      pen.restore();
      // Swing the jacket from its shoulder seam. Bury the lower edge inside the elbow.
      pose(585,460,swing,1,()=>{
        pen.translate(-585,-460);
        pen.clip(new Path2D('M540 474Q580 395 611 413C651 439 656 493 638 533Q611 564 562 568Z'));
        coat();
      });
      // Foreshorten only along the sleeve, keeping the cuff width constant.
      pose(wristX,wristY,forearm,.5,()=>{
        pen.scale(2*reach/Math.hypot(202,123),1);
        pen.rotate(-Math.atan2(123,202));
        pen.translate(-356,-322);
        pen.clip(new Path2D('M319 297L724 288V680H303L276 433Q355 380 319 297Z'));
        grip();
      });
      pose(390,746,angle,1,()=>{
        pose(0,-232,0,.5,()=>{
          pen.translate(-186,-438);
          pen.clip(new Path2D('M0 0H323L342 303C389 315 387 409 341 452L293 448L0 453Z'));
          grip();
        });
        region(key,[724,125,724,599],-361,-232,724,599);
      });
    });
    // The portrait ends at the axle with a soft edge like the source wash.
    layer(()=>{
      const wash=pen.createLinearGradient(0,676,0,712);
      wash.addColorStop(0,'#fff0');wash.addColorStop(1,'#fff');
      pen.fillStyle=wash;pen.fillRect(-100,676,930,148);
    });
  });
});
detail('pebble.n.01',2240,'The leaf beside the smooth pebble lifts in a breeze.',t=>{
  const leaf='M159 169L171 158L175 151L182 143H216V188H159Z';
  const rest=new Path2D(leaf);rest.rect(0,0,240,240);
  pen.save();pen.clip(rest,'evenodd');washArt();pen.restore();
  pivot(163,170,-.34*pulse(t),()=>{
    pen.clip(new Path2D(leaf));washArt();
  });
});
for(const [id,{ms,description,paint}] of accents){
  const key='accent-'+id;
  if(plan[id])throw Error('Repeated animation for '+id);
  plan[id]=[key,ms,description];
  stories[key]=t=>pose(168,40,0,1.8,()=>paint(t));
}
