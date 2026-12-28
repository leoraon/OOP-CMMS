import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Card,
  Row,
  Col,
  Typography,
  Button,
  Tag,
  Statistic,
  Table,
  Space,
  Progress,
  Badge,
  Empty,
  Spin,
  Tabs,
  Tooltip,
  Modal,
  Descriptions,
} from 'antd';
import {
  SettingOutlined,
  AppstoreOutlined,
  ToolOutlined,
  ScheduleOutlined,
  InboxOutlined,
  BarChartOutlined,
  ReloadOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  ThunderboltOutlined,
  AlertOutlined,
  RightOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useAuthStore } from '../../store/authStore';
import { reportApi } from '../../api/reportApi';
import {
  DonViChuKyLabelMap,
  MaQuyen,
  TrangThaiHanKeHoachMetaMap,
  TrangThaiLenhMetaMap,
  getLoaiPhuTungMeta,
  getStatusMeta,
} from '../../types/common';
import { DashboardSummaryDto } from '../../types/inventoryReport';
import {
  KeHoachBaoTriDto,
  ThietBiListDto,
  YeuCauBaoTriDto,
} from '../../types/equipmentMaintenance';
import { PhuTungDto } from '../../types/catalog';

type AlertDetailState =
  | { type: 'stopped'; item: ThietBiListDto }
  | { type: 'sla'; item: YeuCauBaoTriDto }
  | { type: 'pm'; item: KeHoachBaoTriDto }
  | { type: 'stock'; item: PhuTungDto }
  | null;

const { Title, Text, Paragraph } = Typography;

interface SystemFeatureCard {
  key: string;
  title: string;
  icon: React.ReactNode;
  route: string;
  color: string;
  isReady: boolean;
  hasAccess: boolean;
}

