import { api, authState, badge, closeModal, esc, fmtDate, fmtDateTime, fmtNum, openModal, toast } from '../api.js';

export async function renderEquipmentModule(main) {
  const canEdit = authState.hasPerm('DEVICE_MANAGE');
  const [dvRes, nhomRes] = await Promise.all([api.get('/api/donvi'), api.get('/api/nhomthietbi')]);
  const donVis = dvRes?.data || [];
  const nhoms = nhomRes?.data || [];

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>3.0 Quản lý Tài sản Thiết bị</h1>
        <p class="page-subtitle">Hồ sơ kỹ thuật 2 cấp cha–con, thông số vận hành, định mức linh kiện (3.1.4), ảnh/PDF và lịch sử thay thế phụ tùng (3.2.2).</p>
      </div>
      ${canEdit ? `<button type="button" id="btn-add-tb" class="btn btn-primary">+ Thêm thiết bị / Cụm con</button>` : ''}
    </div>

    <section class="card">
      <search>
        <form id="eq-filter-form" class="filter-form">
          <div class="field" style="flex:1;min-width:190px;">
            <label for="eq-kw">Từ khóa</label>
            <input type="search" id="eq-kw" name="keyword" placeholder="Mã, Tên, Serial, Model...">
          </div>
          <div class="field" style="min-width:170px;">
            <label for="eq-vitri">Vị trí</label>
            <select id="eq-vitri" name="viTriId">
              <option value="">Tất cả vị trí</option>
              ${donVis.map(d => `<option value="${esc(d.donViId)}">${esc(d.tenDonVi)}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="min-width:165px;">
            <label for="eq-nhom">Nhóm thiết bị</label>
            <select id="eq-nhom" name="nhomId">
              <option value="">Tất cả nhóm</option>
              ${nhoms.map(n => `<option value="${esc(n.nhomThietBiId)}">${esc(n.tenNhom)}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="min-width:150px;">
            <label for="eq-tt">Trạng thái</label>
            <select id="eq-tt" name="trangThai">
              <option value="">Tất cả</option>
              ${['DangHoatDong', 'DangBaoTri', 'DungDoSuCo', 'DuPhong', 'NgungSuDung'].map(s => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
          <button type="submit" class="btn btn-primary">Lọc thiết bị</button>
        </form>
      </search>
    </section>

    <section class="card">
      <div id="eq-table-host">Đang tải cây thiết bị...</div>
    </section>
  `;

  async function loadTree() {
    const f = document.getElementById('eq-filter-form');
    const qs = new URLSearchParams();
    if (f.keyword.value.trim()) qs.set('keyword', f.keyword.value.trim());
    if (f.viTriId.value) qs.set('viTriId', f.viTriId.value);
    if (f.nhomId.value) qs.set('nhomId', f.nhomId.value);
    if (f.trangThai.value) qs.set('trangThai', f.trangThai.value);

    const res = await api.get(`/api/thietbi/tree?${qs.toString()}`);
    const host = document.getElementById('eq-table-host');
    const flat = [];
    const walk = (nodes, isChild = false) => {
      for (const n of nodes || []) {
        flat.push({ ...n, _isChild: isChild });
        if (n.cumCon?.length) walk(n.cumCon, true);
      }
    };
    walk(res?.data || []);

    if (flat.length === 0) {
      host.innerHTML = `<div class="alert alert-info">Không tìm thấy thiết bị phù hợp.</div>`;
      return;
    }

    host.innerHTML = `
      <div tabindex="0" role="region" aria-label="Cây hồ sơ thiết bị 2 cấp" class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Mã TB</th>
              <th>Tên thiết bị / Cụm con</th>
              <th>Nhóm</th>
              <th>Vị trí / Quản lý</th>
              <th>Tuổi thọ</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${flat.map(t => `
              <tr class="${t._isChild ? 'child-row' : ''}">
                <td><code>${t._isChild ? '└─ ' : ''}${esc(t.thietBiId)}</code></td>
                <td><strong>${esc(t.tenThietBi)}</strong><div class="hint">${esc(t.model)} | ${esc(t.serial)}</div></td>
                <td>${esc(t.tenNhomThietBi)}</td>
                <td>${esc(t.tenViTriLapDat)}<div class="hint">QL: ${esc(t.tenBoPhanQuanLy)}</div></td>
                <td class="num">${fmtNum(t.tuoiThoNgay)} ngày</td>
                <td>${badge(t.trangThaiVanHanh)}</td>
                <td>
                  <div class="btn-bar">
                    <button type="button" class="btn btn-primary btn-sm eq-card-btn" data-id="${esc(t.thietBiId)}">Sổ lý lịch (BM-01)</button>
                    ${canEdit ? `
                      <button type="button" class="btn btn-outline btn-sm eq-edit-btn" data-id="${esc(t.thietBiId)}">Sửa</button>
                      <button type="button" class="btn btn-outline btn-sm eq-status-btn" data-id="${esc(t.thietBiId)}" data-st="${esc(t.trangThaiVanHanh)}">Trạng thái</button>
                      <button type="button" class="btn btn-teal btn-sm eq-media-btn" data-id="${esc(t.thietBiId)}">Ảnh/PDF</button>
                      <button type="button" class="btn btn-danger btn-sm eq-del-btn" data-id="${esc(t.thietBiId)}">Xóa</button>
                    ` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    host.querySelectorAll('.eq-card-btn').forEach(b => b.addEventListener('click', () => openDeviceCardModal(b.dataset.id, loadTree)));
    host.querySelectorAll('.eq-edit-btn').forEach(b => b.addEventListener('click', () => openUpsertDeviceModal(flat.find(x => x.thietBiId === b.dataset.id))));
    host.querySelectorAll('.eq-status-btn').forEach(b => b.addEventListener('click', () => openStatusModal(b.dataset.id, b.dataset.st)));
    host.querySelectorAll('.eq-media-btn').forEach(b => b.addEventListener('click', () => openMediaModal(b.dataset.id)));
    host.querySelectorAll('.eq-del-btn').forEach(b => b.addEventListener('click', async () => {
      const r = await api.del(`/api/thietbi/${encodeURIComponent(b.dataset.id)}`);
      if (!r?.success) return toast(r?.message || 'Không thể xóa.', 'err');
      toast(r.message, 'ok');
      await loadTree();
    }));
  }

  async function openUpsertDeviceModal(existing) {
    const isEdit = !!existing;
    let detail = null;
    if (isEdit) {
      detail = (await api.get(`/api/thietbi/${encodeURIComponent(existing.thietBiId)}/ly-lich`))?.data;
    }
    const allRoots = ((await api.get('/api/thietbi'))?.data || []).filter(t => !t.thietBiChaId && t.thietBiId !== existing?.thietBiId);

    openModal(isEdit ? `Cập nhật Hồ sơ — ${existing.thietBiId}` : 'Thêm Thiết bị / Cụm con mới', `
      <form id="tb-upsert-form" class="form-grid">
        <div class="field"><label for="tb-id">Mã thiết bị *</label><input id="tb-id" name="thietBiId" required value="${esc(existing?.thietBiId || '')}" ${isEdit ? 'readonly' : ''}></div>
        <div class="field"><label for="tb-ten">Tên thiết bị *</label><input id="tb-ten" name="tenThietBi" required value="${esc(existing?.tenThietBi || '')}"></div>
        <div class="field">
          <label for="tb-cha">Thuộc máy cha (nếu là cụm cấp 2)</label>
          <select id="tb-cha" name="thietBiChaId">
            <option value="">-- Thiết bị chính (Cấp 1) --</option>
            ${allRoots.map(r => `<option value="${esc(r.thietBiId)}" ${existing?.thietBiChaId === r.thietBiId ? 'selected' : ''}>${esc(r.thietBiId)} - ${esc(r.tenThietBi)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="tb-nhom">Nhóm thiết bị *</label>
          <select id="tb-nhom" name="nhomThietBiId" required>${nhoms.map(n => `<option value="${esc(n.nhomThietBiId)}" ${existing?.nhomThietBiId === n.nhomThietBiId ? 'selected' : ''}>${esc(n.tenNhom)} ${n.laCumChiTiet ? '(Cụm)' : '(Máy chính)'}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="tb-vt">Vị trí lắp đặt *</label>
          <select id="tb-vt" name="viTriLapDatId" required>${donVis.map(d => `<option value="${esc(d.donViId)}" ${existing?.viTriLapDatId === d.donViId ? 'selected' : ''}>${esc(d.tenDonVi)}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="tb-ql">Bộ phận quản lý *</label>
          <select id="tb-ql" name="boPhanQuanLyId" required>${donVis.map(d => `<option value="${esc(d.donViId)}" ${existing?.boPhanQuanLyId === d.donViId ? 'selected' : ''}>${esc(d.tenDonVi)}</option>`).join('')}</select>
        </div>
        <div class="field"><label for="tb-mod">Model *</label><input id="tb-mod" name="model" required value="${esc(existing?.model || '')}"></div>
        <div class="field"><label for="tb-ser">Serial *</label><input id="tb-ser" name="serial" required value="${esc(existing?.serial || '')}"></div>
        <div class="field"><label for="tb-nsx">Hãng sản xuất *</label><input id="tb-nsx" name="nhaSanXuat" required value="${esc(existing?.nhaSanXuat || '')}"></div>
        <div class="field"><label for="tb-ngay">Ngày đưa vào sử dụng *</label><input id="tb-ngay" name="ngayDuaVaoSuDung" type="date" required value="${esc(existing?.ngayDuaVaoSuDung || new Date().toISOString().slice(0, 10))}"></div>
        <div class="field"><label for="tb-ck">Chu kỳ BT khuyến nghị (ngày) *</label><input id="tb-ck" name="chuKyBaoTriKhuyenNghiNgay" type="number" min="1" required value="${existing?.chuKyBaoTriKhuyenNghiNgay ?? 30}"></div>
        <div class="field">
          <label for="tb-tt">Trạng thái vận hành</label>
          <select id="tb-tt" name="trangThaiVanHanh">
            ${['DangHoatDong', 'DuPhong', 'DangBaoTri', 'DungDoSuCo', 'NgungSuDung'].map(s => `<option value="${s}" ${existing?.trangThaiVanHanh === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="field full"><label for="tb-cd">Công dụng &amp; mô tả *</label><textarea id="tb-cd" name="congDungMoTa" required>${esc(detail?.congDungMoTa || '')}</textarea></div>
        <div class="field full"><label for="tb-at">Lưu ý an toàn vận hành</label><textarea id="tb-at" name="luuYAnToan">${esc(detail?.luuYAnToan || '')}</textarea></div>
        <div class="field full"><button type="submit" class="btn btn-primary">${isEdit ? 'Lưu thay đổi' : 'Tạo thiết bị'}</button></div>
      </form>
    `, (body) => {
      body.querySelector('#tb-upsert-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const payload = {
          thietBiId: f.thietBiId.value.trim(),
          tenThietBi: f.tenThietBi.value.trim(),
          thietBiChaId: f.thietBiChaId.value || null,
          nhomThietBiId: f.nhomThietBiId.value,
          viTriLapDatId: f.viTriLapDatId.value,
          boPhanQuanLyId: f.boPhanQuanLyId.value,
          model: f.model.value.trim(),
          serial: f.serial.value.trim(),
          nhaSanXuat: f.nhaSanXuat.value.trim(),
          ngayDuaVaoSuDung: f.ngayDuaVaoSuDung.value,
          chuKyBaoTriKhuyenNghiNgay: Number(f.chuKyBaoTriKhuyenNghiNgay.value),
          congDungMoTa: f.congDungMoTa.value.trim(),
          luuYAnToan: f.luuYAnToan.value.trim() || null,
          trangThaiVanHanh: f.trangThaiVanHanh.value
        };
        const r = isEdit
          ? await api.put(`/api/thietbi/${encodeURIComponent(existing.thietBiId)}`, payload)
          : await api.post('/api/thietbi', payload);
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await loadTree();
      });
    });
  }

  function openStatusModal(id, currentStatus) {
    openModal(`Cập nhật Trạng thái — ${id}`, `
      <form id="tb-st-form" class="form-grid">
        <div class="field full">
          <label for="st-val">Trạng thái vận hành mới</label>
          <select id="st-val" name="trangThaiVanHanh">
            ${['DangHoatDong', 'DuPhong', 'DangBaoTri', 'DungDoSuCo', 'NgungSuDung'].map(s => `<option value="${s}" ${s === currentStatus ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="field full"><button type="submit" class="btn btn-primary">Cập nhật trạng thái</button></div>
      </form>
    `, (body) => {
      body.querySelector('#tb-st-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await api.put(`/api/thietbi/${encodeURIComponent(id)}/trang-thai`, { trangThaiVanHanh: e.target.trangThaiVanHanh.value });
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await loadTree();
      });
    }, { width: '440px' });
  }

  function openMediaModal(id) {
    openModal(`Đính kèm Ảnh &amp; Tài liệu PDF — ${id}`, `
      <div class="grid-2">
        <form id="up-img-form" class="card">
          <h2 class="card-title">3.1.3 Ảnh đại diện máy (.jpg/.png/.webp)</h2>
          <div class="field"><label for="up-img">Chọn ảnh</label><input id="up-img" type="file" name="file" accept=".jpg,.jpeg,.png,.webp" required></div>
          <div style="margin-top:0.75rem;"><button type="submit" class="btn btn-primary">Tải ảnh lên</button></div>
        </form>
        <form id="up-pdf-form" class="card">
          <h2 class="card-title">3.1.3 Tài liệu Hướng dẫn (.pdf)</h2>
          <div class="field"><label for="up-pdf">Chọn PDF</label><input id="up-pdf" type="file" name="file" accept=".pdf" required></div>
          <div style="margin-top:0.75rem;"><button type="submit" class="btn btn-teal">Tải PDF lên</button></div>
        </form>
      </div>
    `, (body) => {
      body.querySelector('#up-img-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.append('file', e.target.file.files[0]);
        const r = await api.upload(`/api/thietbi/${encodeURIComponent(id)}/upload-anh`, fd);
        if (!r?.success) return toast(r?.message || 'Lỗi upload ảnh.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await loadTree();
      });
      body.querySelector('#up-pdf-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.append('file', e.target.file.files[0]);
        const r = await api.upload(`/api/thietbi/${encodeURIComponent(id)}/upload-pdf`, fd);
        if (!r?.success) return toast(r?.message || 'Lỗi upload PDF.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await loadTree();
      });
    });
  }

  document.getElementById('eq-filter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadTree();
  });
  document.getElementById('btn-add-tb')?.addEventListener('click', () => openUpsertDeviceModal(null));
  await loadTree();
}

async function openDeviceCardModal(id, onChanged) {
  const canEditDevice = authState.hasPerm('DEVICE_MANAGE');
  const canEditBom = authState.hasPerm('DEVICE_MANAGE', 'STOCK_PROPOSAL_CREATE');

  const [cardRes, ptRes] = await Promise.all([
    api.get(`/api/thietbi/${encodeURIComponent(id)}/ly-lich`),
    canEditBom ? api.get('/api/phutung') : Promise.resolve({ data: [] })
  ]);

  if (!cardRes?.success || !cardRes.data) {
    toast(cardRes?.message || 'Không tải được lý lịch.', 'err');
    return;
  }

  const d = cardRes.data;
  const t = d.thongTinChung;
  const imgUrl = t.duongDanAnh ? await api.fetchBlobUrl(`/api/thietbi/${encodeURIComponent(id)}/anh`) : null;
  const partsCatalog = ptRes?.data || [];

  openModal(`Sổ Lý lịch Thiết bị (BM-01) — ${t.thietBiId}`, `
    <div class="btn-bar" style="margin-bottom:0.85rem;">
      <button type="button" id="card-exp-pdf" class="btn btn-primary btn-sm">Xuất Lý lịch PDF</button>
      <button type="button" id="card-exp-xlsx" class="btn btn-teal btn-sm">Xuất Lý lịch Excel</button>
      ${t.duongDanTaiLieu ? `<button type="button" id="card-dl-manual" class="btn btn-outline btn-sm">Tải Tài liệu PDF</button>` : ''}
    </div>

    <div class="grid-2">
      <div>
        ${imgUrl ? `<img src="${imgUrl}" alt="Ảnh ${esc(t.tenThietBi)}" class="media-preview">` : '<div class="alert alert-info">Chưa có ảnh thiết bị.</div>'}
      </div>
      <div>
        <dl class="dl-grid">
          <div><dt>Mã TB / Máy cha</dt><dd><code>${esc(t.thietBiId)}</code> (${esc(t.tenThietBiCha || 'Máy chính')})</dd></div>
          <div><dt>Trạng thái</dt><dd>${badge(t.trangThaiVanHanh)}</dd></div>
          <div><dt>Nhóm / Hãng SX</dt><dd>${esc(t.tenNhomThietBi)} | ${esc(t.nhaSanXuat)}</dd></div>
          <div><dt>Model / Serial</dt><dd>${esc(t.model)} / ${esc(t.serial)}</dd></div>
          <div><dt>Tuổi thọ / Chu kỳ KN</dt><dd>${fmtNum(t.tuoiThoNgay)} ngày / ${esc(t.chuKyBaoTriKhuyenNghiNgay)} ngày</dd></div>
          <div><dt>Vị trí / QL</dt><dd>${esc(t.tenViTriLapDat)} / ${esc(t.tenBoPhanQuanLy)}</dd></div>
        </dl>
      </div>
    </div>

    <div class="card" style="margin-top:0.85rem;">
      <p><strong>Công dụng:</strong> ${esc(d.congDungMoTa)}</p>
      <p style="margin-bottom:0;"><strong>Lưu ý an toàn:</strong> ${esc(d.luuYAnToan || '—')}</p>
    </div>

    <div class="card">
      <div class="card-title"><span>3.1.2 Thông số Kỹ thuật (${d.thongSoKyThuat.length})</span></div>
      ${canEditDevice ? `
        <form id="ts-add-form" class="filter-form" style="margin-bottom:0.7rem;">
          <div class="field"><label for="ts-ten">Tên thông số *</label><input id="ts-ten" name="tenThongSo" required></div>
          <div class="field"><label for="ts-gt">Giá trị *</label><input id="ts-gt" name="giaTri" required></div>
          <div class="field"><label for="ts-dv">Đơn vị</label><input id="ts-dv" name="donViDo"></div>
          <button type="submit" class="btn btn-primary btn-sm">+ Thêm TS</button>
        </form>
      ` : ''}
      <div tabindex="0" role="region" aria-label="Thông số thiết bị" class="table-wrapper">
        <table>
          <thead><tr><th>Thông số</th><th>Giá trị</th><th>Đơn vị</th><th>Mô tả</th>${canEditDevice ? '<th>Xóa</th>' : ''}</tr></thead>
          <tbody>
            ${d.thongSoKyThuat.map(s => `
              <tr>
                <td><strong>${esc(s.tenThongSo)}</strong></td><td>${esc(s.giaTri)}</td><td>${esc(s.donViDo || '—')}</td><td>${esc(s.moTa || '—')}</td>
                ${canEditDevice ? `<td><button type="button" class="btn btn-danger btn-sm ts-del" data-id="${s.thongSoId}">Xóa</button></td>` : ''}
              </tr>
            `).join('') || '<tr><td colspan="5">Chưa có thông số.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>3.1.4 Định mức Linh kiện Theo thiết bị (${d.dinhMucLinhKien.length})</span></div>
      ${canEditBom ? `
        <form id="dm-add-form" class="filter-form" style="margin-bottom:0.7rem;">
          <div class="field" style="flex:1;min-width:190px;">
            <label for="dm-pt">Phụ tùng</label>
            <select id="dm-pt" name="phuTungId">
              ${partsCatalog.map(p => `<option value="${esc(p.phuTungId)}">${esc(p.phuTungId)} - ${esc(p.tenPhuTung)} (KD: ${fmtNum(p.tonKhoKhaDung)})</option>`).join('')}
            </select>
          </div>
          <div class="field" style="width:110px;"><label for="dm-sl">Định mức *</label><input id="dm-sl" name="soLuongDinhMuc" type="number" step="0.01" min="0.01" required value="1"></div>
          <div class="field" style="min-width:150px;"><label for="dm-vt">Vị trí lắp</label><input id="dm-vt" name="viTriLapDat"></div>
          <label class="check-inline"><input type="checkbox" name="thayTheDinhKy"> Thay định kỳ</label>
          <button type="submit" class="btn btn-teal btn-sm">+ Lưu định mức</button>
        </form>
      ` : ''}
      <div tabindex="0" role="region" aria-label="Định mức linh kiện" class="table-wrapper">
        <table>
          <thead><tr><th>Mã PT</th><th>Tên phụ tùng</th><th class="num">Định mức</th><th>Thay định kỳ</th><th>Vị trí lắp</th><th class="num">Tồn khả dụng</th>${canEditBom ? '<th>Xóa</th>' : ''}</tr></thead>
          <tbody>
            ${d.dinhMucLinhKien.map(dm => `
              <tr>
                <td><code>${esc(dm.phuTungId)}</code></td><td>${esc(dm.tenPhuTung)}</td>
                <td class="num">${fmtNum(dm.soLuongDinhMuc)} ${esc(dm.donViTinh)}</td>
                <td>${dm.thayTheDinhKy ? '<span class="badge badge-info">Có</span>' : 'Không'}</td>
                <td>${esc(dm.viTriLapDat || '—')}</td>
                <td class="num">${fmtNum(dm.tonKhoKhaDung)}</td>
                ${canEditBom ? `<td><button type="button" class="btn btn-danger btn-sm dm-del" data-id="${dm.dinhMucId}">Xóa</button></td>` : ''}
              </tr>
            `).join('') || '<tr><td colspan="7">Chưa thiết lập định mức.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card" style="margin-bottom:0;">
      <h2 class="card-title">3.2.2 Lịch sử Bảo trì, Sửa chữa &amp; Phụ tùng đã thay (${d.lichSuBaoTri.length})</h2>
      <div tabindex="0" role="region" aria-label="Lịch sử bảo trì thiết bị" class="table-wrapper">
        <table>
          <thead><tr><th>Mã lệnh</th><th>Loại</th><th>Hoàn thành</th><th>Nội dung &amp; Biện pháp</th><th>Phụ tùng đã thay</th><th>Nghiệm thu</th></tr></thead>
          <tbody>
            ${d.lichSuBaoTri.map(ls => `
              <tr>
                <td><code>${esc(ls.lenhBaoTriId)}</code></td>
                <td>${esc(ls.loaiLenh)}</td>
                <td>${fmtDateTime(ls.thoiDiemThucTeKetThuc)}</td>
                <td><strong>${esc(ls.noiDungCongViec)}</strong>${ls.bienPhapKhacPhuc ? `<div class="hint">${esc(ls.bienPhapKhacPhuc)}</div>` : ''}</td>
                <td>${ls.phuTungDaThay?.length ? ls.phuTungDaThay.map(x => `<span class="badge badge-info">${esc(x)}</span>`).join(' ') : '—'}</td>
                <td>${esc(ls.tinhTrangSauBaoTri || '—')}</td>
              </tr>
            `).join('') || '<tr><td colspan="6">Chưa có lệnh bảo trì đã đóng.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `, (body) => {
    body.querySelector('#card-exp-pdf')?.addEventListener('click', () => api.download(`/api/thietbi/${encodeURIComponent(id)}/ly-lich/export?format=pdf`, `LyLich_${id}.pdf`));
    body.querySelector('#card-exp-xlsx')?.addEventListener('click', () => api.download(`/api/thietbi/${encodeURIComponent(id)}/ly-lich/export?format=excel`, `LyLich_${id}.xlsx`));
    body.querySelector('#card-dl-manual')?.addEventListener('click', () => api.download(`/api/thietbi/${encodeURIComponent(id)}/tai-lieu`, `${id}_Manual.pdf`));

    body.querySelector('#ts-add-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const r = await api.post(`/api/thietbi/${encodeURIComponent(id)}/thongso`, {
        tenThongSo: f.tenThongSo.value.trim(),
        giaTri: f.giaTri.value.trim(),
        donViDo: f.donViDo.value.trim() || null
      });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await openDeviceCardModal(id, onChanged);
    });

    body.querySelectorAll('.ts-del').forEach(b => b.addEventListener('click', async () => {
      const r = await api.del(`/api/thietbi/thongso/${b.dataset.id}`);
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await openDeviceCardModal(id, onChanged);
    }));

    body.querySelector('#dm-add-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const r = await api.post('/api/dinhmuc', {
        thietBiId: id,
        phuTungId: f.phuTungId.value,
        soLuongDinhMuc: Number(f.soLuongDinhMuc.value),
        thayTheDinhKy: f.thayTheDinhKy.checked,
        viTriLapDat: f.viTriLapDat.value.trim() || null
      });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await openDeviceCardModal(id, onChanged);
    });

    body.querySelectorAll('.dm-del').forEach(b => b.addEventListener('click', async () => {
      const r = await api.del(`/api/dinhmuc/${b.dataset.id}`);
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await openDeviceCardModal(id, onChanged);
    }));
  });
}
