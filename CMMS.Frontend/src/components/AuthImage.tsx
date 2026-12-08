import React, { useEffect, useState } from 'react';
import { Image, Spin } from 'antd';
import { FileImageOutlined } from '@ant-design/icons';
import { mediaHelper } from '../api/client';

interface AuthImageProps {
  src: string;
  alt?: string;
  width?: number | string;
  height?: number | string;
  style?: React.CSSProperties;
  className?: string;
  requireAuth?: boolean;
  preview?: boolean;
}

export const AuthImage: React.FC<AuthImageProps> = ({
  src,
  alt = 'Ảnh thiết bị',
  width,
  height,
  style,
  className,
  requireAuth = false,
  preview = true,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(requireAuth);
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!src) {
      setBlobUrl(null);
      setLoading(false);
      return;
    }

    if (!requireAuth) {
      setBlobUrl(src);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(false);

    mediaHelper
      .fetchBlobUrl(src)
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
  }, [src, requireAuth]);

  if (loading) {
    return (
      <div
        style={{
          width: width || 120,
          height: height || 120,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#fafafa',
          borderRadius: 6,
          border: '1px dashed #d9d9d9',
          ...style,
        }}
      >
        <Spin size="small" />
      </div>
    );
  }

  if (error || !blobUrl) {
    const isCompact =
      (typeof width === 'number' && width <= 60) ||
      (typeof height === 'number' && height <= 60);
    return (
      <div
        style={{
          width: width || 120,
          height: height || 120,
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f8fafc',
          color: '#94a3b8',
          borderRadius: 6,
          border: '1px dashed #cbd5e1',
          fontSize: 11,
          gap: 4,
          ...style,
        }}
        title={alt}
      >
        <FileImageOutlined
          style={{ fontSize: isCompact ? 16 : 24, color: '#94a3b8' }}
        />
        {!isCompact && <span>Chưa có ảnh</span>}
      </div>
    );
  }

  return (
    <Image
      src={blobUrl}
      alt={alt}
      width={width}
      height={height}
      style={{ objectFit: 'cover', borderRadius: 6, ...style }}
      className={className}
      preview={preview}
      onError={() => setError(true)}
    />
  );
};
