// Coordinates are measured on the approved 768 x 512 illustration area.
// Each function is seekable. World positions use elapsed time, never frame count.
const pen=canvas.getContext('2d',{alpha:false});
const images={}, TAU=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
function ease(x){x=clamp(x);return x*x*(3-2*x)}
function windowed(t,a,b){return ease((t-a)/(b-a))}
const pulse=t=>Math.sin(Math.PI*t)**2;
function pose(x,y,rotation,scale,draw){
  pen.save();pen.translate(x,y);pen.rotate(rotation);pen.scale(scale,scale);draw();pen.restore();
}
function region(source,box,x,y,w,h){
  const img=images[source], [sx,sy,sw,sh]=box;
  pen.drawImage(img,sx,sy,sw,sh,x,y,w,h);
}
function plate(key,x,y,angle,scale){
  pose(x,y,angle,scale,()=>pen.drawImage(images[key],-384,-256,768,512));
}
// A texture region can carry a contour where it touches its neighbour.
function piece(key,box,path){
  pen.save();
  if(path)pen.clip(new Path2D(path));
  const factor=images[key].naturalWidth===1536?2:1;
  region(key,box.map(v=>v*factor),...box);
  pen.restore();
}
function pivot(x,y,angle,draw){
  pose(x,y,angle,1,()=>{pen.translate(-x,-y);draw()});
}
function simple(key,t){
  plate(key,384+6*Math.sin(TAU*t)*pulse(t),256-31*pulse(t),.036*Math.sin(TAU*t),.86);
}

// Wing poses have measured midpoint-between-eyes anchors. Equal grid origins
// would leave the face wandering as the primaries spread and retract.
const owlFrames=[
  [6,0,569,373,272,143],[590,0,581,380,850,143],
  [1195,0,570,405,1441,142],[41,461,496,410,268,549],
  [629,465,507,350,850,555],[1216,451,516,345,1440,552]
];
function flutter(t,mode){
  if(mode==='still')return plate('flight',384,256,0,.95);
  if(mode==='simple')return simple('flight',t);
  const progress=clamp((t-.045)/.84);
  const start=.87, travel=windowed(t,0,.98);
  const beat=progress*4;
  const frame=Math.floor(beat%1*6);
  const [x,y,w,h,eyeX,eyeY]=owlFrames[frame];
  const size=start+.17*travel;
  const px=475-142*travel;
  const py=160+14*travel+14*Math.sin(beat*TAU-.7)*pulse(t);
  pose(px,py,-.065*Math.sin(Math.PI*travel),size,()=>{
    region('owl-poses',[x,y,w,h],x-eyeX,y-eyeY,w,h);
  });
  // A down feather tumbles away after the first power stroke.
  const r=windowed(t,.22,.97);
  if(r>0){
    pose(485+114*r+42*Math.sin(2.9*Math.PI*r),290+158*r-15*Math.sin(TAU*r),
        -.48+.88*Math.sin(2.8*Math.PI*r),.96*ease(r*6),()=>{
      region('flight',[216,798,206,176],-51,-44,103,88);
    });
  }
}

const hare=[
  [89,21,414,375,291,376],[659,121,462,260,875,357],
  [1240,19,434,370,1452,213],[15,486,568,318,300,644],
  [686,514,452,340,903,655],[1260,490,450,339,1474,809]
];
function rabbit(n,x,y,s,tilt=0){
  const [l,u,w,h,ax,ay]=hare[n];
  pose(x,y,tilt,s,()=>region('hare-poses',[l,u,w,h],l-ax,u-ay,w,h));
}
function leap(t,mode){
  const u=clamp((t-.27)/.45);
  const x=mode==='still'?384:144+477*u;
  const arc=4*u*(1-u);
  // A grounding shadow fades with height. The log stays put.
  const shadow=pen.createRadialGradient(0,0,0,0,0,1);
  shadow.addColorStop(0,'#81542155');shadow.addColorStop(1,'#81542100');
  pen.save();pen.globalAlpha=mode==='still' ? .25 : 1-.73*arc;pen.translate(x,438);pen.scale(112-37*arc,13);
  pen.fillStyle=shadow;pen.fillRect(-1,-1,2,2);pen.restore();
  region('log',[0,253,418,145],223,343,322,112);
  if(mode==='simple'){
    rabbit(0,x,438-185*arc,.67);return;
  }
  if(mode==='still'){rabbit(3,384,172,.74);return;}
  if(t<.155)rabbit(0,144,438,.67);
  else if(t<.27)rabbit(1,144,438,.65);
  else if(u<.19)rabbit(2,x+15,315-191*arc,.67,-.1+.65*u);
  else if(u<.77)rabbit(3,x,322-192*arc,.65,(u-.5)*.65);
  else if(t<.72)rabbit(4,x-9,322-192*arc,.66,(u-.9)*.42);
  else if(t<.835)rabbit(5,621,438,.69);
  else rabbit(0,621,438,.67);
}

