// Painted poses on a fixed camera. Timings are fractions of the individual
// action. A repeated exposure is a hold, never a crossfade between drawings.
const beats = {
  bridgeHops: [[0,1,2,0,1,2,3], [.13,.29,.45,.54,.70,.86]],
  sharedSmile: [[1,2,2,3], [.23,.46,.66]],
  coldAir: [[0,1,2,3], [.24,.5,.76]],
  response: [[0,1,2,3], [.28,.47,.77]],
  tickle: [[0,1,2,1,2,3], [.21,.35,.47,.56,.79]],
  skipStep: [[0,1,2,3], [.25,.43,.68]],
  pressPin: [[0,1,2,3], [.24,.46,.69]],
  turn: [[0,1,2,3], [.23,.43,.66]],
  grow: [[0,1,2,3], [.21,.45,.69]],
  light: [[0,1,2,3], [.18,.45,.72]],
  add: [[0,1,2,3], [.24,.49,.73]],
  peck: [[0,1,2,1,3], [.24,.32,.41,.52]],
  flap: [[0,1,2,1,2,1,3], [.19,.3,.45,.53,.64,.75]],
  blink: [[0,1,0,2,3,2,0], [.18,.23,.41,.49,.79,.87]],
  call: [[0,1,2,1,3,1,2,1,3], [.16,.23,.31,.39,.57,.64,.72,.8]],
  hop: [[0,1,2,3,0], [.22,.36,.55,.71]],
  bite: [[0,1,2,3], [.22,.43,.63]],
  crawl: [[0,1,2,3], [.18,.44,.66]],
  puff: [[0,1,2,3], [.17,.42,.69]],
  swim: [[0,1,2,3,0,1,2,3,0], [.08,.17,.26,.35,.47,.59,.71,.85]],
  wash: [[0,1,2,1,3], [.17,.35,.57,.76]],
  fly: [[0,1,2,1,3], [.19,.29,.68,.78]],
  jet: [[0,1,2,3], [.17,.42,.66]],
  push: [[0,1,2,3], [.19,.39,.62]],
  run: [[0,1,2,3,0,1,2,3,0], [.12,.21,.31,.42,.53,.63,.73,.86]],
  glide: [[0,1,2,3], [.18,.47,.67]],
  hit: [[0,1,2,3], [.25,.34,.42]],
  slope: [[0,1,2,3], [.23,.42,.59]],
  breathe: [[0,1,2,3,0], [.17,.31,.53,.79]],
  startle: [[0,1,2,3], [.23,.32,.49]],
  stomp: [[0,1,2,3,2,3,2], [.13,.29,.46,.57,.68,.81]],
  yawn: [[0,1,2,1,3], [.19,.35,.63,.73]],
  laugh: [[0,1,2,3,2,3], [.21,.33,.49,.61,.73]],
  flash: [[0,1,2,3,1,0], [.24,.39,.46,.55,.73]],
  strum: [[0,1,2,3,2,1,0,1,2,3,2,1,0], [.12,.18,.24,.32,.37,.43,.55,.61,.67,.74,.8,.86]],
  spill: [[0,1,2,3], [.21,.37,.7]],
  sway: [[0,1,2,3,0,1,2,3], [.12,.22,.36,.45,.6,.72,.88]],
  zip: [[0,1,2,3], [.22,.39,.54]],
  drawer: [[0,1,2,1,3], [.2,.32,.64,.78]],
  brush: [[0,1,2,3], [.16,.39,.64]],
  toss: [[0,1,2], [.24,.38]],
  mix: [[0,1,2,3], [.18,.36,.55]],
  roll: [[0,1,2,3], [.15,.32,.56]],
  pop: [[0,1,2,3], [.14,.38,.68]],
  drop: [[0,1,2,3], [.27,.4,.55]],
  shine: [[0,1,2,3], [.21,.38,.62]],
  crack: [[0,1,2,3], [.26,.4,.52]],
  step: [[0,1,2,3], [.19,.35,.59]],
  turtle: [[0,1,2,3], [.2,.49,.72]],
  scan: [[0,1,2,3], [.15,.33,.66]],
};

// The four original bear poses share the same paw positions. Separate their
// painted feathers from the bear so that its reaction cannot rewind the fall.
function tickleBear(sheet, box, frame, t) {
  const scale = 414 / (images[sheet].naturalWidth / 4);
  pen.save();
  pen.translate(384, 256);
  pen.scale(scale, scale);
  pen.translate(-156, -157);
  pen.save();
  pen.beginPath();
  if (frame === 0) {
    pen.rect(0, 58, 312, 256);
  } else if (frame === 1) {
    pen.rect(0, 0, 166, 314);
    pen.rect(166, 99, 150, 215);
  } else if (frame === 2) {
    // Follow the top of the muzzle through the painted contact point.
    pen.moveTo(0, 0);
    pen.lineTo(135, 0);
    pen.lineTo(135, 83);
    pen.lineTo(154, 100);
    pen.lineTo(166, 103);
    pen.lineTo(174, 112);
    pen.lineTo(184, 119);
    pen.lineTo(312, 119);
    pen.lineTo(312, 314);
    pen.lineTo(0, 314);
    pen.closePath();
  } else {
    pen.rect(0, 0, 199, 314);
    pen.rect(199, 228, 115, 86);
  }
  pen.clip();
  region(sheet, box, 0, 0, box[2], box[3]);
  pen.restore();

  // Locate the soft end, not the shaft. Two short strokes across the nose
  // are followed by a separate release arc clear of the cheek.
  const approach = windowed(t, 0, .32);
  const stroke = windowed(t, .31, .44) - windowed(t, .44, .53) + windowed(t, .53, .65);
  const lift = windowed(t, .42, .49) - windowed(t, .49, .56);
  const release = windowed(t, .65, .84);
  const fall = windowed(t, .71, 1);
  const x = 197 - 32 * approach - 7 * stroke + 55 * release + 7 * Math.sin(fall * Math.PI * 2);
  const y = 36 + 70 * approach + 2 * stroke - 19 * lift + 5 * release + 93 * fall;
  pen.translate(x, y);
  pen.rotate(-.38 * approach + .18 * stroke + .23 * release + .18 * Math.sin(5 * Math.PI * t));
  pen.globalCompositeOperation = 'multiply';
  region(sheet, [187, 953, 72, 43], -10, -23, 72, 43);
  pen.restore();
}