export const DashboardView: React.FC = () => {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuthStore();

  const canViewRealtimeKpi = hasPermission(
    MaQuyen.KPI_MONITOR,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.REPORT_MAINTENANCE_VIEW,
    MaQuyen.WO_CREATE_DISPATCH
  );

  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [activeAlertTab, setActiveAlertTab] = useState<string>('stopped');
  const [alertDetail, setAlertDetail] = useState<AlertDetailState>(null);

  const loadDashboardSummary = async () => {
    if (!canViewRealtimeKpi) return;
    setLoading(true);
    try {
      const res = await reportApi.getDashboardSummary();
      if (res.success && res.data) {
        const data = res.data;
        setSummary(data);
        setLastUpdated(dayjs().format('DD/MM/YYYY HH:mm:ss'));
        if (data.mayDangDungSuCo.length > 0) setActiveAlertTab('stopped');
        else if (data.yeuCauQuaHanPhanHoi.length > 0) setActiveAlertTab('sla');
        else if (data.keHoachQuaHan.length > 0) setActiveAlertTab('pm');
        else if (data.phuTungDuoiToiThieu.length > 0) setActiveAlertTab('stock');
      }
    } catch {
      // Bỏ qua nếu vai trò hiện tại không có quyền gọi API dashboard
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardSummary();
  }, [canViewRealtimeKpi]);

  const totalWorkOrders = useMemo(() => {
    if (!summary) return 0;
    return summary.coCauLenhTheoTrangThai.reduce((acc, x) => acc + x.soLuong, 0);
  }, [summary]);

  const totalAlertsCount = useMemo(() => {
    if (!summary) return 0;
    return (
      summary.mayDangDungSuCo.length +
      summary.yeuCauQuaHanPhanHoi.length +
      summary.keHoachQuaHan.length +
      summary.phuTungDuoiToiThieu.length
    );
  }, [summary]);

  const FEATURE_CARDS: SystemFeatureCard[] = [
    {
      key: 'system',
      title: 'Quản trị hệ thống',
      icon: <SettingOutlined style={{ fontSize: 26, color: '#1890ff' }} />,
      route: '/system',
      color: '#1890ff',
      isReady: true,
      hasAccess: hasPermission(
        MaQuyen.USER_MANAGE,
        MaQuyen.ACCOUNT_APPROVE,
        MaQuyen.ROLE_MANAGE,
        MaQuyen.AUDIT_VIEW,
        MaQuyen.SYSTEM_CONFIG
      ),
    },
    {
      key: 'catalog',
      title: 'Quản lý danh mục',
      icon: <AppstoreOutlined style={{ fontSize: 26, color: '#722ed1' }} />,
      route: '/catalog',
      color: '#722ed1',
      isReady: true,
      hasAccess: hasPermission(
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
      key: 'equipment',
      title: 'Tài sản thiết bị',
      icon: <ToolOutlined style={{ fontSize: 26, color: '#008080' }} />,
      route: '/equipment',
      color: '#008080',
      isReady: true,
      hasAccess: hasPermission(
        MaQuyen.DEVICE_MANAGE,
        MaQuyen.DEVICE_STATUS_VIEW,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.KPI_MONITOR,
        MaQuyen.WO_EXECUTE,
        MaQuyen.REQUEST_CREATE
      ),
    },
    {
      key: 'maintenance',
      title: 'Vận hành bảo trì',
      icon: <ScheduleOutlined style={{ fontSize: 26, color: '#fa8c16' }} />,
      route: '/maintenance',
      color: '#fa8c16',
      isReady: true,
      hasAccess: hasPermission(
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
      key: 'inventory',
      title: 'Kho phụ tùng & vật tư',
      icon: <InboxOutlined style={{ fontSize: 26, color: '#13c2c2' }} />,
      route: '/inventory',
      color: '#13c2c2',
      isReady: true,
      hasAccess: hasPermission(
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
      key: 'reports',
      title: 'Báo cáo & Thống kê',
      icon: <BarChartOutlined style={{ fontSize: 26, color: '#eb2f96' }} />,
      route: '/reports',
      color: '#eb2f96',
      isReady: true,
      hasAccess: hasPermission(
        MaQuyen.KPI_MONITOR,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.REPORT_MAINTENANCE_VIEW,
        MaQuyen.WO_CREATE_DISPATCH
      ),
    },
  ];

  const visibleFeatureCards = FEATURE_CARDS.filter((card) => card.hasAccess);

  const alertNavMap: Record<string, { label: string; route: string }> = {
    stopped: { label: 'Hồ sơ máy →', route: '/equipment' },
    sla: { label: 'Xử lý ngay →', route: '/maintenance' },
    pm: { label: 'Xem kế hoạch →', route: '/maintenance' },
    stock: { label: 'Bổ sung kho →', route: '/inventory' },
  };

  const activeAlertNav = alertNavMap[activeAlertTab] || alertNavMap.stopped;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Banner chào mừng gọn */}
      <Card
        style={{
          background: 'linear-gradient(135deg, #071224 0%, #0f294a 100%)',
          borderRadius: 10,
          border: 'none',
          boxShadow: '0 3px 10px rgba(0,0,0,0.12)',
        }}
        styles={{ body: { padding: '14px 22px' } }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div>
            <Title level={4} style={{ color: '#ffffff', margin: 0, fontWeight: 700 }}>
              Xin chào, {user?.hoTen}!
            </Title>
            <Text style={{ color: '#cbd5e1', fontSize: 13 }}>
              Vai trò{' '}
              <Tag color="cyan" style={{ fontSize: 12, fontWeight: 600, marginInline: 4 }}>
                {user?.tenVaiTro}
              </Tag>
              {(user as any)?.tenDonVi ? `• ${(user as any).tenDonVi}` : ''}
            </Text>
          </div>

          {canViewRealtimeKpi && (
            <Space>
              {lastUpdated && (
                <Text style={{ color: '#94a3b8', fontSize: 12 }}>
                  Cập nhật: {lastUpdated}
                </Text>
              )}
              <Button
                size="small"
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={loadDashboardSummary}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  color: '#fff',
                  borderColor: 'rgba(255,255,255,0.25)',
                }}
              >
                Làm mới KPI
              </Button>
            </Space>
          )}
        </div>
      </Card>

      {/* Dải truy cập nhanh Phân hệ gọn 1 hàng */}
      <Card
        size="small"
        style={{ borderRadius: 10 }}
        styles={{ body: { padding: '10px 14px' } }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <Text strong style={{ color: '#0f294a', fontSize: 13, marginRight: 4 }}>
            Phân hệ nhanh:
          </Text>
          {visibleFeatureCards.map((card) => {
            const canClick = card.isReady && card.hasAccess;
            return (
              <Button
                key={card.key}
                size="small"
                disabled={!canClick}
                onClick={() => canClick && navigate(card.route)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  borderColor: `${card.color}40`,
                  background: `${card.color}0a`,
                  color: '#1e293b',
                  fontWeight: 500,
                }}
              >
                <span style={{ color: card.color, display: 'inline-flex', fontSize: 14 }}>
                  {React.cloneElement(card.icon as React.ReactElement<any>, {
                    style: { fontSize: 14, color: card.color },
                  })}
                </span>
                <span>{card.title}</span>
                <RightOutlined style={{ fontSize: 10, color: card.color }} />
              </Button>
            );
          })}
        </div>
      </Card>

      {/* ========================================================================
          DASHBOARD REALTIME (KPI COMPACT + CẢNH BÁO NGUY CẤP DẠNG TAB FULL WIDTH)
          ======================================================================== */}
      {canViewRealtimeKpi && (
        <Spin spinning={loading}>
          {summary && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* 6.1.1: 6 KPI gọn */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 8,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <Title level={5} style={{ color: '#0f294a', margin: 0 }}>
                    Chỉ số vận hành tháng {dayjs().format('MM/YYYY')}
                  </Title>
                  <Button
                    type="link"
                    size="small"
                    icon={<BarChartOutlined />}
                    style={{ color: '#008080', fontWeight: 600, paddingRight: 0 }}
                    onClick={() => navigate('/reports')}
                  >
                    7 báo cáo quản trị (BC1–BC7) →
                  </Button>
                </div>

                <Row gutter={[12, 12]}>
                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{ borderRadius: 8, borderTop: '3px solid #52c41a', height: '100%' }}
                      styles={{ body: { padding: '10px 12px' } }}
                    >
                      <Statistic
                        title="Đã bảo trì kỳ này"
                        value={summary.soMayDaBaoTriTrongThang}
                        suffix={`/ ${summary.tongSoThietBi}`}
                        valueStyle={{ color: '#389e0d', fontWeight: 700, fontSize: 20 }}
                        prefix={<CheckCircleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{ borderRadius: 8, borderTop: '3px solid #1890ff', height: '100%' }}
                      styles={{ body: { padding: '10px 12px' } }}
                    >
                      <Statistic
                        title="Chưa bảo trì kỳ này"
                        value={summary.soMayChuaBaoTriTrongThang}
                        suffix="máy"
                        valueStyle={{ color: '#096dd9', fontWeight: 700, fontSize: 20 }}
                        prefix={<ClockCircleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{ borderRadius: 8, borderTop: '3px solid #f5222d', height: '100%' }}
                      styles={{ body: { padding: '10px 12px' } }}
                    >
                      <Statistic
                        title="Quá hạn PM"
                        value={summary.soMayQuaHanPM}
                        suffix="máy"
                        valueStyle={{
                          color: summary.soMayQuaHanPM > 0 ? '#cf1322' : '#389e0d',
                          fontWeight: 700,
                          fontSize: 20,
                        }}
                        prefix={<ExclamationCircleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{ borderRadius: 8, borderTop: '3px solid #722ed1', height: '100%' }}
                      styles={{ body: { padding: '10px 12px' } }}
                    >
                      <Statistic
                        title="Tổng lệnh bảo trì"
                        value={totalWorkOrders}
                        suffix="lệnh"
                        valueStyle={{ color: '#531dab', fontWeight: 700, fontSize: 20 }}
                        prefix={<ScheduleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{ borderRadius: 8, borderTop: '3px solid #faad14', height: '100%' }}
                      styles={{ body: { padding: '10px 12px' } }}
                    >
                      <Statistic
                        title="Phụ tùng dưới min"
                        value={summary.soPhuTungDuoiToiThieu}
                        suffix={`/ ${summary.tongPhuTung}`}
                        valueStyle={{
                          color: summary.soPhuTungDuoiToiThieu > 0 ? '#d46b08' : '#389e0d',
                          fontWeight: 700,
                          fontSize: 20,
                        }}
                        prefix={<InboxOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{ borderRadius: 8, borderTop: '3px solid #eb2f96', height: '100%' }}
                      styles={{ body: { padding: '10px 12px' } }}
                    >
                      <Statistic
                        title="Tổng giờ dừng máy"
                        value={summary.tongGioDungMayTrongThang}
                        precision={2}
                        suffix="giờ"
                        valueStyle={{
                          color: summary.tongGioDungMayTrongThang > 0 ? '#c41d7f' : '#389e0d',
                          fontWeight: 700,
                          fontSize: 20,
                        }}
                        prefix={<ThunderboltOutlined />}
                      />
                    </Card>
                  </Col>
                </Row>
              </div>

              {/* Cơ cấu lệnh & Tồn kho gọn trong 1 hàng */}
              <Row gutter={[12, 12]}>
                <Col xs={24} lg={16}>
                  <Card
                    size="small"
                    title={
                      <Space>
                        <ScheduleOutlined style={{ color: '#008080' }} />
                        <span>Cơ cấu lệnh theo trạng thái ({totalWorkOrders})</span>
                      </Space>
                    }
                    extra={
                      <Button type="link" size="small" onClick={() => navigate('/maintenance')}>
                        Điều phối lệnh →
                      </Button>
                    }
                    style={{ borderRadius: 8, height: '100%' }}
                    styles={{ body: { padding: '10px 12px' } }}
                  >
                    {summary.coCauLenhTheoTrangThai.length === 0 ? (
                      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lệnh bảo trì" />
                    ) : (
                      <Row gutter={[8, 8]}>
                        {summary.coCauLenhTheoTrangThai.map((item) => {
                          const meta = TrangThaiLenhMetaMap[item.trangThai] || {
                            text: item.trangThai,
                            color: 'default',
                          };
                          const pct =
                            totalWorkOrders > 0
                              ? Math.round((item.soLuong * 100) / totalWorkOrders)
                              : 0;
                          return (
                            <Col xs={12} sm={8} md={6} key={item.trangThai}>
                              <div
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: 6,
                                  background: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: 2,
                                  }}
                                >
                                  <Tag color={meta.color} style={{ margin: 0, fontSize: 11 }}>
                                    {meta.text}
                                  </Tag>
                                  <Text strong style={{ fontSize: 14 }}>
                                    {item.soLuong}
                                  </Text>
                                </div>
                                <Progress
                                  percent={pct}
                                  size="small"
                                  showInfo={false}
                                  strokeColor="#008080"
                                />
                              </div>
                            </Col>
                          );
                        })}
                      </Row>
                    )}
                  </Card>
                </Col>

                <Col xs={24} lg={8}>
                  <Card
                    size="small"
                    title={
                      <Space>
                        <InboxOutlined style={{ color: '#008080' }} />
                        <span>An toàn tồn kho phụ tùng</span>
                      </Space>
                    }
                    extra={
                      <Button type="link" size="small" onClick={() => navigate('/inventory')}>
                        Quản lý kho →
                      </Button>
                    }
                    style={{ borderRadius: 8, height: '100%' }}
                    styles={{ body: { padding: '10px 14px' } }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Text type="secondary" style={{ fontSize: 13 }}>Tổng danh mục:</Text>
                        <Text strong>{summary.tongPhuTung} mã</Text>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Text type="secondary" style={{ fontSize: 13 }}>Đạt mức an toàn:</Text>
                        <Tag color="success" style={{ margin: 0 }}>
                          {Math.max(0, summary.tongPhuTung - summary.soPhuTungDuoiToiThieu)} mã
                        </Tag>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Text type="secondary" style={{ fontSize: 13 }}>Dưới mức tối thiểu:</Text>
                        <Tag
                          color={summary.soPhuTungDuoiToiThieu > 0 ? 'error' : 'default'}
                          style={{ margin: 0, fontWeight: 600 }}
                        >
                          {summary.soPhuTungDuoiToiThieu} mã
                        </Tag>
                      </div>
                      <Progress
                        percent={
                          summary.tongPhuTung > 0
                            ? Math.round(
                                ((summary.tongPhuTung - summary.soPhuTungDuoiToiThieu) * 100) /
                                  summary.tongPhuTung
                              )
                            : 100
                        }
                        status={summary.soPhuTungDuoiToiThieu > 0 ? 'exception' : 'success'}
                      />
                    </div>
                  </Card>
                </Col>
              </Row>

              {/* Nhắc Trưởng BP rà soát các báo cáo sự cố đang dùng mã dự phòng LOI-CHUA-PHAN-LOAI */}
              {(summary.soBaoCaoChuaPhanLoai ?? 0) > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ borderRadius: 8 }}
                  message={`Có ${summary.soBaoCaoChuaPhanLoai} phiếu sự cố chưa phân loại mã lỗi (LOI-CHUA-PHAN-LOAI)`}
                  description="Trưởng bộ phận bảo trì cần rà soát định kỳ để tạo mã lỗi mới (nếu cần) và gán lại mã lỗi chuẩn hóa cho các báo cáo sự cố này nhằm đảm bảo chính xác báo cáo BC4 và Kho tri thức."
                  action={
                    <Button
                      size="small"
                      type="primary"
                      style={{ backgroundColor: '#d97706', borderColor: '#d97706' }}
                      onClick={() => navigate('/knowledge?tab=review&maLoi=LOI-CHUA-PHAN-LOAI')}
                    >
                      Rà soát &amp; gán mã lỗi →
                    </Button>
                  }
                />
              )}

              {/* 6.1.2: 1 KHUNG TAB CẢNH BÁO NGUY CẤP TOÀN CHIỀU RỘNG */}
              <Card
                size="small"
                title={
                  <Space>
                    <AlertOutlined style={{ color: '#cf1322', fontSize: 16 }} />
                    <Text strong style={{ color: '#0f294a', fontSize: 15 }}>
                      Trung tâm Cảnh báo Nguy cấp Toàn nhà máy
                    </Text>
                    <Badge
                      count={totalAlertsCount}
                      showZero
                      style={{
                        backgroundColor: totalAlertsCount > 0 ? '#cf1322' : '#52c41a',
                      }}
                    />
                  </Space>
                }
                extra={
                  <Space size={8}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Bấm vào từng dòng để xem nội dung đầy đủ
                    </Text>
                    <Button
                      type="link"
                      size="small"
                      style={{ fontWeight: 600 }}
                      onClick={() => navigate(activeAlertNav.route)}
                    >
                      {activeAlertNav.label}
                    </Button>
                  </Space>
                }
                style={{
                  borderRadius: 10,
                  borderTop: totalAlertsCount > 0 ? '3px solid #cf1322' : '3px solid #52c41a',
                }}
                styles={{ body: { padding: '6px 14px 12px 14px' } }}
              >
                <Tabs
                  activeKey={activeAlertTab}
                  onChange={setActiveAlertTab}
                  size="small"
                  items={[
                    {
                      key: 'stopped',
                      label: (
                        <Space size={6}>
                          <span>Thiết bị dừng sự cố</span>
                          <Badge
                            count={summary.mayDangDungSuCo.length}
                            showZero
                            color={summary.mayDangDungSuCo.length > 0 ? '#cf1322' : '#94a3b8'}
                          />
                        </Space>
                      ),
                      children: (
                        <Table<ThietBiListDto>
                          size="small"
                          rowKey="thietBiId"
                          scroll={{ x: 820 }}
                          pagination={{ pageSize: 5, hideOnSinglePage: true }}
                          dataSource={summary.mayDangDungSuCo}
                          locale={{ emptyText: 'Không có máy nào đang dừng do sự cố' }}
                          onRow={(record) => ({
                            onClick: () => setAlertDetail({ type: 'stopped', item: record }),
                            style: { cursor: 'pointer' },
                          })}
                          columns={[
                            {
                              title: 'Mã máy',
                              dataIndex: 'thietBiId',
                              width: 130,
                              render: (id: string) => (
                                <Text strong code style={{ color: '#cf1322', whiteSpace: 'nowrap' }}>
                                  {id}
                                </Text>
                              ),
                            },
                            {
                              title: 'Tên thiết bị',
                              dataIndex: 'tenThietBi',
                              ellipsis: true,
                              render: (name: string) => (
                                <Tooltip title={name}>
                                  <Text strong>{name}</Text>
                                </Tooltip>
                              ),
                            },
                            {
                              title: 'Model',
                              dataIndex: 'model',
                              width: 150,
                              ellipsis: true,
                              render: (m?: string) => (
                                <Tooltip title={m || '—'}>
                                  <span>{m || '—'}</span>
                                </Tooltip>
                              ),
                            },
                            {
                              title: 'Vị trí lắp đặt',
                              dataIndex: 'tenViTriLapDat',
                              width: 240,
                              ellipsis: true,
                              render: (loc: string) => (
                                <Tooltip title={loc}>
                                  <span>{loc}</span>
                                </Tooltip>
                              ),
                            },
                            {
                              title: 'Trạng thái',
                              dataIndex: 'trangThaiVanHanh',
                              width: 140,
                              render: (st: string) => {
                                const meta = getStatusMeta(st);
                                return <Tag color={meta.tagColor}>{meta.text}</Tag>;
                              },
                            },
                            {
                              title: '',
                              key: 'act',
                              width: 72,
                              align: 'center',
                              render: (_: any, r: ThietBiListDto) => (
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EyeOutlined />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAlertDetail({ type: 'stopped', item: r });
                                  }}
                                >
                                  Xem
                                </Button>
                              ),
                            },
                          ]}
                        />
                      ),
                    },
                    {
                      key: 'sla',
                      label: (
                        <Space size={6}>
                          <span>Yêu cầu quá hạn SLA</span>
                          <Badge
                            count={summary.yeuCauQuaHanPhanHoi.length}
                            showZero
                            color={summary.yeuCauQuaHanPhanHoi.length > 0 ? '#fa541c' : '#94a3b8'}
                          />
                        </Space>
                      ),
                      children: (
                        <Table<YeuCauBaoTriDto>
                          size="small"
                          rowKey="yeuCauId"
                          scroll={{ x: 860 }}
                          pagination={{ pageSize: 5, hideOnSinglePage: true }}
                          dataSource={summary.yeuCauQuaHanPhanHoi}
                          locale={{ emptyText: 'Không có yêu cầu nào quá hạn phản hồi SLA' }}
                          onRow={(record) => ({
                            onClick: () => setAlertDetail({ type: 'sla', item: record }),
                            style: { cursor: 'pointer' },
                          })}
                          columns={[
                            {
                              title: 'Số phiếu',
                              dataIndex: 'yeuCauId',
                              width: 150,
                              render: (id: string) => (
                                <Text strong code style={{ whiteSpace: 'nowrap' }}>
                                  {id}
                                </Text>
                              ),
                            },
                            {
                              title: 'Thiết bị',
                              dataIndex: 'tenThietBi',
                              width: 220,
                              ellipsis: true,
                              render: (name: string) => (
                                <Tooltip title={name}>
                                  <Text strong>{name}</Text>
                                </Tooltip>
                              ),
                            },
                            {
                              title: 'Triệu chứng sự cố',
                              dataIndex: 'moTaTrieuChung',
                              ellipsis: true,
                              render: (txt: string) => (
                                <Tooltip title={txt}>
                                  <Text type="secondary">{txt}</Text>
                                </Tooltip>
                              ),
                            },
                            {
                              title: 'Ưu tiên',
                              key: 'uuTien',
                              width: 105,
                              render: (_: any, r: YeuCauBaoTriDto) => (
                                <Tag color={r.maMauDeXuat}>{r.tenMucUuTienDeXuat}</Tag>
                              ),
                            },
                            {
                              title: 'Hạn phản hồi SLA',
                              dataIndex: 'hanPhanHoi',
                              width: 140,
                              render: (h: string) => (
                                <Text type="danger" strong style={{ whiteSpace: 'nowrap' }}>
                                  {dayjs(h).format('DD/MM/YYYY HH:mm')}
                                </Text>
                              ),
                            },
                            {
                              title: '',
                              key: 'act',
                              width: 72,
                              align: 'center',
                              render: (_: any, r: YeuCauBaoTriDto) => (
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EyeOutlined />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAlertDetail({ type: 'sla', item: r });
                                  }}
                                >
                                  Xem
                                </Button>
                              ),
                            },
                          ]}
                        />
                      ),
                    },
                    {
                      key: 'pm',
                      label: (
                        <Space size={6}>
                          <span>Kế hoạch PM quá hạn</span>
                          <Badge
                            count={summary.keHoachQuaHan.length}
                            showZero
                            color={summary.keHoachQuaHan.length > 0 ? '#faad14' : '#94a3b8'}
                          />
                        </Space>
                      ),
                      children: (
                        <Table<KeHoachBaoTriDto>
                          size="small"
                          rowKey="keHoachId"
                          scroll={{ x: 880 }}
                          pagination={{ pageSize: 5, hideOnSinglePage: true }}
                          dataSource={summary.keHoachQuaHan}
                          locale={{ emptyText: 'Không có kế hoạch định kỳ nào quá hạn' }}
                          onRow={(record) => ({
                            onClick: () => setAlertDetail({ type: 'pm', item: record }),
                            style: { cursor: 'pointer' },
                          })}
                          columns={[
                            {
                              title: 'Mã KH',
                              dataIndex: 'keHoachId',
                              width: 135,
                              render: (id: string) => (
                                <Text code style={{ whiteSpace: 'nowrap' }}>
                                  {id}
                                </Text>
                              ),
                            },
                            {
                              title: 'Tên kế hoạch',
                              dataIndex: 'tenKeHoach',
                              width: 240,
                              ellipsis: true,
                              render: (name: string) => (
                                <Tooltip title={name}>
                                  <Text strong>{name}</Text>
                                </Tooltip>
                              ),
                            },
                            {
                              title: 'Thiết bị & Chu kỳ',
                              key: 'thietBi',
                              ellipsis: true,
                              render: (_: any, k: KeHoachBaoTriDto) => {
                                const text = `${k.tenThietBi} (${k.thietBiId}) • ${k.giaTriChuKy} ${DonViChuKyLabelMap[k.donViChuKy] || k.donViChuKy}`;
                                return (
                                  <Tooltip title={text}>
                                    <Text type="secondary">{text}</Text>
                                  </Tooltip>
                                );
                              },
                            },
                            {
                              title: 'Hạn bảo trì',
                              key: 'han',
                              width: 115,
                              render: (_: any, k: KeHoachBaoTriDto) => (
                                <Text type="danger" strong style={{ whiteSpace: 'nowrap' }}>
                                  {dayjs(k.mocHanMoiNhat || k.ngayDenHanTiepTheo).format(
                                    'DD/MM/YYYY'
                                  )}
                                </Text>
                              ),
                            },
                            {
                              title: 'Tình trạng lệnh',
                              dataIndex: 'trangThaiHan',
                              width: 170,
                              render: (st: string) => {
                                const meta = TrangThaiHanKeHoachMetaMap[st] || {
                                  text: st,
                                  color: 'error',
                                };
                                return <Tag color={meta.color}>{meta.text}</Tag>;
                              },
                            },
                            {
                              title: '',
                              key: 'act',
                              width: 72,
                              align: 'center',
                              render: (_: any, r: KeHoachBaoTriDto) => (
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EyeOutlined />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAlertDetail({ type: 'pm', item: r });
                                  }}
                                >
                                  Xem
                                </Button>
                              ),
                            },
                          ]}
                        />
                      ),
                    },
                    {
                      key: 'stock',
                      label: (
                        <Space size={6}>
                          <span>Phụ tùng dưới tối thiểu</span>
                          <Badge
                            count={summary.phuTungDuoiToiThieu.length}
                            showZero
                            color={summary.phuTungDuoiToiThieu.length > 0 ? '#722ed1' : '#94a3b8'}
                          />
                        </Space>
                      ),
                      children: (
                        <Table<PhuTungDto>
                          size="small"
                          rowKey="phuTungId"
                          scroll={{ x: 820 }}
                          pagination={{ pageSize: 5, hideOnSinglePage: true }}
                          dataSource={summary.phuTungDuoiToiThieu}
                          locale={{ emptyText: 'Tất cả phụ tùng đều đảm bảo trên ngưỡng tối thiểu' }}
                          onRow={(record) => ({
                            onClick: () => setAlertDetail({ type: 'stock', item: record }),
                            style: { cursor: 'pointer' },
                          })}
                          columns={[
                            {
                              title: 'Mã PT',
                              dataIndex: 'phuTungId',
                              width: 140,
                              render: (id: string) => (
                                <Text code style={{ whiteSpace: 'nowrap' }}>
                                  {id}
                                </Text>
                              ),
                            },
                            {
                              title: 'Tên phụ tùng',
                              dataIndex: 'tenPhuTung',
                              ellipsis: true,
                              render: (name: string) => (
                                <Tooltip title={name}>
                                  <Text strong>{name}</Text>
                                </Tooltip>
                              ),
                            },
                            {
                              title: 'Phân loại',
                              dataIndex: 'loaiPhuTung',
                              width: 125,
                              render: (loai: string) => {
                                const loaiMeta = getLoaiPhuTungMeta(loai);
                                return <Tag color={loaiMeta.color}>{loaiMeta.text}</Tag>;
                              },
                            },
                            {
                              title: 'Tồn / Tối thiểu',
                              key: 'ton',
                              width: 155,
                              align: 'right',
                              render: (_: any, p: PhuTungDto) => (
                                <Tag color="error" style={{ fontWeight: 600 }}>
                                  {p.soLuongTonHienCo.toLocaleString('vi-VN')} / {p.mucTonToiThieu.toLocaleString('vi-VN')} {p.donViTinh}
                                </Tag>
                              ),
                            },
                            {
                              title: 'Khả dụng',
                              dataIndex: 'tonKhoKhaDung',
                              width: 110,
                              align: 'right',
                              render: (v: number, p: PhuTungDto) => (
                                <Text strong>
                                  {v.toLocaleString('vi-VN')} {p.donViTinh}
                                </Text>
                              ),
                            },
                            {
                              title: '',
                              key: 'act',
                              width: 72,
                              align: 'center',
                              render: (_: any, r: PhuTungDto) => (
                                <Button
                                  type="link"
                                  size="small"
                                  icon={<EyeOutlined />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAlertDetail({ type: 'stock', item: r });
                                  }}
                                >
                                  Xem
                                </Button>
                              ),
                            },
                          ]}
                        />
                      ),
                    },
                  ]}
                />
              </Card>

              <Modal
                open={alertDetail !== null}
                onCancel={() => setAlertDetail(null)}
                width={680}
                title={
                  alertDetail?.type === 'stopped'
                    ? `Chi tiết Thiết bị dừng sự cố (${alertDetail.item.thietBiId})`
                    : alertDetail?.type === 'sla'
                    ? `Chi tiết Yêu cầu báo hỏng quá hạn SLA (${alertDetail.item.yeuCauId})`
                    : alertDetail?.type === 'pm'
                    ? `Chi tiết Kế hoạch Bảo trì định kỳ quá hạn (${alertDetail.item.keHoachId})`
                    : alertDetail?.type === 'stock'
                    ? `Chi tiết Phụ tùng dưới ngưỡng tối thiểu (${alertDetail.item.phuTungId})`
                    : ''
                }
                footer={[
                  <Button key="close" onClick={() => setAlertDetail(null)}>
                    Đóng
                  </Button>,
                  <Button
                    key="go"
                    type="primary"
                    onClick={() => {
                      const targetRoute =
                        alertDetail?.type === 'stopped'
                          ? '/equipment'
                          : alertDetail?.type === 'stock'
                          ? '/inventory'
                          : '/maintenance';
                      setAlertDetail(null);
                      navigate(targetRoute);
                    }}
                  >
                    {alertDetail?.type === 'stopped'
                      ? 'Mở trang Thiết bị →'
                      : alertDetail?.type === 'stock'
                      ? 'Mở trang Kho phụ tùng →'
                      : 'Đi tới trang Xử lý →'}
                  </Button>,
                ]}
              >
                {alertDetail?.type === 'stopped' && (
                  <Descriptions bordered size="small" column={2} style={{ marginTop: 8 }}>
                    <Descriptions.Item label="Mã thiết bị" span={1}>
                      <Text strong code>{alertDetail.item.thietBiId}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Trạng thái" span={1}>
                      <Tag color={getStatusMeta(alertDetail.item.trangThaiVanHanh).tagColor}>
                        {getStatusMeta(alertDetail.item.trangThaiVanHanh).text}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="Tên thiết bị" span={2}>
                      <Text strong>{alertDetail.item.tenThietBi}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Nhóm thiết bị" span={1}>
                      {alertDetail.item.tenNhomThietBi}
                    </Descriptions.Item>
                    <Descriptions.Item label="Model / Serial" span={1}>
                      {alertDetail.item.model} • {alertDetail.item.serial}
                    </Descriptions.Item>
                    <Descriptions.Item label="Vị trí lắp đặt" span={2}>
                      {alertDetail.item.tenViTriLapDat}
                    </Descriptions.Item>
                    <Descriptions.Item label="Bộ phận quản lý" span={1}>
                      {alertDetail.item.tenBoPhanQuanLy}
                    </Descriptions.Item>
                    <Descriptions.Item label="Nhà sản xuất" span={1}>
                      {alertDetail.item.nhaSanXuat}
                    </Descriptions.Item>
                    <Descriptions.Item label="Ngày đưa vào SD" span={1}>
                      {dayjs(alertDetail.item.ngayDuaVaoSuDung).format('DD/MM/YYYY')}
                    </Descriptions.Item>
                    <Descriptions.Item label="Chu kỳ bảo trì" span={1}>
                      {alertDetail.item.chuKyBaoTriKhuyenNghiNgay.toLocaleString('vi-VN')} ngày
                    </Descriptions.Item>
                  </Descriptions>
                )}

                {alertDetail?.type === 'sla' && (
                  <Descriptions bordered size="small" column={2} style={{ marginTop: 8 }}>
                    <Descriptions.Item label="Số phiếu yêu cầu" span={1}>
                      <Text strong code>{alertDetail.item.yeuCauId}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Mức ưu tiên đề xuất" span={1}>
                      <Tag color={alertDetail.item.maMauDeXuat}>{alertDetail.item.tenMucUuTienDeXuat}</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="Thiết bị" span={2}>
                      <Text strong>{alertDetail.item.tenThietBi}</Text> ({alertDetail.item.thietBiId})
                    </Descriptions.Item>
                    <Descriptions.Item label="Người báo hỏng" span={1}>
                      {alertDetail.item.tenNguoiBao} ({alertDetail.item.nguoiBaoId})
                    </Descriptions.Item>
                    <Descriptions.Item label="Tình trạng máy" span={1}>
                      {alertDetail.item.mayDangDung ? (
                        <Tag color="red">Máy đang dừng sản xuất</Tag>
                      ) : (
                        <Tag color="blue">Máy vẫn vận hành tạm</Tag>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="Thời điểm gửi" span={1}>
                      {dayjs(alertDetail.item.thoiDiemGui).format('DD/MM/YYYY HH:mm')}
                    </Descriptions.Item>
                    <Descriptions.Item label="Hạn phản hồi SLA" span={1}>
                      <Text type="danger" strong>
                        {dayjs(alertDetail.item.hanPhanHoi).format('DD/MM/YYYY HH:mm')}
                      </Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Mô tả triệu chứng sự cố" span={2}>
                      <div style={{ whiteSpace: 'pre-wrap' }}>{alertDetail.item.moTaTrieuChung}</div>
                    </Descriptions.Item>
                    {alertDetail.item.nhanDinhNguyenNhanSoBo && (
                      <Descriptions.Item label="Nhận định sơ bộ" span={2}>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{alertDetail.item.nhanDinhNguyenNhanSoBo}</div>
                      </Descriptions.Item>
                    )}
                    {alertDetail.item.huongXuLy && (
                      <Descriptions.Item label="Hướng xử lý" span={2}>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{alertDetail.item.huongXuLy}</div>
                      </Descriptions.Item>
                    )}
                  </Descriptions>
                )}

                {alertDetail?.type === 'pm' && (
                  <Descriptions bordered size="small" column={2} style={{ marginTop: 8 }}>
                    <Descriptions.Item label="Mã kế hoạch" span={1}>
                      <Text strong code>{alertDetail.item.keHoachId}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Tình trạng" span={1}>
                      <Tag
                        color={
                          (TrangThaiHanKeHoachMetaMap[alertDetail.item.trangThaiHan] || { color: 'error' }).color
                        }
                      >
                        {(TrangThaiHanKeHoachMetaMap[alertDetail.item.trangThaiHan] || { text: alertDetail.item.trangThaiHan }).text}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="Tên kế hoạch" span={2}>
                      <Text strong>{alertDetail.item.tenKeHoach}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Thiết bị" span={2}>
                      {alertDetail.item.tenThietBi} ({alertDetail.item.thietBiId})
                    </Descriptions.Item>
                    <Descriptions.Item label="Mẫu checklist" span={2}>
                      {alertDetail.item.tenMauChecklist} ({alertDetail.item.mauChecklistId})
                    </Descriptions.Item>
                    <Descriptions.Item label="Chu kỳ" span={1}>
                      {alertDetail.item.giaTriChuKy}{' '}
                      {DonViChuKyLabelMap[alertDetail.item.donViChuKy] || alertDetail.item.donViChuKy}
                    </Descriptions.Item>
                    <Descriptions.Item label="Hạn bảo trì mới nhất" span={1}>
                      <Text type="danger" strong>
                        {dayjs(alertDetail.item.mocHanMoiNhat || alertDetail.item.ngayDenHanTiepTheo).format('DD/MM/YYYY')}
                      </Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Lệnh đang mở" span={1}>
                      {alertDetail.item.lenhDangMoId ? <Tag color="processing">{alertDetail.item.lenhDangMoId}</Tag> : 'Chưa sinh lệnh'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Hoàn thành gần nhất" span={1}>
                      {alertDetail.item.ngayHoanThanhGanNhat
                        ? dayjs(alertDetail.item.ngayHoanThanhGanNhat).format('DD/MM/YYYY')
                        : 'Chưa có'}
                    </Descriptions.Item>
                    {alertDetail.item.moTa && (
                      <Descriptions.Item label="Mô tả kế hoạch" span={2}>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{alertDetail.item.moTa}</div>
                      </Descriptions.Item>
                    )}
                  </Descriptions>
                )}

                {alertDetail?.type === 'stock' && (
                  <Descriptions bordered size="small" column={2} style={{ marginTop: 8 }}>
                    <Descriptions.Item label="Mã phụ tùng" span={1}>
                      <Text strong code>{alertDetail.item.phuTungId}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Phân loại" span={1}>
                      <Tag color={getLoaiPhuTungMeta(alertDetail.item.loaiPhuTung).color}>
                        {getLoaiPhuTungMeta(alertDetail.item.loaiPhuTung).text}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="Tên phụ tùng" span={2}>
                      <Text strong>{alertDetail.item.tenPhuTung}</Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Quy cách" span={2}>
                      {alertDetail.item.quyCach}
                    </Descriptions.Item>
                    <Descriptions.Item label="Tồn hiện có" span={1}>
                      <Text strong>
                        {alertDetail.item.soLuongTonHienCo.toLocaleString('vi-VN')} {alertDetail.item.donViTinh}
                      </Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Đang dự trù" span={1}>
                      {alertDetail.item.soLuongDangDuTru.toLocaleString('vi-VN')} {alertDetail.item.donViTinh}
                    </Descriptions.Item>
                    <Descriptions.Item label="Tồn khả dụng" span={1}>
                      <Text type="danger" strong>
                        {alertDetail.item.tonKhoKhaDung.toLocaleString('vi-VN')} {alertDetail.item.donViTinh}
                      </Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="Mức tồn tối thiểu" span={1}>
                      {alertDetail.item.mucTonToiThieu.toLocaleString('vi-VN')} {alertDetail.item.donViTinh}
                    </Descriptions.Item>
                    {alertDetail.item.moTa && (
                      <Descriptions.Item label="Ghi chú" span={2}>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{alertDetail.item.moTa}</div>
                      </Descriptions.Item>
                    )}
                  </Descriptions>
                )}
              </Modal>
            </div>
          )}
        </Spin>
      )}
    </div>
  );
};
