"""Browser checks for all cards in the read-only Kindergarten animation export."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[2] / ".private"
deck = (root / 'cards/k-lively.html').as_uri()
out = root / "story-check"
out.mkdir(exist_ok=True)
plan = json.loads(Path(__file__).with_name("plan.json").read_text())
errors = []
with sync_playwright() as api:
    b = api.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    p = b.new_page(viewport={"width": 1000, "height": 760})
    p.on("pageerror", lambda error: errors.append(str(error)))
    p.set_default_timeout(4000)
    p.goto((root / 'cards/k-review.html').as_uri())
    total = p.locator('article').count()
    assert total in (100, 200)
    if total == 100:
        plan = {k: v for k,v in plan.items() if len(v) == 3}
    expect(p.locator("article")).to_have_count(total)
    expect(p.locator("a[href^='k-lively.html#']")).to_have_count(total)
    p.get_by_role("link", name="Open groundhog card").click()
    expect(p.locator("#word")).to_have_text("groundhog")
    expect(p.locator("canvas")).to_be_visible()
    p.goto((root / 'cards/k-story.html').as_uri()+'?all=1#peek')
    expect(p.locator("#word")).to_have_text("peek")
    assert p.url.startswith(deck)
    p.goto(deck)
    expect(p.locator('#motion,#all,footer a')).to_have_count(0)
    expect(p.locator("#word")).to_have_text("sunflower")
    expect(p.locator("#count")).to_have_text(f"1 / {total}")
    p.locator("#prev").click()
    expect(p.locator("#count")).to_have_text(f"{total} / {total}")
    p.locator("#jump").select_option("seahorse")
    p.keyboard.press("Tab")
    p.keyboard.press("ArrowRight")
    expect(p.locator("#word")).to_have_text("umbrella")
    expect(p.locator("#count")).to_have_text(f"5 / {total}")
    assert p.evaluate("plan")==plan
    expect(p.locator("#jump option")).to_have_count(total)
    p.evaluate('document.fonts.ready')
    report=p.evaluate("""async()=>{
      const scratch=document.createElement('canvas');
      scratch.width=240;scratch.height=160;
      const ctx=scratch.getContext('2d',{willReadFrequently:true});
      const results={};
      for(const word of words){
        choose(word,false,false);
        await poster.decode();
        const setup=plan[word.sense_id];
        const [n,d]=setup;
        if(sheetOf[n])await source(sheetOf[n]);
        if(n==='leap')await source('hare-poses');
        await new Promise(requestAnimationFrame);
        if(canvas.hidden||!poster.hidden||!stories[n])throw Error('Missing '+n);
        let cropped=0,changed=0,min=Infinity,peak=0,first;
        for(let step=0;step<=64;step++){
          paintScene(stories[n],step/64,'story');
          ctx.drawImage(canvas,0,0,240,160);
          const rgba=ctx.getImageData(0,0,240,160).data;
          let border=0,diff=0,ink=0;
          for(let j=0;j<rgba.length;j+=4){
            const x=j/4%240,y=Math.floor(j/960);
            if(rgba[j+1]<219){
              ink++;
              if(x===0||x===239||y===0||y===159)border++;
            }
            // Compare with the first exposure so a slow sunrise counts
            // even when consecutive colors differ by only one channel.
            if(first && (Math.abs(first[j]-rgba[j])>12 || Math.abs(first[j+1]-rgba[j+1])>12 || Math.abs(first[j+2]-rgba[j+2])>12))diff++;
          }
          if(border>2)cropped++;
          if(diff>=3)changed++;
          peak=Math.max(peak,diff);
          min=Math.min(min,ink);
          if(!first)first=rgba;
        }
        results[word.spelling]={cropped,changed,min,peak};
      }
      return results;
    }""")
    (out / 'lively.json').write_text(json.dumps(report,indent=2))
    assert len(report)==len(plan)==total
    problems={k:v for k,v in report.items() if v and (v['cropped'] or not v['changed'] or v['min']<200)}
    print('Frame issues:',problems)
    # Check the live replay control, not just the isolated scene. A light
    # sweep across the boards also changes pixels but leaves the backrest still.
    p.locator("#jump").select_option("porch")
    p.locator("#picture").click()
    p.wait_for_function("clock && !canvas.hidden")
    p.evaluate("""async()=>{
      clock.pause();
      const sample=async t=>{
        clock.currentTime=t*clock.effect.getTiming().duration;
        await new Promise(requestAnimationFrame);
        return pen.getImageData(0,0,canvas.width,canvas.height).data;
      };
      const rest=await sample(0), back=await sample(.118), forward=await sample(.36);
      const end=await sample(.9999);
      let backrest=0;
      for(let i=0;i<rest.length;i+=4){
        const x=(i/4)%canvas.width, y=Math.floor(i/(canvas.width*4));
        if(Math.abs(back[i+1]-forward[i+1])>12){
          if(x<565||x>777||y<300||y>533)throw Error('Moving porch background');
          if(y<390)backrest++;
        }
        if(Math.abs(rest[i+1]-end[i+1])>12)throw Error('Chair did not settle');
      }
      if(backrest<500)throw Error('Stationary rocking chair');
    }""")
    p.keyboard.press("Escape")
    # Exercise the player as well as the renderers, including rapid
    # replacement and aborts while drawing.
    for word in [k for k,v in report.items() if v]:
        p.locator('#jump').select_option(word)
        p.wait_for_function("clock && clock.currentTime>25 && !canvas.hidden")
        expect(p.locator('#word')).to_have_text(word)
        p.locator('#picture').click()
        p.wait_for_function("clock && clock.currentTime>25 && !activeClip")
    p.set_viewport_size(dict(width=390,height=844))
    p.locator('#jump').select_option('cartwheel')
    p.locator('#jump').blur()
    box=p.locator('article').bounding_box()
    y=box['y']+box['height']*.45
    session=p.context.new_cdp_session(p)
    for j in range(10):
        session.send('Input.dispatchTouchEvent',
            dict(type='touchStart' if j==0 else 'touchMove',
                 touchPoints=[dict(x=box['x']+box['width']*(.83-j*.07),y=y)]))
    session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    session.detach()
    expect(p.locator('#word')).to_have_text('pigpen')
    p.locator('#jump').select_option('peel')
    p.locator('#word').click()
    p.wait_for_function('clock && !!activeClip && !activeClip.paused')
    p.locator('#gloss').click()
    p.wait_for_function('activeClip.src===card.gloss_audio && !activeClip.paused')
    p.locator('#picture').click()
    p.wait_for_function('!activeClip && clock && clock.currentTime>50')
    p.keyboard.press("Escape")
    assert p.evaluate("!clock && !activeClip && !poster.hidden")
    p.locator('#next').click()
    p.locator('#prev').click()
    expect(p.locator('#word')).to_have_text('peel')
    p.wait_for_function('clock && !canvas.hidden')
    expect(p.locator('#repeat')).to_have_count(0)
    p.wait_for_function('!clock && !canvas.hidden && loopTimer!==null')
    # Hold the final frame without audio or an animation clock, then start one silent pass.
    p.evaluate('''async()=>{
      const start=performance.now(), last=canvas.toDataURL();
      await new Promise(resolve=>setTimeout(resolve,2500));
      if(clock || activeClip || canvas.toDataURL()!==last)throw Error('Final frame lost');
      while(!clock && performance.now()-start<3900)await new Promise(requestAnimationFrame);
      if(!clock || performance.now()-start<2900 || activeClip || loopTimer!==null)
        throw Error('Expected a silent restart after three seconds');
      clock.finish();
    }''')
    p.wait_for_function('loopTimer!==null')
    p.keyboard.press('Escape')
    assert p.evaluate('!clock && loopTimer===null && !autoPlay && !poster.hidden')
    for w,h in [(320,568),(390,844),(768,1024),(844,390),(1000,760)]:
        p.set_viewport_size(dict(width=w,height=h))
        assert p.evaluate("""()=>{
          return words.every(w=>{
            card=w;present(false,false);
            return document.documentElement.scrollWidth<=innerWidth &&
            el('word').getBoundingClientRect().right<=document.querySelector('article').getBoundingClientRect().right+1
          })
        }"""),(w,h)
    p.emulate_media(reduced_motion='reduce')
    assert p.evaluate("""async()=>{
      for(const word of words){
        choose(word,false,true);
        await poster.decode();
        const landing=word.spelling==='hopscotch';
        if(landing)await new Promise(requestAnimationFrame);
        if(canvas.hidden===landing || poster.hidden!==landing || clock || !el('picture').disabled || loopTimer!==null)return false;
      }
      return true
    }""")
    assert not errors, errors
    assert not problems,problems
    print(total,'drafts,',sum(bool(v) for v in report.values()),'moving pictures, 65 samples each, reduced motion, audio, replay, stop, navigation and layout passed.')
    b.close()
