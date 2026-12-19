import { api, authState, badge, closeModal, esc, fmtDate, fmtDateTime, fmtNum, openModal, toast, toLocalInputValue } from '../api.js';

export async function renderMaintenanceModule(main) {
  const tabs = [
    { id: 'yeucau', label: '4.1 Yêu cầu Sự cố (BM-02)' },
    { id: 'lenh', label: '4.3–4.4 Lệnh Bảo trì & Thực hiện' },
    { id: 'kehoach', label: '4.2 Kế hoạch PM & Lịch Dự kiến' }
  ];
  let active = authState.hasPerm('WO_EXECUTE') && !authState.hasPerm('REQUEST_CREATE') ? 'lenh' : 'yeucau';

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>4.0 Quản lý Vận hành Bảo trì</h1>
        <p class="page-subtitle">Điều phối vòng đời sửa chữa đột xuất (CM) và bảo trì phòng ngừa định kỳ (PM) từ báo hỏng đến nghiệm thu đóng lệnh.</p>
      </div>
    </div>
    <div class="tab-bar" role="tablist">
      ${tabs.map(t => `<button type="button" role="tab" class="tab-btn" data-tab="${t.id}" aria-selected="${t.id === active}">${esc(t.label)}</button>`).join('')}
    </div>
    <div id="mnt-host"></div>
  `;

  async function switchTab(id) {
    active = id;
    main.querySelectorAll('.tab-btn').forEach(b => {
      const ok = b.dataset.tab === id;
      b.classList.toggle('active', ok);
      b.setAttribute('aria-selected', String(ok));
    });
    const host = document.getElementById('mnt-host');
    if (id === 'yeucau') await renderYeuCauTab(host, () => switchTab('lenh'));
    else if (id === 'kehoach') await renderKeHoachTab(host);
    else await renderLenhTab(host);
  }

  main.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  await switchTab(active);
}

async function renderYeuCauTab(host, onGoOrders) {
  const canCreate = authState.hasPerm('REQUEST_CREATE', 'REQUEST_APPROVE');
  const canApprove = authState.hasPerm('REQUEST_APPROVE');
  const canMakeWo = authState.hasPerm('WO_CREATE_DISPATCH');
  const meId = authState.user?.nhanVienId;

  const [ycRes, tbRes, slaRes, mlRes] = await Promise.all([
    api.get('/api/yeucau'),
    api.get('/api/thietbi'),
    api.get('/api/mucuutien'),
    api.get('/api/maloi')
  ]);
  const list = ycRes?.data || [];
  const devices = (tbRes?.data || []).filter(t => t.trangThaiVanHanh !== 'NgungSuDung');
  const slas = slaRes?.data || [];
  const maLois = mlRes?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>4.1 Tiếp nhận Yêu cầu Báo hỏng Sự cố (${list.length})</span>
        ${canCreate ? `<button type="button" id="btn-new-yc" class="btn btn-primary btn-sm">+ Lập Phiếu báo hỏng (BM-02)</button>` : ''}
      </div>
      <div tabindex="0" role="region" aria-label="Bảng yêu cầu bảo trì" class="table-wrapper">
        <table>
          <thead><tr><th>Mã YC</th><th>Thiết bị</th><th>Triệu chứng &amp; Người báo</th><th>Ưu tiên / SLA</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map(y => `
              <tr>
                <td><code>${esc(y.yeuCauId)}</code>${y.mayDangDung ? '<div><span class="badge badge-danger">DỪNG MÁY</span></div>' : ''}</td>
                <td><strong>${esc(y.tenThietBi)}</strong><div class="hint">${esc(y.thietBiId)}</div></td>
                <td>${esc(y.moTaTrieuChung)}<div class="hint">Báo bởi: ${esc(y.tenNguoiBao)} (${fmtDateTime(y.thoiDiemGui)})</div></td>
                <td>
                  <span class="badge badge-info">${esc(y.tenMucUuTienChinhThuc || y.tenMucUuTienDeXuat)}</span>
                  <div class="hint">Hạn: ${fmtDateTime(y.hanPhanHoi)} ${y.isQuaHanPhanHoi ? '<span class="badge badge-danger">QUÁ HẠN</span>' : ''}</div>
                </td>
                <td>${badge(y.trangThaiYeuCau)}${y.maLoiId ? `<div class="hint">Lỗi: ${esc(y.maLoiId)} (${esc(y.huongXuLy || '')})</div>` : ''}</td>
                <td>
                  <div class="btn-bar">
                    ${y.duongDanAnhSuCo ? `<button type="button" class="btn btn-outline btn-sm yc-img" data-id="${esc(y.yeuCauId)}">Xem ảnh</button>` : ''}
                    ${canApprove && y.trangThaiYeuCau === 'ChoTiepNhan' ? `<button type="button" class="btn btn-teal btn-sm yc-app" data-id="${esc(y.yeuCauId)}">Duyệt / Từ chối</button>` : ''}
                    ${canMakeWo && y.trangThaiYeuCau === 'DaPheDuyet' ? `<button type="button" class="btn btn-primary btn-sm yc-wo" data-id="${esc(y.yeuCauId)}">Tạo Lệnh</button>` : ''}
                    ${(y.nguoiBaoId === meId || canApprove) && y.trangThaiYeuCau === 'ChoTiepNhan' ? `<button type="button" class="btn btn-danger btn-sm yc-cancel" data-id="${esc(y.yeuCauId)}">Hủy</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6">Chưa có yêu cầu báo hỏng.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  host.querySelector('#btn-new-yc')?.addEventListener('click', () => {
    openModal('Lập Yêu cầu Báo hỏng Thiết bị (4.1.1)', `
      <form id="yc-create-form" class="form-grid">
        <div class="field full">
          <label for="yc-tb">Thiết bị gặp sự cố *</label>
          <select id="yc-tb" name="thietBiId" required>
            ${devices.map(d => `<option value="${esc(d.thietBiId)}">${esc(d.thietBiId)} - ${esc(d.tenThietBi)} (${esc(d.trangThaiVanHanh)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="yc-uu">Mức ưu tiên đề xuất *</label>
          <select id="yc-uu" name="mucUuTienDeXuatId">
            ${slas.map(s => `<option value="${s.mucUuTienId}">${esc(s.tenMucUuTien)} (SLA: ${s.thoiHanPhanHoiPhut}p)</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="yc-anh">Chụp / chọn ảnh hiện trường</label>
          <input id="yc-anh" type="file" name="anh" accept=".jpg,.jpeg,.png,.webp" capture="environment">
        </div>
        <div class="field full">
          <label class="check-inline"><input type="checkbox" name="mayDangDung"> Máy đang phải dừng khẩn cấp</label>
        </div>
        <div class="field full">
          <label for="yc-mt">Mô tả triệu chứng sự cố *</label>
          <textarea id="yc-mt" name="moTaTrieuChung" required placeholder="Mô tả tiếng kêu lạ, nhiệt độ tăng, rò rỉ dầu..."></textarea>
        </div>
        <div class="field full"><button type="submit" class="btn btn-primary">Gửi Yêu cầu Báo hỏng</button></div>
      </form>
    `, (body) => {
      body.querySelector('#yc-create-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        let photoPath = null;
        if (f.anh.files?.length) {
          const fd = new FormData();
          fd.append('file', f.anh.files[0]);
          const up = await api.upload('/api/yeucau/upload-anh', fd);
          if (!up?.success) return toast(up?.message || 'Lỗi upload ảnh.', 'err');
          photoPath = up.data;
        }
        const r = await api.post('/api/yeucau', {
          thietBiId: f.thietBiId.value,
          moTaTrieuChung: f.moTaTrieuChung.value.trim(),
          duongDanAnhSuCo: photoPath,
          mayDangDung: f.mayDangDung.checked,
          mucUuTienDeXuatId: Number(f.mucUuTienDeXuatId.value)
        });
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await renderYeuCauTab(host, onGoOrders);
      });
    }, { width: '640px' });
  });

  host.querySelectorAll('.yc-img').forEach(b => b.addEventListener('click', async () => {
    const url = await api.fetchBlobUrl(`/api/yeucau/${encodeURIComponent(b.dataset.id)}/anh`);
    if (!url) return toast('Không tìm thấy tệp ảnh sự cố.', 'err');
    openModal(`Ảnh hiện trường Sự cố — ${b.dataset.id}`, `<img src="${url}" alt="Ảnh sự cố ${esc(b.dataset.id)}" class="media-preview">`);
  }));

  host.querySelectorAll('.yc-app').forEach(b => b.addEventListener('click', () => {
    const yc = list.find(x => x.yeuCauId === b.dataset.id);
    openModal(`4.1.2 Đánh giá &amp; Duyệt Yêu cầu — ${yc.yeuCauId}`, `
      <form id="yc-app-form" class="form-grid">
        <div class="field full">
          <label for="ya-ok">Quyết định *</label>
          <select id="ya-ok" name="laPheDuyet">
            <option value="true">Phê duyệt yêu cầu</option>
            <option value="false">Từ chối yêu cầu</option>
          </select>
        </div>
        <div class="field">
          <label for="ya-ml">Mã lỗi sơ bộ (khi duyệt)</label>
          <select id="ya-ml" name="maLoiId">${maLois.map(m => `<option value="${esc(m.maLoiId)}">${esc(m.maLoiId)} - ${esc(m.tenLoaiSuCo)}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="ya-uu">Mức ưu tiên chính thức</label>
          <select id="ya-uu" name="mucUuTienChinhThucId">${slas.map(s => `<option value="${s.mucUuTienId}" ${s.mucUuTienId === yc.mucUuTienDeXuatId ? 'selected' : ''}>${esc(s.tenMucUuTien)}</option>`).join('')}</select>
        </div>
        <div class="field full">
          <label for="ya-hx">Hướng xử lý</label>
          <select id="ya-hx" name="huongXuLy">
            <option value="SuaChuaKhanCap">SuaChuaKhanCap (Sửa khẩn cấp)</option>
            <option value="SuaChuaTheoKeHoach">SuaChuaTheoKeHoach (Lên lịch)</option>
          </select>
        </div>
        <div class="field full"><label for="ya-nd">Nhận định sơ bộ / Lý do từ chối</label><textarea id="ya-nd" name="note"></textarea></div>
        <div class="field full"><button type="submit" class="btn btn-teal">Xác nhận kết quả</button></div>
      </form>
    `, (body) => {
      body.querySelector('#yc-app-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const ok = f.laPheDuyet.value === 'true';
        const r = await api.put(`/api/yeucau/${encodeURIComponent(yc.yeuCauId)}/duyet`, ok ? {
          laPheDuyet: true,
          maLoiId: f.maLoiId.value,
          mucUuTienChinhThucId: Number(f.mucUuTienChinhThucId.value),
          huongXuLy: f.huongXuLy.value,
          nhanDinhNguyenNhanSoBo: f.note.value.trim() || null
        } : {
          laPheDuyet: false,
          lyDoTuChoi: f.note.value.trim()
        });
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await renderYeuCauTab(host, onGoOrders);
      });
    }, { width: '580px' });
  }));

  host.querySelectorAll('.yc-wo').forEach(b => b.addEventListener('click', () => {
    const yc = list.find(x => x.yeuCauId === b.dataset.id);
    const start = new Date();
    const end = new Date(start.getTime() + 2 * 3600 * 1000);
    openModal(`4.3.1 Phát Lệnh Sửa chữa từ ${yc.yeuCauId}`, `
      <form id="yc-wo-form" class="form-grid">
        <div class="field full"><label for="yw-nd">Nội dung công việc *</label><textarea id="yw-nd" name="noiDungCongViec" required>Xử lý sự cố ${esc(yc.tenThietBi)}: ${esc(yc.moTaTrieuChung)}</textarea></div>
        <div class="field"><label for="yw-bd">Dự kiến bắt đầu *</label><input id="yw-bd" name="thoiGianDuKienBatDau" type="datetime-local" required value="${toLocalInputValue(start)}"></div>
        <div class="field"><label for="yw-kt">Dự kiến kết thúc *</label><input id="yw-kt" name="thoiGianDuKienKetThuc" type="datetime-local" required value="${toLocalInputValue(end)}"></div>
        <div class="field full"><button type="submit" class="btn btn-primary">Khởi tạo Lệnh Bảo trì</button></div>
      </form>
    `, (body) => {
      body.querySelector('#yc-wo-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const r = await api.post('/api/lenh/tu-yeu-cau', {
          yeuCauId: yc.yeuCauId,
          noiDungCongViec: f.noiDungCongViec.value.trim(),
          thoiGianDuKienBatDau: f.thoiGianDuKienBatDau.value,
          thoiGianDuKienKetThuc: f.thoiGianDuKienKetThuc.value
        });
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(`Đã tạo lệnh ${r.data.lenhBaoTriId}`, 'ok');
        closeModal();
        onGoOrders();
      });
    }, { width: '580px' });
  }));

  host.querySelectorAll('.yc-cancel').forEach(b => b.addEventListener('click', async () => {
    const r = await api.put(`/api/yeucau/${encodeURIComponent(b.dataset.id)}/huy`, {});
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.message, 'ok');
    await renderYeuCauTab(host, onGoOrders);
  }));
}

