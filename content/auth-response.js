if (!ctx.safe_uid || ctx.request.method !== 'POST' || ctx.request.path !== '/auth/status') return;
try {
  const key = 'goofish.native-login.v1';
  const pending = ctx.flow.get(key);
  if (!pending || pending.uid !== ctx.safe_uid) return;
  const current = ctx.persist.get(key);
  if ((current?.revision || '') !== pending.revision) return;
  if (pending.mode === 'auto') {
    // A rotated deployment password may be rejected. Leave the next login interactive.
    if (ctx.status === 401 && current?.username === pending.username && current.password === pending.password) {
      ctx.persist.del(key);
    }
    return;
  }
  if (ctx.status !== 200) return;
  const result = ctx.body.getJSON();
  if (result?.authenticated !== true || result.username !== pending.username) return;
  if (pending.mode === 'forget') {
    ctx.persist.del(key);
  } else {
    ctx.persist.set(key, {
      uid: ctx.safe_uid, username: pending.username, password: pending.password,
      revision: Date.now().toString(36) + Math.random().toString(36).slice(2),
    });
  }
} catch {
  // Remembering credentials is secondary to the successful native login.
}
