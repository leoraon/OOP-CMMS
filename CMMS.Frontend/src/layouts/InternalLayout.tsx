import React, { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation, Navigate } from 'react-router-dom';
import {
  Layout,
  Menu,
  Button,
  Space,
  Typography,
  Dropdown,
  MenuProps,
  Drawer,
  Grid,
  Card,
  Result,
} from 'antd';
import {
  DashboardOutlined,
  SettingOutlined,
  AppstoreOutlined,
  ToolOutlined,
  ScheduleOutlined,
  InboxOutlined,
  BarChartOutlined,
  FileTextOutlined,
  UserOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
  LockOutlined,
  BulbOutlined,
} from '@ant-design/icons';
import { NetworkBadge } from '../components/NetworkBadge';
import { useAuthStore } from '../store/authStore';
import { authApi } from '../api/authApi';
import { MaQuyen } from '../types/common';

const { Header, Sider, Content } = Layout;
const { Text } = Typography;
const { useBreakpoint } = Grid;

export const InternalLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const screens = useBreakpoint();
  const { user, token, updateUser, clearSession, hasPermission } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Đồng bộ danh sách quyền mới nhất của vai trò từ máy chủ khi vào Không gian Nội bộ
  useEffect(() => {
    if (!token) return;
    authApi
      .getMe()
      .then((res) => {
        if (res.success && res.data) {
          updateUser(res.data);
        }
      })
      .catch(() => {
        // Interceptor 401 xử lý nếu phiên hết hạn
      });
  }, [token]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    }
    clearSession();
    navigate('/public');
  };

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: 'Hồ sơ cá nhân',
      onClick: () => navigate('/profile'),
    },
    {
      key: 'templates',
      icon: <FileTextOutlined />,
      label: 'Biểu mẫu chuẩn',
      onClick: () => navigate('/templates'),
    },
    {
      key: 'public',
      icon: <SearchOutlined />,
      label: 'Thiết bị nhà máy',
      onClick: () => navigate('/public'),
    },
    {
      type: 'divider',
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Đăng xuất',
      danger: true,
      onClick: handleLogout,
    },
  ];

  // Danh mục chức năng trên Sidebar (chỉ giữ các phân hệ nghiệp vụ chính, ẩn các menu không thuộc quyền vai trò đang đăng nhập)
  const allMenuDefinitions = [
    {
      key: '/dashboard',
      icon: <DashboardOutlined />,
      label: 'Trang chủ',
      visible: true,
    },
    {
      key: '/system',
      icon: <SettingOutlined />,
      label: 'Quản trị hệ thống',
      visible: hasPermission(
        MaQuyen.USER_MANAGE,
        MaQuyen.ACCOUNT_APPROVE,
        MaQuyen.ROLE_MANAGE,
        MaQuyen.AUDIT_VIEW,
        MaQuyen.SYSTEM_CONFIG
      ),
    },
    {
      key: '/catalog',
      icon: <AppstoreOutlined />,
      label: 'Quản lý danh mục',
      visible: hasPermission(
        MaQuyen.USER_MANAGE,
        MaQuyen.SYSTEM_CONFIG,
        MaQuyen.DEVICE_MANAGE,
        MaQuyen.REQUEST_APPROVE,
        MaQuyen.CHECKLIST_MANAGE,
        MaQuyen.WO_CREATE_DISPATCH,
        MaQuyen.STOCK_PROPOSAL_CREATE,
        MaQuyen.STOCK_ADJUST_APPROVE,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.KPI_MONITOR,
        MaQuyen.WO_EXECUTE,
        MaQuyen.CHECKLIST_RECORD
      ),
    },
    {
      key: '/equipment',
      icon: <ToolOutlined />,
      label: 'Tài sản thiết bị',
      visible: hasPermission(
        MaQuyen.DEVICE_MANAGE,
        MaQuyen.DEVICE_STATUS_VIEW,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.KPI_MONITOR,
        MaQuyen.WO_EXECUTE,
        MaQuyen.REQUEST_CREATE
      ),
    },
    {
      key: '/maintenance',
      icon: <ScheduleOutlined />,
      label: 'Vận hành bảo trì',
      visible: hasPermission(
        MaQuyen.REQUEST_CREATE,
        MaQuyen.REQUEST_APPROVE,
        MaQuyen.CHECKLIST_MANAGE,
        MaQuyen.WO_CREATE_DISPATCH,
        MaQuyen.WO_EXECUTE,
        MaQuyen.CHECKLIST_RECORD,
        MaQuyen.INCIDENT_REPORT_CREATE,
        MaQuyen.WO_ACCEPTANCE_SIGN,
        MaQuyen.MATERIAL_DECLARE,
        MaQuyen.KPI_MONITOR,
        MaQuyen.REPORT_VIEW_ALL
      ),
    },
    {
      key: '/knowledge',
      icon: <BulbOutlined />,
      label: 'Kho tri thức & Mã lỗi',
      visible: hasPermission(
        MaQuyen.WO_CREATE_DISPATCH,
        MaQuyen.WO_EXECUTE,
        MaQuyen.INCIDENT_REPORT_CREATE,
        MaQuyen.REQUEST_CREATE,
        MaQuyen.REQUEST_APPROVE,
        MaQuyen.DEVICE_MANAGE,
        MaQuyen.DEVICE_STATUS_VIEW,
        MaQuyen.REPORT_MAINTENANCE_VIEW,
        MaQuyen.REPORT_VIEW_ALL
      ),
    },
    {
      key: '/inventory',
      icon: <InboxOutlined />,
      label: 'Kho phụ tùng & vật tư',
      visible: hasPermission(
        MaQuyen.STOCK_PROPOSAL_CREATE,
        MaQuyen.STOCK_ADJUST_APPROVE,
        MaQuyen.WO_CREATE_DISPATCH,
        MaQuyen.MATERIAL_DECLARE,
        MaQuyen.WO_EXECUTE,
        MaQuyen.KPI_MONITOR,
        MaQuyen.REPORT_VIEW_ALL
      ),
    },
    {
      key: '/reports',
      icon: <BarChartOutlined />,
      label: 'Báo cáo & Thống kê',
      visible: hasPermission(
        MaQuyen.KPI_MONITOR,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.REPORT_MAINTENANCE_VIEW,
        MaQuyen.WO_CREATE_DISPATCH
      ),
    },
  ];

  const menuItems = allMenuDefinitions.filter((item) => item.visible);

  const selectedKey = '/' + (location.pathname.split('/')[1] || 'dashboard');
  const currentRouteDef = allMenuDefinitions.find((m) => m.key === selectedKey);
  const isRouteForbidden = currentRouteDef && !currentRouteDef.visible;

  const menuContent = (
    <Menu
      theme="dark"
      mode="inline"
      selectedKeys={[selectedKey]}
      onClick={({ key }) => {
        navigate(key);
        setMobileDrawerOpen(false);
      }}
      items={menuItems.map((item) => ({
        key: item.key,
        icon: item.icon,
        label: item.label,
      }))}
      style={{ borderRight: 0, background: '#0a192f', paddingTop: 8 }}
    />
  );

  const isMobile = !screens.md;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/* Sidebar trên PC/Tablet lớn */}
      {!isMobile && (
        <Sider
          collapsible
          collapsed={collapsed}
          onCollapse={(value) => setCollapsed(value)}
          width={240}
          style={{
            background: '#0a192f',
            boxShadow: '2px 0 8px rgba(0,0,0,0.15)',
          }}
        >
          <div
            style={{
              height: 64,
              lineHeight: 'normal',
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
              padding: collapsed ? '0' : '0 18px',
              gap: 12,
              background: '#071224',
              borderBottom: '1px solid #1e3a5f',
              cursor: 'pointer',
            }}
            onClick={() => navigate('/dashboard')}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'linear-gradient(135deg, #008080 0%, #00b4d8 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 18,
                flexShrink: 0,
              }}
            >
              <SettingOutlined />
            </div>
            {!collapsed && (
              <div
                style={{
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}
              >
                <div
                  style={{
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: 16,
                    lineHeight: '20px',
                    letterSpacing: '0.5px',
                  }}
                >
                  CMMS
                </div>
                <div
                  style={{
                    color: '#94a3b8',
                    fontSize: 11,
                    lineHeight: '15px',
                    marginTop: 2,
                  }}
                >
                  Bảo trì Thiết bị Nhà máy
                </div>
              </div>
            )}
          </div>
          {menuContent}
        </Sider>
      )}

      {/* Drawer menu cho Mobile */}
      {isMobile && (
        <Drawer
          title="Danh mục chức năng"
          placement="left"
          onClose={() => setMobileDrawerOpen(false)}
          open={mobileDrawerOpen}
          styles={{
            body: { padding: 0, background: '#0a192f' },
            header: { background: '#071224', color: '#fff' },
          }}
        >
          {menuContent}
        </Drawer>
      )}

      <Layout>
        <Header
          style={{
            height: 64,
            lineHeight: 'normal',
            padding: '0 20px',
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #e2e8f0',
            position: 'sticky',
            top: 0,
            zIndex: 99,
          }}
        >
          <Space align="center" size="middle">
            <Button
              type="text"
              icon={
                isMobile ? (
                  <MenuUnfoldOutlined />
                ) : collapsed ? (
                  <MenuUnfoldOutlined />
                ) : (
                  <MenuFoldOutlined />
                )
              }
              onClick={() => {
                if (isMobile) setMobileDrawerOpen(true);
                else setCollapsed(!collapsed);
              }}
              style={{ fontSize: 16 }}
            />
            <Button
              type="link"
              icon={<SearchOutlined />}
              onClick={() => navigate('/public')}
              style={{ paddingLeft: 0, color: '#008080', fontWeight: 500 }}
            >
              Thiết bị nhà máy
            </Button>
            <Button
              type="link"
              icon={<FileTextOutlined />}
              onClick={() => navigate('/templates')}
              style={{
                paddingLeft: 0,
                color: selectedKey === '/templates' ? '#0f294a' : '#008080',
                fontWeight: selectedKey === '/templates' ? 700 : 500,
              }}
            >
              Biểu mẫu chuẩn
            </Button>
          </Space>

          <Space align="center" size="middle">
            <NetworkBadge />

            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
              <Button
                type="text"
                icon={<UserOutlined />}
                style={{ fontWeight: 500, color: '#1e293b' }}
              >
                {user.hoTen} <Text type="secondary">({user.tenVaiTro})</Text>
              </Button>
            </Dropdown>
          </Space>
        </Header>

        <Content
          style={{
            margin: '20px',
            padding: '24px',
            background: '#ffffff',
            borderRadius: 8,
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            minHeight: 280,
          }}
        >
          {isRouteForbidden ? (
            <Card bordered={false}>
              <Result
                status="403"
                icon={<LockOutlined style={{ color: '#f5222d' }} />}
                title="Không có quyền truy cập phân hệ"
                subTitle={`Vai trò hiện tại của bạn (${user.tenVaiTro}) không được cấp quyền sử dụng phân hệ "${currentRouteDef?.label}".`}
                extra={
                  <Button
                    type="primary"
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                    onClick={() => navigate('/dashboard')}
                  >
                    Quay lại Trang chủ
                  </Button>
                }
              />
            </Card>
          ) : (
            <Outlet />
          )}
        </Content>
      </Layout>
    </Layout>
  );
};