// These registered props use their original, measured sheet pixels. Keep the
// background and contact point fixed while the part moves under gravity.
function paintProp(name, sheet, rects, frame, t) {
  const scale = 414 / (images[sheet].naturalWidth / 4);
  pen.save();
  pen.globalCompositeOperation = 'multiply';
  pen.translate(384, 256);
  pen.scale(scale, scale);
  pen.translate(-156, -157);
  if (name === 'hanging-picture') {
    // Hanger and frame move together around the brass nail.
    const angle = -.125 * Math.exp(-3.6*t) * Math.cos(12*t) * (1-windowed(t,.8,1));
    pen.translate(158, 37);
    pen.rotate(angle);
    region(sheet, rects[1], -158, -37, 316, 312);
  } else if (name === 'resting-tube') {
    // The ribbon is already outside the nozzle. It sags under its own
    // weight without any new paste emerging from the unsqueezed tube.
    const [x,y] = rects[2];
    region(sheet,[x,y,250,312],0,0,250,312);
    region(sheet,[x+250,y+215,62,97],250,215,62,97);
    pen.translate(250,151);
    pen.rotate(-.48+.7*windowed(t,.06,.78)-.035*windowed(t,.78,1));
    region(sheet,[x+250,y+136,46,75],0,-15,46,75);
  } else if (name === 'cream-drip') {
    if (frame < 3) {
      const [,,w,h]=rects[frame];
      region(sheet,rects[frame],[-1,-3,0][frame],0,w,h);
    } else {
      // The detached droplet begins at the neck of the pour. Its bottom
      // stops at the pitcher's baseline. It spreads on contact.
      const [x,y]=rects[3];
      region(sheet,[x,y,224,314],0,0,224,314);
      region(sheet,[x+224,y,90,215],224,0,90,215);
      const u=Math.min(1,Math.max(0,(t-.55)/.19));
      const settle=windowed(t,.74,.85);
      const height=62-52*settle, width=34+35*settle;
      const bottom=199+60*u*u;
      region(sheet,[x+227,y+223,34,62],244-width/2,bottom-height,width,height);
    }
  } else if (name === 'paint-colors') {
    // Frame the vignette as a close-up, with the handle continuing offscreen.
    const [,,w,h]=rects[frame];
    pen.translate(156,157);
    pen.scale(1.46,1.46);
    region(sheet,rects[frame],-156,-160,w,h);
  }
  pen.restore();
}

const propSheets = new Map([
  ['hanging-picture','physics03-sheet-002'],
  ['resting-tube','physfix01-sheet-002'],
  ['cream-drip','physics05-sheet-002'],
  ['paint-colors','physics07-sheet-005'],
]);

// In the original painting the two banks are clear on opposite exposures.
// Register them once, then move only the four cut-out poses of the rabbit.
const rabbitPoses = [
  [49, 850, 'M18 829 Q23 805 48 804 L56 804 L62 799 C46 793 42 770 49 774 L59 778 Q57 767 63 771 Q71 777 73 792 Q87 795 90 809 Q90 816 77 819 L65 837 Q63 846 69 850 Q59 852 53 842 L45 846 L28 850 L21 841 Q8 839 13 825 Q16 823 18 829Z'],
  [432, 842, 'M398 812 Q399 806 414 803 Q430 798 446 789 L451 785 Q434 777 434 761 Q439 759 446 763 Q443 753 451 760 Q460 767 461 779 Q475 780 480 798 Q479 805 465 806 L458 817 Q461 823 470 824 Q473 832 463 829 L443 824 L425 830 Q438 840 416 835 Q406 833 408 843 Q401 845 400 840 Q399 831 406 825 Q398 821 398 812Z'],
  [800, 838, 'M764 796 Q779 779 810 788 L823 789 C810 780 804 752 814 762 L823 766 Q821 751 827 760 Q834 768 835 784 Q849 787 851 803 Q852 810 836 810 L827 824 L834 832 Q842 831 838 838 Q829 840 812 826 L784 827 Q799 836 782 834 L770 828 Q764 821 764 834 Q758 838 756 833 Q754 817 765 816 L764 810 Q753 809 762 790Z'],
  [1195, 854, 'M1160 821 Q1172 792 1209 808 L1213 804 Q1192 780 1203 780 L1211 784 Q1211 776 1217 782 Q1224 788 1225 803 Q1238 806 1241 820 Q1242 828 1227 829 L1217 845 L1223 852 Q1216 855 1201 844 L1186 844 Q1201 853 1186 852 L1173 847 L1165 845 Q1158 842 1162 835 Q1149 834 1159 819Z'],
];

function crossBridge(sheet, frame, t) {
  const second = t >= .54;
  const u = Math.max(0, Math.min(1, (t - (second ? .54 : .13)) / .32));
  const x = (second ? 154 : 49) + 105 * u;
  const ground = 836 + 17 * ((x - 154) / 105) ** 2;
  const rise = 4 * 29 * u * (1 - u);
  const [cx, feet, contour] = rabbitPoses[frame];
  pen.save();
  pen.translate(384, 256);
  pen.scale(414 / 313.5, 414 / 313.5);
  pen.translate(-157, -785);
  region(sheet, [940,628,183,312], 0,628,183,312);
  region(sheet, [495,628,131,312], 183,628,131,312);
  pen.globalCompositeOperation = 'source-over';
  pen.beginPath();
  pen.ellipse(x, ground, 22 + rise*.18, 3, 0, 0, Math.PI*2);
  pen.fillStyle = 'rgba(92,61,30,' + (.17 - .004*rise) + ')';
  pen.fill();
  pen.translate(x-cx, ground-rise-feet);
  pen.clip(new Path2D(contour));
  region(sheet, [cx-55,744,117,116], cx-55,744,117,116);
  pen.restore();
}

