import React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Button, Space, Typography, Dropdown, MenuProps } from 'antd';
import {
  LoginOutlined,
  LogoutOutlined,
  UserOutlined,
  AppstoreOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { NetworkBadge } from '../components/NetworkBadge';
import { useAuthStore } from '../store/authStore';
import { authApi } from '../api/authApi';

const { Header, Content, Footer } = Layout;
const { Text } = Typography;

export const PublicLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, clearSession } = useAuthStore();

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
      key: 'workspace',
      icon: <AppstoreOutlined />,
      label: 'Vào Không gian Nội bộ',
      onClick: () => navigate('/dashboard'),
    },
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: 'Hồ sơ cá nhân & Đổi mật khẩu',
      onClick: () => navigate('/profile'),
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

  const isPublicActive = location.pathname === '/public' || location.pathname === '/';

  return (
    <Layout style={{ minHeight: '100vh', background: '#f8fafc' }}>
      <Header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 100,
          height: 64,
          lineHeight: 'normal',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          background: '#0f294a',
          borderBottom: '1px solid #1e3a5f',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
        }}
      >
        {/* Góc trái: Logo + Tên hệ thống + Menu điều hướng */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              cursor: 'pointer',
              padding: '6px 0',
            }}
            onClick={() => navigate('/public')}
          >
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 8,
                background: 'linear-gradient(135deg, #008080 0%, #00b4d8 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 20,
                flexShrink: 0,
              }}
            >
              <SettingOutlined />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div
                style={{
                  color: '#ffffff',
                  fontSize: 17,
                  fontWeight: 700,
                  lineHeight: '20px',
                  letterSpacing: '0.5px',
                }}
              >
                CMMS
              </div>
              <div
                style={{
                  color: '#94a3b8',
                  fontSize: 12,
                  lineHeight: '16px',
                  marginTop: 2,
                }}
              >
                Bảo trì Thiết bị Nhà máy
              </div>
            </div>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <span
              onClick={() => navigate('/public')}
              style={{
                color: isPublicActive ? '#ffffff' : '#cbd5e1',
                fontWeight: isPublicActive ? 600 : 400,
                fontSize: 14,
                cursor: 'pointer',
                padding: '20px 4px',
                borderBottom: isPublicActive ? '2px solid #2dd4bf' : '2px solid transparent',
                transition: 'all 0.2s',
              }}
            >
              Thiết bị nhà máy
            </span>

            {user && (
              <span
                onClick={() => navigate('/dashboard')}
                style={{
                  color: '#cbd5e1',
                  fontWeight: 500,
                  fontSize: 14,
                  cursor: 'pointer',
                  padding: '20px 4px',
                  borderBottom: '2px solid transparent',
                  transition: 'all 0.2s',
                }}
              >
                Không gian Nội bộ
              </span>
            )}
          </nav>
        </div>

        {/* Góc phải: Chỉ hiện Badge mạng khi đã đăng nhập + Nút Đăng nhập / Tài khoản */}
        <Space size="middle" align="center">
          {user && <NetworkBadge />}

          {!user ? (
            <Button
              type="primary"
              icon={<LoginOutlined />}
              style={{ backgroundColor: '#008080', borderColor: '#008080', fontWeight: 500 }}
              onClick={() => navigate('/login')}
            >
              Đăng nhập
            </Button>
          ) : (
            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
              <Button
                type="default"
                icon={<UserOutlined />}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  borderColor: 'rgba(255,255,255,0.2)',
                  color: '#fff',
                }}
              >
                {user.hoTen} ({user.tenVaiTro})
              </Button>
            </Dropdown>
          )}
        </Space>
      </Header>

      <Content style={{ padding: '24px', maxWidth: 1380, margin: '0 auto', width: '100%' }}>
        <Outlet />
      </Content>

      <Footer
        style={{
          textAlign: 'center',
          background: '#0f294a',
          color: '#94a3b8',
          padding: '20px',
          borderTop: '1px solid #1e3a5f',
        }}
      >
        <Space direction="vertical" size={2}>
          <Text style={{ color: '#cbd5e1', fontWeight: 600 }}>
            CMMS — Hệ thống Quản lý Bảo trì Thiết bị Nhà máy
          </Text>
          <Text style={{ color: '#64748b', fontSize: 12 }}>
            Cổng thông tin tra cứu thiết bị, thông số kỹ thuật và hướng dẫn an toàn vận hành
          </Text>
        </Space>
      </Footer>
    </Layout>
  );
};
