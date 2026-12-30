import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../media/worker.js';
import { loadMedia, mediaOrigin } from '../library.js';

const art = 'media/K/' + 'a'.repeat(64) + '.webp';
const clip = 'media/K/' + 'b'.repeat(64) + '.mp3';
const sheet = 'media/K/' + 'c'.repeat(64) + '.webp';
const manifest = {
  deck: [{id:'bat.n.01', src:art, voice:clip, meaningVoice:clip}],
  extras: { illustrations:art, 'sounds.bat':clip, 'relationArt.animals':art },
};

test('R2 session requires an assigned Supabase user, serves only K media and supports audio ranges', async t => {
  const env = {
    SUPABASE_URL:'https://test.invalid', SUPABASE_PUBLISHABLE_KEY:'test', MEDIA_SECRET:'fixture',
    MEDIA:{
      async get(path, options) {
        if (path === 'motion/K/v1.json') return { json:async()=>({hands:sheet}) };
        assert.ok([art,clip,sheet].includes(path));
        return {body:'ok',size:options?.range?20:2,httpEtag:'"tag"',
          range:options?.range?{offset:0,length:2}:undefined};
      },
    },
  };
  const read = (url, opts={}) => worker.fetch(new Request(new URL(url, mediaOrigin),opts),env);
  const request = (who) => read('/session',{method:'POST',headers:{Authorization:'Bearer '+who}});
  t.mock.method(globalThis, 'fetch', async (url,options) => {
    assert.equal(url,env.SUPABASE_URL+'/rest/v1/rpc/talesaurus_catalog');
    assert.equal(options.headers.apikey,'test');
    assert.equal(options.redirect,'manual');
    return Response.json(options.headers.Authorization==='Bearer owner'?manifest:null);
  });
  assert.equal((await read('/session',{method:'POST'})).status,401);
  const site = await read('/session',{method:'POST',headers:{origin:'https://vocab.pollos.us'}});
  assert.equal(site.status,401);
  assert.equal(site.headers.get('access-control-allow-origin'),'https://vocab.pollos.us');
  assert.equal((await read('/session',{method:'POST',headers:{origin:'https://lexirex.pollos.us'}})).status,403);
  assert.equal((await request('other')).status,403);
  assert.equal((await read('/'+art)).status,403);
  const ticket = await (await request('owner')).json();
  const library = await loadMedia(manifest, null, async()=>ticket);
  const card = library.deck[0];
  assert.equal(card.src,library.illustrations);
  assert.equal(card.src,library.relationArt.animals);
  assert.equal(card.voice,library.sounds.bat);
  assert.equal((await read(library.sheets.hands)).status,200);
  assert.equal((await read(card.src)).headers.get('content-type'),'image/webp');
  const partial = await read(card.voice,{headers:{range:'bytes=0-1'}});
  assert.equal(partial.status,206);
  assert.equal(partial.headers.get('content-range'),'bytes 0-1/20');
  assert.equal(partial.headers.get('content-type'),'audio/mpeg');
  assert.equal((await read(card.src.replace('/K/', '/other/'))).status,404);
  assert.equal((await read(card.src,{headers:{origin:'https://other.invalid'}})).status,403);
  const changed = new URL(card.src);
  changed.searchParams.set('exp', ticket.exp+1);
  assert.equal((await read(changed)).status,403);
  changed.searchParams.set('exp', '1000000000');
  assert.equal((await read(changed)).status,403);
});

test('a denied grant never falls through to an older catalog or Storage', async () => {
  await assert.rejects(loadMedia(manifest, null, async()=>{throw Error('Denied')}), /Denied/);
  const bad = {...manifest,deck:[{...manifest.deck[0],src:'../private'}]};
  await assert.rejects(loadMedia(bad,null,async()=>({sig:'x',exp:123,sheets:{}})),/Invalid asset/);
});

test('a text-only definition needs no audio URL', async () => {
  const textOnly = { ...manifest.deck[0], meaning:'A flying mammal.' };
  delete textOnly.meaningVoice;
  const catalog = await loadMedia({deck:[textOnly],extras:{}}, null,
    async()=>({sig:'sample',exp:2000000000,sheets:{}}));
  assert.equal(catalog.deck[0].meaning,textOnly.meaning);
  assert.equal(catalog.deck[0].meaningVoice,undefined);
  assert.ok(catalog.deck[0].voice.startsWith(mediaOrigin+'/media/K/'));
});