// Keep the child's shoes, the knot and both hands in the final painting.
// The adult glances up first, then the child smiles back.
function shareSmile(sheet, t) {
  pen.save();
  pen.translate(384, 256);
  pen.scale(414 / 313.5, 414 / 313.5);
  pen.translate(-157, -785);
  region(sheet, [940,628,314,312], 0,628,314,312);
  pen.globalCompositeOperation = 'source-over';
  if (t < .46) {
    const x = t < .23 ? 312 : 628;
    pen.save();
    pen.clip(new Path2D('M0 628 H183 V760 Q151 765 143 789 L119 805 L100 810 Q88 777 65 751 L0 761Z'));
    region(sheet, [x,628,184,186], t < .23 ? 4 : 2,628,184,186);
    pen.restore();
  }
  if (t < .66) {
    pen.save();
    pen.clip(new Path2D('M173 628 H310 V810 H183 V700 H173Z'));
    region(sheet, [801,628,138,184], 168,628,138,184);
    pen.restore();
  }
  pen.restore();
}

// A short wash of cold condensation rolls over the sill and falls. Each
// parcel accelerates down, spreads and clears while the shelf stays still.
function freezerMist(sheet, t) {
  const size = 458, left = 384-size/2, top = 256-size/2;
  region(sheet, [0,0,1254,1254], left,top,size,size);
  pen.save();
  pen.globalCompositeOperation = 'source-over';
  pen.translate(left, top);
  pen.scale(size, size);
  for (let i=0; i<46; i++) {
    const age = (t - .39*((i*17)%47)/47)/.61;
    if (age <= 0 || age >= 1) continue;
    const pos = ((i*29)%47)/47;
    const x = .24 + .34*pos + (.06*pos-.14)*age + .024*Math.sin(7*age+i);
    const y = .69 + .205*age*age + .025*Math.sin(i*3+4*age);
    const radius = .05 + .085*age;
    pen.save();
    pen.translate(x,y);
    pen.scale(radius, radius*(.47+.12*Math.sin(i)));
    const wash = pen.createRadialGradient(0,0,0,0,0,1);
    wash.addColorStop(0,'rgba(241,249,255,.19)');
    wash.addColorStop(1,'rgba(213,230,244,0)');
    pen.globalAlpha = Math.sin(Math.PI*age)**2;
    pen.fillStyle = wash;
    pen.fillRect(-1,-1,2,2);
    pen.restore();
  }
  pen.restore();
}

// Use the original harvest painting as two depth planes. The fingers, stems
// and root rise as a single unit behind the near edge of the soil.
function harvestCarrot(sheet, t) {
  const tug = windowed(t,.05,.29);
  const pull = windowed(t,.28,.82);
  const settle = windowed(t,.82,1);
  const lift = tug*9 + pull*130 - settle*4;
  pen.save();
  pen.translate(384,256);
  pen.scale(1.27,1.27);
  pen.translate(-157,-157);
  region(sheet,[940,1174,314,80],0,234,314,80);
  pen.save();
  pen.globalCompositeOperation='source-over';
  // The painted tip overlaps the upper edge of the dirt. Source a clean
  // sliver of the adjacent ridge so it doesn't leave a tip behind.
  region(sheet,[1157,1174,15,20],201,234,15,20);
  pen.clip(new Path2D('M0 -30H314V253L211 254L203 252L198 255L191 253L183 257L176 255L170 261L161 259L156 262L151 260L146 263L138 257L131 259L125 253L119 254L0 240Z'));
  pen.translate(-14 + 12*pull,119-lift);
  pen.clip(new Path2D('M0 0H314V115H204L210 210L213 249H208L198 217L177 194L153 157L136 130L137 115H0Z'));
  region(sheet,[940,940,314,250],0,0,314,250);
  pen.restore();
  // A few crumbs break free and fall back into the hole.
  for (const [u,x,y,v] of [[.48,144,190,-12],[.55,187,218,14],[.62,178,191,-7],[.7,196,224,9]]) {
    const f=(t-u)/.18;
    if(f<0 || f>=1)continue;
    pen.save();
    pen.beginPath();
    pen.ellipse(x+f*v,y+f*f*(258-y),2.2,1.65,f,0,Math.PI*2);
    pen.clip();
    region(sheet,[1067,1182,5,5],x+f*v-2.5,y+f*f*(258-y)-2.5,5,5);
    pen.restore();
  }
  pen.restore();
}

// Drop two painted flakes into the milk. The jug, bowl and spoon never lift.
function breakfastBowl(sheet, t) {
  pen.save();
  pen.translate(384,256);
  pen.scale(1.37,1.37);
  pen.translate(-157,-156);
  region(sheet,[940,628,314,312],0,0,314,312);
  for (const [start,x,y,rotation] of [[0,133,197,-1.5],[.27,95,182,2.3]]) {
    const f=Math.max(0,Math.min(1,(t-start)/.31));
    const age=(t-start-.31)/.28;
    if(age>0 && age<1){
      pen.save();
      pen.globalCompositeOperation='source-over';
      pen.strokeStyle='rgba(255,255,245,' + (.94*(1-age)) + ')';
      pen.lineWidth=1.8;
      pen.beginPath();
      pen.ellipse(x,y,8+24*age,3+5*age,0,0,Math.PI*2);
      pen.stroke();
      pen.restore();
    }
    if(f===0)continue;
    pen.save();
    pen.globalCompositeOperation='source-over';
    pen.translate(x-12*(1-f),y-125*(1-f*f) + (age>0 ? 2*Math.sin(10*age)*Math.exp(-5*age) : 0));
    pen.rotate(rotation*(1-f));
    pen.scale(1,.55+.45*Math.abs(Math.cos(8*f)));
    pen.globalAlpha=Math.min(1,f*6);
    pen.beginPath();
    pen.ellipse(0,0,10,5,0,0,Math.PI*2);
    pen.clip();
    region(sheet,[1040,794,24,16],-12,-8,24,16);
    pen.restore();
  }
  pen.restore();
}

