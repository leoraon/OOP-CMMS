import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Tabs,
  Table,
  Button,
  Tag,
  Space,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Typography,
  Row,
  Col,
  Statistic,
  Alert,
  Tooltip,
  Popconfirm,
  Switch,
  Divider,
  Descriptions,
  Badge,
  message,
} from 'antd';
import {
  InboxOutlined,
  PlusOutlined,
  DeleteOutlined,
  ReloadOutlined,
  SearchOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  EyeOutlined,
  SafetyCertificateOutlined,
  FileDoneOutlined,
  EditOutlined,
  SwapOutlined,
  StopOutlined,
  AuditOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { inventoryApi } from '../../api/inventoryApi';
import { maintenanceApi } from '../../api/maintenanceApi';
import { useAuthStore } from '../../store/authStore';
import {
  LoaiCapNhatKhoMetaMap,
  LoaiPhuTungMetaMap,
  MaQuyen,
  TrangThaiCapNhatKhoMetaMap,
  TrangThaiPhieuXuatMetaMap,
  getLoaiPhuTungMeta,
} from '../../types/common';
import { PhuTungDto } from '../../types/catalog';
import {
  ChiTietPhieuXuatDto,
  PhieuDuTruXuatDto,
} from '../../types/equipmentMaintenance';
import {
  ChiTietCapNhatItemReq,
  ChiTietCapNhatTonKhoDto,
  PhieuCapNhatTonKhoDto,
} from '../../types/inventoryReport';

const { Title, Text, Paragraph } = Typography;

export const InventoryView: React.FC = () => {
  const { user, hasPermission } = useAuthStore();
  const currentNhanVienId = user?.nhanVienId || '';

  // Phân quyền RBAC theo đúng mã quyền chuẩn của Phân hệ 5.0
  const canCreateProposal = hasPermission(MaQuyen.STOCK_PROPOSAL_CREATE);
  const canApproveStockUpdate = hasPermission(MaQuyen.STOCK_ADJUST_APPROVE);
  const canDeclareUsage = hasPermission(MaQuyen.MATERIAL_DECLARE);
  const canApproveOverdraft = hasPermission(MaQuyen.STOCK_ADJUST_APPROVE);
  const canConfirmIssue = hasPermission(
    MaQuyen.STOCK_PROPOSAL_CREATE,
    MaQuyen.WO_CREATE_DISPATCH
  );

  const isTechnicianRole =
    hasPermission(MaQuyen.MATERIAL_DECLARE, MaQuyen.WO_EXECUTE) &&
    !hasPermission(
      MaQuyen.STOCK_PROPOSAL_CREATE,
      MaQuyen.STOCK_ADJUST_APPROVE,
      MaQuyen.WO_CREATE_DISPATCH,
      MaQuyen.KPI_MONITOR,
      MaQuyen.REPORT_VIEW_ALL
    );

  // Nếu là KTV chỉ có quyền khai báo/xem xuất dùng thì mặc định mở tab Xuất dùng
  const defaultTab =
    isTechnicianRole ||
    (!canCreateProposal && !canApproveStockUpdate && canDeclareUsage)
      ? 'issue'
      : 'replenish';

  const [activeTab, setActiveTab] = useState<string>(defaultTab);

  // Danh mục phụ tùng và tồn kho hiện tại
  const [spareParts, setSpareParts] = useState<PhuTungDto[]>([]);
  const [partsLoading, setPartsLoading] = useState<boolean>(false);

  // ============================================================================
  // TAB 1: QUẢN LÝ BỔ SUNG & KIỂM KÊ TỒN KHO (5.1.1 & 5.1.2)
  // ============================================================================
  const [stockUpdates, setStockUpdates] = useState<PhieuCapNhatTonKhoDto[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState<boolean>(false);
  const [updateStatusFilter, setUpdateStatusFilter] = useState<string | undefined>(
    undefined
  );
  const [updateTypeFilter, setUpdateTypeFilter] = useState<string | undefined>(
    undefined
  );
  const [updateKeyword, setUpdateKeyword] = useState<string>('');

  // Modal Lập phiếu bổ sung từ kho ngoài / Điều chỉnh kiểm kê
  const [createUpdateModalOpen, setCreateUpdateModalOpen] = useState<boolean>(false);
  const [createUpdateType, setCreateUpdateType] = useState<
    'BoSungTuKhoNgoai' | 'DieuChinhKiemKe'
  >('BoSungTuKhoNgoai');
  const [updateRows, setUpdateRows] = useState<ChiTietCapNhatItemReq[]>([]);
  const [creatingUpdate, setCreatingUpdate] = useState<boolean>(false);
  const [createUpdateForm] = Form.useForm();

  // Modal Xem chi tiết & Xác nhận phê duyệt phiếu bổ sung / kiểm kê
  const [updateDetailModalOpen, setUpdateDetailModalOpen] = useState<boolean>(false);
  const [selectedUpdateVoucher, setSelectedUpdateVoucher] =
    useState<PhieuCapNhatTonKhoDto | null>(null);
  const [confirmingUpdateId, setConfirmingUpdateId] = useState<string | null>(null);

  // ============================================================================
  // TAB 2: QUẢN LÝ XUẤT DÙNG & ĐỐI CHIẾU DỰ TRÙ – THỰC DÙNG (5.2.1 & 5.2.2)
  // ============================================================================
  const [issueVouchers, setIssueVouchers] = useState<PhieuDuTruXuatDto[]>([]);
  const [myAssignedWoIds, setMyAssignedWoIds] = useState<string[]>([]);
  const [issuesLoading, setIssuesLoading] = useState<boolean>(false);
  const [issueStatusFilter, setIssueStatusFilter] = useState<string | undefined>(
    undefined
  );
  const [issueKeyword, setIssueKeyword] = useState<string>('');
  const [issueOnlyVariance, setIssueOnlyVariance] = useState<boolean>(false);

  // Modal Xem chi tiết đối chiếu Phiếu dự trù & xuất dùng (BM-05)
  const [issueDetailModalOpen, setIssueDetailModalOpen] = useState<boolean>(false);
  const [selectedIssueVoucher, setSelectedIssueVoucher] =
    useState<PhieuDuTruXuatDto | null>(null);
  const [processingIssueId, setProcessingIssueId] = useState<string | null>(null);

  // Modal Khai báo số lượng thực tế sử dụng (4.4.4 / 5.2.1)
  const [declareModalOpen, setDeclareModalOpen] = useState<boolean>(false);
  const [declareTarget, setDeclareTarget] = useState<PhieuDuTruXuatDto | null>(null);
  const [declareQuantities, setDeclareQuantities] = useState<Record<string, number>>(
    {}
  );
  const [declareNotes, setDeclareNotes] = useState<Record<string, string>>({});
  const [declareSubmitting, setDeclareSubmitting] = useState<boolean>(false);

  // Modal Duyệt hoặc Từ chối vượt mức dự trù (5.2.1)
  const [overdraftModalOpen, setOverdraftModalOpen] = useState<boolean>(false);
  const [overdraftTarget, setOverdraftTarget] = useState<PhieuDuTruXuatDto | null>(
    null
  );
  const [overdraftApprove, setOverdraftApprove] = useState<boolean>(true);
  const [overdraftNote, setOverdraftNote] = useState<string>('');
  const [overdraftValidationError, setOverdraftValidationError] = useState<string>('');
  const [overdraftSubmitting, setOverdraftSubmitting] = useState<boolean>(false);

  // ============================================================================
  // TAB 3: KIỂM SOÁT TỒN KHO & CẢNH BÁO TỒN TỐI THIỂU (5.2.3)
  // ============================================================================
  const [stockKeyword, setStockKeyword] = useState<string>('');
  const [stockLoaiFilter, setStockLoaiFilter] = useState<string | undefined>(
    undefined
  );
  const [stockOnlyLow, setStockOnlyLow] = useState<boolean>(false);

  // ============================================================================
  // DATA LOADERS
  // ============================================================================
  const loadSpareParts = async () => {
    setPartsLoading(true);
    try {
      const res = await inventoryApi.getPhuTungs();
      if (res.success && res.data) {
        setSpareParts(res.data);
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || 'Không thể tải danh sách tồn kho phụ tùng.'
      );
    } finally {
      setPartsLoading(false);
    }
  };

  const loadStockUpdates = async () => {
    setUpdatesLoading(true);
    try {
      const res = await inventoryApi.getPhieuCapNhats(updateStatusFilter);
      if (res.success && res.data) {
        setStockUpdates(res.data);
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || 'Không thể tải danh sách phiếu cập nhật tồn kho.'
      );
    } finally {
      setUpdatesLoading(false);
    }
  };

  const loadIssueVouchers = async () => {
    setIssuesLoading(true);
    try {
      const [res, woRes] = await Promise.all([
        inventoryApi.getPhieuXuats({
          trangThai: issueStatusFilter,
        }),
        isTechnicianRole && currentNhanVienId
          ? maintenanceApi.getLenhBaoTris({ ktvId: currentNhanVienId })
          : Promise.resolve(null),
      ]);
      if (res.success && res.data) {
        setIssueVouchers(res.data);
      }
      if (woRes && woRes.success && woRes.data) {
        setMyAssignedWoIds(woRes.data.map((w) => w.lenhBaoTriId));
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || 'Không thể tải danh sách phiếu dự trù & xuất dùng.'
      );
    } finally {
      setIssuesLoading(false);
    }
  };

  const refreshAllInventoryData = async () => {
    if (isTechnicianRole) {
      await Promise.all([loadSpareParts(), loadIssueVouchers()]);
    } else {
      await Promise.all([loadSpareParts(), loadStockUpdates(), loadIssueVouchers()]);
    }
  };

  useEffect(() => {
    refreshAllInventoryData();
  }, [isTechnicianRole, currentNhanVienId]);

  useEffect(() => {
    if (!isTechnicianRole) {
      loadStockUpdates();
    }
  }, [updateStatusFilter, isTechnicianRole]);

  useEffect(() => {
    loadIssueVouchers();
  }, [issueStatusFilter, isTechnicianRole, currentNhanVienId]);

  // Map tra cứu nhanh phụ tùng theo mã
  const partMap = useMemo(() => {
    return new Map<string, PhuTungDto>(spareParts.map((p) => [p.phuTungId, p]));
  }, [spareParts]);

  const lowStockParts = useMemo(
    () => spareParts.filter((p) => p.isDuoiMucToiThieu),
    [spareParts]
  );

  // ============================================================================
  // NGHIỆP VỤ 5.1: QUẢN LÝ BỔ SUNG TỪ KHO NGOÀI & ĐIỀU CHỈNH KIỂM KÊ
  // ============================================================================
  const filteredStockUpdates = useMemo(() => {
    const kw = updateKeyword.trim().toLowerCase();
    return stockUpdates.filter((u) => {
      if (updateTypeFilter && u.loaiCapNhat !== updateTypeFilter) return false;
      if (!kw) return true;
      return (
        u.phieuCapNhatId.toLowerCase().includes(kw) ||
        (u.maPhieuKhoNgoai && u.maPhieuKhoNgoai.toLowerCase().includes(kw)) ||
        u.tenNguoiLap.toLowerCase().includes(kw) ||
        (u.ghiChu && u.ghiChu.toLowerCase().includes(kw)) ||
        u.chiTiet.some(
          (c) =>
            c.phuTungId.toLowerCase().includes(kw) ||
            c.tenPhuTung.toLowerCase().includes(kw)
        )
      );
    });
  }, [stockUpdates, updateTypeFilter, updateKeyword]);

  const updateStats = useMemo(() => {
    return {
      total: stockUpdates.length,
      pending: stockUpdates.filter((u) => u.trangThaiPhieu === 'ChoXacNhan').length,
      confirmed: stockUpdates.filter((u) => u.trangThaiPhieu === 'DaXacNhan').length,
      rejected: stockUpdates.filter((u) => u.trangThaiPhieu === 'TuChoi').length,
    };
  }, [stockUpdates]);

  const handleOpenCreateUpdateModal = (
    loai: 'BoSungTuKhoNgoai' | 'DieuChinhKiemKe',
    preselectedParts?: PhuTungDto[]
  ) => {
    setCreateUpdateType(loai);
    createUpdateForm.resetFields();
    createUpdateForm.setFieldsValue({
      loaiCapNhat: loai,
      maPhieuKhoNgoai: '',
      ghiChu: '',
    });

    if (preselectedParts && preselectedParts.length > 0) {
      setUpdateRows(
        preselectedParts.map((p) => ({
          phuTungId: p.phuTungId,
          soLuongThayDoi:
            loai === 'BoSungTuKhoNgoai'
              ? Math.max(1, p.mucTonToiThieu * 2 - p.soLuongTonHienCo)
              : 1,
          ghiChu:
            loai === 'BoSungTuKhoNgoai'
              ? `Bổ sung phụ tùng chạm ngưỡng tối thiểu (${p.soLuongTonHienCo}/${p.mucTonToiThieu})`
              : '',
        }))
      );
    } else if (spareParts.length > 0) {
      setUpdateRows([
        {
          phuTungId: spareParts[0].phuTungId,
          soLuongThayDoi: 1,
          ghiChu: '',
        },
      ]);
    } else {
      setUpdateRows([]);
    }
    setCreateUpdateModalOpen(true);
  };

  const handleAddUpdateRow = () => {
    const usedIds = new Set(updateRows.map((r) => r.phuTungId));
    const available = spareParts.find((p) => !usedIds.has(p.phuTungId));
    if (!available) {
      message.warning('Đã thêm đầy đủ tất cả các mã phụ tùng trong danh mục.');
      return;
    }
    setUpdateRows((prev) => [
      ...prev,
      {
        phuTungId: available.phuTungId,
        soLuongThayDoi: 1,
        ghiChu: '',
      },
    ]);
  };

  const handleRemoveUpdateRow = (index: number) => {
    setUpdateRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateRowField = (
    index: number,
    field: keyof ChiTietCapNhatItemReq,
    val: any
  ) => {
    setUpdateRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: val } : row))
    );
  };

  const handleSubmitStockUpdate = async (values: {
    loaiCapNhat: 'BoSungTuKhoNgoai' | 'DieuChinhKiemKe';
    maPhieuKhoNgoai?: string;
    ghiChu?: string;
  }) => {
    if (updateRows.length === 0) {
      message.error('Phiếu cập nhật phải có ít nhất 1 dòng phụ tùng.');
      return;
    }

    const distinctIds = new Set(updateRows.map((r) => r.phuTungId));
    if (distinctIds.size !== updateRows.length) {
      message.error('Không được chọn trùng mã phụ tùng trong cùng một phiếu.');
      return;
    }

    for (const row of updateRows) {
      if (!row.phuTungId) {
        message.error('Vui lòng chọn mã phụ tùng cho tất cả các dòng.');
        return;
      }
      if (values.loaiCapNhat === 'BoSungTuKhoNgoai' && row.soLuongThayDoi <= 0) {
        message.error('Số lượng bổ sung từ kho ngoài phải lớn hơn 0.');
        return;
      }
      if (values.loaiCapNhat === 'DieuChinhKiemKe' && row.soLuongThayDoi === 0) {
        message.error('Số lượng điều chỉnh kiểm kê phải khác 0 (nhập số dương nếu thừa, số âm nếu thiếu).');
        return;
      }
    }

    setCreatingUpdate(true);
    try {
      const res = await inventoryApi.taoPhieuCapNhat({
        loaiCapNhat: values.loaiCapNhat,
        maPhieuKhoNgoai:
          values.loaiCapNhat === 'BoSungTuKhoNgoai'
            ? values.maPhieuKhoNgoai?.trim() || null
            : null,
        ghiChu: values.ghiChu?.trim() || null,
        chiTiet: updateRows.map((r) => ({
          phuTungId: r.phuTungId,
          soLuongThayDoi: Number(r.soLuongThayDoi),
          ghiChu: r.ghiChu?.trim() || null,
        })),
      });

      if (res.success && res.data) {
        message.success(
          res.message ||
            `Đã lập phiếu ${res.data.phieuCapNhatId}, đang chờ Quản lý nhà máy xác nhận phê duyệt.`
        );
        setCreateUpdateModalOpen(false);
        loadStockUpdates();
      } else {
        message.error(res.message || 'Không thể lập phiếu cập nhật tồn kho.');
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || 'Lỗi khi lập phiếu cập nhật tồn kho.'
      );
    } finally {
      setCreatingUpdate(false);
    }
  };

  const handleConfirmOrRejectUpdate = async (
    phieu: PhieuCapNhatTonKhoDto,
    laXacNhan: boolean
  ) => {
    setConfirmingUpdateId(phieu.phieuCapNhatId);
    try {
      const res = await inventoryApi.xacNhanCapNhat(phieu.phieuCapNhatId, laXacNhan);
      if (res.success) {
        if (res.warnings && res.warnings.length > 0) {
          message.warning(res.warnings.join(' | '));
        } else {
          message.success(
            res.message ||
              (laXacNhan
                ? `Đã xác nhận phê duyệt phiếu ${phieu.phieuCapNhatId} và cập nhật tồn kho vật lý.`
                : `Đã từ chối phiếu cập nhật tồn kho ${phieu.phieuCapNhatId}.`)
          );
        }
        await Promise.all([loadStockUpdates(), loadSpareParts()]);
        if (selectedUpdateVoucher?.phieuCapNhatId === phieu.phieuCapNhatId) {
          setUpdateDetailModalOpen(false);
        }
      } else {
        message.error(res.message || 'Không thể xử lý phiếu cập nhật tồn kho.');
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || 'Lỗi khi xác nhận phiếu cập nhật tồn kho.'
      );
    } finally {
      setConfirmingUpdateId(null);
    }
  };

  // ============================================================================
  // NGHIỆP VỤ 5.2: QUẢN LÝ XUẤT DÙNG, ĐỐI CHIẾU & DUYỆT VƯỢT DỰ TRÙ
  // ============================================================================
  const assignedWoIdSet = useMemo(
    () => new Set<string>(myAssignedWoIds),
    [myAssignedWoIds]
  );

  // Tập phiếu xuất thuộc phạm vi vai trò hiện tại (KTV chỉ thấy phiếu thuộc lệnh được phân công)
  const scopedIssueVouchers = useMemo(() => {
    if (!isTechnicianRole) return issueVouchers;
    return issueVouchers.filter((v) => assignedWoIdSet.has(v.lenhBaoTriId));
  }, [issueVouchers, isTechnicianRole, assignedWoIdSet]);

  const filteredIssueVouchers = useMemo(() => {
    const kw = issueKeyword.trim().toLowerCase();
    return scopedIssueVouchers.filter((v) => {
      if (issueOnlyVariance) {
        const hasDiff = v.chiTiet.some(
          (c) =>
            c.soLuongThucDung !== null &&
            c.soLuongThucDung !== undefined &&
            c.soLuongThucDung !== c.soLuongDuTru
        );
        if (!hasDiff && v.trangThaiPhieu !== 'ChoDuyetVuotDuTru') return false;
      }
      if (!kw) return true;
      return (
        v.phieuXuatId.toLowerCase().includes(kw) ||
        v.lenhBaoTriId.toLowerCase().includes(kw) ||
        (v.thietBiId && v.thietBiId.toLowerCase().includes(kw)) ||
        (v.tenThietBi && v.tenThietBi.toLowerCase().includes(kw)) ||
        v.tenNguoiLap.toLowerCase().includes(kw) ||
        (v.tenNguoiKhaiBao && v.tenNguoiKhaiBao.toLowerCase().includes(kw)) ||
        v.chiTiet.some(
          (c) =>
            c.phuTungId.toLowerCase().includes(kw) ||
            c.tenPhuTung.toLowerCase().includes(kw)
        )
      );
    });
  }, [scopedIssueVouchers, issueKeyword, issueOnlyVariance]);

  const issueStats = useMemo(() => {
    return {
      total: scopedIssueVouchers.length,
      reserved: scopedIssueVouchers.filter((v) => v.trangThaiPhieu === 'DangDuTru')
        .length,
      waitingOverdraft: scopedIssueVouchers.filter(
        (v) => v.trangThaiPhieu === 'ChoDuyetVuotDuTru'
      ).length,
      waitingIssue: scopedIssueVouchers.filter(
        (v) => v.trangThaiPhieu === 'DaKhaiBaoThucDung'
      ).length,
      issued: scopedIssueVouchers.filter(
        (v) => v.trangThaiPhieu === 'DaXacNhanTruTon'
      ).length,
    };
  }, [scopedIssueVouchers]);

  const handleOpenDeclareModal = (phieu: PhieuDuTruXuatDto) => {
    setDeclareTarget(phieu);
    const qMap: Record<string, number> = {};
    const nMap: Record<string, string> = {};
    phieu.chiTiet.forEach((c) => {
      qMap[c.phuTungId] =
        c.soLuongThucDung !== null && c.soLuongThucDung !== undefined
          ? c.soLuongThucDung
          : c.soLuongDuTru;
      nMap[c.phuTungId] = c.ghiChuGiaiTrinh || '';
    });
    setDeclareQuantities(qMap);
    setDeclareNotes(nMap);
    setDeclareModalOpen(true);
  };

  const handleSubmitDeclareUsage = async () => {
    if (!declareTarget) return;

    for (const ct of declareTarget.chiTiet) {
      const actual = Number(declareQuantities[ct.phuTungId] ?? 0);
      if (actual < 0) {
        message.error(`Số lượng thực dùng của ${ct.tenPhuTung} không được âm.`);
        return;
      }
      if (actual > ct.soLuongDuTru && !declareNotes[ct.phuTungId]?.trim()) {
        message.error(
          `Phụ tùng "${ct.tenPhuTung}" có thực dùng (${actual}) vượt dự trù (${ct.soLuongDuTru}) — bắt buộc nhập lý do giải trình.`
        );
        return;
      }
    }

    setDeclareSubmitting(true);
    try {
      const res = await inventoryApi.khaiBaoThucDung(declareTarget.phieuXuatId, {
        chiTiet: declareTarget.chiTiet.map((ct) => ({
          phuTungId: ct.phuTungId,
          soLuongThucDung: Number(declareQuantities[ct.phuTungId] ?? 0),
          ghiChuGiaiTrinh: declareNotes[ct.phuTungId]?.trim() || null,
        })),
      });
      if (res.success && res.data) {
        message.success(res.message || 'Đã khai báo số lượng phụ tùng thực tế sử dụng.');
        setDeclareModalOpen(false);
        setSelectedIssueVoucher(res.data);
        await Promise.all([loadIssueVouchers(), loadSpareParts()]);
      } else {
        message.error(res.message || 'Không thể khai báo thực dùng.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi khai báo thực dùng.');
    } finally {
      setDeclareSubmitting(false);
    }
  };

  const handleOpenOverdraftModal = (phieu: PhieuDuTruXuatDto, approve: boolean) => {
    setOverdraftTarget(phieu);
    setOverdraftApprove(approve);
    setOverdraftNote('');
    setOverdraftValidationError('');
    setOverdraftModalOpen(true);
  };

  const handleSubmitOverdraftDecision = async () => {
    if (!overdraftTarget) return;
    if (!overdraftApprove && !overdraftNote.trim()) {
      const msg =
        'Vui lòng nhập lý do từ chối duyệt vượt dự trù để Kỹ thuật viên kiểm tra và khai báo lại.';
      setOverdraftValidationError(msg);
      message.error(msg);
      return;
    }
    setOverdraftValidationError('');

    setOverdraftSubmitting(true);
    try {
      const res = await inventoryApi.duyetVuotDuTru(overdraftTarget.phieuXuatId, {
        laPheDuyet: overdraftApprove,
        ghiChu: overdraftNote.trim() || null,
      });
      if (res.success && res.data) {
        message.success(
          res.message ||
            (overdraftApprove
              ? 'Đã phê duyệt vượt mức dự trù phụ tùng.'
              : 'Đã từ chối vượt dự trù và chuyển phiếu về Đang dự trù để KTV khai báo lại.')
        );
        setOverdraftModalOpen(false);
        setSelectedIssueVoucher(res.data);
        await Promise.all([loadIssueVouchers(), loadSpareParts()]);
      } else {
        message.error(res.message || 'Không thể xử lý duyệt vượt dự trù.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi duyệt vượt dự trù.');
    } finally {
      setOverdraftSubmitting(false);
    }
  };

  const handleConfirmIssueStock = async (phieu: PhieuDuTruXuatDto) => {
    setProcessingIssueId(phieu.phieuXuatId);
    try {
      const res = await inventoryApi.xacNhanXuatDung(phieu.phieuXuatId);
      if (res.success && res.data) {
        if (res.warnings && res.warnings.length > 0) {
          message.warning(res.warnings.join(' | '));
        } else {
          message.success(
            res.message ||
              `Đã xác nhận xuất dùng phiếu ${phieu.phieuXuatId}, trừ tồn kho vật lý và giải phóng giữ chỗ.`
          );
        }
        setSelectedIssueVoucher(res.data);
        await Promise.all([loadIssueVouchers(), loadSpareParts()]);
      } else {
        message.error(res.message || 'Không thể xác nhận xuất dùng.');
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message || 'Lỗi khi xác nhận xuất dùng phụ tùng.'
      );
    } finally {
      setProcessingIssueId(null);
    }
  };

  const handleCancelReservation = async (phieu: PhieuDuTruXuatDto) => {
    setProcessingIssueId(phieu.phieuXuatId);
    try {
      const res = await inventoryApi.huyPhieuDuTru(phieu.phieuXuatId);
      if (res.success) {
        message.success(
          res.message ||
            `Đã hủy phiếu dự trù ${phieu.phieuXuatId} và giải phóng giữ chỗ tồn kho.`
        );
        if (selectedIssueVoucher?.phieuXuatId === phieu.phieuXuatId) {
          setIssueDetailModalOpen(false);
        }
        await Promise.all([loadIssueVouchers(), loadSpareParts()]);
      } else {
        message.error(res.message || 'Không thể hủy phiếu dự trù.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi hủy phiếu dự trù.');
    } finally {
      setProcessingIssueId(null);
    }
  };

  // ============================================================================
  // NGHIỆP VỤ 5.2.3: KIỂM SOÁT TỒN KHO & CẢNH BÁO TỒN TỐI THIỂU
  // ============================================================================
  const filteredSpareParts = useMemo(() => {
    const kw = stockKeyword.trim().toLowerCase();
    return spareParts.filter((p) => {
      if (stockLoaiFilter && p.loaiPhuTung !== stockLoaiFilter) return false;
      if (stockOnlyLow && !p.isDuoiMucToiThieu) return false;
      if (!kw) return true;
      return (
        p.phuTungId.toLowerCase().includes(kw) ||
        p.tenPhuTung.toLowerCase().includes(kw) ||
        p.quyCach.toLowerCase().includes(kw)
      );
    });
  }, [spareParts, stockKeyword, stockLoaiFilter, stockOnlyLow]);

  // ============================================================================
  // CỘT BẢNG TAB 1: PHIẾU BỔ SUNG KHO NGOÀI & ĐIỀU CHỈNH KIỂM KÊ
  // ============================================================================
  const updateColumns = [
    {
      title: 'Mã phiếu',
      dataIndex: 'phieuCapNhatId',
      key: 'phieuCapNhatId',
      width: 170,
      render: (id: string) => (
        <Text
          strong
          code
          style={{ color: '#008080', whiteSpace: 'nowrap', fontSize: 13 }}
        >
          {id}
        </Text>
      ),
    },
    {
      title: 'Loại nghiệp vụ',
      dataIndex: 'loaiCapNhat',
      key: 'loaiCapNhat',
      width: 185,
      render: (loai: string) => {
        const meta = LoaiCapNhatKhoMetaMap[loai] || {
          text: loai,
          color: 'default',
        };
        return <Tag color={meta.color}>{meta.text}</Tag>;
      },
    },
    {
      title: 'Chứng từ kho ngoài',
      dataIndex: 'maPhieuKhoNgoai',
      key: 'maPhieuKhoNgoai',
      width: 165,
      render: (ma?: string | null) =>
        ma ? (
          <Tag color="blue" style={{ fontWeight: 600 }}>
            {ma}
          </Tag>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Chi tiết biến động phụ tùng',
      key: 'chiTiet',
      width: 340,
      render: (_: any, record: PhieuCapNhatTonKhoDto) => (
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          {record.chiTiet.map((c) => (
            <div key={c.chiTietCapNhatId}>
              <Text strong>{c.tenPhuTung}</Text>{' '}
              <Text type="secondary">({c.phuTungId})</Text>:{' '}
              <Tag
                color={c.soLuongThayDoi >= 0 ? 'green' : 'volcano'}
                style={{ fontWeight: 600, marginLeft: 4 }}
              >
                {c.soLuongThayDoi > 0 ? `+${c.soLuongThayDoi}` : c.soLuongThayDoi}{' '}
                {c.donViTinh}
              </Tag>
            </div>
          ))}
          {record.ghiChu && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Ghi chú: {record.ghiChu}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Người lập & Thời điểm',
      key: 'nguoiLap',
      width: 190,
      render: (_: any, record: PhieuCapNhatTonKhoDto) => (
        <div>
          <div style={{ fontWeight: 500 }}>{record.tenNguoiLap}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {dayjs(record.thoiDiemLap).format('DD/MM/YYYY HH:mm')}
          </Text>
        </div>
      ),
    },
    {
      title: 'Trạng thái & Người duyệt',
      key: 'trangThai',
      width: 215,
      render: (_: any, record: PhieuCapNhatTonKhoDto) => {
        const meta = TrangThaiCapNhatKhoMetaMap[record.trangThaiPhieu] || {
          text: record.trangThaiPhieu,
          color: 'default',
        };
        return (
          <Space direction="vertical" size={2}>
            <Tag color={meta.color}>{meta.text}</Tag>
            {record.tenNguoiXacNhan && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Duyệt bởi: <Text strong>{record.tenNguoiXacNhan}</Text> (
                {record.thoiDiemXacNhan
                  ? dayjs(record.thoiDiemXacNhan).format('DD/MM/YYYY HH:mm')
                  : ''}
                )
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 225,
      align: 'center' as const,
      render: (_: any, record: PhieuCapNhatTonKhoDto) => {
        const isPending = record.trangThaiPhieu === 'ChoXacNhan';
        const isSelfCreator = record.nguoiLapId === currentNhanVienId;
        const canApproveThis =
          isPending && canApproveStockUpdate && !isSelfCreator;

        return (
          <Space wrap size="small">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                setSelectedUpdateVoucher(record);
                setUpdateDetailModalOpen(true);
              }}
            >
              Chi tiết
            </Button>

            {isPending && canApproveStockUpdate && isSelfCreator && (
              <Tooltip title="Người xác nhận không được trùng với người lập phiếu.">
                <Tag color="default">Chờ cấp trên duyệt</Tag>
              </Tooltip>
            )}

            {canApproveThis && (
              <>
                <Popconfirm
                  title="Xác nhận phê duyệt cập nhật tồn kho?"
                  description="Sau khi xác nhận, hệ thống sẽ cộng/khớp số lượng vào tồn kho vật lý và ghi Nhật ký hệ thống."
                  onConfirm={() => handleConfirmOrRejectUpdate(record, true)}
                  okText="Xác nhận duyệt"
                  cancelText="Hủy"
                >
                  <Button
                    type="primary"
                    size="small"
                    icon={<CheckCircleOutlined />}
                    loading={confirmingUpdateId === record.phieuCapNhatId}
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  >
                    Duyệt
                  </Button>
                </Popconfirm>

                <Popconfirm
                  title="Từ chối phiếu cập nhật tồn kho này?"
                  onConfirm={() => handleConfirmOrRejectUpdate(record, false)}
                  okText="Từ chối"
                  okButtonProps={{ danger: true }}
                  cancelText="Hủy"
                >
                  <Button
                    danger
                    size="small"
                    icon={<CloseCircleOutlined />}
                    loading={confirmingUpdateId === record.phieuCapNhatId}
                  >
                    Từ chối
                  </Button>
                </Popconfirm>
              </>
            )}
          </Space>
        );
      },
    },
  ];

  // ============================================================================
  // CỘT BẢNG TAB 2: PHIẾU DỰ TRÙ & XUẤT DÙNG PHỤ TÙNG (BM-05)
  // ============================================================================
  const issueColumns = [
    {
      title: 'Mã phiếu (BM-05)',
      dataIndex: 'phieuXuatId',
      key: 'phieuXuatId',
      width: 170,
      render: (id: string) => (
        <Text
          strong
          code
          style={{ color: '#008080', whiteSpace: 'nowrap', fontSize: 13 }}
        >
          {id}
        </Text>
      ),
    },
    {
      title: 'Lệnh bảo trì & Thiết bị',
      key: 'lenhBaoTri',
      width: 240,
      render: (_: any, record: PhieuDuTruXuatDto) => (
        <Space direction="vertical" size={2}>
          <div>
            <Tag color="geekblue" style={{ fontWeight: 600 }}>
              {record.lenhBaoTriId}
            </Tag>
            {record.thietBiId && (
              <div style={{ marginTop: 2 }}>
                <Text strong style={{ fontSize: 13 }}>
                  {record.tenThietBi} ({record.thietBiId})
                </Text>
              </div>
            )}
          </div>
          {record.noiDungCongViec && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {record.noiDungCongViec}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Đối chiếu Dự trù vs Thực dùng',
      key: 'doiChieu',
      width: 420,
      render: (_: any, record: PhieuDuTruXuatDto) => (
        <Space direction="vertical" size={6} style={{ width: '100%' }}>
          {record.chiTiet.map((ct) => {
            const hasActual =
              ct.soLuongThucDung !== null && ct.soLuongThucDung !== undefined;
            const diff = hasActual ? (ct.soLuongThucDung || 0) - ct.soLuongDuTru : 0;
            return (
              <div
                key={ct.chiTietId}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  background: diff > 0 ? '#fff7e6' : '#f8fafc',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: diff > 0 ? '1px solid #ffd591' : '1px solid #e2e8f0',
                }}
              >
                <div style={{ width: '100%' }}>
                  <Text strong style={{ color: '#0f294a', fontSize: 13 }}>
                    {ct.tenPhuTung}
                  </Text>{' '}
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    ({ct.phuTungId})
                  </Text>
                  {ct.ghiChuGiaiTrinh && (
                    <div
                      style={{
                        fontSize: 12,
                        color: '#d46b08',
                        marginTop: 2,
                        wordBreak: 'break-word',
                      }}
                    >
                      Giải trình: {ct.ghiChuGiaiTrinh}
                    </div>
                  )}
                </div>
                <Space wrap size={6}>
                  <Tag color="blue" style={{ margin: 0 }}>
                    Dự trù: {ct.soLuongDuTru} {ct.donViTinh}
                  </Tag>
                  <Tag
                    color={
                      !hasActual
                        ? 'default'
                        : diff > 0
                        ? 'volcano'
                        : diff < 0
                        ? 'cyan'
                        : 'green'
                    }
                    style={{ margin: 0, fontWeight: 600 }}
                  >
                    Thực dùng:{' '}
                    {hasActual
                      ? `${ct.soLuongThucDung} ${ct.donViTinh}`
                      : 'Chưa khai báo'}
                  </Tag>
                  {hasActual && diff !== 0 && (
                    <Tag color={diff > 0 ? 'red' : 'geekblue'} style={{ margin: 0 }}>
                      {diff > 0 ? `+${diff}` : diff}
                    </Tag>
                  )}
                </Space>
              </div>
            );
          })}
        </Space>
      ),
    },
    {
      title: 'Nhân sự & Tiến độ phiếu',
      key: 'trangThai',
      width: 225,
      render: (_: any, record: PhieuDuTruXuatDto) => {
        const meta = TrangThaiPhieuXuatMetaMap[record.trangThaiPhieu] || {
          text: record.trangThaiPhieu,
          color: 'default',
        };
        return (
          <Space direction="vertical" size={2}>
            <Tag color={meta.color} style={{ fontWeight: 600 }}>
              {meta.text}
            </Tag>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Lập dự trù: <Text strong>{record.tenNguoiLap}</Text>
            </Text>
            {record.tenNguoiKhaiBao && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Khai báo: <Text strong>{record.tenNguoiKhaiBao}</Text>
              </Text>
            )}
            {record.tenNguoiDuyetVuot && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Duyệt vượt: <Text strong>{record.tenNguoiDuyetVuot}</Text>
              </Text>
            )}
            {record.tenNguoiXacNhanXuat && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Xuất kho: <Text strong>{record.tenNguoiXacNhanXuat}</Text>
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 245,
      align: 'center' as const,
      render: (_: any, record: PhieuDuTruXuatDto) => {
        const st = record.trangThaiPhieu;
        return (
          <Space wrap size="small">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                setSelectedIssueVoucher(record);
                setIssueDetailModalOpen(true);
              }}
            >
              Đối chiếu
            </Button>

            {(st === 'DangDuTru' || st === 'DaKhaiBaoThucDung') &&
              canDeclareUsage && (
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => handleOpenDeclareModal(record)}
                >
                  Khai báo thực dùng
                </Button>
              )}

            {st === 'ChoDuyetVuotDuTru' && canApproveOverdraft && (
              <>
                <Button
                  type="primary"
                  size="small"
                  icon={<SafetyCertificateOutlined />}
                  style={{ backgroundColor: '#d46b08', borderColor: '#d46b08' }}
                  onClick={() => handleOpenOverdraftModal(record, true)}
                >
                  Duyệt vượt
                </Button>
                <Button
                  danger
                  size="small"
                  icon={<CloseCircleOutlined />}
                  onClick={() => handleOpenOverdraftModal(record, false)}
                >
                  Từ chối vượt
                </Button>
              </>
            )}

            {st === 'DaKhaiBaoThucDung' &&
              canConfirmIssue &&
              (!record.trangThaiLenh ||
              ['DaHoanThanh', 'DaNghiemThu'].includes(record.trangThaiLenh) ? (
                <Popconfirm
                  title="Xác nhận xuất dùng và trừ tồn kho vật lý?"
                  description="Hệ thống sẽ trừ tồn kho hiện có đúng bằng Số lượng thực dùng, giải phóng giữ chỗ dự trù và khóa sổ phiếu xuất."
                  onConfirm={() => handleConfirmIssueStock(record)}
                  okText="Xác nhận trừ kho"
                  cancelText="Hủy"
                >
                  <Button
                    type="primary"
                    size="small"
                    icon={<FileDoneOutlined />}
                    loading={processingIssueId === record.phieuXuatId}
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  >
                    Xác nhận xuất kho
                  </Button>
                </Popconfirm>
              ) : (
                <Tooltip title="Trưởng BP chỉ xác nhận xuất kho sau khi có thông tin kết thúc công việc từ KTV.">
                  <Tag color="gold" style={{ margin: 0 }}>
                    Chờ KTV hoàn thành lệnh
                  </Tag>
                </Tooltip>
              ))}
          </Space>
        );
      },
    },
  ];

  // ============================================================================
  // CỘT BẢNG TAB 3: KIỂM SOÁT TỒN KHO & CẢNH BÁO TỒN TỐI THIỂU (5.2.3)
  // ============================================================================
  const stockColumns = [
    {
      title: 'Mã phụ tùng',
      dataIndex: 'phuTungId',
      key: 'phuTungId',
      width: 160,
      render: (id: string) => (
        <Text
          strong
          code
          style={{ color: '#008080', whiteSpace: 'nowrap', fontSize: 13 }}
        >
          {id}
        </Text>
      ),
    },
    {
      title: 'Tên phụ tùng & Quy cách',
      key: 'tenPhuTung',
      width: 280,
      render: (_: any, record: PhuTungDto) => (
        <div>
          <Text strong>{record.tenPhuTung}</Text>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Quy cách: {record.quyCach}
          </div>
        </div>
      ),
    },
    {
      title: 'Nhóm vật tư',
      dataIndex: 'loaiPhuTung',
      key: 'loaiPhuTung',
      width: 155,
      render: (loai: string) => {
        const meta = getLoaiPhuTungMeta(loai);
        return <Tag color={meta.color}>{meta.text}</Tag>;
      },
    },
    {
      title: 'ĐVT',
      dataIndex: 'donViTinh',
      key: 'donViTinh',
      width: 85,
      align: 'center' as const,
    },
    {
      title: 'Tồn vật lý hiện có',
      dataIndex: 'soLuongTonHienCo',
      key: 'soLuongTonHienCo',
      width: 145,
      align: 'right' as const,
      render: (val: number, record: PhuTungDto) => (
        <Text
          strong
          style={{
            color: record.isDuoiMucToiThieu ? '#cf1322' : '#0f172a',
            fontSize: 14,
          }}
        >
          {val}
        </Text>
      ),
    },
    {
      title: 'Đang giữ chỗ dự trù',
      dataIndex: 'soLuongDangDuTru',
      key: 'soLuongDangDuTru',
      width: 155,
      align: 'right' as const,
      render: (val: number) => (
        <Text
          style={{
            color: val > 0 ? '#d46b08' : '#64748b',
            fontWeight: val > 0 ? 600 : 400,
          }}
        >
          {val}
        </Text>
      ),
    },
    {
      title: 'Tồn khả dụng',
      dataIndex: 'tonKhoKhaDung',
      key: 'tonKhoKhaDung',
      width: 145,
      align: 'right' as const,
      render: (val: number) => (
        <Tag
          color={val <= 0 ? 'error' : 'processing'}
          style={{ fontSize: 13, fontWeight: 600, margin: 0 }}
        >
          {val}
        </Tag>
      ),
    },
    {
      title: 'Ngưỡng tối thiểu',
      dataIndex: 'mucTonToiThieu',
      key: 'mucTonToiThieu',
      width: 140,
      align: 'right' as const,
      render: (val: number) => <Text strong>{val}</Text>,
    },
    {
      title: 'Trạng thái tồn kho',
      key: 'canhBao',
      width: 185,
      align: 'center' as const,
      render: (_: any, record: PhuTungDto) =>
        record.isDuoiMucToiThieu ? (
          <Tag icon={<WarningOutlined />} color="error" style={{ fontWeight: 600 }}>
            Chạm ngưỡng tối thiểu
          </Tag>
        ) : (
          <Tag icon={<CheckCircleOutlined />} color="success">
            Đảm bảo định mức
          </Tag>
        ),
    },
    {
      title: 'Thao tác nhanh',
      key: 'action',
      width: 155,
      align: 'center' as const,
      render: (_: any, record: PhuTungDto) =>
        canCreateProposal ? (
          <Button
            type={record.isDuoiMucToiThieu ? 'primary' : 'default'}
            danger={record.isDuoiMucToiThieu}
            size="small"
            icon={<PlusOutlined />}
            onClick={() => handleOpenCreateUpdateModal('BoSungTuKhoNgoai', [record])}
          >
            Lập phiếu bổ sung
          </Button>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
  ];

  const renderIssueVouchersSection = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {isTechnicianRole && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            paddingBottom: 12,
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <Space>
            <FileDoneOutlined style={{ color: '#008080', fontSize: 16 }} />
            <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
              Phiếu xuất vật tư theo lệnh của tôi (BM-05) ({filteredIssueVouchers.length})
            </Text>
          </Space>
        </div>
      )}

      {/* KPIs 5.2 */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 8, background: '#e6f7ff' }}>
            <Statistic
              title="Đang dự trù (Giữ chỗ)"
              value={issueStats.reserved}
              valueStyle={{ color: '#096dd9' }}
              prefix={<ClockCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 8, background: '#fff7e6' }}>
            <Statistic
              title="Chờ duyệt vượt dự trù"
              value={issueStats.waitingOverdraft}
              valueStyle={{ color: '#d46b08' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 8, background: '#e6fffb' }}>
            <Statistic
              title="Chờ xác nhận xuất trừ kho"
              value={issueStats.waitingIssue}
              valueStyle={{ color: '#08979c' }}
              prefix={<SafetyCertificateOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" style={{ borderRadius: 8, background: '#f6ffed' }}>
            <Statistic
              title="Đã xác nhận xuất & trừ tồn"
              value={issueStats.issued}
              valueStyle={{ color: '#389e0d' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
      </Row>

      {/* Bộ lọc 5.2 */}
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
          <Input
            placeholder="Tìm mã phiếu xuất, mã lệnh, thiết bị, phụ tùng..."
            prefix={<SearchOutlined />}
            allowClear
            style={{ width: 310 }}
            value={issueKeyword}
            onChange={(e) => setIssueKeyword(e.target.value)}
          />
          <Select
            placeholder="Lọc trạng thái phiếu xuất"
            allowClear
            style={{ width: 225 }}
            value={issueStatusFilter}
            onChange={(val) => setIssueStatusFilter(val)}
            options={[
              {
                value: 'DangDuTru',
                label: 'Đang dự trù (Giữ chỗ)',
              },
              {
                value: 'ChoDuyetVuotDuTru',
                label: 'Chờ duyệt vượt dự trù',
              },
              {
                value: 'DaKhaiBaoThucDung',
                label: 'Đã khai báo thực dùng',
              },
              {
                value: 'DaXacNhanTruTon',
                label: 'Đã xác nhận xuất kho',
              },
              { value: 'DaHuy', label: 'Đã hủy' },
            ]}
          />
          <Space size={6}>
            <Switch
              checked={issueOnlyVariance}
              onChange={(checked) => setIssueOnlyVariance(checked)}
            />
            <Text>Chỉ hiện phiếu có chênh lệch / vượt dự trù</Text>
          </Space>
        </Space>
      </div>

      <Table
        rowKey="phieuXuatId"
        columns={issueColumns}
        dataSource={filteredIssueVouchers}
        loading={issuesLoading}
        pagination={{ pageSize: 8, showSizeChanger: true }}
        scroll={{ x: 'max-content' }}
      />
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Phân hệ 5.0 */}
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
            {isTechnicianRole
              ? 'Phiếu xuất vật tư theo lệnh của tôi (BM-05)'
              : 'Kho phụ tùng & vật tư'}
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            {isTechnicianRole
              ? 'Tra cứu và đối chiếu các phiếu dự trù & xuất dùng phụ tùng (BM-05) thuộc các lệnh bảo trì được phân công cho bạn, hỗ trợ khai báo số lượng vật tư thực tế sử dụng tại hiện trường.'
              : 'Quản lý bổ sung từ kho ngoài & điều chỉnh kiểm kê (Quản lý nhà máy phê duyệt), đối chiếu thực dùng – dự trù, xác nhận xuất kho trừ tồn vật lý và cảnh báo chạm ngưỡng tồn tối thiểu.'}
          </Paragraph>
        </div>

        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={refreshAllInventoryData}>
            Làm mới dữ liệu
          </Button>
          {canCreateProposal && (
            <>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                onClick={() => handleOpenCreateUpdateModal('BoSungTuKhoNgoai')}
              >
                Lập phiếu bổ sung kho ngoài
              </Button>
              <Button
                icon={<AuditOutlined />}
                onClick={() => handleOpenCreateUpdateModal('DieuChinhKiemKe')}
              >
                Lập phiếu điều chỉnh kiểm kê
              </Button>
            </>
          )}
        </Space>
      </div>

      {/* Banner cảnh báo phụ tùng chạm ngưỡng tồn tối thiểu (5.2.3) */}
      {!isTechnicianRole && lowStockParts.length > 0 && (
        <Alert
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          message={
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span>
                <strong>
                  Cảnh báo tồn kho tối thiểu ({lowStockParts.length} phụ tùng):
                </strong>{' '}
                {lowStockParts
                  .slice(0, 5)
                  .map(
                    (p) =>
                      `${p.tenPhuTung} (Còn: ${p.soLuongTonHienCo}/${p.mucTonToiThieu} ${p.donViTinh})`
                  )
                  .join(' • ')}
                {lowStockParts.length > 5
                  ? ` và ${lowStockParts.length - 5} phụ tùng khác.`
                  : ''}
              </span>
              <Space>
                <Button
                  size="small"
                  onClick={() => {
                    setActiveTab('stock');
                    setStockOnlyLow(true);
                  }}
                >
                  Xem danh sách thiếu hụt
                </Button>
                {canCreateProposal && (
                  <Button
                    type="primary"
                    size="small"
                    danger
                    icon={<PlusOutlined />}
                    onClick={() =>
                      handleOpenCreateUpdateModal('BoSungTuKhoNgoai', lowStockParts)
                    }
                  >
                    Bổ sung toàn bộ mã chạm ngưỡng
                  </Button>
                )}
              </Space>
            </div>
          }
        />
      )}

      {/* Nội dung chính Phân hệ Kho 5.1 & 5.2 */}
      {isTechnicianRole ? (
        <Card style={{ borderRadius: 10 }}>
          {renderIssueVouchersSection()}
        </Card>
      ) : (
        <Card style={{ borderRadius: 10 }} styles={{ body: { paddingTop: 12 } }}>
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'replenish',
                label: (
                  <Space>
                    <SwapOutlined />
                    <span>Bổ sung & Kiểm kê tồn kho</span>
                    {updateStats.pending > 0 && (
                      <Badge count={updateStats.pending} style={{ backgroundColor: '#faad14' }} />
                    )}
                  </Space>
                ),
                children: (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* KPIs 5.1 */}
                    <Row gutter={[16, 16]}>
                      <Col xs={12} sm={6}>
                        <Card size="small" style={{ borderRadius: 8, background: '#f8fafc' }}>
                          <Statistic
                            title="Tổng số phiếu cập nhật"
                            value={updateStats.total}
                            prefix={<InboxOutlined style={{ color: '#008080' }} />}
                          />
                        </Card>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Card size="small" style={{ borderRadius: 8, background: '#fffbe6' }}>
                          <Statistic
                            title="Chờ Quản lý nhà máy duyệt"
                            value={updateStats.pending}
                            valueStyle={{ color: '#d48806' }}
                            prefix={<ClockCircleOutlined />}
                          />
                        </Card>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Card size="small" style={{ borderRadius: 8, background: '#f6ffed' }}>
                          <Statistic
                            title="Đã xác nhận cộng/khớp tồn"
                            value={updateStats.confirmed}
                            valueStyle={{ color: '#389e0d' }}
                            prefix={<CheckCircleOutlined />}
                          />
                        </Card>
                      </Col>
                      <Col xs={12} sm={6}>
                        <Card size="small" style={{ borderRadius: 8, background: '#fff1f0' }}>
                          <Statistic
                            title="Đã từ chối"
                            value={updateStats.rejected}
                            valueStyle={{ color: '#cf1322' }}
                            prefix={<CloseCircleOutlined />}
                          />
                        </Card>
                      </Col>
                    </Row>

                    {/* Bộ lọc 5.1 */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <Space wrap>
                        <Input
                          placeholder="Tìm mã phiếu, chứng từ kho ngoài, phụ tùng..."
                          prefix={<SearchOutlined />}
                          allowClear
                          style={{ width: 290 }}
                          value={updateKeyword}
                          onChange={(e) => setUpdateKeyword(e.target.value)}
                        />
                        <Select
                          placeholder="Lọc loại phiếu"
                          allowClear
                          style={{ width: 200 }}
                          value={updateTypeFilter}
                          onChange={(val) => setUpdateTypeFilter(val)}
                          options={[
                            {
                              value: 'BoSungTuKhoNgoai',
                              label: 'Bổ sung từ kho ngoài',
                            },
                            {
                              value: 'DieuChinhKiemKe',
                              label: 'Điều chỉnh kiểm kê',
                            },
                          ]}
                        />
                        <Select
                          placeholder="Lọc trạng thái duyệt"
                          allowClear
                          style={{ width: 210 }}
                          value={updateStatusFilter}
                          onChange={(val) => setUpdateStatusFilter(val)}
                          options={[
                            {
                              value: 'ChoXacNhan',
                              label: 'Chờ Quản lý xác nhận',
                            },
                            {
                              value: 'DaXacNhan',
                              label: 'Đã xác nhận cộng/khớp tồn',
                            },
                            { value: 'TuChoi', label: 'Đã từ chối' },
                          ]}
                        />
                      </Space>
                    </div>

                    <Table
                      rowKey="phieuCapNhatId"
                      columns={updateColumns}
                      dataSource={filteredStockUpdates}
                      loading={updatesLoading}
                      pagination={{ pageSize: 8, showSizeChanger: true }}
                      scroll={{ x: 'max-content' }}
                    />
                  </div>
                ),
              },
              {
                key: 'issue',
                label: (
                  <Space>
                    <FileDoneOutlined />
                    <span>Xuất dùng & Đối chiếu dự trù (BM-05)</span>
                    {(issueStats.waitingOverdraft + issueStats.waitingIssue) > 0 && (
                      <Badge
                        count={issueStats.waitingOverdraft + issueStats.waitingIssue}
                        style={{ backgroundColor: '#fa541c' }}
                      />
                    )}
                  </Space>
                ),
                children: renderIssueVouchersSection(),
              },
              {
                key: 'stock',
                label: (
                  <Space>
                    <InboxOutlined />
                    <span>Kiểm soát tồn kho & Cảnh báo tối thiểu</span>
                    {lowStockParts.length > 0 && (
                      <Badge count={lowStockParts.length} />
                    )}
                  </Space>
                ),
                children: (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
                        <Input
                          placeholder="Tìm mã, tên hoặc quy cách phụ tùng..."
                          prefix={<SearchOutlined />}
                          allowClear
                          style={{ width: 280 }}
                          value={stockKeyword}
                          onChange={(e) => setStockKeyword(e.target.value)}
                        />
                        <Select
                          placeholder="Lọc nhóm phụ tùng"
                          allowClear
                          style={{ width: 190 }}
                          value={stockLoaiFilter}
                          onChange={(val) => setStockLoaiFilter(val)}
                          options={Object.entries(LoaiPhuTungMetaMap).map(
                            ([k, v]) => ({
                              value: k,
                              label: v.text,
                            })
                          )}
                        />
                        <Space size={6}>
                          <Switch
                            checked={stockOnlyLow}
                            onChange={(checked) => setStockOnlyLow(checked)}
                          />
                          <Text strong style={{ color: stockOnlyLow ? '#cf1322' : undefined }}>
                            Chỉ hiển thị phụ tùng chạm ngưỡng tồn tối thiểu (
                            {lowStockParts.length})
                          </Text>
                        </Space>
                      </Space>
                    </div>

                    <Table
                      rowKey="phuTungId"
                      columns={stockColumns}
                      dataSource={filteredSpareParts}
                      loading={partsLoading}
                      pagination={{ pageSize: 10, showSizeChanger: true }}
                      scroll={{ x: 'max-content' }}
                    />
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* ==========================================================================
          MODAL 1: LẬP PHIẾU BỔ SUNG TỪ KHO NGOÀI / ĐIỀU CHỈNH KIỂM KÊ (5.1.1 & 5.1.2)
          ========================================================================== */}
      <Modal
        title={
          createUpdateType === 'BoSungTuKhoNgoai'
            ? 'Lập phiếu bổ sung phụ tùng từ kho ngoài'
            : 'Lập phiếu điều chỉnh kiểm kê tồn kho'
        }
        open={createUpdateModalOpen}
        onCancel={() => setCreateUpdateModalOpen(false)}
        onOk={() => createUpdateForm.submit()}
        confirmLoading={creatingUpdate}
        width={860}
        okText="Gửi phiếu chờ Quản lý nhà máy xác nhận"
        cancelText="Đóng"
        okButtonProps={{
          style: { backgroundColor: '#008080', borderColor: '#008080' },
        }}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            createUpdateType === 'BoSungTuKhoNgoai'
              ? 'Phiếu bổ sung từ kho ngoài yêu cầu nhập Mã chứng từ kho ngoài tham chiếu vào khung giờ nhận vật tư đầu ngày (07:00 – 10:00). Số lượng chỉ được cộng vào tồn kho sau khi Quản lý nhà máy phê duyệt.'
              : 'Phiếu điều chỉnh kiểm kê cho phép nhập số dương (+) khi kiểm kê thực tế thừa hoặc số âm (-) khi kiểm kê thực tế thiếu so với sổ sách, bắt buộc kèm lý do giải trình.'
          }
        />

        <Form
          form={createUpdateForm}
          layout="vertical"
          onFinish={handleSubmitStockUpdate}
        >
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="loaiCapNhat"
                label="Loại phiếu cập nhật"
                rules={[{ required: true, message: 'Vui lòng chọn loại phiếu cập nhật.' }]}
              >
                <Select
                  onChange={(val: 'BoSungTuKhoNgoai' | 'DieuChinhKiemKe') =>
                    setCreateUpdateType(val)
                  }
                  options={[
                    {
                      value: 'BoSungTuKhoNgoai',
                      label: 'Bổ sung từ kho ngoài (Nhập hiện vật)',
                    },
                    {
                      value: 'DieuChinhKiemKe',
                      label: 'Điều chỉnh kiểm kê tồn kho (Tăng / Giảm)',
                    },
                  ]}
                />
              </Form.Item>
            </Col>

            {createUpdateType === 'BoSungTuKhoNgoai' && (
              <Col xs={24} sm={12}>
                <Form.Item
                  name="maPhieuKhoNgoai"
                  label="Mã chứng từ kho ngoài tham chiếu"
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message:
                        'Bắt buộc nhập mã phiếu xuất từ kho ngoài công ty (VD: NK-202611-001).',
                    },
                    {
                      max: 50,
                      message: 'Mã chứng từ kho ngoài tối đa 50 ký tự.',
                    },
                  ]}
                >
                  <Input placeholder="VD: NK-202611-001" maxLength={50} />
                </Form.Item>
              </Col>
            )}

            <Col xs={24}>
              <Form.Item
                name="ghiChu"
                label={
                  createUpdateType === 'DieuChinhKiemKe'
                    ? 'Lý do & Giải trình sai lệch kiểm kê (Bắt buộc)'
                    : 'Ghi chú phiếu bổ sung'
                }
                rules={
                  createUpdateType === 'DieuChinhKiemKe'
                    ? [
                        {
                          required: true,
                          whitespace: true,
                          message:
                            'Điều chỉnh kiểm kê bắt buộc nhập ghi chú giải trình.',
                        },
                        {
                          max: 255,
                          message: 'Ghi chú giải trình tối đa 255 ký tự.',
                        },
                      ]
                    : [
                        {
                          max: 255,
                          message: 'Ghi chú phiếu bổ sung tối đa 255 ký tự.',
                        },
                      ]
                }
              >
                <Input.TextArea
                  rows={2}
                  maxLength={255}
                  showCount
                  placeholder={
                    createUpdateType === 'DieuChinhKiemKe'
                      ? 'Nhập biên bản kiểm kê đối chiếu thực tế tại kho bảo trì...'
                      : 'Nhập ghi chú nhận bàn giao vật tư từ kho ngoài (nếu có)...'
                  }
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left" style={{ margin: '8px 0 12px 0' }}>
            Danh sách phụ tùng cập nhật ({updateRows.length})
          </Divider>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {updateRows.map((row, idx) => {
              const pt = partMap.get(row.phuTungId);
              const isDuplicatePart =
                Boolean(row.phuTungId) &&
                updateRows.filter((r) => r.phuTungId === row.phuTungId).length > 1;
              const partError = !row.phuTungId
                ? 'Vui lòng chọn mã phụ tùng.'
                : isDuplicatePart
                  ? 'Mã phụ tùng bị trùng trong phiếu.'
                  : '';
              const qtyError =
                createUpdateType === 'BoSungTuKhoNgoai' && row.soLuongThayDoi <= 0
                  ? 'Số lượng bổ sung phải > 0.'
                  : createUpdateType === 'DieuChinhKiemKe' && row.soLuongThayDoi === 0
                    ? 'Số lượng kiểm kê phải khác 0.'
                    : pt && pt.soLuongTonHienCo + row.soLuongThayDoi < 0
                      ? `Tồn kho sau điều chỉnh bị âm (${(pt.soLuongTonHienCo + row.soLuongThayDoi).toLocaleString('vi-VN')}).`
                      : '';
              return (
                <div key={idx}>
                  <Row gutter={10} align="middle">
                    <Col xs={24} sm={11}>
                      <Select
                        showSearch
                        optionFilterProp="label"
                        status={partError ? 'error' : undefined}
                        style={{ width: '100%' }}
                        value={row.phuTungId}
                        onChange={(val) =>
                          handleUpdateRowField(idx, 'phuTungId', val)
                        }
                        options={spareParts.map((p) => ({
                          value: p.phuTungId,
                          label: `${p.phuTungId} - ${p.tenPhuTung} (Tồn: ${p.soLuongTonHienCo.toLocaleString('vi-VN')} ${p.donViTinh})`,
                        }))}
                      />
                    </Col>
                    <Col xs={12} sm={5}>
                      <InputNumber
                        style={{ width: '100%' }}
                        status={qtyError ? 'error' : undefined}
                        min={
                          createUpdateType === 'BoSungTuKhoNgoai' ? 0.01 : -99999
                        }
                        step={1}
                        value={row.soLuongThayDoi}
                        addonAfter={pt?.donViTinh || 'ĐVT'}
                        onChange={(val) =>
                          handleUpdateRowField(
                            idx,
                            'soLuongThayDoi',
                            Number(val ?? 0)
                          )
                        }
                      />
                    </Col>
                    <Col xs={10} sm={6}>
                      <Input
                        placeholder="Ghi chú dòng..."
                        maxLength={255}
                        value={row.ghiChu || ''}
                        onChange={(e) =>
                          handleUpdateRowField(idx, 'ghiChu', e.target.value)
                        }
                      />
                    </Col>
                    <Col xs={2} sm={2} style={{ textAlign: 'center' }}>
                      <Button
                        danger
                        type="text"
                        icon={<DeleteOutlined />}
                        disabled={updateRows.length <= 1}
                        onClick={() => handleRemoveUpdateRow(idx)}
                      />
                    </Col>
                  </Row>
                  {(partError || qtyError) && (
                    <div style={{ fontSize: 12, color: '#ff4d4f', marginTop: 2 }}>
                      {[partError, qtyError].filter(Boolean).join(' ')}
                    </div>
                  )}
                </div>
              );
            })}

            <div>
              <Button
                type="dashed"
                icon={<PlusOutlined />}
                onClick={handleAddUpdateRow}
              >
                Thêm dòng phụ tùng
              </Button>
            </div>
          </div>
        </Form>
      </Modal>

      {/* ==========================================================================
          MODAL 2: CHI TIẾT PHIẾU BỔ SUNG / KIỂM KÊ & PHÊ DUYỆT CỦA QUẢN LÝ NHÀ MÁY
          ========================================================================== */}
      <Modal
        title={`Chi tiết phiếu cập nhật tồn kho: ${
          selectedUpdateVoucher?.phieuCapNhatId || ''
        }`}
        open={updateDetailModalOpen}
        onCancel={() => setUpdateDetailModalOpen(false)}
        width={780}
        footer={
          selectedUpdateVoucher ? (
            <Space>
              <Button onClick={() => setUpdateDetailModalOpen(false)}>
                Đóng
              </Button>
              {selectedUpdateVoucher.trangThaiPhieu === 'ChoXacNhan' &&
                canApproveStockUpdate &&
                selectedUpdateVoucher.nguoiLapId !== currentNhanVienId && (
                  <>
                    <Popconfirm
                      title="Từ chối phiếu cập nhật tồn kho này?"
                      onConfirm={() =>
                        handleConfirmOrRejectUpdate(selectedUpdateVoucher, false)
                      }
                      okText="Xác nhận từ chối"
                      okButtonProps={{ danger: true }}
                      cancelText="Hủy"
                    >
                      <Button
                        danger
                        icon={<CloseCircleOutlined />}
                        loading={
                          confirmingUpdateId ===
                          selectedUpdateVoucher.phieuCapNhatId
                        }
                      >
                        Từ chối phiếu
                      </Button>
                    </Popconfirm>
                    <Popconfirm
                      title="Phê duyệt và cập nhật số lượng vào tồn kho vật lý?"
                      onConfirm={() =>
                        handleConfirmOrRejectUpdate(selectedUpdateVoucher, true)
                      }
                      okText="Phê duyệt & Cộng/Khớp tồn"
                      cancelText="Hủy"
                    >
                      <Button
                        type="primary"
                        icon={<CheckCircleOutlined />}
                        loading={
                          confirmingUpdateId ===
                          selectedUpdateVoucher.phieuCapNhatId
                        }
                        style={{
                          backgroundColor: '#008080',
                          borderColor: '#008080',
                        }}
                      >
                        Quản lý nhà máy xác nhận phê duyệt
                      </Button>
                    </Popconfirm>
                  </>
                )}
            </Space>
          ) : null
        }
      >
        {selectedUpdateVoucher && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Mã phiếu">
                <Text strong code>
                  {selectedUpdateVoucher.phieuCapNhatId}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Loại nghiệp vụ">
                <Tag
                  color={
                    LoaiCapNhatKhoMetaMap[selectedUpdateVoucher.loaiCapNhat]
                      ?.color || 'default'
                  }
                >
                  {LoaiCapNhatKhoMetaMap[selectedUpdateVoucher.loaiCapNhat]
                    ?.text || selectedUpdateVoucher.loaiCapNhat}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Mã chứng từ kho ngoài">
                {selectedUpdateVoucher.maPhieuKhoNgoai ? (
                  <Tag color="blue">{selectedUpdateVoucher.maPhieuKhoNgoai}</Tag>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái phiếu">
                <Tag
                  color={
                    TrangThaiCapNhatKhoMetaMap[
                      selectedUpdateVoucher.trangThaiPhieu
                    ]?.color || 'default'
                  }
                >
                  {TrangThaiCapNhatKhoMetaMap[
                    selectedUpdateVoucher.trangThaiPhieu
                  ]?.text || selectedUpdateVoucher.trangThaiPhieu}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Người lập phiếu">
                {selectedUpdateVoucher.tenNguoiLap} (
                {selectedUpdateVoucher.nguoiLapId})
              </Descriptions.Item>
              <Descriptions.Item label="Thời điểm lập">
                {dayjs(selectedUpdateVoucher.thoiDiemLap).format(
                  'DD/MM/YYYY HH:mm:ss'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Người xác nhận (Quản lý)">
                {selectedUpdateVoucher.tenNguoiXacNhan
                  ? `${selectedUpdateVoucher.tenNguoiXacNhan} (${selectedUpdateVoucher.nguoiXacNhanId})`
                  : 'Chưa xác nhận'}
              </Descriptions.Item>
              <Descriptions.Item label="Thời điểm xác nhận">
                {selectedUpdateVoucher.thoiDiemXacNhan
                  ? dayjs(selectedUpdateVoucher.thoiDiemXacNhan).format(
                      'DD/MM/YYYY HH:mm:ss'
                    )
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Ghi chú / Giải trình" span={2}>
                {selectedUpdateVoucher.ghiChu || '—'}
              </Descriptions.Item>
            </Descriptions>

            <Table<ChiTietCapNhatTonKhoDto>
              size="small"
              rowKey="chiTietCapNhatId"
              pagination={false}
              dataSource={selectedUpdateVoucher.chiTiet}
              columns={[
                {
                  title: 'Mã PT',
                  dataIndex: 'phuTungId',
                  width: 120,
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
                  width: 80,
                  align: 'center',
                },
                {
                  title: 'Số lượng biến động',
                  dataIndex: 'soLuongThayDoi',
                  width: 150,
                  align: 'right',
                  render: (val: number) => (
                    <Tag
                      color={val >= 0 ? 'green' : 'volcano'}
                      style={{ fontWeight: 600 }}
                    >
                      {val > 0 ? `+${val}` : val}
                    </Tag>
                  ),
                },
                {
                  title: 'Ghi chú dòng',
                  dataIndex: 'ghiChu',
                  render: (g?: string | null) => g || '—',
                },
              ]}
            />
          </div>
        )}
      </Modal>

      {/* ==========================================================================
          MODAL 3: CHI TIẾT ĐỐI CHIẾU PHIẾU DỰ TRÙ & XUẤT DÙNG PHỤ TÙNG (BM-05)
          ========================================================================== */}
      <Modal
        title={`Phiếu dự trù và xuất dùng phụ tùng (BM-05): ${
          selectedIssueVoucher?.phieuXuatId || ''
        }`}
        open={issueDetailModalOpen}
        onCancel={() => setIssueDetailModalOpen(false)}
        width={900}
        footer={
          selectedIssueVoucher ? (
            <Space wrap>
              <Button onClick={() => setIssueDetailModalOpen(false)}>
                Đóng
              </Button>

              {selectedIssueVoucher.trangThaiPhieu === 'DangDuTru' &&
                canDeclareUsage &&
                assignedWoIdSet.has(selectedIssueVoucher.lenhBaoTriId) && (
                  <Popconfirm
                    title="Hủy phiếu dự trù này và giải phóng số lượng đang giữ chỗ?"
                    onConfirm={() =>
                      handleCancelReservation(selectedIssueVoucher)
                    }
                    okText="Hủy phiếu"
                    okButtonProps={{ danger: true }}
                    cancelText="Không"
                  >
                    <Button
                      danger
                      icon={<StopOutlined />}
                      loading={
                        processingIssueId === selectedIssueVoucher.phieuXuatId
                      }
                    >
                      Hủy phiếu dự trù
                    </Button>
                  </Popconfirm>
                )}

              {(selectedIssueVoucher.trangThaiPhieu === 'DangDuTru' ||
                selectedIssueVoucher.trangThaiPhieu === 'DaKhaiBaoThucDung') &&
                canDeclareUsage && (
                  <Button
                    icon={<EditOutlined />}
                    onClick={() => handleOpenDeclareModal(selectedIssueVoucher)}
                  >
                    Khai báo thực dùng
                  </Button>
                )}

              {selectedIssueVoucher.trangThaiPhieu === 'ChoDuyetVuotDuTru' &&
                canApproveOverdraft && (
                  <>
                    <Button
                      danger
                      icon={<CloseCircleOutlined />}
                      onClick={() =>
                        handleOpenOverdraftModal(selectedIssueVoucher, false)
                      }
                    >
                      Từ chối vượt dự trù
                    </Button>
                    <Button
                      type="primary"
                      icon={<SafetyCertificateOutlined />}
                      style={{
                        backgroundColor: '#d46b08',
                        borderColor: '#d46b08',
                      }}
                      onClick={() =>
                        handleOpenOverdraftModal(selectedIssueVoucher, true)
                      }
                    >
                      Phê duyệt vượt mức dự trù
                    </Button>
                  </>
                )}

              {selectedIssueVoucher.trangThaiPhieu === 'DaKhaiBaoThucDung' &&
                canConfirmIssue &&
                (!selectedIssueVoucher.trangThaiLenh ||
                ['DaHoanThanh', 'DaNghiemThu'].includes(
                  selectedIssueVoucher.trangThaiLenh
                ) ? (
                  <Popconfirm
                    title="Xác nhận xuất dùng và trừ tồn kho vật lý?"
                    description="Trừ tồn vật lý theo Số lượng thực dùng, giải phóng giữ chỗ dự trù và khóa sổ phiếu xuất."
                    onConfirm={() =>
                      handleConfirmIssueStock(selectedIssueVoucher)
                    }
                    okText="Xác nhận xuất kho"
                    cancelText="Hủy"
                  >
                    <Button
                      type="primary"
                      icon={<FileDoneOutlined />}
                      loading={
                        processingIssueId === selectedIssueVoucher.phieuXuatId
                      }
                      style={{
                        backgroundColor: '#008080',
                        borderColor: '#008080',
                      }}
                    >
                      Trưởng BP xác nhận xuất dùng & trừ tồn
                    </Button>
                  </Popconfirm>
                ) : (
                  <Tag color="gold">
                    Chờ KTV hoàn thành công việc trên lệnh để xác nhận xuất kho
                  </Tag>
                ))}
            </Space>
          ) : null
        }
      >
        {selectedIssueVoucher && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Số phiếu xuất">
                <Text strong code>
                  {selectedIssueVoucher.phieuXuatId}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Lệnh bảo trì liên quan">
                <Tag color="geekblue" style={{ fontWeight: 600 }}>
                  {selectedIssueVoucher.lenhBaoTriId}
                </Tag>
                {selectedIssueVoucher.tenThietBi && (
                  <span>
                    {selectedIssueVoucher.tenThietBi} (
                    {selectedIssueVoucher.thietBiId})
                  </span>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái phiếu">
                <Tag
                  color={
                    TrangThaiPhieuXuatMetaMap[
                      selectedIssueVoucher.trangThaiPhieu
                    ]?.color || 'default'
                  }
                >
                  {TrangThaiPhieuXuatMetaMap[
                    selectedIssueVoucher.trangThaiPhieu
                  ]?.text || selectedIssueVoucher.trangThaiPhieu}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Người lập dự trù">
                {selectedIssueVoucher.tenNguoiLap} (
                {dayjs(selectedIssueVoucher.thoiDiemLap).format(
                  'DD/MM/YYYY HH:mm'
                )}
                )
              </Descriptions.Item>
              <Descriptions.Item label="KTV khai báo thực dùng">
                {selectedIssueVoucher.tenNguoiKhaiBao
                  ? `${selectedIssueVoucher.tenNguoiKhaiBao} (${
                      selectedIssueVoucher.thoiDiemKhaiBao
                        ? dayjs(selectedIssueVoucher.thoiDiemKhaiBao).format(
                            'DD/MM/YYYY HH:mm'
                          )
                        : ''
                    })`
                  : 'Chưa khai báo'}
              </Descriptions.Item>
              <Descriptions.Item label="Người duyệt vượt dự trù">
                {selectedIssueVoucher.tenNguoiDuyetVuot
                  ? `${selectedIssueVoucher.tenNguoiDuyetVuot} (${
                      selectedIssueVoucher.thoiDiemDuyetVuot
                        ? dayjs(selectedIssueVoucher.thoiDiemDuyetVuot).format(
                            'DD/MM/YYYY HH:mm'
                          )
                        : ''
                    })`
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Trưởng BP xác nhận xuất">
                {selectedIssueVoucher.tenNguoiXacNhanXuat
                  ? `${selectedIssueVoucher.tenNguoiXacNhanXuat} (${
                      selectedIssueVoucher.thoiDiemXacNhan
                        ? dayjs(selectedIssueVoucher.thoiDiemXacNhan).format(
                            'DD/MM/YYYY HH:mm'
                          )
                        : ''
                    })`
                  : 'Chưa chốt trừ tồn'}
              </Descriptions.Item>
              <Descriptions.Item label="Ghi chú phiếu">
                {selectedIssueVoucher.ghiChu || '—'}
              </Descriptions.Item>
            </Descriptions>

            <Table<ChiTietPhieuXuatDto>
              size="small"
              rowKey="chiTietId"
              pagination={false}
              dataSource={selectedIssueVoucher.chiTiet}
              columns={[
                {
                  title: 'Mã PT',
                  dataIndex: 'phuTungId',
                  width: 115,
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
                  width: 70,
                  align: 'center',
                },
                {
                  title: 'SL Dự trù',
                  dataIndex: 'soLuongDuTru',
                  width: 105,
                  align: 'right',
                  render: (val: number) => <Text strong>{val.toLocaleString('vi-VN')}</Text>,
                },
                {
                  title: 'SL Thực dùng',
                  dataIndex: 'soLuongThucDung',
                  width: 115,
                  align: 'right',
                  render: (val?: number | null) =>
                    val !== null && val !== undefined ? (
                      <Text strong style={{ color: '#008080' }}>
                        {val.toLocaleString('vi-VN')}
                      </Text>
                    ) : (
                      <Text type="secondary">Chưa nhập</Text>
                    ),
                },
                {
                  title: 'Chênh lệch',
                  key: 'chenhLech',
                  width: 130,
                  align: 'right',
                  render: (_: any, ct: ChiTietPhieuXuatDto) => {
                    if (
                      ct.soLuongThucDung === null ||
                      ct.soLuongThucDung === undefined
                    )
                      return '—';
                    const diff = ct.soLuongThucDung - ct.soLuongDuTru;
                    return (
                      <Tag
                        color={
                          diff > 0 ? 'volcano' : diff < 0 ? 'cyan' : 'green'
                        }
                        style={{ fontWeight: 600, margin: 0 }}
                      >
                        {diff > 0
                          ? `+${diff.toLocaleString('vi-VN')} (Vượt)`
                          : diff === 0
                            ? '0 (Khớp)'
                            : `${diff.toLocaleString('vi-VN')} (Tiết kiệm)`}
                      </Tag>
                    );
                  },
                },
                {
                  title: 'Tồn hiện có',
                  dataIndex: 'tonKhoHienCo',
                  width: 105,
                  align: 'right',
                  render: (val: number) => val.toLocaleString('vi-VN'),
                },
                {
                  title: 'Giải trình chênh lệch',
                  dataIndex: 'ghiChuGiaiTrinh',
                  render: (g?: string | null) => g || '—',
                },
              ]}
            />
          </div>
        )}
      </Modal>

      {/* ==========================================================================
          MODAL 4: KHAI BÁO SỐ LƯỢNG PHỤ TÙNG THỰC TẾ SỬ DỤNG (4.4.4 / 5.2.1)
          ========================================================================== */}
      <Modal
        title={`Khai báo số lượng phụ tùng thực tế sử dụng: ${
          declareTarget?.phieuXuatId || ''
        }`}
        open={declareModalOpen}
        onCancel={() => setDeclareModalOpen(false)}
        onOk={handleSubmitDeclareUsage}
        confirmLoading={declareSubmitting}
        width={780}
        okText="Lưu khai báo thực dùng"
        cancelText="Hủy"
        okButtonProps={{
          style: { backgroundColor: '#008080', borderColor: '#008080' },
        }}
      >
        {declareTarget && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Alert
              type="info"
              showIcon
              message="Bước khai báo thực dùng chưa trừ tồn kho vật lý. Nếu có phụ tùng dùng vượt số lượng dự trù, hệ thống bắt buộc nhập lý do giải trình và tự động chuyển sang trạng thái Chờ duyệt vượt dự trù."
            />

            <Table<ChiTietPhieuXuatDto>
              size="small"
              rowKey="phuTungId"
              pagination={false}
              dataSource={declareTarget.chiTiet}
              columns={[
                {
                  title: 'Phụ tùng',
                  key: 'phuTung',
                  render: (_: any, ct: ChiTietPhieuXuatDto) => (
                    <div>
                      <Text strong>{ct.tenPhuTung}</Text>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        {ct.phuTungId} ({ct.donViTinh}) • Tồn hiện có:{' '}
                        {ct.tonKhoHienCo.toLocaleString('vi-VN')}
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'SL Dự trù',
                  dataIndex: 'soLuongDuTru',
                  width: 100,
                  align: 'right',
                  render: (val: number) => <Tag color="blue">{val.toLocaleString('vi-VN')}</Tag>,
                },
                {
                  title: 'SL Thực dùng',
                  key: 'thucDung',
                  width: 140,
                  render: (_: any, ct: ChiTietPhieuXuatDto) => (
                    <InputNumber
                      min={0}
                      step={1}
                      style={{ width: '100%' }}
                      value={declareQuantities[ct.phuTungId] ?? ct.soLuongDuTru}
                      onChange={(val) =>
                        setDeclareQuantities((prev) => ({
                          ...prev,
                          [ct.phuTungId]: Number(val ?? 0),
                        }))
                      }
                    />
                  ),
                },
                {
                  title: 'Giải trình (Bắt buộc nếu Thực dùng > Dự trù)',
                  key: 'giaiTrinh',
                  render: (_: any, ct: ChiTietPhieuXuatDto) => {
                    const actual =
                      declareQuantities[ct.phuTungId] ?? ct.soLuongDuTru;
                    const isOver = actual > ct.soLuongDuTru;
                    return (
                      <Input
                        status={
                          isOver && !declareNotes[ct.phuTungId]?.trim()
                            ? 'error'
                            : undefined
                        }
                        placeholder={
                          isOver
                            ? 'Bắt buộc giải trình lý do vượt dự trù...'
                            : 'Ghi chú (nếu có)...'
                        }
                        value={declareNotes[ct.phuTungId] || ''}
                        onChange={(e) =>
                          setDeclareNotes((prev) => ({
                            ...prev,
                            [ct.phuTungId]: e.target.value,
                          }))
                        }
                      />
                    );
                  },
                },
              ]}
            />
          </div>
        )}
      </Modal>

      {/* ==========================================================================
          MODAL 5: PHÊ DUYỆT HOẶC TỪ CHỐI VƯỢT MỨC DỰ TRÙ (5.2.1)
          ========================================================================== */}
      <Modal
        title={
          overdraftApprove
            ? `Phê duyệt vượt mức dự trù: ${overdraftTarget?.phieuXuatId || ''}`
            : `Từ chối vượt mức dự trù: ${overdraftTarget?.phieuXuatId || ''}`
        }
        open={overdraftModalOpen}
        onCancel={() => setOverdraftModalOpen(false)}
        onOk={handleSubmitOverdraftDecision}
        confirmLoading={overdraftSubmitting}
        okText={
          overdraftApprove
            ? 'Xác nhận phê duyệt vượt dự trù'
            : 'Từ chối & Yêu cầu KTV khai báo lại'
        }
        okButtonProps={{
          danger: !overdraftApprove,
          style: overdraftApprove
            ? { backgroundColor: '#008080', borderColor: '#008080' }
            : undefined,
        }}
        cancelText="Đóng"
      >
        {overdraftTarget && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Alert
              type={overdraftApprove ? 'warning' : 'error'}
              showIcon
              message={
                overdraftApprove
                  ? 'Sau khi duyệt vượt dự trù, phiếu sẽ chuyển sang trạng thái Đã khai báo thực dùng để Trưởng BP bảo trì xác nhận xuất kho và trừ tồn vật lý.'
                  : 'Khi từ chối duyệt vượt, phiếu sẽ quay về trạng thái Đang dự trù để Kỹ thuật viên kiểm đếm và khai báo lại số lượng thực tế.'
              }
            />

            <div
              style={{
                background: '#f8fafc',
                padding: 12,
                borderRadius: 8,
                border: '1px solid #e2e8f0',
              }}
            >
              {overdraftTarget.chiTiet
                .filter((c) => (c.soLuongThucDung || 0) > c.soLuongDuTru)
                .map((c) => (
                  <div key={c.chiTietId} style={{ marginBottom: 6 }}>
                    <Text strong>{c.tenPhuTung}</Text>: Dự trù{' '}
                    <Tag color="blue">{c.soLuongDuTru.toLocaleString('vi-VN')}</Tag> → Thực dùng{' '}
                    <Tag color="volcano">{(c.soLuongThucDung || 0).toLocaleString('vi-VN')}</Tag> (Vượt{' '}
                    <Text type="danger" strong>
                      +{((c.soLuongThucDung || 0) - c.soLuongDuTru).toLocaleString('vi-VN')} {c.donViTinh}
                    </Text>{' '}
                    | Tồn hiện có: {c.tonKhoHienCo.toLocaleString('vi-VN')})
                    <div style={{ fontSize: 12, color: '#d46b08' }}>
                      Giải trình của KTV: {c.ghiChuGiaiTrinh || '—'}
                    </div>
                  </div>
                ))}
            </div>

            <div>
              <Text strong>
                {overdraftApprove
                  ? 'Ý kiến phê duyệt (tùy chọn):'
                  : 'Lý do từ chối duyệt vượt (Bắt buộc):'}
              </Text>
              <Input.TextArea
                rows={3}
                maxLength={255}
                showCount
                status={overdraftValidationError ? 'error' : undefined}
                style={{ marginTop: 6 }}
                placeholder={
                  overdraftApprove
                    ? 'Nhập ghi chú xác nhận duyệt vượt...'
                    : 'Nhập lý do yêu cầu KTV kiểm tra lại số lượng thực tế...'
                }
                value={overdraftNote}
                onChange={(e) => {
                  setOverdraftNote(e.target.value);
                  if (overdraftValidationError && e.target.value.trim()) {
                    setOverdraftValidationError('');
                  }
                }}
              />
              {overdraftValidationError && (
                <div style={{ fontSize: 12, color: '#ff4d4f', marginTop: 4 }}>
                  {overdraftValidationError}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
