import { api, authState, badge, closeModal, esc, fmtDateTime, fmtNum, openModal, toast } from '../api.js';

export async function renderInventoryModule(main) {
  const tabs = [
    { id: 'tonkho', label: '5.2.3 Tồn kho & Cảnh báo Tối thiểu' },
    { id: 'nhapkho', label: '5.1 Bổ sung Kho ngoài & Kiểm kê' },
    { id: 'xuatkho', label: '5.2 Phiếu Dự trù & Xuất trừ tồn (BM-05)' }
  ];
  let active = tabs[0].id;

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1>5.0 Quản lý Kho Phụ tùng &amp; Vật tư</h1>
        <p class="page-subtitle">Kho hiện vật phi tài chính 1 kho chung: kiểm soát chéo bổ sung/kiểm kê và quy trình 4 bước xuất dùng trừ tồn.</p>
      </div>
    </div>
    <div class="tab-bar" role="tablist">
      ${tabs.map(t => `<button type="button" role="tab" class="tab-btn" data-tab="${t.id}" aria-selected="${t.id === active}">${esc(t.label)}</button>`).join('')}
    </div>
    <div id="inv-host"></div>
  `;

  async function switchTab(id) {
    active = id;
    main.querySelectorAll('.tab-btn').forEach(b => {
      const ok = b.dataset.tab === id;
      b.classList.toggle('active', ok);
      b.setAttribute('aria-selected', String(ok));
    });
    const host = document.getElementById('inv-host');
    if (id === 'tonkho') await renderStockTab(host);
    else if (id === 'nhapkho') await renderReplenishTab(host);
    else await renderIssueTab(host);
  }

  main.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  await switchTab(active);
}

async function renderStockTab(host) {
  const res = await api.get('/api/phutung');
  const parts = res?.data || [];
  const lowCount = parts.filter(p => p.isDuoiMucToiThieu).length;

  host.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Tổng mã phụ tùng</div><div class="kpi-value">${parts.length}</div></div>
      <div class="kpi-card red"><div class="kpi-label">Đang dưới / bằng mức tối thiểu</div><div class="kpi-value">${lowCount}</div></div>
    </div>
    <section class="card">
      <h2 class="card-title">Bảng Tồn kho Hiện vật &amp; Tồn Khả dụng</h2>
      <div tabindex="0" role="region" aria-label="Tồn kho phụ tùng" class="table-wrapper">
        <table>
          <thead><tr><th>Mã PT</th><th>Tên phụ tùng</th><th>ĐVT</th><th class="num">Tồn hiện có</th><th class="num">Đang giữ chỗ</th><th class="num">Tồn khả dụng</th><th class="num">Mức tối thiểu</th><th>Cảnh báo</th></tr></thead>
          <tbody>
            ${parts.map(p => `
              <tr>
                <td><code>${esc(p.phuTungId)}</code></td>
                <td><strong>${esc(p.tenPhuTung)}</strong><div class="hint">${esc(p.quyCach)}</div></td>
                <td>${esc(p.donViTinh)}</td>
                <td class="num">${fmtNum(p.soLuongTonHienCo)}</td>
                <td class="num">${fmtNum(p.soLuongDangDuTru)}</td>
                <td class="num"><strong>${fmtNum(p.tonKhoKhaDung)}</strong></td>
                <td class="num">${fmtNum(p.mucTonToiThieu)}</td>
                <td>${p.isDuoiMucToiThieu ? '<span class="badge badge-danger">Cần bổ sung kho ngoài</span>' : '<span class="badge badge-ok">Đủ tồn</span>'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

async function renderReplenishTab(host) {
  const canCreate = authState.hasPerm('STOCK_PROPOSAL_CREATE');
  const canConfirm = authState.hasPerm('STOCK_ADJUST_APPROVE');
  const [listRes, ptRes] = await Promise.all([api.get('/api/capnhatkho'), api.get('/api/phutung')]);
  const list = listRes?.data || [];
  const parts = ptRes?.data || [];

  host.innerHTML = `
    <section class="card">
      <div class="card-title">
        <span>5.1 Phiếu Cập nhật Tồn kho (${list.length})</span>
        ${canCreate ? `<button type="button" id="btn-new-cnk" class="btn btn-primary btn-sm">+ Lập phiếu nhập / kiểm kê</button>` : ''}
      </div>
      <div class="alert alert-info">Quy tắc kiểm soát kép: Bổ sung kho ngoài áp dụng khung <strong>07:00 – 10:00</strong> sáng; Điều chỉnh kiểm kê được lập mọi lúc (bắt buộc giải trình). Quản lý nhà máy xác nhận độc lập khác người lập.</div>
      <div tabindex="0" role="region" aria-label="Phiếu cập nhật tồn kho" class="table-wrapper">
        <table>
          <thead><tr><th>Mã phiếu</th><th>Loại &amp; Chứng từ ngoài</th><th>Người lập / Xác nhận</th><th>Chi tiết phụ tùng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>
            ${list.map(p => `
              <tr>
                <td><code>${esc(p.phieuCapNhatId)}</code><div class="hint">${fmtDateTime(p.thoiDiemLap)}</div></td>
                <td><strong>${esc(p.loaiCapNhat)}</strong><div class="hint">${esc(p.maPhieuKhoNgoai || p.ghiChu || '—')}</div></td>
                <td>Lập: ${esc(p.tenNguoiLap)}<div class="hint">Duyệt: ${esc(p.tenNguoiXacNhan || 'Chờ xác nhận')}</div></td>
                <td>${p.chiTiet.map(c => `<div>${esc(c.tenPhuTung)}: <strong>${c.soLuongThayDoi > 0 ? '+' : ''}${fmtNum(c.soLuongThayDoi)} ${esc(c.donViTinh)}</strong></div>`).join('')}</td>
                <td>${badge(p.trangThaiPhieu)}</td>
                <td>
                  ${canConfirm && p.trangThaiPhieu === 'ChoXacNhan' ? `
                    <div class="btn-bar">
                      <button type="button" class="btn btn-teal btn-sm cnk-act" data-id="${esc(p.phieuCapNhatId)}" data-ok="true">Xác nhận cộng tồn</button>
                      <button type="button" class="btn btn-danger btn-sm cnk-act" data-id="${esc(p.phieuCapNhatId)}" data-ok="false">Từ chối</button>
                    </div>
                  ` : '—'}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6">Chưa có phiếu cập nhật kho.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  host.querySelector('#btn-new-cnk')?.addEventListener('click', () => {
    openModal('Lập Phiếu Cập nhật Tồn kho (5.1)', `
      <form id="cnk-form" class="form-grid">
        <div class="field">
          <label for="cn-loai">Loại cập nhật *</label>
          <select id="cn-loai" name="loaiCapNhat">
            <option value="BoSungTuKhoNgoai">Bổ sung từ kho ngoài (07:00–10:00)</option>
            <option value="DieuChinhKiemKe">Điều chỉnh kiểm kê thực tế</option>
          </select>
        </div>
        <div class="field"><label for="cn-ref">Số chứng từ kho ngoài (nếu bổ sung)</label><input id="cn-ref" name="maPhieuKhoNgoai" placeholder="NK-EXT-..."></div>
        <div class="field"><label for="cn-pt">Phụ tùng *</label><select id="cn-pt" name="phuTungId">${parts.map(p => `<option value="${esc(p.phuTungId)}">${esc(p.tenPhuTung)} (Hiện có: ${fmtNum(p.soLuongTonHienCo)})</option>`).join('')}</select></div>
        <div class="field"><label for="cn-sl">Số lượng thay đổi (+ / -) *</label><input id="cn-sl" name="soLuongThayDoi" type="number" step="0.01" required value="5"></div>
        <div class="field full"><label for="cn-gc">Ghi chú / Giải trình</label><textarea id="cn-gc" name="ghiChu"></textarea></div>
        <div class="field full"><button type="submit" class="btn btn-primary">Gửi Phiếu chờ Quản lý xác nhận</button></div>
      </form>
    `, (body) => {
      body.querySelector('#cnk-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const r = await api.post('/api/capnhatkho', {
          loaiCapNhat: f.loaiCapNhat.value,
          maPhieuKhoNgoai: f.maPhieuKhoNgoai.value.trim() || null,
          ghiChu: f.ghiChu.value.trim() || null,
          chiTiet: [{ phuTungId: f.phuTungId.value, soLuongThayDoi: Number(f.soLuongThayDoi.value) }]
        });
        if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
        toast(r.message, 'ok');
        closeModal();
        await renderReplenishTab(host);
      });
    }, { width: '600px' });
  });

  host.querySelectorAll('.cnk-act').forEach(b => b.addEventListener('click', async () => {
    const r = await api.put(`/api/capnhatkho/${encodeURIComponent(b.dataset.id)}/xac-nhan?laXacNhan=${b.dataset.ok}`, {});
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.warnings?.length ? r.warnings.join(' | ') : r.message, 'ok');
    await renderReplenishTab(host);
  }));
}