// The last painted pose already has the full flower. Move the brush about
// the grip and add a small stroke only underneath the moving bristles.
function sunflowerArtist(sheet, t) {
  pen.save();
  pen.translate(384,256);
  pen.scale(1.32,1.32);
  pen.translate(-157,-156);
  pen.save();
  pen.clip(new Path2D('M0 0H314V312H0Z M191 196L219 186L218 192L191 201Z'), 'evenodd');
  region(sheet,[940,0,314,312],0,0,314,312);
  pen.restore();
  const touch=windowed(t,.02,.35);
  const stroke=windowed(t,.35,.69);
  const away=windowed(t,.74,.99);
  pen.save();
  pen.clip(new Path2D('M190 196L219 186L218 192L190 201Z'));
  region(sheet,[1130,204,30,17],190,185,30,17);
  pen.restore();
  pen.globalCompositeOperation='source-over';
  if(stroke>0){
    pen.strokeStyle='rgba(188,103,21,.56)';
    pen.lineWidth=1.5;
    pen.lineCap='round';
    pen.beginPath();
    pen.moveTo(209,176);
    pen.lineTo(209+4*stroke,176+5*stroke);
    pen.stroke();
  }
  pen.translate(190,198);
  pen.rotate(.14-.49*touch+.20*stroke+.2*away);
  pen.clip(new Path2D('M0 -2L24 -10L27 -10L22 -6L0 2Z'));
  region(sheet,[1130,185,30,18],0,-13,30,18);
  pen.restore();
}

// Keep the dirt path fixed. The planted foot rolls from heel to toe, then
// the whole painted figure travels on a short arc between takeoff and landing.
function skipOnPath(sheet, frame, t) {
  pen.save();
  pen.translate(384, 256);
  pen.scale(1.32, 1.32);
  pen.translate(-157, -785);
  region(sheet, [628, 881, 312, 58], 0, 881, 312, 58);
  const u = Math.max(0, Math.min(1, (t - .43) / .25));
  const height = 4 * 41 * u * (1 - u);
  const x = [0, 314, 628, 940][frame];
  // Match the contact points in source pixels, including the airborne toe.
  const left = 116 + 92 * u - [188, 112, 124, 157][frame];
  const top = 902 - height - [902, 902, 871, 902][frame];
  const sole = [
    'M150 880 L150 900 Q152 908 191 893 L199 883 L199 880Z',
    'M89 880 Q109 917 117 896 L110 880Z',
    null,
    'M134 880 L137 894 Q180 911 184 896 L181 880Z',
  ][frame];
  pen.translate(left, top);
  pen.beginPath();
  pen.rect(0, 628, 312, 253);
  if (sole) {
    const body = new Path2D();
    body.rect(0, 628, 312, 253);
    body.addPath(new Path2D(sole));
    pen.clip(body, 'nonzero');
  } else pen.clip();
  region(sheet, [x, 628, 312, 280], 0, 628, 312, 280);
  pen.restore();
}

// Keep the pin head rigid. Only the steel tip can disappear into the paper.
function pressIntoCork(sheet, t) {
  pen.save();
  pen.translate(384, 256);
  pen.scale(1.32, 1.32);
  pen.translate(-157, -469);
  const pressure = windowed(t, .14, .51);
  const depth = 14 * pressure;
  const release = t >= .69;
  const origin = release ? 940 : 0;
  pen.save();
  if (!release) {
    // The moving forearm is painted separately below, pivoted at the elbow.
    pen.clip(new Path2D('M0 312H312V628H0Z M110 491L110 549L118 550H236V482L175 479L130 485Z'), 'evenodd');
  }
  region(sheet, [origin, 312, 312, 316], 0, 312, 312, 316);
  pen.restore();
  pen.save();
  pen.globalCompositeOperation = 'source-over';
  region(sheet, [1168, 549, 31, 25], 200, 549, 31, 25);
  pen.restore();
  pen.save();
  pen.beginPath();
  pen.rect(198, 512, 36, 54);
  pen.clip();
  pen.translate(0, depth);
  region(sheet, [209, 527, 13, 18], 209, 527, 13, 18);
  region(sheet, [204, 543, 23, 8], 204, 543, 23, 8);
  region(sheet, [213, 551, 5, 15], 213, 551, 5, 15);
  region(sheet, [1142, 550, 26, 9], 202, 519, 26, 9);
  pen.restore();
  if (!release) {
    pen.save();
    pen.translate(68, 560);
    pen.rotate(Math.asin(depth / 147));
    pen.translate(-68, -560);
    pen.clip(new Path2D('M68 526 L123 502 L155 488 L183 483 L228 516 L218 522 L207 520 L192 512 L183 529 L156 537 L142 533 L118 546 L81 566 L62 574Z'));
    pen.globalCompositeOperation='source-over';
    region(sheet, [50, 480, 182, 100], 50, 480, 182, 100);
    pen.restore();
  }
  pen.restore();
}

// Small movements on fixed watercolor backgrounds. These landmarks are in
// the source cells, so never apply them to another sheet using the same verb.
function paintedDetail(name, sheet, boxes, t) {
  const [x,y,w,h] = boxes[3];
  pen.save();
  pen.translate(384,256);
  pen.scale(414 / (images[sheet].naturalWidth / 4), 414 / (images[sheet].naturalWidth / 4));
  pen.translate(-w/2,-h/2);
  region(sheet, boxes[3], 0,0,w,h);
  pen.globalCompositeOperation='source-over';
  if (name === 'reading-in-rain') {
    // Each pane has its own drops. Keep the mullions and quilt dry.
    for (const start of [181,235]) {
      pen.save();
      pen.beginPath();
      pen.rect(start, 52, 40, 85);
      pen.clip();
      for (let i=0;i<14;i++) {
        const u=(i*.618 + t + start*.01)%1;
        const dx=start+3+((i*31)%34);
        const dy=48+98*u;
        pen.beginPath();
        pen.moveTo(dx+1,dy-11);
        pen.lineTo(dx,dy);
        pen.strokeStyle='rgba(247,251,255,.74)';
        pen.lineWidth=1.4;
        pen.stroke();
      }
      pen.restore();
    }
  } else {
    // Light crossing the two lenses leaves the frames and hinges at rest.
    const beam=windowed(t,.06,.9)*275;
    pen.beginPath();
    for(const cx of [100,208]) {
      pen.moveTo(cx+35,168);
      pen.ellipse(cx,168,35,36,0,0,2*Math.PI);
    }
    pen.clip();
    const light=pen.createLinearGradient(beam-20,150,beam+27,175);
    light.addColorStop(0,'rgba(162,204,224,0)');
    light.addColorStop(.32,'rgba(170,208,223,.38)');
    light.addColorStop(.48,'rgba(255,255,255,.94)');
    light.addColorStop(1,'rgba(213,235,245,0)');
    pen.fillStyle=light;
    pen.fillRect(50,120,220,100);
  }
  pen.restore();
}

