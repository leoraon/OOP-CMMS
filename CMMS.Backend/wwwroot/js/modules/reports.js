import { api, authState, badge, esc, fmtDate, fmtDateTime, fmtNum, toast } from '../api.js';

export async function renderDashboardHome(main) {
  const canDashboard = authState.hasPerm('KPI_MONITOR', 'REPORT_VIEW_ALL', 'REPORT_MAINTENANCE_VIEW', 'WO_CREATE_DISPATCH');
  const u = authState.user || {};

  if (!canDashboard) {
    main.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Xin chào, ${esc(u.hoTen)}</h1>
          <p class="page-subtitle">Vai trò: <strong>${esc(u.tenVaiTro)}</strong> | Đơn vị: ${esc(u.tenDonVi || u.donViId || '—')}</p>
        </div>
      </div>
      <div class="grid-2">
        <section class="card">
          <h2 class="card-title">Lối tắt Tác nghiệp Nhanh</h2>
          <div class="btn-bar">
            <a href="#/maintenance" class="btn btn-primary">Vào Vận hành Bảo trì (4.0)</a>
            <a href="#/equipment" class="btn btn-teal">Tra cứu Hồ sơ Thiết bị (3.0)</a>
            <a href="#/system" class="btn btn-outline">Tải Biểu mẫu BM-01..BM-06 (1.4)</a>
            <a href="#/public" class="btn btn-outline">Xem Cổng Công khai (3.3)</a>
          </div>
        </section>
        <section class="card">
          <h2 class="card-title">Thông tin Tài khoản &amp; Bảo mật</h2>
          <p class="hint">Mọi thao tác sửa đổi dữ liệu từ xa qua Internet hoặc qua LAN đều được ghi vết tự động kèm IP vào Nhật ký hệ thống.</p>
          <a href="#/profile" class="btn btn-outline">Cập nhật hồ sơ &amp; Đổi mật khẩu</a>
        </section>
      </div>
    `;
    return;
  }

  const res = await api.get('/api/dashboard/summary');
  if (!res?.success || !res.data) {
    main.innerHTML = `<div class="alert alert-danger">${esc(res?.message || 'Không tải được Dashboard.')}</div>`;
    return;
  }
  const d = res.data;

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>6.1 Dashboard Giám sát Bảo trì Thời gian thực</h1>
        <p class="page-subtitle">Theo dõi thiết bị, tiến độ bảo trì phòng ngừa, thời gian dừng máy sự cố và 4 danh sách cảnh báo nguy cấp.</p>
      </div>
      <a href="#/reports" class="btn btn-teal">Mở Báo cáo BC1–BC7 &amp; Xuất File</a>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Tổng số thiết bị</div><div class="kpi-value">${fmtNum(d.tongSoThietBi)}</div></div>
      <div class="kpi-card teal"><div class="kpi-label">Đã bảo trì trong tháng</div><div class="kpi-value">${fmtNum(d.soMayDaBaoTriTrongThang)}</div></div>
      <div class="kpi-card orange"><div class="kpi-label">Quá hạn PM</div><div class="kpi-value">${fmtNum(d.soMayQuaHanPM)}</div></div>
      <div class="kpi-card red"><div class="kpi-label">Phụ tùng dưới tối thiểu</div><div class="kpi-value">${fmtNum(d.soPhuTungDuoiToiThieu)} / ${fmtNum(d.tongPhuTung)}</div></div>
      <div class="kpi-card red"><div class="kpi-label">Giờ dừng máy sự cố (tháng)</div><div class="kpi-value">${fmtNum(d.tongGioDungMayTrongThang)} h</div></div>
    </div>

    <section class="card">
      <h2 class="card-title">6.1.1 Cơ cấu Lệnh Bảo trì theo Trạng thái</h2>
      <div class="btn-bar">
        ${d.coCauLenhTheoTrangThai.map(c => `<span class="badge badge-info">${esc(c.trangThai)}: <strong>${c.soLuong}</strong></span>`).join('')}
      </div>
    </section>

    <div class="grid-2">
      <section class="card">
        <h2 class="card-title">Máy Đang Dừng Sự cố (${d.mayDangDungSuCo.length})</h2>
        <div tabindex="0" role="region" aria-label="Máy đang dừng sự cố" class="table-wrapper">
          <table>
            <thead><tr><th>Mã</th><th>Tên máy</th><th>Vị trí</th></tr></thead>
            <tbody>${d.mayDangDungSuCo.map(m => `<tr><td><code>${esc(m.thietBiId)}</code></td><td>${esc(m.tenThietBi)}</td><td>${esc(m.tenViTriLapDat)}</td></tr>`).join('') || '<tr><td colspan="3">Không có máy dừng sự cố.</td></tr>'}</tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">Yêu cầu Quá hạn Phản hồi SLA (${d.yeuCauQuaHanPhanHoi.length})</h2>
        <div tabindex="0" role="region" aria-label="Yêu cầu quá hạn SLA" class="table-wrapper">
          <table>
            <thead><tr><th>Mã YC</th><th>Thiết bị</th><th>Hạn phản hồi</th></tr></thead>
            <tbody>${d.yeuCauQuaHanPhanHoi.map(y => `<tr><td><code>${esc(y.yeuCauId)}</code></td><td>${esc(y.tenThietBi)}</td><td>${fmtDateTime(y.hanPhanHoi)}</td></tr>`).join('') || '<tr><td colspan="3">Không có yêu cầu quá hạn SLA.</td></tr>'}</tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">Kế hoạch PM Quá hạn (${d.keHoachQuaHan.length})</h2>
        <div tabindex="0" role="region" aria-label="Kế hoạch PM quá hạn" class="table-wrapper">
          <table>
            <thead><tr><th>Mã KH</th><th>Thiết bị</th><th>Mốc hạn</th><th>Tình trạng</th></tr></thead>
            <tbody>${d.keHoachQuaHan.map(k => `<tr><td><code>${esc(k.keHoachId)}</code></td><td>${esc(k.tenThietBi)}</td><td>${fmtDate(k.mocHanMoiNhat || k.ngayDenHanTiepTheo)}</td><td>${esc(k.trangThaiHan)}</td></tr>`).join('') || '<tr><td colspan="4">Không có kế hoạch PM quá hạn.</td></tr>'}</tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">Phụ tùng Dưới mức Tối thiểu (${d.phuTungDuoiToiThieu.length})</h2>
        <div tabindex="0" role="region" aria-label="Phụ tùng tồn thấp" class="table-wrapper">
          <table>
            <thead><tr><th>Mã PT</th><th>Tên phụ tùng</th><th class="num">Hiện có</th><th class="num">Tối thiểu</th></tr></thead>
            <tbody>${d.phuTungDuoiToiThieu.map(p => `<tr><td><code>${esc(p.phuTungId)}</code></td><td>${esc(p.tenPhuTung)}</td><td class="num">${fmtNum(p.soLuongTonHienCo)}</td><td class="num">${fmtNum(p.mucTonToiThieu)}</td></tr>`).join('') || '<tr><td colspan="4">Kho đủ tồn an toàn.</td></tr>'}</tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export async function renderReportsModule(main) {
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
  const lastDay = today.toISOString().slice(0, 10);
  let activeCode = 'BC1';

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>6.0 Quản lý Báo cáo &amp; Thống kê (BC1–BC7)</h1>
        <p class="page-subtitle">Truy vấn động chuẩn 3NF và kết xuất biểu mẫu Excel / PDF có quốc hiệu &amp; chữ ký 3 cấp.</p>
      </div>
    </div>

    <section class="card">
      <form id="rep-filter-form" class="filter-form">
        <div class="field"><label for="rp-s">Từ ngày</label><input id="rp-s" type="date" name="tuNgay" value="${firstDay}"></div>
        <div class="field"><label for="rp-e">Đến ngày</label><input id="rp-e" type="date" name="denNgay" value="${lastDay}"></div>
        <button type="submit" class="btn btn-primary">Xem Báo cáo</button>
        <button type="button" id="rp-xlsx" class="btn btn-teal">6.4 Xuất Excel (.xlsx)</button>
        <button type="button" id="rp-pdf" class="btn btn-outline">6.4 Xuất PDF (.pdf)</button>
      </form>
    </section>

    <div class="tab-bar" role="tablist">
      ${['BC1', 'BC2', 'BC3', 'BC4', 'BC5', 'BC6', 'BC7'].map(c => `
        <button type="button" role="tab" class="tab-btn" data-code="${c}" aria-selected="${c === activeCode}">${c}</button>
      `).join('')}
    </div>

    <section class="card" id="rep-host">Đang tải báo cáo...</section>
  `;

  function buildQs() {
    const f = document.getElementById('rep-filter-form');
    return new URLSearchParams({ tuNgay: f.tuNgay.value, denNgay: f.denNgay.value }).toString();
  }

  async function loadReport() {
    main.querySelectorAll('.tab-btn').forEach(b => {
      const ok = b.dataset.code === activeCode;
      b.classList.toggle('active', ok);
      b.setAttribute('aria-selected', String(ok));
    });

    const host = document.getElementById('rep-host');
    const qs = buildQs();
    const res = await api.get(`/api/baocao/${activeCode.toLowerCase()}?${qs}`);
    if (!res?.success) {
      host.innerHTML = `<div class="alert alert-danger">${esc(res?.message || 'Lỗi tải báo cáo.')}</div>`;
      return;
    }

    const d = res.data;
    if (activeCode === 'BC1') {
      host.innerHTML = `
        <h2 class="card-title">BC1 — Báo cáo Tổng hợp Hoạt động Bảo trì</h2>
        <div class="kpi-grid">
          <div class="kpi-card teal"><div class="kpi-label">Tỷ lệ PM đúng hạn</div><div class="kpi-value">${d.tyLePmDungHanPhanTram}%</div></div>
          <div class="kpi-card"><div class="kpi-label">Tổng giờ công KTV</div><div class="kpi-value">${fmtNum(d.tongGioCongKtv)} h</div></div>
          <div class="kpi-card red"><div class="kpi-label">Tổng dừng máy sự cố</div><div class="kpi-value">${fmtNum(d.tongGioDungMaySuCo)} h</div></div>
          <div class="kpi-card"><div class="kpi-label">Phụ tùng xuất dùng</div><div class="kpi-value">${fmtNum(d.tongSoLuongPhuTungXuat)}</div></div>
        </div>
        <p><strong>Thiết bị theo trạng thái:</strong> ${d.thietBiTheoTrangThai.map(x => `${x.trangThai}: ${x.soLuong}`).join(' | ')}</p>
        <p><strong>Lệnh theo trạng thái:</strong> ${d.lenhTheoTrangThai.map(x => `${x.trangThai}: ${x.soLuong}`).join(' | ')}</p>
      `;
    } else if (activeCode === 'BC2') {
      host.innerHTML = `<h2 class="card-title">BC2 — Danh sách &amp; Tình trạng Thiết bị (${d.length})</h2>
        <div tabindex="0" role="region" aria-label="BC2" class="table-wrapper"><table><thead><tr><th>Mã</th><th>Tên thiết bị</th><th>Nhóm</th><th>Vị trí</th><th class="num">Tuổi thọ</th><th>Trạng thái</th></tr></thead>
        <tbody>${d.map(x => `<tr><td><code>${esc(x.thietBiId)}</code></td><td>${esc(x.tenThietBi)}</td><td>${esc(x.tenNhomThietBi)}</td><td>${esc(x.tenViTriLapDat)}</td><td class="num">${fmtNum(x.tuoiThoNgay)} ngày</td><td>${badge(x.trangThaiVanHanh)}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (activeCode === 'BC3') {
      host.innerHTML = `<h2 class="card-title">BC3 — Tiến độ Bảo trì Phòng ngừa (${d.length})</h2>
        <div tabindex="0" role="region" aria-label="BC3" class="table-wrapper"><table><thead><tr><th>Mã KH</th><th>Kế hoạch</th><th>Thiết bị</th><th>Hạn</th><th>Lệnh</th><th>Kết quả</th></tr></thead>
        <tbody>${d.map(x => `<tr><td><code>${esc(x.keHoachId)}</code></td><td>${esc(x.tenKeHoach)}</td><td>${esc(x.tenThietBi)}</td><td>${fmtDate(x.ngayDenHanTiepTheo)}</td><td><code>${esc(x.lenhBaoTriId || '—')}</code></td><td>${esc(x.nhomKetQua)}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (activeCode === 'BC4') {
      host.innerHTML = `<h2 class="card-title">BC4 — Tần suất Sự cố theo Mã lỗi &amp; Downtime (${d.length})</h2>
        <div tabindex="0" role="region" aria-label="BC4" class="table-wrapper"><table><thead><tr><th>Mã lỗi</th><th>Loại sự cố</th><th class="num">Số lần</th><th class="num">Giờ dừng máy</th><th>Nguyên nhân gốc</th></tr></thead>
        <tbody>${d.map(x => `<tr><td><code>${esc(x.maLoiId)}</code></td><td>${esc(x.tenLoaiSuCo)}</td><td class="num">${x.soLanXayRa}</td><td class="num">${fmtNum(x.tongGioDungMay)} h</td><td>${esc((x.danhSachNguyenNhanGoc || []).join(' | '))}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (activeCode === 'BC5') {
      host.innerHTML = `<h2 class="card-title">BC5 — Khối lượng Công việc &amp; Giờ công KTV</h2>
        <div tabindex="0" role="region" aria-label="BC5" class="table-wrapper"><table><thead><tr><th>Mã NV</th><th>Họ tên KTV</th><th>Đơn vị</th><th class="num">Số lệnh</th><th class="num">Tổng giờ công</th></tr></thead>
        <tbody>${d.theoKyThuatVien.map(x => `<tr><td><code>${esc(x.nhanVienId)}</code></td><td>${esc(x.hoTen)}</td><td>${esc(x.tenDonVi)}</td><td class="num">${x.soLenhThamGia}</td><td class="num">${fmtNum(x.tongGioCong)} h</td></tr>`).join('')}</tbody></table></div>`;
    } else if (activeCode === 'BC6') {
      host.innerHTML = `<h2 class="card-title">BC6 — Tồn kho &amp; Cảnh báo Tồn tối thiểu (${d.length})</h2>
        <div tabindex="0" role="region" aria-label="BC6" class="table-wrapper"><table><thead><tr><th>Mã PT</th><th>Tên phụ tùng</th><th class="num">Hiện có</th><th class="num">Đang dự trù</th><th class="num">Khả dụng</th><th class="num">Tối thiểu</th><th>Cảnh báo</th></tr></thead>
        <tbody>${d.map(x => `<tr><td><code>${esc(x.phuTungId)}</code></td><td>${esc(x.tenPhuTung)}</td><td class="num">${fmtNum(x.soLuongTonHienCo)}</td><td class="num">${fmtNum(x.soLuongDangDuTru)}</td><td class="num">${fmtNum(x.tonKhoKhaDung)}</td><td class="num">${fmtNum(x.mucTonToiThieu)}</td><td>${x.isDuoiMucToiThieu ? '<span class="badge badge-danger">Dưới tối thiểu</span>' : 'Đủ'}</td></tr>`).join('')}</tbody></table></div>`;
    } else {
      host.innerHTML = `<h2 class="card-title">BC7 — Đối chiếu Dự trù &amp; Thực dùng / Biến động Kho</h2>
        <div tabindex="0" role="region" aria-label="BC7" class="table-wrapper"><table><thead><tr><th>Phiếu</th><th>Lệnh</th><th>Phụ tùng</th><th class="num">Dự trù</th><th class="num">Thực dùng</th><th class="num">Chênh lệch</th><th>Giải trình</th></tr></thead>
        <tbody>${d.doiChieuDuTruThucDung.map(x => `<tr><td><code>${esc(x.phieuXuatId)}</code></td><td><code>${esc(x.lenhBaoTriId)}</code></td><td>${esc(x.tenPhuTung)}</td><td class="num">${fmtNum(x.soLuongDuTru)}</td><td class="num">${fmtNum(x.soLuongThucDung)}</td><td class="num">${fmtNum(x.chenhLech)}</td><td>${esc(x.ghiChuGiaiTrinh || '—')}</td></tr>`).join('') || '<tr><td colspan="7">Chưa có phiếu xuất hoàn tất trong kỳ.</td></tr>'}</tbody></table></div>`;
    }
  }

  main.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
    activeCode = b.dataset.code;
    loadReport();
  }));
  document.getElementById('rep-filter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadReport();
  });
  document.getElementById('rp-xlsx')?.addEventListener('click', () => api.download(`/api/baocao/${activeCode}/export?format=excel&${buildQs()}`, `${activeCode}.xlsx`));
  document.getElementById('rp-pdf')?.addEventListener('click', () => api.download(`/api/baocao/${activeCode}/export?format=pdf&${buildQs()}`, `${activeCode}.pdf`));

  await loadReport();
}