async function renderKeHoachTab(host) {
  const canPlan = authState.hasPerm('CHECKLIST_MANAGE', 'WO_CREATE_DISPATCH');
  const canSync = authState.hasPerm('WO_CREATE_DISPATCH', 'CHECKLIST_MANAGE', 'KPI_MONITOR');
  const [khRes, tbRes, ckRes, fcRes] = await Promise.all([
    api.get('/api/kehoach'),
    api.get('/api/thietbi'),
    api.get('/api/mauchecklist'),
    api.get('/api/kehoach/du-kien')
  ]);
  const plans = khRes?.data || [];
  const devices = (tbRes?.data || []).filter(t => t.trangThaiVanHanh !== 'NgungSuDung');
  const templates = (ckRes?.data || []).filter(c => c.trangThaiHieuLuc === 'DangApDung');
  const forecast = fcRes?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>4.2 Kế hoạch Bảo trì Phòng ngừa Định kỳ (${plans.length})</span>
        <div class="btn-bar">
          ${canSync ? `<button type="button" id="btn-sync-pm" class="btn btn-teal btn-sm">Đồng bộ Tự động sinh Lệnh PM</button>` : ''}
          ${canPlan ? `<button type="button" id="btn-add-kh" class="btn btn-primary btn-sm">+ Tạo Kế hoạch PM</button>` : ''}
        </div>
      </div>
      <div tabindex="0" role="region" aria-label="Bảng kế hoạch PM" class="table-wrapper">
        <table>
          <thead><tr><th>Mã KH</th><th>Tên kế hoạch &amp; Máy</th><th>Chu kỳ</th><th>Đến hạn tiếp theo</th><th>Hạn</th><th>Trạng thái</th></tr></thead>
          <tbody>
            ${plans.map(k => `
              <tr>
                <td><code>${esc(k.keHoachId)}</code></td>
                <td><strong>${esc(k.tenKeHoach)}</strong><div class="hint">${esc(k.tenThietBi)} | Mẫu: ${esc(k.mauChecklistId)}</div></td>
                <td>${esc(k.giaTriChuKy)} ${esc(k.donViChuKy)}</td>
                <td>${fmtDate(k.ngayDenHanTiepTheo)}${k.lenhDangMoId ? `<div class="hint">Lệnh mở: <code>${esc(k.lenhDangMoId)}</code></div>` : ''}</td>
                <td>${esc(k.trangThaiHan)}</td>
                <td>${badge(k.trangThaiKeHoach)}</td>
              </tr>
            `).join('') || '<tr><td colspan="6">Chưa có kế hoạch bảo trì.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">Lịch Bảo trì Định kỳ Dự kiến trong tháng (${forecast.length})</h2>
      <div tabindex="0" role="region" aria-label="Dự báo lịch PM" class="table-wrapper">
        <table>
          <thead><tr><th>Ngày dự kiến</th><th>Giờ BĐ</th><th>Thiết bị</th><th>Kế hoạch</th><th>Trạng thái dự kiến</th></tr></thead>
          <tbody>
            ${forecast.map(f => `
              <tr>
                <td><strong>${fmtDate(f.ngayDuKien)}</strong></td>
                <td>${esc(f.gioBatDauDuKien)}</td>
                <td>${esc(f.tenThietBi)}</td>
                <td>${esc(f.tenKeHoach)}</td>
                <td>${esc(f.trangThaiDuKien)}</td>
              </tr>
            `).join('') || '<tr><td colspan="5">Không có kỳ bảo trì dự kiến.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  host.querySelector('#btn-sync-pm')?.addEventListener('click', async () => {
    const r = await api.post('/api/kehoach/sync-work-orders', {});
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.message, 'ok');
    await renderKeHoachTab(host);
  });

  host.querySelector('#btn-add-kh')?.addEventListener('click', () => {
    openModal('Tạo Kế hoạch Bảo trì Phòng ngừa (4.2.1)', `
      <form id="kh-form" class="form-grid">
        <div class="field"><label for="kh-id">Mã kế hoạch *</label><input id="kh-id" name="keHoachId" required placeholder="KH-CNC-THANG"></div>
        <div class="field"><label for="kh-ten">Tên kế hoạch *</label><input id="kh-ten" name="tenKeHoach" required></div>
        <div class="field"><label for="kh-tb">Thiết bị *</label><select id="kh-tb" name="thietBiId">${devices.map(d => `<option value="${esc(d.thietBiId)}">${esc(d.thietBiId)} - ${esc(d.tenThietBi)} (${esc(d.nhomThietBiId)})</option>`).join('')}</select></div>
        <div class="field"><label for="kh-ck">Mẫu Checklist khớp nhóm *</label><select id="kh-ck" name="mauChecklistId">${templates.map(c => `<option value="${esc(c.mauChecklistId)}">${esc(c.mauChecklistId)} - ${esc(c.tenMau)} (${esc(c.nhomThietBiId)})</option>`).join('')}</select></div>
        <div class="field"><label for="kh-dv">Đơn vị chu kỳ</label><select id="kh-dv" name="donViChuKy">${['Ngay', 'Tuan', 'Thang', 'Quy', 'Nam'].map(u => `<option value="${u}">${u}</option>`).join('')}</select></div>
        <div class="field"><label for="kh-gt">Giá trị chu kỳ *</label><input id="kh-gt" name="giaTriChuKy" type="number" min="1" value="1" required></div>
        <div class="field"><label for="kh-sn">Sinh lệnh trước (ngày)</label><input id="kh-sn" name="soNgaySinhLenhTruoc" type="number" min="0" value="3"></div>
        <div class="field"><label for="kh-ng">Ngày bắt đầu áp dụng *</label><input id="kh-ng" name="ngayBatDauApDung" type="date" required value="${new Date().toISOString().slice(0, 10)}"></div>
        <div class="field full"><button type="submit" class="btn btn-primary">Lưu Kế hoạch PM</button></div>
      </form>
    `, (body) => {
      body.querySelector('#kh-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const r = await api.post('/api/kehoach', {
          keHoachId: f.keHoachId.value.trim(),
          tenKeHoach: f.tenKeHoach.value.trim(),
          thietBiId: f.thietBiId.value,
          mauChecklistId: f.mauChecklistId.value,
          donViChuKy: f.donViChuKy.value,
          giaTriChuKy: Number(f.giaTriChuKy.value),
          soNgaySinhLenhTruoc: Number(f.soNgaySinhLenhTruoc.value || 3),
          thoiGianDuKienPhut: 60,
          ngayBatDauApDung: f.ngayBatDauApDung.value,
          trangThaiKeHoach: 'DangApDung'
        });
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.warnings?.length ? r.warnings.join(' | ') : r.message, 'ok');
        closeModal();
        await renderKeHoachTab(host);
      });
    }, { width: '680px' });
  });
}