function addApple(sheet, boxes, t) {
  pen.save();
  pen.translate(384,256);
  pen.scale(1.32,1.32);
  pen.translate(-156,-157);
  if(t < .53) {
    region(sheet, boxes[0], 0,0,312,312);
    // The third apple enters from above, accelerating until it meets the fruit.
    const u=Math.min(t/.53,1);
    pen.save();
    pen.translate(158, 23 + 147*u*u);
    pen.rotate(-.18*(1-u));
    pen.globalAlpha=windowed(t,.01,.15);
    pen.globalCompositeOperation='source-over';
    pen.clip(new Path2D('M-35 -15Q-31 -34 -5 -29L-8 -49L-3 -51L0 -42Q21 -68 51 -50Q29 -35 4 -39L2 -28Q35 -32 36 4Q38 39 4 40Q-44 41 -35 -15Z'));
    region(sheet,[424,29,103,113],-44,-66,103,113);
    pen.restore();
  } else {
    const j=t<.64?2:3;
    region(sheet,boxes[j],j===2?2:5,0,boxes[j][2],boxes[j][3]);
  }
  pen.restore();
}

// Keep the trowel planted and let the loosened soil roll back down the mound.
function settleSoil(sheet, box, t) {
  pen.save();
  pen.translate(384,256);
  pen.scale(1.32,1.32);
  pen.translate(-156,-157);
  region(sheet,box,0,0,box[2],box[3]);
  pen.globalCompositeOperation='source-over';
  for (const [start,x,y,side,fall,r] of [
    [.08,152,208,-26,50,5], [.18,159,210,14,39,4],
    [.33,137,216,-27,44,4], [.49,182,224,20,40,5],
  ]) {
    const u=Math.max(0,Math.min(1,(t-start)/.36));
    pen.save();
    pen.translate(x+side*u, y+fall*u*u);
    pen.rotate(side*u*.18);
    pen.beginPath();
    pen.ellipse(0,0,r,r*.78,0,0,Math.PI*2);
    pen.clip();
    region(sheet, [x-r,y-r,2*r,2*r],-r,-r,2*r,2*r);
    pen.restore();
  }
  pen.restore();
}

// On this close-up the spoon enters from above the top of the picture.
function sprinkleSugar(sheet, box) {
  pen.save();
  pen.translate(384,256);
  pen.scale(1.65,1.65);
  region(sheet,box,-158,-175,box[2],box[3]);
  pen.restore();
}

// Firelight stays inside the story. Clip to the gaps between the bars,
// leaving the chain, stone arch and paper completely still.
function storybookGate(sheet,t) {
  pen.save();
  pen.translate(155,27);
  pen.scale(458/1254,458/1254);
  pen.globalCompositeOperation = 'source-over';
  region(sheet,[0,0,1254,1254],0,0,1254,1254);
  pen.clip(new Path2D(`M299 343 L367 276 V557 H299 Z
    M400 253 L475 220 V557 H400 Z
    M509 207 L589 195 V545 Q553 530 543 557 H509 Z
    M666 195 L749 207 V557 H715 Q698 528 666 546 Z
    M783 222 L858 260 V557 H783 Z
    M892 289 L958 363 V557 H892 Z
    M299 598 H367 V889 H299 Z M401 598 H475 V889 H401 Z
    M509 598 H550 L590 638 V889 H509 Z
    M668 638 L710 598 H751 V889 H668 Z
    M785 598 H859 V889 H785 Z M893 598 H958 V889 H893 Z`));

  const cycle = 2*Math.PI*t;
  pen.globalCompositeOperation = 'screen';
  for (const [x,y] of [[438,452],[717,430],[902,595],[536,790],[785,758]]) {
    const phase = cycle*3+x;
    const rise = 32*Math.sin(phase)+18*Math.sin(cycle*7+y);
    const light = pen.createRadialGradient(x,y+rise,0,x,y+rise,190);
    light.addColorStop(0,'#ffb934');
    light.addColorStop(1,'#ffb93400');
    pen.fillStyle = light;
    pen.globalAlpha = .42+.2*Math.sin(phase)+.08*Math.cos(2*phase);
    pen.fillRect(x-190,y+rise-190,380,380);
  }
  // Small tongues of light bend as they rise off the painted flames.
  for (const [x,y] of [[444,388],[538,490],[705,429],[433,726],[543,747],[720,770],[819,741],[921,694]]) {
    const phase = 4*cycle+x;
    const lean = 23*Math.sin(phase);
    const h = 105 + 32*Math.sin(phase+1) + 11*Math.sin(7*cycle+y);
    const wash = pen.createLinearGradient(x,y,x,y-h);
    wash.addColorStop(0,'#ffc65200');
    wash.addColorStop(.38,'#ffe065');
    wash.addColorStop(1,'#ff9229');
    pen.fillStyle = wash;
    pen.globalAlpha = .68;
    pen.beginPath();
    pen.moveTo(x-30,y);
    pen.bezierCurveTo(x-47,y-h*.6,x+lean+17,y-h*.62,x+lean,y-h);
    pen.bezierCurveTo(x+lean+36,y-h*.67,x+10,y-h*.52,x+30,y);
    pen.fill();
  }
  pen.fillStyle = '#ffefac';
  for (let i=0; i<28; i++) {
    const u = (t*(1+i%2)+i*.618)%1;
    const x = 315+(i*173)%622+22*Math.sin(8*u+i);
    const y = 858-(i%3)*145-395*u;
    pen.globalAlpha = Math.sin(Math.PI*u);
    pen.beginPath();
    pen.ellipse(x,y,4+i%3,7+i%5,Math.cos(8*u+i)*.4,0,2*Math.PI);
    pen.fill();
  }
  pen.restore();
}

// The mouse lands at the corner a beat before the kitten peeks out.
// Continue the empty hallway from the same painting, behind the near
// wall. Both exposures use exactly the same mouse and camera position.
function emptyCorner(sheet) {
  pen.save();
  pen.clip(new Path2D('M1131.5 431 H1210 V503 H1190 V544 H1136 V533 L1131.5 529 Z'));
  pen.globalCompositeOperation = 'source-over';
  // Reflect the clear wash above the kitten to meet the existing texture.
  pen.save();
  pen.translate(0,862);
  pen.scale(1,-1);
  region(sheet,[1131,400,100,31],1131,394,100,37);
  pen.restore();
  region(sheet,[1131,400,100,31],1131,468,100,36);
  pen.save();
  pen.translate(2380,0);
  pen.scale(-1,1);
  region(sheet,[1190,503,28,41],1190,503,59,41);
  pen.restore();
  pen.restore();
}