// A suspended basket lags a change in drift. All lines run between actual
// attachment points on the balloon and the moving rim of the basket.
function balloon(t,mode){
  if(mode==='still')return plate('balloon',384,256,0,.94);
  if(mode==='simple')return simple('balloon',t);
  const a=windowed(t,0,.96);
  const gust=Math.sin(TAU*a);
  const swing=.115*gust-.046*Math.sin(2*TAU*a);
  const peek=windowed(t,.25,.53)-.45*windowed(t,.76,.95);
  pose(300+150*a,59-53*a,-.028*gust,.84,()=>{
    pen.translate(-378,0);
    const bx=374+Math.sin(swing)*121, by=332+121*Math.cos(swing);
    piece('balloon',[157,0,442,391],'M163 0H590V277L509 315L493 310L421 370L402 386H349L265 315L232 310L162 270Z');
    pen.lineWidth=1.55;
    for(const [x,y,ex] of [[258,309,-49],[296,303,-40],[331,299,-33],[427,297,33],[454,302,41],[497,308,49]]){
      pen.beginPath();pen.moveTo(x,y);pen.lineTo(bx+ex*Math.cos(swing),by+ex*Math.sin(swing));
      pen.strokeStyle='#b68d56';pen.stroke();
    }

    pose(bx,by,swing,1,()=>{
      pen.beginPath();pen.rect(-75,-75,150,145);pen.clip();
      pen.save();pen.beginPath();pen.rect(-35,-68,70,68);pen.clip();
      pen.translate(-376+3*peek,-412-38*peek);
      piece('balloon',[352,394,52,56]);
      pen.restore();
      pen.translate(-374,-450);
      piece('balloon',[310,447,129,65]);
    });
  });
  // Swallows are deliberately quiet. The rabbit is the second read.
  for(const [x,y,dir,crop] of [[86,225,1,[90,222,48,46]],[680,350,-1,[597,291,47,43]]]){
    pose(x+dir*36*a,y-78*a+11*dir*gust,-.22*dir*gust,1,()=>{
      region('balloon',crop.map(v=>2*v),-23,-22,46,44);
    });
  }
}

