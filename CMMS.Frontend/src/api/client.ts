import axios, { AxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/authStore';

const client = axios.create({
  baseURL: '',
  timeout: 30000,
});

// Interceptor đính kèm Token JWT và gửi header hỗ trợ
client.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Interceptor bắt lỗi phản hồi và đọc kênh truy cập LAN/Internet
client.interceptors.response.use(
  (response) => {
    const netSource = response.headers['x-cmms-network-source'];
    if (netSource === 'LAN' || netSource === 'Internet') {
      useAuthStore.getState().setNetworkSource(netSource);
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      const isPublicPath = window.location.pathname.startsWith('/public') || window.location.hash.startsWith('#/public');
      useAuthStore.getState().clearSession();
      if (!isPublicPath && !window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Quản lý Blob URLs để tránh memory leak
const activeBlobUrls = new Set<string>();

export const mediaHelper = {
  async fetchBlobUrl(
    url: string,
    config?: AxiosRequestConfig,
    forceMimeType?: string
  ): Promise<string | null> {
    try {
      const res = await client.get(url, { ...config, responseType: 'blob' });
      const rawBlob = res.data as Blob;
      if (rawBlob.type?.includes('json') || rawBlob.type?.includes('text/html')) {
        return null;
      }
      const typedBlob =
        forceMimeType && rawBlob.type !== forceMimeType
          ? new Blob([rawBlob], { type: forceMimeType })
          : rawBlob;
      const blobUrl = URL.createObjectURL(typedBlob);
      activeBlobUrls.add(blobUrl);
      return blobUrl;
    } catch {
      return null;
    }
  },

  revokeBlobUrl(url: string | null) {
    if (url && activeBlobUrls.has(url)) {
      URL.revokeObjectURL(url);
      activeBlobUrls.delete(url);
    }
  },

  revokeAllBlobs() {
    activeBlobUrls.forEach((url) => URL.revokeObjectURL(url));
    activeBlobUrls.clear();
  },

  async downloadFile(url: string, fallbackFileName = 'download.bin', config?: AxiosRequestConfig): Promise<boolean> {
    try {
      const res = await client.get(url, { ...config, responseType: 'blob' });
      const disposition = res.headers['content-disposition'] || '';
      let filename = fallbackFileName;

      const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
      if (utf8Match?.[1]) {
        filename = decodeURIComponent(utf8Match[1]);
      } else {
        const asciiMatch = /filename="?([^";]+)"?/i.exec(disposition);
        if (asciiMatch?.[1]) {
          filename = asciiMatch[1];
        }
      }

      const blobUrl = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      return true;
    } catch (err) {
      console.error('Download file error:', err);
      return false;
    }
  },
};

export default client;
