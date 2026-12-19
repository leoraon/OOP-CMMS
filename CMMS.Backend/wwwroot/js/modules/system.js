import { api, authState, badge, closeModal, esc, fmtDateTime, openModal, toast } from '../api.js';

export async function renderSystemModule(main) {
  const canAccounts = authState.hasPerm('USER_MANAGE', 'ACCOUNT_APPROVE');
  const canRoles = authState.hasPerm('ROLE_MANAGE');
  const canAudit = authState.hasPerm('AUDIT_VIEW', 'KPI_MONITOR', 'REPORT_VIEW_ALL');
  const canBackup = authState.hasPerm('BACKUP_EXECUTE');

  const tabs = [];
  if (canAccounts) tabs.push({ id: 'accounts', label: '1.1 Tài khoản & Phê duyệt' });
  if (canRoles) tabs.push({ id: 'roles', label: '1.2 Vai trò & Ma trận RBAC' });
  if (canAudit) tabs.push({ id: 'audit', label: '1.3 Nhật ký Kiểm toán (LAN/Internet)' });
  tabs.push({ id: 'templates', label: '1.4 Biểu mẫu chuẩn BM-01..BM-06' });

  let activeTab = tabs[0].id;

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Quản trị Hệ thống</h1>
        <p class="page-subtitle">Quản lý tài khoản 2 lớp, ma trận phân quyền RBAC 5 vai trò, nhật ký kiểm toán IP bất biến và kho biểu mẫu nội bộ.</p>
      </div>
    </div>

    <div class="tab-bar" role="tablist">
      ${tabs.map(t => `<button type="button" role="tab" class="tab-btn" data-tab="${t.id}" aria-selected="${t.id === activeTab}">${esc(t.label)}</button>`).join('')}
    </div>

    <div id="sys-tab-host"></div>
  `;

  async function switchTab(tabId) {
    activeTab = tabId;
    main.querySelectorAll('.tab-btn').forEach(b => {
      const active = b.dataset.tab === tabId;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    const host = document.getElementById('sys-tab-host');
    if (tabId === 'accounts') await renderAccountsTab(host);
    else if (tabId === 'roles') await renderRolesTab(host);
    else if (tabId === 'audit') await renderAuditTab(host);
    else await renderTemplatesTab(host);
  }

  main.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  await switchTab(activeTab);
}

async function renderAccountsTab(host) {
  const canCreateLock = authState.hasPerm('USER_MANAGE');
  const canApprove = authState.hasPerm('ACCOUNT_APPROVE');
  const canAssignRole = authState.hasPerm('ROLE_MANAGE');

  const [tkRes, nvRes, vtRes] = await Promise.all([
    api.get('/api/taikhoan'),
    api.get('/api/nhanvien'),
    canAssignRole || canCreateLock ? api.get('/api/vaitro') : Promise.resolve({ data: [] })
  ]);

  const accounts = tkRes?.data || [];
  const employees = nvRes?.data || [];
  const roles = vtRes?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>Danh sách Tài khoản Hệ thống (${accounts.length})</span>
        ${canCreateLock ? `<button type="button" id="btn-propose-tk" class="btn btn-primary btn-sm">+ Đề xuất cấp tài khoản</button>` : ''}
      </div>
      <div tabindex="0" role="region" aria-label="Bảng tài khoản" class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Tên đăng nhập</th>
              <th>Nhân viên</th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th>Người duyệt</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${accounts.map(a => `
              <tr>
                <td>${esc(a.taiKhoanId)}</td>
                <td><code>${esc(a.tenDangNhap)}</code></td>
                <td><strong>${esc(a.hoTenNhanVien)}</strong><div class="hint">${esc(a.nhanVienId)}</div></td>
                <td>${esc(a.tenVaiTro)}</td>
                <td>${badge(a.trangThaiTaiKhoan)}</td>
                <td>${esc(a.tenNguoiDuyet || '—')}</td>
                <td>
                  <div class="btn-bar">
                    ${canApprove && a.trangThaiTaiKhoan === 'ChoDuyet' ? `
                      <button type="button" class="btn btn-teal btn-sm act-approve" data-id="${a.taiKhoanId}">Duyệt</button>
                      <button type="button" class="btn btn-danger btn-sm act-reject" data-id="${a.taiKhoanId}">Từ chối</button>
                    ` : ''}
                    ${canCreateLock && a.trangThaiTaiKhoan === 'DangHoatDong' ? `
                      <button type="button" class="btn btn-warn btn-sm act-lock" data-id="${a.taiKhoanId}" data-khoa="true">Khóa</button>
                    ` : ''}
                    ${canCreateLock && a.trangThaiTaiKhoan === 'DangKhoa' ? `
                      <button type="button" class="btn btn-teal btn-sm act-lock" data-id="${a.taiKhoanId}" data-khoa="false">Mở khóa</button>
                    ` : ''}
                    ${canAssignRole ? `
                      <button type="button" class="btn btn-outline btn-sm act-role" data-id="${a.taiKhoanId}" data-vt="${a.vaiTroId}" data-u="${esc(a.tenDangNhap)}">Đổi vai trò</button>
                    ` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  host.querySelector('#btn-propose-tk')?.addEventListener('click', () => {
    const eligible = employees.filter(e => e.trangThai === 'DangLamViec' && !e.coTaiKhoan);
    openModal('Đề xuất Cấp tài khoản mới (1.1.1)', `
      ${eligible.length === 0 ? '<div class="alert alert-warn">Tất cả nhân viên đang làm việc đã có tài khoản hoặc đang chờ duyệt.</div>' : `
        <form id="propose-form" class="form-grid">
          <div class="field full">
            <label for="pr-nv">Nhân viên *</label>
            <select id="pr-nv" name="nhanVienId" required>
              ${eligible.map(e => `<option value="${esc(e.nhanVienId)}">${esc(e.nhanVienId)} - ${esc(e.hoTen)} (${esc(e.chucVu)})</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="pr-user">Tên đăng nhập *</label>
            <input id="pr-user" name="tenDangNhap" required autocorrect="off" autocapitalize="none" spellcheck="false">
          </div>
          <div class="field">
            <label for="pr-pass">Mật khẩu khởi tạo (≥ 6 ký tự) *</label>
            <input id="pr-pass" name="matKhauKhoiTao" type="password" required minlength="6" autocomplete="new-password">
          </div>
          <div class="field full">
            <label for="pr-vt">Vai trò đề xuất *</label>
            <select id="pr-vt" name="vaiTroId" required>
              ${roles.map(r => `<option value="${r.vaiTroId}">${esc(r.tenVaiTro)}</option>`).join('')}
            </select>
          </div>
          <div class="field full btn-bar">
            <button type="submit" class="btn btn-primary">Gửi đề xuất chờ Quản lý duyệt</button>
          </div>
        </form>
      `}
    `, (body) => {
      body.querySelector('#propose-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const res = await api.post('/api/taikhoan/de-xuat', {
          nhanVienId: f.nhanVienId.value,
          tenDangNhap: f.tenDangNhap.value.trim(),
          matKhauKhoiTao: f.matKhauKhoiTao.value,
          vaiTroId: Number(f.vaiTroId.value)
        });
        if (!res?.success) return toast(res?.message || 'Lỗi đề xuất.', 'err');
        toast(res.message, 'ok');
        closeModal();
        await renderAccountsTab(host);
      });
    }, { width: '560px' });
  });

  host.querySelectorAll('.act-approve').forEach(btn => {
    btn.addEventListener('click', async () => {
      const res = await api.put(`/api/taikhoan/${btn.dataset.id}/phe-duyet`, { pheDuyet: true });
      if (!res?.success) return toast(res?.message || 'Lỗi duyệt.', 'err');
      toast(res.message, 'ok');
      await renderAccountsTab(host);
    });
  });

  host.querySelectorAll('.act-reject').forEach(btn => {
    btn.addEventListener('click', () => {
      openModal('Từ chối Đề xuất Tài khoản', `
        <form id="rej-tk-form" class="form-grid">
          <div class="field full">
            <label for="rej-note">Lý do từ chối *</label>
            <textarea id="rej-note" name="ghiChu" required></textarea>
          </div>
          <div class="field full"><button type="submit" class="btn btn-danger">Xác nhận Từ chối</button></div>
        </form>
      `, (body) => {
        body.querySelector('#rej-tk-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const res = await api.put(`/api/taikhoan/${btn.dataset.id}/phe-duyet`, { pheDuyet: false, ghiChu: e.target.ghiChu.value.trim() });
          if (!res?.success) return toast(res?.message || 'Lỗi.', 'err');
          toast(res.message, 'ok');
          closeModal();
          await renderAccountsTab(host);
        });
      }, { width: '480px' });
    });
  });

  host.querySelectorAll('.act-lock').forEach(btn => {
    btn.addEventListener('click', () => {
      const khoa = btn.dataset.khoa === 'true';
      openModal(khoa ? 'Khóa Tài khoản' : 'Mở khóa Tài khoản', `
        <form id="lock-tk-form" class="form-grid">
          <div class="field full">
            <label for="lock-reason">Lý do ${khoa ? 'khóa' : 'mở khóa'}</label>
            <input id="lock-reason" name="lyDo" placeholder="${khoa ? 'VD: Ngừng công tác / nghi ngờ lộ mật khẩu' : 'Đã xác minh nhân sự'}">
          </div>
          <div class="field full"><button type="submit" class="btn ${khoa ? 'btn-danger' : 'btn-teal'}">Xác nhận</button></div>
        </form>
      `, (body) => {
        body.querySelector('#lock-tk-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const res = await api.put(`/api/taikhoan/${btn.dataset.id}/khoa-mo`, { khoa, lyDo: e.target.lyDo.value.trim() });
          if (!res?.success) return toast(res?.message || 'Lỗi.', 'err');
          toast(res.message, 'ok');
          closeModal();
          await renderAccountsTab(host);
        });
      }, { width: '460px' });
    });
  });

  host.querySelectorAll('.act-role').forEach(btn => {
    btn.addEventListener('click', () => {
      openModal(`Gán Vai trò — ${btn.dataset.u}`, `
        <form id="assign-role-form" class="form-grid">
          <div class="field full">
            <label for="ar-vt">Chọn vai trò mới</label>
            <select id="ar-vt" name="vaiTroId">
              ${roles.map(r => `<option value="${r.vaiTroId}" ${r.vaiTroId === Number(btn.dataset.vt) ? 'selected' : ''}>${esc(r.tenVaiTro)}</option>`).join('')}
            </select>
          </div>
          <div class="field full"><button type="submit" class="btn btn-primary">Lưu phân vai</button></div>
        </form>
      `, (body) => {
        body.querySelector('#assign-role-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const res = await api.put(`/api/taikhoan/${btn.dataset.id}/vai-tro`, { vaiTroId: Number(e.target.vaiTroId.value) });
          if (!res?.success) return toast(res?.message || 'Lỗi.', 'err');
          toast(res.message, 'ok');
          closeModal();
          await renderAccountsTab(host);
        });
      }, { width: '460px' });
    });
  });
}

async function renderRolesTab(host) {
  const [vtRes, catRes] = await Promise.all([
    api.get('/api/vaitro'),
    api.get('/api/vaitro/quyen-catalog')
  ]);
  const roles = vtRes?.data || [];
  const catalog = catRes?.data || [];
  let selectedRoleId = roles[0]?.vaiTroId || 1;

  function draw() {
    const role = roles.find(r => r.vaiTroId === selectedRoleId) || roles[0];
    const groups = new Map();
    for (const q of catalog) {
      if (!groups.has(q.nhomChucNang)) groups.set(q.nhomChucNang, []);
      groups.get(q.nhomChucNang).push(q);
    }

    host.innerHTML = `
      <div class="grid-2">
        <section class="card">
          <div class="card-title">
            <span>Vai trò Hệ thống (${roles.length})</span>
            <button type="button" id="btn-new-role" class="btn btn-primary btn-sm">+ Thêm vai trò</button>
          </div>
          <div tabindex="0" role="region" aria-label="Danh sách vai trò" class="table-wrapper">
            <table>
              <thead><tr><th>ID</th><th>Tên vai trò</th><th>Số quyền</th><th>Chọn</th></tr></thead>
              <tbody>
                ${roles.map(r => `
                  <tr>
                    <td>${esc(r.vaiTroId)}</td>
                    <td><strong>${esc(r.tenVaiTro)}</strong><div class="hint">${esc(r.moTa || '')}</div></td>
                    <td>${r.danhSachQuyen.length}</td>
                    <td><button type="button" class="btn ${r.vaiTroId === selectedRoleId ? 'btn-primary' : 'btn-outline'} btn-sm pick-role" data-id="${r.vaiTroId}">Cấu hình</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2 class="card-title">1.2.2 Ma trận Phân quyền — ${esc(role?.tenVaiTro || '')}</h2>
          <form id="perm-matrix-form">
            ${Array.from(groups.entries()).map(([groupName, items]) => `
              <fieldset class="perm-group">
                <legend>${esc(groupName)}</legend>
                ${items.map(q => `
                  <label class="check-inline" style="display:flex;align-items:flex-start;min-height:32px;">
                    <input type="checkbox" name="perm" value="${esc(q.code)}" ${role?.danhSachQuyen?.includes(q.code) ? 'checked' : ''} style="margin-top:3px;">
                    <span><code>${esc(q.code)}</code> — ${esc(q.tenHienThi)}</span>
                  </label>
                `).join('')}
              </fieldset>
            `).join('')}
            <button type="submit" class="btn btn-teal">Lưu Ma trận Quyền</button>
          </form>
        </section>
      </div>
    `;

    host.querySelectorAll('.pick-role').forEach(b => {
      b.addEventListener('click', () => {
        selectedRoleId = Number(b.dataset.id);
        draw();
      });
    });

    host.querySelector('#perm-matrix-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const checked = Array.from(e.target.querySelectorAll('input[name="perm"]:checked')).map(i => i.value);
      const res = await api.put(`/api/vaitro/${selectedRoleId}/quyen`, { danhSachQuyen: checked });
      if (!res?.success) return toast(res?.message || 'Lỗi lưu quyền.', 'err');
      role.danhSachQuyen = checked;
      toast(res.message, 'ok');
      draw();
    });

    host.querySelector('#btn-new-role')?.addEventListener('click', () => {
      openModal('Thêm Vai trò mới (1.2.1)', `
        <form id="new-role-form" class="form-grid">
          <div class="field"><label for="nr-id">Mã vai trò (số nguyên) *</label><input id="nr-id" name="vaiTroId" type="number" min="6" required></div>
          <div class="field"><label for="nr-ten">Tên vai trò *</label><input id="nr-ten" name="tenVaiTro" required></div>
          <div class="field full"><label for="nr-mo">Mô tả</label><input id="nr-mo" name="moTa"></div>
          <div class="field full"><button type="submit" class="btn btn-primary">Tạo vai trò</button></div>
        </form>
      `, (body) => {
        body.querySelector('#new-role-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = e.target;
          const res = await api.post('/api/vaitro', { vaiTroId: Number(f.vaiTroId.value), tenVaiTro: f.tenVaiTro.value.trim(), moTa: f.moTa.value.trim() });
          if (!res?.success) return toast(res?.message || 'Lỗi tạo vai trò.', 'err');
          toast(res.message, 'ok');
          closeModal();
          await renderRolesTab(host);
        });
      }, { width: '500px' });
    });
  }

  draw();
}

async function renderAuditTab(host) {
  const sumRes = await api.get('/api/nhatky/summary');
  const s = sumRes?.data || {};
  api.setNetworkHint(s.nguonHienTai, s.diaChiIPHienTai);

  host.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Tổng vết kiểm toán</div><div class="kpi-value">${esc(s.tongSoBanGhi ?? 0)}</div></div>
      <div class="kpi-card teal"><div class="kpi-label">Thao tác qua LAN</div><div class="kpi-value">${esc(s.soTruyCapLan ?? 0)}</div></div>
      <div class="kpi-card orange"><div class="kpi-label">Thao tác qua Internet</div><div class="kpi-value">${esc(s.soTruyCapInternet ?? 0)}</div></div>
      <div class="kpi-card red"><div class="kpi-label">Internet 24h / Sai MK 24h</div><div class="kpi-value">${esc(s.soThaoTacInternet24h ?? 0)} / ${esc(s.soDangNhapThatBai24h ?? 0)}</div></div>
    </div>

    <section class="card">
      <h2 class="card-title">Tra cứu Nhật ký Bất biến (Append-Only — Không thể sửa/xóa)</h2>
      <search>
        <form id="audit-filter-form" class="filter-form">
          <div class="field" style="min-width:140px;">
            <label for="au-nguon">Nguồn truy cập</label>
            <select id="au-nguon" name="nguonTruyCap">
              <option value="">Tất cả (LAN + Internet)</option>
              <option value="Internet">Internet (Từ xa)</option>
              <option value="LAN">LAN (Nội bộ)</option>
            </select>
          </div>
          <div class="field" style="min-width:140px;">
            <label for="au-ip">Địa chỉ IP</label>
            <input id="au-ip" name="diaChiIP" placeholder="VD: 203.113...">
          </div>
          <div class="field" style="min-width:160px;">
            <label for="au-loai">Loại thao tác</label>
            <input id="au-loai" name="loaiThaoTac" placeholder="VD: DangNhap, XacNhan...">
          </div>
          <div class="field" style="flex:1;min-width:180px;">
            <label for="au-kw">Từ khóa mô tả / đối tượng</label>
            <input type="search" id="au-kw" name="keyword" placeholder="Mã lệnh, username...">
          </div>
          <button type="submit" class="btn btn-primary">Lọc Nhật ký</button>
        </form>
      </search>
    </section>

    <section class="card">
      <div id="audit-table-host">Đang tải nhật ký...</div>
    </section>
  `;

  async function loadLogs() {
    const f = document.getElementById('audit-filter-form');
    const qs = new URLSearchParams();
    if (f.nguonTruyCap.value) qs.set('nguonTruyCap', f.nguonTruyCap.value);
    if (f.diaChiIP.value.trim()) qs.set('diaChiIP', f.diaChiIP.value.trim());
    if (f.loaiThaoTac.value.trim()) qs.set('loaiThaoTac', f.loaiThaoTac.value.trim());
    if (f.keyword.value.trim()) qs.set('keyword', f.keyword.value.trim());

    const res = await api.get(`/api/nhatky?${qs.toString()}`);
    const tblHost = document.getElementById('audit-table-host');
    const rows = res?.data || [];
    if (rows.length === 0) {
      tblHost.innerHTML = `<div class="alert alert-info">Chưa có bản ghi nhật ký khớp điều kiện lọc.</div>`;
      return;
    }

    tblHost.innerHTML = `
      <div tabindex="0" role="region" aria-label="Bảng nhật ký hệ thống" class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Nguồn</th>
              <th>Địa chỉ IP</th>
              <th>Tài khoản</th>
              <th>Loại thao tác</th>
              <th>Đối tượng</th>
              <th>Chi tiết thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(n => `
              <tr>
                <td style="white-space:nowrap;">${fmtDateTime(n.thoiDiem)}</td>
                <td>${badge(n.nguonTruyCap)}</td>
                <td><code>${esc(n.diaChiIP || '—')}</code></td>
                <td>${esc(n.tenDangNhap || 'Hệ thống / Ẩn danh')}</td>
                <td><code>${esc(n.loaiThaoTac)}</code></td>
                <td><code>${esc(n.doiTuongTacDong || '—')}</code></td>
                <td>${esc(n.moTaChiTiet)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  document.getElementById('audit-filter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadLogs();
  });

  await loadLogs();
}

async function renderTemplatesTab(host) {
  const canUpload = authState.hasPerm('SYSTEM_CONFIG');
  const res = await api.get('/api/bieumau');
  const list = res?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>Thư viện Biểu mẫu Quy trình Chuẩn (BM-01 đến BM-06 — Nội bộ)</span>
      </div>
      <div class="alert alert-info">Các biểu mẫu nghiệp vụ được bảo vệ nghiêm ngặt ở khu vực Nội bộ (chỉ tải về sau khi đăng nhập xác thực JWT).</div>
      <div tabindex="0" role="region" aria-label="Thư viện biểu mẫu BM-01 đến BM-06" class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên biểu mẫu</th>
              <th>Phân loại</th>
              <th>Định dạng</th>
              <th>Mô tả</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(b => `
              <tr>
                <td><strong><code>${esc(b.bieuMauId)}</code></strong></td>
                <td><strong>${esc(b.tenBieuMau)}</strong></td>
                <td>${esc(b.loaiBieuMau)}</td>
                <td><span class="badge badge-info">${esc(b.dinhDangTep)}</span></td>
                <td>${esc(b.moTa || '—')}</td>
                <td>
                  <div class="btn-bar">
                    <button type="button" class="btn btn-teal btn-sm bm-dl-btn" data-id="${esc(b.bieuMauId)}" data-ext="${esc(b.dinhDangTep.toLowerCase())}">Tải về</button>
                    ${canUpload ? `<button type="button" class="btn btn-outline btn-sm bm-up-btn" data-id="${esc(b.bieuMauId)}">Cập nhật phiên bản</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  host.querySelectorAll('.bm-dl-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      api.download(`/api/bieumau/${encodeURIComponent(btn.dataset.id)}/download`, `${btn.dataset.id}.${btn.dataset.ext}`);
    });
  });

  host.querySelectorAll('.bm-up-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      openModal(`Cập nhật Phiên bản — ${btn.dataset.id}`, `
        <form id="bm-upload-form" class="form-grid">
          <div class="field full">
            <label for="bm-file">Chọn tệp Word (.docx) hoặc PDF (.pdf), tối đa 10 MB *</label>
            <input id="bm-file" type="file" name="file" accept=".docx,.pdf" required>
          </div>
          <div class="field full"><button type="submit" class="btn btn-primary">Đăng tải phiên bản mới</button></div>
        </form>
      `, (body) => {
        body.querySelector('#bm-upload-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData();
          fd.append('file', e.target.file.files[0]);
          const upRes = await api.upload(`/api/bieumau/${encodeURIComponent(btn.dataset.id)}/upload`, fd);
          if (!upRes?.success) return toast(upRes?.message || 'Lỗi upload.', 'err');
          toast(upRes.message, 'ok');
          closeModal();
          await renderTemplatesTab(host);
        });
      }, { width: '500px' });
    });
  });
}
