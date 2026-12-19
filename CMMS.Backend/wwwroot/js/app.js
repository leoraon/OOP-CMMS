import { api, authState, badge, esc, onNetworkSourceChange, toast } from './api.js';
import { SITE_CONFIG } from './site-config.js';
import { renderPublicPortal } from './modules/public.js';
import { renderLoginView, renderProfileView } from './modules/auth.js';
import { renderSystemModule } from './modules/system.js';
import { renderCatalogModule } from './modules/catalog.js';
import { renderEquipmentModule } from './modules/equipment.js';
import { renderMaintenanceModule } from './modules/maintenance.js';
import { renderInventoryModule } from './modules/inventory.js';
import { renderDashboardHome, renderReportsModule } from './modules/reports.js';

const MENU_ITEMS = [
  { route: 'dashboard', code: '0.0', label: 'Trang chủ Nội bộ', check: () => !!authState.user },
  {
    route: 'system', code: '1.0', label: 'Quản trị hệ thống',
    check: () => !!authState.user // 1.4 Biểu mẫu mở chung cho mọi người dùng đăng nhập
  },
  {
    route: 'catalog', code: '2.0', label: 'Quản lý danh mục',
    check: () => authState.hasPerm('USER_MANAGE', 'SYSTEM_CONFIG', 'DEVICE_MANAGE', 'REQUEST_APPROVE', 'CHECKLIST_MANAGE', 'WO_CREATE_DISPATCH', 'STOCK_PROPOSAL_CREATE')
  },
  {
    route: 'equipment', code: '3.0', label: 'Tài sản thiết bị',
    check: () => !!authState.user
  },
  {
    route: 'maintenance', code: '4.0', label: 'Vận hành bảo trì',
    check: () => authState.hasPerm('REQUEST_CREATE', 'REQUEST_APPROVE', 'CHECKLIST_MANAGE', 'WO_CREATE_DISPATCH', 'WO_EXECUTE', 'CHECKLIST_RECORD', 'INCIDENT_REPORT_CREATE', 'WO_ACCEPTANCE_SIGN', 'MATERIAL_DECLARE')
  },
  {
    route: 'inventory', code: '5.0', label: 'Kho phụ tùng & vật tư',
    check: () => authState.hasPerm('STOCK_PROPOSAL_CREATE', 'STOCK_ADJUST_APPROVE', 'WO_CREATE_DISPATCH', 'MATERIAL_DECLARE', 'WO_EXECUTE', 'KPI_MONITOR')
  },
  {
    route: 'reports', code: '6.0', label: 'Báo cáo & Thống kê',
    check: () => authState.hasPerm('KPI_MONITOR', 'REPORT_VIEW_ALL', 'REPORT_MAINTENANCE_VIEW', 'WO_CREATE_DISPATCH')
  }
];

let lastNetworkSource = 'LAN';
let lastClientIp = '';

function updateNetworkBadge(source, ip) {
  if (source) lastNetworkSource = source;
  if (ip) lastClientIp = ip;
  const el = document.getElementById('network-badge');
  if (!el) return;
  const isInternet = lastNetworkSource === 'Internet';
  el.className = `badge ${isInternet ? 'badge-internet' : 'badge-lan'}`;
  el.textContent = isInternet ? 'Internet Từ xa' : 'LAN Nội bộ';
  if (lastClientIp) {
    el.title = `Kênh truy cập: ${lastNetworkSource} | IP phát hiện: ${lastClientIp}`;
  }
}

onNetworkSourceChange((src, ip) => updateNetworkBadge(src, ip));

function setDrawerOpen(open) {
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const btn = document.getElementById('btn-menu-toggle');
  if (!sidebar || !backdrop || !btn) return;
  sidebar.classList.toggle('open', open);
  backdrop.classList.toggle('open', open);
  backdrop.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
}

