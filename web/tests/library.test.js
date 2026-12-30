import test from 'node:test';
import assert from 'node:assert/strict';
import { completedRounds, loadMedia } from '../library.js';

test('private media gets expiring URLs by object path, including shared game sheets', async () => {
  const manifest = {
    deck: [{src:'cat',voice:'word',meaningVoice:'meaning'}],
    extras: { 'sounds.quick': 'word', illustrations:'group', 'relationArt.things':'things' },
  };
  let calls = 0;
  const catalog = await loadMedia(manifest, {
    async createSignedUrls(paths, seconds) {
      calls++;
      assert.equal(seconds, 3600);
      assert.equal(paths.length, 5);
      return { data: paths.reverse().map(path=>({path, signedUrl:'signed/' + path})) };
    },
  });
  assert.equal(catalog.deck[0].src, 'signed/cat');
  assert.equal(catalog.deck[0].meaningVoice, 'signed/meaning');
  assert.equal(catalog.sounds.quick, 'signed/word');
  assert.equal(catalog.illustrations, 'signed/group');
  assert.equal(catalog.relationArt.things, 'signed/things');
  await catalog.renew();
  assert.equal(calls, 1);
  await assert.rejects(loadMedia(manifest, {async createSignedUrls(){return {data:[]};}}), /Missing/);
});

test('completed rounds keep their ID across a failed response, reload and account switch', async () => {
  const storage = Object.create({
    setItem(k,v){ this[k] = v; },
    getItem(k){ return this[k]; },
    removeItem(k){ delete this[k]; },
  });
  const sent = [];
  const a = completedRounds('a', async data=>{sent.push(data);throw Error('offline');}, storage);
  a.finish('listen', [{sense:'cat.n.01', correct:true}]);
  await a.flush();
  assert.equal(a.pending, true);
  assert.equal(a.error, true);
  a.close();
  const b = completedRounds('b', async data=>sent.push(data), storage);
  await b.flush();
  assert.equal(sent.length, 1);
  const retry = completedRounds('a', async data=>sent.push(data), storage);
  await retry.flush();
  assert.equal(retry.pending, false);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
});
