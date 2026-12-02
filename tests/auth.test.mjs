import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const script = name => new Function('ctx', readFileSync(new URL('../content/auth-' + name + '.js', import.meta.url), 'utf8'));
const passwordKey = 'goofish.native-login.v1';
function attempt(store, options = {}) {
  const {user = 'owner', mode = 'remember', path = '/auth/status', origin = 'https://goofish.test',
    username = 'admin', password = 'test-password', actor = user} = options;
  const headers = new Headers({'Origin': origin, 'Sec-Fetch-Site': 'same-origin'});
  if (mode) headers.set('X-LazyCat-Goofish-Login', mode + ':' + encodeURIComponent(actor));
  const ctx = {
    safe_uid: user, request: {method:'POST', host:'goofish.test', path}, flow: new Map(),
    headers: {get: name => headers.get(name), del: name => headers.delete(name)},
    body: {getJSON: () => ({username, password})}, persist: {get: k => store.get(k), set: (k,v) => store.set(k,v), del: k => store.delete(k)},
    response: {send: status => { ctx.denied = status; }},
  };
  script('request')(ctx);
  return {
    ctx, headers, finish(status = 200, result = {authenticated:true, username}) {
      ctx.status = status;
      ctx.body = {getJSON: () => result};
      script('response')(ctx);
    },
  };
}
test('only a successfully checked Goofish web login saves the native credentials', () => {
  const store = new Map();
  for (const options of [{path:'/api/accounts'}, {origin:'https://other.test'}, {mode:''}, {user:''}]) {
    attempt(store, options).finish();
    assert.equal(store.size, 0);
  }
  attempt(store).finish(401);
  attempt(store).finish(200, {authenticated:true, username:'different'});
  attempt(store).finish(200, {username:'admin'});
  assert.equal(store.size, 0);
  const auth = attempt(store);
  assert.equal(auth.headers.has('X-LazyCat-Goofish-Login'), false);
  assert.equal(store.size, 0);
  auth.finish();
  assert.equal(store.get(passwordKey)?.password, 'test-password');
  assert.equal(store.get(passwordKey)?.username, 'admin');
  assert.equal(store.get(passwordKey)?.uid, 'owner');
});
test('opt out, rotation and stale concurrent requests use the current saved binding', () => {
  const store = new Map();
  attempt(store).finish();
  const pending = attempt(store, {mode:'forget'});
  attempt(store, {password:'new-password'}).finish();
  pending.finish();
  assert.equal(store.get(passwordKey)?.password, 'new-password');
  attempt(store, {password:'wrong', mode:'remember'}).finish(401);
  assert.equal(store.get(passwordKey)?.password, 'new-password');
  attempt(store, {password:'old-password', mode:'auto'}).finish(401);
  assert.equal(store.get(passwordKey)?.password, 'new-password');
  attempt(store, {password:'new-password', mode:'auto'}).finish(401);
  assert.equal(store.size, 0);
  attempt(store).finish();
  attempt(store, {mode:'forget'}).finish();
  assert.equal(store.size, 0);
});
test('a stale browser tab cannot bind another LazyCat user’s credentials', () => {
  const store = new Map();
  const auth = attempt(store, {actor:'other-user'});
  assert.equal(auth.ctx.denied, 409);
  auth.finish();
  assert.equal(store.size, 0);
});