function renderTopbar(activeRoute) {
  document.getElementById('brand-name').textContent = SITE_CONFIG.brandShort;
  document.getElementById('brand-sub').textContent = SITE_CONFIG.brandSub;

  const user = authState.user;
  const internalLink = document.getElementById('nav-internal-link');
  const publicLink = document.querySelector('[data-zone="public"]');
  if (internalLink) internalLink.hidden = !user;

  publicLink?.classList.toggle('active', activeRoute === 'public');
  internalLink?.classList.toggle('active', activeRoute !== 'public' && activeRoute !== 'login');

  const authBox = document.getElementById('topbar-auth');
  if (!authBox) return;

  if (!user) {
    authBox.innerHTML = `<a href="#/login" class="btn btn-teal btn-sm">Đăng nhập Nội bộ</a>`;
  } else {
    authBox.innerHTML = `
      <a href="#/profile" class="btn btn-outline btn-sm" style="background:#ffffff;color:#0f294a;">
        ${esc(user.hoTen)} (${esc(user.tenVaiTro)})
      </a>
      <button type="button" id="btn-topbar-logout" class="btn btn-warn btn-sm">Đăng xuất</button>
    `;
    document.getElementById('btn-topbar-logout')?.addEventListener('click', async () => {
      await api.post('/api/auth/logout', {});
      authState.clear();
      toast('Đã đăng xuất khỏi hệ thống.', 'ok');
      location.hash = '#/public';
    });
  }
}

function renderSidebar(activeRoute) {
  const sidebar = document.getElementById('app-sidebar');
  const nav = document.getElementById('sidebar-nav');
  const menuBtn = document.getElementById('btn-menu-toggle');
  if (!sidebar || !nav || !menuBtn) return;

  const showInternalChrome = !!authState.user && activeRoute !== 'public' && activeRoute !== 'login';
  sidebar.hidden = !showInternalChrome;
  menuBtn.hidden = !showInternalChrome;
  if (!showInternalChrome) {
    setDrawerOpen(false);
    return;
  }

  nav.innerHTML = MENU_ITEMS
    .filter(item => item.check())
    .map(item => `
      <a href="#/${item.route}" class="side-link ${activeRoute === item.route ? 'active' : ''}">
        <span>${esc(item.label)}</span>
      </a>
    `).join('');

  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setDrawerOpen(false)));
}

function parseRoute() {
  const raw = (location.hash || '#/public').replace(/^#\/?/, '');
  const [routePart] = raw.split('?');
  return routePart || 'public';
}

export async function navigate() {
  api.revokeBlobUrls();
  let route = parseRoute();

  if (route !== 'public' && route !== 'login' && !authState.user) {
    route = 'login';
    location.hash = '#/login';
  }

  if (route === 'login' && authState.user) {
    route = 'dashboard';
    location.hash = '#/dashboard';
  }

  renderTopbar(route);
  renderSidebar(route);

  const main = document.getElementById('app-main');
  if (!main) return;
  main.innerHTML = `<div class="card">Đang tải dữ liệu...</div>`;

  try {
    switch (route) {
      case 'public':
        await renderPublicPortal(main);
        break;
      case 'login':
        renderLoginView(main, () => {
          location.hash = '#/dashboard';
        });
        break;
      case 'profile':
        await renderProfileView(main);
        break;
      case 'system':
        await renderSystemModule(main);
        break;
      case 'catalog':
        await renderCatalogModule(main);
        break;
      case 'equipment':
        await renderEquipmentModule(main);
        break;
      case 'maintenance':
        await renderMaintenanceModule(main);
        break;
      case 'inventory':
        await renderInventoryModule(main);
        break;
      case 'reports':
        await renderReportsModule(main);
        break;
      case 'dashboard':
      default:
        await renderDashboardHome(main);
        break;
    }
  } catch (err) {
    main.innerHTML = `<div class="alert alert-danger">Lỗi tải màn hình: ${esc(err?.message || err)}</div>`;
  }
}

async function bootstrap() {
  document.getElementById('btn-menu-toggle')?.addEventListener('click', () => {
    const isOpen = document.getElementById('app-sidebar')?.classList.contains('open');
    setDrawerOpen(!isOpen);
  });
  document.getElementById('sidebar-backdrop')?.addEventListener('click', () => setDrawerOpen(false));

  window.addEventListener('hashchange', () => navigate());
  window.addEventListener('cmms:unauthorized', () => {
    toast('Phiên đăng nhập đã hết hạn hoặc bị khóa. Vui lòng đăng nhập lại.', 'err');
    if (parseRoute() !== 'public') location.hash = '#/login';
    else renderTopbar('public');
  });

  // Kiểm tra phiên JWT hiện tại & đồng bộ quyền mới nhất từ server
  if (authState.token) {
    const me = await api.get('/api/auth/me', { allowAnon: true });
    if (me?.success && me.data) {
      authState.setSession(authState.token, me.data);
    } else {
      authState.clear();
    }
  }

  await navigate();
}

bootstrap();