// One rain shower over two umbrellas. Stop the rain at the painted
// canopies, then let water collect on the torn red fabric and drip through.
function umbrellaTest(sheet, t) {
  pen.save();
  pen.translate(84,46);
  pen.scale(600/1536,600/1536);
  pen.globalCompositeOperation = 'source-over';
  region(sheet,[0,0,1536,1024],0,0,1536,1024);
  pen.save();
  pen.clip(new Path2D(`M-110 -96 H1646 V966 H1527 V337
    Q1420 49 1160 45 Q831 61 770 337 L762 740 L751 292
    Q668 57 392 44 Q89 65 9 329 V966 H-110 Z`));
  pen.strokeStyle = '#59839f';
  pen.lineCap = 'round';
  // Fixed phases keep rain in the same place on replay and when scrubbing.
  for (let i=0; i<226; i++) {
    const x = -97+(i*379)%1731;
    const speed = 4 + i%3;
    const y = ((i*i*43 + i*23)%1123 + t*speed*1120)%1120-96;
    pen.globalAlpha = .30+.08*(i%5);
    pen.lineWidth = 3+i%4;
    pen.beginPath();
    pen.moveTo(x,y);
    pen.lineTo(x-3,y+18+i%23);
    pen.stroke();
  }
  pen.restore();

  // In source pixels the tear ends at (1074,192) and the tuft is at y=379.
  const phase = (4*t+.66)%1;
  pen.fillStyle = '#457da0';
  if (phase < .72) {
    const r = 20*Math.min(1,phase/.4);
    const fall = Math.max(0,(phase-.4)/.32);
    const y = 192 + (379-192-2.6*r)*fall*fall;
    pen.beginPath();
    pen.moveTo(1074,y);
    pen.bezierCurveTo(1074-r,y+1.75*r,1074-1.4*r,y+2.6*r,1074,y+2.6*r);
    pen.bezierCurveTo(1074+1.4*r,y+2.6*r,1074+r,y+1.75*r,1074,y);
    pen.strokeStyle = '#fffaf0';
    pen.lineWidth = 5;
    pen.stroke();
    pen.fill();
    pen.fillStyle = '#d6e8ee';
    pen.beginPath();
    pen.arc(1074-r*.32,y+1.8*r,r*.23,0,2*Math.PI);
    pen.fill();
  } else {
    const u = (phase-.72)/.28;
    pen.globalAlpha = 1-u*u;
    for (const dx of [-64,-30,40,73]) {
      const height = Math.abs(dx)<50 ? 48 : 28;
      pen.beginPath();
      pen.arc(1074+dx*u,379-4*height*u*(1-u),8-4*u,0,2*Math.PI);
      pen.fill();
    }
  }
  pen.restore();
  pen.save();
  pen.textAlign = 'center';
  pen.fillStyle = '#342f2a';
  pen.font = '38px Georgia, serif';
  pen.fillText('The red umbrella does a poor job.',384,489);
  pen.restore();
}

// The tiles start face down. Register type to the upright faces in each
// painted pose, using the same coordinates for the still and playback.
function spellCat(sheet, rect, frame) {
  const centers = [[], [390], [698,751], [1029,1090,1151]][frame];
  const [x,y,w,h] = rect;
  pen.save();
  pen.translate(384,256);
  pen.scale(1.5,1.5);
  pen.translate(-x-w/2,-y-h/2);
  region(sheet,rect,x,y,w,h);
  pen.globalCompositeOperation = 'multiply';
  pen.fillStyle = '#53362a';
  pen.font = 'bold 39px Georgia, serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  centers.forEach((cx,i) => pen.fillText('CAT'[i],cx,1209,36));
  pen.restore();
}

// Each beat is a separate morning. Leave all five breakfasts in sight so
// the last frame also explains the frequency without motion.
function breakfastWeek(sheet, rects, t) {
  const meals = [0,1,2,0,1]; // cereal, pancake, egg and toast
  const days = ['Mon','Tue','Wed','Thu','Fri'];
  const step = Math.min(5,Math.floor(t*6));
  const summary = step === 5;
  const meal = summary ? 1 : meals[step];
  pen.save();
  region(sheet,rects[meal],240,48,288,288);
  pen.textAlign = 'center';
  pen.fillStyle = '#342f2a';
  pen.font = '48px Georgia, serif';
  pen.fillText('Sometimes I eat pancakes.',384,53);
  for (let i=0; i<5; i++) {
    const x = 128+128*i;
    const active = summary ? meals[i] === 1 : i === step;
    pen.save();
    if (summary && !active) pen.globalAlpha = .52;
    region(sheet,rects[meals[i]],x-62,316,124,124);
    pen.restore();
    pen.font = active ? 'bold 36px Georgia, serif' : '36px Georgia, serif';
    pen.fillStyle = active ? '#486044' : '#665d50';
    pen.fillText(days[i],x,466);
    if (active) {
      const width = 39*windowed(t*6-step,0,.22);
      pen.strokeStyle = '#986331';
      pen.lineWidth = 5;
      pen.lineCap = 'round';
      pen.beginPath();
      pen.moveTo(x-width,484);
      pen.quadraticCurveTo(x,479,x+width,484);
      pen.stroke();
    }
  }
  pen.restore();
}

// The nib and its trace share one pivot in the original painting. The three
// strokes travel along the outlined leaf, returning through its midrib.
function sketchPose(stroke) {
  const u = stroke <= 1 ? stroke : stroke <= 2 ? 2-stroke : stroke-2;
  const angle = -.43*u;
  const rise = -4*u + (stroke < 1 ? -8 : stroke < 2 ? 8 : 0)*Math.sin(Math.PI*u);
  const c = Math.cos(angle), s = Math.sin(angle);
  // Measured from the forearm pivot (790,1070) to the lead (740,879).
  return {angle, x:790-50*c+191*s, y:1070+rise-50*s-191*c};
}

