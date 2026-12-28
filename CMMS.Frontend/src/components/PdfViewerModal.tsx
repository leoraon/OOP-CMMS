import React, { useEffect, useState } from 'react';
import { Button, Modal, Spin } from 'antd';
import { DownloadOutlined, ExportOutlined, FilePdfOutlined } from '@ant-design/icons';
import { mediaHelper } from '../api/client';

interface PdfViewerModalProps {
  open: boolean;
  title: string;
  pdfUrl: string;
  fileName?: string;
  requireAuth?: boolean;
  onClose: () => void;
}

function appendInlineQuery(url: string): string {
  if (!url || /[?&]inline=/.test(url)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}inline=true`;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  open,
  title,
  pdfUrl,
  fileName = 'tai-lieu.pdf',
  requireAuth = false,
  onClose,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<boolean>(false);

  const shouldFetchWithAuth =
    requireAuth || (pdfUrl.startsWith('/api/') && !pdfUrl.startsWith('/api/public/'));

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!open || !pdfUrl) {
      setBlobUrl(null);
      setLoading(false);
      return;
    }

    const previewUrl = appendInlineQuery(pdfUrl);

    if (!shouldFetchWithAuth) {
      setError(false);
      setBlobUrl(previewUrl);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(false);

    mediaHelper
      .fetchBlobUrl(previewUrl, undefined, 'application/pdf')
      .then((url) => {
        if (!active) {
          if (url) mediaHelper.revokeBlobUrl(url);
          return;
        }
        if (url) {
          createdUrl = url;
          setBlobUrl(url);
        } else {
          setError(true);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      if (createdUrl) {
        mediaHelper.revokeBlobUrl(createdUrl);
      }
    };
  }, [open, pdfUrl, shouldFetchWithAuth]);

  const handleDownload = () => {
    if (!pdfUrl) return;
    mediaHelper.downloadFile(pdfUrl, fileName);
  };

  const handleOpenNewTab = () => {
    if (!blobUrl) return;
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal
      open={open}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <FilePdfOutlined style={{ color: '#ff4d4f', fontSize: 20 }} />
          <span>{title}</span>
        </div>
      }
      width="90vw"
      style={{ top: 20, maxWidth: 1100 }}
      onCancel={onClose}
      footer={[
        blobUrl && !loading && !error ? (
          <Button key="newtab" icon={<ExportOutlined />} onClick={handleOpenNewTab}>
            Mở tab mới
          </Button>
        ) : null,
        <Button key="download" icon={<DownloadOutlined />} type="primary" onClick={handleDownload}>
          Tải về máy
        </Button>,
        <Button key="close" onClick={onClose}>
          Đóng
        </Button>,
      ]}
    >
      <div
        style={{
          height: '75vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#525659',
          borderRadius: 6,
          overflow: 'hidden',
        }}
      >
        {loading && <Spin size="large" tip="Đang tải tài liệu PDF..." />}
        {error && (
          <div style={{ color: '#fff', textAlign: 'center' }}>
            <p>Không thể hiển thị tài liệu PDF trực tuyến.</p>
            <Button icon={<DownloadOutlined />} onClick={handleDownload}>
              Thử tải về trực tiếp
            </Button>
          </div>
        )}
        {!loading && !error && blobUrl && (
          <iframe
            src={blobUrl}
            title={title}
            width="100%"
            height="100%"
            style={{ border: 'none' }}
          />
        )}
      </div>
    </Modal>
  );
};
