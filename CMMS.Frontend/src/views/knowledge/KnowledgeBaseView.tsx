import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Divider,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  AuditOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  StarFilled,
  StarOutlined,
  StopOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { knowledgeApi } from '../../api/knowledgeApi';
import { catalogApi } from '../../api/catalogApi';
import { useAuthStore } from '../../store/authStore';
import { MaQuyen } from '../../types/common';
import { MucUuTienDto, NhomThietBiDto } from '../../types/catalog';
import {
  FaultCodeApproveReq,
  FaultCodeDetailDto,
  FaultCodeProposeReq,
  KnowledgeArticleDto,
  KnowledgeSearchResponseDto,
  NguonGocMaLoiLabelMap,
  PhanHeKyThuatLabelMap,
  TrangThaiDuyetMaLoiMetaMap,
} from '../../types/knowledge';

const { Title, Text, Paragraph } = Typography;
const { RangePicker } = DatePicker;

export const KnowledgeBaseView: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = useAuthStore();

  const canToggleTypical = hasPermission(
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.REPORT_MAINTENANCE_VIEW,
    MaQuyen.REPORT_VIEW_ALL
  );
  const canProposeFault = hasPermission(
    MaQuyen.INCIDENT_REPORT_CREATE,
    MaQuyen.WO_EXECUTE,
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.REQUEST_APPROVE
  );
  const canReviewFault = hasPermission(MaQuyen.DEVICE_MANAGE, MaQuyen.REQUEST_APPROVE);
  const canExportKb = hasPermission(
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.REPORT_MAINTENANCE_VIEW,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.INCIDENT_REPORT_CREATE
  );

  const rawTab = searchParams.get('tab');
  const initialTab =
    rawTab === 'faults'
      ? 'faults'
      : rawTab === 'review' && canToggleTypical
      ? 'review'
      : 'kb';
  const initialKw = searchParams.get('keyword') || '';

  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [nhomThietBis, setNhomThietBis] = useState<NhomThietBiDto[]>([]);
  const [slas, setSlas] = useState<MucUuTienDto[]>([]);

  // ============================================================================
  // TAB 1: CƠ SỞ TRI THỨC CHÍNH THỨC (CHỈ GỒM BÀI HỌC ĐÃ CHỌN LỌC)
  // ============================================================================
  const [kbQuery, setKbQuery] = useState<string>(initialKw);
  const [kbNhomFilter, setKbNhomFilter] = useState<string | undefined>(undefined);
  const [kbMaLoiFilter, setKbMaLoiFilter] = useState<string | undefined>(undefined);
  const [kbLoading, setKbLoading] = useState<boolean>(false);
  const [kbExporting, setKbExporting] = useState<boolean>(false);
  const [kbResult, setKbResult] = useState<KnowledgeSearchResponseDto>({
    query: '',
    extractedKeywords: [],
    totalMatched: 0,
    typicalCount: 0,
    items: [],
  });

  // ============================================================================
  // TAB 2: RÀ SOÁT BÁO CÁO ĐÓNG LỆNH SAU CHU KỲ (QUẢN LÝ / TRƯỞNG BP)
  // ============================================================================
  const [reviewQuery, setReviewQuery] = useState<string>('');
  const [reviewNhomFilter, setReviewNhomFilter] = useState<string | undefined>(undefined);
  const [reviewMaLoiFilter, setReviewMaLoiFilter] = useState<string | undefined>(undefined);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'pending' | 'curated' | 'all'>('pending');
  const [reviewDateRange, setReviewDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [reviewLoading, setReviewLoading] = useState<boolean>(false);
  const [reviewResult, setReviewResult] = useState<KnowledgeSearchResponseDto>({
    query: '',
    extractedKeywords: [],
    totalMatched: 0,
    typicalCount: 0,
    items: [],
  });
  const [togglingReportId, setTogglingReportId] = useState<number | null>(null);
  const [detailArticle, setDetailArticle] = useState<KnowledgeArticleDto | null>(null);

  // ============================================================================
  // TAB 2: DANH MỤC & PHÊ DUYỆT MÃ LỖI 2 BƯỚC
  // ============================================================================
  const [faultQuery, setFaultQuery] = useState<string>('');
  const [faultNhomFilter, setFaultNhomFilter] = useState<string | undefined>(undefined);
  const [faultPhanHeFilter, setFaultPhanHeFilter] = useState<string | undefined>(undefined);
  const [faultStatusFilter, setFaultStatusFilter] = useState<string | undefined>(undefined);
  const [faultLoading, setFaultLoading] = useState<boolean>(false);
  const [faultList, setFaultList] = useState<FaultCodeDetailDto[]>([]);
  const [allFaultCodesForSelect, setAllFaultCodesForSelect] = useState<FaultCodeDetailDto[]>([]);

  // Modal đề xuất mã lỗi mới (ChoDuyet)
  const [proposeModalOpen, setProposeModalOpen] = useState<boolean>(false);
  const [proposeSubmitting, setProposeSubmitting] = useState<boolean>(false);
  const [proposeForm] = Form.useForm<FaultCodeProposeReq>();

  // Modal phê duyệt / chuẩn hóa mã lỗi (DaDuyet)
  const [reviewModalOpen, setReviewModalOpen] = useState<boolean>(false);
  const [reviewTarget, setReviewTarget] = useState<FaultCodeDetailDto | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);
  const [reviewForm] = Form.useForm<FaultCodeApproveReq>();

  // Modal xem hướng dẫn xử lý nhanh mã lỗi
  const [faultDetailTarget, setFaultDetailTarget] = useState<FaultCodeDetailDto | null>(null);

  // Thông báo trạng thái tìm kiếm cho screen reader (live region)
  const [liveStatusMessage, setLiveStatusMessage] = useState<string>('');

  const loadLookups = async () => {
    try {
      const [nhomRes, slaRes, allFaultRes] = await Promise.all([
        catalogApi.getNhomThietBis(),
        catalogApi.getMucUuTiens(),
        knowledgeApi.searchFaultCodes({}),
      ]);
      if (nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
      if (slaRes.success && slaRes.data) setSlas(slaRes.data);
      if (allFaultRes.success && allFaultRes.data) {
        setAllFaultCodesForSelect(allFaultRes.data);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời khi tải lookup phụ
    }
  };

  const loadKnowledgeBase = async (overrideQuery?: string) => {
    const q = overrideQuery !== undefined ? overrideQuery : kbQuery;
    setKbLoading(true);
    try {
      const res = await knowledgeApi.searchKnowledgeBase({
        keyword: q.trim() || undefined,
        nhomThietBiId: kbNhomFilter,
        maLoiId: kbMaLoiFilter,
      });
      if (res.success && res.data) {
        setKbResult(res.data);
        setLiveStatusMessage(
          `Đã tìm thấy ${res.data.totalMatched} bài học trong Cơ sở tri thức chính thức.`
        );
      } else {
        message.error(res.message || 'Không thể tải cơ sở tri thức bảo trì.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tìm kiếm cơ sở tri thức.');
    } finally {
      setKbLoading(false);
    }
  };

  const loadReviewReports = async (overrideQuery?: string) => {
    if (!canToggleTypical) return;
    const q = overrideQuery !== undefined ? overrideQuery : reviewQuery;
    setReviewLoading(true);
    try {
      const res = await knowledgeApi.reviewClosedReports({
        keyword: q.trim() || undefined,
        nhomThietBiId: reviewNhomFilter,
        maLoiId: reviewMaLoiFilter,
        trangThaiTriThuc: reviewStatusFilter,
        tuNgay: reviewDateRange?.[0]?.format('YYYY-MM-DD'),
        denNgay: reviewDateRange?.[1]?.format('YYYY-MM-DD'),
      });
      if (res.success && res.data) {
        setReviewResult(res.data);
        setLiveStatusMessage(
          `Đã tải ${res.data.totalMatched} báo cáo đóng lệnh để rà soát lập Cơ sở tri thức.`
        );
      } else {
        message.error(res.message || 'Không thể tải danh sách rà soát báo cáo.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải danh sách rà soát báo cáo.');
    } finally {
      setReviewLoading(false);
    }
  };

  const loadFaultCodes = async (overrideQuery?: string) => {
    const q = overrideQuery !== undefined ? overrideQuery : faultQuery;
    setFaultLoading(true);
    try {
      const res = await knowledgeApi.searchFaultCodes({
        keyword: q.trim() || undefined,
        nhomThietBiId: faultNhomFilter,
        phanHeKyThuat: faultPhanHeFilter,
        trangThaiDuyet: faultStatusFilter,
      });
      if (res.success && res.data) {
        setFaultList(res.data);
        setLiveStatusMessage(`Đã tải ${res.data.length} mã lỗi từ danh mục chuẩn hóa.`);
      } else {
        message.error(res.message || 'Không thể tải danh mục mã lỗi nâng cao.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải danh mục mã lỗi.');
    } finally {
      setFaultLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
    loadKnowledgeBase(initialKw);
    if (canToggleTypical) {
      loadReviewReports('');
    }
    loadFaultCodes('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadKnowledgeBase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kbNhomFilter, kbMaLoiFilter]);

  useEffect(() => {
    if (canToggleTypical) {
      loadReviewReports();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canToggleTypical, reviewNhomFilter, reviewMaLoiFilter, reviewStatusFilter, reviewDateRange]);

  useEffect(() => {
    loadFaultCodes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faultNhomFilter, faultPhanHeFilter, faultStatusFilter]);

  const faultCounts = useMemo(() => {
    const source = allFaultCodesForSelect.length > 0 ? allFaultCodesForSelect : faultList;
    return {
      approved: source.filter((f) => f.trangThaiDuyet === 'DaDuyet').length,
      pending: source.filter((f) => f.trangThaiDuyet === 'ChoDuyet').length,
      total: source.length,
    };
  }, [allFaultCodesForSelect, faultList]);

  const handleToggleTypicalLesson = async (article: KnowledgeArticleDto, nextVal: boolean) => {
    setTogglingReportId(article.baoCaoSuCoId);
    try {
      const res = await knowledgeApi.toggleTypicalLesson(article.baoCaoSuCoId, nextVal);
      if (res.success) {
        message.success(
          res.message ||
            (nextVal
              ? 'Đã đưa báo cáo vào Cơ sở tri thức chính thức.'
              : 'Đã gỡ báo cáo khỏi Cơ sở tri thức chính thức.')
        );
        await Promise.all([
          loadKnowledgeBase(),
          canToggleTypical ? loadReviewReports() : Promise.resolve(),
        ]);
        if (detailArticle && detailArticle.baoCaoSuCoId === article.baoCaoSuCoId) {
          setDetailArticle({ ...detailArticle, laBaiHocTieuBieu: nextVal });
        }
      } else {
        message.error(res.message || 'Không thể cập nhật trạng thái Cơ sở tri thức.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật trạng thái Cơ sở tri thức.');
    } finally {
      setTogglingReportId(null);
    }
  };

  const handleExport = async (format: 'excel' | 'pdf') => {
    setKbExporting(true);
    try {
      const ok = await knowledgeApi.exportKnowledge(format, {
        keyword: kbQuery.trim() || undefined,
        nhomThietBiId: kbNhomFilter,
        maLoiId: kbMaLoiFilter,
      });
      if (ok) {
        message.success(`Đã xuất Cơ sở tri thức sự cố ra tệp ${format.toUpperCase()}.`);
      } else {
        message.error('Không thể xuất dữ liệu Kho tri thức.');
      }
    } finally {
      setKbExporting(false);
    }
  };

  const handleOpenProposeModal = () => {
    proposeForm.resetFields();
    proposeForm.setFieldsValue({
      phanHeKyThuat: 'CoKhi',
      nguonGocMaLoi: 'ThucTeXuong',
    });
    setProposeModalOpen(true);
  };

  const handleSubmitPropose = async (values: FaultCodeProposeReq) => {
    setProposeSubmitting(true);
    try {
      const res = await knowledgeApi.proposeFaultCode({
        ...values,
        maLoiId: values.maLoiId?.trim() || undefined,
        tenLoaiSuCo: values.tenLoaiSuCo.trim(),
        moTaDauHieu: values.moTaDauHieu.trim(),
        huongDanXuLyNhanh: values.huongDanXuLyNhanh?.trim() || undefined,
        bienPhapPhongNguaChuan: values.bienPhapPhongNguaChuan?.trim() || undefined,
      });
      if (res.success && res.data) {
        message.success(
          res.message ||
            `Đã gửi đề xuất mã lỗi ${res.data.maLoiId} (Chờ Trưởng bộ phận phê duyệt).`
        );
        setProposeModalOpen(false);
        await Promise.all([loadFaultCodes(), loadLookups()]);
      } else {
        message.error(res.message || 'Không thể gửi đề xuất mã lỗi mới.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi đề xuất mã lỗi mới.');
    } finally {
      setProposeSubmitting(false);
    }
  };

  const handleOpenReviewModal = (fault: FaultCodeDetailDto) => {
    setReviewTarget(fault);
    reviewForm.setFieldsValue({
      pheDuyet: true,
      tenLoaiSuCo: fault.tenLoaiSuCo,
      moTaDauHieu: fault.moTaDauHieu,
      nhomThietBiId: fault.nhomThietBiId || undefined,
      phanHeKyThuat: fault.phanHeKyThuat,
      nguonGocMaLoi: fault.nguonGocMaLoi,
      mucUuTienMacDinhId: fault.mucUuTienMacDinhId || undefined,
      huongDanXuLyNhanh: fault.huongDanXuLyNhanh || '',
      bienPhapPhongNguaChuan: fault.bienPhapPhongNguaChuan || '',
      ghiChuDuyet: '',
    });
    setReviewModalOpen(true);
  };

  const handleSubmitApprove = async (values: FaultCodeApproveReq) => {
    if (!reviewTarget) return;
    setReviewSubmitting(true);
    try {
      const res = await knowledgeApi.reviewFaultCode(reviewTarget.maLoiId, {
        ...values,
        pheDuyet: true,
        tenLoaiSuCo: values.tenLoaiSuCo?.trim() || undefined,
        moTaDauHieu: values.moTaDauHieu?.trim() || undefined,
        nhomThietBiId: values.nhomThietBiId || null,
        huongDanXuLyNhanh: values.huongDanXuLyNhanh?.trim() || undefined,
        bienPhapPhongNguaChuan: values.bienPhapPhongNguaChuan?.trim() || undefined,
        ghiChuDuyet: values.ghiChuDuyet?.trim() || undefined,
      });
      if (res.success) {
        message.success(res.message || `Đã phê duyệt mã lỗi ${reviewTarget.maLoiId}.`);
        setReviewModalOpen(false);
        await Promise.all([loadFaultCodes(), loadLookups()]);
      } else {
        message.error(res.message || 'Không thể phê duyệt mã lỗi.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi phê duyệt mã lỗi.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleDeactivateFaultCode = async (fault: FaultCodeDetailDto) => {
    try {
      const res = await knowledgeApi.reviewFaultCode(fault.maLoiId, {
        pheDuyet: false,
        ghiChuDuyet: 'Ngừng áp dụng từ màn hình quản trị Kho tri thức & Mã lỗi.',
      });
      if (res.success) {
        message.success(res.message || `Đã chuyển mã lỗi ${fault.maLoiId} sang Ngừng áp dụng.`);
        await Promise.all([loadFaultCodes(), loadLookups()]);
      } else {
        message.error(res.message || 'Không thể ngừng áp dụng mã lỗi.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật trạng thái mã lỗi.');
    }
  };

  const buildArticleColumns = (mode: 'kb' | 'review'): ColumnsType<KnowledgeArticleDto> => {
    const queryText = mode === 'review' ? reviewQuery : kbQuery;
    return [
      {
        title: 'Thiết bị & Phân loại lỗi',
        key: 'deviceFault',
        width: 260,
        render: (_, r) => {
          const phanHe = PhanHeKyThuatLabelMap[r.phanHeKyThuat] || {
            label: r.phanHeKyThuat,
            color: 'default',
          };
          return (
            <Space direction="vertical" size={4} style={{ width: '100%' }}>
              <Space wrap size={4}>
                {r.laBaiHocTieuBieu ? (
                  <Tag color="gold" icon={<StarFilled />}>
                    Cơ sở tri thức
                  </Tag>
                ) : (
                  <Tag color="default" icon={<ClockCircleOutlined />}>
                    Chờ chọn lọc
                  </Tag>
                )}
                <Tag color={phanHe.color}>{phanHe.label}</Tag>
                {queryText.trim() && r.matchScore > 0 && (
                  <Tag color="teal">Điểm khớp: {r.matchScore}</Tag>
                )}
              </Space>
              <Text strong>
                {r.tenThietBi}{' '}
                <Text type="secondary" style={{ fontWeight: 400 }}>
                  ({r.thietBiId})
                </Text>
              </Text>
              {r.tenNhomThietBi && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Nhóm: {r.tenNhomThietBi}
                </Text>
              )}
              <div>
                <Tag color="volcano">{r.maLoiId}</Tag>
                <Text style={{ fontSize: 13 }}>{r.tenLoaiSuCo}</Text>
              </div>
            </Space>
          );
        },
      },
      {
        title: 'Hiện tượng & Nguyên nhân gốc rễ',
        key: 'symptomsRoot',
        width: 320,
        render: (_, r) => (
          <Space direction="vertical" size={6} style={{ width: '100%' }}>
            <div>
              <Text strong style={{ fontSize: 12, color: '#0f766e' }}>
                Hiện tượng hư hỏng:
              </Text>
              <Paragraph ellipsis={{ rows: 2, expandable: true, symbol: 'Mở rộng' }} style={{ marginBottom: 4 }}>
                {r.moTaHuHong}
              </Paragraph>
            </div>
            <div>
              <Text strong style={{ fontSize: 12, color: '#b45309' }}>
                Nguyên nhân gốc rễ:
              </Text>
              <Paragraph ellipsis={{ rows: 2, expandable: true, symbol: 'Mở rộng' }} style={{ marginBottom: 0 }}>
                {r.nguyenNhanGocRe}
              </Paragraph>
            </div>
            {r.matchedTerms.length > 0 && (
              <Space wrap size={4}>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  Từ khớp:
                </Text>
                {r.matchedTerms.map((term) => (
                  <Tag key={term} color="processing" style={{ fontSize: 11, marginInlineEnd: 0 }}>
                    {term}
                  </Tag>
                ))}
              </Space>
            )}
          </Space>
        ),
      },
      {
        title: 'Biện pháp khắc phục & Phòng ngừa chuẩn',
        key: 'remedy',
        width: 320,
        render: (_, r) => (
          <Space direction="vertical" size={6} style={{ width: '100%' }}>
            <div>
              <Text strong style={{ fontSize: 12, color: '#1d4ed8' }}>
                Khắc phục tại hiện trường:
              </Text>
              <Paragraph ellipsis={{ rows: 2, expandable: true, symbol: 'Mở rộng' }} style={{ marginBottom: 4 }}>
                {r.bienPhapKhacPhuc}
              </Paragraph>
            </div>
            {(r.bienPhapPhongNguaChuan || r.huongDanXuLyNhanh) && (
              <div style={{ background: '#f8fafc', padding: '6px 8px', borderRadius: 6 }}>
                <Text strong style={{ fontSize: 12, color: '#334155' }}>
                  Khuyến nghị phòng ngừa:
                </Text>
                <div style={{ fontSize: 12, color: '#475569' }}>
                  {r.bienPhapPhongNguaChuan || r.huongDanXuLyNhanh}
                </div>
              </div>
            )}
          </Space>
        ),
      },
      {
        title: 'Hồ sơ đóng lệnh',
        key: 'meta',
        width: 190,
        render: (_, r) => (
          <Space direction="vertical" size={2}>
            <Text strong>{r.lenhBaoTriId}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              KTV lập: {r.tenNguoiLapBaoCao || r.nguoiLapBaoCaoId}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Đóng ca:{' '}
              {r.thoiDiemHoanThanh ? dayjs(r.thoiDiemHoanThanh).format('DD/MM/YYYY HH:mm') : '—'}
            </Text>
            {r.coDungMay ? (
              <Tag color="red">Dừng máy {r.tongGioDungMay} giờ</Tag>
            ) : (
              <Tag color="green">Không dừng máy</Tag>
            )}
          </Space>
        ),
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 185,
        fixed: 'right',
        render: (_, r) => (
          <Space direction="vertical" size={6}>
            <Button
              size="small"
              icon={<EyeOutlined />}
              aria-label={`Xem chi tiết bài học sự cố ${r.lenhBaoTriId}`}
              onClick={() => setDetailArticle(r)}
            >
              Xem chi tiết
            </Button>
            {canToggleTypical && (
              <Button
                size="small"
                type={r.laBaiHocTieuBieu ? 'default' : 'primary'}
                icon={r.laBaiHocTieuBieu ? <StopOutlined /> : <StarOutlined />}
                loading={togglingReportId === r.baoCaoSuCoId}
                style={
                  r.laBaiHocTieuBieu
                    ? undefined
                    : { backgroundColor: '#008080', borderColor: '#008080' }
                }
                aria-label={
                  r.laBaiHocTieuBieu
                    ? `Gỡ lệnh ${r.lenhBaoTriId} khỏi Cơ sở tri thức`
                    : `Đưa lệnh ${r.lenhBaoTriId} vào Cơ sở tri thức`
                }
                onClick={() => handleToggleTypicalLesson(r, !r.laBaiHocTieuBieu)}
              >
                {r.laBaiHocTieuBieu ? 'Gỡ khỏi tri thức' : 'Đưa vào tri thức'}
              </Button>
            )}
          </Space>
        ),
      },
    ];
  };

  const kbColumns = buildArticleColumns('kb');
  const reviewColumns = buildArticleColumns('review');

  const faultColumns: ColumnsType<FaultCodeDetailDto> = [
    {
      title: 'Mã lỗi & Tên loại sự cố',
      key: 'code',
      width: 240,
      render: (_, r) => (
        <Space direction="vertical" size={4}>
          <Space wrap size={4}>
            <Tag color="blue" style={{ fontWeight: 600 }}>
              {r.maLoiId}
            </Tag>
            {faultQuery.trim() && r.matchScore > 0 && (
              <Tag color="teal">Khớp: {r.matchScore}</Tag>
            )}
          </Space>
          <Text strong>{r.tenLoaiSuCo}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {r.tenNhomThietBi ? `Nhóm: ${r.tenNhomThietBi}` : 'Áp dụng chung toàn nhà máy'}
          </Text>
        </Space>
      ),
    },
    {
      title: 'Phân hệ & Nguồn chuẩn hóa',
      key: 'origin',
      width: 190,
      render: (_, r) => {
        const phanHe = PhanHeKyThuatLabelMap[r.phanHeKyThuat] || {
          label: r.phanHeKyThuat,
          color: 'default',
        };
        const nguonGoc = NguonGocMaLoiLabelMap[r.nguonGocMaLoi] || {
          label: r.nguonGocMaLoi,
          color: 'default',
        };
        return (
          <Space direction="vertical" size={4}>
            <Tag color={phanHe.color}>{phanHe.label}</Tag>
            <Tag color={nguonGoc.color}>{nguonGoc.label}</Tag>
            {r.tenMucUuTienMacDinh && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Ưu tiên gợi ý: {r.tenMucUuTienMacDinh}
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Dấu hiệu nhận biết & Xử lý nhanh',
      key: 'guide',
      width: 340,
      render: (_, r) => (
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          <Paragraph ellipsis={{ rows: 2, expandable: true, symbol: 'Xem thêm' }} style={{ marginBottom: 4 }}>
            {r.moTaDauHieu}
          </Paragraph>
          {r.huongDanXuLyNhanh && (
            <div style={{ fontSize: 12, color: '#0f766e' }}>
              <Text strong style={{ fontSize: 12, color: '#0f766e' }}>
                Xử lý nhanh:
              </Text>{' '}
              {r.huongDanXuLyNhanh}
            </div>
          )}
          {r.bienPhapPhongNguaChuan && (
            <div style={{ fontSize: 12, color: '#475569' }}>
              <Text strong style={{ fontSize: 12, color: '#475569' }}>
                Phòng ngừa:
              </Text>{' '}
              {r.bienPhapPhongNguaChuan}
            </div>
          )}
        </Space>
      ),
    },
    {
      title: 'Trạng thái duyệt 2 bước',
      key: 'status',
      width: 195,
      render: (_, r) => {
        const meta = TrangThaiDuyetMaLoiMetaMap[r.trangThaiDuyet] || {
          text: r.trangThaiDuyet,
          color: 'default',
        };
        return (
          <Space direction="vertical" size={2}>
            <Tag color={meta.color}>{meta.text}</Tag>
            {r.tenNguoiDeXuat && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Đề xuất: {r.tenNguoiDeXuat}
              </Text>
            )}
            {r.tenNguoiDuyet && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Phê duyệt: {r.tenNguoiDuyet}
              </Text>
            )}
            {r.ngayCapNhat && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                {dayjs(r.ngayCapNhat).format('DD/MM/YYYY HH:mm')}
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 185,
      fixed: 'right',
      render: (_, r) => (
        <Space direction="vertical" size={6}>
          <Button
            size="small"
            icon={<EyeOutlined />}
            aria-label={`Xem chi tiết mã lỗi ${r.maLoiId}`}
            onClick={() => setFaultDetailTarget(r)}
          >
            Xem hồ sơ lỗi
          </Button>
          {canReviewFault && (
            <Button
              size="small"
              type={r.trangThaiDuyet === 'ChoDuyet' ? 'primary' : 'default'}
              icon={<SafetyCertificateOutlined />}
              style={
                r.trangThaiDuyet === 'ChoDuyet'
                  ? { backgroundColor: '#008080', borderColor: '#008080' }
                  : undefined
              }
              aria-label={`Phê duyệt hoặc chuẩn hóa mã lỗi ${r.maLoiId}`}
              onClick={() => handleOpenReviewModal(r)}
            >
              {r.trangThaiDuyet === 'ChoDuyet' ? 'Phê duyệt ngay' : 'Chuẩn hóa lại'}
            </Button>
          )}
          {canReviewFault && r.trangThaiDuyet !== 'NgungApDung' && (
            <Popconfirm
              title={`Ngừng áp dụng mã lỗi ${r.maLoiId}?`}
              description="KTV sẽ không chọn được mã lỗi này trong các báo cáo sự cố mới."
              okText="Ngừng áp dụng"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDeactivateFaultCode(r)}
            >
              <Button
                size="small"
                danger
                icon={<StopOutlined />}
                aria-label={`Ngừng áp dụng mã lỗi ${r.maLoiId}`}
              >
                Ngừng áp dụng
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const handleTabChange = (nextKey: string) => {
    setActiveTab(nextKey);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', nextKey);
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <header>
        <Card size="small" style={{ borderRadius: 10 }}>
          <Row gutter={[16, 12]} align="middle" justify="space-between">
            <Col xs={24} md={16}>
              <Space align="start" size={12}>
                <BulbOutlined style={{ fontSize: 28, color: '#008080', marginTop: 2 }} aria-hidden="true" />
                <div>
                  <Title level={1} style={{ fontSize: 20, margin: 0 }}>
                    Kho Tri thức Sự cố &amp; Chuẩn hóa Mã lỗi (3NF)
                  </Title>
                  <Text type="secondary">
                    Tra cứu ngôn ngữ tự nhiên từ Cơ sở tri thức đã chọn lọc, rà soát báo cáo đóng lệnh theo chu kỳ và phê duyệt mã lỗi 2 bước.
                  </Text>
                </div>
              </Space>
            </Col>
            <Col xs={24} md={8} style={{ textAlign: 'right' }}>
              <Space wrap>
                {canProposeFault && (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                    onClick={handleOpenProposeModal}
                  >
                    Đề xuất mã lỗi mới
                  </Button>
                )}
              </Space>
            </Col>
          </Row>
        </Card>
      </header>

      {/* Vùng thông báo Screen Reader (Live Region) */}
      <div
        aria-live="polite"
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          overflow: 'hidden',
          clipPath: 'inset(50%)',
          whiteSpace: 'nowrap',
        }}
      >
        {liveStatusMessage}
      </div>

      {/* KPI tổng quan Kho tri thức & Mã lỗi */}
      <section aria-label="Thống kê Kho tri thức và Mã lỗi">
        <Row gutter={[12, 12]}>
          <Col xs={12} sm={canToggleTypical ? 6 : 8}>
            <Card
              size="small"
              hoverable
              style={{ borderRadius: 8 }}
              onClick={() => handleTabChange('kb')}
            >
              <Statistic
                title="Bài học Cơ sở tri thức"
                value={kbResult.totalMatched}
                prefix={<StarFilled style={{ color: '#008080' }} />}
                valueStyle={{ color: '#008080', fontWeight: 700 }}
              />
            </Card>
          </Col>
          {canToggleTypical && (
            <Col xs={12} sm={6}>
              <Card
                size="small"
                hoverable
                style={{ borderRadius: 8 }}
                onClick={() => handleTabChange('review')}
              >
                <Statistic
                  title="Báo cáo đóng lệnh (Rà soát)"
                  value={reviewResult.totalMatched}
                  prefix={<AuditOutlined style={{ color: '#d97706' }} />}
                  valueStyle={{ color: '#b45309', fontWeight: 700 }}
                />
              </Card>
            </Col>
          )}
          <Col xs={12} sm={canToggleTypical ? 6 : 8}>
            <Card
              size="small"
              hoverable
              style={{ borderRadius: 8 }}
              onClick={() => {
                handleTabChange('faults');
                setFaultStatusFilter('DaDuyet');
              }}
            >
              <Statistic
                title="Mã lỗi đã chuẩn hóa"
                value={faultCounts.approved}
                prefix={<CheckCircleOutlined style={{ color: '#16a34a' }} />}
                valueStyle={{ color: '#15803d', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={canToggleTypical ? 6 : 8}>
            <Card
              size="small"
              hoverable
              style={{
                borderRadius: 8,
                borderColor: faultCounts.pending > 0 ? '#f59e0b' : undefined,
                background: faultCounts.pending > 0 ? '#fffbeb' : undefined,
              }}
              onClick={() => {
                handleTabChange('faults');
                setFaultStatusFilter('ChoDuyet');
              }}
            >
              <Statistic
                title="Mã lỗi chờ phê duyệt"
                value={faultCounts.pending}
                prefix={<WarningOutlined style={{ color: '#d97706' }} />}
                valueStyle={{
                  color: faultCounts.pending > 0 ? '#b45309' : '#64748b',
                  fontWeight: 700,
                }}
              />
            </Card>
          </Col>
        </Row>
      </section>

      <Card style={{ borderRadius: 10 }}>
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={[
            {
              key: 'kb',
              label: `Cơ sở Tri thức Chính thức (${kbResult.totalMatched})`,
              children: (
                <Space direction="vertical" size={14} style={{ width: '100%' }}>
                  <Alert
                    type="info"
                    showIcon
                    message="Cơ sở Tri thức Sự cố đã Chọn lọc (Chuẩn hóa để nhân viên tra cứu & áp dụng)"
                    description="Chỉ hiển thị các bài học kinh nghiệm tiêu biểu đã được Quản lý / Trưởng bộ phận rà soát chọn lọc từ lịch sử đóng lệnh (không tự động trộn lẫn hàng loạt phiếu sửa chữa thô). Thử tìm tự nhiên: 'trục chính rung lắc', 'quá nhiệt', 'kẹt cảm biến'."
                  />

                  <Row gutter={[12, 12]} align="middle">
                    <Col xs={24} lg={10}>
                      <Input.Search
                        allowClear
                        size="middle"
                        aria-label="Tìm kiếm ngôn ngữ tự nhiên trong Cơ sở tri thức sự cố"
                        placeholder="Nhập triệu chứng, nguyên nhân hoặc biện pháp khắc phục..."
                        value={kbQuery}
                        onChange={(e) => setKbQuery(e.target.value)}
                        onSearch={(val) => loadKnowledgeBase(val)}
                        enterButton={
                          <Button type="primary" icon={<SearchOutlined />}>
                            Tìm kiếm
                          </Button>
                        }
                      />
                    </Col>
                    <Col xs={12} sm={6} lg={5}>
                      <Select
                        allowClear
                        style={{ width: '100%' }}
                        aria-label="Lọc theo nhóm thiết bị"
                        placeholder="Nhóm thiết bị"
                        value={kbNhomFilter}
                        onChange={(v) => setKbNhomFilter(v)}
                        options={nhomThietBis.map((n) => ({
                          value: n.nhomThietBiId,
                          label: `${n.tenNhom} (${n.nhomThietBiId})`,
                        }))}
                      />
                    </Col>
                    <Col xs={12} sm={6} lg={5}>
                      <Select
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        style={{ width: '100%' }}
                        aria-label="Lọc theo mã lỗi"
                        placeholder="Lọc mã lỗi"
                        value={kbMaLoiFilter}
                        onChange={(v) => setKbMaLoiFilter(v)}
                        options={allFaultCodesForSelect.map((f) => ({
                          value: f.maLoiId,
                          label: `${f.maLoiId} — ${f.tenLoaiSuCo}`,
                        }))}
                      />
                    </Col>
                    <Col xs={24} lg={4}>
                      <Space wrap style={{ width: '100%', justifyContent: 'flex-end' }}>
                        <Button
                          icon={<ReloadOutlined />}
                          aria-label="Tải lại Cơ sở tri thức"
                          onClick={() => loadKnowledgeBase()}
                        >
                          Làm mới
                        </Button>
                        {canExportKb && (
                          <>
                            <Tooltip title="Xuất Cơ sở tri thức ra Excel">
                              <Button
                                icon={<FileExcelOutlined style={{ color: '#15803d' }} />}
                                loading={kbExporting}
                                aria-label="Xuất Excel Kho tri thức"
                                onClick={() => handleExport('excel')}
                              >
                                Excel
                              </Button>
                            </Tooltip>
                            <Tooltip title="Xuất Cơ sở tri thức ra PDF">
                              <Button
                                icon={<FilePdfOutlined style={{ color: '#dc2626' }} />}
                                loading={kbExporting}
                                aria-label="Xuất PDF Kho tri thức"
                                onClick={() => handleExport('pdf')}
                              >
                                PDF
                              </Button>
                            </Tooltip>
                          </>
                        )}
                      </Space>
                    </Col>
                  </Row>

                  {kbResult.extractedKeywords.length > 0 && (
                    <div style={{ background: '#f0fdfa', padding: '8px 12px', borderRadius: 8, border: '1px solid #99f6e4' }}>
                      <Space wrap size={6}>
                        <Text strong style={{ color: '#0f766e', fontSize: 12 }}>
                          Từ khóa kỹ thuật trích xuất:
                        </Text>
                        {kbResult.extractedKeywords.map((kw) => (
                          <Tag key={kw} color="cyan">
                            {kw}
                          </Tag>
                        ))}
                      </Space>
                    </div>
                  )}

                  <Table<KnowledgeArticleDto>
                    rowKey="baoCaoSuCoId"
                    loading={kbLoading}
                    columns={kbColumns}
                    dataSource={kbResult.items}
                    scroll={{ x: 1180 }}
                    pagination={{ pageSize: 8, showSizeChanger: true }}
                    locale={{
                      emptyText: (
                        <Empty description="Không tìm thấy bài học chuẩn hóa nào khớp với truy vấn hiện tại." />
                      ),
                    }}
                  />
                </Space>
              ),
            },
            ...(canToggleTypical
              ? [
                  {
                    key: 'review',
                    label: `Rà soát Báo cáo Đóng lệnh (${reviewResult.totalMatched})`,
                    children: (
                      <Space direction="vertical" size={14} style={{ width: '100%' }}>
                        <Alert
                          type="warning"
                          showIcon
                          message="Khu vực Quản lý / Trưởng bộ phận rà soát định kỳ Báo cáo sự cố đã đóng (QT-11)"
                          description="Các lệnh bảo trì sự cố sau khi hoàn thành (DaDong) chỉ nằm ở lịch sử sửa chữa thô tại đây. Quản lý / Trưởng bộ phận định kỳ rà soát theo chu kỳ ngày hoặc nhóm thiết bị, rồi bấm 'Đưa vào tri thức' cho các ca điển hình để phổ biến trong Cơ sở tri thức."
                        />

                        <Row gutter={[12, 12]} align="middle">
                          <Col xs={24} lg={6}>
                            <Input.Search
                              allowClear
                              aria-label="Tìm trong báo cáo đóng lệnh để rà soát"
                              placeholder="Tìm triệu chứng, máy, nguyên nhân..."
                              value={reviewQuery}
                              onChange={(e) => setReviewQuery(e.target.value)}
                              onSearch={(val) => loadReviewReports(val)}
                              enterButton={<Button icon={<SearchOutlined />} />}
                            />
                          </Col>
                          <Col xs={12} sm={8} lg={4}>
                            <Select
                              style={{ width: '100%' }}
                              aria-label="Lọc trạng thái đưa vào tri thức"
                              value={reviewStatusFilter}
                              onChange={(v) => setReviewStatusFilter(v)}
                              options={[
                                { value: 'pending', label: 'Chờ chọn lọc' },
                                { value: 'all', label: 'Tất cả đã đóng' },
                                { value: 'curated', label: 'Đã vào tri thức' },
                              ]}
                            />
                          </Col>
                          <Col xs={12} sm={8} lg={5}>
                            <RangePicker
                              style={{ width: '100%' }}
                              format="DD/MM/YYYY"
                              placeholder={['Từ ngày', 'Đến ngày']}
                              value={reviewDateRange}
                              onChange={(dates) => setReviewDateRange(dates)}
                            />
                          </Col>
                          <Col xs={12} sm={8} lg={4}>
                            <Select
                              allowClear
                              style={{ width: '100%' }}
                              placeholder="Nhóm thiết bị"
                              value={reviewNhomFilter}
                              onChange={(v) => setReviewNhomFilter(v)}
                              options={nhomThietBis.map((n) => ({
                                value: n.nhomThietBiId,
                                label: `${n.tenNhom} (${n.nhomThietBiId})`,
                              }))}
                            />
                          </Col>
                          <Col xs={12} sm={8} lg={3}>
                            <Select
                              allowClear
                              showSearch
                              optionFilterProp="label"
                              style={{ width: '100%' }}
                              placeholder="Mã lỗi"
                              value={reviewMaLoiFilter}
                              onChange={(v) => setReviewMaLoiFilter(v)}
                              options={allFaultCodesForSelect.map((f) => ({
                                value: f.maLoiId,
                                label: `${f.maLoiId} — ${f.tenLoaiSuCo}`,
                              }))}
                            />
                          </Col>
                          <Col xs={24} lg={2} style={{ textAlign: 'right' }}>
                            <Button
                              icon={<ReloadOutlined />}
                              aria-label="Tải lại danh sách rà soát"
                              onClick={() => loadReviewReports()}
                            >
                              Tải lại
                            </Button>
                          </Col>
                        </Row>

                        <Table<KnowledgeArticleDto>
                          rowKey="baoCaoSuCoId"
                          loading={reviewLoading}
                          columns={reviewColumns}
                          dataSource={reviewResult.items}
                          scroll={{ x: 1180 }}
                          pagination={{ pageSize: 8, showSizeChanger: true }}
                          locale={{
                            emptyText: (
                              <Empty description="Không có báo cáo đóng lệnh nào phù hợp bộ lọc rà soát." />
                            ),
                          }}
                        />
                      </Space>
                    ),
                  },
                ]
              : []),
            {
              key: 'faults',
              label: `Danh mục & Phê duyệt Mã lỗi (${faultCounts.total})`,
              children: (
                <Space direction="vertical" size={14} style={{ width: '100%' }}>
                  <Alert
                    type="warning"
                    showIcon
                    message="Quy trình Quản trị Mã lỗi 2 bước (QT-10)"
                    description="Kỹ thuật viên đề xuất mã lỗi phát sinh mới ở trạng thái 'Chờ phê duyệt' (ChoDuyet). Trưởng bộ phận bảo trì kiểm tra chuẩn hóa Phân hệ kỹ thuật, Nguồn gốc (OEM / ISO / FMEA / Thực tế), Hướng dẫn xử lý nhanh và Phê duyệt (DaDuyet) trước khi áp dụng chính thức trong Báo cáo sự cố."
                  />

                  <Row gutter={[12, 12]} align="middle">
                    <Col xs={24} lg={8}>
                      <Input.Search
                        allowClear
                        aria-label="Tìm kiếm mã lỗi theo triệu chứng hoặc tên lỗi"
                        placeholder="Tìm theo mã, tên lỗi hoặc mô tả dấu hiệu..."
                        value={faultQuery}
                        onChange={(e) => setFaultQuery(e.target.value)}
                        onSearch={(val) => loadFaultCodes(val)}
                        enterButton={
                          <Button type="primary" icon={<SearchOutlined />}>
                            Tìm mã lỗi
                          </Button>
                        }
                      />
                    </Col>
                    <Col xs={12} sm={8} lg={4}>
                      <Select
                        allowClear
                        style={{ width: '100%' }}
                        aria-label="Lọc mã lỗi theo nhóm thiết bị"
                        placeholder="Nhóm thiết bị"
                        value={faultNhomFilter}
                        onChange={(v) => setFaultNhomFilter(v)}
                        options={nhomThietBis.map((n) => ({
                          value: n.nhomThietBiId,
                          label: n.tenNhom,
                        }))}
                      />
                    </Col>
                    <Col xs={12} sm={8} lg={4}>
                      <Select
                        allowClear
                        style={{ width: '100%' }}
                        aria-label="Lọc theo phân hệ kỹ thuật"
                        placeholder="Phân hệ kỹ thuật"
                        value={faultPhanHeFilter}
                        onChange={(v) => setFaultPhanHeFilter(v)}
                        options={Object.entries(PhanHeKyThuatLabelMap).map(([k, v]) => ({
                          value: k,
                          label: v.label,
                        }))}
                      />
                    </Col>
                    <Col xs={12} sm={8} lg={4}>
                      <Select
                        allowClear
                        style={{ width: '100%' }}
                        aria-label="Lọc theo trạng thái phê duyệt"
                        placeholder="Trạng thái duyệt"
                        value={faultStatusFilter}
                        onChange={(v) => setFaultStatusFilter(v)}
                        options={Object.entries(TrangThaiDuyetMaLoiMetaMap).map(([k, v]) => ({
                          value: k,
                          label: v.text,
                        }))}
                      />
                    </Col>
                    <Col xs={12} lg={4} style={{ textAlign: 'right' }}>
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={() => loadFaultCodes()}
                      >
                        Làm mới
                      </Button>
                    </Col>
                  </Row>

                  <Table<FaultCodeDetailDto>
                    rowKey="maLoiId"
                    loading={faultLoading}
                    columns={faultColumns}
                    dataSource={faultList}
                    scroll={{ x: 1120 }}
                    pagination={{ pageSize: 10, showSizeChanger: true }}
                    locale={{
                      emptyText: <Empty description="Không có mã lỗi nào phù hợp bộ lọc." />,
                    }}
                  />
                </Space>
              ),
            },
          ]}
        />
      </Card>

      {/* MODAL CHI TIẾT BÀI HỌC KINH NGHIỆM */}
      <Modal
        title={
          <Space>
            <BulbOutlined style={{ color: '#008080' }} />
            <span>Hồ sơ Kinh nghiệm Bảo trì — {detailArticle?.lenhBaoTriId || ''}</span>
          </Space>
        }
        open={Boolean(detailArticle)}
        onCancel={() => setDetailArticle(null)}
        width={760}
        footer={[
          canToggleTypical && detailArticle ? (
            <Button
              key="toggle-typical"
              type={detailArticle.laBaiHocTieuBieu ? 'default' : 'primary'}
              icon={detailArticle.laBaiHocTieuBieu ? <StopOutlined /> : <StarOutlined />}
              loading={togglingReportId === detailArticle.baoCaoSuCoId}
              style={
                detailArticle.laBaiHocTieuBieu
                  ? undefined
                  : { backgroundColor: '#008080', borderColor: '#008080' }
              }
              onClick={() =>
                handleToggleTypicalLesson(detailArticle, !detailArticle.laBaiHocTieuBieu)
              }
            >
              {detailArticle.laBaiHocTieuBieu
                ? 'Gỡ khỏi Cơ sở tri thức'
                : 'Đưa vào Cơ sở tri thức'}
            </Button>
          ) : null,
          <Button key="close" onClick={() => setDetailArticle(null)}>
            Đóng
          </Button>,
        ]}
      >
        {detailArticle && (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Thiết bị">
                <Text strong>
                  {detailArticle.tenThietBi} ({detailArticle.thietBiId})
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Mã lỗi chính thức">
                <Tag color="volcano">{detailArticle.maLoiId}</Tag>
                {detailArticle.tenLoaiSuCo}
              </Descriptions.Item>
              <Descriptions.Item label="Phân hệ kỹ thuật">
                {PhanHeKyThuatLabelMap[detailArticle.phanHeKyThuat]?.label ||
                  detailArticle.phanHeKyThuat}
              </Descriptions.Item>
              <Descriptions.Item label="Tác động dừng máy">
                {detailArticle.coDungMay
                  ? `Có dừng máy (${detailArticle.tongGioDungMay} giờ)`
                  : 'Không dừng máy'}
              </Descriptions.Item>
              <Descriptions.Item label="Kỹ thuật viên lập">
                {detailArticle.tenNguoiLapBaoCao || detailArticle.nguoiLapBaoCaoId}
              </Descriptions.Item>
              <Descriptions.Item label="Thời điểm hoàn tất đóng lệnh">
                {detailArticle.thoiDiemHoanThanh
                  ? dayjs(detailArticle.thoiDiemHoanThanh).format('DD/MM/YYYY HH:mm')
                  : '—'}
              </Descriptions.Item>
            </Descriptions>

            <Card size="small" title="1. Mô tả chi tiết hiện tượng hư hỏng">
              <Paragraph style={{ marginBottom: 0 }}>{detailArticle.moTaHuHong}</Paragraph>
            </Card>
            <Card size="small" title="2. Phân tích nguyên nhân gốc rễ (Root Cause)">
              <Paragraph style={{ marginBottom: 0 }}>{detailArticle.nguyenNhanGocRe}</Paragraph>
            </Card>
            <Card size="small" title="3. Biện pháp khắc phục thực tế tại xưởng">
              <Paragraph style={{ marginBottom: 0 }}>{detailArticle.bienPhapKhacPhuc}</Paragraph>
            </Card>
            {(detailArticle.huongDanXuLyNhanh || detailArticle.bienPhapPhongNguaChuan) && (
              <Card size="small" title="4. Hướng dẫn chuẩn từ danh mục Mã lỗi">
                {detailArticle.huongDanXuLyNhanh && (
                  <Paragraph style={{ marginBottom: 6 }}>
                    <Text strong>Xử lý nhanh:</Text> {detailArticle.huongDanXuLyNhanh}
                  </Paragraph>
                )}
                {detailArticle.bienPhapPhongNguaChuan && (
                  <Paragraph style={{ marginBottom: 0 }}>
                    <Text strong>Phòng ngừa tái diễn:</Text> {detailArticle.bienPhapPhongNguaChuan}
                  </Paragraph>
                )}
              </Card>
            )}
          </Space>
        )}
      </Modal>

      {/* MODAL CHI TIẾT HỒ SƠ MÃ LỖI */}
      <Modal
        title={`Thông tin Chi tiết Mã lỗi — ${faultDetailTarget?.maLoiId || ''}`}
        open={Boolean(faultDetailTarget)}
        onCancel={() => setFaultDetailTarget(null)}
        width={680}
        footer={[
          <Button key="close" onClick={() => setFaultDetailTarget(null)}>
            Đóng
          </Button>,
        ]}
      >
        {faultDetailTarget && (
          <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
            <Descriptions.Item label="Mã lỗi">{faultDetailTarget.maLoiId}</Descriptions.Item>
            <Descriptions.Item label="Trạng thái duyệt">
              <Tag color={TrangThaiDuyetMaLoiMetaMap[faultDetailTarget.trangThaiDuyet]?.color}>
                {TrangThaiDuyetMaLoiMetaMap[faultDetailTarget.trangThaiDuyet]?.text ||
                  faultDetailTarget.trangThaiDuyet}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Tên loại sự cố" span={2}>
              <Text strong>{faultDetailTarget.tenLoaiSuCo}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="Nhóm thiết bị">
              {faultDetailTarget.tenNhomThietBi || 'Áp dụng chung'}
            </Descriptions.Item>
            <Descriptions.Item label="Phân hệ kỹ thuật">
              {PhanHeKyThuatLabelMap[faultDetailTarget.phanHeKyThuat]?.label ||
                faultDetailTarget.phanHeKyThuat}
            </Descriptions.Item>
            <Descriptions.Item label="Nguồn gốc mã lỗi">
              {NguonGocMaLoiLabelMap[faultDetailTarget.nguonGocMaLoi]?.label ||
                faultDetailTarget.nguonGocMaLoi}
            </Descriptions.Item>
            <Descriptions.Item label="Mức ưu tiên gợi ý">
              {faultDetailTarget.tenMucUuTienMacDinh || 'Không mặc định'}
            </Descriptions.Item>
            <Descriptions.Item label="Mô tả dấu hiệu nhận biết" span={2}>
              {faultDetailTarget.moTaDauHieu}
            </Descriptions.Item>
            <Descriptions.Item label="Hướng dẫn xử lý nhanh (SOP)" span={2}>
              {faultDetailTarget.huongDanXuLyNhanh || 'Chưa cập nhật'}
            </Descriptions.Item>
            <Descriptions.Item label="Biện pháp phòng ngừa chuẩn" span={2}>
              {faultDetailTarget.bienPhapPhongNguaChuan || 'Chưa cập nhật'}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      {/* MODAL ĐỀ XUẤT MÃ LỖI MỚI (BƯỚC 1: ChoDuyet) */}
      <Modal
        title="Đề xuất Bổ sung Mã lỗi Mới từ Hiện trường"
        open={proposeModalOpen}
        onCancel={() => setProposeModalOpen(false)}
        footer={null}
        width={680}
        destroyOnClose
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message="Mã lỗi mới đề xuất sẽ ở trạng thái 'Chờ phê duyệt' (ChoDuyet)"
          description="Sau khi Trưởng bộ phận bảo trì kiểm tra và phê duyệt chuẩn hóa (DaDuyet), mã lỗi mới được chọn chính thức vào Báo cáo sự cố."
        />
        <Form form={proposeForm} layout="vertical" onFinish={handleSubmitPropose}>
          <Row gutter={12}>
            <Col xs={24} sm={10}>
              <Form.Item
                name="maLoiId"
                label="Mã lỗi gợi ý (Tùy chọn)"
                extra="Để trống để hệ thống tự sinh mã theo tên sự cố (tối đa 20 ký tự)."
              >
                <Input maxLength={20} placeholder="VD: LOI-LECH-CHUM-TIA" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={14}>
              <Form.Item
                name="tenLoaiSuCo"
                label="Tên loại sự cố"
                rules={[{ required: true, message: 'Vui lòng nhập tên loại sự cố!' }]}
              >
                <Input maxLength={150} placeholder="VD: Lệch trục quang học đầu cắt Laser" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="nhomThietBiId"
                label="Nhóm thiết bị áp dụng"
              >
                <Select
                  allowClear
                  placeholder="Áp dụng chung"
                  options={nhomThietBis.map((n) => ({
                    value: n.nhomThietBiId,
                    label: n.tenNhom,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="phanHeKyThuat"
                label="Phân hệ kỹ thuật"
                rules={[{ required: true }]}
              >
                <Select
                  options={Object.entries(PhanHeKyThuatLabelMap).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="nguonGocMaLoi"
                label="Nguồn tham chiếu"
                rules={[{ required: true }]}
              >
                <Select
                  options={Object.entries(NguonGocMaLoiLabelMap).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="mucUuTienMacDinhId"
            label="Mức độ ưu tiên SLA gợi ý"
          >
            <Select
              allowClear
              placeholder="Không gắn mức ưu tiên mặc định"
              options={slas.map((s) => ({
                value: s.mucUuTienId,
                label: `${s.tenMucUuTien} (SLA: ${s.thoiHanPhanHoiPhut} phút)`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="moTaDauHieu"
            label="Mô tả dấu hiệu nhận biết tại hiện trường"
            rules={[{ required: true, message: 'Vui lòng mô tả dấu hiệu nhận biết!' }]}
          >
            <Input.TextArea
              rows={2}
              placeholder="Mô tả âm thanh, rung động, mã cảnh báo PLC hoặc triệu chứng quan sát được..."
            />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="huongDanXuLyNhanh" label="Hướng dẫn kiểm tra & xử lý nhanh">
                <Input.TextArea rows={2} placeholder="Các bước xử lý ban đầu an toàn..." />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="bienPhapPhongNguaChuan" label="Biện pháp phòng ngừa đề xuất">
                <Input.TextArea rows={2} placeholder="Chu kỳ vệ sinh, căn chỉnh định kỳ..." />
              </Form.Item>
            </Col>
          </Row>

          <Divider style={{ margin: '12px 0' }} />
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setProposeModalOpen(false)}>Hủy</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={proposeSubmitting}
                style={{ backgroundColor: '#008080', borderColor: '#008080' }}
              >
                Gửi đề xuất mã lỗi
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* MODAL PHÊ DUYỆT / CHUẨN HÓA MÃ LỖI (BƯỚC 2: DaDuyet) */}
      <Modal
        title={`Phê duyệt & Chuẩn hóa Mã lỗi — ${reviewTarget?.maLoiId || ''}`}
        open={reviewModalOpen}
        onCancel={() => setReviewModalOpen(false)}
        footer={null}
        width={680}
        destroyOnClose
      >
        <Form form={reviewForm} layout="vertical" onFinish={handleSubmitApprove}>
          <Form.Item
            name="tenLoaiSuCo"
            label="Tên chuẩn loại sự cố"
            rules={[{ required: true, message: 'Vui lòng nhập tên loại sự cố!' }]}
          >
            <Input maxLength={150} />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item name="nhomThietBiId" label="Nhóm thiết bị áp dụng">
                <Select
                  allowClear
                  placeholder="Áp dụng chung"
                  options={nhomThietBis.map((n) => ({
                    value: n.nhomThietBiId,
                    label: n.tenNhom,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="phanHeKyThuat" label="Phân hệ kỹ thuật" rules={[{ required: true }]}>
                <Select
                  options={Object.entries(PhanHeKyThuatLabelMap).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="nguonGocMaLoi" label="Nguồn chuẩn hóa" rules={[{ required: true }]}>
                <Select
                  options={Object.entries(NguonGocMaLoiLabelMap).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="mucUuTienMacDinhId" label="Mức ưu tiên SLA mặc định">
            <Select
              allowClear
              placeholder="Không gắn mức ưu tiên mặc định"
              options={slas.map((s) => ({
                value: s.mucUuTienId,
                label: `${s.tenMucUuTien} (SLA: ${s.thoiHanPhanHoiPhut} phút)`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="moTaDauHieu"
            label="Dấu hiệu nhận biết chuẩn"
            rules={[{ required: true }]}
          >
            <Input.TextArea rows={2} />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="huongDanXuLyNhanh" label="Hướng dẫn xử lý nhanh (SOP)">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="bienPhapPhongNguaChuan" label="Biện pháp phòng ngừa chuẩn">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="ghiChuDuyet" label="Ghi chú phê duyệt (ghi vào Nhật ký hệ thống)">
            <Input placeholder="VD: Đã đối chiếu tài liệu OEM và chuẩn hóa tên lỗi..." />
          </Form.Item>

          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setReviewModalOpen(false)}>Đóng</Button>
              <Button
                type="primary"
                htmlType="submit"
                icon={<CheckCircleOutlined />}
                loading={reviewSubmitting}
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
              >
                Phê duyệt &amp; Áp dụng chính thức
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>
    </Space>
  );
};