function sketchWhileWaiting(sheet, t) {
  pen.save();
  pen.translate(384,256);
  pen.scale(458/1254,458/1254);
  pen.translate(-627,-627);
  pen.globalCompositeOperation = 'source-over';
  region(sheet,[0,0,1254,1254],0,0,1254,1254);

  // Keep the page and the far edge of the cuff stationary. Use blank
  // paper from the same pad underneath the moving grip.
  pen.save();
  pen.clip(new Path2D('M739 879 L761 854 Q768 851 765 835 L836 765 L872 782 L956 733 L968 768 L901 809 Q962 822 941 897 L914 1000 L911 1045 L883 1078 L872 1081 L873 1027 Q837 1022 758 1046 L753 991 Q803 937 742 882 Z'));
  for (let y=730; y<1084; y+=88) {
    for (let x=730; x<970; x+=113) region(sheet,[834,655,113,88],x,y,113,88);
  }
  pen.restore();

  const progress = windowed(t,.06,.34)+windowed(t,.36,.61)+windowed(t,.64,.92);
  const pose = sketchPose(progress);
  pen.save();
  pen.clip(new Path2D('M740 879 Q703 851 660 916 C681 903 700 919 740 879'));
  pen.lineCap = 'butt';
  pen.lineJoin = 'round';
  for (let i=0; i<progress; i++) {
    pen.beginPath();
    const start = sketchPose(i);
    pen.moveTo(start.x,start.y);
    for (let j=1; j<=24; j++) {
      const point = sketchPose(Math.min(progress,i+j/24));
      pen.lineTo(point.x,point.y);
      if (i+j/24 >= progress) break;
    }
    pen.globalCompositeOperation = 'multiply';
    pen.strokeStyle = i===2 ? '#626227ad' : '#a6aa548c';
    pen.lineWidth = i===2 ? 2.5 : 10;
    pen.stroke();
  }
  pen.restore();

  pen.save();
  pen.translate(pose.x,pose.y);
  pen.rotate(pose.angle);
  pen.translate(-740,-879);
  const grip = new Path2D(`M739 880 L769 851 L774 849 Q766 843 775 834 L827 785 Q841 772 856 782 L874 791 L946 748 Q958 744 961 763 L891 806 Q907 812 912 825 Q937 837 928 864
    C916 905 895 944 884 997 Q905 1018 899 1036 L866 1107
    Q802 1043 746 1054 Q762 1037 774 1007 Q785 978 814 974
    Q828 944 814 933 Q806 929 804 918 Q795 918 794 901 Q772 905 782 872 Z`);
  pen.save();
  pen.shadowColor = '#7546264d';
  const scale = Math.hypot(pen.getTransform().a,pen.getTransform().b);
  pen.shadowOffsetX = 4*scale;
  pen.shadowOffsetY = 7*scale;
  pen.shadowBlur = 10*scale;
  pen.fillStyle = '#ad754a';
  pen.fill(grip);
  pen.restore();
  pen.clip(grip);
  region(sheet,[730,740,240,370],730,740,240,370);
  pen.restore();

  // Four seconds in real time. All hands use the same elapsed time and axle.
  const seconds = 2*3600+39+4*t;
  pen.translate(953,229);
  pen.lineCap = 'round';
  for (const [period,length,width,color] of [[43200,55,10,'#59432f'],[3600,81,7,'#59432f'],[60,89,3.8,'#a94a28']]) {
    pen.save();
    pen.rotate(2*Math.PI*seconds/period);
    pen.beginPath();
    pen.moveTo(0,9);
    pen.lineTo(0,-length);
    pen.strokeStyle = color;
    pen.lineWidth = width;
    pen.stroke();
    pen.restore();
  }
  pen.fillStyle = '#7b482b';
  pen.beginPath();
  pen.arc(0,0,9,0,Math.PI*2);
  pen.fill();
  pen.fillStyle = '#daa256';
  pen.beginPath();
  pen.arc(-1,-1,5,0,Math.PI*2);
  pen.fill();
  pen.restore();
}

