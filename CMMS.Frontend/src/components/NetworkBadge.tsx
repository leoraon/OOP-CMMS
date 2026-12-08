import React from 'react';
import { Tag, Tooltip } from 'antd';
import { GlobalOutlined, WifiOutlined } from '@ant-design/icons';
import { useAuthStore } from '../store/authStore';

export const NetworkBadge: React.FC<{ style?: React.CSSProperties }> = ({ style }) => {
  const { networkSource, clientIp } = useAuthStore();
  const isInternet = networkSource === 'Internet';

  const label = isInternet ? 'Internet' : 'Mạng LAN';
  const tooltipTitle = clientIp
    ? `Kênh kết nối: ${label} | IP: ${clientIp}`
    : `Kênh kết nối: ${label}`;

  return (
    <Tooltip title={tooltipTitle}>
      <Tag
        color={isInternet ? 'warning' : 'success'}
        icon={isInternet ? <GlobalOutlined /> : <WifiOutlined />}
        style={{
          borderRadius: 12,
          padding: '2px 10px',
          fontWeight: 600,
          margin: 0,
          lineHeight: '20px',
          cursor: 'default',
          ...style,
        }}
      >
        {label}
      </Tag>
    </Tooltip>
  );
};
