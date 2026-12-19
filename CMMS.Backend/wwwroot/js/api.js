import { STATUS_META } from './site-config.js';

const TOKEN_KEY = 'cmms_web_token';
const USER_KEY = 'cmms_web_user';

const listeners = new Set();
const activeBlobUrls = new Set();

export const authState = {
  get token() {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  },
  get user() {
    try {
      const raw = sessionStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setSession(token, user) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  },
  hasPerm(...codes) {
    const perms = this.user?.permissions || [];
    return codes.some(c => perms.includes(c));
  }
};

export function onNetworkSourceChange(cb) {
  listeners.add(cb);
}

function notifyNetworkSource(source, ip) {
  if (!source) return;
  for (const cb of listeners) cb(source, ip);
}

export function esc(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function badge(code, fallbackText) {
  if (!code) return '<span class="badge badge-muted">—</span>';
  const meta = STATUS_META[code];
  const label = meta ? meta.label : (fallbackText || code);
  const cls = meta ? meta.cls : 'badge-muted';
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

export function fmtDate(val) {
  if (!val) return '—';
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(val);
  return Number.isNaN(dt.getTime()) ? esc(s) : dt.toLocaleDateString('vi-VN');
}

export function fmtDateTime(val) {
  if (!val) return '—';
  const dt = new Date(val);
  return Number.isNaN(dt.getTime())
    ? esc(String(val))
    : dt.toLocaleString('vi-VN', { hour12: false });
}

export function fmtNum(val) {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  return Number.isNaN(num) ? esc(val) : num.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

export function toLocalInputValue(dateObj = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}T${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}`;
}

export function toast(message, type = 'info') {
  const host = document.getElementById('toast-region');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'ok' ? 'ok' : type === 'err' ? 'err' : ''}`;
  el.textContent = message;
  host.append(el);
  setTimeout(() => el.remove(), 4200);
}

async function rawFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (authState.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authState.token}`);
  }
  if (options.json !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.json !== undefined ? JSON.stringify(options.json) : options.body
  });

  const src = res.headers.get('X-CMMS-Network-Source');
  if (src) notifyNetworkSource(src, null);

  if (res.status === 401 && !options.allowAnon) {
    authState.clear();
    window.dispatchEvent(new CustomEvent('cmms:unauthorized'));
  }

  return res;
}

async function requestJson(url, options = {}) {
  const res = await rawFetch(url, options);
  const text = await res.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : { success: res.ok, message: res.statusText };
  } catch {
    payload = { success: false, message: `Lỗi phản hồi HTTP ${res.status}` };
  }
  if (!res.ok && payload.success !== false) {
    payload.success = false;
  }
  return payload;
}

export const api = {
  get: (url, opts) => requestJson(url, { method: 'GET', ...opts }),
  post: (url, json, opts) => requestJson(url, { method: 'POST', json, ...opts }),
  put: (url, json, opts) => requestJson(url, { method: 'PUT', json, ...opts }),
  del: (url, opts) => requestJson(url, { method: 'DELETE', ...opts }),
  upload: (url, formData, opts) => requestJson(url, { method: 'POST', body: formData, ...opts }),

  async download(url, fallbackName = 'download.bin') {
    const res = await rawFetch(url, { method: 'GET' });
    if (!res.ok) {
      let msg = `Không thể tải tệp (HTTP ${res.status}).`;
      try {
        const j = await res.json();
        if (j?.message) msg = j.message;
      } catch { /* ignore */ }
      toast(msg, 'err');
      return false;
    }

    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disp);
    const filename = decodeURIComponent(m?.[1] || m?.[2] || fallbackName);
    const link = document.createElement('a');
    const objUrl = URL.createObjectURL(blob);
    link.href = objUrl;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    return true;
  },

  async fetchBlobUrl(url) {
    const res = await rawFetch(url, { method: 'GET' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    activeBlobUrls.add(objUrl);
    return objUrl;
  },

  revokeBlobUrls() {
    for (const u of activeBlobUrls) URL.revokeObjectURL(u);
    activeBlobUrls.clear();
  },

  setNetworkHint(source, ip) {
    notifyNetworkSource(source, ip);
  }
};

// Native <dialog> helper tuân thủ Modern Web Guidance (reset returnValue, fallback closedby)
let dialogInitialized = false;
function ensureDialogInit() {
  if (dialogInitialized) return;
  dialogInitialized = true;
  const dialog = document.getElementById('app-modal');
  if (!dialog) return;

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    const body = document.getElementById('modal-body');
    if (body) body.replaceChildren();
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e) && dialog.getAttribute('closedby') === 'any') {
        dialog.close('backdrop');
      }
    });
  }
}

export function openModal(title, html, onMount, { width = '920px', closedBy = 'any' } = {}) {
  ensureDialogInit();
  const dialog = document.getElementById('app-modal');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  if (!dialog || !titleEl || !bodyEl) return;

  dialog.style.width = `min(${width}, 95vw)`;
  dialog.setAttribute('closedby', closedBy);
  titleEl.textContent = title;
  bodyEl.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  if (typeof onMount === 'function') onMount(bodyEl, dialog);
}

export function closeModal(val = 'ok') {
  const dialog = document.getElementById('app-modal');
  if (dialog?.open) dialog.close(val);
}

export function renderEmpty(text = 'Không có dữ liệu phù hợp.') {
  return `<div class="alert alert-info">${esc(text)}</div>`;
}