function ring(x,y,r,alpha,rgb){
  pen.save();pen.globalCompositeOperation='source-over';pen.globalAlpha=alpha;pen.beginPath();pen.ellipse(x,y,r,r*.195,0,0,TAU);
  pen.lineWidth=3.3;pen.strokeStyle=rgb;pen.stroke();
  pen.translate(0,-2);pen.lineWidth=2.1;pen.strokeStyle='#fffcef';pen.stroke();pen.restore();
}
// Moving beads follow the centerline of an already painted, unbroken
// stream. Honey has a longer easing tail. Water spreads in quicker rings.
// Sample both sides of the stream. The descending swell narrows behind its
// crest, then spreads into the puddle. The underpainting remains visible.
function stream(t,water,loops,alpha){
  const phase=t*(loops+1);
  const center=u=>water ? 204-40*Math.sqrt(u) : 319+1.3*Math.sin(u*TAU);
  const y=u=>water ? 268+77*u : 200+84*u;
  const width=u=>{
    const v=u**.74;
    const swell=(.5+.5*Math.cos(TAU*(v-phase)))**3;
    return (water ? 8+6*swell : 5+9*swell)+7*u**8+(water?0:8*(1-u)**6);
  };
  const band=(left,right,fill,strength)=>{
    pen.beginPath();
    for(let i=0;i<=48;i++){
      const u=i/48;
      pen.lineTo(center(u)+left*width(u),y(u));
    }
    for(let i=48;i>=0;i--){
      const u=i/48;
      pen.lineTo(center(u)+right*width(u),y(u));
    }
    pen.closePath();
    pen.globalAlpha=strength*alpha*.86;
    pen.fillStyle=fill;
    pen.fill();
  };
  pen.save();
  band(-1,1,water?'#6b95ac':'#dd820a',.58);
  band(-.9,.8,water?'#aecddc':'#ffb40f',.77);
  band(-.72,-.51,water?'#ffffff':'#fff4b6',.84);
  band(.18,.51,water?'#ecf6fe':'#ffe46c',.52);
  pen.restore();
}
function flow(t,water){
  const loops=water?6:3;
  pen.globalCompositeOperation='source-over';
  const visible=windowed(t,.02,.15)*(1-windowed(t,.85,1));
  stream(t,water,loops,visible);
  for(let i=0;i<loops;i++){
    const s=t*(loops+1)-i;
    if(s<0 || s>2)continue;
    if(s<1){
      const u=s**(1/.74);
      const y=water?268+77*u:201+82*u;
      const x=water?204-40*Math.sqrt(u):319+1.3*Math.sin(u*TAU);
      const r=(water?7:12)*Math.sin(Math.PI*s)*visible;
      pen.save();pen.translate(x,y);pen.rotate(water ? .32 : 0);pen.scale(1,water ? 2.9 : 1.75);
      pen.beginPath();pen.arc(0,0,r,0,TAU);
      const wash=pen.createRadialGradient(0,0,0,0,0,r+.2);
      wash.addColorStop(0,water?'#ffffffda':'#ffe281');wash.addColorStop(.56,water?'#fff9':'#ffb319dc');
      wash.addColorStop(1,water?'#fff0':'#cc72004d');pen.fillStyle=wash;pen.fill();
      pen.beginPath();pen.arc(-.41*r,-.21*r,r*.21,0,TAU);pen.fillStyle='#fff7ca';pen.fill();pen.restore();
    }else{
      const a=s-1;
      if(water){
        for(let j=0;j<3;j++){
          const life=clamp(a*1.6-j*.1), side=j%2===0?1:-1;
          const height=[25,34,19][j];
          const sx=168+side*(18+life*(22+j*15)), sy=346+6*life-4*height*life*(1-life);
          pen.save();pen.globalAlpha=visible*pulse(life);
          pen.beginPath();pen.ellipse(sx,sy,3.3,5.6,side*.5,0,TAU);
          pen.fillStyle='#6a92a7';pen.fill();
          pen.beginPath();pen.arc(sx-1,sy-2,1.45,0,TAU);pen.fillStyle='#fff';pen.fill();
          pen.restore();
        }
      }
      ring(water?168:318,water?347:283,9+(water?77:64)*Math.sqrt(a),.95*(1-a)*visible,water?'#567b92':'#ad5813');
    }
  }
}
function honey(t,mode){
  pose(384,256,0,.93,()=>{
    pen.translate(-384,-256);
    piece('honey',[100,80,549,421],'M100 204H207L231 179L284 167L315 99L395 120L475 116L561 80H649V501H100Z');
    if(mode==='story')flow(t,false);
    pen.globalCompositeOperation='multiply';
    for(const [x,y,sign,rect] of [[208,124,-1,[148,71,124,107]],[429,63,1,[379,3,102,112]]]){
      const a=mode==='still'?0:pulse(t);
      const u=t*TAU;
      const tx=x+a*sign*(25+15*Math.cos(u)),ty=y+a*(8+14*Math.sin(2*u+sign));
      pose(tx,ty,.23*a*Math.sin(u+sign),1,()=>{
        pen.translate(-x,-y);
        const [path,bx,by]=sign<0
          ? ['M149 68H225L218 116L200 128L150 117Z',205,121]
          : ['M399 0H488V61L440 64L417 58Z',429,61];
        const contour=new Path2D(path);
        pen.save();
        const body=new Path2D(path);body.rect(0,0,768,512);
        pen.clip(body,'evenodd');
        piece('honey',rect,sign<0 ? 'M147 71H274V146L191 178H147Z':'M373 0H492V115H373Z');
        pen.restore();
        pivot(bx,by,.19*a*Math.sin(21*u+sign),()=>{
          pen.clip(contour);
          piece('honey',rect);
        });
      });
    }
  });
}
function leaky(t,mode){
  pose(417,275,0,1.23,()=>{
    pen.translate(-209,-209);
    if(mode==='simple')pivot(226,316,.046*Math.sin(2*TAU*t)*pulse(t),()=>piece('can',[0,0,418,418]));
    else {
      piece('can',[0,0,418,418]);
      if(mode==='story')flow(t,true);
    }
  });
}
function wobbly(t,mode){
  pose(384,256,0,1.24,()=>{
    pen.translate(-209,-209);
    pen.globalCompositeOperation='source-over';
    // Contours follow the individual faces where the blocks meet.
    const blocks=[
      [0,300,'M0 300H110L117 293L159 289L183 306L258 306L277 300H418V418H0Z',184,382],
      [0,223,'M150 282L165 241L235 228L272 219L309 237L280 307L182 307L150 290Z',207,303],
      [0,149,'M91 152L151 152L162 155L225 171L229 175L236 230L129 250Z',183,237],
      [0,76,'M132 78L191 78L259 112L244 174L223 172L146 151Z',201,166],
      [0,0,'M160 0H352V130L274 122L192 84L154 81Z',228,98]
    ];
    if(mode==='simple'){
      pivot(199,384,.10*Math.sin(TAU*2*t)*pulse(t),()=>piece('blocks',[0,0,418,418]));return;
    }
    if(mode==='still'){piece('blocks',[0,0,418,418]);return}
    for(let i=0;i<blocks.length;i++){
      const [,y,path,ax,ay]=blocks[i];
      const phase=TAU*2.65*t-i*.44;
      const angle=.021*i**1.18*Math.sin(phase)*pulse(t);
      pen.translate(ax,ay);pen.rotate(angle);pen.translate(-ax,-ay);
      piece('blocks',[0,y===300?282:y,418,y===0?138:132],path);
    }
  });
}

function paintScene(render,t,mode){
  pen.setTransform(1.5,0,0,1.5,0,0);
  pen.fillStyle='#fff';pen.fillRect(0,0,768,512);
  pen.save();pen.globalCompositeOperation='multiply';
  render(t,mode);
  pen.restore();
}
