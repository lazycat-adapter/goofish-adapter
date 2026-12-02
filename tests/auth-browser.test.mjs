import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';

const chrome = process.env.CHROME_BIN || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync);
const source = readFileSync(new URL('../content/auth-login.js', import.meta.url), 'utf8');

async function render(t, handler, path = "/") {
  const profile = mkdtempSync(join(tmpdir(), 'goofish-login-'));
  t.after(() => rmSync(profile, {recursive:true, force:true, maxRetries:4}));
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const {stdout} = await promisify(execFile)(chrome, [
    '--headless', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
    '--user-data-dir=' + profile, '--virtual-time-budget=4000', '--dump-dom', 'http://127.0.0.1:' + server.address().port + path,
  ], {timeout:20000});
  return stdout;
}

test('Goofish’s native form handles automatic login, opt out, SPA logout and rotation', {
  skip: !chrome && 'Set CHROME_BIN to run with Chrome.',
}, async t => {
  const page = `<!doctype html><meta charset="utf-8"><div id="app"></div><output id="result">pending</output><script>
const root = document.querySelector('#app');
const delay = () => new Promise(r => setTimeout(r, 40));
const assert = (value, why) => { if (!value) throw Error(why); };
const form = '<form><section><input id="username" type="text" required><input id="password" type="password" required></section><footer><button type="submit">登录</button></footer></form>';
const route = path => history.replaceState(null, '', path);
const saved = {uid:'owner', username:'admin', password:'fixture-password'};
let reads = 0, calls = [], valid = false;
window.fetch = async (url, options) => {
  calls.push({url, header: new Headers(options.headers).get('X-LazyCat-Goofish-Login'), body: JSON.parse(options.body)});
  return new Response('{}', {status:valid ? 200 : 401});
};
const inject = () => (function(ctx){ ${source} })({
  safe_uid:'owner', request:{host:location.host}, persist:{get:async () => { reads++; return saved; }},
});
function mount() {
  root.innerHTML = form;
  const formEl = root.querySelector('form'), username = formEl.querySelector('#username'), password = formEl.querySelector('#password');
  const model = {};
  for (const input of [username, password]) input.addEventListener('input', () => { model[input.id] = input.value; });
  formEl.addEventListener('submit', async event => {
    event.preventDefault();
    const result = await fetch('/auth/status', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(model)});
    if (result.ok) {
      localStorage.setItem('auth_username', model.username);
      localStorage.setItem('auth_logged_in', 'true');
      route('/dashboard'); root.innerHTML = '';
    }
  });
}
(async () => {
  route('/settings'); mount(); inject(); await delay();
  assert(!reads && !root.querySelector('[type=checkbox]'), 'touched unrelated form');
  root.innerHTML = ''; route('/login'); mount(); await delay();
  assert(reads === 1 && calls.length === 1, 'expected exactly one native auto submission');
  assert(calls[0].header === 'auto:owner' && calls[0].body.password === saved.password && calls[0].body.username === saved.username, 'auto form event or header missing');
  assert(root.querySelector('#password').value === '', 'stale password left in form');
  assert(root.querySelector('[type=checkbox]').checked, 'remember defaults to unchecked');
  root.querySelector('[type=checkbox]').checked = false;
  const password = root.querySelector('#password');
  password.value = 'updated'; password.dispatchEvent(new Event('input', {bubbles:true}));
  valid = true; root.querySelector('form').requestSubmit(); await delay();
  assert(calls[1].header === 'forget:owner' && calls[1].body.password === 'updated', 'native opt-out missing');
  assert(localStorage.getItem('auth_logged_in') === 'true' && localStorage.getItem('auth_username') === 'admin', 'native session missing');
  assert(!JSON.stringify(localStorage).includes(saved.password), 'password in localStorage');
  localStorage.removeItem('auth_logged_in'); localStorage.removeItem('auth_username'); route('/login'); mount();
  inject(); await delay(); assert(calls.length === 2 && !root.querySelector('#password').value, 'immediate re-login after logout');
  await fetch('/api/accounts', {method:'POST',body:JSON.stringify({fixture:true})});
  assert(calls[2].header === null, 'unexpected account-management request modification');
  document.querySelector('#result').textContent = 'pass';
})().catch(e => document.querySelector('#result').textContent = e.message);
</script>`;
  const stdout = await render(t, (_req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(page);
  });
  assert.equal(stdout.match(/<output id="result">([^<]*)<\/output>/)?.[1], 'pass');
});

const dist = new URL('../content/upstream/dist/', import.meta.url);
test('packaged Vue login posts the saved credentials and resumes the requested results page', {
  skip: !chrome ? 'Set CHROME_BIN to run with Chrome.' :
    !existsSync(new URL('index.html', dist)) && 'Prepare the upstream payload first.',
}, async t => {
  const credentials = {username:'admin', password:'fixture-password'};
  const page = readFileSync(new URL('index.html', dist), 'utf8').replace('</body>', `<output id="logged"></output>
<script>
(function(ctx){ ${source} })({
  safe_uid:'owner', request:{host:location.host}, persist:{get:async () => ({uid:'owner', ...${JSON.stringify(credentials)}})}
});
setInterval(() => {
  document.querySelector('#logged').textContent = location.pathname + ' ' + localStorage.getItem('auth_username') + ' ' + localStorage.getItem('auth_logged_in');
}, 50);
</script></body>`);
  const posts = [];
  const stdout = await render(t, async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (/^\/assets\/[\w.-]+\.(css|js)$/.test(path)) {
      res.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : 'text/css');
      res.end(readFileSync(new URL(path.slice(1), dist)));
    } else if (path === '/auth/status') {
      let body = '';
      for await (const chunk of req) body += chunk;
      posts.push({form:JSON.parse(body), mode:req.headers['x-lazycat-goofish-login']});
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({authenticated:true, username:'admin'}));
    } else if (path === '/api/results/files') {
      res.setHeader('Content-Type', 'application/json');
      res.end('{"files":[]}');
    } else if (path === '/login') {
      res.setHeader('Content-Type', 'text/html');
      res.end(page);
    } else {
      res.writeHead(404).end();
    }
  }, '/login?redirect=/results');
  assert.deepEqual(posts, [{form:credentials, mode:'auto:owner'}]);
  assert.match(stdout, /<output id="logged">\/results admin true<\/output>/);
});
