/* ─── SERVER URL ─────────────────────────────────────────── */
// Works from both Live Server (port 5500) and localhost:3000
const SERVER = window.location.port === '3000' ? '' : 'http://localhost:3000';

/* ─── THEME ──────────────────────────────────────────────── */
(function () {
  const saved = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
})();

/* ─── TOAST ──────────────────────────────────────────────── */
function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<div class="toast-icon"></div><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('removing');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, duration);
}

/* ─── THEME TOGGLE ───────────────────────────────────────── */
function initThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  const darkIcon = document.getElementById('theme-icon-dark');
  const lightIcon = document.getElementById('theme-icon-light');
  const label = document.getElementById('theme-label');

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    if (theme === 'dark') {
      darkIcon?.classList.remove('hidden');
      lightIcon?.classList.add('hidden');
      if (label) label.textContent = 'Light';
    } else {
      darkIcon?.classList.add('hidden');
      lightIcon?.classList.remove('hidden');
      if (label) label.textContent = 'Dark';
    }
  }

  applyTheme(localStorage.getItem('theme') || 'dark');

  btn?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });
}
initThemeToggle();

/* ─── PASSWORD TOGGLE ────────────────────────────────────── */
function initPasswordToggle(btnId, inputId, showId, hideId) {
  const btn = document.getElementById(btnId);
  const input = document.getElementById(inputId);
  const show = document.getElementById(showId);
  const hide = document.getElementById(hideId);
  if (!btn) return;
  btn.addEventListener('click', () => {
    if (input.type === 'password') {
      input.type = 'text';
      show.classList.add('hidden');
      hide.classList.remove('hidden');
    } else {
      input.type = 'password';
      show.classList.remove('hidden');
      hide.classList.add('hidden');
    }
  });
}
initPasswordToggle('toggle-login-pw', 'login-password', 'eye-login-show', 'eye-login-hide');
initPasswordToggle('toggle-reg-pw', 'reg-password', 'eye-reg-show', 'eye-reg-hide');

/* ─── TABS ───────────────────────────────────────────────── */
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const panelLogin = document.getElementById('panel-login');
const panelRegister = document.getElementById('panel-register');

function switchTab(tab) {
  if (tab === 'login') {
    tabLogin.classList.add('active'); tabRegister.classList.remove('active');
    panelLogin.classList.remove('hidden'); panelRegister.classList.add('hidden');
    tabLogin.setAttribute('aria-selected', 'true'); tabRegister.setAttribute('aria-selected', 'false');
  } else {
    tabRegister.classList.add('active'); tabLogin.classList.remove('active');
    panelRegister.classList.remove('hidden'); panelLogin.classList.add('hidden');
    tabRegister.setAttribute('aria-selected', 'true'); tabLogin.setAttribute('aria-selected', 'false');
  }
}

tabLogin.addEventListener('click', () => switchTab('login'));
tabRegister.addEventListener('click', () => switchTab('register'));
document.getElementById('switch-to-register')?.addEventListener('click', () => switchTab('register'));
document.getElementById('switch-to-login')?.addEventListener('click', () => switchTab('login'));

/* ─── HELPERS ────────────────────────────────────────────── */
function setError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  if (msg) { el.textContent = msg; el.classList.remove('hidden'); }
  else { el.textContent = ''; el.classList.add('hidden'); }
}
function clearErrors(...ids) { ids.forEach(id => setError(id, '')); }
function setLoading(btn, loading, label = 'Please wait…') {
  btn.disabled = loading;
  btn.innerHTML = loading ? `<div class="spinner"></div><span>${label}</span>` : `<span>${btn.dataset.label}</span>`;
}

/* ─── LOGIN ──────────────────────────────────────────────── */
const loginBtn = document.getElementById('login-btn');
if (loginBtn) loginBtn.dataset.label = 'Sign in';

document.getElementById('login-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors('login-email-error', 'login-pw-error', 'login-general-error');

  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('login-btn');

  if (!email) { setError('login-email-error', 'Email is required'); return; }
  if (!password) { setError('login-pw-error', 'Password is required'); return; }

  setLoading(btn, true);
  try {
    const res = await fetch(`${SERVER}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      setError('login-general-error', data.error || 'Login failed');
      btn.disabled = false; btn.innerHTML = '<span>Sign in</span>';
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    window.location.href = `${SERVER}/chat`;
  } catch {
    setError('login-general-error', 'Cannot connect to server. Make sure it is running on port 3000.');
    btn.disabled = false; btn.innerHTML = '<span>Sign in</span>';
  }
});

/* ─── REGISTER ───────────────────────────────────────────── */
const registerBtn = document.getElementById('register-btn');
if (registerBtn) registerBtn.dataset.label = 'Create account';

document.getElementById('register-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors('reg-username-error', 'reg-email-error', 'reg-pw-error', 'reg-general-error');

  const username = document.getElementById('reg-username').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const btn = document.getElementById('register-btn');

  if (!username) { setError('reg-username-error', 'Username is required'); return; }
  if (username.length < 3) { setError('reg-username-error', 'At least 3 characters'); return; }
  if (!email) { setError('reg-email-error', 'Email is required'); return; }
  if (!password || password.length < 6) { setError('reg-pw-error', 'Minimum 6 characters'); return; }

  setLoading(btn, true);
  try {
    const res = await fetch(`${SERVER}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      setError('reg-general-error', data.error || 'Registration failed');
      btn.disabled = false; btn.innerHTML = '<span>Create account</span>';
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    window.location.href = `${SERVER}/chat`;
  } catch {
    setError('reg-general-error', 'Cannot connect to server. Make sure it is running on port 3000.');
    btn.disabled = false; btn.innerHTML = '<span>Create account</span>';
  }
});

/* ─── AUTH GUARD: redirect if already logged in ──────────── */
const existingToken = localStorage.getItem('token');
if (existingToken) {
  window.location.href = `${SERVER}/chat`;
}
