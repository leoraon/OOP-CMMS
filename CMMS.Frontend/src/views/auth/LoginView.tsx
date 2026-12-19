import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Form, Input, Button, Typography, Alert } from 'antd';
import {
  UserOutlined,
  LockOutlined,
  LoginOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { authApi } from '../../api/authApi';
import { useAuthStore } from '../../store/authStore';

const { Title, Text } = Typography;

export const LoginView: React.FC = () => {
  const navigate = useNavigate();
  const { setSession } = useAuthStore();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (values: { tenDangNhap: string; matKhau: string }) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await authApi.login(values);
      if (res.success && res.data) {
        setSession(res.data.token, res.data);
        navigate('/dashboard');
      } else {
        setErrorMessage(res.message || 'Đăng nhập không thành công.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Không thể kết nối đến máy chủ xác thực.';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        background: 'linear-gradient(135deg, #071224 0%, #0f294a 50%, #1e3a5f 100%)',
        padding: 20,
      }}
    >
      <div style={{ width: '100%', maxWidth: 420 }}>
        {/* Header Logo */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #008080 0%, #00b4d8 100%)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontSize: 28,
              boxShadow: '0 8px 20px rgba(0,180,216,0.3)',
              marginBottom: 14,
            }}
          >
            <SettingOutlined />
          </div>
          <Title level={2} style={{ color: '#fff', margin: 0, fontWeight: 700 }}>
            CMMS
          </Title>
          <Text style={{ color: '#94a3b8', fontSize: 14 }}>
            Hệ thống quản lý bảo trì thiết bị
          </Text>
        </div>

        <Card
          style={{
            borderRadius: 12,
            boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
            border: '1px solid #1e3a5f',
            background: '#ffffff',
          }}
          styles={{ body: { padding: '28px 28px' } }}
        >
          {errorMessage && (
            <Alert
              message={errorMessage}
              type="error"
              showIcon
              style={{ marginBottom: 20 }}
              closable
            />
          )}

          <Form form={form} layout="vertical" onFinish={handleSubmit}>
            <Form.Item
              name="tenDangNhap"
              label={<span style={{ fontWeight: 600 }}>Tên đăng nhập</span>}
              rules={[{ required: true, message: 'Vui lòng nhập tên đăng nhập!' }]}
            >
              <Input
                prefix={<UserOutlined style={{ color: '#94a3b8' }} />}
                placeholder="Nhập tên đăng nhập"
                size="large"
                autoComplete="username"
              />
            </Form.Item>

            <Form.Item
              name="matKhau"
              label={<span style={{ fontWeight: 600 }}>Mật khẩu</span>}
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu!' }]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: '#94a3b8' }} />}
                placeholder="Nhập mật khẩu"
                size="large"
                autoComplete="current-password"
              />
            </Form.Item>

            <Form.Item style={{ marginBottom: 12, marginTop: 24 }}>
              <Button
                type="primary"
                htmlType="submit"
                icon={<LoginOutlined />}
                loading={loading}
                block
                size="large"
                style={{
                  backgroundColor: '#008080',
                  borderColor: '#008080',
                  fontWeight: 600,
                  height: 44,
                }}
              >
                Đăng nhập Hệ thống
              </Button>
            </Form.Item>

            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <Button
                type="link"
                onClick={() => navigate('/public')}
                style={{ color: '#64748b', fontSize: 13 }}
              >
                ← Quay lại
              </Button>
            </div>
          </Form>
        </Card>
      </div>
    </div>
  );
};
