import { api, authState, badge, esc, toast } from '../api.js';
import { SITE_CONFIG } from '../site-config.js';

export function renderLoginView(main, onSuccess) {
  main.innerHTML = `
    <div class="auth-wrap">
      <section class="card">
        <h1 style="margin-top:0;color:var(--navy);">Đăng nhập Không gian Nội bộ</h1>
        <p class="hint">${esc(SITE_CONFIG.auditPolicyNote)}</p>

        <form id="login-form" method="post" action="/api/auth/login" aria-labelledby="login-heading">
          <div class="field" style="margin-bottom:0.85rem;">
            <label for="login-user">Tên đăng nhập <span aria-hidden="true">*</span></label>
            <input type="text" id="login-user" name="tenDangNhap" required autocomplete="username" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="next" autofocus>
          </div>

          <div class="field" style="margin-bottom:0.85rem;">
            <label for="login-pass">Mật khẩu <span aria-hidden="true">*</span></label>
            <div style="display:flex;gap:0.4rem;">
              <input type="password" id="login-pass" name="matKhau" required autocomplete="current-password" enterkeyhint="done">
              <button type="button" id="toggle-pass-btn" class="btn btn-outline" aria-pressed="false" aria-label="Hiện mật khẩu">Hiện</button>
            </div>
          </div>

          <div id="login-error" class="alert alert-danger" hidden role="alert"></div>

          <div class="btn-bar">
            <button type="submit" id="login-submit" class="btn btn-primary">Đăng nhập Hệ thống</button>
            <a href="#/public" class="btn btn-outline">Về Cổng Công khai</a>
          </div>
        </form>
      </section>

      <section class="card">
        <h2 class="card-title">Điền nhanh 5 Vai trò Demo (Mật khẩu: <code>123456</code>)</h2>
        <div class="demo-grid">
          ${SITE_CONFIG.demoAccounts.map(a => `
            <button type="button" class="btn btn-outline demo-pick" data-u="${esc(a.user)}" data-p="${esc(a.pass)}" style="text-align:left;justify-content:flex-start;flex-direction:column;align-items:flex-start;padding:0.55rem 0.7rem;height:auto;">
              <strong>${esc(a.role)}</strong>
              <small style="color:var(--teal);">${esc(a.user)}</small>
              <small style="color:var(--text-muted);font-weight:400;">${esc(a.note)}</small>
            </button>
          `).join('')}
        </div>
      </section>
    </div>
  `;

  const passInput = document.getElementById('login-pass');
  const toggleBtn = document.getElementById('toggle-pass-btn');
  toggleBtn?.addEventListener('click', () => {
    const show = passInput.type === 'password';
    passInput.type = show ? 'text' : 'password';
    toggleBtn.setAttribute('aria-pressed', String(show));
    toggleBtn.textContent = show ? 'Ẩn' : 'Hiện';
  });

  main.querySelectorAll('.demo-pick').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('login-user').value = btn.dataset.u;
      document.getElementById('login-pass').value = btn.dataset.p;
      document.getElementById('login-error').hidden = true;
    });
  });

  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('login-error');
    const submitBtn = document.getElementById('login-submit');
    errBox.hidden = true;
    submitBtn.disabled = true;

    const tenDangNhap = document.getElementById('login-user').value.trim();
    const matKhau = document.getElementById('login-pass').value;
    const res = await api.post('/api/auth/login', { tenDangNhap, matKhau }, { allowAnon: true });

    submitBtn.disabled = false;
    if (!res?.success || !res.data?.token) {
      errBox.textContent = res?.message || 'Đăng nhập thất bại.';
      errBox.hidden = false;
      return;
    }

    const meUser = {
      taiKhoanId: res.data.taiKhoanId,
      nhanVienId: res.data.nhanVienId,
      tenDangNhap: res.data.tenDangNhap,
      hoTen: res.data.hoTen,
      vaiTroId: res.data.vaiTroId,
      tenVaiTro: res.data.tenVaiTro,
      permissions: res.data.permissions
    };
    authState.setSession(res.data.token, meUser);
    const fullMe = await api.get('/api/auth/me', { allowAnon: true });
    if (fullMe?.success && fullMe.data) authState.setSession(res.data.token, fullMe.data);
    toast(`Chào mừng ${res.data.hoTen} (${res.data.tenVaiTro})`, 'ok');
    onSuccess();
  });
}

