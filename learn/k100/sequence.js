// Painted poses on a fixed camera. Timings are fractions of the individual
// action. A repeated exposure is a hold, never a crossfade between drawings.
const beats = {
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

for (const [name, , , sheet, action, rects] of Object.values(plan)) {
  if (!sheet) continue;
  sheetOf[name] = sheet;
  const [order, cuts] = beats[action];
  stories[name] = t => {
    const frame = order[indexAt(t,cuts)];
    const [x,y,w,h] = rects[frame];
    // Use one scale for the entire row. Crop boundaries can change by a few
    // pixels to clear adjacent poses without moving the subject's anchor.
    const side = images[sheet].naturalWidth / 4;
    const row = Math.round(y / side);
    const size = 414;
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
    region(sheet,rects[frame],384+dx+(x-(frame+.5)*side)*scale,
           256+dy+(y-(row+.5)*side)*scale,w*scale,h*scale);
  };
}
