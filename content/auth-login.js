// Goofish owns validation, POST /auth/status, the SPA redirect and its two native session flags.
if (!ctx.safe_uid || !window.isSecureContext || window !== window.top ||
    location.host !== ctx.request.host || !document.querySelector('#app')) return;
const ownerKey = 'goofish.lazycat-session-owner';
const previousOwner = localStorage.getItem(ownerKey);
if (previousOwner !== ctx.safe_uid) {
  localStorage.setItem(ownerKey, ctx.safe_uid);
  if (localStorage.getItem('auth_logged_in') || localStorage.getItem('auth_username')) {
    localStorage.removeItem('auth_logged_in');
    localStorage.removeItem('auth_username');
    location.reload();
    return;
  }
}
if (window.__goofishLazyCatLogin) return;
window.__goofishLazyCatLogin = true;

let eligible = localStorage.getItem('auth_logged_in') !== 'true';
let active;
let autoForm;
for (const type of ['pointerdown', 'keydown', 'input']) {
  document.addEventListener(type, event => { if (event.isTrusted) eligible = false; }, true);
}
function inputValue(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', {bubbles: true}));
}
const nativeFetch = window.fetch.bind(window);
window.fetch = function(resource, options) {
  if (resource !== '/auth/status' || options?.method !== 'POST' || location.pathname !== '/login' ||
      !active?.form.isConnected) return nativeFetch(resource, options);
  const {form, password, remember} = active;
  const mode = autoForm === form ? 'auto' : (remember.checked ? 'remember' : 'forget');
  autoForm = undefined;
  eligible = false;
  const headers = new Headers(options.headers);
  headers.set('X-LazyCat-Goofish-Login', mode + ':' + encodeURIComponent(ctx.safe_uid));
  if (mode !== 'auto') return nativeFetch(resource, {...options, headers});
  const submitted = password.value;
  return nativeFetch(resource, {...options, headers}).then(response => {
    if ((response.status === 401 || response.status === 409) && form.isConnected && password.value === submitted) {
      inputValue(password, '');
    }
    return response;
  });
};

async function mountLogin() {
  if (location.pathname !== '/login' || localStorage.getItem(ownerKey) !== ctx.safe_uid) return;
  const username = document.querySelector('#app form input#username[type="text"]');
  const form = username?.form;
  if (!form || active?.form === form) return;
  const password = form.querySelector('input#password[type="password"]');
  const submit = form.querySelector('button[type="submit"]');
  if (!password || !submit) return;
  const label = document.createElement('label');
  label.className = 'flex items-center gap-2 px-6 mb-3 text-sm';
  const remember = document.createElement('input');
  remember.type = 'checkbox';
  remember.checked = true;
  const english = document.documentElement.lang.toLowerCase().startsWith('en');
  label.append(remember, english ? 'Remember this Goofish login for my LazyCat user' : '为当前微服用户记住此应用账号和密码，下次自动登录');
  active = {form, password, remember};
  form.insertBefore(label, form.lastElementChild);
  if (!eligible || username.value || password.value || form.querySelector('[role="alert"]')) return;
  const saved = await ctx.persist.get('goofish.native-login.v1');
  if (!eligible || saved?.uid !== ctx.safe_uid || !saved.username || !saved.password ||
      !remember.checked || !form.isConnected || submit.disabled || username.value || password.value ||
      location.pathname !== '/login' || localStorage.getItem(ownerKey) !== ctx.safe_uid) return;
  eligible = false;
  inputValue(username, saved.username);
  inputValue(password, saved.password);
  // The upstream Input uses VueUse's passive v-model. Its parent receives the changes on the next microtask.
  await Promise.resolve();
  if (!form.isConnected || username.value !== saved.username || password.value !== saved.password ||
      localStorage.getItem(ownerKey) !== ctx.safe_uid) return;
  autoForm = form;
  try { form.requestSubmit(submit); } finally { autoForm = undefined; }
}
const refresh = () => { void mountLogin().catch(() => {}); };
new MutationObserver(refresh).observe(document.documentElement, {childList: true, subtree: true});
refresh();
