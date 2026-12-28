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
  Checkbox,
  Alert,
  Segmented,
  Tooltip,
  Popconfirm,
  Switch,
  Divider,
  Descriptions,
  Badge,
  message,
} from 'antd';
import {
  ApartmentOutlined,
  TeamOutlined,
  AppstoreOutlined,
  ProfileOutlined,
  InboxOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  SearchOutlined,
  ToolOutlined,
  LockOutlined,
  CopyOutlined,
  StopOutlined,
  EyeOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  UserDeleteOutlined,
  BranchesOutlined,
  UnorderedListOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { catalogApi } from '../../api/catalogApi';
import { knowledgeApi } from '../../api/knowledgeApi';
import { FaultCodeDetailModal, FaultCodeFormModal } from '../../components/FaultCodeModals';
import { useAuthStore } from '../../store/authStore';
import {
  FaultCodeDetailDto,
  isSystemFallbackFaultCode,
  NguonGocMaLoiLabelMap,
  PhanHeKyThuatLabelMap,
  TrangThaiDuyetMaLoiMetaMap,
} from '../../types/knowledge';
import {
  CaLamViecLabelMap,
  KieuKetQuaLabelMap,
  LoaiDonViColorMap,
  LoaiDonViLabelMap,
  LoaiPhuTungMetaMap,
  MaQuyen,
  TrangThaiHieuLucMetaMap,
  TrangThaiNhanVienMetaMap,
  TrangThaiSanSangMetaMap,
  getCaLamViecLabel,
  getKieuKetQuaLabel,
  getLoaiDonViLabel,
  getLoaiPhuTungMeta,
} from '../../types/common';
import {
  ChuyenMonKtvDto,
  DonViDto,
  HangMucChecklistReq,
  MauChecklistDto,
  MucUuTienDto,
  NhanVienCatalogDto,
  NhomThietBiDto,
  PhuTungDto,
} from '../../types/catalog';

const { Title, Text, Paragraph } = Typography;

function normalizeDonViTree(nodes: DonViDto[]): DonViDto[] {
  return nodes.map((n) => ({
    ...n,
    donViCon:
      n.donViCon && n.donViCon.length > 0 ? normalizeDonViTree(n.donViCon) : undefined,
  }));
}

function formatDurationMinutes(minutes: number): string {
  const formattedMins = minutes.toLocaleString('vi-VN');
  if (minutes < 60) return `${formattedMins} phút`;
  const hours = minutes / 60;
  if (Number.isInteger(hours)) {
    return `${formattedMins} phút (${hours.toLocaleString('vi-VN')} giờ)`;
  }
  return `${formattedMins} phút (${hours.toFixed(1)} giờ)`;
}

export const CatalogView: React.FC = () => {
  const { hasPermission } = useAuthStore();

  // Quyền thao tác trên từng nhóm danh mục theo đúng mã quyền chuẩn
  const canEditDonVi = hasPermission(
    MaQuyen.SYSTEM_CONFIG,
    MaQuyen.DEVICE_MANAGE
  );
  const canEditDonViApi = canEditDonVi;
  const canEditNhanVien = hasPermission(MaQuyen.USER_MANAGE);
  const canEditKtvSkill = hasPermission(
    MaQuyen.USER_MANAGE,
    MaQuyen.WO_CREATE_DISPATCH
  );
  const canEditNhomThietBi = hasPermission(
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.SYSTEM_CONFIG
  );
  const canEditMaLoi = hasPermission(
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.REQUEST_APPROVE
  );
  const canEditSla = hasPermission(
    MaQuyen.SYSTEM_CONFIG,
    MaQuyen.REQUEST_APPROVE
  );
  const canManageChecklist = hasPermission(MaQuyen.CHECKLIST_MANAGE);

  const canViewDonViTab = hasPermission(
    MaQuyen.SYSTEM_CONFIG,
    MaQuyen.USER_MANAGE,
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.KPI_MONITOR
  );
  const canViewNhanSuTab = hasPermission(
    MaQuyen.USER_MANAGE,
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.KPI_MONITOR
  );
  const canViewTechCatalogTab = hasPermission(
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.REQUEST_APPROVE,
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.CHECKLIST_MANAGE,
    MaQuyen.WO_EXECUTE,
    MaQuyen.CHECKLIST_RECORD,
    MaQuyen.INCIDENT_REPORT_CREATE,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.KPI_MONITOR
  );
  const canViewChecklistTab = hasPermission(
    MaQuyen.CHECKLIST_MANAGE,
    MaQuyen.CHECKLIST_RECORD,
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.WO_EXECUTE,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.KPI_MONITOR,
    MaQuyen.DEVICE_MANAGE
  );
  const canManagePhuTung = hasPermission(MaQuyen.STOCK_PROPOSAL_CREATE);
  const canViewPhuTungTab = hasPermission(
    MaQuyen.STOCK_PROPOSAL_CREATE,
    MaQuyen.STOCK_ADJUST_APPROVE,
    MaQuyen.MATERIAL_DECLARE,
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.WO_EXECUTE,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.KPI_MONITOR,
    MaQuyen.DEVICE_MANAGE
  );

  const defaultCatalogTab = canViewDonViTab
    ? 'donvi'
    : canViewNhanSuTab
      ? 'nhansu'
      : canViewTechCatalogTab
        ? 'thietbi_suco'
        : canViewChecklistTab
          ? 'checklist'
          : 'phutung';
  const [activeTab, setActiveTab] = useState<string>(defaultCatalogTab);

  // ============================================================================
  // 1. STATE PHÂN XƯỞNG & BỘ PHẬN
  // ============================================================================
  const [donViFlat, setDonViFlat] = useState<DonViDto[]>([]);
  const [donViTree, setDonViTree] = useState<DonViDto[]>([]);
  const [donViLoading, setDonViLoading] = useState<boolean>(false);
  const [donViViewMode, setDonViViewMode] = useState<'tree' | 'flat'>('tree');
  const [donViKeyword, setDonViKeyword] = useState<string>('');
  const [donViLoaiFilter, setDonViLoaiFilter] = useState<string | undefined>(undefined);

  const [donViModalOpen, setDonViModalOpen] = useState<boolean>(false);
  const [editingDonVi, setEditingDonVi] = useState<DonViDto | null>(null);
  const [donViSubmitting, setDonViSubmitting] = useState<boolean>(false);
  const [donViForm] = Form.useForm();

  // ============================================================================
  // 2. STATE HỒ SƠ NHÂN VIÊN & NĂNG LỰC KỸ THUẬT VIÊN
  // ============================================================================
  const [nhanViens, setNhanViens] = useState<NhanVienCatalogDto[]>([]);
  const [ktvProfiles, setKtvProfiles] = useState<ChuyenMonKtvDto[]>([]);
  const [nhanVienLoading, setNhanVienLoading] = useState<boolean>(false);
  const [nvKeyword, setNvKeyword] = useState<string>('');
  const [nvDonViFilter, setNvDonViFilter] = useState<string | undefined>(undefined);
  const [nvChucDanhFilter, setNvChucDanhFilter] = useState<string | undefined>(
    undefined
  );
  const [nvTrangThaiFilter, setNvTrangThaiFilter] = useState<string | undefined>(undefined);
  const [nvOnlyKtv, setNvOnlyKtv] = useState<boolean>(false);

  const [nvModalOpen, setNvModalOpen] = useState<boolean>(false);
  const [editingNv, setEditingNv] = useState<NhanVienCatalogDto | null>(null);
  const [nvSubmitting, setNvSubmitting] = useState<boolean>(false);
  const [nvForm] = Form.useForm();

  // Modal Gán nhóm thiết bị thành thạo cho KTV (<= 3 nhóm)
  const [skillModalOpen, setSkillModalOpen] = useState<boolean>(false);
  const [skillTargetNv, setSkillTargetNv] = useState<NhanVienCatalogDto | null>(null);
  const [selectedSkillGroupIds, setSelectedSkillGroupIds] = useState<string[]>([]);
  const [skillNotesMap, setSkillNotesMap] = useState<Record<string, string>>({});
  const [skillSubmitting, setSkillSubmitting] = useState<boolean>(false);

  // ============================================================================
  // 3. STATE NHÓM THIẾT BỊ, MÃ LỖI SỰ CỐ & CẤU HÌNH MỨC ƯU TIÊN SLA
  // ============================================================================
  const [nhomThietBis, setNhomThietBis] = useState<NhomThietBiDto[]>([]);
  const [maLois, setMaLois] = useState<FaultCodeDetailDto[]>([]);
  const [mucUuTiens, setMucUuTiens] = useState<MucUuTienDto[]>([]);
  const [techCatalogLoading, setTechCatalogLoading] = useState<boolean>(false);
  const [nhomKeyword, setNhomKeyword] = useState<string>('');
  const [nhomTypeFilter, setNhomTypeFilter] = useState<string>('all');
  const [maLoiKeyword, setMaLoiKeyword] = useState<string>('');
  const [maLoiStatusFilter, setMaLoiStatusFilter] = useState<string | undefined>(undefined);

  // Modal Nhóm thiết bị
  const [nhomModalOpen, setNhomModalOpen] = useState<boolean>(false);
  const [editingNhom, setEditingNhom] = useState<NhomThietBiDto | null>(null);
  const [nhomSubmitting, setNhomSubmitting] = useState<boolean>(false);
  const [nhomForm] = Form.useForm();

  // Modal Mã lỗi sự cố chuẩn 3NF (dùng chung backend KnowledgeBaseService)
  const [faultModalState, setFaultModalState] = useState<{
    open: boolean;
    mode: 'create_approved' | 'edit_approve';
    target: FaultCodeDetailDto | null;
  }>({ open: false, mode: 'create_approved', target: null });
  const [faultDetailTarget, setFaultDetailTarget] = useState<FaultCodeDetailDto | null>(null);

  // Modal Cấu hình mức ưu tiên & SLA
  const [slaModalOpen, setSlaModalOpen] = useState<boolean>(false);
  const [editingSla, setEditingSla] = useState<MucUuTienDto | null>(null);
  const [slaSubmitting, setSlaSubmitting] = useState<boolean>(false);
  const [slaForm] = Form.useForm();

  // ============================================================================
  // 4. STATE MẪU CHECKLIST BẢO TRÌ & HẠNG MỤC KIỂM TRA [MIN, MAX]
  // ============================================================================
  const [checklists, setChecklists] = useState<MauChecklistDto[]>([]);
  const [checklistLoading, setChecklistLoading] = useState<boolean>(false);
  const [ckNhomFilter, setCkNhomFilter] = useState<string | undefined>(undefined);
  const [ckStatusFilter, setCkStatusFilter] = useState<string | undefined>(undefined);
  const [ckKeyword, setCkKeyword] = useState<string>('');

  // Modal Xem chi tiết mẫu Checklist
  const [ckDetailModalOpen, setCkDetailModalOpen] = useState<boolean>(false);
  const [selectedChecklist, setSelectedChecklist] = useState<MauChecklistDto | null>(null);

  // Modal Tạo mới / Chỉnh sửa mẫu Checklist & hạng mục [Min, Max]
  const [ckEditorOpen, setCkEditorOpen] = useState<boolean>(false);
  const [editingChecklist, setEditingChecklist] = useState<MauChecklistDto | null>(null);
  const [ckItems, setCkItems] = useState<HangMucChecklistReq[]>([]);
  const [ckSubmitting, setCkSubmitting] = useState<boolean>(false);
  const [ckForm] = Form.useForm();

  // ============================================================================
  // 5. STATE DANH MỤC PHỤ TÙNG & MỨC TỒN TỐI THIỂU
  // ============================================================================
  const [phuTungs, setPhuTungs] = useState<PhuTungDto[]>([]);
  const [phuTungLoading, setPhuTungLoading] = useState<boolean>(false);
  const [ptKeyword, setPtKeyword] = useState<string>('');
  const [ptLoaiFilter, setPtLoaiFilter] = useState<string | undefined>(undefined);
  const [ptOnlyLowStock, setPtOnlyLowStock] = useState<boolean>(false);
  const [ptOnlySafeStock, setPtOnlySafeStock] = useState<boolean>(false);

  const [ptModalOpen, setPtModalOpen] = useState<boolean>(false);
  const [editingPt, setEditingPt] = useState<PhuTungDto | null>(null);
  const [ptSubmitting, setPtSubmitting] = useState<boolean>(false);
  const [ptForm] = Form.useForm();

  // ============================================================================
  // DATA LOADERS
  // ============================================================================

  const loadDonViData = async () => {
    setDonViLoading(true);
    try {
      const [flatRes, treeRes, nvRes] = await Promise.all([
        catalogApi.getDonVis(),
        catalogApi.getDonViTree(),
        nhanViens.length === 0 ? catalogApi.getNhanViens() : Promise.resolve(null),
      ]);
      if (flatRes.success && flatRes.data) setDonViFlat(flatRes.data);
      if (treeRes.success && treeRes.data) {
        setDonViTree(normalizeDonViTree(treeRes.data));
      }
      if (nvRes && nvRes.success && nvRes.data) setNhanViens(nvRes.data);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh mục đơn vị.');
    } finally {
      setDonViLoading(false);
    }
  };

  const loadNhanSuData = async () => {
    setNhanVienLoading(true);
    try {
      const [nvRes, ktvRes, dvRes, nhomRes] = await Promise.all([
        catalogApi.getNhanViens(),
        catalogApi.getHoSoKtv(),
        donViFlat.length === 0 ? catalogApi.getDonVis() : Promise.resolve(null),
        nhomThietBis.length === 0 ? catalogApi.getNhomThietBis() : Promise.resolve(null),
      ]);
      if (nvRes.success && nvRes.data) setNhanViens(nvRes.data);
      if (ktvRes.success && ktvRes.data) setKtvProfiles(ktvRes.data);
      if (dvRes && dvRes.success && dvRes.data) setDonViFlat(dvRes.data);
      if (nhomRes && nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh mục nhân sự.');
    } finally {
      setNhanVienLoading(false);
    }
  };

  const loadTechCatalogData = async () => {
    setTechCatalogLoading(true);
    try {
      const [nhomRes, mlRes, slaRes] = await Promise.all([
        catalogApi.getNhomThietBis(),
        knowledgeApi.searchFaultCodes({}),
        catalogApi.getMucUuTiens(),
      ]);
      if (nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
      if (mlRes.success && mlRes.data) setMaLois(mlRes.data);
      if (slaRes.success && slaRes.data) setMucUuTiens(slaRes.data);
    } catch (err: any) {
      message.error(
        err.response?.data?.message || 'Không thể tải danh mục nhóm thiết bị, mã lỗi & SLA.'
      );
    } finally {
      setTechCatalogLoading(false);
    }
  };

  const loadChecklistData = async () => {
    setChecklistLoading(true);
    try {
      const [ckRes, nhomRes] = await Promise.all([
        catalogApi.getMauChecklists(),
        nhomThietBis.length === 0 ? catalogApi.getNhomThietBis() : Promise.resolve(null),
      ]);
      if (ckRes.success && ckRes.data) setChecklists(ckRes.data);
      if (nhomRes && nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh mục mẫu checklist.');
    } finally {
      setChecklistLoading(false);
    }
  };

  const loadPhuTungData = async () => {
    setPhuTungLoading(true);
    try {
      const res = await catalogApi.getPhuTungs();
      if (res.success && res.data) setPhuTungs(res.data);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh mục phụ tùng.');
    } finally {
      setPhuTungLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'donvi') loadDonViData();
    else if (activeTab === 'nhansu') loadNhanSuData();
    else if (activeTab === 'thietbi_suco') loadTechCatalogData();
    else if (activeTab === 'checklist') loadChecklistData();
    else if (activeTab === 'phutung') loadPhuTungData();
  }, [activeTab]);

  // ============================================================================
  // NGHIỆP VỤ 1: PHÂN XƯỞNG & BỘ PHẬN
  // ============================================================================
  const filteredDonViFlat = useMemo(() => {
    const kw = donViKeyword.trim().toLowerCase();
    return donViFlat.filter((d) => {
      if (donViLoaiFilter && d.loaiDonVi !== donViLoaiFilter) return false;
      if (!kw) return true;
      return (
        d.donViId.toLowerCase().includes(kw) ||
        d.tenDonVi.toLowerCase().includes(kw) ||
        (d.tenNguoiPhuTrach && d.tenNguoiPhuTrach.toLowerCase().includes(kw)) ||
        (d.moTa && d.moTa.toLowerCase().includes(kw))
      );
    });
  }, [donViFlat, donViKeyword, donViLoaiFilter]);

  const donViStats = useMemo(() => {
    return {
      total: donViFlat.length,
      phanXuong: donViFlat.filter((d) => d.loaiDonVi === 'PhanXuong').length,
      dayChuyen: donViFlat.filter((d) => d.loaiDonVi === 'DayChuyen').length,
      boPhan: donViFlat.filter((d) => d.loaiDonVi === 'BoPhanQuanLy').length,
    };
  }, [donViFlat]);

  const handleOpenDonViModal = (item?: DonViDto | null, defaultParentId?: string) => {
    setEditingDonVi(item || null);
    donViForm.resetFields();
    if (item) {
      donViForm.setFieldsValue({
        donViId: item.donViId,
        tenDonVi: item.tenDonVi,
        loaiDonVi: item.loaiDonVi,
        donViChaId: item.donViChaId || undefined,
        nguoiPhuTrachId: item.nguoiPhuTrachId || undefined,
        moTa: item.moTa || '',
      });
    } else {
      donViForm.setFieldsValue({
        loaiDonVi: defaultParentId ? 'DayChuyen' : 'PhanXuong',
        donViChaId: defaultParentId || undefined,
      });
    }
    setDonViModalOpen(true);
  };

  const handleSaveDonVi = async (values: {
    donViId: string;
    tenDonVi: string;
    loaiDonVi: string;
    donViChaId?: string;
    nguoiPhuTrachId?: string;
    moTa?: string;
  }) => {
    setDonViSubmitting(true);
    try {
      const payload = {
        donViId: values.donViId.trim(),
        tenDonVi: values.tenDonVi.trim(),
        loaiDonVi: values.loaiDonVi,
        donViChaId: values.donViChaId || null,
        nguoiPhuTrachId: values.nguoiPhuTrachId || null,
        moTa: values.moTa?.trim() || null,
      };
      const res = editingDonVi
        ? await catalogApi.updateDonVi(editingDonVi.donViId, payload)
        : await catalogApi.createDonVi(payload);
      if (res.success) {
        message.success(
          res.message ||
            (editingDonVi ? 'Cập nhật đơn vị thành công.' : 'Thêm đơn vị mới thành công.')
        );
        setDonViModalOpen(false);
        loadDonViData();
      } else {
        message.error(res.message || 'Không thể lưu đơn vị.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu thông tin đơn vị.');
    } finally {
      setDonViSubmitting(false);
    }
  };

  const handleDeleteDonVi = async (donViId: string) => {
    try {
      const res = await catalogApi.deleteDonVi(donViId);
      if (res.success) {
        message.success(res.message || 'Đã xóa đơn vị.');
        loadDonViData();
      } else {
        message.error(res.message || 'Không thể xóa đơn vị.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa đơn vị đang có ràng buộc.');
    }
  };

  // ============================================================================
  // NGHIỆP VỤ 2: HỒ SƠ NHÂN VIÊN & NĂNG LỰC KỸ THUẬT VIÊN
  // ============================================================================
  const ktvSkillMap = useMemo(() => {
    return new Map<string, ChuyenMonKtvDto>(ktvProfiles.map((k) => [k.nhanVienId, k]));
  }, [ktvProfiles]);

  const isMaintenanceKtv = (n: NhanVienCatalogDto): boolean => {
    if (typeof n.laKyThuatVien === 'boolean') return n.laKyThuatVien;
    if (n.vaiTroId !== undefined && n.vaiTroId !== null) return n.vaiTroId === 4;
    if ((ktvSkillMap.get(n.nhanVienId)?.nhomThietBi?.length || 0) > 0) return true;
    const cv = (n.chucVu || '').trim().toLowerCase();
    return (
      cv.startsWith('ktv ') ||
      cv === 'ktv' ||
      cv.includes('kỹ thuật viên bảo trì')
    );
  };

  const getChucDanhCategory = (n: NhanVienCatalogDto): string => {
    if (isMaintenanceKtv(n)) return 'KTV_BAOTRI';
    const cv = (n.chucVu || '').trim().toLowerCase();
    if (cv.includes('trưởng bp') || cv.includes('trưởng bộ phận')) return 'TRUONG_BP';
    if (cv.includes('thủ kho') || cv.includes('kho')) return 'THU_KHO';
    if (cv.includes('giám đốc') || cv.includes('quản lý nhà máy')) return 'GIAM_DOC';
    if (cv.includes('quản trị') || cv.includes('admin') || cv.includes('it'))
      return 'QUAN_TRI_IT';
    if (
      cv.includes('vận hành') ||
      cv.includes('công nhân') ||
      cv.includes('tổ trưởng')
    )
      return 'VAN_HANH';
    return 'KHAC';
  };

  const filteredNhanViens = useMemo(() => {
    const norm = (s?: string | null) =>
      (s || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');
    const tokens = norm(nvKeyword).split(/\s+/).filter(Boolean);

    return nhanViens.filter((n) => {
      if (nvDonViFilter && n.donViId !== nvDonViFilter) return false;
      if (nvTrangThaiFilter && n.trangThai !== nvTrangThaiFilter) return false;
      if (nvOnlyKtv && !isMaintenanceKtv(n)) return false;
      if (nvChucDanhFilter && getChucDanhCategory(n) !== nvChucDanhFilter)
        return false;
      if (tokens.length === 0) return true;
      const fields = [
        n.nhanVienId,
        n.hoTen,
        n.email,
        n.soDienThoai,
        n.chucVu,
        n.chuyenNganh,
        n.tenDonVi,
      ].map(norm);
      return tokens.every((tk) => fields.some((f) => f.includes(tk)));
    });
  }, [
    nhanViens,
    nvKeyword,
    nvDonViFilter,
    nvChucDanhFilter,
    nvTrangThaiFilter,
    nvOnlyKtv,
    ktvSkillMap,
  ]);

  const nhanSuStats = useMemo(() => {
    return {
      total: nhanViens.length,
      active: nhanViens.filter((n) => n.trangThai === 'DangLamViec').length,
      resigned: nhanViens.filter((n) => n.trangThai === 'DaNghiViec').length,
      ktvCount: nhanViens.filter(
        (n) => n.trangThai === 'DangLamViec' && isMaintenanceKtv(n)
      ).length,
    };
  }, [nhanViens, ktvSkillMap]);

  const handleOpenNvModal = (item?: NhanVienCatalogDto | null) => {
    setEditingNv(item || null);
    nvForm.resetFields();
    if (item) {
      nvForm.setFieldsValue({
        nhanVienId: item.nhanVienId,
        hoTen: item.hoTen,
        soDienThoai: item.soDienThoai,
        email: item.email,
        donViId: item.donViId,
        chucVu: item.chucVu,
        chuyenNganh: item.chuyenNganh || '',
        bacTho: item.bacTho || '',
        caLamViec: item.caLamViec || undefined,
        trangThaiSanSang: item.trangThaiSanSang || undefined,
        trangThai: item.trangThai,
      });
    } else {
      nvForm.setFieldsValue({
        donViId: donViFlat[0]?.donViId,
        caLamViec: 'Ca 1',
        trangThaiSanSang: 'SanSang',
        trangThai: 'DangLamViec',
      });
    }
    setNvModalOpen(true);
  };

  const handleSaveNhanVien = async (values: any) => {
    setNvSubmitting(true);
    try {
      const payload = {
        nhanVienId: values.nhanVienId.trim(),
        hoTen: values.hoTen.trim(),
        soDienThoai: values.soDienThoai.trim(),
        email: values.email.trim(),
        donViId: values.donViId,
        chucVu: values.chucVu.trim(),
        chuyenNganh: values.chuyenNganh?.trim() || null,
        bacTho: values.bacTho?.trim() || null,
        caLamViec: values.caLamViec || null,
        trangThaiSanSang: values.trangThaiSanSang || null,
        trangThai: values.trangThai || 'DangLamViec',
      };
      const res = editingNv
        ? await catalogApi.updateNhanVien(editingNv.nhanVienId, payload)
        : await catalogApi.createNhanVien(payload);
      if (res.success) {
        message.success(
          res.message ||
            (editingNv
              ? 'Cập nhật hồ sơ nhân viên thành công.'
              : 'Thêm hồ sơ nhân viên thành công.')
        );
        setNvModalOpen(false);
        loadNhanSuData();
      } else {
        message.error(res.message || 'Không thể lưu hồ sơ nhân viên.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu hồ sơ nhân viên.');
    } finally {
      setNvSubmitting(false);
    }
  };

  const handleChuyenNghiViec = async (nv: NhanVienCatalogDto) => {
    try {
      const res = await catalogApi.ngungCongTacNhanVien(nv.nhanVienId);
      if (res.success) {
        message.success(
          res.message || `Đã chuyển trạng thái nhân viên ${nv.hoTen} sang Đã nghỉ việc.`
        );
        loadNhanSuData();
      } else {
        message.error(res.message || 'Không thể chuyển trạng thái nghỉ việc.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi chuyển trạng thái nhân viên.');
    }
  };

  const handleOpenSkillModal = (nv: NhanVienCatalogDto) => {
    setSkillTargetNv(nv);
    const currentSkills = ktvSkillMap.get(nv.nhanVienId)?.nhomThietBi || [];
    setSelectedSkillGroupIds(currentSkills.map((s) => s.nhomThietBiId));
    const notes: Record<string, string> = {};
    currentSkills.forEach((s) => {
      if (s.ghiChu) notes[s.nhomThietBiId] = s.ghiChu;
    });
    setSkillNotesMap(notes);
    setSkillModalOpen(true);
  };

  const handleToggleSkillGroup = (nhomId: string, checked: boolean) => {
    if (checked) {
      if (selectedSkillGroupIds.length >= 3) {
        message.warning('Mỗi kỹ thuật viên chỉ được gán tối đa 3 nhóm thiết bị thành thạo.');
        return;
      }
      setSelectedSkillGroupIds((prev) => [...prev, nhomId]);
    } else {
      setSelectedSkillGroupIds((prev) => prev.filter((id) => id !== nhomId));
    }
  };

  const handleSaveKtvSkills = async () => {
    if (!skillTargetNv) return;
    if (selectedSkillGroupIds.length > 3) {
      message.error('Mỗi kỹ thuật viên chỉ được phụ trách tối đa 3 nhóm thiết bị.');
      return;
    }
    setSkillSubmitting(true);
    try {
      const res = await catalogApi.capNhatChuyenMonKtv(skillTargetNv.nhanVienId, {
        danhSachNhom: selectedSkillGroupIds.map((id) => ({
          nhomThietBiId: id,
          ghiChu: skillNotesMap[id]?.trim() || 'Thành thạo',
        })),
      });
      if (res.success) {
        message.success(
          res.message || `Đã cập nhật năng lực chuyên môn cho ${skillTargetNv.hoTen}.`
        );
        setSkillModalOpen(false);
        loadNhanSuData();
      } else {
        message.error(res.message || 'Không thể cập nhật năng lực kỹ thuật viên.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật năng lực KTV.');
    } finally {
      setSkillSubmitting(false);
    }
  };

  // ============================================================================
  // NGHIỆP VỤ 3: NHÓM THIẾT BỊ, MÃ LỖI SỰ CỐ & CẤU HÌNH MỨC ƯU TIÊN SLA
  // ============================================================================
  const filteredNhomThietBis = useMemo(() => {
    const kw = nhomKeyword.trim().toLowerCase();
    return nhomThietBis.filter((n) => {
      if (nhomTypeFilter === 'main' && n.laCumChiTiet) return false;
      if (nhomTypeFilter === 'sub' && !n.laCumChiTiet) return false;
      if (!kw) return true;
      return (
        n.nhomThietBiId.toLowerCase().includes(kw) ||
        n.tenNhom.toLowerCase().includes(kw) ||
        (n.moTa && n.moTa.toLowerCase().includes(kw))
      );
    });
  }, [nhomThietBis, nhomKeyword, nhomTypeFilter]);

  const filteredMaLois = useMemo(() => {
    const kw = maLoiKeyword.trim().toLowerCase();
    return maLois.filter((m) => {
      if (maLoiStatusFilter && m.trangThaiDuyet !== maLoiStatusFilter) return false;
      if (!kw) return true;
      return (
        m.maLoiId.toLowerCase().includes(kw) ||
        m.tenLoaiSuCo.toLowerCase().includes(kw) ||
        m.moTaDauHieu.toLowerCase().includes(kw) ||
        (m.huongDanXuLyNhanh && m.huongDanXuLyNhanh.toLowerCase().includes(kw))
      );
    });
  }, [maLois, maLoiKeyword, maLoiStatusFilter]);

  const handleOpenNhomModal = (item?: NhomThietBiDto | null) => {
    setEditingNhom(item || null);
    nhomForm.resetFields();
    if (item) {
      nhomForm.setFieldsValue({
        nhomThietBiId: item.nhomThietBiId,
        tenNhom: item.tenNhom,
        laCumChiTiet: item.laCumChiTiet,
        moTa: item.moTa || '',
      });
    } else {
      nhomForm.setFieldsValue({
        laCumChiTiet: false,
      });
    }
    setNhomModalOpen(true);
  };

  const handleSaveNhomThietBi = async (values: {
    nhomThietBiId: string;
    tenNhom: string;
    laCumChiTiet: boolean;
    moTa?: string;
  }) => {
    setNhomSubmitting(true);
    try {
      const payload: NhomThietBiDto = {
        nhomThietBiId: values.nhomThietBiId.trim(),
        tenNhom: values.tenNhom.trim(),
        laCumChiTiet: Boolean(values.laCumChiTiet),
        moTa: values.moTa?.trim() || null,
      };
      const res = editingNhom
        ? await catalogApi.updateNhomThietBi(editingNhom.nhomThietBiId, payload)
        : await catalogApi.createNhomThietBi(payload);
      if (res.success) {
        message.success(
          res.message ||
            (editingNhom
              ? 'Cập nhật nhóm thiết bị thành công.'
              : 'Thêm nhóm thiết bị thành công.')
        );
        setNhomModalOpen(false);
        loadTechCatalogData();
      } else {
        message.error(res.message || 'Không thể lưu nhóm thiết bị.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu nhóm thiết bị.');
    } finally {
      setNhomSubmitting(false);
    }
  };

  const handleDeleteNhomThietBi = async (id: string) => {
    try {
      const res = await catalogApi.deleteNhomThietBi(id);
      if (res.success) {
        message.success(res.message || 'Đã xóa nhóm thiết bị.');
        loadTechCatalogData();
      } else {
        message.error(res.message || 'Không thể xóa nhóm thiết bị.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa nhóm thiết bị đang sử dụng.');
    }
  };

  const handleToggleMaLoiStatus = async (item: FaultCodeDetailDto, activate: boolean) => {
    try {
      const res = await knowledgeApi.reviewFaultCode(item.maLoiId, {
        pheDuyet: activate,
        ghiChuDuyet: activate
          ? 'Áp dụng lại từ màn hình Quản lý danh mục.'
          : 'Ngừng áp dụng từ màn hình Quản lý danh mục.',
      });
      if (res.success) {
        message.success(
          res.message ||
            (activate
              ? `Đã áp dụng lại mã lỗi ${item.maLoiId}.`
              : `Đã chuyển mã lỗi ${item.maLoiId} sang Ngừng áp dụng.`)
        );
        loadTechCatalogData();
      } else {
        message.error(res.message || 'Không thể cập nhật trạng thái mã lỗi.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật trạng thái mã lỗi.');
    }
  };

  const handleOpenSlaModal = (item: MucUuTienDto) => {
    setEditingSla(item);
    slaForm.setFieldsValue({
      tenMucUuTien: item.tenMucUuTien,
      thuTuUuTien: item.thuTuUuTien,
      maMauHienThi: item.maMauHienThi,
      thoiHanPhanHoiPhut: item.thoiHanPhanHoiPhut,
    });
    setSlaModalOpen(true);
  };

  const handleSaveSla = async (values: {
    tenMucUuTien: string;
    thuTuUuTien: number;
    maMauHienThi: string;
    thoiHanPhanHoiPhut: number;
  }) => {
    if (!editingSla) return;
    setSlaSubmitting(true);
    try {
      const res = await catalogApi.updateMucUuTien(editingSla.mucUuTienId, {
        mucUuTienId: editingSla.mucUuTienId,
        tenMucUuTien: values.tenMucUuTien.trim(),
        thuTuUuTien: Number(values.thuTuUuTien),
        maMauHienThi: values.maMauHienThi.trim(),
        thoiHanPhanHoiPhut: Number(values.thoiHanPhanHoiPhut),
      });
      if (res.success) {
        message.success(res.message || 'Đã cập nhật cấu hình mức ưu tiên & SLA.');
        setSlaModalOpen(false);
        loadTechCatalogData();
      } else {
        message.error(res.message || 'Không thể cập nhật SLA.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu cấu hình SLA.');
    } finally {
      setSlaSubmitting(false);
    }
  };

  // ============================================================================
  // NGHIỆP VỤ 4: MẪU CHECKLIST BẢO TRÌ & HẠNG MỤC KIỂM TRA [MIN, MAX]
  // ============================================================================
  const filteredChecklists = useMemo(() => {
    const kw = ckKeyword.trim().toLowerCase();
    return checklists.filter((m) => {
      if (ckNhomFilter && m.nhomThietBiId !== ckNhomFilter) return false;
      if (ckStatusFilter && m.trangThaiHieuLuc !== ckStatusFilter) return false;
      if (!kw) return true;
      return (
        m.mauChecklistId.toLowerCase().includes(kw) ||
        m.tenMau.toLowerCase().includes(kw) ||
        m.tenNhomThietBi.toLowerCase().includes(kw)
      );
    });
  }, [checklists, ckNhomFilter, ckStatusFilter, ckKeyword]);

  const handleOpenChecklistDetail = (m: MauChecklistDto) => {
    setSelectedChecklist(m);
    setCkDetailModalOpen(true);
  };

  // Mở trình soạn thảo mẫu Checklist (Tạo mới, Sao chép tạo mẫu mới, hoặc Xem/Sửa mẫu hiện có)
  const handleOpenChecklistEditor = (
    existing?: MauChecklistDto | null,
    isClone = false
  ) => {
    setEditingChecklist(!isClone && existing ? existing : null);
    ckForm.resetFields();

    if (existing) {
      ckForm.setFieldsValue({
        mauChecklistId: isClone ? `${existing.mauChecklistId}-V2` : existing.mauChecklistId,
        tenMau: isClone ? `${existing.tenMau} (Phiên bản mới)` : existing.tenMau,
        nhomThietBiId: existing.nhomThietBiId,
        moTaTieuChuan: existing.moTaTieuChuan || '',
      });
      setCkItems(
        existing.hangMuc.map((h, index) => ({
          nhomBoPhan: h.nhomBoPhan,
          noiDungCongViec: h.noiDungCongViec,
          kieuKetQua: h.kieuKetQua,
          tieuChuanYeuCau: h.tieuChuanYeuCau,
          giaTriMin: h.giaTriMin ?? null,
          giaTriMax: h.giaTriMax ?? null,
          donViDo: h.donViDo ?? '',
          thuTuThucHien: h.thuTuThucHien || index + 1,
        }))
      );
    } else {
      ckForm.setFieldsValue({
        nhomThietBiId: nhomThietBis[0]?.nhomThietBiId,
      });
      setCkItems([
        {
          nhomBoPhan: '',
          noiDungCongViec: '',
          kieuKetQua: 'Dat_KhongDat',
          tieuChuanYeuCau: '',
          giaTriMin: null,
          giaTriMax: null,
          donViDo: '',
          thuTuThucHien: 1,
        },
      ]);
    }
    setCkEditorOpen(true);
  };

  // Nếu mẫu đang ở trạng thái Đang áp dụng hoặc đã khóa chỉnh sửa -> tự động khóa chỉnh sửa tiêu chuẩn & ngưỡng đo [Min, Max]
  const isCriteriaLockedInEditor = useMemo(() => {
    if (!editingChecklist) return false;
    return (
      editingChecklist.trangThaiHieuLuc === 'DangApDung' ||
      editingChecklist.daKhoaChinhSua
    );
  }, [editingChecklist]);

  const handleAddCkItemRow = () => {
    if (isCriteriaLockedInEditor) return;
    setCkItems((prev) => [
      ...prev,
      {
        nhomBoPhan: '',
        noiDungCongViec: '',
        kieuKetQua: 'Dat_KhongDat',
        tieuChuanYeuCau: '',
        giaTriMin: null,
        giaTriMax: null,
        donViDo: '',
        thuTuThucHien: prev.length + 1,
      },
    ]);
  };

  const handleRemoveCkItemRow = (idx: number) => {
    if (isCriteriaLockedInEditor) return;
    setCkItems((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((item, i) => ({ ...item, thuTuThucHien: i + 1 }))
    );
  };

  const handleUpdateCkItemField = (
    idx: number,
    field: keyof HangMucChecklistReq,
    value: any
  ) => {
    setCkItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveChecklist = async (values: {
    mauChecklistId: string;
    tenMau: string;
    nhomThietBiId: string;
    moTaTieuChuan?: string;
  }) => {
    if (ckItems.length === 0) {
      message.error('Mẫu checklist phải có ít nhất 1 hạng mục kiểm tra.');
      return;
    }

    for (let i = 0; i < ckItems.length; i++) {
      const h = ckItems[i];
      if (!h.nhomBoPhan.trim() || !h.noiDungCongViec.trim() || !h.tieuChuanYeuCau.trim()) {
        message.error(
          `Dòng hạng mục #${i + 1}: Vui lòng nhập đầy đủ Bộ phận, Nội dung kiểm tra và Tiêu chuẩn yêu cầu.`
        );
        return;
      }
      if (h.kieuKetQua === 'NhapSoDo') {
        if (
          (h.giaTriMin === null || h.giaTriMin === undefined) &&
          (h.giaTriMax === null || h.giaTriMax === undefined)
        ) {
          message.error(
            `Dòng hạng mục #${i + 1} (${h.noiDungCongViec}): Kiểu Nhập số đo bắt buộc phải có ít nhất ngưỡng Min hoặc ngưỡng Max.`
          );
          return;
        }
        if (
          h.giaTriMin !== null &&
          h.giaTriMin !== undefined &&
          h.giaTriMax !== null &&
          h.giaTriMax !== undefined &&
          Number(h.giaTriMin) > Number(h.giaTriMax)
        ) {
          message.error(
            `Dòng hạng mục #${i + 1} (${h.noiDungCongViec}): Ngưỡng Min không được lớn hơn ngưỡng Max.`
          );
          return;
        }
      }
    }

    setCkSubmitting(true);
    try {
      const payload = {
        mauChecklistId: values.mauChecklistId.trim(),
        tenMau: values.tenMau.trim(),
        nhomThietBiId: values.nhomThietBiId,
        moTaTieuChuan: values.moTaTieuChuan?.trim() || null,
        hangMuc: ckItems.map((h, idx) => ({
          nhomBoPhan: h.nhomBoPhan.trim(),
          noiDungCongViec: h.noiDungCongViec.trim(),
          kieuKetQua: h.kieuKetQua,
          tieuChuanYeuCau: h.tieuChuanYeuCau.trim(),
          giaTriMin:
            h.kieuKetQua === 'NhapSoDo' && h.giaTriMin !== null && h.giaTriMin !== undefined
              ? Number(h.giaTriMin)
              : null,
          giaTriMax:
            h.kieuKetQua === 'NhapSoDo' && h.giaTriMax !== null && h.giaTriMax !== undefined
              ? Number(h.giaTriMax)
              : null,
          donViDo:
            h.kieuKetQua === 'NhapSoDo' && h.donViDo?.trim() ? h.donViDo.trim() : null,
          thuTuThucHien: Number(h.thuTuThucHien) || idx + 1,
        })),
      };

      const res = editingChecklist
        ? await catalogApi.updateMauChecklist(editingChecklist.mauChecklistId, payload)
        : await catalogApi.createMauChecklist(payload);

      if (res.success) {
        message.success(
          res.message ||
            (editingChecklist
              ? 'Đã cập nhật mẫu checklist.'
              : 'Đã tạo mẫu checklist mới thành công.')
        );
        setCkEditorOpen(false);
        loadChecklistData();
      } else {
        message.error(res.message || 'Không thể lưu mẫu checklist.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu mẫu checklist.');
    } finally {
      setCkSubmitting(false);
    }
  };

  const handleNgungApDungChecklist = async (m: MauChecklistDto) => {
    try {
      const res = await catalogApi.ngungApDungMauChecklist(m.mauChecklistId);
      if (res.success) {
        if (res.warnings && res.warnings.length > 0) {
          message.warning(res.warnings.join(' | '));
        } else {
          message.success(`Đã chuyển mẫu ${m.tenMau} sang trạng thái Ngừng áp dụng.`);
        }
        loadChecklistData();
      } else {
        message.error(res.message || 'Không thể ngừng áp dụng mẫu checklist.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi ngừng áp dụng mẫu checklist.');
    }
  };

  const handleDeleteChecklist = async (id: string) => {
    try {
      const res = await catalogApi.deleteMauChecklist(id);
      if (res.success) {
        message.success(res.message || 'Đã xóa mẫu checklist.');
        loadChecklistData();
      } else {
        message.error(res.message || 'Không thể xóa mẫu checklist.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa mẫu checklist đã áp dụng.');
    }
  };

  // ============================================================================
  // NGHIỆP VỤ 5: DANH MỤC PHỤ TÙNG & MỨC TỒN TỐI THIỂU
  // ============================================================================
  const filteredPhuTungs = useMemo(() => {
    const kw = ptKeyword.trim().toLowerCase();
    return phuTungs.filter((p) => {
      if (ptLoaiFilter && p.loaiPhuTung !== ptLoaiFilter) return false;
      if (ptOnlyLowStock && !p.isDuoiMucToiThieu) return false;
      if (ptOnlySafeStock && p.isDuoiMucToiThieu) return false;
      if (!kw) return true;
      return (
        p.phuTungId.toLowerCase().includes(kw) ||
        p.tenPhuTung.toLowerCase().includes(kw) ||
        p.quyCach.toLowerCase().includes(kw) ||
        (p.moTa && p.moTa.toLowerCase().includes(kw))
      );
    });
  }, [phuTungs, ptKeyword, ptLoaiFilter, ptOnlyLowStock, ptOnlySafeStock]);

  const phuTungStats = useMemo(() => {
    const lowCount = phuTungs.filter((p) => p.isDuoiMucToiThieu).length;
    return {
      total: phuTungs.length,
      safeCount: phuTungs.length - lowCount,
      lowCount,
    };
  }, [phuTungs]);

  const handleOpenPtModal = (item?: PhuTungDto | null) => {
    setEditingPt(item || null);
    ptForm.resetFields();
    if (item) {
      ptForm.setFieldsValue({
        phuTungId: item.phuTungId,
        tenPhuTung: item.tenPhuTung,
        loaiPhuTung: item.loaiPhuTung,
        donViTinh: item.donViTinh,
        quyCach: item.quyCach,
        soLuongTonHienCo: item.soLuongTonHienCo,
        mucTonToiThieu: item.mucTonToiThieu,
        moTa: item.moTa || '',
      });
    } else {
      ptForm.setFieldsValue({
        loaiPhuTung: 'CoKhi',
        donViTinh: 'Cái',
        soLuongTonHienCo: 0,
        mucTonToiThieu: 5,
      });
    }
    setPtModalOpen(true);
  };

  const handleSavePhuTung = async (values: {
    phuTungId: string;
    tenPhuTung: string;
    loaiPhuTung: string;
    donViTinh: string;
    quyCach: string;
    soLuongTonHienCo: number;
    mucTonToiThieu: number;
    moTa?: string;
  }) => {
    setPtSubmitting(true);
    try {
      const payload = {
        phuTungId: values.phuTungId.trim(),
        tenPhuTung: values.tenPhuTung.trim(),
        loaiPhuTung: values.loaiPhuTung,
        donViTinh: values.donViTinh.trim(),
        quyCach: values.quyCach.trim(),
        soLuongTonHienCo: editingPt
          ? editingPt.soLuongTonHienCo
          : Number(values.soLuongTonHienCo || 0),
        mucTonToiThieu: Number(values.mucTonToiThieu || 0),
        moTa: values.moTa?.trim() || null,
      };
      const res = editingPt
        ? await catalogApi.updatePhuTung(editingPt.phuTungId, payload)
        : await catalogApi.createPhuTung(payload);
      if (res.success) {
        message.success(
          res.message ||
            (editingPt
              ? 'Cập nhật danh mục phụ tùng thành công.'
              : 'Thêm phụ tùng mới thành công.')
        );
        setPtModalOpen(false);
        loadPhuTungData();
      } else {
        message.error(res.message || 'Không thể lưu phụ tùng.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu thông tin phụ tùng.');
    } finally {
      setPtSubmitting(false);
    }
  };

  const handleDeletePhuTung = async (id: string) => {
    try {
      const res = await catalogApi.deletePhuTung(id);
      if (res.success) {
        message.success(res.message || 'Đã xóa danh mục phụ tùng.');
        loadPhuTungData();
      } else {
        message.error(res.message || 'Không thể xóa phụ tùng.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa phụ tùng đã có giao dịch kho.');
    }
  };

  // ============================================================================
  // RENDER GIAO DIỆN TỪNG TAB
  // ============================================================================

  const renderDonViTab = () => {
    const hasFilter = Boolean(donViKeyword.trim() || donViLoaiFilter);
    const dataSource =
      donViViewMode === 'tree' && !hasFilter ? donViTree : filteredDonViFlat;

    const columns = [
      {
        title: 'Mã đơn vị',
        dataIndex: 'donViId',
        key: 'donViId',
        width: 170,
        render: (id: string) => (
          <Text strong code style={{ color: '#008080', fontSize: 13 }}>
            {id}
          </Text>
        ),
      },
      {
        title: 'Tên phân xưởng / dây chuyền / bộ phận',
        dataIndex: 'tenDonVi',
        key: 'tenDonVi',
        render: (name: string, record: DonViDto) => (
          <div>
            <Text strong style={{ color: '#0f294a' }}>
              {name}
            </Text>
            {record.moTa && (
              <div style={{ fontSize: 12, color: '#64748b' }}>{record.moTa}</div>
            )}
          </div>
        ),
      },
      {
        title: 'Phân loại đơn vị',
        dataIndex: 'loaiDonVi',
        key: 'loaiDonVi',
        width: 170,
        render: (loai: string) => (
          <Tag
            color={LoaiDonViColorMap[loai] || 'default'}
            style={{ fontWeight: 600 }}
          >
            {getLoaiDonViLabel(loai)}
          </Tag>
        ),
      },
      {
        title: 'Đơn vị cấp trên',
        dataIndex: 'tenDonViCha',
        key: 'tenDonViCha',
        width: 210,
        render: (cha?: string | null, record?: DonViDto) =>
          cha ? (
            <div>
              <Text>{cha}</Text>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Mã: {record?.donViChaId}
              </div>
            </div>
          ) : (
            <Text type="secondary">Đơn vị cấp cao nhất</Text>
          ),
      },
      {
        title: 'Người phụ trách',
        dataIndex: 'tenNguoiPhuTrach',
        key: 'tenNguoiPhuTrach',
        width: 190,
        render: (pt?: string | null, record?: DonViDto) =>
          pt ? (
            <div>
              <Text strong>{pt}</Text>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Mã NV: {record?.nguoiPhuTrachId}
              </div>
            </div>
          ) : (
            <Text type="secondary">Chưa chỉ định</Text>
          ),
      },
      ...(canEditDonVi
        ? [
            {
              title: 'Thao tác',
              key: 'actions',
              width: 230,
              render: (_: any, record: DonViDto) => (
                <Space wrap size={6}>
                  {canEditDonViApi && record.loaiDonVi === 'PhanXuong' && (
                    <Tooltip title="Thêm dây chuyền thuộc phân xưởng này">
                      <Button
                        size="small"
                        type="dashed"
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenDonViModal(null, record.donViId)}
                      >
                        Thêm dây chuyền
                      </Button>
                    </Tooltip>
                  )}
                  {canEditDonViApi && (
                    <>
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => handleOpenDonViModal(record)}
                      >
                        Sửa
                      </Button>
                      <Popconfirm
                        title="Xóa đơn vị này?"
                        description="Chỉ có thể xóa đơn vị chưa có dây chuyền con, nhân sự hoặc thiết bị gắn kèm."
                        onConfirm={() => handleDeleteDonVi(record.donViId)}
                        okText="Xóa"
                        cancelText="Hủy"
                        okButtonProps={{ danger: true }}
                      >
                        <Button size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </>
                  )}
                </Space>
              ),
            },
          ]
        : []),
    ];

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row gutter={[16, 16]}>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Tổng số đơn vị"
                value={donViStats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Phân xưởng sản xuất"
                value={donViStats.phanXuong}
                valueStyle={{ color: '#1d4ed8', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Dây chuyền trực thuộc"
                value={donViStats.dayChuyen}
                valueStyle={{ color: '#008080', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Bộ phận quản lý"
                value={donViStats.boPhan}
                valueStyle={{ color: '#722ed1', fontWeight: 700 }}
              />
            </Card>
          </Col>
        </Row>

        <Card style={{ borderRadius: 10 }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              marginBottom: 16,
              paddingBottom: 12,
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            {/* Tầng 1: Tiêu đề bảng & Hành động thêm mới */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space>
                <ApartmentOutlined style={{ color: '#008080', fontSize: 16 }} />
                <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                  Cơ cấu Phân xưởng, Dây chuyền & Bộ phận quản lý
                </Text>
              </Space>

              {canEditDonViApi && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  onClick={() => handleOpenDonViModal(null)}
                >
                  Thêm đơn vị
                </Button>
              )}
            </div>

            {/* Tầng 2: Thanh công cụ lọc & tìm kiếm */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Input
                placeholder="Tìm mã hoặc tên đơn vị..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={donViKeyword}
                onChange={(e) => setDonViKeyword(e.target.value)}
                allowClear
                style={{ width: 230 }}
              />
              <Select
                placeholder="Tất cả loại đơn vị"
                value={donViLoaiFilter}
                onChange={(val) => setDonViLoaiFilter(val)}
                allowClear
                style={{ width: 185 }}
                options={Object.entries(LoaiDonViLabelMap).map(([k, v]) => ({
                  value: k,
                  label: v,
                }))}
              />
              <Button icon={<ReloadOutlined />} onClick={loadDonViData}>
                Làm mới
              </Button>
            </div>
          </div>

          <Table
            rowKey="donViId"
            columns={columns}
            dataSource={dataSource}
            loading={donViLoading}
            childrenColumnName="donViCon"
            defaultExpandAllRows={true}
            key={donViTree.length + '-' + String(hasFilter)}
            pagination={!hasFilter ? false : { pageSize: 10 }}
            scroll={{ x: 'max-content' }}
          />
        </Card>
      </Space>
    );
  };

  const renderNhanSuTab = () => {
    const columns = [
      {
        title: 'Mã NV',
        dataIndex: 'nhanVienId',
        key: 'nhanVienId',
        width: 105,
        onCell: () => ({
          style: { minWidth: 95, whiteSpace: 'nowrap' as const },
        }),
        onHeaderCell: () => ({
          style: { minWidth: 95, whiteSpace: 'nowrap' as const },
        }),
        render: (id: string) => (
          <Text
            strong
            code
            style={{ color: '#008080', whiteSpace: 'nowrap', display: 'inline-block' }}
          >
            {id}
          </Text>
        ),
      },
      {
        title: 'Họ và tên & Liên hệ',
        key: 'hoTen',
        width: 210,
        render: (_: any, record: NhanVienCatalogDto) => (
          <div>
            <Text strong style={{ color: '#0f294a' }}>
              {record.hoTen}
            </Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {record.soDienThoai} | {record.email}
            </div>
          </div>
        ),
      },
      {
        title: 'Đơn vị & Chức vụ',
        key: 'donVi',
        width: 200,
        render: (_: any, record: NhanVienCatalogDto) => (
          <div>
            <Text strong>{record.tenDonVi}</Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>{record.chucVu}</div>
          </div>
        ),
      },
      {
        title: 'Chuyên ngành & Bậc thợ',
        key: 'chuyenNganh',
        width: 175,
        render: (_: any, record: NhanVienCatalogDto) =>
          record.chuyenNganh || record.bacTho ? (
            <div>
              <Text>{record.chuyenNganh || '—'}</Text>
              {record.bacTho && (
                <div>
                  <Tag color="blue" style={{ marginTop: 2 }}>
                    Bậc thợ: {record.bacTho}
                  </Tag>
                </div>
              )}
            </div>
          ) : (
            <Text type="secondary">—</Text>
          ),
      },
      {
        title: 'Ca làm việc & Sẵn sàng',
        key: 'caLamViec',
        width: 185,
        render: (_: any, record: NhanVienCatalogDto) => {
          const readyMeta = record.trangThaiSanSang
            ? TrangThaiSanSangMetaMap[record.trangThaiSanSang]
            : null;
          return (
            <Space direction="vertical" size={2}>
              <Text style={{ fontSize: 13 }}>
                {getCaLamViecLabel(record.caLamViec)}
              </Text>
              {readyMeta && (
                <Tag color={readyMeta.color} style={{ margin: 0, fontWeight: 500 }}>
                  {readyMeta.text}
                </Tag>
              )}
            </Space>
          );
        },
      },
      {
        title: 'Nhóm thiết bị thành thạo (KTV)',
        key: 'skills',
        width: 240,
        render: (_: any, record: NhanVienCatalogDto) => {
          const sk = ktvSkillMap.get(record.nhanVienId)?.nhomThietBi || [];
          if (sk.length === 0) {
            return <Text type="secondary">Chưa gán nhóm thiết bị</Text>;
          }
          return (
            <Space direction="vertical" size={4}>
              <Space wrap size={[4, 4]}>
                {sk.map((item) => (
                  <Tooltip
                    key={item.nhomThietBiId}
                    title={
                      item.ghiChu
                        ? `${item.tenNhom} (${item.ghiChu})`
                        : item.tenNhom
                    }
                  >
                    <Tag color="cyan" style={{ margin: 0 }}>
                      {item.tenNhom}
                    </Tag>
                  </Tooltip>
                ))}
              </Space>
              <Text type="secondary" style={{ fontSize: 11 }}>
                Đã gán {sk.length}/3 nhóm thiết bị
              </Text>
            </Space>
          );
        },
      },
      {
        title: 'Trạng thái công tác',
        dataIndex: 'trangThai',
        key: 'trangThai',
        width: 145,
        render: (status: string) => {
          const meta = TrangThaiNhanVienMetaMap[status] || {
            text: status,
            color: 'default',
          };
          return (
            <Tag color={meta.color} style={{ fontWeight: 600 }}>
              {meta.text}
            </Tag>
          );
        },
      },
      ...(canEditNhanVien || canEditKtvSkill
        ? [
            {
              title: 'Thao tác',
              key: 'actions',
              width: 250,
              render: (_: any, record: NhanVienCatalogDto) => (
                <Space wrap size={6}>
                  {canEditNhanVien && (
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => handleOpenNvModal(record)}
                    >
                      Sửa
                    </Button>
                  )}
                  {canEditKtvSkill && record.trangThai === 'DangLamViec' && (
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      icon={<ToolOutlined />}
                      style={{ color: '#008080', borderColor: '#008080' }}
                      onClick={() => handleOpenSkillModal(record)}
                    >
                      Năng lực KTV
                    </Button>
                  )}
                  {canEditNhanVien && record.trangThai === 'DangLamViec' && (
                    <Popconfirm
                      title={`Chuyển nhân viên ${record.hoTen} sang trạng thái Đã nghỉ việc?`}
                      description="Hồ sơ nhân viên được giữ nguyên để bảo toàn lịch sử; tài khoản liên kết (nếu có) sẽ tự động bị khóa."
                      onConfirm={() => handleChuyenNghiViec(record)}
                      okText="Xác nhận"
                      cancelText="Hủy"
                      okButtonProps={{ danger: true }}
                    >
                      <Button size="small" danger icon={<UserDeleteOutlined />}>
                        Nghỉ việc
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]
        : []),
    ];

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row gutter={[16, 16]}>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Tổng hồ sơ nhân sự"
                value={nhanSuStats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Đang làm việc"
                value={nhanSuStats.active}
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Đội ngũ Kỹ thuật viên"
                value={nhanSuStats.ktvCount}
                valueStyle={{ color: '#008080', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Đã nghỉ việc"
                value={nhanSuStats.resigned}
                valueStyle={{ color: '#64748b', fontWeight: 700 }}
              />
            </Card>
          </Col>
        </Row>

        <Card style={{ borderRadius: 10 }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              marginBottom: 16,
              paddingBottom: 12,
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            {/* Tầng 1: Tiêu đề bảng & Hành động thêm mới */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space>
                <TeamOutlined style={{ color: '#008080', fontSize: 16 }} />
                <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                  Hồ sơ Nhân viên & Kỹ thuật viên ({filteredNhanViens.length})
                </Text>
              </Space>

              {canEditNhanVien && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  onClick={() => handleOpenNvModal(null)}
                >
                  Thêm nhân viên
                </Button>
              )}
            </div>

            {/* Tầng 2: Thanh công cụ lọc & tìm kiếm */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space size={6}>
                <Switch
                  size="small"
                  checked={nvOnlyKtv}
                  onChange={(checked) => {
                    setNvOnlyKtv(checked);
                    if (checked) {
                      setNvChucDanhFilter('KTV_BAOTRI');
                    } else if (nvChucDanhFilter === 'KTV_BAOTRI') {
                      setNvChucDanhFilter(undefined);
                    }
                  }}
                />
                <Text style={{ fontSize: 13 }}>Chỉ Kỹ thuật viên</Text>
              </Space>
              <Input
                placeholder="Tìm mã NV, họ tên, chức danh, SĐT, email..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={nvKeyword}
                onChange={(e) => setNvKeyword(e.target.value)}
                allowClear
                style={{ width: 230 }}
              />
              <Select
                placeholder="Tất cả chức danh"
                value={nvChucDanhFilter}
                onChange={(val) => {
                  setNvChucDanhFilter(val);
                  setNvOnlyKtv(val === 'KTV_BAOTRI');
                }}
                allowClear
                style={{ width: 210 }}
                options={[
                  { value: 'KTV_BAOTRI', label: 'Kỹ thuật viên bảo trì' },
                  { value: 'VAN_HANH', label: 'Vận hành thiết bị / Phân xưởng' },
                  { value: 'TRUONG_BP', label: 'Trưởng bộ phận bảo trì' },
                  { value: 'THU_KHO', label: 'Thủ kho phụ tùng vật tư' },
                  { value: 'GIAM_DOC', label: 'Ban Giám đốc / Quản lý' },
                  { value: 'QUAN_TRI_IT', label: 'Quản trị hệ thống IT' },
                ]}
              />
              <Select
                placeholder="Tất cả đơn vị"
                value={nvDonViFilter}
                onChange={(val) => setNvDonViFilter(val)}
                allowClear
                style={{ width: 190 }}
                options={donViFlat.map((d) => ({
                  value: d.donViId,
                  label: d.tenDonVi,
                }))}
              />
              <Select
                placeholder="Trạng thái công tác"
                value={nvTrangThaiFilter}
                onChange={(val) => setNvTrangThaiFilter(val)}
                allowClear
                style={{ width: 165 }}
                options={[
                  { value: 'DangLamViec', label: 'Đang làm việc' },
                  { value: 'DaNghiViec', label: 'Đã nghỉ việc' },
                ]}
              />
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  setNvKeyword('');
                  setNvDonViFilter(undefined);
                  setNvChucDanhFilter(undefined);
                  setNvTrangThaiFilter(undefined);
                  setNvOnlyKtv(false);
                  loadNhanSuData();
                }}
              >
                Làm mới
              </Button>
            </div>
          </div>

          <Table
            rowKey="nhanVienId"
            columns={columns}
            dataSource={filteredNhanViens}
            loading={nhanVienLoading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 'max-content' }}
          />
        </Card>
      </Space>
    );
  };

  const renderTechCatalogTab = () => {
    const nhomColumns = [
      {
        title: 'Mã nhóm',
        dataIndex: 'nhomThietBiId',
        key: 'nhomThietBiId',
        width: 155,
        render: (id: string) => (
          <Text strong code style={{ color: '#008080' }}>
            {id}
          </Text>
        ),
      },
      {
        title: 'Tên nhóm thiết bị / cụm chi tiết',
        dataIndex: 'tenNhom',
        key: 'tenNhom',
        render: (name: string, record: NhomThietBiDto) => (
          <div>
            <Text strong style={{ color: '#0f294a' }}>
              {name}
            </Text>
            {record.moTa && (
              <div style={{ fontSize: 12, color: '#64748b' }}>{record.moTa}</div>
            )}
          </div>
        ),
      },
      {
        title: 'Phân loại cấp',
        dataIndex: 'laCumChiTiet',
        key: 'laCumChiTiet',
        width: 150,
        render: (isSub: boolean) =>
          isSub ? (
            <Tag color="cyan" style={{ fontWeight: 600 }}>
              Cụm chi tiết
            </Tag>
          ) : (
            <Tag color="geekblue" style={{ fontWeight: 600 }}>
              Thiết bị chính
            </Tag>
          ),
      },
      ...(canEditNhomThietBi
        ? [
            {
              title: 'Thao tác',
              key: 'actions',
              width: 110,
              onCell: () => ({
                style: { whiteSpace: 'nowrap' as const },
              }),
              onHeaderCell: () => ({
                style: { whiteSpace: 'nowrap' as const },
              }),
              render: (_: any, record: NhomThietBiDto) => (
                <Space size={6} style={{ whiteSpace: 'nowrap' }}>
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => handleOpenNhomModal(record)}
                  />
                  <Popconfirm
                    title="Xóa nhóm thiết bị này?"
                    description="Chỉ xóa được khi chưa có máy móc, checklist hoặc KTV gắn với nhóm này."
                    onConfirm={() => handleDeleteNhomThietBi(record.nhomThietBiId)}
                    okText="Xóa"
                    cancelText="Hủy"
                    okButtonProps={{ danger: true }}
                  >
                    <Button size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Space>
              ),
            },
          ]
        : []),
    ];

    const maLoiColumns = [
      {
        title: 'Mã lỗi & Loại sự cố',
        key: 'maLoiId',
        width: 210,
        render: (_: any, record: FaultCodeDetailDto) => (
          <Space direction="vertical" size={2}>
            <Text strong code style={{ color: '#d97706', whiteSpace: 'nowrap' }}>
              {record.maLoiId}
            </Text>
            <Text strong>{record.tenLoaiSuCo}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {record.tenNhomThietBi ? `Nhóm: ${record.tenNhomThietBi}` : 'Áp dụng chung'}
            </Text>
          </Space>
        ),
      },
      {
        title: 'Phân hệ & Nguồn',
        key: 'origin',
        width: 155,
        render: (_: any, record: FaultCodeDetailDto) => {
          const phanHe = PhanHeKyThuatLabelMap[record.phanHeKyThuat] || {
            label: record.phanHeKyThuat,
            color: 'default',
          };
          const nguon = NguonGocMaLoiLabelMap[record.nguonGocMaLoi] || {
            label: record.nguonGocMaLoi,
            color: 'default',
          };
          return (
            <Space direction="vertical" size={4}>
              <Tag color={phanHe.color}>{phanHe.label}</Tag>
              <Tag color={nguon.color}>{nguon.label}</Tag>
              {record.tenMucUuTienMacDinh && (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  SLA: {record.tenMucUuTienMacDinh}
                </Text>
              )}
            </Space>
          );
        },
      },
      {
        title: 'Dấu hiệu nhận biết & SOP',
        dataIndex: 'moTaDauHieu',
        key: 'moTaDauHieu',
        width: 250,
        render: (_: any, record: FaultCodeDetailDto) => (
          <Space direction="vertical" size={3}>
            <Text>{record.moTaDauHieu}</Text>
            {record.huongDanXuLyNhanh && (
              <Text style={{ fontSize: 12, color: '#0f766e' }}>
                Xử lý nhanh: {record.huongDanXuLyNhanh}
              </Text>
            )}
          </Space>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'trangThaiDuyet',
        key: 'trangThaiDuyet',
        width: 130,
        render: (status: string) => {
          const meta = TrangThaiDuyetMaLoiMetaMap[status] || {
            text: status,
            color: 'default',
          };
          return <Tag color={meta.color}>{meta.text}</Tag>;
        },
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: canEditMaLoi ? 150 : 75,
        onCell: () => ({
          style: { whiteSpace: 'nowrap' as const },
        }),
        onHeaderCell: () => ({
          style: { whiteSpace: 'nowrap' as const },
        }),
        render: (_: any, record: FaultCodeDetailDto) => (
          <Space size={6} style={{ whiteSpace: 'nowrap' }}>
            <Tooltip title="Xem chi tiết hồ sơ mã lỗi">
              <Button
                size="small"
                icon={<EyeOutlined />}
                onClick={() => setFaultDetailTarget(record)}
              />
            </Tooltip>
            {canEditMaLoi && (
              <>
                <Tooltip
                  title={
                    record.trangThaiDuyet === 'ChoDuyet'
                      ? 'Phê duyệt & Chuẩn hóa'
                      : 'Cập nhật chuẩn hóa'
                  }
                >
                  <Button
                    size="small"
                    type={record.trangThaiDuyet === 'ChoDuyet' ? 'primary' : 'default'}
                    style={
                      record.trangThaiDuyet === 'ChoDuyet'
                        ? { backgroundColor: '#008080', borderColor: '#008080' }
                        : undefined
                    }
                    icon={
                      record.trangThaiDuyet === 'ChoDuyet' ? (
                        <SafetyCertificateOutlined />
                      ) : (
                        <EditOutlined />
                      )
                    }
                    onClick={() =>
                      setFaultModalState({
                        open: true,
                        mode: 'edit_approve',
                        target: record,
                      })
                    }
                  />
                </Tooltip>
                {isSystemFallbackFaultCode(record.maLoiId) ? (
                  <Tooltip title="Mã lỗi dự phòng hệ thống — không thể ngừng áp dụng">
                    <Button size="small" disabled icon={<StopOutlined />} />
                  </Tooltip>
                ) : record.trangThaiDuyet !== 'NgungApDung' ? (
                  <Popconfirm
                    title={`Ngừng áp dụng mã lỗi ${record.maLoiId}?`}
                    description="Mã lỗi ngừng áp dụng sẽ không chọn được cho báo cáo mới nhưng vẫn giữ nguyên lịch sử."
                    onConfirm={() => handleToggleMaLoiStatus(record, false)}
                    okText="Ngừng áp dụng"
                    cancelText="Hủy"
                    okButtonProps={{ danger: true }}
                  >
                    <Tooltip title="Ngừng áp dụng">
                      <Button size="small" danger icon={<StopOutlined />} />
                    </Tooltip>
                  </Popconfirm>
                ) : (
                  <Popconfirm
                    title={`Áp dụng lại mã lỗi ${record.maLoiId}?`}
                    onConfirm={() => handleToggleMaLoiStatus(record, true)}
                    okText="Áp dụng lại"
                    cancelText="Hủy"
                  >
                    <Tooltip title="Khôi phục áp dụng">
                      <Button size="small" icon={<CheckCircleOutlined />} />
                    </Tooltip>
                  </Popconfirm>
                )}
              </>
            )}
          </Space>
        ),
      },
    ];

    const slaColumns = [
      {
        title: 'Thứ tự ưu tiên',
        dataIndex: 'thuTuUuTien',
        key: 'thuTuUuTien',
        width: 130,
        align: 'center' as const,
        render: (ord: number) => (
          <Badge count={ord} style={{ backgroundColor: '#0f294a' }} />
        ),
      },
      {
        title: 'Tên mức độ ưu tiên',
        dataIndex: 'tenMucUuTien',
        key: 'tenMucUuTien',
        render: (name: string) => <Text strong>{name}</Text>,
      },
      {
        title: 'Màu nhận diện',
        dataIndex: 'maMauHienThi',
        key: 'maMauHienThi',
        width: 160,
        render: (hex: string) => (
          <Space size={8}>
            <span
              style={{
                display: 'inline-block',
                width: 18,
                height: 18,
                borderRadius: 4,
                backgroundColor: hex,
                border: '1px solid #cbd5e1',
                verticalAlign: 'middle',
              }}
            />
            <Text code>{hex}</Text>
          </Space>
        ),
      },
      {
        title: 'Thời hạn phản hồi tối đa (SLA)',
        dataIndex: 'thoiHanPhanHoiPhut',
        key: 'thoiHanPhanHoiPhut',
        width: 230,
        render: (mins: number) => (
          <Space size={6}>
            <ClockCircleOutlined style={{ color: '#008080' }} />
            <Text strong>{formatDurationMinutes(mins)}</Text>
          </Space>
        ),
      },
      ...(canEditSla
        ? [
            {
              title: 'Thao tác',
              key: 'actions',
              width: 140,
              align: 'center' as const,
              render: (_: any, record: MucUuTienDto) => (
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => handleOpenSlaModal(record)}
                >
                  Cấu hình SLA
                </Button>
              ),
            },
          ]
        : []),
    ];

    return (
      <Space direction="vertical" size={20} style={{ width: '100%' }}>
        <Row gutter={[20, 20]}>
          {/* Cột trái: Nhóm thiết bị */}
          <Col xs={24} xl={12}>
            <Card style={{ borderRadius: 10, height: '100%' }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  marginBottom: 14,
                  paddingBottom: 12,
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                {/* Tầng 1: Tiêu đề & Hành động thêm mới */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <Space>
                    <AppstoreOutlined style={{ color: '#008080', fontSize: 16 }} />
                    <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                      Nhóm thiết bị ({filteredNhomThietBis.length})
                    </Text>
                  </Space>

                  {canEditNhomThietBi && (
                    <Button
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                      onClick={() => handleOpenNhomModal(null)}
                    >
                      Thêm nhóm
                    </Button>
                  )}
                </div>

                {/* Tầng 2: Thanh công cụ lọc & tìm kiếm */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <Segmented
                    size="small"
                    value={nhomTypeFilter}
                    onChange={(v) => setNhomTypeFilter(String(v))}
                    options={[
                      { label: 'Tất cả', value: 'all' },
                      { label: 'Thiết bị chính', value: 'main' },
                      { label: 'Cụm chi tiết', value: 'sub' },
                    ]}
                  />
                  <Input
                    size="small"
                    placeholder="Tìm mã hoặc tên nhóm..."
                    prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                    value={nhomKeyword}
                    onChange={(e) => setNhomKeyword(e.target.value)}
                    allowClear
                    style={{ width: 185 }}
                  />
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={loadTechCatalogData}
                  >
                    Làm mới
                  </Button>
                </div>
              </div>

              <Table
                rowKey="nhomThietBiId"
                columns={nhomColumns}
                dataSource={filteredNhomThietBis}
                loading={techCatalogLoading}
                size="small"
                pagination={{ pageSize: 8 }}
                scroll={{ x: 'max-content' }}
              />
            </Card>
          </Col>

          {/* Cột phải: Mã lỗi sự cố */}
          <Col xs={24} xl={12}>
            <Card style={{ borderRadius: 10, height: '100%' }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  marginBottom: 14,
                  paddingBottom: 12,
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                {/* Tầng 1: Tiêu đề & Hành động thêm mới */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <Space>
                    <WarningOutlined style={{ color: '#d97706', fontSize: 16 }} />
                    <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                      Mã lỗi sự cố ({filteredMaLois.length})
                    </Text>
                  </Space>

                  {canEditMaLoi && (
                    <Button
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                      onClick={() =>
                        setFaultModalState({
                          open: true,
                          mode: 'create_approved',
                          target: null,
                        })
                      }
                    >
                      Thêm mã lỗi
                    </Button>
                  )}
                </div>

                {/* Tầng 2: Thanh công cụ lọc & tìm kiếm */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <Input
                    size="small"
                    placeholder="Tìm mã lỗi, tên sự cố, dấu hiệu, SOP..."
                    prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                    value={maLoiKeyword}
                    onChange={(e) => setMaLoiKeyword(e.target.value)}
                    allowClear
                    style={{ width: 220 }}
                  />
                  <Select
                    size="small"
                    allowClear
                    placeholder="Trạng thái duyệt"
                    value={maLoiStatusFilter}
                    onChange={(val) => setMaLoiStatusFilter(val)}
                    style={{ width: 155 }}
                    options={Object.entries(TrangThaiDuyetMaLoiMetaMap).map(([k, v]) => ({
                      value: k,
                      label: v.text,
                    }))}
                  />
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={loadTechCatalogData}
                  >
                    Làm mới
                  </Button>
                </div>
              </div>

              <Table
                rowKey="maLoiId"
                columns={maLoiColumns}
                dataSource={filteredMaLois}
                loading={techCatalogLoading}
                size="small"
                pagination={{ pageSize: 8 }}
                scroll={{ x: 'max-content' }}
              />
            </Card>
          </Col>
        </Row>

        {/* Cấu hình mức độ ưu tiên & thời hạn phản hồi SLA */}
        <Card
          style={{ borderRadius: 10 }}
          title={
            <Space>
              <ClockCircleOutlined style={{ color: '#008080' }} />
              <span>Cấu hình Mức độ Ưu tiên & Thời hạn Phản hồi Sự cố (SLA)</span>
            </Space>
          }
          extra={
            <Button icon={<ReloadOutlined />} size="small" onClick={loadTechCatalogData}>
              Làm mới
            </Button>
          }
        >
          <Table
            rowKey="mucUuTienId"
            columns={slaColumns}
            dataSource={mucUuTiens}
            loading={techCatalogLoading}
            pagination={false}
            size="middle"
          />
        </Card>
      </Space>
    );
  };

  const renderChecklistTab = () => {
    const columns = [
      {
        title: 'Mã mẫu',
        dataIndex: 'mauChecklistId',
        key: 'mauChecklistId',
        width: 170,
        render: (id: string) => (
          <Text strong code style={{ color: '#008080' }}>
            {id}
          </Text>
        ),
      },
      {
        title: 'Tên mẫu checklist bảo dưỡng',
        dataIndex: 'tenMau',
        key: 'tenMau',
        render: (name: string, record: MauChecklistDto) => (
          <div>
            <Space size={8} wrap>
              <Text strong style={{ color: '#0f294a' }}>
                {name}
              </Text>
              {(record.trangThaiHieuLuc === 'DangApDung' || record.daKhoaChinhSua) && (
                <Tooltip title="Mẫu đang áp dụng nên các tiêu chuẩn và ngưỡng đo [Min, Max] được tự động khóa để bảo toàn chuẩn kiểm tra.">
                  <Tag icon={<LockOutlined />} color="gold" style={{ margin: 0 }}>
                    Đã khóa ngưỡng đo
                  </Tag>
                </Tooltip>
              )}
            </Space>
            {record.moTaTieuChuan && (
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {record.moTaTieuChuan}
              </div>
            )}
          </div>
        ),
      },
      {
        title: 'Nhóm thiết bị áp dụng',
        dataIndex: 'tenNhomThietBi',
        key: 'tenNhomThietBi',
        width: 210,
        render: (nhom: string) => <Tag color="geekblue">{nhom}</Tag>,
      },
      {
        title: 'Số hạng mục',
        key: 'count',
        width: 120,
        align: 'center' as const,
        render: (_: any, record: MauChecklistDto) => (
          <Badge
            count={record.hangMuc?.length || 0}
            showZero
            style={{ backgroundColor: '#008080' }}
          />
        ),
      },
      {
        title: 'Trạng thái hiệu lực',
        dataIndex: 'trangThaiHieuLuc',
        key: 'trangThaiHieuLuc',
        width: 155,
        render: (st: string) => {
          const meta = TrangThaiHieuLucMetaMap[st] || { text: st, color: 'default' };
          return (
            <Tag color={meta.color} style={{ fontWeight: 600 }}>
              {meta.text}
            </Tag>
          );
        },
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 310,
        render: (_: any, record: MauChecklistDto) => (
          <Space wrap size={6}>
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => handleOpenChecklistDetail(record)}
            >
              Xem hạng mục
            </Button>

            {canManageChecklist && record.trangThaiHieuLuc === 'DangApDung' && (
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => handleOpenChecklistEditor(record, false)}
              >
                Chi tiết / Sửa
              </Button>
            )}

            {canManageChecklist && (
              <Tooltip title="Sao chép thành mẫu mới để thay đổi tiêu chuẩn hoặc ngưỡng đo [Min, Max]">
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={() => handleOpenChecklistEditor(record, true)}
                >
                  Tạo bản mới
                </Button>
              </Tooltip>
            )}

            {canManageChecklist && record.trangThaiHieuLuc === 'DangApDung' && (
              <Popconfirm
                title={`Ngừng áp dụng mẫu "${record.tenMau}"?`}
                description="Sau khi ngừng áp dụng, mẫu này sẽ không dùng cho các kế hoạch mới."
                onConfirm={() => handleNgungApDungChecklist(record)}
                okText="Ngừng áp dụng"
                cancelText="Hủy"
              >
                <Button size="small" danger icon={<StopOutlined />}>
                  Ngừng áp dụng
                </Button>
              </Popconfirm>
            )}

            {canManageChecklist && !record.daKhoaChinhSua && (
              <Popconfirm
                title="Xóa mẫu checklist này?"
                description="Chỉ có thể xóa mẫu chưa từng phát sinh kế hoạch hoặc lịch sử kiểm tra."
                onConfirm={() => handleDeleteChecklist(record.mauChecklistId)}
                okText="Xóa"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Button size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            )}
          </Space>
        ),
      },
    ];

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card style={{ borderRadius: 10 }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              marginBottom: 16,
              paddingBottom: 12,
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            {/* Tầng 1: Tiêu đề bảng & Hành động tạo mới */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space>
                <ProfileOutlined style={{ color: '#008080', fontSize: 16 }} />
                <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                  Mẫu Checklist Bảo trì & Tiêu chuẩn Kiểm tra ({filteredChecklists.length})
                </Text>
              </Space>

              {canManageChecklist && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  onClick={() => handleOpenChecklistEditor(null, false)}
                >
                  Tạo mẫu Checklist
                </Button>
              )}
            </div>

            {/* Tầng 2: Thanh công cụ lọc & tìm kiếm */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Input
                placeholder="Tìm mã mẫu, tên mẫu..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={ckKeyword}
                onChange={(e) => setCkKeyword(e.target.value)}
                allowClear
                style={{ width: 220 }}
              />
              <Select
                placeholder="Tất cả nhóm thiết bị"
                value={ckNhomFilter}
                onChange={(v) => setCkNhomFilter(v)}
                allowClear
                style={{ width: 210 }}
                options={nhomThietBis.map((n) => ({
                  value: n.nhomThietBiId,
                  label: n.tenNhom,
                }))}
              />
              <Select
                placeholder="Trạng thái hiệu lực"
                value={ckStatusFilter}
                onChange={(v) => setCkStatusFilter(v)}
                allowClear
                style={{ width: 175 }}
                options={[
                  { value: 'DangApDung', label: 'Đang áp dụng' },
                  { value: 'NgungApDung', label: 'Ngừng áp dụng' },
                ]}
              />
              <Button icon={<ReloadOutlined />} onClick={loadChecklistData}>
                Làm mới
              </Button>
            </div>
          </div>

          <Table
            rowKey="mauChecklistId"
            columns={columns}
            dataSource={filteredChecklists}
            loading={checklistLoading}
            pagination={{ pageSize: 10 }}
            scroll={{ x: 'max-content' }}
          />
        </Card>
      </Space>
    );
  };

  const renderPhuTungTab = () => {
    const columns = [
      {
        title: 'Mã phụ tùng',
        dataIndex: 'phuTungId',
        key: 'phuTungId',
        width: 145,
        render: (id: string) => (
          <Text strong code style={{ color: '#008080' }}>
            {id}
          </Text>
        ),
      },
      {
        title: 'Tên phụ tùng & Quy cách kỹ thuật',
        key: 'tenPhuTung',
        render: (_: any, record: PhuTungDto) => (
          <div>
            <Text strong style={{ color: '#0f294a' }}>
              {record.tenPhuTung}
            </Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Quy cách: {record.quyCach}
            </div>
            {record.moTa && (
              <div style={{ fontSize: 11, color: '#94a3b8' }}>{record.moTa}</div>
            )}
          </div>
        ),
      },
      {
        title: 'Phân loại',
        dataIndex: 'loaiPhuTung',
        key: 'loaiPhuTung',
        width: 160,
        render: (loai: string) => {
          const meta = getLoaiPhuTungMeta(loai);
          return (
            <Tag color={meta.color} style={{ fontWeight: 600 }}>
              {meta.text}
            </Tag>
          );
        },
      },
      {
        title: 'Đơn vị tính',
        dataIndex: 'donViTinh',
        key: 'donViTinh',
        width: 105,
        align: 'center' as const,
      },
      {
        title: 'Tồn hiện có',
        dataIndex: 'soLuongTonHienCo',
        key: 'soLuongTonHienCo',
        width: 120,
        align: 'right' as const,
        render: (val: number) => <Text strong>{val.toLocaleString('vi-VN')}</Text>,
      },
      {
        title: 'Đang dự trù',
        dataIndex: 'soLuongDangDuTru',
        key: 'soLuongDangDuTru',
        width: 120,
        align: 'right' as const,
        render: (val: number) => (
          <Text type={val > 0 ? 'warning' : 'secondary'}>
            {val.toLocaleString('vi-VN')}
          </Text>
        ),
      },
      {
        title: 'Tồn khả dụng',
        dataIndex: 'tonKhoKhaDung',
        key: 'tonKhoKhaDung',
        width: 130,
        align: 'right' as const,
        render: (val: number) => (
          <Text strong style={{ color: '#008080', fontSize: 14 }}>
            {val.toLocaleString('vi-VN')}
          </Text>
        ),
      },
      {
        title: 'Mức tồn tối thiểu',
        key: 'mucTonToiThieu',
        width: 185,
        align: 'right' as const,
        render: (_: any, record: PhuTungDto) => (
          <Space size={8}>
            <Text>{record.mucTonToiThieu.toLocaleString('vi-VN')}</Text>
            {record.isDuoiMucToiThieu ? (
              <Tag color="error" icon={<WarningOutlined />} style={{ margin: 0 }}>
                Chạm mức tối thiểu
              </Tag>
            ) : (
              <Tag color="success" icon={<CheckCircleOutlined />} style={{ margin: 0 }}>
                Đảm bảo
              </Tag>
            )}
          </Space>
        ),
      },
      ...(canManagePhuTung
        ? [
            {
              title: 'Thao tác',
              key: 'actions',
              width: 140,
              align: 'center' as const,
              render: (_: any, record: PhuTungDto) => (
                <Space size={6}>
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => handleOpenPtModal(record)}
                  >
                    Sửa
                  </Button>
                  <Popconfirm
                    title="Xóa phụ tùng này?"
                    description="Chỉ xóa được phụ tùng chưa phát sinh định mức hoặc phiếu xuất/nhập kho."
                    onConfirm={() => handleDeletePhuTung(record.phuTungId)}
                    okText="Xóa"
                    cancelText="Hủy"
                    okButtonProps={{ danger: true }}
                  >
                    <Button size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                </Space>
              ),
            },
          ]
        : []),
    ];

    const isPtTotalActive = !ptOnlyLowStock && !ptOnlySafeStock;
    const isPtSafeActive = ptOnlySafeStock;
    const isPtLowActive = ptOnlyLowStock;

    const getPtStatCardStyle = (isActive: boolean): React.CSSProperties => ({
      borderRadius: 8,
      cursor: 'pointer',
      transition: 'all 0.2s ease',
      border: isActive ? '2px solid #008080' : '1px solid #f0f0f0',
      boxShadow: isActive ? '0 0 0 2px rgba(0, 128, 128, 0.18)' : undefined,
      backgroundColor: isActive ? '#f0fdfa' : undefined,
    });

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={8}>
            <Card
              size="small"
              hoverable
              style={getPtStatCardStyle(isPtTotalActive)}
              onClick={() => {
                setPtOnlyLowStock(false);
                setPtOnlySafeStock(false);
              }}
            >
              <Statistic
                title="Tổng danh mục vật tư, phụ tùng"
                value={phuTungStats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8}>
            <Card
              size="small"
              hoverable
              style={getPtStatCardStyle(isPtSafeActive)}
              onClick={() => {
                setPtOnlySafeStock(true);
                setPtOnlyLowStock(false);
              }}
            >
              <Statistic
                title="Đảm bảo định mức tồn tối thiểu"
                value={phuTungStats.safeCount}
                prefix={<CheckCircleOutlined />}
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8}>
            <Card
              size="small"
              hoverable
              style={getPtStatCardStyle(isPtLowActive)}
              onClick={() => {
                setPtOnlyLowStock(true);
                setPtOnlySafeStock(false);
              }}
            >
              <Statistic
                title="Cảnh báo chạm/dưới mức tồn tối thiểu"
                value={phuTungStats.lowCount}
                prefix={<WarningOutlined />}
                valueStyle={{ color: '#f5222d', fontWeight: 700 }}
              />
            </Card>
          </Col>
        </Row>

        <Card style={{ borderRadius: 10 }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              marginBottom: 16,
              paddingBottom: 12,
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            {/* Tầng 1: Tiêu đề bảng & Hành động thêm mới */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space>
                <InboxOutlined style={{ color: '#008080', fontSize: 16 }} />
                <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                  Phụ tùng, Vật tư & Mức tồn tối thiểu ({filteredPhuTungs.length})
                </Text>
              </Space>

              {canManagePhuTung && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  onClick={() => handleOpenPtModal(null)}
                >
                  Thêm phụ tùng
                </Button>
              )}
            </div>

            {/* Tầng 2: Thanh công cụ lọc & tìm kiếm */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space size={6}>
                <Switch
                  size="small"
                  checked={ptOnlyLowStock}
                  onChange={(checked) => {
                    setPtOnlyLowStock(checked);
                    if (checked) setPtOnlySafeStock(false);
                  }}
                />
                <Text style={{ fontSize: 13 }}>Chỉ vật tư chạm mức tối thiểu</Text>
              </Space>
              {ptOnlySafeStock && (
                <Tag
                  color="green"
                  closable
                  onClose={() => setPtOnlySafeStock(false)}
                  style={{ margin: 0 }}
                >
                  Đảm bảo định mức tồn tối thiểu
                </Tag>
              )}
              <Input
                placeholder="Tìm mã, tên, quy cách..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={ptKeyword}
                onChange={(e) => setPtKeyword(e.target.value)}
                allowClear
                style={{ width: 225 }}
              />
              <Select
                placeholder="Tất cả phân loại"
                value={ptLoaiFilter}
                onChange={(v) => setPtLoaiFilter(v)}
                allowClear
                style={{ width: 190 }}
                options={Object.entries(LoaiPhuTungMetaMap).map(([k, v]) => ({
                  value: k,
                  label: v.text,
                }))}
              />
              <Button icon={<ReloadOutlined />} onClick={loadPhuTungData}>
                Làm mới
              </Button>
            </div>
          </div>

          <Table
            rowKey="phuTungId"
            columns={columns}
            dataSource={filteredPhuTungs}
            loading={phuTungLoading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 'max-content' }}
          />
        </Card>
      </Space>
    );
  };

  const tabItems = [
    ...(canViewDonViTab
      ? [
          {
            key: 'donvi',
            label: (
              <span>
                <ApartmentOutlined /> Phân xưởng & Bộ phận
              </span>
            ),
            children: renderDonViTab(),
          },
        ]
      : []),
    ...(canViewNhanSuTab
      ? [
          {
            key: 'nhansu',
            label: (
              <span>
                <TeamOutlined /> Nhân viên & Kỹ thuật viên
              </span>
            ),
            children: renderNhanSuTab(),
          },
        ]
      : []),
    ...(canViewTechCatalogTab
      ? [
          {
            key: 'thietbi_suco',
            label: (
              <span>
                <AppstoreOutlined /> Nhóm thiết bị, Mã lỗi & SLA
              </span>
            ),
            children: renderTechCatalogTab(),
          },
        ]
      : []),
    ...(canViewChecklistTab
      ? [
          {
            key: 'checklist',
            label: (
              <span>
                <ProfileOutlined /> Mẫu Checklist bảo trì
              </span>
            ),
            children: renderChecklistTab(),
          },
        ]
      : []),
    ...(canViewPhuTungTab
      ? [
          {
            key: 'phutung',
            label: (
              <span>
                <InboxOutlined /> Phụ tùng & Mức tồn tối thiểu
              </span>
            ),
            children: renderPhuTungTab(),
          },
        ]
      : []),
  ];

  useEffect(() => {
    if (tabItems.length > 0 && !tabItems.some((t) => t.key === activeTab)) {
      setActiveTab(tabItems[0].key);
    }
  }, [
    canViewDonViTab,
    canViewNhanSuTab,
    canViewTechCatalogTab,
    canViewChecklistTab,
    canViewPhuTungTab,
    activeTab,
  ]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <Title level={3} style={{ margin: 0, color: '#0f294a' }}>
          Quản lý danh mục
        </Title>
        <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
          Quản lý tập trung dữ liệu nền tảng của nhà máy: cơ cấu phân xưởng, hồ sơ nhân sự & năng lực kỹ thuật viên, nhóm thiết bị, mã lỗi sự cố, cấu hình thời hạn phản hồi SLA, mẫu checklist bảo dưỡng và danh mục phụ tùng.
        </Paragraph>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k)}
        items={tabItems}
        size="large"
      />

      {/* ========================================================================
          MODAL 1: THÊM / SỬA ĐƠN VỊ (PHÂN XƯỞNG / DÂY CHUYỀN / BỘ PHẬN)
         ======================================================================== */}
      <Modal
        title={
          editingDonVi
            ? `Cập nhật Đơn vị — ${editingDonVi.tenDonVi}`
            : 'Thêm Đơn vị Mới'
        }
        open={donViModalOpen}
        onCancel={() => setDonViModalOpen(false)}
        footer={null}
        destroyOnClose
        width={600}
      >
        <Form form={donViForm} layout="vertical" onFinish={handleSaveDonVi}>
          <Row gutter={16}>
            <Col xs={24} sm={10}>
              <Form.Item
                name="donViId"
                label="Mã đơn vị"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã đơn vị!' }]}
              >
                <Input
                  placeholder="VD: PX-COKHI, DC-CNC-03"
                  disabled={Boolean(editingDonVi)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={14}>
              <Form.Item
                name="tenDonVi"
                label="Tên đơn vị"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên đơn vị!' }]}
              >
                <Input placeholder="Nhập tên phân xưởng / dây chuyền / bộ phận" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="loaiDonVi"
                label="Phân loại đơn vị"
                rules={[{ required: true, message: 'Vui lòng chọn phân loại!' }]}
              >
                <Select
                  options={Object.entries(LoaiDonViLabelMap).map(([k, v]) => ({
                    value: k,
                    label: v,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="donViChaId" label="Đơn vị cấp trên (Đơn vị cha)">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="-- Không có (Đơn vị cấp cao nhất) --"
                  options={donViFlat
                    .filter((d) => d.donViId !== editingDonVi?.donViId)
                    .map((d) => ({
                      value: d.donViId,
                      label: `${d.tenDonVi} (${getLoaiDonViLabel(d.loaiDonVi)})`,
                    }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="nguoiPhuTrachId" label="Người phụ trách đơn vị">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="-- Chọn nhân sự phụ trách --"
              options={nhanViens
                .filter((n) => n.trangThai === 'DangLamViec')
                .map((n) => ({
                  value: n.nhanVienId,
                  label: `${n.hoTen} (${n.nhanVienId} — ${n.chucVu})`,
                }))}
            />
          </Form.Item>

          <Form.Item name="moTa" label="Mô tả chức năng / nhiệm vụ">
            <Input.TextArea rows={2} placeholder="Nhập mô tả phạm vi hoạt động của đơn vị..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setDonViModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={donViSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              {editingDonVi ? 'Lưu thay đổi' : 'Thêm đơn vị'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 2A: THÊM / SỬA HỒ SƠ NHÂN VIÊN & THÔNG TIN KTV
         ======================================================================== */}
      <Modal
        title={
          editingNv
            ? `Cập nhật Hồ sơ Nhân viên — ${editingNv.hoTen}`
            : 'Thêm Hồ sơ Nhân viên Mới'
        }
        open={nvModalOpen}
        onCancel={() => setNvModalOpen(false)}
        footer={null}
        destroyOnClose
        width={680}
      >
        <Form form={nvForm} layout="vertical" onFinish={handleSaveNhanVien}>
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="nhanVienId"
                label="Mã nhân viên"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã nhân viên!' }]}
              >
                <Input placeholder="VD: NV021" disabled={Boolean(editingNv)} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={16}>
              <Form.Item
                name="hoTen"
                label="Họ và tên"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ và tên!' }]}
              >
                <Input placeholder="Nhập họ và tên nhân viên" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="soDienThoai"
                label="Số điện thoại"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập số điện thoại!' }]}
              >
                <Input placeholder="VD: 0912345678" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="email"
                label="Địa chỉ Email"
                rules={[
                  { required: true, message: 'Vui lòng nhập email!' },
                  { type: 'email', message: 'Định dạng email không hợp lệ!' },
                ]}
              >
                <Input placeholder="VD: nhanvien@nhamay.vn" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="donViId"
                label="Đơn vị trực thuộc"
                rules={[{ required: true, message: 'Vui lòng chọn đơn vị!' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  options={donViFlat.map((d) => ({
                    value: d.donViId,
                    label: `${d.tenDonVi} (${getLoaiDonViLabel(d.loaiDonVi)})`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="chucVu"
                label="Chức vụ"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập chức vụ!' }]}
              >
                <Input placeholder="VD: KTV Cơ khí / Tổ trưởng Vận hành" />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left" style={{ margin: '8px 0 16px 0', fontSize: 13 }}>
            Thông tin chuyên môn Kỹ thuật viên & Ca làm việc
          </Divider>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="chuyenNganh" label="Chuyên ngành kỹ thuật">
                <Input placeholder="VD: Cơ khí chính xác / Điện công nghiệp" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="bacTho" label="Bậc thợ / Trình độ">
                <Input placeholder="VD: 5/7, 6/7, Kỹ sư" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item name="caLamViec" label="Ca làm việc">
                <Select
                  allowClear
                  placeholder="-- Chọn ca --"
                  options={Object.entries(CaLamViecLabelMap).map(([k, v]) => ({
                    value: k,
                    label: v,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="trangThaiSanSang" label="Trạng thái sẵn sàng (KTV)">
                <Select
                  allowClear
                  placeholder="-- Chọn trạng thái --"
                  options={Object.entries(TrangThaiSanSangMetaMap).map(([k, v]) => ({
                    value: k,
                    label: v.text,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="trangThai" label="Trạng thái công tác">
                <Select
                  options={Object.entries(TrangThaiNhanVienMetaMap).map(([k, v]) => ({
                    value: k,
                    label: v.text,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setNvModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={nvSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              {editingNv ? 'Lưu thay đổi' : 'Thêm nhân viên'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 2B: GÁN NHÓM THIẾT BỊ THÀNH THẠO CHO KTV (TỐI ĐA 3 NHÓM MÁY)
         ======================================================================== */}
      <Modal
        title={`Gán Nhóm Thiết bị Thành thạo — ${skillTargetNv?.hoTen || ''} (${
          skillTargetNv?.nhanVienId || ''
        })`}
        open={skillModalOpen}
        onCancel={() => setSkillModalOpen(false)}
        onOk={handleSaveKtvSkills}
        confirmLoading={skillSubmitting}
        okText="Lưu năng lực chuyên môn"
        cancelText="Hủy"
        okButtonProps={{ style: { backgroundColor: '#008080', borderColor: '#008080' } }}
        width={620}
        destroyOnClose
      >
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          <Alert
            type={selectedSkillGroupIds.length >= 3 ? 'warning' : 'info'}
            showIcon
            message={`Đã chọn ${selectedSkillGroupIds.length} / 3 nhóm thiết bị thành thạo`}
            description="Mỗi kỹ thuật viên được gán tối đa 3 nhóm thiết bị thành thạo để làm căn cứ kiểm tra chuyên môn khi phân công lệnh bảo trì."
          />

          <div
            style={{
              maxHeight: 380,
              overflowY: 'auto',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: 12,
              background: '#f8fafc',
            }}
          >
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              {nhomThietBis.map((nhom) => {
                const isChecked = selectedSkillGroupIds.includes(nhom.nhomThietBiId);
                const isDisabled = !isChecked && selectedSkillGroupIds.length >= 3;
                return (
                  <div
                    key={nhom.nhomThietBiId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '8px 12px',
                      background: isChecked ? '#ffffff' : 'transparent',
                      borderRadius: 6,
                      border: isChecked ? '1px solid #99f6e4' : '1px solid transparent',
                    }}
                  >
                    <Checkbox
                      checked={isChecked}
                      disabled={isDisabled}
                      onChange={(e) =>
                        handleToggleSkillGroup(nhom.nhomThietBiId, e.target.checked)
                      }
                    >
                      <Space size={8}>
                        <Text strong>{nhom.tenNhom}</Text>
                        <Tag color={nhom.laCumChiTiet ? 'cyan' : 'geekblue'}>
                          {nhom.laCumChiTiet ? 'Cụm chi tiết' : 'Thiết bị chính'}
                        </Tag>
                      </Space>
                    </Checkbox>

                    {isChecked && (
                      <Input
                        size="small"
                        placeholder="Ghi chú (VD: Thợ chính, Thợ phụ)"
                        style={{ width: 200 }}
                        value={skillNotesMap[nhom.nhomThietBiId] || ''}
                        onChange={(e) =>
                          setSkillNotesMap((prev) => ({
                            ...prev,
                            [nhom.nhomThietBiId]: e.target.value,
                          }))
                        }
                      />
                    )}
                  </div>
                );
              })}
            </Space>
          </div>
        </Space>
      </Modal>

      {/* ========================================================================
          MODAL 3A: THÊM / SỬA NHÓM THIẾT BỊ & CỤM CHI TIẾT
         ======================================================================== */}
      <Modal
        title={
          editingNhom
            ? `Cập nhật Nhóm Thiết bị — ${editingNhom.tenNhom}`
            : 'Thêm Nhóm Thiết bị / Cụm Chi tiết'
        }
        open={nhomModalOpen}
        onCancel={() => setNhomModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={nhomForm} layout="vertical" onFinish={handleSaveNhomThietBi}>
          <Form.Item
            name="nhomThietBiId"
            label="Mã nhóm thiết bị"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã nhóm thiết bị!' }]}
          >
            <Input
              placeholder="VD: NHOM-TIEN-CNC hoặc CUM-SPINDLE"
              disabled={Boolean(editingNhom)}
            />
          </Form.Item>

          <Form.Item
            name="tenNhom"
            label="Tên nhóm thiết bị"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên nhóm thiết bị!' }]}
          >
            <Input placeholder="Nhập tên nhóm thiết bị hoặc cụm chi tiết" />
          </Form.Item>

          <Form.Item
            name="laCumChiTiet"
            label="Phân loại cấp thiết bị"
            rules={[{ required: true }]}
          >
            <Select
              options={[
                { value: false, label: 'Thiết bị chính (Máy hoàn chỉnh)' },
                { value: true, label: 'Cụm chi tiết con (Bộ phận trực thuộc máy chính)' },
              ]}
            />
          </Form.Item>

          <Form.Item name="moTa" label="Mô tả">
            <Input.TextArea rows={2} placeholder="Mô tả đặc điểm kỹ thuật của nhóm..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setNhomModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={nhomSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              {editingNhom ? 'Lưu thay đổi' : 'Thêm nhóm'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 3B: THÊM / CHUẨN HÓA MÃ LỖI SỰ CỐ 3NF (DÙNG CHUNG BACKEND KB)
         ======================================================================== */}
      <FaultCodeFormModal
        open={faultModalState.open}
        mode={faultModalState.mode}
        initialFault={faultModalState.target}
        nhomThietBis={nhomThietBis}
        slas={mucUuTiens}
        onCancel={() =>
          setFaultModalState({ open: false, mode: 'create_approved', target: null })
        }
        onSaved={() => {
          loadTechCatalogData();
        }}
      />
      <FaultCodeDetailModal
        fault={faultDetailTarget}
        onClose={() => setFaultDetailTarget(null)}
      />

      {/* ========================================================================
          MODAL 3C: CẤU HÌNH MỨC ĐỘ ƯU TIÊN & THỜI HẠN PHẢN HỒI SLA (PHÚT)
         ======================================================================== */}
      <Modal
        title={`Cấu hình Mức độ Ưu tiên & SLA — ${editingSla?.tenMucUuTien || ''}`}
        open={slaModalOpen}
        onCancel={() => setSlaModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={slaForm} layout="vertical" onFinish={handleSaveSla}>
          <Row gutter={16}>
            <Col xs={24} sm={14}>
              <Form.Item
                name="tenMucUuTien"
                label="Tên mức độ ưu tiên"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên mức ưu tiên!' }]}
              >
                <Input placeholder="VD: Khẩn cấp, Cao, Trung bình, Thấp" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item
                name="thuTuUuTien"
                label="Thứ tự ưu tiên"
                rules={[{ required: true, message: 'Nhập thứ tự!' }]}
              >
                <InputNumber min={1} max={10} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="maMauHienThi"
                label="Mã màu hiển thị (HEX)"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã màu HEX!' }]}
              >
                <Input placeholder="VD: #FF0000" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="thoiHanPhanHoiPhut"
                label="Thời hạn phản hồi SLA (phút)"
                rules={[{ required: true, message: 'Vui lòng nhập số phút phản hồi!' }]}
              >
                <InputNumber
                  min={1}
                  max={10080}
                  addonAfter="phút"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setSlaModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={slaSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              Lưu cấu hình SLA
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 4A: XEM CHI TIẾT HẠNG MỤC CHECKLIST & NGƯỠNG [MIN, MAX]
         ======================================================================== */}
      <Modal
        title={`Chi tiết Mẫu Checklist — ${selectedChecklist?.tenMau || ''}`}
        open={ckDetailModalOpen}
        onCancel={() => setCkDetailModalOpen(false)}
        footer={[
          canManageChecklist && selectedChecklist && (
            <Button
              key="clone"
              icon={<CopyOutlined />}
              onClick={() => {
                setCkDetailModalOpen(false);
                handleOpenChecklistEditor(selectedChecklist, true);
              }}
            >
              Sao chép tạo phiên bản mới
            </Button>
          ),
          <Button key="close" type="primary" onClick={() => setCkDetailModalOpen(false)}>
            Đóng
          </Button>,
        ]}
        width={880}
      >
        {selectedChecklist && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Mã mẫu">
                <Text strong code style={{ color: '#008080' }}>
                  {selectedChecklist.mauChecklistId}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Nhóm thiết bị áp dụng">
                <Tag color="geekblue">{selectedChecklist.tenNhomThietBi}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái hiệu lực">
                {(() => {
                  const meta = TrangThaiHieuLucMetaMap[
                    selectedChecklist.trangThaiHieuLuc
                  ] || {
                    text: selectedChecklist.trangThaiHieuLuc,
                    color: 'default',
                  };
                  return <Tag color={meta.color}>{meta.text}</Tag>;
                })()}
              </Descriptions.Item>
              <Descriptions.Item label="Chế độ bảo vệ tiêu chuẩn">
                {selectedChecklist.trangThaiHieuLuc === 'DangApDung' ||
                selectedChecklist.daKhoaChinhSua ? (
                  <Tag icon={<LockOutlined />} color="gold">
                    Đã khóa chỉnh sửa tiêu chuẩn & ngưỡng đo
                  </Tag>
                ) : (
                  <Tag color="green">Cho phép chỉnh sửa</Tag>
                )}
              </Descriptions.Item>
              {selectedChecklist.moTaTieuChuan && (
                <Descriptions.Item label="Mô tả tiêu chuẩn" span={2}>
                  {selectedChecklist.moTaTieuChuan}
                </Descriptions.Item>
              )}
            </Descriptions>

            <Table
              rowKey="hangMucId"
              size="small"
              pagination={false}
              dataSource={selectedChecklist.hangMuc}
              columns={[
                {
                  title: 'Thứ tự',
                  dataIndex: 'thuTuThucHien',
                  key: 'thuTuThucHien',
                  width: 70,
                  align: 'center' as const,
                },
                {
                  title: 'Cụm bộ phận',
                  dataIndex: 'nhomBoPhan',
                  key: 'nhomBoPhan',
                  width: 150,
                  render: (bp: string) => <Text strong>{bp}</Text>,
                },
                {
                  title: 'Nội dung kiểm tra',
                  dataIndex: 'noiDungCongViec',
                  key: 'noiDungCongViec',
                },
                {
                  title: 'Phương thức đánh giá',
                  dataIndex: 'kieuKetQua',
                  key: 'kieuKetQua',
                  width: 155,
                  render: (kieu: string) => (
                    <Tag color={kieu === 'NhapSoDo' ? 'purple' : 'blue'}>
                      {getKieuKetQuaLabel(kieu)}
                    </Tag>
                  ),
                },
                {
                  title: 'Ngưỡng tiêu chuẩn [Min, Max]',
                  key: 'nguong',
                  width: 195,
                  render: (_: any, r) =>
                    r.kieuKetQua === 'NhapSoDo' ? (
                      <Text strong code style={{ color: '#0f294a' }}>
                        [{r.giaTriMin ?? '-∞'}, {r.giaTriMax ?? '+∞'}]{' '}
                        {r.donViDo || ''}
                      </Text>
                    ) : (
                      <Text type="secondary">Đạt / Không đạt</Text>
                    ),
                },
                {
                  title: 'Tiêu chuẩn yêu cầu',
                  dataIndex: 'tieuChuanYeuCau',
                  key: 'tieuChuanYeuCau',
                },
              ]}
            />
          </Space>
        )}
      </Modal>

      {/* ========================================================================
          MODAL 4B: TẠO MỚI / CHỈNH SỬA MẪU CHECKLIST & HẠNG MỤC [MIN, MAX]
         ======================================================================== */}
      <Modal
        title={
          editingChecklist
            ? `Mẫu Checklist — ${editingChecklist.tenMau}`
            : 'Thiết lập Mẫu Checklist Bảo trì & Hạng mục Kiểm tra'
        }
        open={ckEditorOpen}
        onCancel={() => setCkEditorOpen(false)}
        footer={null}
        width={980}
        destroyOnClose
      >
        <Form form={ckForm} layout="vertical" onFinish={handleSaveChecklist}>
          {isCriteriaLockedInEditor && (
            <Alert
              type="warning"
              showIcon
              icon={<LockOutlined />}
              style={{ marginBottom: 16 }}
              message="Mẫu checklist đang ở trạng thái Đang áp dụng — Tự động khóa chỉnh sửa tiêu chuẩn và ngưỡng đo [Min, Max]"
              description="Để bảo toàn tính nhất quán cho lịch sử kiểm tra định kỳ, hệ thống tự động khóa chỉnh sửa các hạng mục tiêu chuẩn và ngưỡng đo [Min, Max] của mẫu đang áp dụng. Nếu cần thay đổi tiêu chuẩn hoặc ngưỡng đo, vui lòng chuyển mẫu hiện tại sang Ngừng áp dụng và bấm 'Tạo bản mới'."
            />
          )}

          <Row gutter={16}>
            <Col xs={24} sm={7}>
              <Form.Item
                name="mauChecklistId"
                label="Mã mẫu checklist"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã mẫu!' }]}
              >
                <Input
                  placeholder="VD: CK-CNC-DAILY"
                  disabled={Boolean(editingChecklist)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item
                name="tenMau"
                label="Tên mẫu checklist"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên mẫu!' }]}
              >
                <Input
                  placeholder="Nhập tên mẫu checklist bảo dưỡng"
                  disabled={Boolean(editingChecklist?.daKhoaChinhSua)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={7}>
              <Form.Item
                name="nhomThietBiId"
                label="Nhóm thiết bị áp dụng"
                rules={[{ required: true, message: 'Vui lòng chọn nhóm thiết bị!' }]}
              >
                <Select
                  disabled={isCriteriaLockedInEditor}
                  options={nhomThietBis.map((n) => ({
                    value: n.nhomThietBiId,
                    label: n.tenNhom,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="moTaTieuChuan" label="Mô tả quy chuẩn & lưu ý thực hiện">
            <Input
              placeholder="Nhập mô tả tóm tắt quy trình kiểm tra..."
              disabled={Boolean(editingChecklist?.daKhoaChinhSua)}
            />
          </Form.Item>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
            }}
          >
            <Text strong style={{ color: '#0f294a', fontSize: 14 }}>
              Danh sách Hạng mục Kiểm tra & Ngưỡng Tiêu chuẩn [Min, Max] ({ckItems.length})
            </Text>
            {!isCriteriaLockedInEditor && (
              <Button
                type="dashed"
                size="small"
                icon={<PlusOutlined />}
                onClick={handleAddCkItemRow}
              >
                Thêm hạng mục kiểm tra
              </Button>
            )}
          </div>

          <div
            style={{
              maxHeight: 400,
              overflowY: 'auto',
              paddingRight: 4,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {ckItems.map((item, idx) => {
              const isNumeric = item.kieuKetQua === 'NhapSoDo';
              return (
                <Card
                  key={idx}
                  size="small"
                  style={{
                    borderRadius: 8,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <Row gutter={[10, 10]} align="middle">
                    <Col xs={6} sm={2}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Thứ tự</div>
                      <InputNumber
                        size="small"
                        min={1}
                        style={{ width: '100%' }}
                        value={item.thuTuThucHien}
                        disabled={isCriteriaLockedInEditor}
                        onChange={(v) =>
                          handleUpdateCkItemField(idx, 'thuTuThucHien', Number(v || idx + 1))
                        }
                      />
                    </Col>

                    <Col xs={18} sm={5}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Cụm bộ phận *</div>
                      <Input
                        size="small"
                        placeholder="VD: Trục chính, Bôi trơn"
                        value={item.nhomBoPhan}
                        disabled={isCriteriaLockedInEditor}
                        onChange={(e) =>
                          handleUpdateCkItemField(idx, 'nhomBoPhan', e.target.value)
                        }
                      />
                    </Col>

                    <Col xs={24} sm={7}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        Nội dung công việc kiểm tra *
                      </div>
                      <Input
                        size="small"
                        placeholder="VD: Đo nhiệt độ vỏ trục chính"
                        value={item.noiDungCongViec}
                        disabled={isCriteriaLockedInEditor}
                        onChange={(e) =>
                          handleUpdateCkItemField(idx, 'noiDungCongViec', e.target.value)
                        }
                      />
                    </Col>

                    <Col xs={12} sm={4}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Kiểu đánh giá</div>
                      <Select
                        size="small"
                        style={{ width: '100%' }}
                        value={item.kieuKetQua}
                        disabled={isCriteriaLockedInEditor}
                        onChange={(v) => handleUpdateCkItemField(idx, 'kieuKetQua', v)}
                        options={Object.entries(KieuKetQuaLabelMap).map(([k, v]) => ({
                          value: k,
                          label: v,
                        }))}
                      />
                    </Col>

                    <Col xs={12} sm={6}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        Tiêu chuẩn yêu cầu đạt *
                      </div>
                      <Input
                        size="small"
                        placeholder="VD: Nhiệt độ nằm trong ngưỡng 20 - 45 độ C"
                        value={item.tieuChuanYeuCau}
                        disabled={isCriteriaLockedInEditor}
                        onChange={(e) =>
                          handleUpdateCkItemField(idx, 'tieuChuanYeuCau', e.target.value)
                        }
                      />
                    </Col>

                    {isNumeric && (
                      <>
                        <Col xs={8} sm={6}>
                          <div style={{ fontSize: 12, color: '#008080', fontWeight: 600 }}>
                            Ngưỡng tối thiểu (Min)
                          </div>
                          <InputNumber
                            size="small"
                            step={0.01}
                            style={{ width: '100%' }}
                            placeholder="Giá trị Min"
                            value={item.giaTriMin}
                            disabled={isCriteriaLockedInEditor}
                            onChange={(v) => handleUpdateCkItemField(idx, 'giaTriMin', v)}
                          />
                        </Col>
                        <Col xs={8} sm={6}>
                          <div style={{ fontSize: 12, color: '#008080', fontWeight: 600 }}>
                            Ngưỡng tối đa (Max)
                          </div>
                          <InputNumber
                            size="small"
                            step={0.01}
                            style={{ width: '100%' }}
                            placeholder="Giá trị Max"
                            value={item.giaTriMax}
                            disabled={isCriteriaLockedInEditor}
                            onChange={(v) => handleUpdateCkItemField(idx, 'giaTriMax', v)}
                          />
                        </Col>
                        <Col xs={8} sm={6}>
                          <div style={{ fontSize: 12, color: '#008080', fontWeight: 600 }}>
                            Đơn vị đo
                          </div>
                          <Input
                            size="small"
                            placeholder="VD: bar, Độ C, mm, A"
                            value={item.donViDo || ''}
                            disabled={isCriteriaLockedInEditor}
                            onChange={(e) =>
                              handleUpdateCkItemField(idx, 'donViDo', e.target.value)
                            }
                          />
                        </Col>
                      </>
                    )}

                    {!isCriteriaLockedInEditor && ckItems.length > 1 && (
                      <Col
                        xs={24}
                        sm={isNumeric ? 6 : 24}
                        style={{ textAlign: 'right' }}
                      >
                        <Button
                          size="small"
                          danger
                          type="text"
                          icon={<DeleteOutlined />}
                          onClick={() => handleRemoveCkItemRow(idx)}
                        >
                          Xóa dòng
                        </Button>
                      </Col>
                    )}
                  </Row>
                </Card>
              );
            })}
          </div>

          <Divider style={{ margin: '14px 0' }} />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            {editingChecklist && (
              <Button
                icon={<CopyOutlined />}
                onClick={() => handleOpenChecklistEditor(editingChecklist, true)}
              >
                Sao chép sang mẫu mới để sửa ngưỡng đo
              </Button>
            )}
            <Button onClick={() => setCkEditorOpen(false)}>Đóng</Button>
            {!isCriteriaLockedInEditor && (
              <Button
                type="primary"
                htmlType="submit"
                loading={ckSubmitting}
                style={{ backgroundColor: '#008080', borderColor: '#008080' }}
              >
                Lưu Mẫu Checklist
              </Button>
            )}
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 5: THÊM / SỬA DANH MỤC PHỤ TÙNG & MỨC TỒN TỐI THIỂU
         ======================================================================== */}
      <Modal
        title={
          editingPt
            ? `Cập nhật Phụ tùng — ${editingPt.tenPhuTung}`
            : 'Thêm Danh mục Phụ tùng Mới'
        }
        open={ptModalOpen}
        onCancel={() => setPtModalOpen(false)}
        footer={null}
        width={620}
        destroyOnClose
      >
        <Form form={ptForm} layout="vertical" onFinish={handleSavePhuTung}>
          <Row gutter={16}>
            <Col xs={24} sm={9}>
              <Form.Item
                name="phuTungId"
                label="Mã phụ tùng"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã phụ tùng!' }]}
              >
                <Input placeholder="VD: PT-VB-6205" disabled={Boolean(editingPt)} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={15}>
              <Form.Item
                name="tenPhuTung"
                label="Tên phụ tùng / vật tư"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên phụ tùng!' }]}
              >
                <Input placeholder="Nhập tên phụ tùng hoặc vật tư bảo trì" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="loaiPhuTung"
                label="Phân loại phụ tùng"
                rules={[{ required: true, message: 'Vui lòng chọn phân loại!' }]}
              >
                <Select
                  options={Object.entries(LoaiPhuTungMetaMap).map(([k, v]) => ({
                    value: k,
                    label: v.text,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="donViTinh"
                label="Đơn vị tính"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập đơn vị tính!' }]}
              >
                <Input placeholder="VD: Cái, Bộ, Lít, Sợi, Hộp" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="quyCach"
            label="Quy cách kỹ thuật"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập quy cách kỹ thuật!' }]}
          >
            <Input placeholder="VD: 25x52x15 mm, cấp chính xác C3" />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="soLuongTonHienCo"
                label="Số lượng tồn ban đầu"
                tooltip={
                  editingPt
                    ? 'Số lượng tồn hiện có chỉ biến động qua Phiếu bổ sung tồn kho, Kiểm kê hoặc Xuất dùng.'
                    : undefined
                }
              >
                <InputNumber
                  min={0}
                  step={1}
                  style={{ width: '100%' }}
                  disabled={Boolean(editingPt)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="mucTonToiThieu"
                label="Mức tồn kho tối thiểu (Ngưỡng cảnh báo)"
                rules={[{ required: true, message: 'Vui lòng nhập mức tồn tối thiểu!' }]}
              >
                <InputNumber min={0} step={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="moTa" label="Mô tả / Ghi chú sử dụng">
            <Input.TextArea rows={2} placeholder="Mô tả phạm vi máy móc sử dụng phụ tùng này..." />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setPtModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={ptSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              {editingPt ? 'Lưu thay đổi' : 'Thêm phụ tùng'}
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
