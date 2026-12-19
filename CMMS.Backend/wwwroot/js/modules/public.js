import { api, badge, esc, fmtDate } from '../api.js';
import { SITE_CONFIG } from '../site-config.js';
import { openModal } from '../api.js';

export async function renderPublicPortal(main) {
  const [ovRes, filterRes] = await Promise.all([
    api.get('/api/public/overview', { allowAnon: true }),
    api.get('/api/public/filters', { allowAnon: true })
  ]);

  const ov = ovRes?.data || {};
  const filters = filterRes?.data || { donVis: [], nhomThietBis: [], trangThais: [] };
  if (ov.nguonTruyCap) api.setNetworkHint(ov.nguonTruyCap, ov.diaChiIP);

  main.innerHTML = `
    <section class="hero-banner">
      <div>
        <h1>${esc(SITE_CONFIG.factoryName)}</h1>
        <p>${esc(SITE_CONFIG.factoryTagline)}</p>
        <p>${esc(SITE_CONFIG.factoryAddress)}</p>
        <p><strong>${esc(SITE_CONFIG.hotline)}</strong></p>
      </div>
      <div class="hero-meta">
        <div><strong>Kênh truy cập hiện tại:</strong> ${badge(ov.nguonTruyCap || 'LAN')} ${ov.diaChiIP ? `<code>${esc(ov.diaChiIP)}</code>` : ''}</div>
        <p style="margin:0.5rem 0 0;">${esc(SITE_CONFIG.publicPolicyNote)}</p>
      </div>
    </section>

    <section class="kpi-grid" aria-label="Tổng quan thiết bị công khai">
      <div class="kpi-card">
        <div class="kpi-label">Tổng thiết bị &amp; cụm</div>
        <div class="kpi-value">${esc(ov.tongSoThietBi ?? 0)}</div>
      </div>
      <div class="kpi-card teal">
        <div class="kpi-label">Đang hoạt động</div>
        <div class="kpi-value">${esc(ov.dangHoatDong ?? 0)}</div>
      </div>
      <div class="kpi-card orange">
        <div class="kpi-label">Đang bảo trì / Dự phòng</div>
        <div class="kpi-value">${esc((ov.dangBaoTri ?? 0) + (ov.duPhong ?? 0))}</div>
      </div>
      <div class="kpi-card red">
        <div class="kpi-label">Dừng do sự cố</div>
        <div class="kpi-value">${esc(ov.dungDoSuCo ?? 0)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Phân xưởng / Nhóm máy</div>
        <div class="kpi-value">${esc(ov.soPhanXuong ?? 0)} / ${esc(ov.soNhomThietBi ?? 0)}</div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">3.3.1 Tra cứu &amp; Lọc Thiết bị Công khai (Chỉ đọc)</h2>
      <search>
        <form id="public-search-form" class="filter-form">
          <div class="field" style="flex:1.4;min-width:200px;">
            <label for="pub-kw">Từ khóa (Mã, Tên, Model, Serial, Hãng)</label>
            <input type="search" id="pub-kw" name="keyword" placeholder="VD: Doosan, TB-CNC-01..." autocorrect="off" autocapitalize="none" spellcheck="false">
          </div>
          <div class="field" style="min-width:180px;">
            <label for="pub-vitri">Phân xưởng / Dây chuyền</label>
            <select id="pub-vitri" name="viTriId">
              <option value="">Tất cả vị trí</option>
              ${filters.donVis.map(d => `<option value="${esc(d.donViId)}">${esc(d.tenDonVi)} (${esc(d.donViId)})</option>`).join('')}
            </select>
          </div>
          <div class="field" style="min-width:170px;">
            <label for="pub-nhom">Nhóm thiết bị</label>
            <select id="pub-nhom" name="nhomId">
              <option value="">Tất cả nhóm</option>
              ${filters.nhomThietBis.map(n => `<option value="${esc(n.nhomThietBiId)}">${esc(n.tenNhom)}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="min-width:155px;">
            <label for="pub-tt">Trạng thái</label>
            <select id="pub-tt" name="trangThai">
              <option value="">Tất cả trạng thái</option>
              ${filters.trangThais.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}
            </select>
          </div>
          <label class="check-inline">
            <input type="checkbox" id="pub-tree" name="tree" checked>
            Hiển thị cây 2 cấp
          </label>
          <button type="submit" class="btn btn-primary">Tìm kiếm</button>
          <button type="button" id="pub-reset" class="btn btn-outline">Đặt lại</button>
        </form>
      </search>
    </section>

    <section class="card">
      <h2 class="card-title">Danh sách Thiết bị Nhà máy <span id="pub-count" class="badge badge-muted">0</span></h2>
      <div id="pub-table-host">Đang tải danh sách thiết bị...</div>
    </section>
  `;

  async function loadList() {
    const form = document.getElementById('public-search-form');
    const qs = new URLSearchParams();
    if (form.keyword.value.trim()) qs.set('keyword', form.keyword.value.trim());
    if (form.viTriId.value) qs.set('viTriId', form.viTriId.value);
    if (form.nhomId.value) qs.set('nhomId', form.nhomId.value);
    if (form.trangThai.value) qs.set('trangThai', form.trangThai.value);
    qs.set('tree', String(form.tree.checked));

    const res = await api.get(`/api/public/thietbi?${qs.toString()}`, { allowAnon: true });
    const host = document.getElementById('pub-table-host');
    const countEl = document.getElementById('pub-count');
    if (!res?.success) {
      host.innerHTML = `<div class="alert alert-danger">${esc(res?.message || 'Lỗi tải thiết bị')}</div>`;
      return;
    }

    const flat = [];
    const walk = (nodes, isChild = false) => {
      for (const n of nodes) {
        flat.push({ ...n, _isChild: isChild });
        if (n.cumCon?.length) walk(n.cumCon, true);
      }
    };
    walk(res.data || []);
    countEl.textContent = `${flat.length} mục`;

    if (flat.length === 0) {
      host.innerHTML = `<div class="alert alert-info">Không tìm thấy thiết bị phù hợp tiêu chí lọc.</div>`;
      return;
    }

    host.innerHTML = `
      <div tabindex="0" role="region" aria-label="Bảng tra cứu thiết bị công khai" class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Mã thiết bị</th>
              <th>Tên thiết bị / Cụm chi tiết</th>
              <th>Nhóm</th>
              <th>Vị trí lắp đặt</th>
              <th>Model / Hãng SX</th>
              <th>Trạng thái</th>
              <th>Thao tác (3.3.2)</th>
            </tr>
          </thead>
          <tbody>
            ${flat.map(t => `
              <tr class="${t._isChild ? 'child-row' : ''}">
                <td><code>${t._isChild ? '└─ ' : ''}${esc(t.thietBiId)}</code></td>
                <td><strong>${esc(t.tenThietBi)}</strong>${t.tenThietBiCha ? `<div class="hint">Thuộc: ${esc(t.tenThietBiCha)}</div>` : ''}</td>
                <td>${esc(t.tenNhomThietBi)}</td>
                <td>${esc(t.tenViTriLapDat)}</td>
                <td>${esc(t.model)}<div class="hint">${esc(t.nhaSanXuat)}</div></td>
                <td>${badge(t.trangThaiVanHanh)}</td>
                <td>
                  <div class="btn-bar">
                    <button type="button" class="btn btn-outline btn-sm pub-detail-btn" data-id="${esc(t.thietBiId)}">Xem hồ sơ</button>
                    ${t.coTaiLieu ? `<a href="${esc(t.taiLieuUrl)}" target="_blank" rel="noopener" class="btn btn-teal btn-sm">PDF</a>` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    host.querySelectorAll('.pub-detail-btn').forEach(btn => {
      btn.addEventListener('click', () => openPublicDetail(btn.dataset.id));
    });
  }

  document.getElementById('public-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadList();
  });
  document.getElementById('pub-reset')?.addEventListener('click', () => {
    const f = document.getElementById('public-search-form');
    f.reset();
    f.tree.checked = true;
    loadList();
  });

  await loadList();
}

async function openPublicDetail(id) {
  const res = await api.get(`/api/public/thietbi/${encodeURIComponent(id)}`, { allowAnon: true });
  if (!res?.success || !res.data) {
    openModal('Thông báo', `<div class="alert alert-danger">${esc(res?.message || 'Không tìm thấy thiết bị')}</div>`);
    return;
  }

  const d = res.data;
  const t = d.thongTinChung;
  openModal(`3.3.2 Hồ sơ Công khai — ${t.thietBiId}`, `
    <div class="grid-2">
      <div>
        ${t.coAnh
          ? `<img src="${esc(t.anhUrl)}" alt="Ảnh thiết bị ${esc(t.tenThietBi)}" class="media-preview">`
          : `<div class="alert alert-info">Thiết bị chưa có ảnh đại diện.</div>`}
        ${t.coTaiLieu ? `<p style="margin-top:0.75rem;"><a href="${esc(t.taiLieuUrl)}" target="_blank" rel="noopener" class="btn btn-teal">Mở / Tải Tài liệu Hướng dẫn PDF</a></p>` : ''}
      </div>
      <div>
        <dl class="dl-grid">
          <div><dt>Mã thiết bị</dt><dd><code>${esc(t.thietBiId)}</code></dd></div>
          <div><dt>Tên thiết bị</dt><dd>${esc(t.tenThietBi)}</dd></div>
          <div><dt>Trạng thái vận hành</dt><dd>${badge(t.trangThaiVanHanh)}</dd></div>
          <div><dt>Nhóm thiết bị</dt><dd>${esc(t.tenNhomThietBi)}</dd></div>
          <div><dt>Vị trí lắp đặt</dt><dd>${esc(t.tenViTriLapDat)}</dd></div>
          <div><dt>Bộ phận quản lý</dt><dd>${esc(t.tenBoPhanQuanLy)}</dd></div>
          <div><dt>Model / Serial</dt><dd>${esc(t.model)} / ${esc(t.serial)}</dd></div>
          <div><dt>Hãng sản xuất</dt><dd>${esc(t.nhaSanXuat)}</dd></div>
          <div><dt>Ngày đưa vào sử dụng</dt><dd>${fmtDate(t.ngayDuaVaoSuDung)}</dd></div>
          <div><dt>Chu kỳ bảo trì khuyến nghị</dt><dd>${esc(t.chuKyBaoTriKhuyenNghiNgay)} ngày</dd></div>
        </dl>
      </div>
    </div>

    <div class="card" style="margin-top:1rem;">
      <h2 class="card-title">Công dụng &amp; Lưu ý An toàn Vận hành</h2>
      <p><strong>Công dụng:</strong> ${esc(d.congDungMoTa)}</p>
      <div class="alert alert-warn" style="margin-bottom:0;"><strong>Lưu ý an toàn:</strong> ${esc(d.luuYAnToan || 'Tuân thủ quy trình vận hành chuẩn của phân xưởng.')}</div>
    </div>

    <div class="card">
      <h2 class="card-title">Bảng Thông số Kỹ thuật (${d.thongSoKyThuat.length})</h2>
      ${d.thongSoKyThuat.length === 0 ? '<p class="hint">Chưa khai báo thông số kỹ thuật chi tiết.</p>' : `
        <div tabindex="0" role="region" aria-label="Thông số kỹ thuật thiết bị" class="table-wrapper">
          <table>
            <thead><tr><th>Thông số</th><th>Giá trị</th><th>Đơn vị</th><th>Mô tả</th></tr></thead>
            <tbody>
              ${d.thongSoKyThuat.map(s => `
                <tr><td><strong>${esc(s.tenThongSo)}</strong></td><td>${esc(s.giaTri)}</td><td>${esc(s.donViDo || '—')}</td><td>${esc(s.moTa || '—')}</td></tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>

    ${t.cumCon?.length ? `
      <div class="card">
        <h2 class="card-title">Cụm Chi tiết Con Trực thuộc (${t.cumCon.length})</h2>
        <div tabindex="0" role="region" aria-label="Cụm chi tiết con" class="table-wrapper">
          <table>
            <thead><tr><th>Mã cụm</th><th>Tên cụm</th><th>Model</th><th>Trạng thái</th></tr></thead>
            <tbody>
              ${t.cumCon.map(c => `
                <tr><td><code>${esc(c.thietBiId)}</code></td><td>${esc(c.tenThietBi)}</td><td>${esc(c.model)}</td><td>${badge(c.trangThaiVanHanh)}</td></tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : ''}

    <div class="alert alert-info" style="margin-bottom:0;">
      Thông tin lịch sử sửa chữa, định mức vật tư và báo hỏng máy chỉ hiển thị cho nhân sự sau khi <a href="#/login" id="pub-login-link">đăng nhập tài khoản nội bộ</a>.
    </div>
  `, (body, dlg) => {
    body.querySelector('#pub-login-link')?.addEventListener('click', () => dlg.close());
  });
}