export async function renderProfileView(main) {
  const meRes = await api.get('/api/auth/me');
  const u = meRes?.data || authState.user || {};

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Hồ sơ Cá nhân &amp; Bảo mật (1.1.2)</h1>
        <p class="page-subtitle">Tài khoản: <code>${esc(u.tenDangNhap)}</code> — Vai trò: <strong>${esc(u.tenVaiTro)}</strong> — Đơn vị: ${esc(u.tenDonVi || u.donViId || '—')}</p>
      </div>
    </div>

    <div class="grid-2">
      <section class="card">
        <h2 class="card-title">Cập nhật Thông tin Liên hệ</h2>
        <form id="profile-form" class="form-grid">
          <div class="field full">
            <label for="pf-name">Họ và tên <span aria-hidden="true">*</span></label>
            <input id="pf-name" name="hoTen" required value="${esc(u.hoTen)}" autocomplete="name">
          </div>
          <div class="field">
            <label for="pf-phone">Số điện thoại <span aria-hidden="true">*</span></label>
            <input id="pf-phone" name="soDienThoai" required type="tel" value="${esc(u.soDienThoai)}" autocomplete="tel">
          </div>
          <div class="field">
            <label for="pf-email">Email công việc <span aria-hidden="true">*</span></label>
            <input id="pf-email" name="email" required type="email" value="${esc(u.email)}" autocomplete="email">
          </div>
          <div class="field full">
            <button type="submit" class="btn btn-primary">Lưu thông tin cá nhân</button>
          </div>
        </form>
      </section>

      <section class="card">
        <h2 class="card-title">Đổi Mật khẩu Cá nhân</h2>
        <form id="pw-form" class="form-grid">
          <div class="field full">
            <label for="pw-old">Mật khẩu hiện tại <span aria-hidden="true">*</span></label>
            <input id="pw-old" name="matKhauCu" type="password" required autocomplete="current-password">
          </div>
          <div class="field full">
            <label for="pw-new">Mật khẩu mới (tối thiểu 6 ký tự) <span aria-hidden="true">*</span></label>
            <input id="pw-new" name="matKhauMoi" type="password" required minlength="6" autocomplete="new-password">
          </div>
          <div class="field full">
            <button type="submit" class="btn btn-teal">Đổi mật khẩu</button>
          </div>
        </form>
      </section>
    </div>

    <section class="card">
      <h2 class="card-title">Danh sách Mã quyền đang kích hoạt (${(u.permissions || []).length})</h2>
      <div class="btn-bar">${(u.permissions || []).map(p => `<span class="badge badge-info">${esc(p)}</span>`).join('')}</div>
    </section>
  `;

  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const res = await api.put('/api/auth/profile', {
      hoTen: f.hoTen.value.trim(),
      soDienThoai: f.soDienThoai.value.trim(),
      email: f.email.value.trim()
    });
    if (!res?.success) return toast(res?.message || 'Lỗi cập nhật.', 'err');
    const me = await api.get('/api/auth/me');
    if (me?.success && me.data) authState.setSession(authState.token, me.data);
    toast(res.message || 'Đã cập nhật hồ sơ.', 'ok');
  });

  document.getElementById('pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const res = await api.post('/api/auth/change-password', {
      matKhauCu: f.matKhauCu.value,
      matKhauMoi: f.matKhauMoi.value
    });
    if (!res?.success) return toast(res?.message || 'Lỗi đổi mật khẩu.', 'err');
    f.reset();
    toast(res.message || 'Đổi mật khẩu thành công.', 'ok');
  });
}