async function renderIssueTab(host) {
  const canApproveOver = authState.hasPerm('STOCK_PROPOSAL_CREATE', 'STOCK_ADJUST_APPROVE', 'WO_CREATE_DISPATCH');
  const canConfirmIssue = authState.hasPerm('STOCK_PROPOSAL_CREATE', 'WO_CREATE_DISPATCH');
  const res = await api.get('/api/phieuxuat');
  const list = res?.data || [];

  host.innerHTML = `
    <section class="card">
      <h2 class="card-title">5.2 Danh sách Phiếu Dự trù &amp; Xuất dùng Phụ tùng (${list.length})</h2>
      <div tabindex="0" role="region" aria-label="Phiếu xuất phụ tùng" class="table-wrapper">
        <table>
          <thead><tr><th>Mã phiếu &amp; Lệnh</th><th>Người lập dự trù</th><th>Chi tiết (Dự trù / Thực dùng)</th><th>Trạng thái</th><th>Thao tác 5.2</th></tr></thead>
          <tbody>
            ${list.map(px => `
              <tr>
                <td><code>${esc(px.phieuXuatId)}</code><div class="hint">Lệnh: <code>${esc(px.lenhBaoTriId)}</code></div></td>
                <td>${esc(px.tenNguoiLap)}<div class="hint">${fmtDateTime(px.thoiDiemLap)}</div></td>
                <td>${px.chiTiet.map(c => `<div>${esc(c.tenPhuTung)}: DT ${fmtNum(c.soLuongDuTru)} / TD <strong>${c.soLuongThucDung ?? '—'}</strong> ${esc(c.donViTinh)}</div>`).join('')}</td>
                <td>${badge(px.trangThaiPhieu)}</td>
                <td>
                  <div class="btn-bar">
                    ${canApproveOver && px.trangThaiPhieu === 'ChoDuyetVuotDuTru' ? `
                      <button type="button" class="btn btn-teal btn-sm px-over" data-id="${esc(px.phieuXuatId)}" data-ok="true">Duyệt vượt</button>
                      <button type="button" class="btn btn-danger btn-sm px-over" data-id="${esc(px.phieuXuatId)}" data-ok="false">Từ chối vượt</button>
                    ` : ''}
                    ${canConfirmIssue && px.trangThaiPhieu === 'DaKhaiBaoThucDung' ? `
                      <button type="button" class="btn btn-primary btn-sm px-issue" data-id="${esc(px.phieuXuatId)}">Xác nhận xuất trừ tồn</button>
                    ` : ''}
                    ${canConfirmIssue && !['DaXacNhanTruTon', 'DaHuy'].includes(px.trangThaiPhieu) ? `
                      <button type="button" class="btn btn-outline btn-sm px-cancel" data-id="${esc(px.phieuXuatId)}">Hủy giữ chỗ</button>
                    ` : ''}
                  </div>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5">Chưa có phiếu dự trù xuất dùng.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>
  `;

  host.querySelectorAll('.px-over').forEach(b => b.addEventListener('click', async () => {
    const ok = b.dataset.ok === 'true';
    const note = ok ? 'Đồng ý cấp bổ sung vượt dự trù' : (prompt('Lý do từ chối vượt dự trù:') || '');
    if (!ok && !note) return;
    const r = await api.put(`/api/phieuxuat/${encodeURIComponent(b.dataset.id)}/duyet-vuot`, { laPheDuyet: ok, ghiChu: note });
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.message, 'ok');
    await renderIssueTab(host);
  }));

  host.querySelectorAll('.px-issue').forEach(b => b.addEventListener('click', async () => {
    const r = await api.put(`/api/phieuxuat/${encodeURIComponent(b.dataset.id)}/xac-nhan-xuat`, {});
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.warnings?.length ? r.warnings.join(' | ') : r.message, 'ok');
    await renderIssueTab(host);
  }));

  host.querySelectorAll('.px-cancel').forEach(b => b.addEventListener('click', async () => {
    const r = await api.put(`/api/phieuxuat/${encodeURIComponent(b.dataset.id)}/huy`, {});
    if (!r?.success) return toast(r?.message || 'Lỗi.', 'err');
    toast(r.message, 'ok');
    await renderIssueTab(host);
  }));
}