for (const [name, , , sheet, action, rects, offsetX, timing] of Object.values(plan)) {
  if (!sheet) continue;
  sheetOf[name] = sheet;
  // A film is many evenly spaced drawings in one sheet, read in rows. One box
  // describes them all: [columns, drawings, width, height]. A loop runs three times.
  if (action === 'film' || action === 'loop') {
    const [columns, count, width, height] = rects[0];
    const turns = action === 'loop' ? 3 : 1;
    const scale = 512 / Math.max(width, height);
    stories[name] = t => {
      const n = Math.min(turns*count - 1, Math.floor(t*turns*count)) % count;
      region(sheet, [n%columns*width, Math.floor(n/columns)*height, width, height],
        384 - width*scale/2, 256 - height*scale/2, width*scale, height*scale);
    };
    continue;
  }
  // A reviewed sheet may need a different order or a shorter run of poses.
  // Reference the original cell indices so that registration stays attached.
  const [order, cuts] = timing ?? beats[action];
  if (timing && (!Array.isArray(order) || !Array.isArray(cuts) ||
      order.length !== cuts.length + 1 || order.length < 2 ||
      order.some(i => !Number.isInteger(i) || i < 0 || i >= rects.length) ||
      cuts.some((t, i) => !Number.isFinite(t) || t <= (cuts[i-1] ?? 0) || t >= 1))) {
    throw new Error('Invalid pose timing for ' + name);
  }
  stories[name] = t => {
    const beat = indexAt(t,cuts);
    const frame = order[beat];
    if ((name === 'reading-in-rain' && sheet === 'k73-sheet-004') ||
        (name === 'tortoiseshell-lenses' && sheet === 'k55-sheet-004')) {
      return paintedDetail(name,sheet,rects,t);
    }
    if (name === 'basket-apple' && sheet === 'k75-sheet-004') return addApple(sheet,rects,t);
    if (name === 'loose-soil' && sheet === 'k89-sheet-004') return settleSoil(sheet,rects[0],t);
    if (name === 'sugar-shower' && sheet === 'k03-sheet-003') return sprinkleSugar(sheet,rects[frame]);
    if (name === 'harvest-carrot' && sheet === 'k106-sheet-001') return harvestCarrot(sheet,t);
    if (name === 'breakfast-bowl' && sheet === 'k71-sheet-004') return breakfastBowl(sheet,t);
    if (name === 'sunflower-artist' && sheet === 'k110-sheet-002') return sunflowerArtist(sheet,t);
    if (name === 'rabbit-bridge' && sheet === 'k03-sheet-004') return crossBridge(sheet, frame, t);
    if (name === 'shoe-smile' && sheet === 'k55-sheet-003') return shareSmile(sheet, t);
    if (name === 'storybook-gate' && sheet === 'hell-gate') return storybookGate(sheet,t);
    if (name === 'umbrella-test' && sheet === 'poor-umbrellas') return umbrellaTest(sheet,t);
    if (name === 'spell-cat' && sheet === 'k10-sheet-001') return spellCat(sheet,rects[frame],frame);
    if (name === 'breakfast-week' && sheet === 'breakfast-week-meals') return breakfastWeek(sheet,rects,t);
    if (name === 'waiting-sketch' && sheet === 'waitingstudy-open') return sketchWhileWaiting(sheet, t);
    if (name === 'freezer-mist' && sheet === 'freezerstudy-open') return freezerMist(sheet, t);
    if (propSheets.get(name) === sheet) return paintProp(name, sheet, rects, frame, t);
    if (name === 'bear-feather' && action === 'tickle' && sheet === 'k67-sheet-004') {
      return tickleBear(sheet, rects[frame], frame, t);
    }
    if (action === 'skipStep' && sheet === 'physfix01-sheet-001') return skipOnPath(sheet, frame, t);
    if (action === 'pressPin' && sheet === 'physfix10-sheet-001') return pressIntoCork(sheet, t);
    const [x,y,w,h] = rects[frame];
    // Use one scale for the entire row. Crop boundaries can change by a few
    // pixels to clear adjacent poses without moving the subject's anchor.
    const side = images[sheet].naturalWidth / 4;
    const row = Math.round(y / side);
    // Generated sheets share a measured row across all poses. A tall row can
    // extend beyond the ideal grid, especially when the other rows are blank.
    const measured = sheet.includes('-sheet-');
    const size = measured ? Math.min(414, 458 * side / h) : 414;
    const scale = size / side;
    const left = 384 - size/2, top = 256 - size/2;
    let dx = 0, dy = 0;
    const travel = windowed(t,.06,.94);
    if (action === 'jet') {
      dx = 180*(travel-.5);
      dy = -20*travel*travel;
    }
    // Only the original sheets have the measured runway, toe and seed landmarks.
    // New batches can reuse the timing and travel with a different row or subject.
    if (action === 'jet' && sheet === 'k2-06' && name === 'k2-jet.n.01') {
      pen.save();
      pen.globalAlpha = 1-windowed(t,.39,.78);
      region(sheet,[330,227,289,33],86,top+227*scale,596,33*scale);
      pen.restore();
      if (frame < 2) {
        const cut = frame === 0 ? 227 : 226;
        region(sheet,[x,0,w,cut],left+dx+(x-frame*side)*scale,top+dy,w*scale,cut*scale);
        if (frame === 0) region(sheet,[144,227,21,5],left+dx+144*scale,top+dy+227*scale,21*scale,5*scale);
        return;
      }
    } else if (action === 'swim') {
      dx = 154*(.5-travel);
      dy = 5*Math.sin(4*Math.PI*t);
    } else if (action === 'glide' || action === 'run') {
      dx = 132*(travel-.5);
    } else if (action === 'turtle' || action === 'crawl') {
      dx = 46*(travel-.5);
    } else if (action === 'fly' && frame === 2) {
      dy = -4*Math.sin(8*Math.PI*t);
    } else if (sheet === 'k2-02' && name === 'k2-kangaroo.n.01') {
      // Place the leading toe at each contact before moving across the jump.
      const toe = [288,237.5,0,245.5][frame];
      dx = frame === 2 ? -24 + 134*windowed(t,.36,.55)
                       : (t < .36 ? -90 : 54) + (288-toe)*scale;
      dy = -12*Math.sin(Math.PI*windowed(t,.36,.55));
    }
    if (action === 'peck' && sheet === 'k2-01' && name === 'k2-chick.n.01' && frame < 2) {
      // The seed remains on the ground until contact, then follows the bill.
      const lifting = t >= .41;
      region(sheet,[864,267,15,9],left+(lifting ? 264 : 237)*scale,
             top+(lifting ? 203 : 267)*scale,15*scale,9*scale);
    }
    const nominalTop = 256 + (y - (row + .5) * side) * scale;
    // Allow 20 units of upward travel and five down without changing the anchor.
    const rowTop = measured ? Math.max(30, Math.min(nominalTop, 497 - h * scale)) : nominalTop;
    // Optional offsets register a stationary landmark across separately painted poses.
    // Offsets are measured in source pixels and never alter the sampled rectangle.
    const anchor = offsetX?.[frame] ?? 0;
    region(sheet,rects[frame],384+dx+(x+anchor-(frame+.5)*side)*scale,
           rowTop+dy,w*scale,h*scale);
    if (name === 'mouse-at-corner' && sheet === 'k11-sheet-001' && beat === 3 && frame === 3) {
      pen.save();
      pen.translate(384+dx+(anchor-(frame+.5)*side)*scale,rowTop+dy-y*scale);
      pen.scale(scale,scale);
      emptyCorner(sheet);
      pen.restore();
    }
    if (name === 'magnifying-glass' && sheet === 'k97-sheet-005') {
      // The two poses keep the lens in the same hand. Catch the light in
      // the angled glass as she lowers it and looks through it again.
      const [cx,cy] = frame === 0 ? [216,91] : [208,115];
      const phase = frame === 1 ? (t-.31)/.45 : t < .31 ? t/.31 : (t-.76)/.24;
      pen.save();
      pen.translate(384+(x+cx-(frame+.5)*side)*scale,rowTop+cy*scale);
      pen.rotate(.49);
      pen.scale(scale,scale);
      pen.globalCompositeOperation='source-over';
      pen.beginPath();
      pen.ellipse(0,0,7,15,0,0,Math.PI*2);
      pen.clip();
      pen.globalAlpha = Math.sin(Math.PI*phase)**2;
      pen.fillStyle='rgba(255,255,255,.8)';
      pen.fillRect(-9+15*phase,-16,3,32);
      pen.restore();
    }
  };
}
