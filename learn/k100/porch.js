// Two watercolor exposures share the same camera. A joint stores the
// projected (x,y) of the same point in the back and forward paintings.
// Keep the porch fixed and draw each painted member in depth order.
sheetOf['accent-porch.n.01']='porch';
function rockingChair(t){
  const roll=Math.sin(4*Math.PI*t)*Math.pow(1-t,.86);
  const u=(1-roll)/2;
  // The runner advances by the arc length. A point above the runner
  // describes an arc about its center of curvature as the chair rolls.
  const limit=.158, angle=limit*roll;
  const f=(1-Math.sin(angle)/Math.sin(limit))/2;
  const lift=Math.cos(angle)-Math.cos(limit);
  function project([x,y,X,Y]){
    const height=300-(y+Y)/2;
    return [x+(X-x)*f+12*(u-f),y+(Y-y)*f+(151-height)*lift];
  }
  // Sample the real brushwork between two joints, including the turn of
  // the arms, the rush seat and the uneven contours of the curved rails.
  function part(a,b,outline,forward=false){
    const [x,y]=project(a),[endX,endY]=project(b);
    const j=forward?2:0;
    const dx=b[j]-a[j],dy=b[j+1]-a[j+1];
    const len=Math.hypot(dx,dy);
    const width=Math.hypot(endX-x,endY-y);
    pen.save();
    pen.translate(x,y);
    pen.rotate(Math.atan2(endY-y,endX-x));
    pen.scale(width/len,1);
    pen.rotate(-Math.atan2(dy,dx));
    pen.translate(-a[j],-a[j+1]);
    pen.clip(new Path2D(outline));
    pen.drawImage(images[forward?'porch-front':'porch-back'],forward?-1:0,0);
    pen.restore();
  }
  // Occluded parts of the original joinery are revealed during the swing.
  // Sample a short vertical length of stained oak from the front upright.
  function dowel(a,b,w){
    const [x,y]=project(a),[X,Y]=project(b);
    pose(x,y,Math.atan2(Y-y,X-x)-Math.PI/2,1,()=>{
      pen.drawImage(images['porch-front'],216,122,7,22,-w/2,-1,w,Math.hypot(X-x,Y-y)+2);
    });
  }
  pen.drawImage(images.porch,0,0,240,240);
  pose(435*240/887,308*240/887,0,234/887,()=>{
    pen.globalCompositeOperation='multiply';
    groundShadow(145+16*roll,300,138,.24);
    groundShadow(89+22*roll,296-17*roll,46,.55);
    groundShadow(193+20*roll,309-5*roll,42,.61);
    pen.globalCompositeOperation='source-over';

    const rearFoot=[109,268,126,288], nearFoot=[187,294,212,293];
    const backTop=[187,54,143,69], nearTop=[263,65,225,58];
    const farToe=[39,248,54,297], nearToe=[130,277,161,302];
    const farArm=[74,140,59,175], nearArm=[164,158,164,171];
    // Far runner and back supports.
    part([21,243,39,296],[140,264,159,273],
         'M16 242Q18 235 26 240Q82 278 137 260L143 267Q86 294 19 247Z');
    dowel([46,227,55,270],[115,250,127,270],6.5);
    part(farToe,rearFoot,'M47 224L115 246L113 251L46 230Z');
    dowel(rearFoot,backTop,8.8);
    part(rearFoot,backTop,'M105 267L178 53Q176 45 184 44Q193 46 186 56L114 268Z');
    for(let i=0;i<4;i++){
      const a=[191+14.5*i,78+3*i,157+16*i,91-i];
      const b=[164+13.5*i,183+3*i,152+15.5*i,197+i];
      dowel(a,b,5.9);
      const x=a[2],y=a[3],X=b[2],Y=b[3];
      part(a,b,`M${x-3.4} ${y-1}L${x+3.5} ${y-1}L${X+3.2} ${Y}L${X-3.2} ${Y}Z`,true);
    }
    part([181,73,144,85],[253,81,218,76],
         'M180 62Q218 57 255 75L250 92L176 78Z');
    part([139,182,131,198],[210,202,211,199],
         'M141 177L212 196L208 207L137 187Z');
    dowel(nearFoot,nearTop,9.7);
    part(nearFoot,nearTop,'M182 293L258 69Q256 61 264 61Q273 63 266 73L192 295Z');
    // Rails, seat, arms and front legs.
    dowel([47,211,57,251],[139,240,161,255],7.5);
    dowel([116,242,126,271],[194,267,212,273],7);
    dowel([135,247,161,260],[196,266,210,273],6);
    part(farToe,nearToe,'M53 210L137 238L135 244L51 216Z');
    part(rearFoot,nearFoot,'M111 242L196 267L195 273L110 248Z');
    dowel([60,190,60,225],[205,232,215,232],13);
    part([60,187,61,222],[204,230,213,231],
         'M61 215Q104 209 161 213Q193 214 211 222L209 238Q128 239 60 233Z',true);
    part(farToe,farArm,'M33 246L70 138L79 140L43 250Z');
    part([60,135,45,172],[144,162,133,178],
         'M56 135Q56 124 83 136Q119 154 142 158L138 166Q116 165 73 143Q54 140 56 135Z');
    dowel(nearToe,nearArm,9);
    part(nearToe,nearArm,'M124 277L159 154L168 156L135 279Z');
    part([156,156,156,170],[221,182,218,178],
         'M153 158Q154 143 179 156Q206 172 221 179L220 185Q201 182 172 164L155 161Z');
    part([115,278,148,302],[224,287,242,272],
         'M110 278Q112 268 122 275Q172 310 219 282Q227 279 228 289Q179 324 113 282Z');
  });
}
