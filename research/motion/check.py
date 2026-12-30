"""Test the offline build in isolated browser profiles; no learner data."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import json

root = Path(__file__).resolve().parents[2]/'.private'
url=(root/'cards/motion.html').as_uri()+'?hold'
folder=root/'motion-lab'
with sync_playwright() as api:
    b=api.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
    errors=[]
    for w,h in [(1000,760),(390,844),(320,568),(844,390)]:
        p=b.new_page(viewport=dict(width=w,height=h),has_touch=w<500)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(4000)
        p.goto(url)
        p.wait_for_selector('body[data-ready]')
        p.evaluate('document.fonts.ready')
        p.screenshot(path=folder/f'view-{w}.png',full_page=True)
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        for mode in ['simple','still','story']:
            p.locator(f'[data-mode={mode}]').click()
            assert p.locator('#replay').is_visible()==(mode!='still')
        if w<500:p.locator('#stage').tap()
        p.keyboard.press('ArrowRight')
        p.keyboard.press('ArrowLeft')
        assert p.locator('#word').inner_text()=='flutter'
        p.keyboard.press('Escape')
        assert p.evaluate('!playhead && !voice')
        p.emulate_media(reduced_motion='reduce')
        p.locator('#word').click()
        assert p.evaluate('!playhead')
        assert not p.locator('#replay').is_visible()
        p.emulate_media(reduced_motion='no-preference')
        p.locator('#stage').click()
        p.locator('#replay').click()
        assert p.evaluate('document.getAnimations().length === 1 && !voice')
        p.keyboard.press('Escape')
        print('Modes, interruption, keyboard and reduced motion',w,'passed')
        p.close()
    p=b.new_page(viewport=dict(width=1000,height=760))
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url)
    p.wait_for_selector('body[data-ready]')
    p.evaluate("document.fonts.ready")
    results=p.evaluate("""async()=>{
      const result={};
      for(let i=0;i<cards.length;i++){
        current=i;
        const id=cards[i][0];
        await new AudioContext().decodeAudioData(await (await fetch(media[id+'Voice'])).arrayBuffer());
        result[id]={};
        const sample=document.createElement('canvas');
        sample.width=256;sample.height=171;
        const ctx=sample.getContext('2d',{willReadFrequently:true});
        for(const variant of modes){
          mode=variant;
          let previous,clipped=0,changing=0,peak=0;
          for(let f=0;f<=100;f++){
            draw(f/100);
            ctx.drawImage(canvas,0,0,256,171);
            const pixels=ctx.getImageData(0,0,256,171).data;
            let diff=0,border=0;
            for(let j=0;j<pixels.length;j+=4){
              if(previous && Math.abs(previous[j+1]-pixels[j+1])>14)diff++;
              const n=j/4,x=n%256,y=Math.floor(n/256);
              if((x===0||x===255||y===0||y===170) && pixels[j+1]<218)border++;
            }
            if(border>1)clipped++;
            if(diff>3)changing++;
            peak=Math.max(peak,diff);
            previous=pixels;
          }
          result[id][variant]={clipped,changing,peak};
        }
      }
      return result;
    }""")
    print(json.dumps(results))
    for name,versions in results.items():
        assert versions['still']['changing']==0
        assert versions['story']['changing']>30
        assert all(v['clipped']==0 for v in versions.values()), name
    if os.getenv('TIMING'):
        p.set_default_timeout(30000)
        timing=p.evaluate("""async()=>{
          let times={};
          for(let i=0;i<cards.length;i++){
            current=i;mode='story';const frames=[];
            const start=performance.now();play();
            while(playhead)frames.push(await new Promise(requestAnimationFrame));
            const deltas=frames.slice(1).map((n,j)=>n-frames[j]).sort((a,b)=>a-b);
            times[cards[i][0]]={ms:Math.round(performance.now()-start),frames:frames.length,
             p95:Math.round(deltas[Math.floor(deltas.length*.95)]*10)/10,over50:deltas.filter(x=>x>50).length};
          }
          return times;
        }""")
        print(timing)
        (folder/'timing.json').write_text(json.dumps(timing,indent=2))
    (folder/'frames.json').write_text(json.dumps(results,indent=2))
    assert not errors,errors
    b.close()
