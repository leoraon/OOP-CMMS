import React, { useEffect, useState } from 'react';
import {
  Card,
  Descriptions,
  Tabs,
  Form,
  Input,
  Button,
  message,
  Tag,
  Typography,
  Space,
} from 'antd';
import {
  UserOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  KeyOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { authApi } from '../../api/authApi';
import { useAuthStore } from '../../store/authStore';
import { CurrentUserDto } from '../../types/auth';
import { PermissionLabelMap } from '../../types/common';

const { Title, Text, Paragraph } = Typography;

export const ProfileView: React.FC = () => {
  const { user, updateUser } = useAuthStore();
  const [currentUser, setCurrentUser] = useState<CurrentUserDto | null>(null);
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [updateLoading, setUpdateLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const loadMe = async () => {
    try {
      const res = await authApi.getMe();
      if (res.success && res.data) {
        setCurrentUser(res.data);
        updateUser(res.data);
        profileForm.setFieldsValue({
          hoTen: res.data.hoTen,
          soDienThoai: res.data.soDienThoai,
          email: res.data.email,
        });
      }
    } catch (err) {
      console.error('Lỗi tải thông tin cá nhân:', err);
    }
  };

  useEffect(() => {
    loadMe();
  }, []);

  const handleUpdateProfile = async (values: {
    hoTen: string;
    soDienThoai: string;
    email: string;
  }) => {
    setUpdateLoading(true);
    try {
      const res = await authApi.updateProfile(values);
      if (res.success) {
        message.success('Cập nhật thông tin cá nhân thành công!');
        loadMe();
      } else {
        message.error(res.message || 'Cập nhật thất bại.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Có lỗi xảy ra khi cập nhật.');
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleChangePassword = async (values: {
    matKhauCu: string;
    matKhauMoi: string;
    xacNhanMatKhau: string;
  }) => {
    if (values.matKhauMoi !== values.xacNhanMatKhau) {
      message.error('Mật khẩu mới và xác nhận mật khẩu không khớp!');
      return;
    }
    setPasswordLoading(true);
    try {
      const res = await authApi.changePassword({
        matKhauCu: values.matKhauCu,
        matKhauMoi: values.matKhauMoi,
      });
      if (res.success) {
        message.success('Đổi mật khẩu thành công!');
        passwordForm.resetFields();
      } else {
        message.error(res.message || 'Đổi mật khẩu thất bại.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Có lỗi xảy ra khi đổi mật khẩu.');
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto' }}>
      <Title level={3} style={{ marginBottom: 20, color: '#0f294a' }}>
        Hồ sơ Cá nhân & Tài khoản
      </Title>

      <Card style={{ borderRadius: 10, marginBottom: 20 }}>
        <Descriptions
          title="Thông tin Định danh Tài khoản"
          bordered
          size="small"
          column={{ xs: 1, sm: 2, md: 3 }}
        >
          <Descriptions.Item label="Mã nhân viên">
            <Text strong style={{ color: '#008080' }}>
              {currentUser?.nhanVienId || user?.nhanVienId}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="Tên đăng nhập">
            {currentUser?.tenDangNhap || user?.tenDangNhap}
          </Descriptions.Item>
          <Descriptions.Item label="Vai trò hệ thống">
            <Tag color="geekblue" style={{ fontWeight: 600 }}>
              {currentUser?.tenVaiTro || user?.tenVaiTro}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="Họ và tên">
            {currentUser?.hoTen || user?.hoTen}
          </Descriptions.Item>
          <Descriptions.Item label="Chức vụ">
            {currentUser?.chucVu || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="Đơn vị / Bộ phận">
            {currentUser?.tenDonVi || '—'}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Card style={{ borderRadius: 10 }}>
        <Tabs
          defaultActiveKey="1"
          items={[
            {
              key: '1',
              label: (
                <span>
                  <UserOutlined /> Cập nhật Liên hệ
                </span>
              ),
              children: (
                <div style={{ maxWidth: 500, padding: '10px 0' }}>
                  <Form form={profileForm} layout="vertical" onFinish={handleUpdateProfile}>
                    <Form.Item
                      name="hoTen"
                      label="Họ và tên"
                      rules={[{ required: true, message: 'Vui lòng nhập họ tên!' }]}
                    >
                      <Input placeholder="Nhập họ và tên" />
                    </Form.Item>
                    <Form.Item name="soDienThoai" label="Số điện thoại liên hệ">
                      <Input placeholder="Ví dụ: 0912345678" />
                    </Form.Item>
                    <Form.Item name="email" label="Địa chỉ Email">
                      <Input placeholder="Ví dụ: nhanvien@nhamay.vn" />
                    </Form.Item>
                    <Form.Item>
                      <Button
                        type="primary"
                        htmlType="submit"
                        icon={<SaveOutlined />}
                        loading={updateLoading}
                        style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                      >
                        Lưu thay đổi
                      </Button>
                    </Form.Item>
                  </Form>
                </div>
              ),
            },
            {
              key: '2',
              label: (
                <span>
                  <KeyOutlined /> Đổi Mật khẩu
                </span>
              ),
              children: (
                <div style={{ maxWidth: 500, padding: '10px 0' }}>
                  <Form form={passwordForm} layout="vertical" onFinish={handleChangePassword}>
                    <Form.Item
                      name="matKhauCu"
                      label="Mật khẩu hiện tại"
                      rules={[{ required: true, message: 'Vui lòng nhập mật khẩu cũ!' }]}
                    >
                      <Input.Password placeholder="Nhập mật khẩu cũ" />
                    </Form.Item>
                    <Form.Item
                      name="matKhauMoi"
                      label="Mật khẩu mới (tối thiểu 6 ký tự)"
                      rules={[
                        { required: true, message: 'Vui lòng nhập mật khẩu mới!' },
                        { min: 6, message: 'Mật khẩu phải có ít nhất 6 ký tự!' },
                      ]}
                    >
                      <Input.Password placeholder="Nhập mật khẩu mới" />
                    </Form.Item>
                    <Form.Item
                      name="xacNhanMatKhau"
                      label="Xác nhận mật khẩu mới"
                      rules={[{ required: true, message: 'Vui lòng xác nhận mật khẩu mới!' }]}
                    >
                      <Input.Password placeholder="Nhập lại mật khẩu mới" />
                    </Form.Item>
                    <Form.Item>
                      <Button
                        type="primary"
                        htmlType="submit"
                        icon={<LockOutlined />}
                        loading={passwordLoading}
                        style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                      >
                        Cập nhật Mật khẩu
                      </Button>
                    </Form.Item>
                  </Form>
                </div>
              ),
            },
            {
              key: '3',
              label: (
                <span>
                  <SafetyCertificateOutlined /> Quyền hạn tài khoản (
                  {currentUser?.permissions.length || user?.permissions?.length || 0})
                </span>
              ),
              children: (
                <div style={{ padding: '10px 0' }}>
                  <Paragraph type="secondary">
                    Các chức năng được phép truy cập theo vai trò hiện tại:{' '}
                    <Text strong>{currentUser?.tenVaiTro || user?.tenVaiTro}</Text>
                  </Paragraph>
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    {(currentUser?.permissions || user?.permissions || []).map((perm) => (
                      <div
                        key={perm}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '8px 12px',
                          background: '#f8fafc',
                          borderRadius: 6,
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <CheckCircleOutlined style={{ color: '#008080', fontSize: 16 }} />
                        <Text>{PermissionLabelMap[perm] || perm}</Text>
                      </div>
                    ))}
                  </Space>
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};
