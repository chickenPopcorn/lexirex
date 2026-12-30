// The standalone study and Learn each own one canvas. Reuse the card art
// already in the deck. Only flutter needs an extra sheet.
if (!demo && params.get('motion') !== 'still') story = (() => {
  const art = el('art');
  const canvas = document.createElement('canvas');
  canvas.width = 1152;
  canvas.height = 768;
  canvas.hidden = true;
  canvas.setAttribute('role','img');
  art.after(canvas);
  /* SCENES */
  if (!pen) return null;

  const scenes = new Map([
    ['flutter.v.flap-wings', ['flight',flutter,2450]],
    ['balloon.n.hot-air', ['balloon',balloon,3180]],
    ['honey.n.bee-food', ['honey',honey,2850]]
  ]);
  let request, generation=0;
  function stop(){
    generation++;
    cancelAnimationFrame(request);
  }
  function reset(){
    stop();
    canvas.hidden=true;
    art.hidden=false;
  }
  async function play(card){
    const scene=scenes.get(card.id);
    if(!scene || reducedMotion.matches || document.hidden)return;
    stop();
    const ticket=generation;
    const [key,render,duration]=scene;
    images[key]=art;
    const sources=[art];
    if(key==='flight'){
      if(!images['owl-poses']){
        const owl=new Image();
        owl.src='data:image/webp;base64,{{OWL}}';
        images['owl-poses']=owl;
      }
      sources.push(images['owl-poses']);
    }
    try{
      await Promise.all(sources.map(img=>img.decode()));
    }catch{
      if(ticket===generation) reset();
      return;
    }
    if(ticket!==generation)return;
    canvas.setAttribute('aria-label',card.alt);
    const start=performance.now();
    function frame(now){
      if(ticket!==generation)return;
      const t=clamp((now-start)/duration);
      paintScene(render,t,'story');
      canvas.hidden=false;
      art.hidden=true;
      if(t<1)request=requestAnimationFrame(frame);
    }
    request=requestAnimationFrame(frame);
  }
  reducedMotion.addEventListener('change',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
  window.addEventListener('pagehide',reset);
  return {play,stop,reset};
})();
