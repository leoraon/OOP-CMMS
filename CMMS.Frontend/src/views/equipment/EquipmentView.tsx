import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  Table,
  Button,
  Tag,
  Space,
  Modal,
  Form,
  AutoComplete,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Tabs,
  Descriptions,
  Typography,
  Alert,
  Tooltip,
  Popconfirm,
  Switch,
  Upload,
  Divider,
  Badge,
  message,
} from 'antd';
import {
  ToolOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  SearchOutlined,
  FilePdfOutlined,
  FileExcelOutlined,
  EyeOutlined,
  UploadOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  CloseCircleOutlined,
  PauseCircleOutlined,
  StopOutlined,
  BranchesOutlined,
  UnorderedListOutlined,
  SwapOutlined,
  HistoryOutlined,
  SettingOutlined,
  AppstoreAddOutlined,
  PictureOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { equipmentApi } from '../../api/equipmentApi';
import { catalogApi } from '../../api/catalogApi';
import { useAuthStore } from '../../store/authStore';
import {
  LoaiLenhMetaMap,
  MaQuyen,
  TinhTrangSauBaoTriMetaMap,
  getLoaiDonViLabel,
  getStatusMeta,
} from '../../types/common';
import {
  DonViDto,
  NhomThietBiDto,
  PhuTungDto,
} from '../../types/catalog';
import {
  DinhMucLinhKienDto,
  PhieuLyLichThietBiDto,
  ThietBiListDto,
  ThongSoThietBiDto,
} from '../../types/equipmentMaintenance';
import { AuthImage } from '../../components/AuthImage';
import { PdfViewerModal } from '../../components/PdfViewerModal';

const { Title, Text, Paragraph } = Typography;

function normalizeEquipmentTree(nodes: ThietBiListDto[]): ThietBiListDto[] {
  return nodes.map((n) => ({
    ...n,
    cumCon:
      n.cumCon && n.cumCon.length > 0 ? normalizeEquipmentTree(n.cumCon) : undefined,
  }));
}

function formatAgeDays(days: number): string {
  if (days <= 0) return 'Mới đưa vào sử dụng';
  const years = Math.floor(days / 365);
  const months = Math.floor((days % 365) / 30);
  if (years > 0 && months > 0) {
    return `${days.toLocaleString('vi-VN')} ngày (~${years} năm ${months} tháng)`;
  }
  if (years > 0) {
    return `${days.toLocaleString('vi-VN')} ngày (~${years} năm)`;
  }
  if (months > 0) {
    return `${days.toLocaleString('vi-VN')} ngày (~${months} tháng)`;
  }
  return `${days.toLocaleString('vi-VN')} ngày`;
}

export const EquipmentView: React.FC = () => {
  const { user, hasPermission } = useAuthStore();

  const canManageDevice = hasPermission(MaQuyen.DEVICE_MANAGE);
  const canManageBom = hasPermission(
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.STOCK_PROPOSAL_CREATE
  );
  const canViewEquipmentKpiCards = hasPermission(
    MaQuyen.KPI_MONITOR,
    MaQuyen.REPORT_VIEW_ALL,
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.WO_CREATE_DISPATCH
  );
  const isOperatorScope =
    hasPermission(MaQuyen.DEVICE_STATUS_VIEW, MaQuyen.REQUEST_CREATE) &&
    !hasPermission(
      MaQuyen.DEVICE_MANAGE,
      MaQuyen.WO_CREATE_DISPATCH,
      MaQuyen.WO_EXECUTE,
      MaQuyen.KPI_MONITOR,
      MaQuyen.REPORT_VIEW_ALL
    );
  const operatorDonViId = (user as any)?.donViId as string | undefined;

  // Dữ liệu danh sách & cây thiết bị
  const [treeData, setTreeData] = useState<ThietBiListDto[]>([]);
  const [flatData, setFlatData] = useState<ThietBiListDto[]>([]);
  const [allEquipmentCatalog, setAllEquipmentCatalog] = useState<ThietBiListDto[]>(
    []
  );
  const [donVis, setDonVis] = useState<DonViDto[]>([]);
  const [nhomThietBis, setNhomThietBis] = useState<NhomThietBiDto[]>([]);
  const [phuTungs, setPhuTungs] = useState<PhuTungDto[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Bộ lọc tìm kiếm (mặc định ưu tiên lọc theo đơn vị/dây chuyền trực thuộc nếu là Người dùng thiết bị)
  const [keyword, setKeyword] = useState<string>('');
  const [viTriId, setViTriId] = useState<string | undefined>(
    isOperatorScope && operatorDonViId ? operatorDonViId : undefined
  );
  const [hasAppliedOperatorUnit, setHasAppliedOperatorUnit] = useState<boolean>(
    Boolean(isOperatorScope && operatorDonViId)
  );
  const [boPhanId, setBoPhanId] = useState<string | undefined>(undefined);
  const [nhomId, setNhomId] = useState<string | undefined>(undefined);
  const [trangThai, setTrangThai] = useState<string | undefined>(undefined);

  // Modal Thêm / Cập nhật thiết bị (2 cấp cha - con)
  const [upsertModalOpen, setUpsertModalOpen] = useState<boolean>(false);
  const [editingDevice, setEditingDevice] = useState<ThietBiListDto | null>(null);
  const [upsertSubmitting, setUpsertSubmitting] = useState<boolean>(false);
  const [selectedParentIdInForm, setSelectedParentIdInForm] = useState<
    string | undefined
  >(undefined);
  const [upsertForm] = Form.useForm();

  // Modal Cập nhật nhanh trạng thái vận hành
  const [statusModalOpen, setStatusModalOpen] = useState<boolean>(false);
  const [statusTarget, setStatusTarget] = useState<ThietBiListDto | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState<boolean>(false);
  const [statusForm] = Form.useForm();

  // Modal Hồ sơ kỹ thuật & Phiếu lý lịch thiết bị (BM-01)
  const [cardModalOpen, setCardModalOpen] = useState<boolean>(false);
  const [cardLoading, setCardLoading] = useState<boolean>(false);
  const [activeCardTab, setActiveCardTab] = useState<string>('general');
  const [deviceCard, setDeviceCard] = useState<PhieuLyLichThietBiDto | null>(null);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [imageVersion, setImageVersion] = useState<number>(0);

  // Form Thông số kỹ thuật trong Hồ sơ thiết bị
  const [editingSpec, setEditingSpec] = useState<ThongSoThietBiDto | null>(null);
  const [specSubmitting, setSpecSubmitting] = useState<boolean>(false);
  const [specForm] = Form.useForm();

  // Form Định mức linh kiện theo thiết bị
  const [bomSubmitting, setBomSubmitting] = useState<boolean>(false);
  const [bomForm] = Form.useForm();

  // Modal Xem trực tiếp PDF hướng dẫn vận hành
  const [pdfModalOpen, setPdfModalOpen] = useState<boolean>(false);
  const [pdfTitle, setPdfTitle] = useState<string>('');
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [pdfFileName, setPdfFileName] = useState<string>('');

  const loadMasterFilters = async () => {
    try {
      const [dvRes, nhomRes, ptRes, allTbRes] = await Promise.all([
        catalogApi.getDonVis(),
        catalogApi.getNhomThietBis(),
        canManageBom ? catalogApi.getPhuTungs() : Promise.resolve(null),
        equipmentApi.search(),
      ]);
      if (dvRes.success && dvRes.data) setDonVis(dvRes.data);
      if (nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
      if (ptRes && ptRes.success && ptRes.data) setPhuTungs(ptRes.data);
      if (allTbRes.success && allTbRes.data) setAllEquipmentCatalog(allTbRes.data);
    } catch (err) {
      console.error('Lỗi tải danh mục bộ lọc:', err);
    }
  };

  const loadEquipmentData = async (overrides?: {
    keyword?: string;
    viTriId?: string;
    boPhanId?: string;
    nhomId?: string;
    trangThai?: string;
  }) => {
    setLoading(true);
    try {
      const params = {
        keyword:
          (overrides && 'keyword' in overrides ? overrides.keyword : keyword)?.trim() ||
          undefined,
        viTriId: overrides && 'viTriId' in overrides ? overrides.viTriId : viTriId,
        boPhanId: overrides && 'boPhanId' in overrides ? overrides.boPhanId : boPhanId,
        nhomId: overrides && 'nhomId' in overrides ? overrides.nhomId : nhomId,
        trangThai:
          overrides && 'trangThai' in overrides ? overrides.trangThai : trangThai,
      };
      const [treeRes, flatRes] = await Promise.all([
        equipmentApi.getTree(params),
        equipmentApi.search(params),
      ]);
      if (treeRes.success && treeRes.data) {
        setTreeData(normalizeEquipmentTree(treeRes.data));
      }
      if (flatRes.success && flatRes.data) {
        setFlatData(flatRes.data);
        if (!params.keyword && !params.viTriId && !params.boPhanId && !params.nhomId && !params.trangThai) {
          setAllEquipmentCatalog(flatRes.data);
        }
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách thiết bị.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMasterFilters();
  }, []);

  useEffect(() => {
    if (isOperatorScope && operatorDonViId && !hasAppliedOperatorUnit) {
      setViTriId(operatorDonViId);
      setHasAppliedOperatorUnit(true);
    }
  }, [isOperatorScope, operatorDonViId, hasAppliedOperatorUnit]);

  useEffect(() => {
    loadEquipmentData();
  }, [viTriId, boPhanId, nhomId, trangThai]);

  // Thống kê nhanh 5 trạng thái vận hành
  const stats = useMemo(() => {
    return {
      total: flatData.length,
      dangHoatDong: flatData.filter((x) => x.trangThaiVanHanh === 'DangHoatDong').length,
      dangBaoTri: flatData.filter((x) => x.trangThaiVanHanh === 'DangBaoTri').length,
      dungDoSuCo: flatData.filter((x) => x.trangThaiVanHanh === 'DungDoSuCo').length,
      duPhong: flatData.filter((x) => x.trangThaiVanHanh === 'DuPhong').length,
      ngungSuDung: flatData.filter((x) => x.trangThaiVanHanh === 'NgungSuDung').length,
    };
  }, [flatData]);

  // Danh sách các máy chính (cấp 1) để chọn làm Thiết bị cha cho Cụm chi tiết con (cấp 2)
  const parentCandidates = useMemo(() => {
    return flatData.filter(
      (t) =>
        !t.thietBiChaId &&
        t.trangThaiVanHanh !== 'NgungSuDung' &&
        t.thietBiId !== editingDevice?.thietBiId
    );
  }, [flatData, editingDevice]);

  // Lọc danh sách Nhóm thiết bị khớp với cấp máy (Máy chính cấp 1 vs Cụm chi tiết cấp 2)
  const availableGroupsForForm = useMemo(() => {
    const isSubAssembly = Boolean(selectedParentIdInForm);
    return nhomThietBis.filter((n) => n.laCumChiTiet === isSubAssembly);
  }, [nhomThietBis, selectedParentIdInForm]);

  // Danh sách gợi ý tự động (AutoComplete) khi gõ mã máy, tên máy, model, số serial
  const autoCompleteOptions = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const source = allEquipmentCatalog.length > 0 ? allEquipmentCatalog : flatData;
    const matched = source.filter((tb) => {
      if (!q) return true;
      return (
        tb.thietBiId.toLowerCase().includes(q) ||
        tb.tenThietBi.toLowerCase().includes(q) ||
        (tb.model && tb.model.toLowerCase().includes(q)) ||
        (tb.serial && tb.serial.toLowerCase().includes(q)) ||
        (tb.nhaSanXuat && tb.nhaSanXuat.toLowerCase().includes(q))
      );
    });

    return matched.slice(0, 10).map((tb) => {
      const statusMeta = getStatusMeta(tb.trangThaiVanHanh);
      return {
        value: tb.thietBiId,
        label: (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 0',
              gap: 8,
            }}
          >
            <div style={{ overflow: 'hidden' }}>
              <div>
                <Text strong style={{ color: '#008080' }}>
                  {tb.thietBiId}
                </Text>{' '}
                — <Text strong>{tb.tenThietBi}</Text>
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Model: {tb.model || '—'} | Serial: {tb.serial || '—'} | Vị trí:{' '}
                {tb.tenViTriLapDat || '—'}
              </div>
            </div>
            <Tag color={statusMeta.color} style={{ margin: 0, flexShrink: 0 }}>
              {statusMeta.text}
            </Tag>
          </div>
        ),
      };
    });
  }, [keyword, allEquipmentCatalog, flatData]);

  const handleResetFilters = () => {
    setKeyword('');
    setViTriId(undefined);
    setBoPhanId(undefined);
    setNhomId(undefined);
    setTrangThai(undefined);
    loadEquipmentData({
      keyword: '',
      viTriId: undefined,
      boPhanId: undefined,
      nhomId: undefined,
      trangThai: undefined,
    });
  };

  // ============================================================================
  // 1. THÊM / SỬA HỒ SƠ THIẾT BỊ (2 CẤP CHA - CON)
  // ============================================================================
  const handleOpenUpsertModal = async (
    device?: ThietBiListDto | null,
    defaultParent?: ThietBiListDto | null
  ) => {
    setEditingDevice(device || null);
    upsertForm.resetFields();

    if (device) {
      const parentId = device.thietBiChaId || undefined;
      setSelectedParentIdInForm(parentId);
      let congDung = '';
      let luuY = '';
      try {
        const res = await equipmentApi.getPhieuLyLich(device.thietBiId);
        if (res.success && res.data) {
          congDung = res.data.congDungMoTa;
          luuY = res.data.luuYAnToan || '';
        }
      } catch {
        // ignore
      }
      upsertForm.setFieldsValue({
        thietBiId: device.thietBiId,
        tenThietBi: device.tenThietBi,
        thietBiChaId: parentId,
        nhomThietBiId: device.nhomThietBiId,
        viTriLapDatId: device.viTriLapDatId,
        boPhanQuanLyId: device.boPhanQuanLyId,
        model: device.model,
        serial: device.serial,
        nhaSanXuat: device.nhaSanXuat,
        ngayDuaVaoSuDung: dayjs(device.ngayDuaVaoSuDung),
        chuKyBaoTriKhuyenNghiNgay: device.chuKyBaoTriKhuyenNghiNgay,
        trangThaiVanHanh: device.trangThaiVanHanh,
        congDungMoTa: congDung,
        luuYAnToan: luuY,
      });
    } else {
      const parentId = defaultParent?.thietBiChaId
        ? undefined
        : defaultParent?.thietBiId || undefined;
      setSelectedParentIdInForm(parentId);
      const matchingGroups = nhomThietBis.filter(
        (n) => n.laCumChiTiet === Boolean(parentId)
      );
      upsertForm.setFieldsValue({
        thietBiChaId: parentId,
        nhomThietBiId: matchingGroups[0]?.nhomThietBiId,
        viTriLapDatId: defaultParent?.viTriLapDatId || donVis[0]?.donViId,
        boPhanQuanLyId: defaultParent?.boPhanQuanLyId || donVis[0]?.donViId,
        ngayDuaVaoSuDung: dayjs(),
        chuKyBaoTriKhuyenNghiNgay: 30,
        trangThaiVanHanh: 'DangHoatDong',
      });
    }
    setUpsertModalOpen(true);
  };

  const handleParentChangeInForm = (parentId?: string) => {
    setSelectedParentIdInForm(parentId);
    const matchingGroups = nhomThietBis.filter(
      (n) => n.laCumChiTiet === Boolean(parentId)
    );
    const currentGroup = upsertForm.getFieldValue('nhomThietBiId');
    if (!matchingGroups.some((g) => g.nhomThietBiId === currentGroup)) {
      upsertForm.setFieldValue('nhomThietBiId', matchingGroups[0]?.nhomThietBiId);
    }
    if (parentId) {
      const parentDevice = flatData.find((x) => x.thietBiId === parentId);
      if (parentDevice) {
        upsertForm.setFieldsValue({
          viTriLapDatId: parentDevice.viTriLapDatId,
          boPhanQuanLyId: parentDevice.boPhanQuanLyId,
        });
      }
    }
  };

  const handleSaveDevice = async (values: any) => {
    setUpsertSubmitting(true);
    try {
      const payload = {
        thietBiId: values.thietBiId.trim(),
        tenThietBi: values.tenThietBi.trim(),
        thietBiChaId: values.thietBiChaId || null,
        nhomThietBiId: values.nhomThietBiId,
        viTriLapDatId: values.viTriLapDatId,
        boPhanQuanLyId: values.boPhanQuanLyId,
        model: values.model.trim(),
        serial: values.serial.trim(),
        nhaSanXuat: values.nhaSanXuat.trim(),
        ngayDuaVaoSuDung: values.ngayDuaVaoSuDung.format('YYYY-MM-DD'),
        chuKyBaoTriKhuyenNghiNgay: Number(values.chuKyBaoTriKhuyenNghiNgay || 30),
        congDungMoTa: values.congDungMoTa.trim(),
        luuYAnToan: values.luuYAnToan?.trim() || null,
        trangThaiVanHanh: values.trangThaiVanHanh,
      };
      const res = editingDevice
        ? await equipmentApi.update(editingDevice.thietBiId, payload)
        : await equipmentApi.create(payload);
      if (res.success) {
        message.success(
          res.message ||
            (editingDevice
              ? 'Cập nhật hồ sơ thiết bị thành công.'
              : 'Thêm thiết bị mới thành công.')
        );
        setUpsertModalOpen(false);
        loadEquipmentData();
      } else {
        message.error(res.message || 'Không thể lưu hồ sơ thiết bị.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu hồ sơ thiết bị.');
    } finally {
      setUpsertSubmitting(false);
    }
  };

  const handleDeleteDevice = async (device: ThietBiListDto) => {
    try {
      const res = await equipmentApi.delete(device.thietBiId);
      if (res.success) {
        message.success(res.message || `Đã xóa thiết bị ${device.tenThietBi}.`);
        loadEquipmentData();
      } else {
        message.error(res.message || 'Không thể xóa thiết bị.');
      }
    } catch (err: any) {
      message.error(
        err.response?.data?.message ||
          'Không thể xóa thiết bị đang có cụm con hoặc đã có lịch sử bảo trì.'
      );
    }
  };

  // ============================================================================
  // 2. CẬP NHẬT TRẠNG THÁI VẬN HÀNH
  // ============================================================================
  const handleOpenStatusModal = (device: ThietBiListDto) => {
    setStatusTarget(device);
    statusForm.setFieldsValue({ trangThaiVanHanh: device.trangThaiVanHanh });
    setStatusModalOpen(true);
  };

  const handleUpdateStatus = async (values: { trangThaiVanHanh: string }) => {
    if (!statusTarget) return;
    setStatusSubmitting(true);
    try {
      const res = await equipmentApi.updateTrangThai(
        statusTarget.thietBiId,
        values.trangThaiVanHanh
      );
      if (res.success) {
        message.success('Đã cập nhật trạng thái vận hành thiết bị.');
        setStatusModalOpen(false);
        loadEquipmentData();
        if (deviceCard?.thongTinChung.thietBiId === statusTarget.thietBiId) {
          refreshDeviceCard(statusTarget.thietBiId);
        }
      } else {
        message.error(res.message || 'Không thể cập nhật trạng thái.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật trạng thái thiết bị.');
    } finally {
      setStatusSubmitting(false);
    }
  };

  // ============================================================================
  // 3. HỒ SƠ KỸ THUẬT & PHIẾU LÝ LỊCH THIẾT BỊ (BM-01), THÔNG SỐ, ĐỊNH MỨC, LỊCH SỬ
  // ============================================================================
  const refreshDeviceCard = async (thietBiId: string) => {
    setCardLoading(true);
    try {
      const res = await equipmentApi.getPhieuLyLich(thietBiId);
      if (res.success && res.data) {
        setDeviceCard(res.data);
      } else {
        message.error(res.message || 'Không thể tải phiếu lý lịch thiết bị.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi tải hồ sơ kỹ thuật thiết bị.');
    } finally {
      setCardLoading(false);
    }
  };

  const handleOpenDeviceCard = async (thietBiId: string, initialTab = 'general') => {
    setActiveCardTab(initialTab);
    setEditingSpec(null);
    specForm.resetFields();
    bomForm.resetFields();
    setCardModalOpen(true);
    await refreshDeviceCard(thietBiId);
  };

  const handleExportDeviceCard = async (format: 'pdf' | 'excel') => {
    if (!deviceCard) return;
    const id = deviceCard.thongTinChung.thietBiId;
    setExportingFormat(format);
    try {
      const ok = await equipmentApi.exportPhieuLyLich(id, format);
      if (ok) {
        message.success(
          `Đã xuất Phiếu lý lịch thiết bị (BM-01) định dạng ${format.toUpperCase()}.`
        );
      } else {
        message.error('Không thể xuất Phiếu lý lịch thiết bị.');
      }
    } finally {
      setExportingFormat(null);
    }
  };

  const handleOpenPdfViewer = (device: ThietBiListDto) => {
    setPdfTitle(`Tài liệu Hướng dẫn Vận hành — ${device.tenThietBi} (${device.thietBiId})`);
    setPdfUrl(equipmentApi.getTaiLieuUrl(device.thietBiId));
    setPdfFileName(`HuongDan_${device.thietBiId}.pdf`);
    setPdfModalOpen(true);
  };

  const handleUploadImage = async (file: File) => {
    if (!deviceCard) return false;
    const id = deviceCard.thongTinChung.thietBiId;
    try {
      const res = await equipmentApi.uploadAnh(id, file);
      if (res.success) {
        message.success(res.message || 'Đã cập nhật ảnh đại diện thiết bị.');
        setImageVersion((v) => v + 1);
        await refreshDeviceCard(id);
        loadEquipmentData();
      } else {
        message.error(res.message || 'Tải ảnh không thành công.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải ảnh thiết bị.');
    }
    return false;
  };

  const handleUploadPdf = async (file: File) => {
    if (!deviceCard) return false;
    const id = deviceCard.thongTinChung.thietBiId;
    try {
      const res = await equipmentApi.uploadPdf(id, file);
      if (res.success) {
        message.success(res.message || 'Đã cập nhật tài liệu PDF hướng dẫn vận hành.');
        await refreshDeviceCard(id);
        loadEquipmentData();
      } else {
        message.error(res.message || 'Tải tài liệu PDF không thành công.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải tài liệu PDF.');
    }
    return false;
  };

  // Thêm / Sửa / Xóa Thông số kỹ thuật
  const handleSaveSpec = async (values: {
    tenThongSo: string;
    giaTri: string;
    donViDo?: string;
    moTa?: string;
  }) => {
    if (!deviceCard) return;
    const id = deviceCard.thongTinChung.thietBiId;
    setSpecSubmitting(true);
    try {
      const payload = {
        tenThongSo: values.tenThongSo.trim(),
        giaTri: values.giaTri.trim(),
        donViDo: values.donViDo?.trim() || null,
        moTa: values.moTa?.trim() || null,
      };
      const res = editingSpec
        ? await equipmentApi.updateThongSo(editingSpec.thongSoId, payload)
        : await equipmentApi.addThongSo(id, payload);
      if (res.success) {
        message.success(
          res.message ||
            (editingSpec
              ? 'Đã cập nhật thông số kỹ thuật.'
              : 'Đã thêm thông số kỹ thuật.')
        );
        setEditingSpec(null);
        specForm.resetFields();
        await refreshDeviceCard(id);
      } else {
        message.error(res.message || 'Không thể lưu thông số kỹ thuật.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu thông số kỹ thuật.');
    } finally {
      setSpecSubmitting(false);
    }
  };

  const handleEditSpecRow = (spec: ThongSoThietBiDto) => {
    setEditingSpec(spec);
    specForm.setFieldsValue({
      tenThongSo: spec.tenThongSo,
      giaTri: spec.giaTri,
      donViDo: spec.donViDo || '',
      moTa: spec.moTa || '',
    });
  };

  const handleDeleteSpec = async (thongSoId: number) => {
    if (!deviceCard) return;
    try {
      const res = await equipmentApi.deleteThongSo(thongSoId);
      if (res.success) {
        message.success('Đã xóa thông số kỹ thuật.');
        await refreshDeviceCard(deviceCard.thongTinChung.thietBiId);
      } else {
        message.error(res.message || 'Không thể xóa thông số.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xóa thông số kỹ thuật.');
    }
  };

  // Thêm / Cập nhật / Xóa Định mức linh kiện theo thiết bị
  const handleSaveBom = async (values: {
    phuTungId: string;
    soLuongDinhMuc: number;
    viTriLapDat?: string;
    thayTheDinhKy?: boolean;
  }) => {
    if (!deviceCard) return;
    const id = deviceCard.thongTinChung.thietBiId;
    setBomSubmitting(true);
    try {
      const res = await equipmentApi.upsertDinhMuc({
        thietBiId: id,
        phuTungId: values.phuTungId,
        soLuongDinhMuc: Number(values.soLuongDinhMuc || 1),
        thayTheDinhKy: Boolean(values.thayTheDinhKy),
        viTriLapDat: values.viTriLapDat?.trim() || null,
      });
      if (res.success) {
        message.success(res.message || 'Đã lưu định mức linh kiện cho thiết bị.');
        bomForm.resetFields();
        bomForm.setFieldsValue({ soLuongDinhMuc: 1, thayTheDinhKy: true });
        await refreshDeviceCard(id);
      } else {
        message.error(res.message || 'Không thể lưu định mức linh kiện.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu định mức linh kiện.');
    } finally {
      setBomSubmitting(false);
    }
  };

  const handleEditBomRow = (bom: DinhMucLinhKienDto) => {
    bomForm.setFieldsValue({
      phuTungId: bom.phuTungId,
      soLuongDinhMuc: bom.soLuongDinhMuc,
      viTriLapDat: bom.viTriLapDat || '',
      thayTheDinhKy: bom.thayTheDinhKy,
    });
  };

  const handleDeleteBom = async (dinhMucId: number) => {
    if (!deviceCard) return;
    try {
      const res = await equipmentApi.deleteDinhMuc(dinhMucId);
      if (res.success) {
        message.success('Đã xóa định mức linh kiện.');
        await refreshDeviceCard(deviceCard.thongTinChung.thietBiId);
      } else {
        message.error(res.message || 'Không thể xóa định mức.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xóa định mức linh kiện.');
    }
  };

  // ============================================================================
  // CẤU HÌNH CỘT BẢNG THIẾT BỊ 2 CẤP
  // ============================================================================
  const hasActiveFilter = Boolean(
    keyword.trim() || viTriId || boPhanId || nhomId || trangThai
  );
  const tableDataSource = useMemo(() => {
    if (!hasActiveFilter) return treeData;
    const norm = (s?: string | null) =>
      (s || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');
    const tokens = norm(keyword).split(/\s+/).filter(Boolean);
    const pool =
      allEquipmentCatalog.length > 0 && !viTriId && !boPhanId && !nhomId && !trangThai
        ? allEquipmentCatalog
        : flatData;
    if (tokens.length === 0) return flatData;
    return pool.filter((tb) => {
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
      ].map(norm);
      return tokens.every((tk) => fields.some((f) => f.includes(tk)));
    });
  }, [
    hasActiveFilter,
    treeData,
    flatData,
    allEquipmentCatalog,
    keyword,
    viTriId,
    boPhanId,
    nhomId,
    trangThai,
  ]);

  const columns = [
    {
      title: 'Mã thiết bị',
      dataIndex: 'thietBiId',
      key: 'thietBiId',
      width: 165,
      render: (id: string, record: ThietBiListDto) => (
        <Space direction="vertical" size={0}>
          <Text strong code style={{ color: '#008080', fontSize: 13 }}>
            {id}
          </Text>
          {record.thietBiChaId ? (
            <Text type="secondary" style={{ fontSize: 11 }}>
              ↳ Cụm thuộc: {record.thietBiChaId}
            </Text>
          ) : (
            <Tag color="geekblue" style={{ fontSize: 11, marginTop: 2 }}>
              Thiết bị chính
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Tên thiết bị & Định danh kỹ thuật',
      dataIndex: 'tenThietBi',
      key: 'tenThietBi',
      render: (name: string, record: ThietBiListDto) => (
        <div>
          <Text strong style={{ color: '#0f294a', fontSize: 14 }}>
            {name}
          </Text>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Model: <Text strong>{record.model}</Text> | Serial:{' '}
            <Text code>{record.serial}</Text> | Hãng SX: {record.nhaSanXuat}
          </div>
        </div>
      ),
    },
    {
      title: 'Nhóm thiết bị',
      dataIndex: 'tenNhomThietBi',
      key: 'tenNhomThietBi',
      width: 170,
      render: (nhom: string) => <Tag color="cyan">{nhom}</Tag>,
    },
    {
      title: 'Vị trí lắp đặt & Bộ phận quản lý',
      key: 'location',
      width: 225,
      render: (_: any, record: ThietBiListDto) => (
        <Space direction="vertical" size={2}>
          <div style={{ fontSize: 13 }}>
            <Text type="secondary">Vị trí:</Text>{' '}
            <Text strong>{record.tenViTriLapDat}</Text>
          </div>
          <div style={{ fontSize: 12 }}>
            <Text type="secondary">Quản lý:</Text> <Text>{record.tenBoPhanQuanLy}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: 'Đưa vào sử dụng & Tuổi thọ',
      key: 'age',
      width: 195,
      render: (_: any, record: ThietBiListDto) => (
        <Space direction="vertical" size={2}>
          <Text style={{ fontSize: 13 }}>
            Ngày: {dayjs(record.ngayDuaVaoSuDung).format('DD/MM/YYYY')}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Tuổi thọ: <Text strong>{record.tuoiThoNgay.toLocaleString('vi-VN')} ngày</Text>
          </Text>
        </Space>
      ),
    },
    {
      title: 'Trạng thái vận hành',
      dataIndex: 'trangThaiVanHanh',
      key: 'trangThaiVanHanh',
      width: 155,
      render: (st: string) => {
        const meta = getStatusMeta(st);
        return (
          <Tag color={meta.color} style={{ fontWeight: 600 }}>
            {meta.text}
          </Tag>
        );
      },
    },
    {
      title: 'Ảnh / Tài liệu',
      key: 'media',
      width: 115,
      align: 'center' as const,
      render: (_: any, record: ThietBiListDto) => (
        <Space size={8}>
          {record.duongDanAnh ? (
            <Tooltip title="Xem ảnh đại diện thiết bị">
              <AuthImage
                src={`${equipmentApi.getAnhUrl(record.thietBiId)}?v=${imageVersion}`}
                alt={record.tenThietBi}
                width={34}
                height={34}
                style={{ borderRadius: 6, cursor: 'pointer', objectFit: 'cover' }}
                preview={true}
              />
            </Tooltip>
          ) : (
            <Text type="secondary" style={{ fontSize: 11 }}>
              —
            </Text>
          )}
          {record.duongDanTaiLieu && (
            <Tooltip title="Xem trực tiếp tài liệu PDF hướng dẫn vận hành">
              <Button
                type="text"
                size="small"
                icon={<FilePdfOutlined style={{ color: '#ef4444', fontSize: 18 }} />}
                onClick={() => handleOpenPdfViewer(record)}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 280,
      render: (_: any, record: ThietBiListDto) => (
        <Space wrap size={6}>
          <Button
            type="primary"
            size="small"
            icon={<EyeOutlined />}
            style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            onClick={() => handleOpenDeviceCard(record.thietBiId, 'general')}
          >
            Lý lịch (BM-01)
          </Button>

          {canManageDevice && !record.thietBiChaId && (
            <Tooltip title="Thêm cụm chi tiết con trực thuộc máy này">
              <Button
                size="small"
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() => handleOpenUpsertModal(null, record)}
              >
                Cụm con
              </Button>
            </Tooltip>
          )}

          {canManageDevice && (
            <>
              <Tooltip title="Sửa thông tin định danh">
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => handleOpenUpsertModal(record)}
                />
              </Tooltip>
              <Tooltip title="Đổi trạng thái vận hành">
                <Button
                  size="small"
                  icon={<SwapOutlined />}
                  onClick={() => handleOpenStatusModal(record)}
                />
              </Tooltip>
              <Popconfirm
                title={`Xóa thiết bị "${record.tenThietBi}"?`}
                description="Hệ thống chặn xóa máy cha khi còn cụm con hoặc thiết bị đã có lịch sử bảo trì."
                onConfirm={() => handleDeleteDevice(record)}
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
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Tiêu đề trang */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0, color: '#0f294a' }}>
            Tài sản thiết bị
          </Title>
          <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
            {isOperatorScope
              ? 'Tra cứu thông số vận hành, tài liệu hướng dẫn và tình trạng hoạt động của thiết bị.'
              : 'Quản lý hồ sơ kỹ thuật thiết bị 2 cấp cha – con, bảng thông số vận hành, ảnh đại diện & tài liệu hướng dẫn PDF, định mức linh kiện theo máy và lịch sử sửa chữa – thay thế phụ tùng.'}
          </Paragraph>
        </div>

        {canManageDevice && (
          <Button
            type="primary"
            size="large"
            icon={<PlusOutlined />}
            style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            onClick={() => handleOpenUpsertModal(null)}
          >
            Thêm thiết bị / Cụm chi tiết
          </Button>
        )}
      </div>

      {/* Khối KPI 5 Trạng thái vận hành thiết bị (Chỉ hiển thị cho Quản lý nhà máy & Trưởng bộ phận bảo trì) */}
      {canViewEquipmentKpiCards && (
        <Row gutter={[12, 12]}>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" style={{ borderRadius: 8, textAlign: 'center' }}>
              <Statistic
                title="Tổng thiết bị & cụm"
                value={stats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" style={{ borderRadius: 8, textAlign: 'center' }}>
              <Statistic
                title="Đang hoạt động"
                value={stats.dangHoatDong}
                prefix={<CheckCircleOutlined />}
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" style={{ borderRadius: 8, textAlign: 'center' }}>
              <Statistic
                title="Đang bảo trì"
                value={stats.dangBaoTri}
                prefix={<SyncOutlined spin={stats.dangBaoTri > 0} />}
                valueStyle={{ color: '#fa8c16', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" style={{ borderRadius: 8, textAlign: 'center' }}>
              <Statistic
                title="Dừng do sự cố"
                value={stats.dungDoSuCo}
                prefix={<CloseCircleOutlined />}
                valueStyle={{ color: '#f5222d', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" style={{ borderRadius: 8, textAlign: 'center' }}>
              <Statistic
                title="Dự phòng"
                value={stats.duPhong}
                prefix={<PauseCircleOutlined />}
                valueStyle={{ color: '#1890ff', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" style={{ borderRadius: 8, textAlign: 'center' }}>
              <Statistic
                title="Ngừng sử dụng"
                value={stats.ngungSuDung}
                prefix={<StopOutlined />}
                valueStyle={{ color: '#8c8c8c', fontWeight: 700 }}
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* Khối Bộ lọc tra cứu */}
      <Card
        style={{ borderRadius: 10 }}
        title={
          <Space>
            <SearchOutlined style={{ color: '#008080' }} />
            <span>Bộ lọc tra cứu hồ sơ thiết bị</span>
          </Space>
        }
        extra={
          <Space wrap>
            {isOperatorScope && operatorDonViId && viTriId !== operatorDonViId && (
              <Button
                type="dashed"
                onClick={() => setViTriId(operatorDonViId)}
              >
                Thiết bị đơn vị của tôi
              </Button>
            )}
            <Button icon={<ReloadOutlined />} onClick={handleResetFilters}>
              {isOperatorScope ? 'Xem toàn xưởng' : 'Đặt lại'}
            </Button>
          </Space>
        }
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={12} md={6}>
            <Input
              value={keyword}
              placeholder="Gõ mã máy, tên máy, model, serial để tìm..."
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              onChange={(e) => {
                const val = e.target.value;
                setKeyword(val);
                if (!val.trim()) {
                  loadEquipmentData({ keyword: '' });
                }
              }}
              onPressEnter={() => loadEquipmentData({ keyword })}
              allowClear
            />
          </Col>
          <Col xs={24} sm={12} md={4}>
            <Select
              style={{ width: '100%' }}
              placeholder="-- Vị trí lắp đặt --"
              value={viTriId}
              onChange={(v) => setViTriId(v)}
              allowClear
              options={donVis.map((d) => ({
                value: d.donViId,
                label: `${d.tenDonVi}`,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={4}>
            <Select
              style={{ width: '100%' }}
              placeholder="-- Bộ phận quản lý --"
              value={boPhanId}
              onChange={(v) => setBoPhanId(v)}
              allowClear
              options={donVis.map((d) => ({
                value: d.donViId,
                label: `${d.tenDonVi}`,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={4}>
            <Select
              style={{ width: '100%' }}
              placeholder="-- Nhóm thiết bị --"
              value={nhomId}
              onChange={(v) => setNhomId(v)}
              allowClear
              options={nhomThietBis.map((n) => ({
                value: n.nhomThietBiId,
                label: `${n.tenNhom}`,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={4}>
            <Select
              style={{ width: '100%' }}
              placeholder="-- Trạng thái vận hành --"
              value={trangThai}
              onChange={(v) => setTrangThai(v)}
              allowClear
              options={[
                'DangHoatDong',
                'DangBaoTri',
                'DungDoSuCo',
                'DuPhong',
                'NgungSuDung',
              ].map((s) => {
                const meta = getStatusMeta(s);
                return {
                  value: s,
                  label: meta.text,
                };
              })}
            />
          </Col>
          <Col xs={24} sm={12} md={2}>
            <Button
              type="primary"
              icon={<SearchOutlined />}
              block
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
              onClick={() => loadEquipmentData()}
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
          dataSource={tableDataSource}
          loading={loading}
          childrenColumnName="cumCon"
          defaultExpandAllRows={true}
          key={`${treeData.length}-${hasActiveFilter}`}
          pagination={{ pageSize: 12, showSizeChanger: true }}
          scroll={{ x: 1200 }}
        />
      </Card>

      {/* ========================================================================
          MODAL 1: THÊM / SỬA HỒ SƠ THIẾT BỊ (2 CẤP CHA - CON)
         ======================================================================== */}
      <Modal
        title={
          editingDevice
            ? `Cập nhật Hồ sơ Kỹ thuật Thiết bị — ${editingDevice.tenThietBi}`
            : 'Thêm Hồ sơ Thiết bị / Cụm Chi tiết Mới'
        }
        open={upsertModalOpen}
        onCancel={() => setUpsertModalOpen(false)}
        footer={null}
        width={760}
        destroyOnClose
      >
        <Form form={upsertForm} layout="vertical" onFinish={handleSaveDevice}>
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="thietBiId"
                label="Mã thiết bị"
                rules={[{ required: true, message: 'Vui lòng nhập mã thiết bị!' }]}
              >
                <Input
                  placeholder="VD: TB-CNC-05 hoặc CUM-SP-03"
                  disabled={Boolean(editingDevice)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={16}>
              <Form.Item
                name="tenThietBi"
                label="Tên thiết bị / cụm chi tiết"
                rules={[{ required: true, message: 'Vui lòng nhập tên thiết bị!' }]}
              >
                <Input placeholder="Nhập tên đầy đủ của máy hoặc cụm bộ phận" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="thietBiChaId"
                label="Cấu trúc phân cấp (Máy chính / Cụm con)"
                tooltip="Để trống nếu là Thiết bị chính (Cấp 1). Chọn thiết bị cha nếu đây là Cụm bộ phận con (Cấp 2)."
              >
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="-- Thiết bị chính độc lập (Cấp 1) --"
                  onChange={handleParentChangeInForm}
                  options={parentCandidates.map((p) => ({
                    value: p.thietBiId,
                    label: `Thuộc máy cha: ${p.thietBiId} — ${p.tenThietBi}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="nhomThietBiId"
                label={
                  selectedParentIdInForm
                    ? 'Nhóm cụm chi tiết (Cấp 2)'
                    : 'Nhóm thiết bị chính (Cấp 1)'
                }
                rules={[{ required: true, message: 'Vui lòng chọn nhóm thiết bị!' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  options={availableGroupsForForm.map((n) => ({
                    value: n.nhomThietBiId,
                    label: `${n.tenNhom} (${
                      n.laCumChiTiet ? 'Cụm chi tiết' : 'Thiết bị chính'
                    })`,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="viTriLapDatId"
                label="Vị trí lắp đặt thực tế"
                rules={[{ required: true, message: 'Vui lòng chọn vị trí lắp đặt!' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  options={donVis.map((d) => ({
                    value: d.donViId,
                    label: `${d.tenDonVi} (${getLoaiDonViLabel(d.loaiDonVi)})`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="boPhanQuanLyId"
                label="Bộ phận quản lý trực tiếp"
                rules={[{ required: true, message: 'Vui lòng chọn bộ phận quản lý!' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  options={donVis.map((d) => ({
                    value: d.donViId,
                    label: `${d.tenDonVi} (${getLoaiDonViLabel(d.loaiDonVi)})`,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="model"
                label="Model / Ký hiệu"
                rules={[{ required: true, message: 'Vui lòng nhập Model!' }]}
              >
                <Input placeholder="VD: Lynx 220LY" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="serial"
                label="Số Serial (Duy nhất)"
                rules={[{ required: true, message: 'Vui lòng nhập số Serial!' }]}
              >
                <Input placeholder="VD: SN-DS220-2026" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="nhaSanXuat"
                label="Nhà sản xuất"
                rules={[{ required: true, message: 'Vui lòng nhập nhà sản xuất!' }]}
              >
                <Input placeholder="VD: Doosan / Yamazaki Mazak" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="ngayDuaVaoSuDung"
                label="Ngày đưa vào sử dụng"
                rules={[{ required: true, message: 'Vui lòng chọn ngày đưa vào sử dụng!' }]}
              >
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="chuKyBaoTriKhuyenNghiNgay"
                label="Chu kỳ bảo dưỡng khuyến nghị"
                rules={[{ required: true, message: 'Nhập số ngày!' }]}
              >
                <InputNumber min={1} max={3650} addonAfter="ngày" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="trangThaiVanHanh"
                label="Trạng thái vận hành"
                rules={[{ required: true }]}
              >
                <Select
                  options={[
                    'DangHoatDong',
                    'DuPhong',
                    'DangBaoTri',
                    'DungDoSuCo',
                    'NgungSuDung',
                  ].map((s) => ({
                    value: s,
                    label: getStatusMeta(s).text,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="congDungMoTa"
            label="Công dụng & Mô tả kỹ thuật"
            rules={[{ required: true, message: 'Vui lòng nhập công dụng thiết bị!' }]}
          >
            <Input.TextArea
              rows={2}
              placeholder="Mô tả chức năng gia công, công suất và phạm vi sử dụng..."
            />
          </Form.Item>

          <Form.Item name="luuYAnToan" label="Lưu ý an toàn lao động & vận hành">
            <Input.TextArea
              rows={2}
              placeholder="Các quy tắc bảo hộ, khóa liên động an toàn trước và trong khi vận hành..."
            />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setUpsertModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={upsertSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              {editingDevice ? 'Lưu thay đổi' : 'Tạo hồ sơ thiết bị'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 2: ĐỔI TRẠNG THÁI VẬN HÀNH THIẾT BỊ
         ======================================================================== */}
      <Modal
        title={`Cập nhật Trạng thái Vận hành — ${statusTarget?.tenThietBi || ''}`}
        open={statusModalOpen}
        onCancel={() => setStatusModalOpen(false)}
        footer={null}
        destroyOnClose
        width={460}
      >
        <Form form={statusForm} layout="vertical" onFinish={handleUpdateStatus}>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="Trạng thái vận hành được quản lý độc lập giữa máy chính và các cụm bộ phận con. Khi chuyển sang Ngừng sử dụng, các kế hoạch bảo trì định kỳ của máy sẽ tự động dừng."
          />
          <Form.Item
            name="trangThaiVanHanh"
            label="Chọn trạng thái vận hành mới"
            rules={[{ required: true }]}
          >
            <Select
              options={[
                'DangHoatDong',
                'DangBaoTri',
                'DungDoSuCo',
                'DuPhong',
                'NgungSuDung',
              ].map((s) => {
                const meta = getStatusMeta(s);
                return {
                  value: s,
                  label: meta.text,
                };
              })}
            />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setStatusModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={statusSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              Cập nhật trạng thái
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 3: PHIẾU LÝ LỊCH THIẾT BỊ (BM-01), THÔNG SỐ, ĐỊNH MỨC, LỊCH SỬ
         ======================================================================== */}
      <Modal
        title={
          <Space>
            <ToolOutlined style={{ color: '#008080', fontSize: 18 }} />
            <span>
              Phiếu Lý lịch Thiết bị (BM-01) —{' '}
              {deviceCard?.thongTinChung.tenThietBi || ''} (
              {deviceCard?.thongTinChung.thietBiId || ''})
            </span>
          </Space>
        }
        open={cardModalOpen}
        onCancel={() => setCardModalOpen(false)}
        loading={cardLoading}
        width={1060}
        footer={[
          <Button
            key="pdf-bm01"
            type="primary"
            icon={<FilePdfOutlined />}
            loading={exportingFormat === 'pdf'}
            style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            onClick={() => handleExportDeviceCard('pdf')}
          >
            Xuất Phiếu lý lịch (PDF)
          </Button>,
          <Button
            key="xlsx-bm01"
            icon={<FileExcelOutlined style={{ color: '#16a34a' }} />}
            loading={exportingFormat === 'excel'}
            onClick={() => handleExportDeviceCard('excel')}
          >
            Xuất Phiếu lý lịch (Excel)
          </Button>,
          deviceCard?.thongTinChung.duongDanTaiLieu && (
            <Button
              key="manual-pdf"
              icon={<EyeOutlined />}
              onClick={() => handleOpenPdfViewer(deviceCard.thongTinChung)}
            >
              Xem Hướng dẫn Vận hành (PDF)
            </Button>
          ),
          <Button key="close" onClick={() => setCardModalOpen(false)}>
            Đóng
          </Button>,
        ]}
      >
        {deviceCard && (
          <Tabs
            activeKey={activeCardTab}
            onChange={(k) => setActiveCardTab(k)}
            items={[
              {
                key: 'general',
                label: (
                  <span>
                    <SettingOutlined /> Lý lịch chung & Tài liệu
                  </span>
                ),
                children: (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <Row gutter={[20, 16]}>
                      <Col xs={24} md={16}>
                        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                          <Descriptions.Item label="Mã thiết bị">
                            <Text strong code style={{ color: '#008080' }}>
                              {deviceCard.thongTinChung.thietBiId}
                            </Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Tên thiết bị">
                            <Text strong>{deviceCard.thongTinChung.tenThietBi}</Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Cấp cấu trúc">
                            {deviceCard.thongTinChung.tenThietBiCha
                              ? `Cụm chi tiết thuộc: ${deviceCard.thongTinChung.tenThietBiCha} (${deviceCard.thongTinChung.thietBiChaId})`
                              : 'Thiết bị chính (Cấp 1)'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Nhóm thiết bị">
                            <Tag color="cyan">
                              {deviceCard.thongTinChung.tenNhomThietBi}
                            </Tag>
                          </Descriptions.Item>
                          <Descriptions.Item label="Vị trí lắp đặt">
                            <Text strong>{deviceCard.thongTinChung.tenViTriLapDat}</Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Bộ phận quản lý">
                            <Text strong>{deviceCard.thongTinChung.tenBoPhanQuanLy}</Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Model">
                            {deviceCard.thongTinChung.model}
                          </Descriptions.Item>
                          <Descriptions.Item label="Số Serial">
                            <Text code>{deviceCard.thongTinChung.serial}</Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Nhà sản xuất">
                            {deviceCard.thongTinChung.nhaSanXuat}
                          </Descriptions.Item>
                          <Descriptions.Item label="Ngày đưa vào sử dụng">
                            {dayjs(deviceCard.thongTinChung.ngayDuaVaoSuDung).format(
                              'DD/MM/YYYY'
                            )}
                          </Descriptions.Item>
                          <Descriptions.Item label="Tuổi thọ vận hành">
                            <Text strong style={{ color: '#008080' }}>
                              {formatAgeDays(deviceCard.thongTinChung.tuoiThoNgay)}
                            </Text>
                          </Descriptions.Item>
                          <Descriptions.Item label="Chu kỳ bảo dưỡng khuyến nghị">
                            {deviceCard.thongTinChung.chuKyBaoTriKhuyenNghiNgay.toLocaleString('vi-VN')} ngày
                          </Descriptions.Item>
                          <Descriptions.Item label="Trạng thái vận hành" span={2}>
                            {(() => {
                              const meta = getStatusMeta(
                                deviceCard.thongTinChung.trangThaiVanHanh
                              );
                              return (
                                <Tag color={meta.color} style={{ fontWeight: 600 }}>
                                  {meta.text}
                                </Tag>
                              );
                            })()}
                          </Descriptions.Item>
                        </Descriptions>
                      </Col>

                      {/* Khu vực Ảnh đại diện & Tài liệu PDF hướng dẫn vận hành */}
                      <Col xs={24} md={8}>
                        <Card
                          size="small"
                          title={
                            <Space>
                              <PictureOutlined style={{ color: '#008080' }} />
                              <span>Ảnh đại diện & Tài liệu hướng dẫn</span>
                            </Space>
                          }
                          style={{ borderRadius: 8 }}
                        >
                          <Space
                            direction="vertical"
                            size={12}
                            style={{ width: '100%', textAlign: 'center' }}
                          >
                            <AuthImage
                              src={`${equipmentApi.getAnhUrl(
                                deviceCard.thongTinChung.thietBiId
                              )}?v=${imageVersion}`}
                              alt={deviceCard.thongTinChung.tenThietBi}
                              width="100%"
                              height={180}
                              style={{
                                width: '100%',
                                maxHeight: 180,
                                objectFit: 'cover',
                                borderRadius: 6,
                              }}
                              preview={true}
                            />

                            {canManageDevice && (
                              <Space wrap style={{ justifyContent: 'center' }}>
                                <Upload
                                  accept=".jpg,.jpeg,.png,.webp"
                                  showUploadList={false}
                                  beforeUpload={handleUploadImage}
                                >
                                  <Button size="small" icon={<UploadOutlined />}>
                                    Tải ảnh đại diện
                                  </Button>
                                </Upload>

                                <Upload
                                  accept=".pdf"
                                  showUploadList={false}
                                  beforeUpload={handleUploadPdf}
                                >
                                  <Button size="small" icon={<FilePdfOutlined />}>
                                    Tải PDF hướng dẫn
                                  </Button>
                                </Upload>
                              </Space>
                            )}

                            {deviceCard.thongTinChung.duongDanTaiLieu ? (
                              <Button
                                type="link"
                                size="small"
                                icon={<FilePdfOutlined style={{ color: '#ef4444' }} />}
                                onClick={() =>
                                  handleOpenPdfViewer(deviceCard.thongTinChung)
                                }
                              >
                                Mở xem tài liệu PDF hướng dẫn
                              </Button>
                            ) : (
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                Chưa đính kèm tài liệu PDF hướng dẫn
                              </Text>
                            )}
                          </Space>
                        </Card>
                      </Col>
                    </Row>

                    <Card
                      size="small"
                      style={{
                        borderRadius: 8,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                      }}
                    >
                      <Text strong>Công dụng & Mô tả kỹ thuật:</Text>
                      <Paragraph style={{ margin: '4px 0 0 0' }}>
                        {deviceCard.congDungMoTa}
                      </Paragraph>
                    </Card>

                    {deviceCard.luuYAnToan && (
                      <Alert
                        type="warning"
                        showIcon
                        message="Lưu ý an toàn lao động & vận hành thiết bị:"
                        description={deviceCard.luuYAnToan}
                      />
                    )}
                  </Space>
                ),
              },
              {
                key: 'specs',
                label: (
                  <span>
                    <AppstoreAddOutlined /> Thông số kỹ thuật (
                    {deviceCard.thongSoKyThuat.length})
                  </span>
                ),
                children: (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    {canManageDevice && (
                      <Card
                        size="small"
                        title={
                          editingSpec
                            ? `Cập nhật thông số: ${editingSpec.tenThongSo}`
                            : 'Thêm thông số kỹ thuật mới'
                        }
                        style={{
                          borderRadius: 8,
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <Form
                          form={specForm}
                          layout="inline"
                          onFinish={handleSaveSpec}
                          style={{ rowGap: 10 }}
                        >
                          <Form.Item
                            name="tenThongSo"
                            rules={[
                              { required: true, message: 'Nhập tên thông số!' },
                            ]}
                            style={{ minWidth: 220 }}
                          >
                            <Input placeholder="Tên thông số (VD: Công suất trục chính)" />
                          </Form.Item>
                          <Form.Item
                            name="giaTri"
                            rules={[{ required: true, message: 'Nhập giá trị!' }]}
                            style={{ width: 150 }}
                          >
                            <Input placeholder="Giá trị (VD: 15)" />
                          </Form.Item>
                          <Form.Item name="donViDo" style={{ width: 120 }}>
                            <Input placeholder="Đơn vị (VD: kW)" />
                          </Form.Item>
                          <Form.Item name="moTa" style={{ flex: 1, minWidth: 180 }}>
                            <Input placeholder="Ghi chú / Điều kiện đo" />
                          </Form.Item>
                          <Form.Item>
                            <Space>
                              <Button
                                type="primary"
                                htmlType="submit"
                                loading={specSubmitting}
                                icon={editingSpec ? <EditOutlined /> : <PlusOutlined />}
                                style={{
                                  backgroundColor: '#008080',
                                  borderColor: '#008080',
                                }}
                              >
                                {editingSpec ? 'Cập nhật' : 'Thêm thông số'}
                              </Button>
                              {editingSpec && (
                                <Button
                                  onClick={() => {
                                    setEditingSpec(null);
                                    specForm.resetFields();
                                  }}
                                >
                                  Hủy
                                </Button>
                              )}
                            </Space>
                          </Form.Item>
                        </Form>
                      </Card>
                    )}

                    <Table
                      rowKey="thongSoId"
                      size="small"
                      pagination={false}
                      dataSource={deviceCard.thongSoKyThuat}
                      columns={[
                        {
                          title: 'Tên thông số kỹ thuật',
                          dataIndex: 'tenThongSo',
                          key: 'tenThongSo',
                          render: (name: string) => <Text strong>{name}</Text>,
                        },
                        {
                          title: 'Giá trị tiêu chuẩn',
                          dataIndex: 'giaTri',
                          key: 'giaTri',
                          width: 180,
                          render: (val: string) => (
                            <Text strong style={{ color: '#008080' }}>
                              {val}
                            </Text>
                          ),
                        },
                        {
                          title: 'Đơn vị đo',
                          dataIndex: 'donViDo',
                          key: 'donViDo',
                          width: 120,
                          render: (u?: string | null) => u || '—',
                        },
                        {
                          title: 'Mô tả / Điều kiện đo',
                          dataIndex: 'moTa',
                          key: 'moTa',
                          render: (m?: string | null) => m || '—',
                        },
                        ...(canManageDevice
                          ? [
                              {
                                title: 'Thao tác',
                                key: 'actions',
                                width: 120,
                                align: 'center' as const,
                                render: (_: any, r: ThongSoThietBiDto) => (
                                  <Space size={6}>
                                    <Button
                                      size="small"
                                      icon={<EditOutlined />}
                                      onClick={() => handleEditSpecRow(r)}
                                    />
                                    <Popconfirm
                                      title="Xóa thông số kỹ thuật này?"
                                      onConfirm={() => handleDeleteSpec(r.thongSoId)}
                                      okText="Xóa"
                                      cancelText="Hủy"
                                      okButtonProps={{ danger: true }}
                                    >
                                      <Button
                                        size="small"
                                        danger
                                        icon={<DeleteOutlined />}
                                      />
                                    </Popconfirm>
                                  </Space>
                                ),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </Space>
                ),
              },
              {
                key: 'bom',
                label: (
                  <span>
                    <ToolOutlined /> Định mức linh kiện ({deviceCard.dinhMucLinhKien.length})
                  </span>
                ),
                children: (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    {canManageBom && (
                      <Card
                        size="small"
                        title="Thiết lập định mức linh kiện & phụ tùng thay thế cho thiết bị"
                        style={{
                          borderRadius: 8,
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <Form
                          form={bomForm}
                          layout="inline"
                          initialValues={{ soLuongDinhMuc: 1, thayTheDinhKy: true }}
                          onFinish={handleSaveBom}
                          style={{ rowGap: 10 }}
                        >
                          <Form.Item
                            name="phuTungId"
                            rules={[{ required: true, message: 'Chọn phụ tùng!' }]}
                            style={{ minWidth: 260 }}
                          >
                            <Select
                              showSearch
                              optionFilterProp="label"
                              placeholder="-- Chọn phụ tùng trong kho --"
                              options={phuTungs.map((p) => ({
                                value: p.phuTungId,
                                label: `${p.phuTungId} — ${p.tenPhuTung} (Khả dụng: ${p.tonKhoKhaDung} ${p.donViTinh})`,
                              }))}
                            />
                          </Form.Item>
                          <Form.Item
                            name="soLuongDinhMuc"
                            label="Định mức"
                            rules={[{ required: true, message: 'Nhập SL!' }]}
                          >
                            <InputNumber min={0.01} step={1} style={{ width: 95 }} />
                          </Form.Item>
                          <Form.Item name="viTriLapDat" style={{ width: 190 }}>
                            <Input placeholder="Vị trí lắp trên máy" />
                          </Form.Item>
                          <Form.Item
                            name="thayTheDinhKy"
                            valuePropName="checked"
                            label="Thay thế định kỳ"
                          >
                            <Switch />
                          </Form.Item>
                          <Form.Item>
                            <Button
                              type="primary"
                              htmlType="submit"
                              loading={bomSubmitting}
                              icon={<PlusOutlined />}
                              style={{
                                backgroundColor: '#008080',
                                borderColor: '#008080',
                              }}
                            >
                              Lưu định mức
                            </Button>
                          </Form.Item>
                        </Form>
                      </Card>
                    )}

                    <Table
                      rowKey="dinhMucId"
                      size="small"
                      pagination={false}
                      dataSource={deviceCard.dinhMucLinhKien}
                      columns={[
                        {
                          title: 'Mã phụ tùng',
                          dataIndex: 'phuTungId',
                          key: 'phuTungId',
                          width: 140,
                          render: (id: string) => (
                            <Text strong code style={{ color: '#008080' }}>
                              {id}
                            </Text>
                          ),
                        },
                        {
                          title: 'Tên phụ tùng / linh kiện',
                          dataIndex: 'tenPhuTung',
                          key: 'tenPhuTung',
                          render: (name: string) => <Text strong>{name}</Text>,
                        },
                        {
                          title: 'Số lượng định mức',
                          key: 'soLuongDinhMuc',
                          width: 150,
                          align: 'right' as const,
                          render: (_: any, r: DinhMucLinhKienDto) => (
                            <Text strong>
                              {r.soLuongDinhMuc.toLocaleString('vi-VN')} {r.donViTinh}
                            </Text>
                          ),
                        },
                        {
                          title: 'Chế độ thay thế',
                          dataIndex: 'thayTheDinhKy',
                          key: 'thayTheDinhKy',
                          width: 170,
                          render: (periodic: boolean) =>
                            periodic ? (
                              <Tag color="cyan" style={{ fontWeight: 600 }}>
                                Thay thế định kỳ
                              </Tag>
                            ) : (
                              <Tag color="default">Thay khi hỏng</Tag>
                            ),
                        },
                        {
                          title: 'Vị trí lắp đặt trên máy',
                          dataIndex: 'viTriLapDat',
                          key: 'viTriLapDat',
                          render: (loc?: string | null) => loc || '—',
                        },
                        {
                          title: 'Tồn khả dụng trong kho',
                          key: 'tonKhoKhaDung',
                          width: 165,
                          align: 'right' as const,
                          render: (_: any, r: DinhMucLinhKienDto) => (
                            <Text
                              strong
                              style={{
                                color:
                                  r.tonKhoKhaDung >= r.soLuongDinhMuc
                                    ? '#16a34a'
                                    : '#dc2626',
                              }}
                            >
                              {r.tonKhoKhaDung.toLocaleString('vi-VN')} {r.donViTinh}
                            </Text>
                          ),
                        },
                        ...(canManageBom
                          ? [
                              {
                                title: 'Thao tác',
                                key: 'actions',
                                width: 110,
                                align: 'center' as const,
                                render: (_: any, r: DinhMucLinhKienDto) => (
                                  <Space size={6}>
                                    <Button
                                      size="small"
                                      icon={<EditOutlined />}
                                      onClick={() => handleEditBomRow(r)}
                                    />
                                    <Popconfirm
                                      title="Xóa định mức linh kiện này?"
                                      onConfirm={() => handleDeleteBom(r.dinhMucId)}
                                      okText="Xóa"
                                      cancelText="Hủy"
                                      okButtonProps={{ danger: true }}
                                    >
                                      <Button
                                        size="small"
                                        danger
                                        icon={<DeleteOutlined />}
                                      />
                                    </Popconfirm>
                                  </Space>
                                ),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </Space>
                ),
              },
              {
                key: 'history',
                label: (
                  <span>
                    <HistoryOutlined /> Lịch sử bảo trì & Thay phụ tùng (
                    {deviceCard.lichSuBaoTri.length})
                  </span>
                ),
                children: (
                  <Table
                    rowKey="lenhBaoTriId"
                    size="small"
                    pagination={{ pageSize: 8 }}
                    dataSource={deviceCard.lichSuBaoTri}
                    columns={[
                      {
                        title: 'Mã lệnh',
                        dataIndex: 'lenhBaoTriId',
                        key: 'lenhBaoTriId',
                        width: 140,
                        render: (id: string) => (
                          <Text strong code style={{ color: '#0f294a' }}>
                            {id}
                          </Text>
                        ),
                      },
                      {
                        title: 'Loại bảo trì',
                        dataIndex: 'loaiLenh',
                        key: 'loaiLenh',
                        width: 145,
                        render: (loai: string) => {
                          const meta = LoaiLenhMetaMap[loai] || {
                            text: loai,
                            color: 'default',
                          };
                          return <Tag color={meta.color}>{meta.text}</Tag>;
                        },
                      },
                      {
                        title: 'Thời điểm hoàn thành',
                        dataIndex: 'thoiDiemThucTeKetThuc',
                        key: 'thoiDiemThucTeKetThuc',
                        width: 155,
                        render: (dt?: string | null) =>
                          dt ? dayjs(dt).format('DD/MM/YYYY HH:mm') : '—',
                      },
                      {
                        title: 'Nội dung công việc & Biện pháp khắc phục',
                        key: 'noiDung',
                        render: (_: any, r) => (
                          <div>
                            <Text strong>{r.noiDungCongViec}</Text>
                            {r.maLoiChinhThucId && (
                              <div style={{ fontSize: 12, color: '#d97706' }}>
                                Mã lỗi: {r.maLoiChinhThucId}
                              </div>
                            )}
                            {r.bienPhapKhacPhuc && (
                              <div style={{ fontSize: 12, color: '#64748b' }}>
                                Biện pháp: {r.bienPhapKhacPhuc}
                              </div>
                            )}
                          </div>
                        ),
                      },
                      {
                        title: 'Phụ tùng đã thay thế',
                        dataIndex: 'phuTungDaThay',
                        key: 'phuTungDaThay',
                        width: 220,
                        render: (parts: string[]) =>
                          parts && parts.length > 0 ? (
                            <Space wrap size={[4, 4]}>
                              {parts.map((pt, idx) => (
                                <Tag key={idx} color="cyan" style={{ margin: 0 }}>
                                  {pt}
                                </Tag>
                              ))}
                            </Space>
                          ) : (
                            <Text type="secondary">Không thay phụ tùng</Text>
                          ),
                      },
                      {
                        title: 'Kết quả nghiệm thu',
                        dataIndex: 'tinhTrangSauBaoTri',
                        key: 'tinhTrangSauBaoTri',
                        width: 170,
                        render: (st?: string | null, r?: any) => {
                          if (!st) return '—';
                          const meta = TinhTrangSauBaoTriMetaMap[st] || {
                            text: st,
                            color: 'default',
                          };
                          return (
                            <Tooltip title={r?.nhanXetNghiemThu}>
                              <Tag color={meta.color} style={{ fontWeight: 600 }}>
                                {meta.text}
                              </Tag>
                            </Tooltip>
                          );
                        },
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        )}
      </Modal>

      {/* Modal Xem trực tiếp PDF hướng dẫn vận hành */}
      <PdfViewerModal
        open={pdfModalOpen}
        title={pdfTitle}
        pdfUrl={pdfUrl}
        fileName={pdfFileName}
        requireAuth={true}
        onClose={() => setPdfModalOpen(false)}
      />
    </div>
  );
};
