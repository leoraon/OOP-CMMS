import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  Input,
  Select,
  Button,
  Table,
  Tag,
  Space,
  Modal,
  Descriptions,
  Tabs,
  Typography,
  Tooltip,
  Alert,
} from 'antd';
import {
  SearchOutlined,
  ReloadOutlined,
  FilePdfOutlined,
  EyeOutlined,
  ShopOutlined,
  ApartmentOutlined,
  InfoCircleOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { publicApi } from '../../api/publicApi';
import {
  PublicFiltersDto,
  PublicOverviewDto,
  PublicThietBiDetailDto,
  PublicThietBiItemDto,
} from '../../types/public';
import { getLoaiDonViLabel } from '../../types/common';
import { useAuthStore } from '../../store/authStore';
import { AuthImage } from '../../components/AuthImage';
import { PdfViewerModal } from '../../components/PdfViewerModal';

const { Title, Text, Paragraph } = Typography;

function normalizeVietnameseText(str?: string | null): string {
  if (!str) return '';
  return str
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function matchesEquipmentKeyword(
  keyword: string,
  tb: PublicThietBiItemDto
): boolean {
  const normKw = normalizeVietnameseText(keyword);
  if (!normKw) return true;
  const tokens = normKw.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const fields = [
    tb.thietBiId,
    tb.tenThietBi,
    tb.model,
    tb.serial,
    tb.nhaSanXuat,
    tb.tenNhomThietBi,
    tb.tenViTriLapDat,
    tb.tenBoPhanQuanLy,
    tb.tenThietBiCha,
  ].map(normalizeVietnameseText);

  return tokens.every((tk) => fields.some((f) => f.includes(tk)));
}

function normalizeEquipmentTree(list: PublicThietBiItemDto[]): PublicThietBiItemDto[] {
  return list.map((item) => ({
    ...item,
    cumCon:
      item.cumCon && item.cumCon.length > 0
        ? normalizeEquipmentTree(item.cumCon)
        : undefined,
  }));
}

function normalizeFlatList(list: PublicThietBiItemDto[]): PublicThietBiItemDto[] {
  return list.map((item) => ({
    ...item,
    cumCon: undefined,
  }));
}

export const PublicPortalView: React.FC = () => {
  const [overview, setOverview] = useState<PublicOverviewDto | null>(null);
  const [filters, setFilters] = useState<PublicFiltersDto | null>(null);
  const [items, setItems] = useState<PublicThietBiItemDto[]>([]);
  const [allEquipmentCatalog, setAllEquipmentCatalog] = useState<PublicThietBiItemDto[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Bộ lọc tìm kiếm (chỉ lọc theo từ khóa, phân xưởng/vị trí, nhóm thiết bị)
  const [keyword, setKeyword] = useState<string>('');
  const [viTriId, setViTriId] = useState<string | undefined>(undefined);
  const [nhomId, setNhomId] = useState<string | undefined>(undefined);

  // Modal chi tiết thiết bị & Modal PDF
  const [selectedDetail, setSelectedDetail] = useState<PublicThietBiDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);

  const [pdfModalOpen, setPdfModalOpen] = useState<boolean>(false);
  const [pdfTitle, setPdfTitle] = useState<string>('');
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [pdfFileName, setPdfFileName] = useState<string>('');

  const loadOverviewAndFilters = async () => {
    try {
      const [ovRes, ftRes, catalogRes] = await Promise.all([
        publicApi.getOverview(),
        publicApi.getFilters(),
        publicApi.searchThietBi({ tree: false }),
      ]);
      if (ovRes.success && ovRes.data) {
        setOverview(ovRes.data);
        useAuthStore.getState().setNetworkSource(ovRes.data.nguonTruyCap, ovRes.data.diaChiIP);
      }
      if (ftRes.success && ftRes.data) setFilters(ftRes.data);
      if (catalogRes.success && catalogRes.data) setAllEquipmentCatalog(catalogRes.data);
    } catch (err) {
      console.error('Lỗi tải tổng quan & bộ lọc:', err);
    }
  };

  const loadThietBi = async (
    overrideKeyword?: string,
    overrideFilters?: {
      viTriId?: string;
      nhomId?: string;
    }
  ) => {
    setLoading(true);
    const activeKeyword = (overrideKeyword !== undefined ? overrideKeyword : keyword).trim();
    const activeViTri = overrideFilters ? overrideFilters.viTriId : viTriId;
    const activeNhom = overrideFilters ? overrideFilters.nhomId : nhomId;

    const hasFilter = Boolean(activeKeyword || activeViTri || activeNhom);

    try {
      const res = await publicApi.searchThietBi({
        keyword: activeKeyword || undefined,
        viTriId: activeViTri || undefined,
        nhomId: activeNhom || undefined,
        tree: !hasFilter,
      });
      if (res.success && res.data) {
        setItems(
          hasFilter ? normalizeFlatList(res.data) : normalizeEquipmentTree(res.data)
        );
      }
    } catch (err) {
      console.error('Lỗi tìm kiếm thiết bị:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverviewAndFilters();
  }, []);

  useEffect(() => {
    loadThietBi();
  }, [viTriId, nhomId]);

  // Lọc trực tiếp tức thời khi người dùng gõ tên máy, mã máy, model, serial, nhà sản xuất
  const displayedItems = useMemo(() => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      return items;
    }

    const baseSource =
      allEquipmentCatalog.length > 0 && !viTriId && !nhomId
        ? allEquipmentCatalog
        : items;

    const flatPool: PublicThietBiItemDto[] = [];
    const collectNodes = (list: PublicThietBiItemDto[]) => {
      list.forEach((node) => {
        flatPool.push(node);
        if (node.cumCon && node.cumCon.length > 0) {
          collectNodes(node.cumCon);
        }
      });
    };
    collectNodes(baseSource);

    const uniqueMap = new Map<string, PublicThietBiItemDto>();
    flatPool.forEach((tb) => {
      if (!uniqueMap.has(tb.thietBiId)) {
        uniqueMap.set(tb.thietBiId, { ...tb, cumCon: undefined });
      }
    });

    const selectedDonVi = viTriId
      ? filters?.donVis.find((d) => d.donViId === viTriId)
      : undefined;
    const childDonViIds = new Set(
      viTriId
        ? (filters?.donVis || [])
            .filter((d) => d.donViId === viTriId || d.donViChaId === viTriId)
            .map((d) => d.donViId)
        : []
    );

    return Array.from(uniqueMap.values()).filter((tb) => {
      if (
        viTriId &&
        tb.viTriLapDatId !== viTriId &&
        !childDonViIds.has(tb.viTriLapDatId) &&
        (!selectedDonVi || tb.tenViTriLapDat !== selectedDonVi.tenDonVi)
      ) {
        return false;
      }
      if (nhomId && tb.nhomThietBiId !== nhomId) {
        return false;
      }
      return matchesEquipmentKeyword(trimmed, tb);
    });
  }, [keyword, items, allEquipmentCatalog, viTriId, nhomId, filters]);

  const handleOpenDetail = async (id: string) => {
    setDetailLoading(true);
    setDetailModalOpen(true);
    try {
      const res = await publicApi.getDetail(id);
      if (res.success && res.data) {
        setSelectedDetail(res.data);
      }
    } catch (err) {
      console.error('Lỗi tải chi tiết thiết bị:', err);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenPdf = (item: PublicThietBiItemDto) => {
    setPdfTitle(`Hướng dẫn vận hành & An toàn — ${item.tenThietBi} (${item.thietBiId})`);
    setPdfUrl(publicApi.getTaiLieuUrl(item.thietBiId));
    setPdfFileName(`Manual_${item.thietBiId}.pdf`);
    setPdfModalOpen(true);
  };

  const handleResetFilters = () => {
    setKeyword('');
    setViTriId(undefined);
    setNhomId(undefined);
    loadThietBi('', { viTriId: undefined, nhomId: undefined });
  };

  const columns = [
    {
      title: 'Mã máy',
      dataIndex: 'thietBiId',
      key: 'thietBiId',
      width: 170,
      render: (id: string, record: PublicThietBiItemDto) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ color: '#008080' }}>
            {id}
          </Text>
          {record.thietBiChaId && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              ↳ Thuộc: {record.thietBiChaId}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Tên thiết bị & Model',
      dataIndex: 'tenThietBi',
      key: 'tenThietBi',
      render: (name: string, record: PublicThietBiItemDto) => (
        <div>
          <Text strong>{name}</Text>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Model: {record.model || '—'} | NSX: {record.nhaSanXuat || '—'}
          </div>
        </div>
      ),
    },
    {
      title: 'Phân xưởng / Vị trí',
      dataIndex: 'tenViTriLapDat',
      key: 'tenViTriLapDat',
      width: 210,
      render: (loc: string) => loc || '—',
    },
    {
      title: 'Nhóm thiết bị',
      dataIndex: 'tenNhomThietBi',
      key: 'tenNhomThietBi',
      width: 200,
    },
    {
      title: 'Tài liệu / Ảnh',
      key: 'media',
      width: 140,
      align: 'center' as const,
      render: (_: any, record: PublicThietBiItemDto) => (
        <Space size={6}>
          {record.coAnh ? (
            <Tooltip title="Xem ảnh máy">
              <AuthImage
                src={publicApi.getAnhUrl(record.thietBiId)}
                alt={record.tenThietBi}
                width={32}
                height={32}
                style={{ cursor: 'pointer', borderRadius: 4 }}
                preview={true}
              />
            </Tooltip>
          ) : (
            <Text type="secondary" style={{ fontSize: 11 }}>
              —
            </Text>
          )}

          {record.coTaiLieu && (
            <Tooltip title="Xem tài liệu PDF vận hành">
              <Button
                type="text"
                size="small"
                icon={<FilePdfOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />}
                onClick={() => handleOpenPdf(record)}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 120,
      align: 'center' as const,
      render: (_: any, record: PublicThietBiItemDto) => (
        <Button
          type="primary"
          ghost
          size="small"
          icon={<EyeOutlined />}
          onClick={() => handleOpenDetail(record.thietBiId)}
        >
          Chi tiết
        </Button>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Khối Banner Giới thiệu */}
      <Card
        style={{
          background: 'linear-gradient(135deg, #0f294a 0%, #1a4270 100%)',
          color: '#fff',
          borderRadius: 12,
          border: 'none',
          boxShadow: '0 4px 14px rgba(15,41,74,0.15)',
        }}
        styles={{ body: { padding: '24px 32px' } }}
      >
        <Row gutter={[24, 16]} align="middle">
          <Col xs={24} md={16}>
            <Title level={2} style={{ color: '#fff', margin: 0, fontWeight: 700 }}>
              Danh mục & Hồ sơ kỹ thuật thiết bị nhà máy
            </Title>
            <Paragraph style={{ color: '#cbd5e1', fontSize: 14, margin: '8px 0 0 0' }}>
              Tra cứu thông tin chung về máy móc, cấu trúc thiết bị – cụm chi tiết, thông số kỹ thuật tiêu chuẩn, lưu ý an toàn lao động và tài liệu hướng dẫn vận hành (PDF).
            </Paragraph>
          </Col>
          <Col xs={24} md={8} style={{ textAlign: 'right' }}>
            <Space wrap>
              <Tag color="cyan" style={{ fontSize: 13, padding: '4px 10px', borderRadius: 6 }}>
                <ToolOutlined /> {overview?.tongSoThietBi || allEquipmentCatalog.length || 0} Thiết bị
              </Tag>
              <Tag color="blue" style={{ fontSize: 13, padding: '4px 10px', borderRadius: 6 }}>
                <ShopOutlined /> {overview?.soPhanXuong || 0} Phân xưởng
              </Tag>
              <Tag color="geekblue" style={{ fontSize: 13, padding: '4px 10px', borderRadius: 6 }}>
                <ApartmentOutlined /> {overview?.soNhomThietBi || 0} Nhóm thiết bị
              </Tag>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* Khối Thống kê Thông tin chung thiết bị (Không hiển thị trạng thái vận hành) */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Tổng thiết bị & cụm máy"
              value={overview?.tongSoThietBi || allEquipmentCatalog.length || 0}
              valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              prefix={<ToolOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Phân xưởng sản xuất"
              value={overview?.soPhanXuong || 0}
              valueStyle={{ color: '#008080', fontWeight: 700 }}
              prefix={<ShopOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card
            bordered={false}
            style={{
              borderRadius: 10,
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <Statistic
              title="Nhóm chủng loại thiết bị"
              value={overview?.soNhomThietBi || 0}
              valueStyle={{ color: '#1d4ed8', fontWeight: 700 }}
              prefix={<ApartmentOutlined />}
            />
          </Card>
        </Col>
      </Row>

      {/* Khối Bộ lọc và Tìm kiếm */}
      <Card
        title={
          <Space>
            <SearchOutlined />
            <span>Bộ lọc tra cứu thông tin thiết bị</span>
          </Space>
        }
        style={{ borderRadius: 10 }}
        styles={{ body: { padding: '20px 24px' } }}
        extra={
          <Button icon={<ReloadOutlined />} size="small" onClick={handleResetFilters}>
            Làm mới
          </Button>
        }
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={24} md={10} lg={10}>
            <Input
              size="middle"
              value={keyword}
              placeholder="Gõ mã máy, tên máy, model, serial, nhà sản xuất để tìm nhanh..."
              onChange={(e) => {
                const val = e.target.value;
                setKeyword(val);
                if (!val.trim()) {
                  loadThietBi('');
                }
              }}
              onPressEnter={() => loadThietBi(keyword)}
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              allowClear
            />
          </Col>
          <Col xs={24} sm={12} md={6} lg={6}>
            <Select
              size="middle"
              style={{ width: '100%' }}
              placeholder="-- Chọn Phân xưởng / Vị trí --"
              value={viTriId}
              onChange={(v) => setViTriId(v)}
              allowClear
              options={filters?.donVis.map((d) => ({
                label: `${d.tenDonVi} (${getLoaiDonViLabel(d.loaiDonVi)})`,
                value: d.donViId,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={6} lg={6}>
            <Select
              size="middle"
              style={{ width: '100%' }}
              placeholder="-- Chọn Nhóm thiết bị --"
              value={nhomId}
              onChange={(v) => setNhomId(v)}
              allowClear
              options={filters?.nhomThietBis?.map((n) => ({
                label: `${n.tenNhom}${n.laCumChiTiet ? ' (Cụm bộ phận)' : ''}`,
                value: n.nhomThietBiId,
              }))}
            />
          </Col>
          <Col xs={24} sm={24} md={2} lg={2}>
            <Button
              size="middle"
              type="primary"
              icon={<SearchOutlined />}
              onClick={() => loadThietBi(keyword)}
              block
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              Lọc
            </Button>
          </Col>
        </Row>
      </Card>

      {/* Bảng dữ liệu thiết bị */}
      <Card style={{ borderRadius: 10 }} styles={{ body: { padding: '16px 24px' } }}>
        <Table
          rowKey="thietBiId"
          columns={columns}
          dataSource={displayedItems}
          loading={loading}
          pagination={{ pageSize: 12, showSizeChanger: true }}
          childrenColumnName="cumCon"
          defaultExpandAllRows={false}
          scroll={{ x: 860 }}
        />
      </Card>

      {/* Modal Chi tiết Thiết bị */}
      <Modal
        title={
          <Space>
            <InfoCircleOutlined style={{ color: '#008080', fontSize: 20 }} />
            <span>
              Hồ sơ Kỹ thuật Thiết bị — {selectedDetail?.thongTinChung.tenThietBi} (
              {selectedDetail?.thongTinChung.thietBiId})
            </span>
          </Space>
        }
        open={detailModalOpen}
        onCancel={() => setDetailModalOpen(false)}
        footer={[
          selectedDetail?.thongTinChung.coTaiLieu && (
            <Button
              key="pdf"
              type="primary"
              icon={<FilePdfOutlined />}
              onClick={() => {
                if (selectedDetail) handleOpenPdf(selectedDetail.thongTinChung);
              }}
            >
              Xem Tài liệu Hướng dẫn (PDF)
            </Button>
          ),
          <Button key="close" onClick={() => setDetailModalOpen(false)}>
            Đóng
          </Button>,
        ]}
        width={900}
        loading={detailLoading}
      >
        {selectedDetail && (
          <Tabs
            defaultActiveKey="1"
            items={[
              {
                key: '1',
                label: 'Thông tin chung & An toàn',
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size="middle">
                    <Row gutter={24}>
                      <Col xs={24} md={16}>
                        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                          <Descriptions.Item label="Mã thiết bị">
                            <Text strong style={{ color: '#008080' }}>
                              {selectedDetail.thongTinChung.thietBiId}
                            </Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Tên thiết bị">
                            {selectedDetail.thongTinChung.tenThietBi}
                          </Descriptions.Item>
                          <Descriptions.Item label="Thuộc thiết bị">
                            {selectedDetail.thongTinChung.tenThietBiCha
                              ? `${selectedDetail.thongTinChung.tenThietBiCha} (${selectedDetail.thongTinChung.thietBiChaId})`
                              : 'Thiết bị chính'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Nhóm máy">
                            {selectedDetail.thongTinChung.tenNhomThietBi}
                          </Descriptions.Item>
                          <Descriptions.Item label="Vị trí lắp đặt">
                            {selectedDetail.thongTinChung.tenViTriLapDat}
                          </Descriptions.Item>
                          <Descriptions.Item label="Bộ phận quản lý">
                            {selectedDetail.thongTinChung.tenBoPhanQuanLy}
                          </Descriptions.Item>
                          <Descriptions.Item label="Model">
                            {selectedDetail.thongTinChung.model || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Số Serial">
                            {selectedDetail.thongTinChung.serial || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Nhà sản xuất">
                            {selectedDetail.thongTinChung.nhaSanXuat || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Đưa vào sử dụng">
                            {selectedDetail.thongTinChung.ngayDuaVaoSuDung || '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Chu kỳ bảo dưỡng khuyến nghị" span={2}>
                            {selectedDetail.thongTinChung.chuKyBaoTriKhuyenNghiNgay} ngày
                          </Descriptions.Item>
                        </Descriptions>
                      </Col>

                      <Col xs={24} md={8} style={{ textAlign: 'center' }}>
                        <Text strong style={{ display: 'block', marginBottom: 8 }}>
                          Ảnh thiết bị
                        </Text>
                        <AuthImage
                          src={publicApi.getAnhUrl(selectedDetail.thongTinChung.thietBiId)}
                          alt={selectedDetail.thongTinChung.tenThietBi}
                          width="100%"
                          height={200}
                          style={{ maxHeight: 200, width: '100%', objectFit: 'cover' }}
                          preview={true}
                        />
                      </Col>
                    </Row>

                    {selectedDetail.congDungMoTa && (
                      <div>
                        <Text strong>Công dụng & Mô tả kỹ thuật:</Text>
                        <Paragraph style={{ marginTop: 4, color: '#334155' }}>
                          {selectedDetail.congDungMoTa}
                        </Paragraph>
                      </div>
                    )}

                    {selectedDetail.luuYAnToan && (
                      <Alert
                        message="Lưu ý an toàn lao động & vận hành:"
                        description={selectedDetail.luuYAnToan}
                        type="warning"
                        showIcon
                      />
                    )}
                  </Space>
                ),
              },
              {
                key: '2',
                label: `Thông số kỹ thuật (${selectedDetail.thongSoKyThuat.length})`,
                children: (
                  <Table
                    rowKey="thongSoId"
                    dataSource={selectedDetail.thongSoKyThuat}
                    pagination={false}
                    size="small"
                    columns={[
                      { title: 'Tên thông số', dataIndex: 'tenThongSo', key: 'tenThongSo' },
                      {
                        title: 'Giá trị tiêu chuẩn',
                        dataIndex: 'giaTri',
                        key: 'giaTri',
                        render: (val: string, r) => (
                          <Text strong>
                            {val} {r.donViDo ? `(${r.donViDo})` : ''}
                          </Text>
                        ),
                      },
                      { title: 'Đơn vị đo', dataIndex: 'donViDo', key: 'donViDo', width: 120 },
                      { title: 'Ghi chú / Mô tả', dataIndex: 'moTa', key: 'moTa' },
                    ]}
                  />
                ),
              },
              {
                key: '3',
                label: `Cụm bộ phận trực thuộc (${selectedDetail.thongTinChung.cumCon?.length || 0})`,
                children: (
                  <Table
                    rowKey="thietBiId"
                    dataSource={selectedDetail.thongTinChung.cumCon || []}
                    pagination={false}
                    size="small"
                    columns={[
                      { title: 'Mã cụm', dataIndex: 'thietBiId', key: 'thietBiId', width: 130 },
                      { title: 'Tên cụm bộ phận', dataIndex: 'tenThietBi', key: 'tenThietBi' },
                      { title: 'Model', dataIndex: 'model', key: 'model', width: 160 },
                      { title: 'Nhóm thiết bị', dataIndex: 'tenNhomThietBi', key: 'tenNhomThietBi' },
                    ]}
                  />
                ),
              },
            ]}
          />
        )}
      </Modal>

      {/* Modal PDF Viewer */}
      <PdfViewerModal
        open={pdfModalOpen}
        title={pdfTitle}
        pdfUrl={pdfUrl}
        fileName={pdfFileName}
        requireAuth={false}
        onClose={() => setPdfModalOpen(false)}
      />
    </div>
  );
};
