import test from 'node:test';
import assert from 'node:assert/strict';
import { isReviewer } from '../local-catalog.js';

test('preview library requires a verified matching Supabase identity', async () => {
  const auth = {
    getUser: async token => ({
      data: {user:{id:token, email_confirmed_at:token==='pending'?null:'verified'}},
      error:token==='invalid' ? Error('expired') : null,
    }),
  };
  assert.equal(await isReviewer(null,'a',auth),false);
  assert.equal(await isReviewer('Bearer b','a',auth),false);
  assert.equal(await isReviewer('Bearer pending','pending',auth),false);
  assert.equal(await isReviewer('Bearer invalid','invalid',auth),false);
  assert.equal(await isReviewer('Bearer a','a',auth),true);
});