async function renderLenhTab(host) {
  const meId = authState.user?.nhanVienId;
  const isTech = authState.hasPerm('WO_EXECUTE') && !authState.hasPerm('WO_CREATE_DISPATCH');

  host.innerHTML = `
    <section class="card">
      <search>
        <form id="wo-filter-form" class="filter-form">
          <div class="field" style="min-width:165px;">
            <label for="wo-loai">Loại lệnh</label>
            <select id="wo-loai" name="loaiLenh">
              <option value="">Tất cả loại</option>
              <option value="BaoTriSuCo">Bảo trì sự cố</option>
              <option value="BaoTriPhongNgua">Bảo trì phòng ngừa</option>
            </select>
          </div>
          <div class="field" style="min-width:170px;">
            <label for="wo-tt">Trạng thái</label>
            <select id="wo-tt" name="trangThai">
              <option value="">Tất cả trạng thái</option>
              ${['MoiTao', 'DaPhanCong', 'DangThucHien', 'TamDung', 'DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].map(s => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
          <label class="check-inline">
            <input type="checkbox" id="wo-mine" name="onlyMine" ${isTech ? 'checked' : ''}>
            Chỉ lệnh phân công cho tôi
          </label>
          <button type="submit" class="btn btn-primary">Lọc lệnh</button>
        </form>
      </search>
    </section>

    <section class="card">
      <div id="wo-table-host">Đang tải lệnh bảo trì...</div>
    </section>
  `;

  async function loadWos() {
    const f = document.getElementById('wo-filter-form');
    const qs = new URLSearchParams();
    if (f.loaiLenh.value) qs.set('loaiLenh', f.loaiLenh.value);
    if (f.trangThai.value) qs.set('trangThai', f.trangThai.value);
    if (f.onlyMine.checked && meId) qs.set('ktvId', meId);

    const res = await api.get(`/api/lenh?${qs.toString()}`);
    const tblHost = document.getElementById('wo-table-host');
    const list = res?.data || [];

    tblHost.innerHTML = `
      <div tabindex="0" role="region" aria-label="Danh sách lệnh bảo trì" class="table-wrapper">
        <table>
          <thead><tr><th>Mã lệnh</th><th>Thiết bị &amp; Nội dung</th><th>Loại &amp; Ưu tiên</th><th>Dự kiến</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map(w => `
              <tr>
                <td><code>${esc(w.lenhBaoTriId)}</code>${w.isTreHan ? '<div><span class="badge badge-danger">TRỄ HẠN</span></div>' : ''}</td>
                <td><strong>${esc(w.tenThietBi)}</strong><div class="hint">${esc(w.noiDungCongViec)}</div></td>
                <td>${esc(w.loaiLenh)}<div class="hint">${esc(w.tenMucUuTien)}</div></td>
                <td style="white-space:nowrap;">${fmtDateTime(w.thoiGianDuKienBatDau)}<div class="hint">→ ${fmtDateTime(w.thoiGianDuKienKetThuc)}</div></td>
                <td>${badge(w.trangThaiLenh)}</td>
                <td><button type="button" class="btn btn-primary btn-sm wo-detail-btn" data-id="${esc(w.lenhBaoTriId)}">Chi tiết &amp; Thực hiện</button></td>
              </tr>
            `).join('') || '<tr><td colspan="6">Không có lệnh bảo trì phù hợp.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    tblHost.querySelectorAll('.wo-detail-btn').forEach(b => {
      b.addEventListener('click', () => openWorkOrderDetailModal(b.dataset.id, loadWos));
    });
  }

  document.getElementById('wo-filter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadWos();
  });
  await loadWos();
}

async function openWorkOrderDetailModal(woId, onRefresh) {
  const canDispatch = authState.hasPerm('WO_CREATE_DISPATCH');
  const canExecute = authState.hasPerm('WO_EXECUTE', 'WO_CREATE_DISPATCH');
  const canChecklist = authState.hasPerm('CHECKLIST_RECORD', 'WO_EXECUTE');
  const canIncident = authState.hasPerm('INCIDENT_REPORT_CREATE', 'WO_EXECUTE');
  const canAccept = authState.hasPerm('WO_ACCEPTANCE_SIGN', 'WO_CREATE_DISPATCH');
  const canPlanStock = authState.hasPerm('STOCK_PROPOSAL_CREATE', 'WO_CREATE_DISPATCH');
  const canDeclareStock = authState.hasPerm('MATERIAL_DECLARE', 'WO_EXECUTE');

  const [detailRes, ktvRes, nvRes, ptRes, mlRes] = await Promise.all([
    api.get(`/api/lenh/${encodeURIComponent(woId)}`),
    canDispatch ? api.get('/api/lenh/ho-so-ktv') : Promise.resolve({ data: [] }),
    canAccept ? api.get('/api/nhanvien') : Promise.resolve({ data: [] }),
    canPlanStock ? api.get('/api/phutung') : Promise.resolve({ data: [] }),
    canIncident ? api.get('/api/maloi') : Promise.resolve({ data: [] })
  ]);

  if (!detailRes?.success || !detailRes.data) {
    toast(detailRes?.message || 'Không tải được lệnh.', 'err');
    return;
  }

  const w = detailRes.data;
  const ktvs = ktvRes?.data || [];
  const staff = nvRes?.data || [];
  const parts = ptRes?.data || [];
  const maLois = mlRes?.data || [];

  // Tải mẫu hạng mục checklist nếu là BaoTriPhongNgua
  let checklistItems = [];
  if (w.loaiLenh === 'BaoTriPhongNgua' && w.keHoachId) {
    const khList = (await api.get(`/api/kehoach?thietBiId=${encodeURIComponent(w.thietBiId)}`))?.data || [];
    const kh = khList.find(k => k.keHoachId === w.keHoachId);
    if (kh?.mauChecklistId) {
      checklistItems = (await api.get(`/api/mauchecklist/${encodeURIComponent(kh.mauChecklistId)}`))?.data?.hangMuc || [];
    }
  }

  const isLocked = ['DaDong', 'DaHuy'].includes(w.trangThaiLenh);
  const existingCkMap = new Map((w.ketQuaChecklist || []).map(c => [c.hangMucId, c]));

  openModal(`Lệnh Bảo trì ${w.lenhBaoTriId} — ${w.tenThietBi}`, `
    <div class="alert alert-info">
      <strong>Trạng thái:</strong> ${badge(w.trangThaiLenh)} |
      <strong>Loại:</strong> ${esc(w.loaiLenh)} |
      <strong>Dự kiến:</strong> ${fmtDateTime(w.thoiGianDuKienBatDau)} → ${fmtDateTime(w.thoiGianDuKienKetThuc)}
      ${w.thoiDiemThucTeBatDau ? `<br><strong>Thực tế:</strong> ${fmtDateTime(w.thoiDiemThucTeBatDau)} → ${fmtDateTime(w.thoiDiemThucTeKetThuc)}` : ''}
      ${w.lyDoTamDung ? `<br><strong>Ghi chú dừng/hủy:</strong> ${esc(w.lyDoTamDung)}` : ''}
    </div>

    ${!isLocked && canExecute ? `
      <div class="card">
        <h2 class="card-title">4.4.1 Điều khiển Thực hiện Công việc</h2>
        <div class="btn-bar">
          ${['MoiTao', 'DaPhanCong'].includes(w.trangThaiLenh) ? `<button type="button" id="wo-act-start" class="btn btn-teal btn-sm">Bắt đầu làm việc</button>` : ''}
          ${w.trangThaiLenh === 'DangThucHien' ? `<button type="button" id="wo-act-pause" class="btn btn-warn btn-sm">Tạm dừng</button>` : ''}
          ${w.trangThaiLenh === 'TamDung' ? `<button type="button" id="wo-act-resume" class="btn btn-teal btn-sm">Tiếp tục</button>` : ''}
          ${['DangThucHien', 'TamDung'].includes(w.trangThaiLenh) ? `<button type="button" id="wo-act-finish" class="btn btn-primary btn-sm">Kết thúc &amp; Chốt giờ công</button>` : ''}
        </div>
      </div>
    ` : ''}

    <div class="card">
      <h2 class="card-title">4.3.3 Phân công Kỹ thuật viên (${w.phanCong.length})</h2>
      ${canDispatch && !['DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].includes(w.trangThaiLenh) ? `
        <form id="wo-assign-form" class="filter-form" style="margin-bottom:0.7rem;">
          <div class="field" style="min-width:190px;">
            <label for="as-ktv">Kỹ thuật viên</label>
            <select id="as-ktv" name="kyThuatVienId">${ktvs.map(k => `<option value="${esc(k.nhanVienId)}">${esc(k.hoTen)} (${esc(k.caLamViec || '-')})</option>`).join('')}</select>
          </div>
          <div class="field"><label for="as-bd">Từ</label><input id="as-bd" name="khungGioBatDau" type="datetime-local" required value="${toLocalInputValue(new Date(w.thoiGianDuKienBatDau))}"></div>
          <div class="field"><label for="as-kt">Đến</label><input id="as-kt" name="khungGioKetThuc" type="datetime-local" required value="${toLocalInputValue(new Date(w.thoiGianDuKienKetThuc))}"></div>
          <div class="field" style="width:120px;"><label for="as-vt">Vai trò</label><select id="as-vt" name="vaiTroTrongLenh"><option value="ThoChinh">ThoChinh</option><option value="ThoPhu">ThoPhu</option></select></div>
          <label class="check-inline"><input type="checkbox" name="choPhepChenNgang"> Chen ngang khẩn</label>
          <button type="submit" class="btn btn-primary btn-sm">+ Phân công</button>
        </form>
      ` : ''}
      <div tabindex="0" role="region" aria-label="Phân công KTV" class="table-wrapper">
        <table>
          <thead><tr><th>KTV</th><th>Ca</th><th>Khung giờ</th><th>Vai trò</th><th class="num">Giờ công</th><th>Trạng thái</th>${canDispatch && !isLocked ? '<th>Gỡ</th>' : ''}</tr></thead>
          <tbody>
            ${w.phanCong.map(p => `
              <tr>
                <td><strong>${esc(p.tenKyThuatVien)}</strong></td><td>${esc(p.caLamViec || '—')}</td>
                <td>${fmtDateTime(p.khungGioBatDau)} → ${fmtDateTime(p.khungGioKetThuc)}</td>
                <td>${esc(p.vaiTroTrongLenh)}</td><td class="num">${fmtNum(p.soGioCongThucTe)}</td><td>${badge(p.trangThaiPhanCong)}</td>
                ${canDispatch && !isLocked ? `<td>${!['HoanThanh', 'HuyDieuChuyen'].includes(p.trangThaiPhanCong) ? `<button type="button" class="btn btn-danger btn-sm wo-unassign" data-pc="${p.phanCongId}">Gỡ</button>` : '—'}</td>` : ''}
              </tr>
            `).join('') || '<tr><td colspan="7">Chưa phân công KTV.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    ${w.loaiLenh === 'BaoTriPhongNgua' ? `
      <div class="card">
        <h2 class="card-title">4.4.2 Kết quả Kiểm tra Checklist Định kỳ</h2>
        <form id="wo-ck-form">
          <div tabindex="0" role="region" aria-label="Checklist thực hiện" class="table-wrapper">
            <table>
              <thead><tr><th>Bộ phận &amp; Công việc</th><th>Tiêu chuẩn / Ngưỡng [Min,Max]</th><th>Kết quả / Số đo</th><th>Ghi chú</th></tr></thead>
              <tbody>
                ${(checklistItems.length ? checklistItems : w.ketQuaChecklist).map(it => {
                  const rec = existingCkMap.get(it.hangMucId);
                  return `
                    <tr>
                      <td><strong>${esc(it.nhomBoPhan)}</strong><div class="hint">${esc(it.noiDungCongViec)}</div></td>
                      <td>${esc(it.tieuChuanYeuCau || '')} ${it.kieuKetQua === 'NhapSoDo' ? `[${it.giaTriMin ?? '-∞'}, ${it.giaTriMax ?? '+∞'}] ${esc(it.donViDo || '')}` : ''}</td>
                      <td>
                        ${it.kieuKetQua === 'NhapSoDo'
                          ? `<input type="number" step="0.01" class="ck-val" data-hm="${it.hangMucId}" data-kind="num" value="${rec?.giaTriDoThucTe ?? ''}" required>`
                          : `<select class="ck-val" data-hm="${it.hangMucId}" data-kind="bool"><option value="Dat" ${rec?.ketLuan === 'Dat' ? 'selected' : ''}>Đạt</option><option value="KhongDat" ${rec?.ketLuan === 'KhongDat' ? 'selected' : ''}>Không đạt</option></select>`}
                      </td>
                      <td><input class="ck-note" data-hm="${it.hangMucId}" value="${esc(rec?.ghiChu || '')}"></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${canChecklist && !['DaNghiemThu', 'DaDong', 'DaHuy'].includes(w.trangThaiLenh) ? `<div style="margin-top:0.65rem;"><button type="submit" class="btn btn-teal btn-sm">Lưu Kết quả Checklist</button></div>` : ''}
        </form>
      </div>
    ` : `
      <div class="card">
        <h2 class="card-title">4.4.3 Báo cáo Xử lý Sự cố &amp; Downtime</h2>
        <form id="wo-inc-form" class="form-grid">
          <div class="field"><label for="inc-ml">Mã lỗi chính thức *</label><select id="inc-ml" name="maLoiChinhThucId">${maLois.map(m => `<option value="${esc(m.maLoiId)}" ${w.baoCaoSuCo?.maLoiChinhThucId === m.maLoiId ? 'selected' : ''}>${esc(m.maLoiId)} - ${esc(m.tenLoaiSuCo)}</option>`).join('')}</select></div>
          <div class="field"><label for="inc-pct">Mức ảnh hưởng (%)</label><input id="inc-pct" name="mucDoAnhHuongPhanTram" type="number" min="0" max="100" value="${w.baoCaoSuCo?.mucDoAnhHuongPhanTram ?? 100}"></div>
          <div class="field full"><label class="check-inline"><input type="checkbox" name="coDungMay" ${w.baoCaoSuCo?.coDungMay ? 'checked' : ''}> Có dừng máy (nhập thời điểm xảy ra &amp; khôi phục để tính Downtime)</label></div>
          <div class="field"><label for="inc-s">Thời điểm xảy ra</label><input id="inc-s" name="thoiDiemXayRa" type="datetime-local" value="${w.baoCaoSuCo?.thoiDiemXayRa ? toLocalInputValue(new Date(w.baoCaoSuCo.thoiDiemXayRa)) : ''}"></div>
          <div class="field"><label for="inc-e">Thời điểm khôi phục</label><input id="inc-e" name="thoiDiemKhoiPhuc" type="datetime-local" value="${w.baoCaoSuCo?.thoiDiemKhoiPhuc ? toLocalInputValue(new Date(w.baoCaoSuCo.thoiDiemKhoiPhuc)) : ''}"></div>
          <div class="field full"><label for="inc-hh">Mô tả hư hỏng *</label><textarea id="inc-hh" name="moTaHuHong" required>${esc(w.baoCaoSuCo?.moTaHuHong || '')}</textarea></div>
          <div class="field"><label for="inc-nn">Nguyên nhân gốc rễ *</label><textarea id="inc-nn" name="nguyenNhanGocRe" required>${esc(w.baoCaoSuCo?.nguyenNhanGocRe || '')}</textarea></div>
          <div class="field"><label for="inc-bp">Biện pháp khắc phục *</label><textarea id="inc-bp" name="bienPhapKhacPhuc" required>${esc(w.baoCaoSuCo?.bienPhapKhacPhuc || '')}</textarea></div>
          ${canIncident && !['DaNghiemThu', 'DaDong', 'DaHuy'].includes(w.trangThaiLenh) ? `<div class="field full"><button type="submit" class="btn btn-teal btn-sm">Lưu Báo cáo Sự cố</button></div>` : ''}
        </form>
      </div>
    `}

    <div class="card">
      <div class="card-title">
        <span>4.3.4 / 4.4.4 Phiếu Dự trù &amp; Thực dùng Phụ tùng (${w.phieuVatTu.length})</span>
      </div>
      ${canPlanStock && !['DaNghiemThu', 'DaDong', 'DaHuy'].includes(w.trangThaiLenh) ? `
        <form id="wo-part-plan-form" class="filter-form" style="margin-bottom:0.7rem;">
          <div class="field" style="flex:1;min-width:200px;"><label for="wp-pt">Phụ tùng</label><select id="wp-pt" name="phuTungId">${parts.map(p => `<option value="${esc(p.phuTungId)}">${esc(p.tenPhuTung)} (KD: ${fmtNum(p.tonKhoKhaDung)} ${esc(p.donViTinh)})</option>`).join('')}</select></div>
          <div class="field" style="width:120px;"><label for="wp-sl">SL Dự trù *</label><input id="wp-sl" name="soLuongDuTru" type="number" step="0.01" min="0.01" required value="1"></div>
          <button type="submit" class="btn btn-primary btn-sm">+ Lập Phiếu dự trù</button>
        </form>
      ` : ''}
      ${w.phieuVatTu.map(px => `
        <div class="card" style="padding:0.75rem;margin-bottom:0.5rem;">
          <div class="card-title" style="margin-bottom:0.4rem;">
            <span><code>${esc(px.phieuXuatId)}</code> — ${badge(px.trangThaiPhieu)}</span>
            ${canDeclareStock && ['DangDuTru', 'DaKhaiBaoThucDung'].includes(px.trangThaiPhieu) && !isLocked ? `<button type="button" class="btn btn-teal btn-sm px-declare-btn" data-px="${esc(px.phieuXuatId)}">Khai báo thực dùng</button>` : ''}
          </div>
          ${px.chiTiet.map(c => `<div class="hint">${esc(c.tenPhuTung)}: Dự trù ${fmtNum(c.soLuongDuTru)} | Thực dùng ${c.soLuongThucDung ?? 'Chưa KB'} ${esc(c.donViTinh)}</div>`).join('')}
        </div>
      `).join('') || '<p class="hint">Lệnh chưa phát sinh phiếu dự trù vật tư.</p>'}
    </div>

    ${canAccept && w.trangThaiLenh === 'DaHoanThanh' ? `
      <div class="card">
        <h2 class="card-title">4.4.5 Biên bản Nghiệm thu Điện tử (BM-06)</h2>
        <form id="wo-acc-form" class="form-grid">
          <div class="field"><label for="ac-bg">KTV Bàn giao *</label><select id="ac-bg" name="nguoiBanGiaoId">${staff.map(s => `<option value="${esc(s.nhanVienId)}">${esc(s.hoTen)} (${esc(s.nhanVienId)})</option>`).join('')}</select></div>
          <div class="field"><label for="ac-kn">Người dùng Ký nhận *</label><select id="ac-kn" name="nguoiKyNhanId">${staff.map(s => `<option value="${esc(s.nhanVienId)}" ${s.nhanVienId === authState.user?.nhanVienId ? 'selected' : ''}>${esc(s.hoTen)} (${esc(s.nhanVienId)})</option>`).join('')}</select></div>
          <div class="field"><label for="ac-tt">Tình trạng máy</label><select id="ac-tt" name="tinhTrangSauBaoTri"><option value="DatChuan">Đạt chuẩn vận hành</option><option value="CanTheoDoi">Cần theo dõi thêm</option></select></div>
          <div class="field"><label for="ac-nx">Nhận xét</label><input id="ac-nx" name="nhanXetNghiemThu"></div>
          <div class="field full"><button type="submit" class="btn btn-primary">Xác nhận Nghiệm thu Bàn giao</button></div>
        </form>
      </div>
    ` : ''}

    <div class="btn-bar" style="margin-top:0.85rem;">
      ${canDispatch && w.trangThaiLenh === 'DaNghiemThu' ? `<button type="button" id="wo-act-close" class="btn btn-teal">Phê duyệt Đóng Lệnh</button>` : ''}
      ${canDispatch && !['DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].includes(w.trangThaiLenh) ? `<button type="button" id="wo-act-cancel" class="btn btn-danger">Hủy Lệnh</button>` : ''}
    </div>
  `, (body) => {
    const refreshBoth = async () => {
      await openWorkOrderDetailModal(woId, onRefresh);
      if (onRefresh) await onRefresh();
    };

    body.querySelector('#wo-act-start')?.addEventListener('click', async () => {
      const r = await api.put(`/api/lenh/${encodeURIComponent(woId)}/bat-dau`, {});
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-act-pause')?.addEventListener('click', async () => {
      const reason = prompt('Nhập lý do tạm dừng lệnh:');
      if (!reason) return;
      const r = await api.put(`/api/lenh/${encodeURIComponent(woId)}/tam-dung`, { lyDoTamDung: reason });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-act-resume')?.addEventListener('click', async () => {
      const r = await api.put(`/api/lenh/${encodeURIComponent(woId)}/tiep-tuc`, {});
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-act-finish')?.addEventListener('click', async () => {
      const r = await api.put(`/api/lenh/${encodeURIComponent(woId)}/ket-thuc`, { gioCongKtv: [] });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-assign-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const r = await api.post(`/api/lenh/${encodeURIComponent(woId)}/phan-cong`, {
        kyThuatVienId: f.kyThuatVienId.value,
        khungGioBatDau: f.khungGioBatDau.value,
        khungGioKetThuc: f.khungGioKetThuc.value,
        vaiTroTrongLenh: f.vaiTroTrongLenh.value,
        choPhepChenNgang: f.choPhepChenNgang.checked,
        lyDoTamDung: f.choPhepChenNgang.checked ? 'Ưu tiên xử lý sự cố khẩn cấp' : null
      });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelectorAll('.wo-unassign').forEach(b => b.addEventListener('click', async () => {
      const r = await api.del(`/api/lenh/phan-cong/${b.dataset.pc}`);
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    }));

    body.querySelector('#wo-ck-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputs = Array.from(body.querySelectorAll('.ck-val'));
      const payload = inputs.map(inp => {
        const hm = Number(inp.dataset.hm);
        const note = body.querySelector(`.ck-note[data-hm="${hm}"]`)?.value?.trim() || null;
        return inp.dataset.kind === 'num'
          ? { hangMucId: hm, giaTriDoThucTe: Number(inp.value), ghiChu: note }
          : { hangMucId: hm, ketLuan: inp.value, ghiChu: note };
      });
      const r = await api.post(`/api/lenh/${encodeURIComponent(woId)}/checklist-ketqua`, payload);
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.warnings?.length ? r.warnings.join(' | ') : r.message, r.warnings?.length ? 'err' : 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-inc-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const r = await api.post(`/api/lenh/${encodeURIComponent(woId)}/baocao-suco`, {
        maLoiChinhThucId: f.maLoiChinhThucId.value,
        coDungMay: f.coDungMay.checked,
        thoiDiemXayRa: f.coDungMay.checked && f.thoiDiemXayRa.value ? f.thoiDiemXayRa.value : null,
        thoiDiemKhoiPhuc: f.coDungMay.checked && f.thoiDiemKhoiPhuc.value ? f.thoiDiemKhoiPhuc.value : null,
        moTaHuHong: f.moTaHuHong.value.trim(),
        nguyenNhanGocRe: f.nguyenNhanGocRe.value.trim(),
        mucDoAnhHuongPhanTram: Number(f.mucDoAnhHuongPhanTram.value || 100),
        bienPhapKhacPhuc: f.bienPhapKhacPhuc.value.trim()
      });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-part-plan-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const r = await api.post('/api/phieuxuat/du-tru', {
        lenhBaoTriId: woId,
        chiTiet: [{ phuTungId: f.phuTungId.value, soLuongDuTru: Number(f.soLuongDuTru.value) }]
      });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.warnings?.length ? r.warnings.join(' | ') : r.message, 'ok');
      await refreshBoth();
    });

    body.querySelectorAll('.px-declare-btn').forEach(b => b.addEventListener('click', () => {
      const px = w.phieuVatTu.find(x => x.phieuXuatId === b.dataset.px);
      openModal(`4.4.4 Khai báo Thực dùng — ${px.phieuXuatId}`, `
        <form id="px-decl-form">
          ${px.chiTiet.map(c => `
            <div class="card" style="padding:0.65rem;margin-bottom:0.5rem;">
              <strong>${esc(c.tenPhuTung)}</strong> (Dự trù: ${fmtNum(c.soLuongDuTru)} ${esc(c.donViTinh)})
              <div class="form-grid" style="margin-top:0.4rem;">
                <div class="field"><label>Số lượng thực dùng *</label><input type="number" step="0.01" min="0" class="decl-qty" data-pt="${esc(c.phuTungId)}" value="${c.soLuongThucDung ?? c.soLuongDuTru}" required></div>
                <div class="field"><label>Giải trình (bắt buộc nếu vượt dự trù)</label><input class="decl-note" data-pt="${esc(c.phuTungId)}" value="${esc(c.ghiChuGiaiTrinh || '')}"></div>
              </div>
            </div>
          `).join('')}
          <button type="submit" class="btn btn-teal">Xác nhận Khai báo</button>
        </form>
      `, (b2) => {
        b2.querySelector('#px-decl-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const chiTiet = Array.from(b2.querySelectorAll('.decl-qty')).map(q => ({
            phuTungId: q.dataset.pt,
            soLuongThucDung: Number(q.value),
            ghiChuGiaiTrinh: b2.querySelector(`.decl-note[data-pt="${q.dataset.pt}"]`)?.value?.trim() || null
          }));
          const r = await api.put(`/api/phieuxuat/${encodeURIComponent(px.phieuXuatId)}/khai-bao`, { chiTiet });
          if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
          toast(r.message, 'ok');
          closeModal();
          if (onRefresh) await onRefresh();
        });
      }, { width: '580px' });
    }));

    body.querySelector('#wo-acc-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const r = await api.post(`/api/lenh/${encodeURIComponent(woId)}/nghiem-thu`, {
        nguoiBanGiaoId: f.nguoiBanGiaoId.value,
        nguoiKyNhanId: f.nguoiKyNhanId.value,
        tinhTrangSauBaoTri: f.tinhTrangSauBaoTri.value,
        nhanXetNghiemThu: f.nhanXetNghiemThu.value.trim() || null
      });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-act-close')?.addEventListener('click', async () => {
      const r = await api.post(`/api/lenh/${encodeURIComponent(woId)}/dong-lenh`, {});
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });

    body.querySelector('#wo-act-cancel')?.addEventListener('click', async () => {
      const reason = prompt('Nhập lý do hủy lệnh bảo trì:');
      if (reason === null) return;
      const r = await api.put(`/api/lenh/${encodeURIComponent(woId)}/huy`, { lyDoHuy: reason });
      if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
      toast(r.message, 'ok');
      await refreshBoth();
    });
  });
}
