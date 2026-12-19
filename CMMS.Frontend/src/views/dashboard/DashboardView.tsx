import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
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
  Alert,
  Badge,
  Empty,
  Spin,
} from 'antd';
import {
  SettingOutlined,
  AppstoreOutlined,
  ToolOutlined,
  ScheduleOutlined,
  InboxOutlined,
  BarChartOutlined,
  ReloadOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  ThunderboltOutlined,
  AlertOutlined,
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

  const loadDashboardSummary = async () => {
    if (!canViewRealtimeKpi) return;
    setLoading(true);
    try {
      const res = await reportApi.getDashboardSummary();
      if (res.success && res.data) {
        setSummary(res.data);
        setLastUpdated(dayjs().format('DD/MM/YYYY HH:mm:ss'));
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Banner chào mừng */}
      <Card
        style={{
          background: 'linear-gradient(135deg, #071224 0%, #0f294a 100%)',
          borderRadius: 12,
          border: 'none',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        }}
        styles={{ body: { padding: '24px 30px' } }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <Title
              level={2}
              style={{ color: '#ffffff', margin: 0, fontWeight: 700 }}
            >
              Xin chào, {user?.hoTen}!
            </Title>
            <Paragraph
              style={{ color: '#cbd5e1', margin: '8px 0 0 0', fontSize: 14 }}
            >
              Bạn đang đăng nhập với vai trò{' '}
              <Tag color="cyan" style={{ fontSize: 13, fontWeight: 600 }}>
                {user?.tenVaiTro}
              </Tag>
              {(user as any)?.tenDonVi &&
                ` tại đơn vị ${(user as any).tenDonVi}`}
              . Hệ thống sẵn sàng cho công tác vận hành và giám sát bảo trì thiết bị.
            </Paragraph>
          </div>

          {canViewRealtimeKpi && (
            <Space>
              {lastUpdated && (
                <Text style={{ color: '#94a3b8', fontSize: 12 }}>
                  Cập nhật lúc: {lastUpdated}
                </Text>
              )}
              <Button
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

      {/* ========================================================================
          PHẦN 6.1: DASHBOARD REALTIME (6.1.1 KPI & 6.1.2 4 BẢNG CẢNH BÁO NGUY CẤP)
          ======================================================================== */}
      {canViewRealtimeKpi && (
        <Spin spinning={loading}>
          {summary && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* 6.1.1: Chỉ số vận hành, tiến độ bảo trì và thời gian dừng máy */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <Title level={4} style={{ color: '#0f294a', margin: 0 }}>
                    Chỉ số vận hành & Tiến độ bảo trì tức thời (Kỳ tháng{' '}
                    {dayjs().format('MM/YYYY')})
                  </Title>
                  <Button
                    type="link"
                    icon={<BarChartOutlined />}
                    style={{ color: '#008080', fontWeight: 600, paddingRight: 0 }}
                    onClick={() => navigate('/reports')}
                  >
                    Xem & Kết xuất 7 báo cáo quản trị (BC1–BC7) →
                  </Button>
                </div>

                <Row gutter={[16, 16]}>
                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #52c41a',
                        height: '100%',
                      }}
                    >
                      <Statistic
                        title="Thiết bị đã bảo trì trong kỳ"
                        value={summary.soMayDaBaoTriTrongThang}
                        suffix={`/ ${summary.tongSoThietBi} máy`}
                        valueStyle={{ color: '#389e0d', fontWeight: 700 }}
                        prefix={<CheckCircleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #1890ff',
                        height: '100%',
                      }}
                    >
                      <Statistic
                        title="Thiết bị chưa bảo trì trong kỳ"
                        value={summary.soMayChuaBaoTriTrongThang}
                        suffix="máy"
                        valueStyle={{ color: '#096dd9', fontWeight: 700 }}
                        prefix={<ClockCircleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #f5222d',
                        height: '100%',
                      }}
                    >
                      <Statistic
                        title="Thiết bị quá hạn định kỳ (PM)"
                        value={summary.soMayQuaHanPM}
                        suffix="máy"
                        valueStyle={{
                          color:
                            summary.soMayQuaHanPM > 0 ? '#cf1322' : '#389e0d',
                          fontWeight: 700,
                        }}
                        prefix={<ExclamationCircleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #722ed1',
                        height: '100%',
                      }}
                    >
                      <Statistic
                        title="Tổng lệnh bảo trì hệ thống"
                        value={totalWorkOrders}
                        suffix="lệnh"
                        valueStyle={{ color: '#531dab', fontWeight: 700 }}
                        prefix={<ScheduleOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #faad14',
                        height: '100%',
                      }}
                    >
                      <Statistic
                        title="Phụ tùng dưới mức tối thiểu"
                        value={summary.soPhuTungDuoiToiThieu}
                        suffix={`/ ${summary.tongPhuTung} mã`}
                        valueStyle={{
                          color:
                            summary.soPhuTungDuoiToiThieu > 0
                              ? '#d46b08'
                              : '#389e0d',
                          fontWeight: 700,
                        }}
                        prefix={<InboxOutlined />}
                      />
                    </Card>
                  </Col>

                  <Col xs={12} sm={8} lg={4}>
                    <Card
                      size="small"
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #eb2f96',
                        height: '100%',
                      }}
                    >
                      <Statistic
                        title="Tổng giờ dừng máy toàn nhà máy"
                        value={summary.tongGioDungMayTrongThang}
                        precision={2}
                        suffix="giờ"
                        valueStyle={{
                          color:
                            summary.tongGioDungMayTrongThang > 0
                              ? '#c41d7f'
                              : '#389e0d',
                          fontWeight: 700,
                        }}
                        prefix={<ThunderboltOutlined />}
                      />
                    </Card>
                  </Col>
                </Row>
              </div>

              {/* Cơ cấu lệnh bảo trì theo trạng thái & Tiến độ tồn kho */}
              <Row gutter={[16, 16]}>
                <Col xs={24} lg={16}>
                  <Card
                    size="small"
                    title={
                      <Space>
                        <ScheduleOutlined style={{ color: '#008080' }} />
                        <span>
                          Cơ cấu lệnh bảo trì theo trạng thái ({totalWorkOrders}{' '}
                          lệnh)
                        </span>
                      </Space>
                    }
                    extra={
                      <Button
                        type="link"
                        size="small"
                        onClick={() => navigate('/maintenance')}
                      >
                        Điều phối lệnh →
                      </Button>
                    }
                    style={{ borderRadius: 10, height: '100%' }}
                  >
                    {summary.coCauLenhTheoTrangThai.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Chưa có lệnh bảo trì"
                      />
                    ) : (
                      <Row gutter={[12, 12]}>
                        {summary.coCauLenhTheoTrangThai.map((item) => {
                          const meta = TrangThaiLenhMetaMap[item.trangThai] || {
                            text: item.trangThai,
                            color: 'default',
                          };
                          const pct =
                            totalWorkOrders > 0
                              ? Math.round(
                                  (item.soLuong * 100) / totalWorkOrders
                                )
                              : 0;
                          return (
                            <Col xs={12} sm={8} md={6} key={item.trangThai}>
                              <div
                                style={{
                                  padding: '10px 12px',
                                  borderRadius: 8,
                                  background: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: 6,
                                  }}
                                >
                                  <Tag color={meta.color} style={{ margin: 0 }}>
                                    {meta.text}
                                  </Tag>
                                  <Text strong style={{ fontSize: 16 }}>
                                    {item.soLuong}
                                  </Text>
                                </div>
                                <Progress
                                  percent={pct}
                                  size="small"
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
                        <span>Tình trạng an toàn tồn kho phụ tùng</span>
                      </Space>
                    }
                    extra={
                      <Button
                        type="link"
                        size="small"
                        onClick={() => navigate('/inventory')}
                      >
                        Quản lý kho →
                      </Button>
                    }
                    style={{ borderRadius: 10, height: '100%' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Text>Tổng danh mục phụ tùng quản lý:</Text>
                        <Text strong>{summary.tongPhuTung} mã vật tư</Text>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Text>Mã đảm bảo trên ngưỡng tối thiểu:</Text>
                        <Tag color="success" style={{ margin: 0 }}>
                          {Math.max(
                            0,
                            summary.tongPhuTung - summary.soPhuTungDuoiToiThieu
                          )}{' '}
                          mã
                        </Tag>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Text>Mã chạm / dưới mức tồn tối thiểu:</Text>
                        <Tag
                          color={
                            summary.soPhuTungDuoiToiThieu > 0
                              ? 'error'
                              : 'default'
                          }
                          style={{ margin: 0, fontWeight: 600 }}
                        >
                          {summary.soPhuTungDuoiToiThieu} mã
                        </Tag>
                      </div>
                      <Progress
                        percent={
                          summary.tongPhuTung > 0
                            ? Math.round(
                                ((summary.tongPhuTung -
                                  summary.soPhuTungDuoiToiThieu) *
                                  100) /
                                  summary.tongPhuTung
                              )
                            : 100
                        }
                        status={
                          summary.soPhuTungDuoiToiThieu > 0
                            ? 'exception'
                            : 'success'
                        }
                      />
                    </div>
                  </Card>
                </Col>
              </Row>

              {/* 6.1.2: 4 BẢNG CẢNH BÁO NGUY CẤP TẬP TRUNG */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 12,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <Space>
                    <AlertOutlined style={{ color: '#cf1322', fontSize: 20 }} />
                    <Title level={4} style={{ color: '#0f294a', margin: 0 }}>
                      Trung tâm Cảnh báo Nguy cấp Toàn nhà máy
                    </Title>
                    <Badge
                      count={totalAlertsCount}
                      showZero
                      style={{
                        backgroundColor:
                          totalAlertsCount > 0 ? '#cf1322' : '#52c41a',
                      }}
                    />
                  </Space>
                  {totalAlertsCount === 0 && (
                    <Tag icon={<CheckCircleOutlined />} color="success">
                      Toàn bộ thiết bị, SLA, kế hoạch PM và tồn kho đang ở trạng thái an toàn
                    </Tag>
                  )}
                </div>

                <Row gutter={[16, 16]}>
                  {/* Bảng cảnh báo 1: Máy đang dừng do sự cố */}
                  <Col xs={24} lg={12}>
                    <Card
                      size="small"
                      title={
                        <Space>
                          <Tag color="error" style={{ margin: 0 }}>
                            1
                          </Tag>
                          <Text strong style={{ color: '#cf1322' }}>
                            Thiết bị đang dừng do sự cố (
                            {summary.mayDangDungSuCo.length})
                          </Text>
                        </Space>
                      }
                      extra={
                        <Button
                          type="link"
                          size="small"
                          onClick={() => navigate('/equipment')}
                        >
                          Hồ sơ máy →
                        </Button>
                      }
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #f5222d',
                        height: '100%',
                      }}
                    >
                      <Table<ThietBiListDto>
                        size="small"
                        rowKey="thietBiId"
                        pagination={{ pageSize: 4 }}
                        dataSource={summary.mayDangDungSuCo}
                        locale={{
                          emptyText: 'Không có máy nào đang dừng do sự cố',
                        }}
                        columns={[
                          {
                            title: 'Mã máy',
                            dataIndex: 'thietBiId',
                            width: 110,
                            render: (id: string) => (
                              <Text strong code style={{ color: '#cf1322' }}>
                                {id}
                              </Text>
                            ),
                          },
                          {
                            title: 'Tên thiết bị',
                            dataIndex: 'tenThietBi',
                            render: (name: string) => <Text strong>{name}</Text>,
                          },
                          {
                            title: 'Vị trí lắp đặt',
                            dataIndex: 'tenViTriLapDat',
                            width: 140,
                          },
                          {
                            title: 'Trạng thái',
                            dataIndex: 'trangThaiVanHanh',
                            width: 130,
                            render: (st: string) => {
                              const meta = getStatusMeta(st);
                              return <Tag color={meta.tagColor}>{meta.text}</Tag>;
                            },
                          },
                        ]}
                      />
                    </Card>
                  </Col>

                  {/* Bảng cảnh báo 2: Yêu cầu báo hỏng quá hạn phản hồi SLA */}
                  <Col xs={24} lg={12}>
                    <Card
                      size="small"
                      title={
                        <Space>
                          <Tag color="volcano" style={{ margin: 0 }}>
                            2
                          </Tag>
                          <Text strong style={{ color: '#d4380d' }}>
                            Yêu cầu báo hỏng quá hạn phản hồi SLA (
                            {summary.yeuCauQuaHanPhanHoi.length})
                          </Text>
                        </Space>
                      }
                      extra={
                        <Button
                          type="link"
                          size="small"
                          onClick={() => navigate('/maintenance')}
                        >
                          Xử lý ngay →
                        </Button>
                      }
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #fa541c',
                        height: '100%',
                      }}
                    >
                      <Table<YeuCauBaoTriDto>
                        size="small"
                        rowKey="yeuCauId"
                        pagination={{ pageSize: 4 }}
                        dataSource={summary.yeuCauQuaHanPhanHoi}
                        locale={{
                          emptyText: 'Không có yêu cầu nào quá hạn phản hồi SLA',
                        }}
                        columns={[
                          {
                            title: 'Số phiếu',
                            dataIndex: 'yeuCauId',
                            width: 120,
                            render: (id: string) => (
                              <Text strong code>
                                {id}
                              </Text>
                            ),
                          },
                          {
                            title: 'Thiết bị & Triệu chứng',
                            key: 'thietBi',
                            render: (_: any, r: YeuCauBaoTriDto) => (
                              <div>
                                <Text strong>{r.tenThietBi}</Text>
                                <div
                                  style={{ fontSize: 12, color: '#64748b' }}
                                >
                                  {r.moTaTrieuChung}
                                </div>
                              </div>
                            ),
                          },
                          {
                            title: 'Mức ưu tiên',
                            key: 'uuTien',
                            width: 105,
                            render: (_: any, r: YeuCauBaoTriDto) => (
                              <Tag color={r.maMauDeXuat}>
                                {r.tenMucUuTienDeXuat}
                              </Tag>
                            ),
                          },
                          {
                            title: 'Hạn phản hồi SLA',
                            dataIndex: 'hanPhanHoi',
                            width: 135,
                            render: (h: string) => (
                              <Text type="danger" strong>
                                {dayjs(h).format('DD/MM HH:mm')}
                              </Text>
                            ),
                          },
                        ]}
                      />
                    </Card>
                  </Col>

                  {/* Bảng cảnh báo 3: Kế hoạch bảo trì định kỳ quá hạn */}
                  <Col xs={24} lg={12}>
                    <Card
                      size="small"
                      title={
                        <Space>
                          <Tag color="warning" style={{ margin: 0 }}>
                            3
                          </Tag>
                          <Text strong style={{ color: '#d46b08' }}>
                            Kế hoạch bảo trì định kỳ quá hạn (
                            {summary.keHoachQuaHan.length})
                          </Text>
                        </Space>
                      }
                      extra={
                        <Button
                          type="link"
                          size="small"
                          onClick={() => navigate('/maintenance')}
                        >
                          Xem kế hoạch →
                        </Button>
                      }
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #faad14',
                        height: '100%',
                      }}
                    >
                      <Table<KeHoachBaoTriDto>
                        size="small"
                        rowKey="keHoachId"
                        pagination={{ pageSize: 4 }}
                        dataSource={summary.keHoachQuaHan}
                        locale={{
                          emptyText: 'Không có kế hoạch định kỳ nào quá hạn',
                        }}
                        columns={[
                          {
                            title: 'Mã KH',
                            dataIndex: 'keHoachId',
                            width: 105,
                            render: (id: string) => <Text code>{id}</Text>,
                          },
                          {
                            title: 'Kế hoạch & Thiết bị',
                            key: 'keHoach',
                            render: (_: any, k: KeHoachBaoTriDto) => (
                              <div>
                                <Text strong>{k.tenKeHoach}</Text>
                                <div
                                  style={{ fontSize: 12, color: '#64748b' }}
                                >
                                  {k.tenThietBi} ({k.thietBiId}) • Chu kỳ:{' '}
                                  {k.giaTriChuKy}{' '}
                                  {DonViChuKyLabelMap[k.donViChuKy] ||
                                    k.donViChuKy}
                                </div>
                              </div>
                            ),
                          },
                          {
                            title: 'Hạn bảo trì',
                            key: 'han',
                            width: 110,
                            render: (_: any, k: KeHoachBaoTriDto) => (
                              <Text type="danger" strong>
                                {dayjs(
                                  k.mocHanMoiNhat || k.ngayDenHanTiepTheo
                                ).format('DD/MM/YYYY')}
                              </Text>
                            ),
                          },
                          {
                            title: 'Tình trạng lệnh',
                            dataIndex: 'trangThaiHan',
                            width: 165,
                            render: (st: string) => {
                              const meta =
                                TrangThaiHanKeHoachMetaMap[st] || {
                                  text: st,
                                  color: 'error',
                                };
                              return <Tag color={meta.color}>{meta.text}</Tag>;
                            },
                          },
                        ]}
                      />
                    </Card>
                  </Col>

                  {/* Bảng cảnh báo 4: Phụ tùng dưới mức tồn tối thiểu */}
                  <Col xs={24} lg={12}>
                    <Card
                      size="small"
                      title={
                        <Space>
                          <Tag color="purple" style={{ margin: 0 }}>
                            4
                          </Tag>
                          <Text strong style={{ color: '#cf1322' }}>
                            Phụ tùng dưới mức tồn kho tối thiểu (
                            {summary.phuTungDuoiToiThieu.length})
                          </Text>
                        </Space>
                      }
                      extra={
                        <Button
                          type="link"
                          size="small"
                          onClick={() => navigate('/inventory')}
                        >
                          Bổ sung kho →
                        </Button>
                      }
                      style={{
                        borderRadius: 10,
                        borderTop: '3px solid #722ed1',
                        height: '100%',
                      }}
                    >
                      <Table<PhuTungDto>
                        size="small"
                        rowKey="phuTungId"
                        pagination={{ pageSize: 4 }}
                        dataSource={summary.phuTungDuoiToiThieu}
                        locale={{
                          emptyText:
                            'Tất cả phụ tùng đều đảm bảo trên ngưỡng tối thiểu',
                        }}
                        columns={[
                          {
                            title: 'Mã PT',
                            dataIndex: 'phuTungId',
                            width: 110,
                            render: (id: string) => <Text code>{id}</Text>,
                          },
                          {
                            title: 'Tên phụ tùng',
                            key: 'ten',
                            render: (_: any, p: PhuTungDto) => {
                              const loaiMeta = getLoaiPhuTungMeta(p.loaiPhuTung);
                              return (
                                <div>
                                  <Text strong>{p.tenPhuTung}</Text>
                                  <div>
                                    <Tag
                                      color={loaiMeta.color}
                                      style={{ fontSize: 11 }}
                                    >
                                      {loaiMeta.text}
                                    </Tag>
                                  </div>
                                </div>
                              );
                            },
                          },
                          {
                            title: 'Tồn hiện có / Tối thiểu',
                            key: 'ton',
                            width: 155,
                            align: 'right',
                            render: (_: any, p: PhuTungDto) => (
                              <Tag color="error" style={{ fontWeight: 600 }}>
                                {p.soLuongTonHienCo} / {p.mucTonToiThieu}{' '}
                                {p.donViTinh}
                              </Tag>
                            ),
                          },
                          {
                            title: 'Khả dụng',
                            dataIndex: 'tonKhoKhaDung',
                            width: 90,
                            align: 'right',
                            render: (v: number, p: PhuTungDto) => (
                              <Text strong>
                                {v} {p.donViTinh}
                              </Text>
                            ),
                          },
                        ]}
                      />
                    </Card>
                  </Col>
                </Row>
              </div>
            </div>
          )}
        </Spin>
      )}

      {/* Danh sách Chức năng hệ thống */}
      <div>
        <Title level={4} style={{ color: '#0f294a', marginBottom: 16 }}>
          Danh mục Phân hệ Chức năng
        </Title>
        <Row gutter={[16, 16]}>
          {visibleFeatureCards.map((card) => {
            const canClick = card.isReady && card.hasAccess;
            return (
              <Col xs={24} sm={12} lg={8} key={card.key}>
                <Card
                  hoverable={canClick}
                  onClick={() => {
                    if (canClick) navigate(card.route);
                  }}
                  style={{
                    borderRadius: 10,
                    height: '100%',
                    borderTop: `3px solid ${card.color}`,
                    cursor: canClick ? 'pointer' : 'not-allowed',
                  }}
                  styles={{
                    body: {
                      padding: '20px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      height: '100%',
                      gap: 16,
                    },
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 10,
                        background: `${card.color}14`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {card.icon}
                    </div>
                    {!card.isReady ? (
                      <Tag color="processing" style={{ margin: 0 }}>
                        Đang phát triển
                      </Tag>
                    ) : null}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: 4,
                    }}
                  >
                    <Title level={5} style={{ margin: 0, color: '#1e293b' }}>
                      {card.title}
                    </Title>

                    <Button
                      type="link"
                      disabled={!canClick}
                      style={{
                        padding: 0,
                        fontWeight: 600,
                        color: canClick ? card.color : '#94a3b8',
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canClick) navigate(card.route);
                      }}
                    >
                      Truy cập →
                    </Button>
                  </div>
                </Card>
              </Col>
            );
          })}
        </Row>
      </div>
    </div>
  );
};
