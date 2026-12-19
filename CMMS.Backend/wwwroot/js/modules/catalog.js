import { api, authState, badge, closeModal, esc, fmtNum, openModal, toast } from '../api.js';

export async function renderCatalogModule(main) {
  const tabs = [
    { id: 'donvi', label: '2.1.1 Phân xưởng & Bộ phận' },
    { id: 'nhansu', label: '2.1.2 Nhân viên & Chuyên môn KTV' },
    { id: 'nhomtb', label: '2.2.1 Nhóm TB & Cụm' },
    { id: 'maloi', label: '2.2.2 Mã lỗi & SLA' },
    { id: 'checklist', label: '2.3 Mẫu Checklist [Min,Max]' },
    { id: 'phutung', label: '2.4 Danh mục Phụ tùng' }
  ];

  let active = tabs[0].id;

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>2.0 Quản lý Danh mục Dùng chung (Master Data)</h1>
        <p class="page-subtitle">Cơ cấu phân xưởng, hồ sơ KTV, nhóm máy, mã lỗi, ngưỡng SLA, mẫu checklist và danh mục phụ tùng gốc.</p>
      </div>
    </div>
    <div class="tab-bar" role="tablist">
      ${tabs.map(t => `<button type="button" role="tab" class="tab-btn" data-tab="${t.id}" aria-selected="${t.id === active}">${esc(t.label)}</button>`).join('')}
    </div>
    <div id="cat-host"></div>
  `;

  async function switchTab(id) {
    active = id;
    main.querySelectorAll('.tab-btn').forEach(b => {
      const ok = b.dataset.tab === id;
      b.classList.toggle('active', ok);
      b.setAttribute('aria-selected', String(ok));
    });
    const host = document.getElementById('cat-host');
    if (id === 'donvi') await renderDonViTab(host);
    else if (id === 'nhansu') await renderNhanSuTab(host);
    else if (id === 'nhomtb') await renderNhomThietBiTab(host);
    else if (id === 'maloi') await renderMaLoiSlaTab(host);
    else if (id === 'checklist') await renderChecklistTab(host);
    else await renderPhuTungTab(host);
  }

  main.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  await switchTab(active);
}

async function renderDonViTab(host) {
  const canEdit = authState.hasPerm('DEVICE_MANAGE', 'SYSTEM_CONFIG');
  const [dvRes, nvRes] = await Promise.all([api.get('/api/donvi'), api.get('/api/nhanvien')]);
  const list = dvRes?.data || [];
  const staff = nvRes?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>Cơ cấu Phân xưởng / Bộ phận / Dây chuyền (${list.length})</span>
        ${canEdit ? `<button type="button" id="btn-add-dv" class="btn btn-primary btn-sm">+ Thêm đơn vị</button>` : ''}
      </div>
      <div tabindex="0" role="region" aria-label="Bảng đơn vị" class="table-wrapper">
        <table>
          <thead><tr><th>Mã</th><th>Tên đơn vị</th><th>Loại</th><th>Đơn vị cha</th><th>Phụ trách</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map(d => `
              <tr>
                <td><code>${esc(d.donViId)}</code></td>
                <td><strong>${esc(d.tenDonVi)}</strong><div class="hint">${esc(d.moTa || '')}</div></td>
                <td>${esc(d.loaiDonVi)}</td>
                <td>${esc(d.tenDonViCha || '—')}</td>
                <td>${esc(d.tenNguoiPhuTrach || '—')}</td>
                <td>
                  ${canEdit ? `
                    <div class="btn-bar">
                      <button type="button" class="btn btn-outline btn-sm dv-edit" data-id="${esc(d.donViId)}">Sửa</button>
                      <button type="button" class="btn btn-danger btn-sm dv-del" data-id="${esc(d.donViId)}">Xóa</button>
                    </div>
                  ` : '—'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  function openForm(item) {
    const isEdit = !!item;
    openModal(isEdit ? `Sửa Đơn vị — ${item.donViId}` : 'Thêm Đơn vị mới', `
      <form id="dv-form" class="form-grid">
        <div class="field"><label for="dv-id">Mã đơn vị *</label><input id="dv-id" name="donViId" required value="${esc(item?.donViId || '')}" ${isEdit ? 'readonly' : ''}></div>
        <div class="field"><label for="dv-ten">Tên đơn vị *</label><input id="dv-ten" name="tenDonVi" required value="${esc(item?.tenDonVi || '')}"></div>
        <div class="field">
          <label for="dv-loai">Loại đơn vị *</label>
          <select id="dv-loai" name="loaiDonVi">
            ${['PhanXuong', 'DayChuyen', 'BoPhanQuanLy'].map(l => `<option value="${l}" ${item?.loaiDonVi === l ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="dv-cha">Đơn vị cha</label>
          <select id="dv-cha" name="donViChaId">
            <option value="">-- Không có --</option>
            ${list.filter(x => x.donViId !== item?.donViId).map(x => `<option value="${esc(x.donViId)}" ${item?.donViChaId === x.donViId ? 'selected' : ''}>${esc(x.tenDonVi)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="dv-pt">Người phụ trách</label>
          <select id="dv-pt" name="nguoiPhuTrachId">
            <option value="">-- Chưa chỉ định --</option>
            ${staff.map(s => `<option value="${esc(s.nhanVienId)}" ${item?.nguoiPhuTrachId === s.nhanVienId ? 'selected' : ''}>${esc(s.hoTen)} (${esc(s.nhanVienId)})</option>`).join('')}
          </select>
        </div>
        <div class="field"><label for="dv-mo">Mô tả</label><input id="dv-mo" name="moTa" value="${esc(item?.moTa || '')}"></div>
        <div class="field full"><button type="submit" class="btn btn-primary">${isEdit ? 'Lưu thay đổi' : 'Tạo đơn vị'}</button></div>
      </form>
    `, (body) => {
      body.querySelector('#dv-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const payload = {
          donViId: f.donViId.value.trim(),
          tenDonVi: f.tenDonVi.value.trim(),
          loaiDonVi: f.loaiDonVi.value,
          donViChaId: f.donViChaId.value || null,
          nguoiPhuTrachId: f.nguoiPhuTrachId.value || null,
          moTa: f.moTa.value.trim() || null
        };
        const res = isEdit
          ? await api.put(`/api/donvi/${encodeURIComponent(item.donViId)}`, payload)
          : await api.post('/api/donvi', payload);
        if (!res?.success) return toast(res?.message || 'Lỗi.', 'err');
        toast(res.message, 'ok');
        closeModal();
        await renderDonViTab(host);
      });
    }, { width: '640px' });
  }

  host.querySelector('#btn-add-dv')?.addEventListener('click', () => openForm(null));
  host.querySelectorAll('.dv-edit').forEach(b => b.addEventListener('click', () => openForm(list.find(x => x.donViId === b.dataset.id))));
  host.querySelectorAll('.dv-del').forEach(b => b.addEventListener('click', async () => {
    const res = await api.del(`/api/donvi/${encodeURIComponent(b.dataset.id)}`);
    if (!res?.success) return toast(res?.message || 'Không thể xóa.', 'err');
    toast(res.message, 'ok');
    await renderDonViTab(host);
  }));
}

async function renderNhanSuTab(host) {
  const canEditNv = authState.hasPerm('USER_MANAGE');
  const canSkill = authState.hasPerm('WO_CREATE_DISPATCH', 'USER_MANAGE');
  const [nvRes, ktvRes, dvRes, nhomRes] = await Promise.all([
    api.get('/api/nhanvien'),
    api.get('/api/lenh/ho-so-ktv'),
    api.get('/api/donvi'),
    api.get('/api/nhomthietbi')
  ]);

  const staff = nvRes?.data || [];
  const ktvSkills = ktvRes?.data || [];
  const skillMap = new Map(ktvSkills.map(k => [k.nhanVienId, k]));
  const donVis = dvRes?.data || [];
  const nhoms = nhomRes?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>Hồ sơ Nhân viên &amp; Kỹ thuật viên (${staff.length})</span>
        ${canEditNv ? `<button type="button" id="btn-add-nv" class="btn btn-primary btn-sm">+ Thêm nhân viên</button>` : ''}
      </div>
      <div tabindex="0" role="region" aria-label="Bảng nhân viên" class="table-wrapper">
        <table>
          <thead><tr><th>Mã NV</th><th>Họ tên &amp; Liên hệ</th><th>Đơn vị &amp; Chức vụ</th><th>Ca / Sẵn sàng</th><th>Chuyên môn KTV (≤3 nhóm)</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${staff.map(n => {
              const sk = skillMap.get(n.nhanVienId);
              return `
                <tr>
                  <td><code>${esc(n.nhanVienId)}</code></td>
                  <td><strong>${esc(n.hoTen)}</strong><div class="hint">${esc(n.soDienThoai)} | ${esc(n.email)}</div></td>
                  <td>${esc(n.tenDonVi)}<div class="hint">${esc(n.chucVu)}</div></td>
                  <td>${esc(n.caLamViec || '—')} ${n.trangThaiSanSang ? badge(n.trangThaiSanSang) : ''}</td>
                  <td>${(sk?.nhomThietBi || []).map(x => `<span class="badge badge-info">${esc(x.tenNhom)}</span>`).join(' ') || '—'}</td>
                  <td>${badge(n.trangThai)}</td>
                  <td>
                    <div class="btn-bar">
                      ${canEditNv ? `<button type="button" class="btn btn-outline btn-sm nv-edit" data-id="${esc(n.nhanVienId)}">Sửa</button>` : ''}
                      ${canSkill ? `<button type="button" class="btn btn-teal btn-sm nv-skill" data-id="${esc(n.nhanVienId)}">Chuyên môn</button>` : ''}
                      ${canEditNv && n.trangThai === 'DangLamViec' ? `<button type="button" class="btn btn-danger btn-sm nv-stop" data-id="${esc(n.nhanVienId)}">Ngừng CT</button>` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  function openNvForm(item) {
    const isEdit = !!item;
    openModal(isEdit ? `Cập nhật Nhân viên — ${item.nhanVienId}` : 'Thêm Hồ sơ Nhân viên', `
      <form id="nv-form" class="form-grid">
        <div class="field"><label for="nv-id">Mã NV *</label><input id="nv-id" name="nhanVienId" required value="${esc(item?.nhanVienId || '')}" ${isEdit ? 'readonly' : ''}></div>
        <div class="field"><label for="nv-ten">Họ và tên *</label><input id="nv-ten" name="hoTen" required value="${esc(item?.hoTen || '')}"></div>
        <div class="field"><label for="nv-sdt">Số điện thoại *</label><input id="nv-sdt" name="soDienThoai" required value="${esc(item?.soDienThoai || '')}"></div>
        <div class="field"><label for="nv-mail">Email *</label><input id="nv-mail" name="email" type="email" required value="${esc(item?.email || '')}"></div>
        <div class="field">
          <label for="nv-dv">Đơn vị *</label>
          <select id="nv-dv" name="donViId" required>${donVis.map(d => `<option value="${esc(d.donViId)}" ${item?.donViId === d.donViId ? 'selected' : ''}>${esc(d.tenDonVi)}</option>`).join('')}</select>
        </div>
        <div class="field"><label for="nv-cv">Chức vụ *</label><input id="nv-cv" name="chucVu" required value="${esc(item?.chucVu || '')}"></div>
        <div class="field"><label for="nv-cn">Chuyên ngành (KTV)</label><input id="nv-cn" name="chuyenNganh" value="${esc(item?.chuyenNganh || '')}"></div>
        <div class="field"><label for="nv-bt">Bậc thợ</label><input id="nv-bt" name="bacTho" value="${esc(item?.bacTho || '')}"></div>
        <div class="field">
          <label for="nv-ca">Ca làm việc</label>
          <select id="nv-ca" name="caLamViec">
            <option value="">-- Không --</option>
            ${['Ca 1', 'Ca 2', 'Ca 3', 'HanhChinh'].map(c => `<option value="${c}" ${item?.caLamViec === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="nv-ss">Sẵn sàng (KTV)</label>
          <select id="nv-ss" name="trangThaiSanSang">
            <option value="">-- Không --</option>
            ${['SanSang', 'DangBan', 'NghiPhep'].map(s => `<option value="${s}" ${item?.trangThaiSanSang === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="field full"><button type="submit" class="btn btn-primary">${isEdit ? 'Lưu thay đổi' : 'Thêm nhân viên'}</button></div>
      </form>
    `, (body) => {
      body.querySelector('#nv-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const payload = {
          nhanVienId: f.nhanVienId.value.trim(),
          hoTen: f.hoTen.value.trim(),
          soDienThoai: f.soDienThoai.value.trim(),
          email: f.email.value.trim(),
          donViId: f.donViId.value,
          chucVu: f.chucVu.value.trim(),
          chuyenNganh: f.chuyenNganh.value.trim() || null,
          bacTho: f.bacTho.value.trim() || null,
          caLamViec: f.caLamViec.value || null,
          trangThaiSanSang: f.trangThaiSanSang.value || null,
          trangThai: item?.trangThai || 'DangLamViec'
        };
        const res = isEdit ? await api.put(`/api/nhanvien/${encodeURIComponent(item.nhanVienId)}`, payload) : await api.post('/api/nhanvien', payload);
        if (!res?.success) return toast(res?.message || 'Lỗi.', 'err');
        toast(res.message, 'ok');
        closeModal();
        await renderNhanSuTab(host);
      });
    }, { width: '720px' });
  }

  host.querySelector('#btn-add-nv')?.addEventListener('click', () => openNvForm(null));
  host.querySelectorAll('.nv-edit').forEach(b => b.addEventListener('click', () => openNvForm(staff.find(x => x.nhanVienId === b.dataset.id))));
  host.querySelectorAll('.nv-stop').forEach(b => b.addEventListener('click', async () => {
    const res = await api.del(`/api/nhanvien/${encodeURIComponent(b.dataset.id)}`);
    if (!res?.success) return toast(res?.message || 'Lỗi.', 'err');
    toast(res.message, 'ok');
    await renderNhanSuTab(host);
  }));

  host.querySelectorAll('.nv-skill').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.id;
    const cur = skillMap.get(id)?.nhomThietBi || [];
    const curIds = new Set(cur.map(x => x.nhomThietBiId));
    openModal(`Cập nhật Chuyên môn KTV — ${id} (Tối đa 3 nhóm)`, `
      <form id="skill-form">
        <p class="hint">Quy tắc nghiệp vụ: Mỗi KTV chỉ được gắn tối đa 3 nhóm máy để bảo đảm chuyên sâu.</p>
        ${nhoms.map(n => `
          <label class="check-inline" style="display:flex;min-height:34px;">
            <input type="checkbox" name="nhom" value="${esc(n.nhomThietBiId)}" ${curIds.has(n.nhomThietBiId) ? 'checked' : ''}>
            <span><code>${esc(n.nhomThietBiId)}</code> — ${esc(n.tenNhom)}</span>
          </label>
        `).join('')}
        <div style="margin-top:0.75rem;"><button type="submit" class="btn btn-teal">Lưu Chuyên môn</button></div>
      </form>
    `, (body) => {
      body.querySelector('#skill-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const selected = Array.from(e.target.querySelectorAll('input[name="nhom"]:checked')).map(c => ({ nhomThietBiId: c.value, ghiChu: 'Chính' }));
        const res = await api.put(`/api/lenh/ktv/${encodeURIComponent(id)}/chuyen-mon`, { danhSachNhom: selected });
        if (!res?.success) return toast(res?.message || 'Lỗi.', 'err');
        toast(res.message, 'ok');
        closeModal();
        await renderNhanSuTab(host);
      });
    }, { width: '560px' });
  }));
}

async function renderNhomThietBiTab(host) {
  const canEdit = authState.hasPerm('DEVICE_MANAGE', 'SYSTEM_CONFIG');
  const res = await api.get('/api/nhomthietbi');
  const list = res?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>Nhóm Thiết bị &amp; Cụm Chi tiết (${list.length})</span>
        ${canEdit ? `<button type="button" id="btn-add-nhom" class="btn btn-primary btn-sm">+ Thêm nhóm</button>` : ''}
      </div>
      <div tabindex="0" role="region" aria-label="Bảng nhóm thiết bị" class="table-wrapper">
        <table>
          <thead><tr><th>Mã nhóm</th><th>Tên nhóm</th><th>Phân loại</th><th>Mô tả</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map(n => `
              <tr>
                <td><code>${esc(n.nhomThietBiId)}</code></td>
                <td><strong>${esc(n.tenNhom)}</strong></td>
                <td>${n.laCumChiTiet ? '<span class="badge badge-info">Cụm chi tiết (Cấp 2)</span>' : '<span class="badge badge-ok">Máy chính (Cấp 1)</span>'}</td>
                <td>${esc(n.moTa || '—')}</td>
                <td>
                  ${canEdit ? `
                    <div class="btn-bar">
                      <button type="button" class="btn btn-outline btn-sm nhom-edit" data-id="${esc(n.nhomThietBiId)}">Sửa</button>
                      <button type="button" class="btn btn-danger btn-sm nhom-del" data-id="${esc(n.nhomThietBiId)}">Xóa</button>
                    </div>
                  ` : '—'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  function openForm(item) {
    const isEdit = !!item;
    openModal(isEdit ? `Sửa Nhóm — ${item.nhomThietBiId}` : 'Thêm Nhóm Thiết bị', `
      <form id="nhom-form" class="form-grid">
        <div class="field"><label for="nh-id">Mã nhóm *</label><input id="nh-id" name="nhomThietBiId" required value="${esc(item?.nhomThietBiId || '')}" ${isEdit ? 'readonly' : ''}></div>
        <div class="field"><label for="nh-ten">Tên nhóm *</label><input id="nh-ten" name="tenNhom" required value="${esc(item?.tenNhom || '')}"></div>
        <div class="field full"><label class="check-inline"><input type="checkbox" name="laCumChiTiet" ${item?.laCumChiTiet ? 'checked' : ''}> Nhóm cụm chi tiết con (Cấp 2)</label></div>
        <div class="field full"><label for="nh-mo">Mô tả</label><input id="nh-mo" name="moTa" value="${esc(item?.moTa || '')}"></div>
        <div class="field full"><button type="submit" class="btn btn-primary">Lưu nhóm</button></div>
      </form>
    `, (body) => {
      body.querySelector('#nhom-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const payload = { nhomThietBiId: f.nhomThietBiId.value.trim(), tenNhom: f.tenNhom.value.trim(), laCumChiTiet: f.laCumChiTiet.checked, moTa: f.moTa.value.trim() || null };
        const r = isEdit ? await api.put(`/api/nhomthietbi/${encodeURIComponent(item.nhomThietBiId)}`, payload) : await api.post('/api/nhomthietbi', payload);
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await renderNhomThietBiTab(host);
      });
    }, { width: '540px' });
  }

  host.querySelector('#btn-add-nhom')?.addEventListener('click', () => openForm(null));
  host.querySelectorAll('.nhom-edit').forEach(b => b.addEventListener('click', () => openForm(list.find(x => x.nhomThietBiId === b.dataset.id))));
  host.querySelectorAll('.nhom-del').forEach(b => b.addEventListener('click', async () => {
    const r = await api.del(`/api/nhomthietbi/${encodeURIComponent(b.dataset.id)}`);
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.message, 'ok');
    await renderNhomThietBiTab(host);
  }));
}

async function renderMaLoiSlaTab(host) {
  const canMaLoi = authState.hasPerm('DEVICE_MANAGE', 'REQUEST_APPROVE');
  const canSla = authState.hasPerm('SYSTEM_CONFIG', 'REQUEST_APPROVE');
  const [mlRes, slaRes] = await Promise.all([api.get('/api/maloi'), api.get('/api/mucuutien')]);
  const maLois = mlRes?.data || [];
  const slas = slaRes?.data || [];

  host.innerHTML = `
    <div class="grid-2">
      <section class="card">
        <div class="card-title">
          <span>2.2.2 Danh mục Mã lỗi Sự cố (${maLois.length})</span>
          ${canMaLoi ? `<button type="button" id="btn-add-ml" class="btn btn-primary btn-sm">+ Thêm mã lỗi</button>` : ''}
        </div>
        <div tabindex="0" role="region" aria-label="Bảng mã lỗi" class="table-wrapper">
          <table>
            <thead><tr><th>Mã lỗi</th><th>Tên loại sự cố</th><th>Dấu hiệu</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${maLois.map(m => `
                <tr>
                  <td><code>${esc(m.maLoiId)}</code></td>
                  <td><strong>${esc(m.tenLoaiSuCo)}</strong></td>
                  <td>${esc(m.moTaDauHieu)}</td>
                  <td>${canMaLoi ? `<button type="button" class="btn btn-outline btn-sm ml-edit" data-id="${esc(m.maLoiId)}">Sửa</button> <button type="button" class="btn btn-danger btn-sm ml-del" data-id="${esc(m.maLoiId)}">Xóa</button>` : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">2.2.3 Cấu hình Mức ưu tiên &amp; SLA Phản hồi</h2>
        <div tabindex="0" role="region" aria-label="Cấu hình SLA" class="table-wrapper">
          <table>
            <thead><tr><th>Mức</th><th>Thứ tự</th><th>Màu</th><th>Hạn phản hồi (phút)</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${slas.map(s => `
                <tr>
                  <td><strong>${esc(s.tenMucUuTien)}</strong></td>
                  <td class="num">${esc(s.thuTuUuTien)}</td>
                  <td><span class="badge" style="background:${esc(s.maMauHienThi)};color:#0f172a;border:1px solid #94a3b8;">${esc(s.maMauHienThi)}</span></td>
                  <td class="num">${esc(s.thoiHanPhanHoiPhut)} phút</td>
                  <td>${canSla ? `<button type="button" class="btn btn-outline btn-sm sla-edit" data-id="${s.mucUuTienId}">Sửa SLA</button>` : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  function openMlForm(item) {
    const isEdit = !!item;
    openModal(isEdit ? `Sửa Mã lỗi — ${item.maLoiId}` : 'Thêm Mã lỗi mới', `
      <form id="ml-form" class="form-grid">
        <div class="field"><label for="ml-id">Mã lỗi *</label><input id="ml-id" name="maLoiId" required value="${esc(item?.maLoiId || '')}" ${isEdit ? 'readonly' : ''}></div>
        <div class="field"><label for="ml-ten">Tên loại sự cố *</label><input id="ml-ten" name="tenLoaiSuCo" required value="${esc(item?.tenLoaiSuCo || '')}"></div>
        <div class="field full"><label for="ml-dh">Dấu hiệu nhận biết *</label><textarea id="ml-dh" name="moTaDauHieu" required>${esc(item?.moTaDauHieu || '')}</textarea></div>
        <div class="field full"><button type="submit" class="btn btn-primary">Lưu mã lỗi</button></div>
      </form>
    `, (body) => {
      body.querySelector('#ml-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const payload = { maLoiId: f.maLoiId.value.trim(), tenLoaiSuCo: f.tenLoaiSuCo.value.trim(), moTaDauHieu: f.moTaDauHieu.value.trim() };
        const r = isEdit ? await api.put(`/api/maloi/${encodeURIComponent(item.maLoiId)}`, payload) : await api.post('/api/maloi', payload);
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await renderMaLoiSlaTab(host);
      });
    }, { width: '540px' });
  }

  host.querySelector('#btn-add-ml')?.addEventListener('click', () => openMlForm(null));
  host.querySelectorAll('.ml-edit').forEach(b => b.addEventListener('click', () => openMlForm(maLois.find(x => x.maLoiId === b.dataset.id))));
  host.querySelectorAll('.ml-del').forEach(b => b.addEventListener('click', async () => {
    const r = await api.del(`/api/maloi/${encodeURIComponent(b.dataset.id)}`);
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.message, 'ok');
    await renderMaLoiSlaTab(host);
  }));

  host.querySelectorAll('.sla-edit').forEach(b => b.addEventListener('click', () => {
    const item = slas.find(x => x.mucUuTienId === Number(b.dataset.id));
    openModal(`Cấu hình SLA — ${item.tenMucUuTien}`, `
      <form id="sla-form" class="form-grid">
        <div class="field"><label for="sl-ten">Tên mức *</label><input id="sl-ten" name="tenMucUuTien" required value="${esc(item.tenMucUuTien)}"></div>
        <div class="field"><label for="sl-ord">Thứ tự ưu tiên *</label><input id="sl-ord" name="thuTuUuTien" type="number" min="1" required value="${item.thuTuUuTien}"></div>
        <div class="field"><label for="sl-col">Mã màu HEX *</label><input id="sl-col" name="maMauHienThi" required value="${esc(item.maMauHienThi)}"></div>
        <div class="field"><label for="sl-min">Thời hạn phản hồi (phút) *</label><input id="sl-min" name="thoiHanPhanHoiPhut" type="number" min="1" required value="${item.thoiHanPhanHoiPhut}"></div>
        <div class="field full"><button type="submit" class="btn btn-primary">Lưu cấu hình SLA</button></div>
      </form>
    `, (body) => {
      body.querySelector('#sla-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const r = await api.put(`/api/mucuutien/${item.mucUuTienId}`, {
          mucUuTienId: item.mucUuTienId,
          tenMucUuTien: f.tenMucUuTien.value.trim(),
          thuTuUuTien: Number(f.thuTuUuTien.value),
          maMauHienThi: f.maMauHienThi.value.trim(),
          thoiHanPhanHoiPhut: Number(f.thoiHanPhanHoiPhut.value)
        });
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await renderMaLoiSlaTab(host);
      });
    }, { width: '540px' });
  }));
}

async function renderChecklistTab(host) {
  const canManage = authState.hasPerm('CHECKLIST_MANAGE');
  const [ckRes, nhomRes] = await Promise.all([api.get('/api/mauchecklist'), api.get('/api/nhomthietbi')]);
  const list = ckRes?.data || [];
  const nhoms = nhomRes?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>2.3 Mẫu Checklist Bảo trì Định kỳ (${list.length})</span>
        ${canManage ? `<button type="button" id="btn-add-ck" class="btn btn-primary btn-sm">+ Tạo mẫu Checklist</button>` : ''}
      </div>
      <div tabindex="0" role="region" aria-label="Bảng mẫu checklist" class="table-wrapper">
        <table>
          <thead><tr><th>Mã mẫu</th><th>Tên mẫu</th><th>Nhóm máy</th><th>Số hạng mục</th><th>Hiệu lực</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map(m => `
              <tr>
                <td><code>${esc(m.mauChecklistId)}</code></td>
                <td><strong>${esc(m.tenMau)}</strong>${m.daKhoaChinhSua ? ' <span class="badge badge-warn">Đã khóa sửa</span>' : ''}</td>
                <td>${esc(m.tenNhomThietBi)}</td>
                <td class="num">${m.hangMuc.length}</td>
                <td>${badge(m.trangThaiHieuLuc)}</td>
                <td>
                  <div class="btn-bar">
                    <button type="button" class="btn btn-outline btn-sm ck-view" data-id="${esc(m.mauChecklistId)}">Xem</button>
                    ${canManage && !m.daKhoaChinhSua && m.trangThaiHieuLuc === 'DangApDung' ? `<button type="button" class="btn btn-teal btn-sm ck-edit" data-id="${esc(m.mauChecklistId)}">Sửa</button>` : ''}
                    ${canManage && m.trangThaiHieuLuc === 'DangApDung' ? `<button type="button" class="btn btn-warn btn-sm ck-stop" data-id="${esc(m.mauChecklistId)}">Ngừng AD</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  host.querySelectorAll('.ck-view').forEach(b => b.addEventListener('click', () => {
    const m = list.find(x => x.mauChecklistId === b.dataset.id);
    openModal(`Mẫu Checklist — ${m.mauChecklistId}`, `
      <p><strong>${esc(m.tenMau)}</strong> (${esc(m.tenNhomThietBi)})</p>
      <p class="hint">${esc(m.moTaTieuChuan || '')}</p>
      <div tabindex="0" role="region" aria-label="Hạng mục checklist" class="table-wrapper">
        <table>
          <thead><tr><th>#</th><th>Bộ phận</th><th>Nội dung kiểm tra</th><th>Kiểu kết quả</th><th>Ngưỡng [Min, Max]</th><th>Tiêu chuẩn đạt</th></tr></thead>
          <tbody>
            ${m.hangMuc.map(h => `
              <tr>
                <td>${esc(h.thuTuThucHien)}</td>
                <td>${esc(h.nhomBoPhan)}</td>
                <td>${esc(h.noiDungCongViec)}</td>
                <td><code>${esc(h.kieuKetQua)}</code></td>
                <td>${h.kieuKetQua === 'NhapSoDo' ? `[${h.giaTriMin ?? '-∞'}, ${h.giaTriMax ?? '+∞'}] ${esc(h.donViDo || '')}` : 'Đạt / Không đạt'}</td>
                <td>${esc(h.tieuChuanYeuCau)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `);
  }));

  function openCkEditor(existing) {
    const isEdit = !!existing;
    const rowsData = existing?.hangMuc?.length ? existing.hangMuc.map(h => ({ ...h })) : [
      { nhomBoPhan: '', noiDungCongViec: '', kieuKetQua: 'Dat_KhongDat', tieuChuanYeuCau: '', giaTriMin: '', giaTriMax: '', donViDo: '', thuTuThucHien: 1 }
    ];

    openModal(isEdit ? `Sửa Mẫu Checklist — ${existing.mauChecklistId}` : 'Tạo Mẫu Checklist mới (Master-Detail)', `
      <form id="ck-form">
        <div class="form-grid" style="margin-bottom:0.85rem;">
          <div class="field"><label for="ck-id">Mã mẫu *</label><input id="ck-id" name="mauChecklistId" required value="${esc(existing?.mauChecklistId || '')}" ${isEdit ? 'readonly' : ''}></div>
          <div class="field"><label for="ck-ten">Tên mẫu *</label><input id="ck-ten" name="tenMau" required value="${esc(existing?.tenMau || '')}"></div>
          <div class="field"><label for="ck-nhom">Nhóm thiết bị *</label><select id="ck-nhom" name="nhomThietBiId">${nhoms.map(n => `<option value="${esc(n.nhomThietBiId)}" ${existing?.nhomThietBiId === n.nhomThietBiId ? 'selected' : ''}>${esc(n.tenNhom)}</option>`).join('')}</select></div>
          <div class="field"><label for="ck-mo">Mô tả tiêu chuẩn</label><input id="ck-mo" name="moTaTieuChuan" value="${esc(existing?.moTaTieuChuan || '')}"></div>
        </div>
        <div class="card-title"><span>Danh sách Hạng mục kiểm tra</span><button type="button" id="ck-add-row" class="btn btn-outline btn-sm">+ Thêm dòng</button></div>
        <div id="ck-rows"></div>
        <div style="margin-top:0.85rem;"><button type="submit" class="btn btn-primary">Lưu Mẫu Checklist</button></div>
      </form>
    `, (body) => {
      const rowsHost = body.querySelector('#ck-rows');
      function renderRows() {
        rowsHost.innerHTML = rowsData.map((r, idx) => `
          <div class="card" style="padding:0.65rem;margin-bottom:0.5rem;">
            <div class="form-grid">
              <div class="field"><label>Bộ phận *</label><input data-i="${idx}" data-k="nhomBoPhan" required value="${esc(r.nhomBoPhan)}"></div>
              <div class="field"><label>Nội dung *</label><input data-i="${idx}" data-k="noiDungCongViec" required value="${esc(r.noiDungCongViec)}"></div>
              <div class="field"><label>Tiêu chuẩn *</label><input data-i="${idx}" data-k="tieuChuanYeuCau" required value="${esc(r.tieuChuanYeuCau)}"></div>
              <div class="field"><label>Kiểu KQ</label>
                <select data-i="${idx}" data-k="kieuKetQua">
                  <option value="Dat_KhongDat" ${r.kieuKetQua === 'Dat_KhongDat' ? 'selected' : ''}>Dat_KhongDat</option>
                  <option value="NhapSoDo" ${r.kieuKetQua === 'NhapSoDo' ? 'selected' : ''}>NhapSoDo</option>
                </select>
              </div>
              <div class="field"><label>Min</label><input type="number" step="0.01" data-i="${idx}" data-k="giaTriMin" value="${r.giaTriMin ?? ''}"></div>
              <div class="field"><label>Max</label><input type="number" step="0.01" data-i="${idx}" data-k="giaTriMax" value="${r.giaTriMax ?? ''}"></div>
              <div class="field"><label>Đơn vị</label><input data-i="${idx}" data-k="donViDo" value="${esc(r.donViDo || '')}"></div>
              <div class="field"><label>Thứ tự</label><input type="number" min="1" data-i="${idx}" data-k="thuTuThucHien" value="${r.thuTuThucHien || (idx + 1)}"></div>
            </div>
            ${rowsData.length > 1 ? `<button type="button" class="btn btn-danger btn-sm ck-del-row" data-i="${idx}">Xóa dòng</button>` : ''}
          </div>
        `).join('');

        rowsHost.querySelectorAll('input, select').forEach(inp => {
          inp.addEventListener('input', () => {
            rowsData[Number(inp.dataset.i)][inp.dataset.k] = inp.value;
          });
        });
        rowsHost.querySelectorAll('.ck-del-row').forEach(btn => {
          btn.addEventListener('click', () => {
            rowsData.splice(Number(btn.dataset.i), 1);
            renderRows();
          });
        });
      }
      renderRows();

      body.querySelector('#ck-add-row').addEventListener('click', () => {
        rowsData.push({ nhomBoPhan: '', noiDungCongViec: '', kieuKetQua: 'Dat_KhongDat', tieuChuanYeuCau: '', giaTriMin: '', giaTriMax: '', donViDo: '', thuTuThucHien: rowsData.length + 1 });
        renderRows();
      });

      body.querySelector('#ck-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const payload = {
          mauChecklistId: f.mauChecklistId.value.trim(),
          tenMau: f.tenMau.value.trim(),
          nhomThietBiId: f.nhomThietBiId.value,
          moTaTieuChuan: f.moTaTieuChuan.value.trim() || null,
          hangMuc: rowsData.map((r, idx) => ({
            nhomBoPhan: String(r.nhomBoPhan || '').trim(),
            noiDungCongViec: String(r.noiDungCongViec || '').trim(),
            kieuKetQua: r.kieuKetQua,
            tieuChuanYeuCau: String(r.tieuChuanYeuCau || '').trim(),
            giaTriMin: r.kieuKetQua === 'NhapSoDo' && r.giaTriMin !== '' && r.giaTriMin !== null ? Number(r.giaTriMin) : null,
            giaTriMax: r.kieuKetQua === 'NhapSoDo' && r.giaTriMax !== '' && r.giaTriMax !== null ? Number(r.giaTriMax) : null,
            donViDo: r.donViDo ? String(r.donViDo).trim() : null,
            thuTuThucHien: Number(r.thuTuThucHien) || (idx + 1)
          }))
        };
        const r = isEdit
          ? await api.put(`/api/mauchecklist/${encodeURIComponent(existing.mauChecklistId)}`, payload)
          : await api.post('/api/mauchecklist', payload);
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast('Đã lưu mẫu checklist.', 'ok');
        closeModal();
        await renderChecklistTab(host);
      });
    });
  }

  host.querySelector('#btn-add-ck')?.addEventListener('click', () => openCkEditor(null));
  host.querySelectorAll('.ck-edit').forEach(b => b.addEventListener('click', () => openCkEditor(list.find(x => x.mauChecklistId === b.dataset.id))));
  host.querySelectorAll('.ck-stop').forEach(b => b.addEventListener('click', async () => {
    const r = await api.put(`/api/mauchecklist/${encodeURIComponent(b.dataset.id)}/ngung-ap-dung`, {});
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.warnings?.length ? r.warnings.join(' | ') : r.message, 'ok');
    await renderChecklistTab(host);
  }));
}

async function renderPhuTungTab(host) {
  const canEdit = authState.hasPerm('STOCK_PROPOSAL_CREATE');
  const res = await api.get('/api/phutung');
  const list = res?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>2.4 Danh mục Phụ tùng, Vật tư &amp; Dụng cụ (${list.length})</span>
        ${canEdit ? `<button type="button" id="btn-add-pt" class="btn btn-primary btn-sm">+ Thêm phụ tùng</button>` : ''}
      </div>
      <div tabindex="0" role="region" aria-label="Bảng phụ tùng" class="table-wrapper">
        <table>
          <thead><tr><th>Mã PT</th><th>Tên &amp; Quy cách</th><th>Loại</th><th>ĐVT</th><th class="num">Tồn hiện có</th><th class="num">Đang dự trù</th><th class="num">Khả dụng</th><th class="num">Tối thiểu</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map(p => `
              <tr>
                <td><code>${esc(p.phuTungId)}</code></td>
                <td><strong>${esc(p.tenPhuTung)}</strong><div class="hint">${esc(p.quyCach)}</div></td>
                <td>${esc(p.loaiPhuTung)}</td>
                <td>${esc(p.donViTinh)}</td>
                <td class="num">${fmtNum(p.soLuongTonHienCo)}</td>
                <td class="num">${fmtNum(p.soLuongDangDuTru)}</td>
                <td class="num"><strong>${fmtNum(p.tonKhoKhaDung)}</strong></td>
                <td class="num">${fmtNum(p.mucTonToiThieu)} ${p.isDuoiMucToiThieu ? '<span class="badge badge-danger">Thấp</span>' : ''}</td>
                <td>
                  ${canEdit ? `<button type="button" class="btn btn-outline btn-sm pt-edit" data-id="${esc(p.phuTungId)}">Sửa</button> <button type="button" class="btn btn-danger btn-sm pt-del" data-id="${esc(p.phuTungId)}">Xóa</button>` : '—'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  function openPtForm(item) {
    const isEdit = !!item;
    openModal(isEdit ? `Sửa Phụ tùng — ${item.phuTungId}` : 'Thêm Phụ tùng mới', `
      <form id="pt-form" class="form-grid">
        <div class="field"><label for="pt-id">Mã phụ tùng *</label><input id="pt-id" name="phuTungId" required value="${esc(item?.phuTungId || '')}" ${isEdit ? 'readonly' : ''}></div>
        <div class="field"><label for="pt-ten">Tên phụ tùng *</label><input id="pt-ten" name="tenPhuTung" required value="${esc(item?.tenPhuTung || '')}"></div>
        <div class="field">
          <label for="pt-loai">Loại *</label>
          <select id="pt-loai" name="loaiPhuTung">
            ${['CoKhi', 'Dien', 'TieuHao', 'DungCu'].map(l => `<option value="${l}" ${item?.loaiPhuTung === l ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label for="pt-dvt">Đơn vị tính *</label><input id="pt-dvt" name="donViTinh" required value="${esc(item?.donViTinh || '')}"></div>
        <div class="field full"><label for="pt-qc">Quy cách kỹ thuật *</label><input id="pt-qc" name="quyCach" required value="${esc(item?.quyCach || '')}"></div>
        <div class="field"><label for="pt-ton">Tồn ban đầu</label><input id="pt-ton" name="soLuongTonHienCo" type="number" step="0.01" min="0" value="${item?.soLuongTonHienCo ?? 0}" ${isEdit ? 'disabled' : ''}></div>
        <div class="field"><label for="pt-min">Mức tồn tối thiểu *</label><input id="pt-min" name="mucTonToiThieu" type="number" step="0.01" min="0" required value="${item?.mucTonToiThieu ?? 0}"></div>
        <div class="field full"><label for="pt-mo">Mô tả</label><input id="pt-mo" name="moTa" value="${esc(item?.moTa || '')}"></div>
        <div class="field full"><button type="submit" class="btn btn-primary">Lưu phụ tùng</button></div>
      </form>
    `, (body) => {
      body.querySelector('#pt-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const payload = {
          phuTungId: f.phuTungId.value.trim(),
          tenPhuTung: f.tenPhuTung.value.trim(),
          loaiPhuTung: f.loaiPhuTung.value,
          quyCach: f.quyCach.value.trim(),
          donViTinh: f.donViTinh.value.trim(),
          soLuongTonHienCo: item ? item.soLuongTonHienCo : Number(f.soLuongTonHienCo.value || 0),
          mucTonToiThieu: Number(f.mucTonToiThieu.value || 0),
          moTa: f.moTa.value.trim() || null
        };
        const r = isEdit ? await api.put(`/api/phutung/${encodeURIComponent(item.phuTungId)}`, payload) : await api.post('/api/phutung', payload);
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await renderPhuTungTab(host);
      });
    }, { width: '640px' });
  }

  host.querySelector('#btn-add-pt')?.addEventListener('click', () => openPtForm(null));
  host.querySelectorAll('.pt-edit').forEach(b => b.addEventListener('click', () => openPtForm(list.find(x => x.phuTungId === b.dataset.id))));
  host.querySelectorAll('.pt-del').forEach(b => b.addEventListener('click', async () => {
    const r = await api.del(`/api/phutung/${encodeURIComponent(b.dataset.id)}`);
    if (!r?.success) return toast(r?.message || 'Không thể xóa.', 'err');
    toast(r.message, 'ok');
    await renderPhuTungTab(host);
  }));
}
