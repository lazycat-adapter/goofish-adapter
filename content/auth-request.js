// The native Vue login form marks only its own Goofish web-password request.
if (ctx.request.method !== 'POST' || ctx.request.path !== '/auth/status') return;
const header = 'X-LazyCat-Goofish-Login';
const marker = ctx.headers.get(header);
if (!marker) return;
ctx.headers.del(header);
if (!ctx.safe_uid || ctx.headers.get('Origin') !== 'https://' + ctx.request.host) return;
const site = ctx.headers.get('Sec-Fetch-Site');
if (site && site !== 'same-origin') return;
const [mode, actor] = marker.split(':');
if (!['remember', 'forget', 'auto'].includes(mode)) return;
if (actor !== encodeURIComponent(ctx.safe_uid)) {
  ctx.response.send(409, 'LazyCat user changed. Reload the page.');
  return;
}

try {
  const {username, password} = ctx.body.getJSON();
  if (typeof username !== 'string' || !username || typeof password !== 'string' || !password) return;
  const key = 'goofish.native-login.v1';
  const current = ctx.persist.get(key);
  if (mode === 'auto' && (!current || current.uid !== ctx.safe_uid ||
      current.username !== username || current.password !== password)) {
    ctx.response.send(409, 'Saved login changed. Reload the page.');
    return;
  }
  ctx.flow.set(key, {uid: ctx.safe_uid, username, password, mode, revision: current?.revision || ''});
} catch {
  // A persistence failure leaves ordinary Goofish authentication available.
}
