import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Tabs,
  Table,
  Button,
  Tag,
  Space,
  Select,
  DatePicker,
  Typography,
  Row,
  Col,
  Statistic,
  Switch,
  Progress,
  Alert,
  Tooltip,
  Empty,
  message,
} from 'antd';
import {
  BarChartOutlined,
  PieChartOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  ReloadOutlined,
  ToolOutlined,
  ScheduleOutlined,
  AlertOutlined,
  TeamOutlined,
  InboxOutlined,
  SwapOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { reportApi } from '../../api/reportApi';
import { catalogApi } from '../../api/catalogApi';
import {
  LoaiLenhMetaMap,
  NhomKetQuaPmMetaMap,
  StatusColorMap,
  TrangThaiLenhMetaMap,
  TrangThaiYeuCauMetaMap,
  getLoaiPhuTungMeta,
  getStatusMeta,
} from '../../types/common';
import { DonViDto, NhomThietBiDto, PhuTungDto } from '../../types/catalog';
import { ThietBiListDto } from '../../types/equipmentMaintenance';
import {
  Bc1TongHopDto,
  Bc3TienDoPmItemDto,
  Bc4SuCoMaLoiDto,
  Bc5BoPhanItemDto,
  Bc5KhoiLuongKtvDto,
  Bc5KtvItemDto,
  Bc7BienDongPhuTungDto,
  Bc7DoiChieuLenhDto,
  Bc7XuatTonDoiChieuDto,
  ExportFormatType,
  ReportCodeType,
  ReportFilterReq,
  TrangThaiCountDto,
} from '../../types/inventoryReport';

const { Title, Text, Paragraph } = Typography;
const { RangePicker } = DatePicker;

const REPORT_META_MAP: Record<
  ReportCodeType,
  { code: ReportCodeType; title: string; subtitle: string }
> = {
  BC1: {
    code: 'BC1',
    title: 'BC1: Nhật ký & Tổng hợp hoạt động bảo trì',
    subtitle:
      'Tổng hợp trực quan bằng biểu đồ & bảng số liệu theo kỳ gồm cơ cấu trạng thái máy, số yêu cầu báo hỏng, số lệnh theo loại/trạng thái, tỷ lệ PM đúng hạn vs trễ hạn, tổng giờ công KTV, tổng giờ dừng máy và tổng phụ tùng xuất dùng.',
  },
  BC2: {
    code: 'BC2',
    title: 'BC2: Danh sách & tình trạng thiết bị',
    subtitle:
      'Biểu đồ phân bố thiết bị theo nhóm máy & trạng thái vận hành kèm danh sách toàn bộ máy móc và tuổi thọ vận hành.',
  },
  BC3: {
    code: 'BC3',
    title: 'BC3: Tiến độ bảo trì định kỳ (PM)',
    subtitle:
      'Biểu đồ tỷ trọng và danh sách chi tiết các kỳ bảo dưỡng phòng ngừa theo 4 nhóm: Hoàn thành đúng hạn, Hoàn thành trễ hạn, Chưa thực hiện và Đang quá hạn.',
  },
  BC4: {
    code: 'BC4',
    title: 'BC4: Phân tích tần suất sự cố theo mã lỗi (Pareto)',
    subtitle:
      'Biểu đồ Pareto 80/20 kết hợp cột tần suất phát sinh, tổng giờ dừng máy và đường tích lũy % theo từng mã lỗi chuẩn hóa kèm nguyên nhân gốc rễ.',
  },
  BC5: {
    code: 'BC5',
    title: 'BC5: Khối lượng công việc & giờ công KTV',
    subtitle:
      'Biểu đồ xếp hạng khối lượng giờ công & số lệnh bảo trì tham gia theo từng Kỹ thuật viên và cơ cấu theo Bộ phận / Đơn vị.',
  },
  BC6: {
    code: 'BC6',
    title: 'BC6: Tồn kho & phụ tùng dưới mức tối thiểu',
    subtitle:
      'Biểu đồ cơ cấu nhóm vật tư và đối chiếu Tồn vật lý hiện có – Đang dự trù – Tồn khả dụng so với định mức tồn tối thiểu.',
  },
  BC7: {
    code: 'BC7',
    title: 'BC7: Xuất nhập tồn & Đối chiếu dự trù – thực dùng',
    subtitle:
      'Biểu đồ đối chiếu Bổ sung – Xuất dùng – Tồn cuối kỳ và tỷ lệ phiếu khớp/vượt dự trù theo từng lệnh & Kỹ thuật viên.',
  },
};

interface DonutSegmentItem {
  label: string;
  value: number;
  color: string;
}

const OverviewDonutChart: React.FC<{
  segments: DonutSegmentItem[];
  centerTitle: string;
  centerValue: string | number;
  unit?: string;
}> = ({ segments, centerTitle, centerValue, unit = '' }) => {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  let accumulatedAngle = 0;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        flexWrap: 'wrap',
        padding: '6px 4px',
      }}
    >
      <div style={{ position: 'relative', width: 170, height: 170, margin: '0 auto' }}>
        <svg width="170" height="170" viewBox="0 0 170 170">
          <circle
            cx="85"
            cy="85"
            r={radius}
            fill="transparent"
            stroke="#f1f5f9"
            strokeWidth="22"
          />
          {total > 0 &&
            segments.map((seg, idx) => {
              if (seg.value <= 0) return null;
              const ratio = seg.value / total;
              const strokeDasharray = `${ratio * circumference} ${circumference}`;
              const rotation = accumulatedAngle * 360 - 90;
              accumulatedAngle += ratio;
              return (
                <circle
                  key={idx}
                  cx="85"
                  cy="85"
                  r={radius}
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth="22"
                  strokeDasharray={strokeDasharray}
                  transform={`rotate(${rotation} 85 85)`}
                  style={{ transition: 'stroke-dasharray 0.35s ease' }}
                >
                  <title>{`${seg.label}: ${seg.value} (${Math.round(ratio * 100)}%)`}</title>
                </circle>
              );
            })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
            padding: 24,
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, color: '#0f294a', lineHeight: 1.15 }}>
            {centerValue}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{centerTitle}</div>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 185, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {segments.map((seg, idx) => {
          const pct = total > 0 ? Math.round((seg.value * 100) / total) : 0;
          return (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 13,
                gap: 8,
              }}
            >
              <Space size={8}>
                <span
                  style={{
                    display: 'inline-block',
                    width: 11,
                    height: 11,
                    borderRadius: 3,
                    backgroundColor: seg.color,
                  }}
                />
                <Text style={{ color: '#334155' }}>{seg.label}</Text>
              </Space>
              <Space size={6}>
                <Text strong style={{ color: '#0f172a' }}>
                  {seg.value}
                  {unit ? ` ${unit}` : ''}
                </Text>
                <Tag style={{ margin: 0, minWidth: 44, textAlign: 'center' }}>{pct}%</Tag>
              </Space>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface HorizontalBarItem {
  label: string;
  value: number;
  subLabel?: string;
  color: string;
  unit?: string;
}

const HorizontalBarChart: React.FC<{
  items: HorizontalBarItem[];
  emptyText?: string;
}> = ({ items, emptyText = 'Không có dữ liệu biểu đồ trong kỳ' }) => {
  if (items.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />;
  }
  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0' }}>
      {items.map((item, idx) => {
        const widthPct = Math.max(4, Math.round((item.value / maxVal) * 100));
        return (
          <div key={idx}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                fontSize: 13,
                marginBottom: 4,
                gap: 8,
              }}
            >
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <Text strong style={{ color: '#1e293b' }}>
                  {item.label}
                </Text>
                {item.subLabel && (
                  <Text type="secondary" style={{ fontSize: 12, marginLeft: 6 }}>
                    ({item.subLabel})
                  </Text>
                )}
              </div>
              <Text strong style={{ color: item.color, flexShrink: 0 }}>
                {item.value} {item.unit || ''}
              </Text>
            </div>
            <div
              style={{
                width: '100%',
                height: 10,
                background: '#f1f5f9',
                borderRadius: 6,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${widthPct}%`,
                  height: '100%',
                  background: item.color,
                  borderRadius: 6,
                  transition: 'width 0.35s ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

const ParetoSvgChart: React.FC<{ data: Bc4SuCoMaLoiDto[] }> = ({ data }) => {
  if (data.length === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="Không phát sinh dữ liệu sự cố trong kỳ"
      />
    );
  }
  const top = data.slice(0, 8);
  const totalInc = top.reduce((s, x) => s + x.soLanXayRa, 0) || 1;
  const maxCount = Math.max(...top.map((x) => x.soLanXayRa), 1);

  const svgW = 720;
  const svgH = 250;
  const padL = 44;
  const padR = 48;
  const padT = 24;
  const padB = 54;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const slotW = plotW / top.length;
  const barW = Math.min(48, slotW * 0.52);

  let cumCount = 0;
  const points = top.map((item, idx) => {
    cumCount += item.soLanXayRa;
    const cumPct = Math.min(100, Math.round((cumCount * 100) / totalInc));
    const cx = padL + idx * slotW + slotW / 2;
    const barH = (item.soLanXayRa / maxCount) * plotH;
    const barY = padT + plotH - barH;
    const lineY = padT + plotH - (cumPct / 100) * plotH;
    return { item, cx, barH, barY, cumPct, lineY };
  });

  const polylinePoints = points.map((p) => `${p.cx},${p.lineY}`).join(' ');
  const y80 = padT + plotH - 0.8 * plotH;

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg
        width="100%"
        viewBox={`0 0 ${svgW} ${svgH}`}
        style={{ minWidth: 520, display: 'block' }}
      >
        {/* Đường ngưỡng Pareto 80% */}
        <line
          x1={padL}
          y1={y80}
          x2={svgW - padR}
          y2={y80}
          stroke="#f59e0b"
          strokeDasharray="4 4"
          strokeWidth="1.5"
        />
        <text x={svgW - padR + 4} y={y80 + 4} fontSize="11" fill="#d97706" fontWeight="600">
          80%
        </text>

        {/* Trục cơ sở */}
        <line
          x1={padL}
          y1={padT + plotH}
          x2={svgW - padR}
          y2={padT + plotH}
          stroke="#cbd5e1"
          strokeWidth="1.5"
        />

        {/* Các cột tần suất sự cố */}
        {points.map((p, idx) => (
          <g key={idx}>
            <rect
              x={p.cx - barW / 2}
              y={p.barY}
              width={barW}
              height={Math.max(2, p.barH)}
              rx={4}
              fill={idx === 0 ? '#dc2626' : idx === 1 ? '#ea580c' : '#0284c7'}
              opacity={0.9}
            >
              <title>{`${p.item.maLoiId} (${p.item.tenLoaiSuCo}): ${p.item.soLanXayRa} lần | Dừng máy: ${p.item.tongGioDungMay.toFixed(1)}h | Tích lũy: ${p.cumPct}%`}</title>
            </rect>
            <text
              x={p.cx}
              y={Math.max(14, p.barY - 6)}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#0f172a"
            >
              {p.item.soLanXayRa} lần
            </text>
            <text
              x={p.cx}
              y={padT + plotH + 18}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#334155"
            >
              {p.item.maLoiId.replace('LOI-', '')}
            </text>
            <text
              x={p.cx}
              y={padT + plotH + 34}
              textAnchor="middle"
              fontSize="10"
              fill="#64748b"
            >
              {p.item.tongGioDungMay.toFixed(1)}h dừng
            </text>
          </g>
        ))}

        {/* Đường cong tích lũy Pareto */}
        <polyline
          fill="none"
          stroke="#7c3aed"
          strokeWidth="2.5"
          points={polylinePoints}
        />
        {points.map((p, idx) => (
          <g key={`pt-${idx}`}>
            <circle cx={p.cx} cy={p.lineY} r={4.5} fill="#7c3aed" stroke="#fff" strokeWidth="1.5" />
            <text
              x={p.cx}
              y={Math.max(12, p.lineY - 8)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#6d28d9"
            >
              {p.cumPct}%
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

export const ReportsView: React.FC = () => {
  const [activeReport, setActiveReport] = useState<ReportCodeType>('BC1');

  // Mặc định hiển thị kỳ báo cáo Năm nay (bao phủ toàn bộ dữ liệu lịch sử từ tháng 04–11/2026)
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([
    dayjs().startOf('year'),
    dayjs().endOf('day'),
  ]);
  const [viTriLapDatId, setViTriLapDatId] = useState<string | undefined>(
    undefined
  );
  const [boPhanQuanLyId, setBoPhanQuanLyId] = useState<string | undefined>(
    undefined
  );
  const [nhomThietBiId, setNhomThietBiId] = useState<string | undefined>(
    undefined
  );
  const [trangThaiVanHanh, setTrangThaiVanHanh] = useState<string | undefined>(
    undefined
  );
  const [chiDuoiToiThieu, setChiDuoiToiThieu] = useState<boolean>(false);
  const [bc3GroupFilter, setBc3GroupFilter] = useState<string | undefined>(
    undefined
  );

  // Danh mục lọc đơn vị & nhóm máy
  const [donVis, setDonVis] = useState<DonViDto[]>([]);
  const [nhomThietBis, setNhomThietBis] = useState<NhomThietBiDto[]>([]);

  // Dữ liệu 7 báo cáo
  const [loading, setLoading] = useState<boolean>(false);
  const [exportingFormat, setExportingFormat] =
    useState<ExportFormatType | null>(null);

  const [bc1Data, setBc1Data] = useState<Bc1TongHopDto | null>(null);
  const [bc2Data, setBc2Data] = useState<ThietBiListDto[]>([]);
  const [bc3Data, setBc3Data] = useState<Bc3TienDoPmItemDto[]>([]);
  const [bc4Data, setBc4Data] = useState<Bc4SuCoMaLoiDto[]>([]);
  const [bc5Data, setBc5Data] = useState<Bc5KhoiLuongKtvDto | null>(null);
  const [bc6Data, setBc6Data] = useState<PhuTungDto[]>([]);
  const [bc7Data, setBc7Data] = useState<Bc7XuatTonDoiChieuDto | null>(null);

  const buildFilterPayload = (): ReportFilterReq => {
    const [start, end] = dateRange;
    return {
      tuNgay: start.format('YYYY-MM-DD'),
      denNgay: end.format('YYYY-MM-DD'),
      viTriLapDatId: viTriLapDatId || undefined,
      boPhanQuanLyId: boPhanQuanLyId || undefined,
      nhomThietBiId: nhomThietBiId || undefined,
      trangThaiVanHanh: trangThaiVanHanh || undefined,
      chiDuoiToiThieu: chiDuoiToiThieu || undefined,
    };
  };

  const loadLookups = async () => {
    try {
      const [dvRes, nhomRes] = await Promise.all([
        catalogApi.getDonVis(),
        catalogApi.getNhomThietBis(),
      ]);
      if (dvRes.success && dvRes.data) setDonVis(dvRes.data);
      if (nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
    } catch {
      // ignore
    }
  };

  const loadActiveReportData = async (code: ReportCodeType = activeReport) => {
    setLoading(true);
    const filter = buildFilterPayload();
    try {
      switch (code) {
        case 'BC1': {
          const res = await reportApi.getBc1(filter);
          if (res.success && res.data) setBc1Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC1.');
          break;
        }
        case 'BC2': {
          const res = await reportApi.getBc2(filter);
          if (res.success && res.data) setBc2Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC2.');
          break;
        }
        case 'BC3': {
          const res = await reportApi.getBc3(filter);
          if (res.success && res.data) setBc3Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC3.');
          break;
        }
        case 'BC4': {
          const res = await reportApi.getBc4(filter);
          if (res.success && res.data) setBc4Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC4.');
          break;
        }
        case 'BC5': {
          const res = await reportApi.getBc5(filter);
          if (res.success && res.data) setBc5Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC5.');
          break;
        }
        case 'BC6': {
          const res = await reportApi.getBc6(filter);
          if (res.success && res.data) setBc6Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC6.');
          break;
        }
        case 'BC7': {
          const res = await reportApi.getBc7(filter);
          if (res.success && res.data) setBc7Data(res.data);
          else message.error(res.message || 'Không thể tải báo cáo BC7.');
          break;
        }
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || `Lỗi khi tải dữ liệu báo cáo ${code}.`
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    loadActiveReportData(activeReport);
  }, [
    activeReport,
    dateRange,
    viTriLapDatId,
    boPhanQuanLyId,
    nhomThietBiId,
    trangThaiVanHanh,
    chiDuoiToiThieu,
  ]);

  const handleExportFile = async (format: ExportFormatType) => {
    setExportingFormat(format);
    try {
      const filter = buildFilterPayload();
      const ok = await reportApi.exportReport(activeReport, format, filter);
      if (ok) {
        message.success(
          `Đã kết xuất báo cáo ${activeReport} ra tệp ${
            format === 'excel' ? 'Excel (.xlsx)' : 'PDF (.pdf)'
          }.`
        );
      } else {
        message.error(
          `Không thể kết xuất báo cáo ${activeReport}. Vui lòng kiểm tra bộ lọc thời gian.`
        );
      }
    } finally {
      setExportingFormat(null);
    }
  };

  const handleQuickRange = (
    preset: 'thisMonth' | 'nov2026' | 'thisQuarter' | 'thisYear'
  ) => {
    const now = dayjs();
    if (preset === 'thisMonth') {
      setDateRange([now.startOf('month'), now.endOf('day')]);
    } else if (preset === 'nov2026') {
      setDateRange([
        dayjs('2026-11-01').startOf('day'),
        dayjs('2026-11-30').endOf('day'),
      ]);
    } else if (preset === 'thisQuarter') {
      const qStartMonth = Math.floor(now.month() / 3) * 3;
      setDateRange([
        now.month(qStartMonth).startOf('month'),
        now.endOf('day'),
      ]);
    } else {
      setDateRange([now.startOf('year'), now.endOf('day')]);
    }
  };

  // Thống kê phụ trợ cho BC2
  const bc2Stats = useMemo(() => {
    const byGroupMap = new Map<string, number>();
    bc2Data.forEach((tb) => {
      byGroupMap.set(
        tb.tenNhomThietBi,
        (byGroupMap.get(tb.tenNhomThietBi) || 0) + 1
      );
    });
    const byGroup = Array.from(byGroupMap.entries())
      .map(([label, value]) => ({
        label,
        value,
        color: '#008080',
        unit: 'máy',
      }))
      .sort((a, b) => b.value - a.value);

    const statusSegments: DonutSegmentItem[] = [
      {
        label: 'Đang hoạt động',
        value: bc2Data.filter((x) => x.trangThaiVanHanh === 'DangHoatDong').length,
        color: '#16a34a',
      },
      {
        label: 'Đang bảo trì',
        value: bc2Data.filter((x) => x.trangThaiVanHanh === 'DangBaoTri').length,
        color: '#f59e0b',
      },
      {
        label: 'Dừng do sự cố',
        value: bc2Data.filter((x) => x.trangThaiVanHanh === 'DungDoSuCo').length,
        color: '#dc2626',
      },
      {
        label: 'Dự phòng',
        value: bc2Data.filter((x) => x.trangThaiVanHanh === 'DuPhong').length,
        color: '#0284c7',
      },
      {
        label: 'Ngừng sử dụng',
        value: bc2Data.filter((x) => x.trangThaiVanHanh === 'NgungSuDung').length,
        color: '#64748b',
      },
    ];

    return { byGroup, statusSegments };
  }, [bc2Data]);

  // Thống kê phụ trợ cho BC3
  const bc3Stats = useMemo(() => {
    const onTime = bc3Data.filter((x) => x.nhomKetQua === 'HoanThanhDungHan').length;
    const late = bc3Data.filter((x) => x.nhomKetQua === 'HoanThanhTreHan').length;
    const pending = bc3Data.filter((x) => x.nhomKetQua === 'ChuaThucHien').length;
    const overdue = bc3Data.filter((x) => x.nhomKetQua === 'DangQuaHan').length;

    const byMachineMap = new Map<string, number>();
    bc3Data.forEach((x) => {
      const k = `${x.tenThietBi} (${x.thietBiId})`;
      byMachineMap.set(k, (byMachineMap.get(k) || 0) + 1);
    });
    const topMachines = Array.from(byMachineMap.entries())
      .map(([label, value]) => ({
        label,
        value,
        color: '#0284c7',
        unit: 'kỳ PM',
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    return {
      total: bc3Data.length,
      onTime,
      late,
      pending,
      overdue,
      topMachines,
    };
  }, [bc3Data]);

  const filteredBc3Data = useMemo(() => {
    if (!bc3GroupFilter) return bc3Data;
    return bc3Data.filter((x) => x.nhomKetQua === bc3GroupFilter);
  }, [bc3Data, bc3GroupFilter]);

  // Thống kê Pareto phụ trợ cho BC4
  const bc4TotalIncidents = useMemo(
    () => bc4Data.reduce((acc, x) => acc + x.soLanXayRa, 0),
    [bc4Data]
  );
  const bc4TotalDowntime = useMemo(
    () => bc4Data.reduce((acc, x) => acc + x.tongGioDungMay, 0),
    [bc4Data]
  );

  // Thống kê phụ trợ cho BC6
  const bc6ChartData = useMemo(() => {
    const byTypeMap = new Map<string, number>();
    bc6Data.forEach((p) => {
      byTypeMap.set(p.loaiPhuTung, (byTypeMap.get(p.loaiPhuTung) || 0) + 1);
    });
    const colors: Record<string, string> = {
      CoKhi: '#0284c7',
      Dien: '#f59e0b',
      TieuHao: '#16a34a',
      DungCu: '#7c3aed',
    };
    const segments: DonutSegmentItem[] = Array.from(byTypeMap.entries()).map(
      ([loai, cnt]) => ({
        label: getLoaiPhuTungMeta(loai).text,
        value: cnt,
        color: colors[loai] || '#008080',
      })
    );

    const topStockBars: HorizontalBarItem[] = [...bc6Data]
      .sort((a, b) => b.tonKhoKhaDung - a.tonKhoKhaDung)
      .slice(0, 7)
      .map((p) => ({
        label: `${p.tenPhuTung} (${p.phuTungId})`,
        subLabel: `Tối thiểu: ${p.mucTonToiThieu} ${p.donViTinh}`,
        value: p.tonKhoKhaDung,
        color: p.isDuoiMucToiThieu ? '#dc2626' : '#008080',
        unit: p.donViTinh,
      }));

    return { segments, topStockBars };
  }, [bc6Data]);

  // Thống kê phụ trợ cho BC7
  const bc7ChartData = useMemo(() => {
    if (!bc7Data) return { matchSegments: [], topUsedBars: [] };
    const rows = bc7Data.doiChieuDuTruThucDung;
    const exact = rows.filter((r) => r.chenhLech === 0).length;
    const over = rows.filter((r) => r.chenhLech > 0).length;
    const under = rows.filter((r) => r.chenhLech < 0).length;

    const matchSegments: DonutSegmentItem[] = [
      { label: 'Khớp đúng dự trù', value: exact, color: '#16a34a' },
      { label: 'Vượt mức dự trù', value: over, color: '#dc2626' },
      { label: 'Dùng ít hơn dự trù', value: under, color: '#0284c7' },
    ];

    const topUsedBars: HorizontalBarItem[] = [...bc7Data.bienDongTheoPhuTung]
      .sort((a, b) => b.tongXuatDung - a.tongXuatDung)
      .slice(0, 7)
      .map((b) => ({
        label: `${b.tenPhuTung} (${b.phuTungId})`,
        subLabel: `Tồn cuối kỳ: ${b.tonCuoiKyHienCo} ${b.donViTinh}`,
        value: b.tongXuatDung,
        color: '#008080',
        unit: b.donViTinh,
      }));

    return { matchSegments, topUsedBars };
  }, [bc7Data]);

  const currentMeta = REPORT_META_MAP[activeReport];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Phân hệ 6.0 */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0, color: '#0f294a' }}>
            Báo cáo & Biểu đồ Thống kê Quản trị (BC1 – BC7)
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            Phân tích trực quan bằng hệ thống biểu đồ tổng quát kết hợp bảng dữ liệu chi tiết theo kỳ và kết xuất Excel (`.xlsx`) / PDF (`.pdf`).
          </Paragraph>
        </div>

        {/* Cụm nút 6.4 Kết xuất báo cáo (Excel, PDF) */}
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => loadActiveReportData(activeReport)}
          >
            Tổng hợp lại
          </Button>
          <Button
            type="primary"
            icon={<FileExcelOutlined />}
            loading={exportingFormat === 'excel'}
            style={{ backgroundColor: '#1d6f42', borderColor: '#1d6f42' }}
            onClick={() => handleExportFile('excel')}
          >
            Kết xuất Excel (.xlsx)
          </Button>
          <Button
            type="primary"
            danger
            icon={<FilePdfOutlined />}
            loading={exportingFormat === 'pdf'}
            onClick={() => handleExportFile('pdf')}
          >
            Kết xuất PDF (.pdf)
          </Button>
        </Space>
      </div>

      {/* Thanh Bộ lọc thời gian / đơn vị dùng chung */}
      <Card
        size="small"
        style={{
          borderRadius: 10,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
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
          <Space wrap>
            <Text strong>Kỳ báo cáo:</Text>
            <RangePicker
              allowClear={false}
              format="DD/MM/YYYY"
              value={dateRange}
              onChange={(vals) => {
                if (vals && vals[0] && vals[1]) {
                  setDateRange([vals[0], vals[1]]);
                }
              }}
            />
            <Button size="small" onClick={() => handleQuickRange('thisMonth')}>
              Tháng này
            </Button>
            <Button size="small" onClick={() => handleQuickRange('nov2026')}>
              Tháng 11/2026
            </Button>
            <Button
              size="small"
              onClick={() => handleQuickRange('thisQuarter')}
            >
              Quý này
            </Button>
            <Button
              size="small"
              type="primary"
              ghost
              onClick={() => handleQuickRange('thisYear')}
            >
              Toàn năm 2026
            </Button>
          </Space>

          {/* Bộ lọc mở rộng theo từng loại báo cáo */}
          {activeReport === 'BC2' && (
            <Space wrap>
              <Select
                placeholder="Lọc Vị trí lắp đặt"
                allowClear
                style={{ width: 175 }}
                value={viTriLapDatId}
                onChange={(v) => setViTriLapDatId(v)}
                options={donVis.map((d) => ({
                  value: d.donViId,
                  label: `${d.tenDonVi}`,
                }))}
              />
              <Select
                placeholder="Lọc Bộ phận quản lý"
                allowClear
                style={{ width: 175 }}
                value={boPhanQuanLyId}
                onChange={(v) => setBoPhanQuanLyId(v)}
                options={donVis.map((d) => ({
                  value: d.donViId,
                  label: `${d.tenDonVi}`,
                }))}
              />
              <Select
                placeholder="Lọc Nhóm thiết bị"
                allowClear
                style={{ width: 175 }}
                value={nhomThietBiId}
                onChange={(v) => setNhomThietBiId(v)}
                options={nhomThietBis.map((n) => ({
                  value: n.nhomThietBiId,
                  label: n.tenNhom,
                }))}
              />
              <Select
                placeholder="Lọc Trạng thái máy"
                allowClear
                style={{ width: 160 }}
                value={trangThaiVanHanh}
                onChange={(v) => setTrangThaiVanHanh(v)}
                options={[
                  { value: 'DangHoatDong', label: 'Đang hoạt động' },
                  { value: 'DungDoSuCo', label: 'Dừng do sự cố' },
                  { value: 'DangBaoTri', label: 'Đang bảo trì' },
                  { value: 'DuPhong', label: 'Dự phòng' },
                  { value: 'NgungSuDung', label: 'Ngừng sử dụng' },
                ]}
              />
            </Space>
          )}

          {activeReport === 'BC6' && (
            <Space>
              <Switch
                checked={chiDuoiToiThieu}
                onChange={(checked) => setChiDuoiToiThieu(checked)}
              />
              <Text strong style={{ color: chiDuoiToiThieu ? '#cf1322' : undefined }}>
                Chỉ hiển thị phụ tùng dưới mức tồn tối thiểu
              </Text>
            </Space>
          )}
        </div>
      </Card>

      {/* Tabs 7 Báo cáo Quản trị (BC1 đến BC7) */}
      <Card style={{ borderRadius: 10 }} styles={{ body: { paddingTop: 12 } }}>
        <Tabs
          activeKey={activeReport}
          onChange={(k) => setActiveReport(k as ReportCodeType)}
          items={[
            {
              key: 'BC1',
              label: (
                <Space size={6}>
                  <BarChartOutlined />
                  <span>BC1: Tổng hợp bảo trì</span>
                </Space>
              ),
            },
            {
              key: 'BC2',
              label: (
                <Space size={6}>
                  <ToolOutlined />
                  <span>BC2: Tình trạng thiết bị</span>
                </Space>
              ),
            },
            {
              key: 'BC3',
              label: (
                <Space size={6}>
                  <ScheduleOutlined />
                  <span>BC3: Tiến độ định kỳ</span>
                </Space>
              ),
            },
            {
              key: 'BC4',
              label: (
                <Space size={6}>
                  <AlertOutlined />
                  <span>BC4: Biểu đồ Pareto mã lỗi</span>
                </Space>
              ),
            },
            {
              key: 'BC5',
              label: (
                <Space size={6}>
                  <TeamOutlined />
                  <span>BC5: Giờ công KTV</span>
                </Space>
              ),
            },
            {
              key: 'BC6',
              label: (
                <Space size={6}>
                  <InboxOutlined />
                  <span>BC6: Tồn kho tối thiểu</span>
                </Space>
              ),
            },
            {
              key: 'BC7',
              label: (
                <Space size={6}>
                  <SwapOutlined />
                  <span>BC7: Xuất nhập tồn</span>
                </Space>
              ),
            },
          ]}
        />

        {/* Banner thông tin báo cáo đang chọn */}
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={<Text strong>{currentMeta.title}</Text>}
          description={currentMeta.subtitle}
        />

        {/* ====================================================================
            NỘI DUNG BC1: BÁO CÁO TỔNG HỢP HOẠT ĐỘNG BẢO TRÌ (6.2.1)
            ==================================================================== */}
        {activeReport === 'BC1' && bc1Data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#f6ffed' }}>
                  <Statistic
                    title="Tỷ lệ hoàn thành PM đúng hạn"
                    value={bc1Data.tyLePmDungHanPhanTram}
                    precision={2}
                    suffix={`% (${bc1Data.soKeHoachPmDungHan}/${
                      bc1Data.soKeHoachPmDungHan + bc1Data.soKeHoachPmTreHan
                    })`}
                    valueStyle={{ color: '#389e0d', fontWeight: 700 }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#e6f7ff' }}>
                  <Statistic
                    title="Tổng giờ công kỹ thuật viên"
                    value={bc1Data.tongGioCongKtv}
                    precision={2}
                    suffix="giờ"
                    valueStyle={{ color: '#096dd9', fontWeight: 700 }}
                    prefix={<ClockCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#fff1f0' }}>
                  <Statistic
                    title="Tổng giờ dừng máy sự cố"
                    value={bc1Data.tongGioDungMaySuCo}
                    precision={2}
                    suffix="giờ"
                    valueStyle={{ color: '#cf1322', fontWeight: 700 }}
                    prefix={<ThunderboltOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small" style={{ borderRadius: 8, background: '#f9f0ff' }}>
                  <Statistic
                    title="Tổng số lượng phụ tùng xuất dùng"
                    value={bc1Data.tongSoLuongPhuTungXuat}
                    precision={2}
                    suffix="đơn vị"
                    valueStyle={{ color: '#531dab', fontWeight: 700 }}
                    prefix={<InboxOutlined />}
                  />
                </Card>
              </Col>
            </Row>

            {/* KHỐI BIỂU ĐỒ TỔNG QUÁT BC1 */}
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={8}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <PieChartOutlined style={{ color: '#008080' }} />
                      <span>Biểu đồ Trạng thái Vận hành Thiết bị</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <OverviewDonutChart
                    centerTitle="Tổng thiết bị"
                    centerValue={bc1Data.thietBiTheoTrangThai.reduce(
                      (s, x) => s + x.soLuong,
                      0
                    )}
                    unit="máy"
                    segments={bc1Data.thietBiTheoTrangThai.map((x) => {
                      const colorMap: Record<string, string> = {
                        DangHoatDong: '#16a34a',
                        DangBaoTri: '#f59e0b',
                        DungDoSuCo: '#dc2626',
                        DuPhong: '#0284c7',
                        NgungSuDung: '#64748b',
                      };
                      return {
                        label: getStatusMeta(x.trangThai).text,
                        value: x.soLuong,
                        color: colorMap[x.trangThai] || '#008080',
                      };
                    })}
                  />
                </Card>
              </Col>

              <Col xs={24} lg={8}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <PieChartOutlined style={{ color: '#0284c7' }} />
                      <span>Biểu đồ Cơ cấu Loại Lệnh Bảo trì</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <OverviewDonutChart
                    centerTitle="Tổng lệnh"
                    centerValue={bc1Data.lenhTheoLoai.reduce(
                      (s, x) => s + x.soLuong,
                      0
                    )}
                    unit="lệnh"
                    segments={bc1Data.lenhTheoLoai.map((x) => ({
                      label: LoaiLenhMetaMap[x.trangThai]?.text || x.trangThai,
                      value: x.soLuong,
                      color:
                        x.trangThai === 'BaoTriPhongNgua' ? '#008080' : '#ea580c',
                    }))}
                  />
                </Card>
              </Col>

              <Col xs={24} lg={8}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <BarChartOutlined style={{ color: '#16a34a' }} />
                      <span>Biểu đồ Tiến độ Lệnh & Yêu cầu Báo hỏng</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <HorizontalBarChart
                    items={[
                      ...bc1Data.lenhTheoTrangThai.map((x) => ({
                        label: `Lệnh: ${
                          TrangThaiLenhMetaMap[x.trangThai]?.text || x.trangThai
                        }`,
                        value: x.soLuong,
                        color: '#008080',
                        unit: 'lệnh',
                      })),
                      ...bc1Data.yeuCauTheoTrangThai.map((x) => ({
                        label: `Yêu cầu: ${
                          TrangThaiYeuCauMetaMap[x.trangThai]?.text || x.trangThai
                        }`,
                        value: x.soLuong,
                        color: '#0284c7',
                        unit: 'phiếu',
                      })),
                    ]}
                  />
                </Card>
              </Col>
            </Row>

            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Card
                  size="small"
                  title="1. Bảng cơ cấu thiết bị theo trạng thái vận hành"
                >
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.thietBiTheoTrangThai}
                    columns={[
                      {
                        title: 'Trạng thái vận hành',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = getStatusMeta(st);
                          return <Tag color={meta.tagColor}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số lượng thiết bị',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>

              <Col xs={24} md={12}>
                <Card
                  size="small"
                  title="2. Bảng cơ cấu yêu cầu báo hỏng trong kỳ"
                >
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.yeuCauTheoTrangThai}
                    columns={[
                      {
                        title: 'Trạng thái yêu cầu',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = TrangThaiYeuCauMetaMap[st] || {
                            text: st,
                            color: 'default',
                          };
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số phiếu yêu cầu',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>

              <Col xs={24} md={12}>
                <Card size="small" title="3. Bảng số lệnh bảo trì theo phân loại">
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.lenhTheoLoai}
                    columns={[
                      {
                        title: 'Loại lệnh bảo trì',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = LoaiLenhMetaMap[st] || {
                            text: st,
                            color: 'default',
                          };
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số lượng lệnh',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>

              <Col xs={24} md={12}>
                <Card size="small" title="4. Bảng cơ cấu lệnh bảo trì theo trạng thái">
                  <Table<TrangThaiCountDto>
                    size="small"
                    rowKey="trangThai"
                    pagination={false}
                    dataSource={bc1Data.lenhTheoTrangThai}
                    columns={[
                      {
                        title: 'Trạng thái lệnh',
                        dataIndex: 'trangThai',
                        render: (st: string) => {
                          const meta = TrangThaiLenhMetaMap[st] || {
                            text: st,
                            color: 'default',
                          };
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Số lượng lệnh',
                        dataIndex: 'soLuong',
                        align: 'right',
                        render: (v: number) => <Text strong>{v}</Text>,
                      },
                    ]}
                  />
                </Card>
              </Col>
            </Row>
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC2: THỐNG KÊ DANH SÁCH & TÌNH TRẠNG THIẾT BỊ (6.2.2)
            ==================================================================== */}
        {activeReport === 'BC2' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={10}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <PieChartOutlined style={{ color: '#008080' }} />
                      <span>Biểu đồ Tỷ trọng Trạng thái Thiết bị</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <OverviewDonutChart
                    centerTitle="Thiết bị"
                    centerValue={bc2Data.length}
                    unit="máy"
                    segments={bc2Stats.statusSegments}
                  />
                </Card>
              </Col>
              <Col xs={24} lg={14}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <BarChartOutlined style={{ color: '#0284c7' }} />
                      <span>Biểu đồ Phân bố Thiết bị theo Nhóm Chủng loại</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <HorizontalBarChart items={bc2Stats.byGroup.slice(0, 7)} />
                </Card>
              </Col>
            </Row>

            <Table<ThietBiListDto>
              rowKey="thietBiId"
              loading={loading}
              dataSource={bc2Data}
              pagination={{ pageSize: 10, showSizeChanger: true }}
              scroll={{ x: 1100 }}
              columns={[
                {
                  title: 'Mã thiết bị',
                  dataIndex: 'thietBiId',
                  width: 130,
                  render: (id: string) => (
                    <Text strong code style={{ color: '#008080' }}>
                      {id}
                    </Text>
                  ),
                },
                {
                  title: 'Tên thiết bị & Model',
                  key: 'tenThietBi',
                  render: (_: any, r: ThietBiListDto) => (
                    <div>
                      <Text strong>{r.tenThietBi}</Text>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        Model: {r.model} • Serial: {r.serial} ({r.nhaSanXuat})
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'Nhóm thiết bị',
                  dataIndex: 'tenNhomThietBi',
                  width: 170,
                },
                {
                  title: 'Vị trí lắp đặt',
                  dataIndex: 'tenViTriLapDat',
                  width: 165,
                },
                {
                  title: 'Bộ phận quản lý',
                  dataIndex: 'tenBoPhanQuanLy',
                  width: 165,
                },
                {
                  title: 'Ngày đưa vào SD',
                  dataIndex: 'ngayDuaVaoSuDung',
                  width: 130,
                  render: (d: string) => dayjs(d).format('DD/MM/YYYY'),
                },
                {
                  title: 'Tuổi thọ máy',
                  dataIndex: 'tuoiThoNgay',
                  width: 150,
                  align: 'right',
                  render: (days: number) => (
                    <Tooltip title={`${(days / 365).toFixed(1)} năm vận hành`}>
                      <Tag color="geekblue" style={{ fontWeight: 600 }}>
                        {days.toLocaleString('vi-VN')} ngày
                      </Tag>
                    </Tooltip>
                  ),
                },
                {
                  title: 'Trạng thái vận hành',
                  dataIndex: 'trangThaiVanHanh',
                  width: 155,
                  render: (st: string) => {
                    const meta = StatusColorMap[st] || getStatusMeta(st);
                    return <Tag color={meta.tagColor}>{meta.text}</Tag>;
                  },
                },
              ]}
            />
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC3: TIẾN ĐỘ BẢO TRÌ PHÒNG NGỪA ĐÚNG HẠN, TRỄ HẠN (6.2.3)
            ==================================================================== */}
        {activeReport === 'BC3' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  hoverable
                  onClick={() =>
                    setBc3GroupFilter((prev) =>
                      prev === 'HoanThanhDungHan' ? undefined : 'HoanThanhDungHan'
                    )
                  }
                  style={{
                    borderRadius: 8,
                    background: '#f6ffed',
                    border:
                      bc3GroupFilter === 'HoanThanhDungHan'
                        ? '2px solid #389e0d'
                        : undefined,
                  }}
                >
                  <Statistic
                    title="Hoàn thành đúng hạn"
                    value={bc3Stats.onTime}
                    valueStyle={{ color: '#389e0d', fontWeight: 700 }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  hoverable
                  onClick={() =>
                    setBc3GroupFilter((prev) =>
                      prev === 'HoanThanhTreHan' ? undefined : 'HoanThanhTreHan'
                    )
                  }
                  style={{
                    borderRadius: 8,
                    background: '#fff7e6',
                    border:
                      bc3GroupFilter === 'HoanThanhTreHan'
                        ? '2px solid #d46b08'
                        : undefined,
                  }}
                >
                  <Statistic
                    title="Hoàn thành trễ hạn"
                    value={bc3Stats.late}
                    valueStyle={{ color: '#d46b08', fontWeight: 700 }}
                    prefix={<ClockCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  hoverable
                  onClick={() =>
                    setBc3GroupFilter((prev) =>
                      prev === 'ChuaThucHien' ? undefined : 'ChuaThucHien'
                    )
                  }
                  style={{
                    borderRadius: 8,
                    background: '#e6f7ff',
                    border:
                      bc3GroupFilter === 'ChuaThucHien'
                        ? '2px solid #096dd9'
                        : undefined,
                  }}
                >
                  <Statistic
                    title="Chưa thực hiện (Trong hạn)"
                    value={bc3Stats.pending}
                    valueStyle={{ color: '#096dd9', fontWeight: 700 }}
                    prefix={<ScheduleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card
                  size="small"
                  hoverable
                  onClick={() =>
                    setBc3GroupFilter((prev) =>
                      prev === 'DangQuaHan' ? undefined : 'DangQuaHan'
                    )
                  }
                  style={{
                    borderRadius: 8,
                    background: '#fff1f0',
                    border:
                      bc3GroupFilter === 'DangQuaHan'
                        ? '2px solid #cf1322'
                        : undefined,
                  }}
                >
                  <Statistic
                    title="Đang quá hạn"
                    value={bc3Stats.overdue}
                    valueStyle={{ color: '#cf1322', fontWeight: 700 }}
                    prefix={<WarningOutlined />}
                  />
                </Card>
              </Col>
            </Row>

            {/* BIỂU ĐỒ TỔNG QUÁT BC3 */}
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={10}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <PieChartOutlined style={{ color: '#16a34a' }} />
                      <span>Biểu đồ Tỷ lệ Hoàn thành Bảo trì Định kỳ (PM)</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <OverviewDonutChart
                    centerTitle="Tổng kỳ PM"
                    centerValue={bc3Stats.total}
                    unit="kỳ"
                    segments={[
                      {
                        label: 'Hoàn thành đúng hạn',
                        value: bc3Stats.onTime,
                        color: '#16a34a',
                      },
                      {
                        label: 'Hoàn thành trễ hạn',
                        value: bc3Stats.late,
                        color: '#f59e0b',
                      },
                      {
                        label: 'Chưa thực hiện (Trong hạn)',
                        value: bc3Stats.pending,
                        color: '#0284c7',
                      },
                      {
                        label: 'Đang quá hạn',
                        value: bc3Stats.overdue,
                        color: '#dc2626',
                      },
                    ]}
                  />
                </Card>
              </Col>
              <Col xs={24} lg={14}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <BarChartOutlined style={{ color: '#0284c7' }} />
                      <span>Biểu đồ Phân bố Kỳ Bảo dưỡng Định kỳ theo Thiết bị</span>
                    </Space>
                  }
                  extra={
                    bc3GroupFilter && (
                      <Button size="small" onClick={() => setBc3GroupFilter(undefined)}>
                        Bỏ lọc nhóm ({NhomKetQuaPmMetaMap[bc3GroupFilter]?.text})
                      </Button>
                    )
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <HorizontalBarChart items={bc3Stats.topMachines} />
                </Card>
              </Col>
            </Row>

            <Table<Bc3TienDoPmItemDto>
              rowKey={(r) =>
                `${r.keHoachId}_${r.lenhBaoTriId || 'OPEN'}_${r.nhomKetQua}_${r.ngayDenHanTiepTheo}`
              }
              loading={loading}
              dataSource={filteredBc3Data}
              pagination={{ pageSize: 10, showSizeChanger: true }}
              scroll={{ x: 960 }}
              columns={[
                {
                  title: 'Mã kế hoạch',
                  dataIndex: 'keHoachId',
                  width: 135,
                  render: (id: string) => (
                    <Text strong code style={{ color: '#008080' }}>
                      {id}
                    </Text>
                  ),
                },
                {
                  title: 'Tên kế hoạch bảo dưỡng',
                  dataIndex: 'tenKeHoach',
                  render: (t: string) => <Text strong>{t}</Text>,
                },
                {
                  title: 'Thiết bị áp dụng',
                  key: 'thietBi',
                  width: 220,
                  render: (_: any, r: Bc3TienDoPmItemDto) => (
                    <span>
                      {r.tenThietBi} <Text type="secondary">({r.thietBiId})</Text>
                    </span>
                  ),
                },
                {
                  title: 'Mốc hạn bảo trì',
                  dataIndex: 'ngayDenHanTiepTheo',
                  width: 135,
                  render: (d: string) => dayjs(d).format('DD/MM/YYYY'),
                },
                {
                  title: 'Lệnh bảo trì',
                  dataIndex: 'lenhBaoTriId',
                  width: 145,
                  render: (id?: string | null) =>
                    id ? (
                      <Tag color="geekblue">{id}</Tag>
                    ) : (
                      <Text type="secondary">Chưa sinh lệnh</Text>
                    ),
                },
                {
                  title: 'Thời điểm hoàn thành',
                  dataIndex: 'thoiDiemHoanThanh',
                  width: 165,
                  render: (dt?: string | null) =>
                    dt ? dayjs(dt).format('DD/MM/YYYY HH:mm') : '—',
                },
                {
                  title: 'Phân nhóm kết quả PM',
                  dataIndex: 'nhomKetQua',
                  width: 185,
                  render: (nhom: string) => {
                    const meta = NhomKetQuaPmMetaMap[nhom] || {
                      text: nhom,
                      color: 'default',
                    };
                    return (
                      <Tag color={meta.color} style={{ fontWeight: 600 }}>
                        {meta.text}
                      </Tag>
                    );
                  },
                },
              ]}
            />
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC4: TẦN SUẤT SỰ CỐ THEO MÃ LỖI VÀ NGUYÊN NHÂN GỐC (6.2.4)
            ==================================================================== */}
        {activeReport === 'BC4' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={24} sm={8}>
                <Card size="small" style={{ borderRadius: 8, background: '#fff1f0' }}>
                  <Statistic
                    title="Tổng số vụ sự cố phát sinh"
                    value={bc4TotalIncidents}
                    suffix="vụ"
                    valueStyle={{ color: '#cf1322', fontWeight: 700 }}
                    prefix={<AlertOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={8}>
                <Card size="small" style={{ borderRadius: 8, background: '#fff7e6' }}>
                  <Statistic
                    title="Tổng thời gian dừng máy sự cố"
                    value={bc4TotalDowntime}
                    precision={2}
                    suffix="giờ"
                    valueStyle={{ color: '#d46b08', fontWeight: 700 }}
                    prefix={<ClockCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={8}>
                <Card size="small" style={{ borderRadius: 8, background: '#f0f5ff' }}>
                  <Statistic
                    title="Mã lỗi chiếm tỷ trọng cao nhất"
                    value={
                      bc4Data[0]
                        ? `${bc4Data[0].tenLoaiSuCo} (${bc4Data[0].soLanXayRa} vụ)`
                        : '—'
                    }
                    valueStyle={{ color: '#1d39c4', fontWeight: 700, fontSize: 16 }}
                  />
                </Card>
              </Col>
            </Row>

            {/* BIỂU ĐỒ PARETO BC4 */}
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={15}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <BarChartOutlined style={{ color: '#dc2626' }} />
                      <span>
                        Biểu đồ Pareto Tần suất Sự cố & Đường Tích lũy (%) theo Mã lỗi
                      </span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <ParetoSvgChart data={bc4Data} />
                </Card>
              </Col>
              <Col xs={24} lg={9}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <ClockCircleOutlined style={{ color: '#ea580c' }} />
                      <span>Biểu đồ So sánh Giờ Dừng máy theo Mã lỗi</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <HorizontalBarChart
                    items={bc4Data.slice(0, 6).map((x, idx) => ({
                      label: `${x.tenLoaiSuCo}`,
                      subLabel: `${x.soLanXayRa} lần`,
                      value: Number(x.tongGioDungMay.toFixed(2)),
                      color: idx === 0 ? '#dc2626' : '#ea580c',
                      unit: 'giờ',
                    }))}
                  />
                </Card>
              </Col>
            </Row>

            <Table<Bc4SuCoMaLoiDto>
              rowKey="maLoiId"
              loading={loading}
              dataSource={bc4Data}
              pagination={false}
              scroll={{ x: 960 }}
              locale={{
                emptyText: (
                  <Empty description="Không phát sinh báo cáo sự cố nào trong kỳ đã chọn" />
                ),
              }}
              columns={[
                {
                  title: 'Hạng Pareto',
                  key: 'rank',
                  width: 105,
                  align: 'center',
                  render: (_: any, __: any, index: number) => (
                    <Tag
                      color={index === 0 ? 'error' : index === 1 ? 'volcano' : 'geekblue'}
                      style={{ fontWeight: 700 }}
                    >
                      #{index + 1}
                    </Tag>
                  ),
                },
                {
                  title: 'Mã lỗi chuẩn',
                  dataIndex: 'maLoiId',
                  width: 150,
                  render: (id: string) => (
                    <Text strong code style={{ color: '#cf1322' }}>
                      {id}
                    </Text>
                  ),
                },
                {
                  title: 'Tên loại sự cố',
                  dataIndex: 'tenLoaiSuCo',
                  width: 220,
                  render: (name: string) => <Text strong>{name}</Text>,
                },
                {
                  title: 'Số lần phát sinh & Tỷ trọng',
                  key: 'soLan',
                  width: 220,
                  render: (_: any, r: Bc4SuCoMaLoiDto) => {
                    const pct =
                      bc4TotalIncidents > 0
                        ? Math.round((r.soLanXayRa * 100) / bc4TotalIncidents)
                        : 0;
                    return (
                      <div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                          }}
                        >
                          <Text strong>{r.soLanXayRa} lần</Text>
                          <Text type="secondary">{pct}%</Text>
                        </div>
                        <Progress
                          percent={pct}
                          size="small"
                          showInfo={false}
                          strokeColor="#cf1322"
                        />
                      </div>
                    );
                  },
                },
                {
                  title: 'Tổng giờ dừng máy',
                  dataIndex: 'tongGioDungMay',
                  width: 175,
                  align: 'right',
                  render: (hrs: number) => (
                    <Tag color="volcano" style={{ fontSize: 13, fontWeight: 600 }}>
                      {hrs.toFixed(2)} giờ
                    </Tag>
                  ),
                },
                {
                  title: 'Danh sách Nguyên nhân gốc rễ đã ghi nhận',
                  dataIndex: 'danhSachNguyenNhanGoc',
                  render: (reasons: string[]) => (
                    <Space direction="vertical" size={2}>
                      {reasons.map((rs, i) => (
                        <div key={i}>• {rs}</div>
                      ))}
                    </Space>
                  ),
                },
              ]}
            />
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC5: KHỐI LƯỢNG CÔNG VIỆC VÀ GIỜ CÔNG KỸ THUẬT VIÊN (6.3.1)
            ==================================================================== */}
        {activeReport === 'BC5' && bc5Data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={14}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <BarChartOutlined style={{ color: '#008080' }} />
                      <span>
                        Biểu đồ Top Kỹ thuật viên theo Tổng Giờ công Thực tế & Số lệnh
                      </span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <HorizontalBarChart
                    items={[...bc5Data.theoKyThuatVien]
                      .sort((a, b) => b.tongGioCong - a.tongGioCong)
                      .slice(0, 8)
                      .map((k) => ({
                        label: `${k.hoTen} (${k.nhanVienId})`,
                        subLabel: `${k.soLenhThamGia} lệnh`,
                        value: Number(Number(k.tongGioCong).toFixed(2)),
                        color: '#008080',
                        unit: 'giờ',
                      }))}
                  />
                </Card>
              </Col>
              <Col xs={24} lg={10}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <PieChartOutlined style={{ color: '#0284c7' }} />
                      <span>Biểu đồ Cơ cấu Giờ công theo Bộ phận</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <OverviewDonutChart
                    centerTitle="Tổng giờ công"
                    centerValue={bc5Data.theoBoPhan
                      .reduce((s, b) => s + Number(b.tongGioCong), 0)
                      .toFixed(1)}
                    unit="giờ"
                    segments={bc5Data.theoBoPhan.map((b, idx) => ({
                      label: b.tenDonVi,
                      value: Number(Number(b.tongGioCong).toFixed(2)),
                      color:
                        idx === 0
                          ? '#008080'
                          : idx === 1
                          ? '#0284c7'
                          : '#7c3aed',
                    }))}
                  />
                </Card>
              </Col>
            </Row>

            <Row gutter={[16, 16]}>
              <Col xs={24} lg={15}>
                <Card
                  size="small"
                  title={`1. Thống kê chi tiết theo từng Kỹ thuật viên (${bc5Data.theoKyThuatVien.length} KTV)`}
                >
                  <Table<Bc5KtvItemDto>
                    size="small"
                    rowKey="nhanVienId"
                    loading={loading}
                    pagination={{ pageSize: 8 }}
                    dataSource={bc5Data.theoKyThuatVien}
                    columns={[
                      {
                        title: 'Mã NV',
                        dataIndex: 'nhanVienId',
                        width: 100,
                        render: (id: string) => <Text code>{id}</Text>,
                      },
                      {
                        title: 'Họ tên Kỹ thuật viên',
                        dataIndex: 'hoTen',
                        render: (name: string) => <Text strong>{name}</Text>,
                      },
                      {
                        title: 'Bộ phận / Đơn vị',
                        dataIndex: 'tenDonVi',
                      },
                      {
                        title: 'Số lệnh tham gia',
                        dataIndex: 'soLenhThamGia',
                        width: 135,
                        align: 'right',
                        render: (v: number) => <Tag color="geekblue">{v} lệnh</Tag>,
                      },
                      {
                        title: 'Tổng giờ công thực tế',
                        dataIndex: 'tongGioCong',
                        width: 165,
                        align: 'right',
                        render: (v: number) => (
                          <Text strong style={{ color: '#008080', fontSize: 14 }}>
                            {Number(v).toFixed(2)} giờ
                          </Text>
                        ),
                      },
                    ]}
                  />
                </Card>
              </Col>

              <Col xs={24} lg={9}>
                <Card
                  size="small"
                  title={`2. Tổng hợp theo Bộ phận (${bc5Data.theoBoPhan.length} đơn vị)`}
                >
                  <Table<Bc5BoPhanItemDto>
                    size="small"
                    rowKey="donViId"
                    loading={loading}
                    pagination={false}
                    dataSource={bc5Data.theoBoPhan}
                    columns={[
                      {
                        title: 'Mã ĐV',
                        dataIndex: 'donViId',
                        width: 100,
                        render: (id: string) => <Text code>{id}</Text>,
                      },
                      {
                        title: 'Tên bộ phận',
                        dataIndex: 'tenDonVi',
                        render: (name: string) => <Text strong>{name}</Text>,
                      },
                      {
                        title: 'Số lượt',
                        dataIndex: 'soLuotThamGia',
                        width: 85,
                        align: 'right',
                      },
                      {
                        title: 'Tổng giờ công',
                        dataIndex: 'tongGioCong',
                        width: 125,
                        align: 'right',
                        render: (v: number) => (
                          <Tag color="cyan" style={{ fontWeight: 600 }}>
                            {Number(v).toFixed(2)} giờ
                          </Tag>
                        ),
                      },
                    ]}
                  />
                </Card>
              </Col>
            </Row>
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC6: TỒN KHO VÀ PHỤ TÙNG DƯỚI MỨC TỐI THIỂU (6.3.2)
            ==================================================================== */}
        {activeReport === 'BC6' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={10}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <PieChartOutlined style={{ color: '#008080' }} />
                      <span>Biểu đồ Cơ cấu Danh mục theo Nhóm Vật tư</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <OverviewDonutChart
                    centerTitle="Mã phụ tùng"
                    centerValue={bc6Data.length}
                    unit="mã"
                    segments={bc6ChartData.segments}
                  />
                </Card>
              </Col>
              <Col xs={24} lg={14}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <BarChartOutlined style={{ color: '#0284c7' }} />
                      <span>Biểu đồ So sánh Tồn Khả dụng & Định mức Tối thiểu</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <HorizontalBarChart items={bc6ChartData.topStockBars} />
                </Card>
              </Col>
            </Row>

            <Table<PhuTungDto>
              rowKey="phuTungId"
              loading={loading}
              dataSource={bc6Data}
              pagination={{ pageSize: 10, showSizeChanger: true }}
              scroll={{ x: 1050 }}
              columns={[
                {
                  title: 'Mã phụ tùng',
                  dataIndex: 'phuTungId',
                  width: 130,
                  render: (id: string) => (
                    <Text strong code style={{ color: '#008080' }}>
                      {id}
                    </Text>
                  ),
                },
                {
                  title: 'Tên phụ tùng & Quy cách',
                  key: 'tenPhuTung',
                  render: (_: any, p: PhuTungDto) => (
                    <div>
                      <Text strong>{p.tenPhuTung}</Text>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        Quy cách: {p.quyCach}
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'Nhóm vật tư',
                  dataIndex: 'loaiPhuTung',
                  width: 155,
                  render: (loai: string) => {
                    const meta = getLoaiPhuTungMeta(loai);
                    return <Tag color={meta.color}>{meta.text}</Tag>;
                  },
                },
                {
                  title: 'ĐVT',
                  dataIndex: 'donViTinh',
                  width: 80,
                  align: 'center',
                },
                {
                  title: 'Tồn hiện có',
                  dataIndex: 'soLuongTonHienCo',
                  width: 125,
                  align: 'right',
                  render: (v: number, p: PhuTungDto) => (
                    <Text
                      strong
                      style={{
                        color: p.isDuoiMucToiThieu ? '#cf1322' : '#0f172a',
                      }}
                    >
                      {v}
                    </Text>
                  ),
                },
                {
                  title: 'Đang dự trù',
                  dataIndex: 'soLuongDangDuTru',
                  width: 125,
                  align: 'right',
                },
                {
                  title: 'Tồn khả dụng',
                  dataIndex: 'tonKhoKhaDung',
                  width: 145,
                  align: 'right',
                  render: (v: number) => (
                    <Tag color={v <= 0 ? 'error' : 'processing'} style={{ fontWeight: 600 }}>
                      {v}
                    </Tag>
                  ),
                },
                {
                  title: 'Mức tối thiểu',
                  dataIndex: 'mucTonToiThieu',
                  width: 125,
                  align: 'right',
                  render: (v: number) => <Text strong>{v}</Text>,
                },
                {
                  title: 'Cảnh báo',
                  key: 'canhBao',
                  width: 170,
                  align: 'center',
                  render: (_: any, p: PhuTungDto) =>
                    p.isDuoiMucToiThieu ? (
                      <Tag icon={<WarningOutlined />} color="error" style={{ fontWeight: 600 }}>
                        Dưới mức tối thiểu
                      </Tag>
                    ) : (
                      <Tag icon={<CheckCircleOutlined />} color="success">
                        Đủ định mức
                      </Tag>
                    ),
                },
              ]}
            />
          </div>
        )}

        {/* ====================================================================
            NỘI DUNG BC7: ĐỐI CHIẾU DỰ TRÙ – THỰC DÙNG PHỤ TÙNG (6.3.3)
            ==================================================================== */}
        {activeReport === 'BC7' && bc7Data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <Row gutter={[16, 16]}>
              <Col xs={24} lg={10}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <PieChartOutlined style={{ color: '#16a34a' }} />
                      <span>Biểu đồ Tỷ lệ Đối chiếu Dự trù vs Thực dùng</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <OverviewDonutChart
                    centerTitle="Dòng xuất"
                    centerValue={bc7Data.doiChieuDuTruThucDung.length}
                    unit="dòng"
                    segments={bc7ChartData.matchSegments}
                  />
                </Card>
              </Col>
              <Col xs={24} lg={14}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <BarChartOutlined style={{ color: '#008080' }} />
                      <span>Biểu đồ Top Phụ tùng Xuất dùng & Tồn Cuối kỳ</span>
                    </Space>
                  }
                  style={{ height: '100%', borderRadius: 8 }}
                >
                  <HorizontalBarChart items={bc7ChartData.topUsedBars} />
                </Card>
              </Col>
            </Row>

            <Card
              size="small"
              title={`1. Bảng đối chiếu chi tiết Dự trù – Thực dùng theo từng Lệnh & Kỹ thuật viên (${bc7Data.doiChieuDuTruThucDung.length} dòng xuất)`}
            >
              <Table<Bc7DoiChieuLenhDto>
                size="small"
                rowKey={(r) => `${r.phieuXuatId}_${r.phuTungId}`}
                loading={loading}
                pagination={{ pageSize: 8 }}
                dataSource={bc7Data.doiChieuDuTruThucDung}
                scroll={{ x: 1000 }}
                columns={[
                  {
                    title: 'Số phiếu xuất',
                    dataIndex: 'phieuXuatId',
                    width: 135,
                    render: (id: string) => (
                      <Text strong code style={{ color: '#008080' }}>
                        {id}
                      </Text>
                    ),
                  },
                  {
                    title: 'Lệnh bảo trì',
                    dataIndex: 'lenhBaoTriId',
                    width: 135,
                    render: (id: string) => <Tag color="geekblue">{id}</Tag>,
                  },
                  {
                    title: 'Phụ tùng xuất dùng',
                    key: 'phuTung',
                    render: (_: any, r: Bc7DoiChieuLenhDto) => (
                      <span>
                        <Text strong>{r.tenPhuTung}</Text>{' '}
                        <Text type="secondary">({r.phuTungId})</Text>
                      </span>
                    ),
                  },
                  {
                    title: 'KTV khai báo thực dùng',
                    dataIndex: 'tenNguoiKhaiBao',
                    width: 175,
                    render: (name?: string | null) => name || '—',
                  },
                  {
                    title: 'SL Dự trù',
                    dataIndex: 'soLuongDuTru',
                    width: 105,
                    align: 'right',
                    render: (v: number) => <Text strong>{v}</Text>,
                  },
                  {
                    title: 'SL Thực dùng',
                    dataIndex: 'soLuongThucDung',
                    width: 115,
                    align: 'right',
                    render: (v: number) => (
                      <Text strong style={{ color: '#008080' }}>
                        {v}
                      </Text>
                    ),
                  },
                  {
                    title: 'Chênh lệch',
                    dataIndex: 'chenhLech',
                    width: 155,
                    align: 'right',
                    render: (diff: number) => (
                      <Tag
                        color={
                          diff > 0 ? 'volcano' : diff < 0 ? 'cyan' : 'green'
                        }
                        style={{ fontWeight: 600, margin: 0 }}
                      >
                        {diff > 0
                          ? `+${diff} (Vượt dự trù)`
                          : diff < 0
                          ? `${diff} (Dùng ít hơn)`
                          : '0 (Khớp dự trù)'}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Giải trình sai lệch',
                    dataIndex: 'ghiChuGiaiTrinh',
                    render: (g?: string | null) => g || '—',
                  },
                ]}
              />
            </Card>

            <Card
              size="small"
              title={`2. Tổng hợp biến động Bổ sung – Xuất dùng – Tồn cuối kỳ theo Phụ tùng (${bc7Data.bienDongTheoPhuTung.length} mã)`}
            >
              <Table<Bc7BienDongPhuTungDto>
                size="small"
                rowKey="phuTungId"
                loading={loading}
                pagination={{ pageSize: 8 }}
                dataSource={bc7Data.bienDongTheoPhuTung}
                columns={[
                  {
                    title: 'Mã PT',
                    dataIndex: 'phuTungId',
                    width: 130,
                    render: (id: string) => <Text code>{id}</Text>,
                  },
                  {
                    title: 'Tên phụ tùng',
                    dataIndex: 'tenPhuTung',
                    render: (name: string) => <Text strong>{name}</Text>,
                  },
                  {
                    title: 'ĐVT',
                    dataIndex: 'donViTinh',
                    width: 90,
                    align: 'center',
                  },
                  {
                    title: 'Tổng bổ sung / kiểm kê trong kỳ',
                    dataIndex: 'tongBoSung',
                    width: 210,
                    align: 'right',
                    render: (v: number) => (
                      <Text
                        strong
                        style={{ color: v > 0 ? '#389e0d' : '#64748b' }}
                      >
                        {v > 0 ? `+${v}` : v}
                      </Text>
                    ),
                  },
                  {
                    title: 'Tổng xuất dùng trong kỳ',
                    dataIndex: 'tongXuatDung',
                    width: 185,
                    align: 'right',
                    render: (v: number) => (
                      <Text
                        strong
                        style={{ color: v > 0 ? '#cf1322' : '#64748b' }}
                      >
                        {v}
                      </Text>
                    ),
                  },
                  {
                    title: 'Tồn cuối kỳ hiện có',
                    dataIndex: 'tonCuoiKyHienCo',
                    width: 165,
                    align: 'right',
                    render: (v: number) => (
                      <Tag color="geekblue" style={{ fontWeight: 600 }}>
                        {v}
                      </Tag>
                    ),
                  },
                ]}
              />
            </Card>
          </div>
        )}
      </Card>
    </div>
  );
};
