import React, { useEffect, useState } from 'react';
import { Card, Table, Button, Tag, Space, Typography, message } from 'antd';
import {
  EyeOutlined,
  FilePdfOutlined,
  FileTextOutlined,
  DownloadOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { systemApi } from '../../api/systemApi';
import { BieuMauDto } from '../../types/system';
import { LoaiBieuMauLabelMap } from '../../types/common';
import { PdfViewerModal } from '../../components/PdfViewerModal';

const { Title, Text, Paragraph } = Typography;

export const TemplatesTableSection: React.FC = () => {
  const [templates, setTemplates] = useState<BieuMauDto[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pdfModal, setPdfModal] = useState<{ open: boolean; title: string; url: string; fileName: string }>({
    open: false,
    title: '',
    url: '',
    fileName: '',
  });

  const handleOpenPdf = (bm: BieuMauDto) => {
    setPdfModal({
      open: true,
      title: `${bm.bieuMauId} — ${bm.tenBieuMau}`,
      url: systemApi.getBieuMauUrl(bm.bieuMauId),
      fileName: `${bm.bieuMauId}.pdf`,
    });
  };

  const loadTemplatesData = async () => {
    setLoading(true);
    try {
      const res = await systemApi.getBieuMaus();
      if (res.success && res.data) {
        setTemplates(res.data);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải thư viện biểu mẫu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplatesData();
  }, []);

  const handleDownloadTemplate = async (bm: BieuMauDto) => {
    setDownloadingId(bm.bieuMauId);
    try {
      const ok = await systemApi.downloadBieuMau(bm.bieuMauId, bm.dinhDangTep);
      if (ok) {
        message.success(`Đã tải biểu mẫu ${bm.bieuMauId} (${bm.tenBieuMau}).`);
      } else {
        message.error(`Không thể tải biểu mẫu ${bm.bieuMauId}.`);
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const columns = [
    {
      title: 'Mã biểu mẫu',
      dataIndex: 'bieuMauId',
      key: 'bieuMauId',
      width: 120,
      render: (id: string) => (
        <Text strong code style={{ color: '#008080', fontSize: 14 }}>
          {id}
        </Text>
      ),
    },
    {
      title: 'Tên biểu mẫu',
      dataIndex: 'tenBieuMau',
      key: 'tenBieuMau',
      render: (name: string) => <Text strong>{name}</Text>,
    },
    {
      title: 'Phân loại',
      dataIndex: 'loaiBieuMau',
      key: 'loaiBieuMau',
      width: 190,
      render: (loai: string) => (
        <Tag color="geekblue" style={{ fontWeight: 500 }}>
          {LoaiBieuMauLabelMap[loai] || loai}
        </Tag>
      ),
    },
    {
      title: 'Định dạng',
      dataIndex: 'dinhDangTep',
      key: 'dinhDangTep',
      width: 120,
      align: 'center' as const,
      render: (fmt: string, record: BieuMauDto) =>
        fmt?.toUpperCase() === 'PDF' ? (
          <Tag
            color="volcano"
            icon={<FilePdfOutlined />}
            style={{ cursor: 'pointer' }}
            onClick={() => handleOpenPdf(record)}
          >
            {fmt}
          </Tag>
        ) : (
          <Tag color="blue">{fmt}</Tag>
        ),
    },
    {
      title: 'Mô tả & Mục đích sử dụng',
      dataIndex: 'moTa',
      key: 'moTa',
      render: (desc?: string | null) => desc || '—',
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 210,
      align: 'center' as const,
      render: (_: any, record: BieuMauDto) => (
        <Space size={6}>
          {record.dinhDangTep?.toUpperCase() === 'PDF' && (
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => handleOpenPdf(record)}
            >
              Xem PDF
            </Button>
          )}
          <Button
            type="primary"
            size="small"
            icon={<DownloadOutlined />}
            loading={downloadingId === record.bieuMauId}
            style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            onClick={() => handleDownloadTemplate(record)}
          >
            Tải xuống
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Card
        title={
          <Space>
            <FileTextOutlined style={{ color: '#008080' }} />
            <span>Danh mục Biểu mẫu Chuẩn ({templates.length})</span>
          </Space>
        }
        extra={
          <Button icon={<ReloadOutlined />} onClick={loadTemplatesData}>
            Làm mới
          </Button>
        }
        style={{ borderRadius: 10 }}
      >
        <Table
          rowKey="bieuMauId"
          columns={columns}
          dataSource={templates}
          loading={loading}
          pagination={false}
          scroll={{ x: 820 }}
        />
      </Card>

      <PdfViewerModal
        open={pdfModal.open}
        title={pdfModal.title}
        pdfUrl={pdfModal.url}
        fileName={pdfModal.fileName}
        requireAuth={true}
        onClose={() => setPdfModal((p) => ({ ...p, open: false }))}
      />
    </>
  );
};

export const TemplatesView: React.FC = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <Title level={3} style={{ margin: 0, color: '#0f294a' }}>
          Biểu mẫu chuẩn
        </Title>
        <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
          Tra cứu và tải xuống bộ biểu mẫu quy trình bảo trì tiêu chuẩn áp dụng trong nhà máy.
        </Paragraph>
      </div>

      <TemplatesTableSection />
    </div>
  );
};
