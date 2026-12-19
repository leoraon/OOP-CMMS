import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  DatePicker,
  Typography,
  Row,
  Col,
  Statistic,
  Checkbox,
  Alert,
  Tooltip,
  Popconfirm,
  Switch,
  Upload,
  Divider,
  Descriptions,
  Badge,
  message,
} from 'antd';
import {
  AlertOutlined,
  ScheduleOutlined,
  ToolOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  SearchOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  CheckSquareOutlined,
  FileDoneOutlined,
  SafetyCertificateOutlined,
  InboxOutlined,
  UploadOutlined,
  WarningOutlined,
  CalendarOutlined,
  HistoryOutlined,
  UserAddOutlined,
  ThunderboltOutlined,
  StopOutlined,
  EyeOutlined,
  StarFilled,
  StarOutlined,
  BulbOutlined,
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { maintenanceApi } from '../../api/maintenanceApi';
import { equipmentApi } from '../../api/equipmentApi';
import { catalogApi } from '../../api/catalogApi';
import { knowledgeApi } from '../../api/knowledgeApi';
import { useAuthStore } from '../../store/authStore';
import {
  DonViChuKyLabelMap,
  HuongXuLyLabelMap,
  KetLuanChecklistMetaMap,
  LoaiLenhMetaMap,
  MaQuyen,
  TinhTrangSauBaoTriMetaMap,
  TrangThaiDuKienMetaMap,
  TrangThaiHanKeHoachMetaMap,
  TrangThaiKeHoachMetaMap,
  TrangThaiLenhMetaMap,
  TrangThaiPhanCongMetaMap,
  TrangThaiPhieuXuatMetaMap,
  TrangThaiYeuCauMetaMap,
  VaiTroTrongLenhLabelMap,
  getCaLamViecLabel,
  getStatusMeta,
} from '../../types/common';
import {
  ChuyenMonKtvDto,
  HangMucChecklistDto,
  MaLoiDto,
  MauChecklistDto,
  MucUuTienDto,
  NhanVienCatalogDto,
  NhomThietBiDto,
  PhuTungDto,
} from '../../types/catalog';
import {
  FaultCodeDetailDto,
  FaultCodeProposeReq,
  KnowledgeArticleDto,
  NguonGocMaLoiLabelMap,
  PhanHeKyThuatLabelMap,
} from '../../types/knowledge';
import {
  DinhMucLinhKienDto,
  KeHoachBaoTriDto,
  LenhBaoTriDetailDto,
  LenhBaoTriDto,
  LichBaoTriDuKienItemDto,
  LichSuBaoTriThietBiDto,
  PhieuDuTruXuatDto,
  ThietBiListDto,
  YeuCauBaoTriDto,
} from '../../types/equipmentMaintenance';
import { AuthImage } from '../../components/AuthImage';

const { Title, Text, Paragraph } = Typography;

export const MaintenanceView: React.FC = () => {
  const { user, hasPermission } = useAuthStore();
  const currentNhanVienId = user?.nhanVienId || '';

  // Quyền thao tác theo đúng mã Permission chuẩn
  const canCreateRequest = hasPermission(MaQuyen.REQUEST_CREATE);
  const canApproveRequest = hasPermission(MaQuyen.REQUEST_APPROVE);
  const canManagePlan = hasPermission(
    MaQuyen.CHECKLIST_MANAGE,
    MaQuyen.WO_CREATE_DISPATCH
  );
  const canSyncPm = hasPermission(
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.CHECKLIST_MANAGE
  );
  const canDispatchWo = hasPermission(MaQuyen.WO_CREATE_DISPATCH);
  const canExecuteWo = hasPermission(MaQuyen.WO_EXECUTE);
  const canRecordChecklist = hasPermission(MaQuyen.CHECKLIST_RECORD);
  const canRecordIncident = hasPermission(MaQuyen.INCIDENT_REPORT_CREATE);
  const canSignAcceptance = hasPermission(
    MaQuyen.WO_ACCEPTANCE_SIGN,
    MaQuyen.WO_CREATE_DISPATCH
  );
  const canPlanParts = hasPermission(
    MaQuyen.STOCK_PROPOSAL_CREATE,
    MaQuyen.WO_CREATE_DISPATCH
  );
  const canDeclareParts = hasPermission(MaQuyen.MATERIAL_DECLARE);
  const canApproveOverdraft = hasPermission(MaQuyen.STOCK_ADJUST_APPROVE);
  const canProposeFault = hasPermission(
    MaQuyen.INCIDENT_REPORT_CREATE,
    MaQuyen.WO_EXECUTE,
    MaQuyen.DEVICE_MANAGE,
    MaQuyen.REQUEST_APPROVE
  );
  const canToggleTypical = hasPermission(
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.REPORT_MAINTENANCE_VIEW,
    MaQuyen.REPORT_VIEW_ALL
  );

  const canViewRequestsTab = hasPermission(
    MaQuyen.REQUEST_CREATE,
    MaQuyen.REQUEST_APPROVE,
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.KPI_MONITOR,
    MaQuyen.REPORT_VIEW_ALL
  );
  const canViewPlansTab = hasPermission(
    MaQuyen.CHECKLIST_MANAGE,
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.KPI_MONITOR,
    MaQuyen.REPORT_VIEW_ALL
  );
  const canViewWorkOrdersTab = hasPermission(
    MaQuyen.WO_CREATE_DISPATCH,
    MaQuyen.WO_EXECUTE,
    MaQuyen.CHECKLIST_RECORD,
    MaQuyen.INCIDENT_REPORT_CREATE,
    MaQuyen.MATERIAL_DECLARE,
    MaQuyen.WO_ACCEPTANCE_SIGN,
    MaQuyen.KPI_MONITOR,
    MaQuyen.REPORT_VIEW_ALL
  );

  const isOperatorRole =
    hasPermission(MaQuyen.REQUEST_CREATE, MaQuyen.WO_ACCEPTANCE_SIGN) &&
    !hasPermission(
      MaQuyen.REQUEST_APPROVE,
      MaQuyen.WO_CREATE_DISPATCH,
      MaQuyen.WO_EXECUTE,
      MaQuyen.KPI_MONITOR,
      MaQuyen.REPORT_VIEW_ALL
    );

  // Mặc định mở trực tiếp màn hình Lệnh bảo trì được phân công nếu là Kỹ thuật viên
  const isTechnicianOnly =
    !isOperatorRole &&
    hasPermission(
      MaQuyen.WO_EXECUTE,
      MaQuyen.CHECKLIST_RECORD,
      MaQuyen.INCIDENT_REPORT_CREATE,
      MaQuyen.MATERIAL_DECLARE
    ) &&
    !hasPermission(
      MaQuyen.WO_CREATE_DISPATCH,
      MaQuyen.REQUEST_APPROVE,
      MaQuyen.CHECKLIST_MANAGE,
      MaQuyen.KPI_MONITOR,
      MaQuyen.REPORT_VIEW_ALL
    );
  const [activeTab, setActiveTab] = useState<string>(
    isTechnicianOnly || !canViewRequestsTab ? 'workorders' : 'requests'
  );

  // Danh mục dùng chung
  const [devices, setDevices] = useState<ThietBiListDto[]>([]);
  const [slas, setSlas] = useState<MucUuTienDto[]>([]);
  const [maLois, setMaLois] = useState<MaLoiDto[]>([]);
  const [approvedFaultCodes, setApprovedFaultCodes] = useState<FaultCodeDetailDto[]>([]);
  const [nhomThietBis, setNhomThietBis] = useState<NhomThietBiDto[]>([]);
  const [checklistTemplates, setChecklistTemplates] = useState<MauChecklistDto[]>([]);
  const [ktvList, setKtvList] = useState<ChuyenMonKtvDto[]>([]);
  const [staffList, setStaffList] = useState<NhanVienCatalogDto[]>([]);
  const [spareParts, setSpareParts] = useState<PhuTungDto[]>([]);

  // ============================================================================
  // 1. STATE TIẾP NHẬN & XỬ LÝ YÊU CẦU SỰ CỐ (4.1)
  // ============================================================================
  const [requests, setRequests] = useState<YeuCauBaoTriDto[]>([]);
  const [requestsLoading, setRequestsLoading] = useState<boolean>(false);
  const [reqStatusFilter, setReqStatusFilter] = useState<string | undefined>(undefined);
  const [reqKeyword, setReqKeyword] = useState<string>('');
  const [reqOnlyOverdue, setReqOnlyOverdue] = useState<boolean>(false);
  const [reqOnlyMine, setReqOnlyMine] = useState<boolean>(false);
  const [reqOnlyMachineDown, setReqOnlyMachineDown] = useState<boolean>(false);
  const hasAutoSelectedPendingRef = useRef<boolean>(false);

  // Modal Lập / Sửa phiếu báo hỏng
  const [reqModalOpen, setReqModalOpen] = useState<boolean>(false);
  const [editingRequest, setEditingRequest] = useState<YeuCauBaoTriDto | null>(null);
  const [uploadedIssuePhotoPath, setUploadedIssuePhotoPath] = useState<string | null>(
    null
  );
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [reqSubmitting, setReqSubmitting] = useState<boolean>(false);
  const [reqForm] = Form.useForm();

  // Modal Xem ảnh hiện trường sự cố
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState<boolean>(false);
  const [photoPreviewTarget, setPhotoPreviewTarget] = useState<YeuCauBaoTriDto | null>(
    null
  );

  // Modal Trưởng BP đánh giá, phân loại mã lỗi, chốt ưu tiên chính thức & duyệt/từ chối
  const [evalModalOpen, setEvalModalOpen] = useState<boolean>(false);
  const [evalTarget, setEvalTarget] = useState<YeuCauBaoTriDto | null>(null);
  const [evalDecision, setEvalDecision] = useState<boolean>(true);
  const [evalSubmitting, setEvalSubmitting] = useState<boolean>(false);
  const [evalForm] = Form.useForm();

  // Modal Khởi tạo Lệnh sửa chữa từ yêu cầu đã duyệt
  const [createWoModalOpen, setCreateWoModalOpen] = useState<boolean>(false);
  const [createWoSourceReq, setCreateWoSourceReq] = useState<YeuCauBaoTriDto | null>(
    null
  );
  const [createWoSubmitting, setCreateWoSubmitting] = useState<boolean>(false);
  const [createWoForm] = Form.useForm();

  // ============================================================================
  // 2. STATE KẾ HOẠCH BẢO TRÌ PHÒNG NGỪA (4.2)
  // ============================================================================
  const [plans, setPlans] = useState<KeHoachBaoTriDto[]>([]);
  const [forecastItems, setForecastItems] = useState<LichBaoTriDuKienItemDto[]>([]);
  const [plansLoading, setPlansLoading] = useState<boolean>(false);
  const [planDeviceFilter, setPlanDeviceFilter] = useState<string | undefined>(undefined);
  const [planStatusFilter, setPlanStatusFilter] = useState<string | undefined>(undefined);
  const [planOnlyOverdue, setPlanOnlyOverdue] = useState<boolean>(false);
  const [planOnlyDueSoon, setPlanOnlyDueSoon] = useState<boolean>(false);
  const [syncingPm, setSyncingPm] = useState<boolean>(false);

  // Modal Tạo / Sửa kế hoạch bảo trì định kỳ
  const [planModalOpen, setPlanModalOpen] = useState<boolean>(false);
  const [editingPlan, setEditingPlan] = useState<KeHoachBaoTriDto | null>(null);
  const [selectedDeviceInPlanForm, setSelectedDeviceInPlanForm] = useState<
    string | undefined
  >(undefined);
  const [planSubmitting, setPlanSubmitting] = useState<boolean>(false);
  const [planForm] = Form.useForm();

  // Modal Lịch sử các kỳ bảo trì của kế hoạch
  const [planHistoryModalOpen, setPlanHistoryModalOpen] = useState<boolean>(false);
  const [planHistoryTarget, setPlanHistoryTarget] = useState<KeHoachBaoTriDto | null>(
    null
  );
  const [planHistoryList, setPlanHistoryList] = useState<LichSuBaoTriThietBiDto[]>([]);
  const [planHistoryLoading, setPlanHistoryLoading] = useState<boolean>(false);

  // ============================================================================
  // 3. STATE ĐIỀU PHỐI, THỰC HIỆN & NGHIỆM THU LỆNH BẢO TRÌ (4.3 & 4.4)
  // ============================================================================
  const [workOrders, setWorkOrders] = useState<LenhBaoTriDto[]>([]);
  const [woLoading, setWoLoading] = useState<boolean>(false);
  const [woTypeFilter, setWoTypeFilter] = useState<string | undefined>(undefined);
  const [woStatusFilter, setWoStatusFilter] = useState<string | undefined>(undefined);
  const [woStatusGroupFilter, setWoStatusGroupFilter] = useState<
    'waiting' | 'inProgress' | 'pendingClose' | undefined
  >(undefined);
  const [woOnlyOverdue, setWoOnlyOverdue] = useState<boolean>(false);
  const [woDeviceFilter, setWoDeviceFilter] = useState<string | undefined>(undefined);
  const [woKeyword, setWoKeyword] = useState<string>('');
  const [woOnlyMine, setWoOnlyMine] = useState<boolean>(isTechnicianOnly);

  // Modal Dời lịch lệnh bảo trì (4.3.2)
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState<boolean>(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<LenhBaoTriDto | null>(null);
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState<boolean>(false);
  const [rescheduleForm] = Form.useForm();

  // Modal Chi tiết Điều phối, Thực hiện & Nghiệm thu Lệnh bảo trì
  const [woDetailModalOpen, setWoDetailModalOpen] = useState<boolean>(false);
  const [woDetailLoading, setWoDetailLoading] = useState<boolean>(false);
  const [activeWoTab, setActiveWoTab] = useState<string>('overview');
  const [woDetail, setWoDetail] = useState<LenhBaoTriDetailDto | null>(null);
  const [woTemplateItems, setWoTemplateItems] = useState<HangMucChecklistDto[]>([]);
  const [deviceBomForWo, setDeviceBomForWo] = useState<DinhMucLinhKienDto[]>([]);

  // Tạm dừng lệnh có lý do
  const [pauseModalOpen, setPauseModalOpen] = useState<boolean>(false);
  const [pauseSubmitting, setPauseSubmitting] = useState<boolean>(false);
  const [pauseForm] = Form.useForm();

  // Kết thúc lệnh (giờ công KTV do hệ thống tự động tính)
  const [finishModalOpen, setFinishModalOpen] = useState<boolean>(false);
  const [finishSubmitting, setFinishSubmitting] = useState<boolean>(false);

  // Hủy lệnh bảo trì
  const [cancelWoModalOpen, setCancelWoModalOpen] = useState<boolean>(false);
  const [cancelWoSubmitting, setCancelWoSubmitting] = useState<boolean>(false);
  const [cancelWoForm] = Form.useForm();

  // Phân công KTV trong lệnh (4.3.3)
  const [assignForm] = Form.useForm();
  const planDonViWatch = Form.useWatch('donViChuKy', planForm) as string | undefined;
  const planGiaTriWatch = Form.useWatch('giaTriChuKy', planForm) as number | undefined;
  const planNgayBatDauWatch = Form.useWatch('ngayBatDauApDung', planForm) as
    | Dayjs
    | undefined;

  // Ngày đến hạn tiếp theo do hệ thống tự tính (đồng bộ với KeHoachService.ComputeExpectedNextDue)
  const planNextDuePreview = useMemo(() => {
    if (!planNgayBatDauWatch || !planDonViWatch || !planGiaTriWatch) return null;
    const start = planNgayBatDauWatch.startOf('day');
    const addCycle = (base: Dayjs): Dayjs => {
      const step = Math.max(1, Number(planGiaTriWatch) || 1);
      const months =
        planDonViWatch === 'Thang'
          ? step
          : planDonViWatch === 'Quy'
            ? step * 3
            : planDonViWatch === 'Nam'
              ? step * 12
              : 0;
      if (planDonViWatch === 'Ngay') return base.add(step, 'day');
      if (planDonViWatch === 'Tuan') return base.add(step * 7, 'day');
      const raw = base.add(months, 'month');
      const anchor = start.date();
      if (base.date() === base.daysInMonth() && anchor > base.daysInMonth()) {
        return raw.date(Math.min(anchor, raw.daysInMonth()));
      }
      return raw;
    };

    if (!editingPlan) {
      return { date: start, basis: `Kỳ đầu tiên = ngày bắt đầu áp dụng` };
    }
    const cycleChanged =
      editingPlan.donViChuKy !== planDonViWatch ||
      editingPlan.giaTriChuKy !== Number(planGiaTriWatch) ||
      !dayjs(editingPlan.ngayBatDauApDung).isSame(start, 'day');
    const unitText = DonViChuKyLabelMap[planDonViWatch] || planDonViWatch;

    if (editingPlan.ngayHoanThanhGanNhat) {
      const last = dayjs(editingPlan.ngayHoanThanhGanNhat).startOf('day');
      if (!cycleChanged) {
        return {
          date: dayjs(editingPlan.ngayDenHanTiepTheo),
          basis: `Hệ thống đã tính khi đóng lệnh kỳ trước (hoàn thành gần nhất ${last.format('DD/MM/YYYY')})`,
        };
      }
      const next = addCycle(last);
      return {
        date: next.isBefore(start) ? start : next,
        basis: `= Hoàn thành gần nhất ${last.format('DD/MM/YYYY')} + ${planGiaTriWatch} ${unitText.toLowerCase()}`,
      };
    }
    if (!dayjs(editingPlan.ngayBatDauApDung).isSame(start, 'day')) {
      return { date: start, basis: 'Chưa từng thực hiện → = ngày bắt đầu áp dụng mới' };
    }
    return {
      date: dayjs(editingPlan.ngayDenHanTiepTheo),
      basis: 'Chưa từng thực hiện → giữ kỳ đầu tiên theo ngày bắt đầu áp dụng',
    };
  }, [editingPlan, planDonViWatch, planGiaTriWatch, planNgayBatDauWatch]);
  const assignStartWatch = Form.useWatch('khungGioBatDau', assignForm) as
    | Dayjs
    | undefined;
  const assignEndWatch = Form.useWatch('khungGioKetThuc', assignForm) as
    | Dayjs
    | undefined;
  const [assignChenNgang, setAssignChenNgang] = useState<boolean>(false);
  const [assignSubmitting, setAssignSubmitting] = useState<boolean>(false);

  // Kết quả Checklist định kỳ (4.4.2)
  const [ckInputValues, setCkInputValues] = useState<
    Record<
      number,
      {
        giaTriDoThucTe?: number | null;
        ketLuan?: string;
        ghiChu?: string;
      }
    >
  >({});
  const [ckSaving, setCkSaving] = useState<boolean>(false);

  // Báo cáo xử lý sự cố & tính thời gian dừng máy (4.4.3)
  const [incForm] = Form.useForm();
  const incSelectedFaultWatch = Form.useWatch('maLoiChinhThucId', incForm) as
    | string
    | undefined;
  const [incCoDungMay, setIncCoDungMay] = useState<boolean>(true);
  const [incStartTime, setIncStartTime] = useState<Dayjs | null>(null);
  const [incEndTime, setIncEndTime] = useState<Dayjs | null>(null);
  const [incSaving, setIncSaving] = useState<boolean>(false);
  const [kbSuggestQuery, setKbSuggestQuery] = useState<string>('');
  const [kbSuggestItems, setKbSuggestItems] = useState<KnowledgeArticleDto[]>([]);
  const [kbSuggestLoading, setKbSuggestLoading] = useState<boolean>(false);
  const [proposeFaultOpen, setProposeFaultOpen] = useState<boolean>(false);
  const [proposeFaultSubmitting, setProposeFaultSubmitting] = useState<boolean>(false);
  const [proposeFaultForm] = Form.useForm<FaultCodeProposeReq>();
  const [typicalToggling, setTypicalToggling] = useState<boolean>(false);

  // Lập phiếu dự trù phụ tùng theo lệnh (4.3.4) & Khai báo thực dùng (4.4.4)
  const [partPlanRows, setPartPlanRows] = useState<
    { phuTungId: string; soLuongDuTru: number; ghiChuGiaiTrinh?: string }[]
  >([]);
  const [partPlanNote, setPartPlanNote] = useState<string>('');
  const [partPlanSubmitting, setPartPlanSubmitting] = useState<boolean>(false);

  const [declareModalOpen, setDeclareModalOpen] = useState<boolean>(false);
  const [declareTargetVoucher, setDeclareTargetVoucher] =
    useState<PhieuDuTruXuatDto | null>(null);
  const [declareQuantities, setDeclareQuantities] = useState<Record<string, number>>({});
  const [declareNotes, setDeclareNotes] = useState<Record<string, string>>({});
  const [declareSubmitting, setDeclareSubmitting] = useState<boolean>(false);

  // Biên bản nghiệm thu bàn giao điện tử BM-06 (4.4.5)
  const [acceptanceForm] = Form.useForm();
  const [acceptanceSubmitting, setAcceptanceSubmitting] = useState<boolean>(false);
  const [closingWo, setClosingWo] = useState<boolean>(false);

  // ============================================================================
  // DATA LOADERS
  // ============================================================================
  const loadCommonLookups = async () => {
    try {
      if (isOperatorRole) {
        const [tbRes, slaRes, nvRes] = await Promise.all([
          equipmentApi.search(),
          catalogApi.getMucUuTiens(),
          catalogApi.getNhanViens(),
        ]);
        if (tbRes.success && tbRes.data) setDevices(tbRes.data);
        if (slaRes.success && slaRes.data) setSlas(slaRes.data);
        if (nvRes.success && nvRes.data) setStaffList(nvRes.data);
        return;
      }

      if (isTechnicianOnly) {
        const [tbRes, slaRes, mlRes, ckRes, ptRes, approvedRes, nhomRes] = await Promise.all([
          equipmentApi.search(),
          catalogApi.getMucUuTiens(),
          catalogApi.getMaLois(),
          catalogApi.getMauChecklists(),
          catalogApi.getPhuTungs(),
          knowledgeApi.searchFaultCodes({ trangThaiDuyet: 'DaDuyet' }),
          catalogApi.getNhomThietBis(),
        ]);
        if (tbRes.success && tbRes.data) setDevices(tbRes.data);
        if (slaRes.success && slaRes.data) setSlas(slaRes.data);
        if (mlRes.success && mlRes.data) setMaLois(mlRes.data);
        if (ckRes.success && ckRes.data) setChecklistTemplates(ckRes.data);
        if (ptRes.success && ptRes.data) setSpareParts(ptRes.data);
        if (approvedRes.success && approvedRes.data) setApprovedFaultCodes(approvedRes.data);
        if (nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
        return;
      }

      const [tbRes, slaRes, mlRes, ckRes, ktvRes, nvRes, ptRes, approvedRes, nhomRes] =
        await Promise.all([
          equipmentApi.search(),
          catalogApi.getMucUuTiens(),
          catalogApi.getMaLois(),
          catalogApi.getMauChecklists(),
          catalogApi.getHoSoKtv(),
          catalogApi.getNhanViens(),
          catalogApi.getPhuTungs(),
          knowledgeApi.searchFaultCodes({ trangThaiDuyet: 'DaDuyet' }),
          catalogApi.getNhomThietBis(),
        ]);
      if (tbRes.success && tbRes.data) setDevices(tbRes.data);
      if (slaRes.success && slaRes.data) setSlas(slaRes.data);
      if (mlRes.success && mlRes.data) setMaLois(mlRes.data);
      if (ckRes.success && ckRes.data) setChecklistTemplates(ckRes.data);
      if (ktvRes.success && ktvRes.data) setKtvList(ktvRes.data);
      if (nvRes.success && nvRes.data) setStaffList(nvRes.data);
      if (ptRes.success && ptRes.data) setSpareParts(ptRes.data);
      if (approvedRes.success && approvedRes.data) setApprovedFaultCodes(approvedRes.data);
      if (nhomRes.success && nhomRes.data) setNhomThietBis(nhomRes.data);
    } catch (err) {
      console.error('Lỗi tải danh mục dùng chung cho Vận hành bảo trì:', err);
    }
  };

  const loadRequestsData = async () => {
    setRequestsLoading(true);
    try {
      const res = await maintenanceApi.getYeuCaus({
        nguoiBaoId:
          (isOperatorRole || reqOnlyMine) && currentNhanVienId
            ? currentNhanVienId
            : undefined,
      });
      if (res.success && res.data) {
        setRequests(res.data);
        if (!hasAutoSelectedPendingRef.current) {
          hasAutoSelectedPendingRef.current = true;
          const pendingCount = res.data.filter(
            (r) => r.trangThaiYeuCau === 'ChoTiepNhan'
          ).length;
          if (canApproveRequest && pendingCount > 0) {
            setReqStatusFilter('ChoTiepNhan');
          }
        }
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách yêu cầu sự cố.');
    } finally {
      setRequestsLoading(false);
    }
  };

  const loadPlansData = async () => {
    setPlansLoading(true);
    try {
      const [khRes, fcRes] = await Promise.all([
        maintenanceApi.getKeHoachs({
          thietBiId: planDeviceFilter,
        }),
        maintenanceApi.getLichDuKien({
          thietBiId: planDeviceFilter,
        }),
      ]);
      if (khRes.success && khRes.data) setPlans(khRes.data);
      if (fcRes.success && fcRes.data) setForecastItems(fcRes.data);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải kế hoạch bảo trì.');
    } finally {
      setPlansLoading(false);
    }
  };

  const loadWorkOrdersData = async () => {
    setWoLoading(true);
    try {
      const res = await maintenanceApi.getLenhBaoTris({
        loaiLenh: woTypeFilter,
        thietBiId: woDeviceFilter,
        ktvId:
          (isTechnicianOnly || woOnlyMine) && currentNhanVienId
            ? currentNhanVienId
            : undefined,
      });
      if (res.success && res.data) {
        setWorkOrders(res.data);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách lệnh bảo trì.');
    } finally {
      setWoLoading(false);
    }
  };

  useEffect(() => {
    if (isTechnicianOnly && activeTab !== 'workorders') {
      setActiveTab('workorders');
    }
    if (isTechnicianOnly && !woOnlyMine) {
      setWoOnlyMine(true);
    }
  }, [isTechnicianOnly, activeTab, woOnlyMine]);

  useEffect(() => {
    loadCommonLookups();
  }, []);

  useEffect(() => {
    if (activeTab === 'requests') loadRequestsData();
    else if (activeTab === 'plans') loadPlansData();
    else if (activeTab === 'workorders') loadWorkOrdersData();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'requests') loadRequestsData();
  }, [reqOnlyMine, currentNhanVienId]);

  useEffect(() => {
    if (activeTab === 'plans') loadPlansData();
  }, [planDeviceFilter]);

  useEffect(() => {
    if (activeTab === 'workorders') loadWorkOrdersData();
  }, [
    woTypeFilter,
    woDeviceFilter,
    woOnlyMine,
    isTechnicianOnly,
    currentNhanVienId,
  ]);

  // ============================================================================
  // NGHIỆP VỤ TAB 1: TIẾP NHẬN & XỬ LÝ YÊU CẦU SỰ CỐ (4.1)
  // ============================================================================
  const activeDevices = useMemo(
    () => devices.filter((d) => d.trangThaiVanHanh !== 'NgungSuDung'),
    [devices]
  );

  const filteredRequests = useMemo(() => {
    const kw = reqKeyword.trim().toLowerCase();
    return requests.filter((r) => {
      if (reqStatusFilter && r.trangThaiYeuCau !== reqStatusFilter) return false;
      if (!isOperatorRole && reqOnlyOverdue && !r.isQuaHanPhanHoi) return false;
      if (
        reqOnlyMachineDown &&
        !(
          r.mayDangDung &&
          !['HoanThanh', 'TuChoi', 'DaHuy'].includes(r.trangThaiYeuCau)
        )
      ) {
        return false;
      }
      if (!kw) return true;
      return (
        r.yeuCauId.toLowerCase().includes(kw) ||
        r.thietBiId.toLowerCase().includes(kw) ||
        r.tenThietBi.toLowerCase().includes(kw) ||
        r.moTaTrieuChung.toLowerCase().includes(kw) ||
        r.tenNguoiBao.toLowerCase().includes(kw)
      );
    });
  }, [
    requests,
    reqKeyword,
    reqStatusFilter,
    reqOnlyOverdue,
    reqOnlyMachineDown,
    isOperatorRole,
  ]);

  const requestStats = useMemo(() => {
    return {
      total: requests.length,
      pending: requests.filter((r) => r.trangThaiYeuCau === 'ChoTiepNhan').length,
      approvedWaitingWo: requests.filter((r) => r.trangThaiYeuCau === 'DaPheDuyet').length,
      inProgress: requests.filter((r) =>
        ['DaPheDuyet', 'DangXuLy'].includes(r.trangThaiYeuCau)
      ).length,
      completedOrRejected: requests.filter((r) =>
        ['HoanThanh', 'TuChoi', 'DaHuy'].includes(r.trangThaiYeuCau)
      ).length,
      overdue: requests.filter((r) => r.isQuaHanPhanHoi).length,
      machineDown: requests.filter(
        (r) =>
          r.mayDangDung &&
          !['HoanThanh', 'TuChoi', 'DaHuy'].includes(r.trangThaiYeuCau)
      ).length,
    };
  }, [requests]);

  const handleOpenReqModal = (item?: YeuCauBaoTriDto | null) => {
    setEditingRequest(item || null);
    reqForm.resetFields();
    if (item) {
      setUploadedIssuePhotoPath(item.duongDanAnhSuCo || null);
      reqForm.setFieldsValue({
        thietBiId: item.thietBiId,
        mucUuTienDeXuatId: item.mucUuTienDeXuatId,
        mayDangDung: item.mayDangDung,
        moTaTrieuChung: item.moTaTrieuChung,
      });
    } else {
      setUploadedIssuePhotoPath(null);
      reqForm.setFieldsValue({
        thietBiId: activeDevices[0]?.thietBiId,
        mucUuTienDeXuatId: slas[1]?.mucUuTienId || slas[0]?.mucUuTienId || 2,
        mayDangDung: false,
      });
    }
    setReqModalOpen(true);
  };

  const handleUploadIssuePhoto = async (file: File) => {
    setUploadingPhoto(true);
    try {
      const res = await maintenanceApi.uploadAnhSuCo(file);
      if (res.success && res.data) {
        setUploadedIssuePhotoPath(res.data);
        message.success('Đã đính kèm ảnh chụp hiện trường sự cố.');
      } else {
        message.error(res.message || 'Không thể tải ảnh sự cố.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi tải ảnh sự cố.');
    } finally {
      setUploadingPhoto(false);
    }
    return false;
  };

  const handleSaveRequest = async (values: {
    thietBiId: string;
    mucUuTienDeXuatId: number;
    mayDangDung?: boolean;
    moTaTrieuChung: string;
  }) => {
    setReqSubmitting(true);
    try {
      const payload = {
        thietBiId: values.thietBiId,
        mucUuTienDeXuatId: Number(values.mucUuTienDeXuatId),
        mayDangDung: Boolean(values.mayDangDung),
        moTaTrieuChung: values.moTaTrieuChung.trim(),
        duongDanAnhSuCo: uploadedIssuePhotoPath,
      };
      const res = editingRequest
        ? await maintenanceApi.updateYeuCau(editingRequest.yeuCauId, payload)
        : await maintenanceApi.createYeuCau(payload);
      if (res.success) {
        message.success(
          res.message ||
            (editingRequest
              ? 'Đã cập nhật phiếu báo hỏng thiết bị.'
              : 'Đã gửi phiếu báo hỏng thiết bị thành công.')
        );
        setReqModalOpen(false);
        loadRequestsData();
        loadCommonLookups();
      } else {
        message.error(res.message || 'Không thể lưu phiếu báo hỏng.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi gửi phiếu báo hỏng.');
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleCancelRequest = async (yc: YeuCauBaoTriDto) => {
    try {
      const res = await maintenanceApi.huyYeuCau(yc.yeuCauId);
      if (res.success) {
        message.success(res.message || `Đã hủy yêu cầu báo hỏng ${yc.yeuCauId}.`);
        loadRequestsData();
        loadCommonLookups();
      } else {
        message.error(res.message || 'Không thể hủy yêu cầu.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi hủy yêu cầu báo hỏng.');
    }
  };

  const handleOpenEvalModal = (yc: YeuCauBaoTriDto) => {
    setEvalTarget(yc);
    setEvalDecision(true);
    evalForm.resetFields();
    evalForm.setFieldsValue({
      laPheDuyet: true,
      maLoiId: yc.maLoiId || '',
      mucUuTienChinhThucId: yc.mucUuTienDeXuatId,
      huongXuLy: yc.mayDangDung ? 'SuaChuaKhanCap' : 'SuaChuaTheoKeHoach',
      nhanDinhNguyenNhanSoBo: yc.nhanDinhNguyenNhanSoBo || '',
    });
    setEvalModalOpen(true);
  };

  const handleEvaluateRequest = async (values: any, dispatchImmediately = false) => {
    if (!evalTarget) return;
    setEvalSubmitting(true);
    try {
      const isApprove = Boolean(values.laPheDuyet);
      const res = await maintenanceApi.duyetHoacTuChoiYeuCau(
        evalTarget.yeuCauId,
        isApprove
          ? {
              laPheDuyet: true,
              maLoiId: values.maLoiId?.trim() || null,
              mucUuTienChinhThucId: Number(values.mucUuTienChinhThucId),
              huongXuLy: values.huongXuLy,
              nhanDinhNguyenNhanSoBo: values.nhanDinhNguyenNhanSoBo?.trim() || null,
            }
          : {
              laPheDuyet: false,
              lyDoTuChoi: values.lyDoTuChoi?.trim(),
            }
      );
      if (res.success) {
        message.success(
          res.message ||
            (isApprove
              ? 'Đã phê duyệt yêu cầu báo hỏng.'
              : 'Đã từ chối yêu cầu báo hỏng.')
        );
        const approvedTarget = res.data || evalTarget;
        setEvalModalOpen(false);
        loadRequestsData();
        loadCommonLookups();
        if (isApprove && dispatchImmediately) {
          handleOpenCreateWoFromReq(approvedTarget);
        }
      } else {
        message.error(res.message || 'Không thể xử lý yêu cầu.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi phê duyệt/từ chối yêu cầu.');
    } finally {
      setEvalSubmitting(false);
    }
  };

  const getDefaultShiftWindow = (base?: Dayjs): [Dayjs, Dayjs] => {
    const now = (base ?? dayjs()).second(0).millisecond(0);
    const minOfDay = now.hour() * 60 + now.minute();
    if (minOfDay < 360) {
      return minOfDay + 120 <= 360
        ? [now, now.add(2, 'hour')]
        : [now.hour(6).minute(0), now.hour(8).minute(0)];
    }
    if (minOfDay < 840) {
      return minOfDay + 120 <= 840
        ? [now, now.add(2, 'hour')]
        : [now.hour(14).minute(0), now.hour(16).minute(0)];
    }
    if (minOfDay < 1320) {
      return minOfDay + 120 <= 1320
        ? [now, now.add(2, 'hour')]
        : [now.hour(22).minute(0), now.add(1, 'day').hour(0).minute(0)];
    }
    return [now, now.add(2, 'hour')];
  };

  const handleOpenCreateWoFromReq = (yc: YeuCauBaoTriDto) => {
    setCreateWoSourceReq(yc);
    createWoForm.resetFields();
    const [start, end] = getDefaultShiftWindow();
    createWoForm.setFieldsValue({
      noiDungCongViec: `Khắc phục sự cố ${yc.tenThietBi}: ${yc.moTaTrieuChung}`,
      thoiGianDuKienBatDau: start,
      thoiGianDuKienKetThuc: end,
    });
    setCreateWoModalOpen(true);
  };

  const handleCreateWoFromReq = async (values: {
    noiDungCongViec: string;
    thoiGianDuKienBatDau: Dayjs;
    thoiGianDuKienKetThuc: Dayjs;
  }) => {
    if (!createWoSourceReq) return;
    setCreateWoSubmitting(true);
    try {
      const res = await maintenanceApi.taoLenhTuYeuCau({
        yeuCauId: createWoSourceReq.yeuCauId,
        noiDungCongViec: values.noiDungCongViec.trim(),
        thoiGianDuKienBatDau: values.thoiGianDuKienBatDau.format('YYYY-MM-DDTHH:mm:ss'),
        thoiGianDuKienKetThuc: values.thoiGianDuKienKetThuc.format(
          'YYYY-MM-DDTHH:mm:ss'
        ),
      });
      if (res.success && res.data) {
        message.success(
          `Đã khởi tạo lệnh sửa chữa ${res.data.lenhBaoTriId} từ yêu cầu ${createWoSourceReq.yeuCauId}.`
        );
        setCreateWoModalOpen(false);
        loadRequestsData();
        setActiveTab('workorders');
        handleOpenWoDetailModal(res.data.lenhBaoTriId);
      } else {
        message.error(res.message || 'Không thể khởi tạo lệnh sửa chữa.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tạo lệnh sửa chữa.');
    } finally {
      setCreateWoSubmitting(false);
    }
  };

  // ============================================================================
  // NGHIỆP VỤ TAB 2: KẾ HOẠCH BẢO TRÌ PHÒNG NGỪA (4.2)
  // ============================================================================
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (planStatusFilter && p.trangThaiKeHoach !== planStatusFilter) return false;
      if (planOnlyDueSoon && p.trangThaiHan !== 'SapDenHan') return false;
      if (
        planOnlyOverdue &&
        !(
          p.trangThaiHan === 'QuaHan_ChuaCoLenh' ||
          p.trangThaiHan === 'QuaHan_DangCoLenh'
        )
      ) {
        return false;
      }
      return true;
    });
  }, [plans, planStatusFilter, planOnlyDueSoon, planOnlyOverdue]);

  const planStats = useMemo(() => {
    return {
      total: plans.length,
      active: plans.filter((p) => p.trangThaiKeHoach === 'DangApDung').length,
      dueSoon: plans.filter((p) => p.trangThaiHan === 'SapDenHan').length,
      overdue: plans.filter(
        (p) =>
          p.trangThaiHan === 'QuaHan_ChuaCoLenh' ||
          p.trangThaiHan === 'QuaHan_DangCoLenh'
      ).length,
    };
  }, [plans]);

  // Lọc danh sách Mẫu Checklist đang áp dụng khớp với Nhóm thiết bị của máy đang chọn trong Form Kế hoạch
  const matchingChecklistsForPlanForm = useMemo(() => {
    const activeCks = checklistTemplates.filter(
      (c) => c.trangThaiHieuLuc === 'DangApDung'
    );
    if (!selectedDeviceInPlanForm) return activeCks;
    const tb = devices.find((d) => d.thietBiId === selectedDeviceInPlanForm);
    if (!tb) return activeCks;
    return activeCks.filter((c) => c.nhomThietBiId === tb.nhomThietBiId);
  }, [checklistTemplates, devices, selectedDeviceInPlanForm]);

  const handleSyncPmWorkOrders = async () => {
    setSyncingPm(true);
    try {
      const res = await maintenanceApi.syncWorkOrders();
      if (res.success && res.data) {
        if (res.data.soLenhMoiSinh > 0) {
          message.success(
            `Đồng bộ thành công: Đã tự động sinh ${
              res.data.soLenhMoiSinh
            } lệnh bảo trì định kỳ (${res.data.danhSachMaLenhMoi.join(', ')}).`
          );
        } else {
          message.info(
            'Đã kiểm tra đồng bộ: Tất cả kế hoạch đến hạn đều đã có lệnh mở hoặc chưa tới ngày sinh lệnh.'
          );
        }
        loadPlansData();
        loadWorkOrdersData();
      } else {
        message.error(res.message || 'Không thể đồng bộ sinh lệnh định kỳ.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi đồng bộ kế hoạch bảo trì.');
    } finally {
      setSyncingPm(false);
    }
  };

  const handleOpenPlanModal = (item?: KeHoachBaoTriDto | null) => {
    setEditingPlan(item || null);
    planForm.resetFields();
    if (item) {
      setSelectedDeviceInPlanForm(item.thietBiId);
      planForm.setFieldsValue({
        keHoachId: item.keHoachId,
        tenKeHoach: item.tenKeHoach,
        thietBiId: item.thietBiId,
        mauChecklistId: item.mauChecklistId,
        donViChuKy: item.donViChuKy,
        giaTriChuKy: item.giaTriChuKy,
        soNgaySinhLenhTruoc: item.soNgaySinhLenhTruoc,
        thoiGianDuKienPhut: item.thoiGianDuKienPhut,
        ngayBatDauApDung: dayjs(item.ngayBatDauApDung),
        trangThaiKeHoach: item.trangThaiKeHoach,
        moTa: item.moTa || '',
      });
    } else {
      const firstDevice = activeDevices[0];
      setSelectedDeviceInPlanForm(firstDevice?.thietBiId);
      const matchingCk = checklistTemplates.find(
        (c) =>
          c.trangThaiHieuLuc === 'DangApDung' &&
          c.nhomThietBiId === firstDevice?.nhomThietBiId
      );
      planForm.setFieldsValue({
        thietBiId: firstDevice?.thietBiId,
        mauChecklistId: matchingCk?.mauChecklistId,
        donViChuKy: 'Thang',
        giaTriChuKy: 1,
        soNgaySinhLenhTruoc: 3,
        thoiGianDuKienPhut: 60,
        ngayBatDauApDung: dayjs(),
        trangThaiKeHoach: 'DangApDung',
      });
    }
    setPlanModalOpen(true);
  };

  const handleDeviceChangeInPlanForm = (thietBiId: string) => {
    setSelectedDeviceInPlanForm(thietBiId);
    const tb = devices.find((d) => d.thietBiId === thietBiId);
    const matchingCk = checklistTemplates.find(
      (c) =>
        c.trangThaiHieuLuc === 'DangApDung' && c.nhomThietBiId === tb?.nhomThietBiId
    );
    planForm.setFieldValue('mauChecklistId', matchingCk?.mauChecklistId);
  };

  const handleSavePlan = async (values: any) => {
    setPlanSubmitting(true);
    try {
      const payload = {
        keHoachId: values.keHoachId.trim(),
        tenKeHoach: values.tenKeHoach.trim(),
        thietBiId: values.thietBiId,
        mauChecklistId: values.mauChecklistId,
        donViChuKy: values.donViChuKy,
        giaTriChuKy: Number(values.giaTriChuKy),
        soNgaySinhLenhTruoc: Number(values.soNgaySinhLenhTruoc || 0),
        thoiGianDuKienPhut: Number(values.thoiGianDuKienPhut || 60),
        ngayBatDauApDung: values.ngayBatDauApDung.format('YYYY-MM-DD'),
        // Ngày đến hạn tiếp theo do backend tự tính theo chu kỳ, không gửi giá trị nhập tay
        ngayDenHanTiepTheo: null,
        trangThaiKeHoach: values.trangThaiKeHoach,
        moTa: values.moTa?.trim() || null,
      };
      const res = editingPlan
        ? await maintenanceApi.updateKeHoach(editingPlan.keHoachId, payload)
        : await maintenanceApi.createKeHoach(payload);
      if (res.success) {
        if (res.warnings && res.warnings.length > 0) {
          message.warning(res.warnings.join(' | '));
        } else {
          message.success(
            res.message ||
              (editingPlan
                ? 'Đã cập nhật kế hoạch bảo trì định kỳ.'
                : 'Đã tạo kế hoạch bảo trì định kỳ mới.')
          );
        }
        setPlanModalOpen(false);
        loadPlansData();
      } else {
        message.error(res.message || 'Không thể lưu kế hoạch bảo trì.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu kế hoạch bảo trì.');
    } finally {
      setPlanSubmitting(false);
    }
  };

  const handleChangePlanStatus = async (kh: KeHoachBaoTriDto, trangThaiMoi: string) => {
    try {
      const res = await maintenanceApi.updateTrangThaiKeHoach(
        kh.keHoachId,
        trangThaiMoi
      );
      if (res.success) {
        message.success(
          `Đã chuyển trạng thái kế hoạch "${kh.tenKeHoach}" sang ${
            TrangThaiKeHoachMetaMap[trangThaiMoi]?.text || trangThaiMoi
          }.`
        );
        loadPlansData();
      } else {
        message.error(res.message || 'Không thể đổi trạng thái kế hoạch.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi đổi trạng thái kế hoạch.');
    }
  };

  const handleOpenPlanHistory = async (kh: KeHoachBaoTriDto) => {
    setPlanHistoryTarget(kh);
    setPlanHistoryModalOpen(true);
    setPlanHistoryLoading(true);
    try {
      const res = await maintenanceApi.getLichSuKeHoach(kh.keHoachId);
      if (res.success && res.data) {
        setPlanHistoryList(res.data);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải lịch sử kỳ bảo trì.');
    } finally {
      setPlanHistoryLoading(false);
    }
  };

  // ============================================================================
  // NGHIỆP VỤ TAB 3: ĐIỀU PHỐI, THỰC HIỆN & NGHIỆM THU LỆNH BẢO TRÌ (4.3 & 4.4)
  // ============================================================================
  const filteredWorkOrders = useMemo(() => {
    const kw = woKeyword.trim().toLowerCase();
    return workOrders.filter((w) => {
      if (woStatusFilter && w.trangThaiLenh !== woStatusFilter) return false;
      if (
        woStatusGroupFilter === 'waiting' &&
        !['MoiTao', 'DaPhanCong'].includes(w.trangThaiLenh)
      ) {
        return false;
      }
      if (
        woStatusGroupFilter === 'inProgress' &&
        !['DangThucHien', 'TamDung'].includes(w.trangThaiLenh)
      ) {
        return false;
      }
      if (
        woStatusGroupFilter === 'pendingClose' &&
        !['DaHoanThanh', 'DaNghiemThu'].includes(w.trangThaiLenh)
      ) {
        return false;
      }
      if (woOnlyOverdue && !w.isTreHan) return false;
      if (!kw) return true;
      return (
        w.lenhBaoTriId.toLowerCase().includes(kw) ||
        w.thietBiId.toLowerCase().includes(kw) ||
        w.tenThietBi.toLowerCase().includes(kw) ||
        w.noiDungCongViec.toLowerCase().includes(kw)
      );
    });
  }, [
    workOrders,
    woKeyword,
    woStatusFilter,
    woStatusGroupFilter,
    woOnlyOverdue,
  ]);

  const isAssignedToCurrentWo = useMemo(() => {
    if (!woDetail || !currentNhanVienId) return false;
    return woDetail.phanCong.some(
      (p) =>
        p.kyThuatVienId === currentNhanVienId &&
        p.trangThaiPhanCong !== 'HuyDieuChuyen'
    );
  }, [woDetail, currentNhanVienId]);

  const canActAsAssignedKtv = isAssignedToCurrentWo;

  const isWithinShiftClient = (
    ca?: string | null,
    start?: Dayjs,
    end?: Dayjs
  ): boolean => {
    if (!start || !end || !start.isBefore(end)) return false;
    if (!ca) return true;
    const sMin = start.hour() * 60 + start.minute();

    // Chỉ cần giờ bắt đầu dự kiến nằm trong ca của KTV (>= giờ bắt đầu ca và trước giờ kết thúc ca);
    // giờ kết thúc dự kiến phụ thuộc tiến độ sửa máy.
    if (ca === 'Ca 1') return sMin >= 360 && sMin < 840;
    if (ca === 'Ca 2') return sMin >= 840 && sMin < 1320;
    if (ca === 'HanhChinh') return sMin >= 480 && sMin < 1020;
    if (ca === 'Ca 3') return sMin >= 1320 || sMin < 360;
    return true;
  };

  // Kiểm tra điều kiện KTV chỉ được bấm Bắt đầu khi đến giờ vào ca tối đa trước 15 phút
  const ktvStartShiftGate = useMemo(() => {
    if (!woDetail || !currentNhanVienId) {
      return { canStartNow: true, reason: '' };
    }
    const myPc = woDetail.phanCong.find(
      (p) =>
        p.kyThuatVienId === currentNhanVienId &&
        p.trangThaiPhanCong !== 'HuyDieuChuyen'
    );
    if (!myPc || !myPc.caLamViec) {
      return { canStartNow: true, reason: '' };
    }

    const getShiftStart = (ca: string, anchor: Dayjs): Dayjs => {
      const d = anchor.startOf('day');
      if (ca === 'Ca 1') return d.add(6, 'hour');
      if (ca === 'Ca 2') return d.add(14, 'hour');
      if (ca === 'HanhChinh') return d.add(8, 'hour');
      if (ca === 'Ca 3') {
        return anchor.hour() < 6
          ? d.subtract(1, 'day').add(22, 'hour')
          : d.add(22, 'hour');
      }
      return d;
    };

    const now = dayjs();
    const assignedStart = getShiftStart(myPc.caLamViec, dayjs(myPc.khungGioBatDau));
    const todayStart = getShiftStart(myPc.caLamViec, now);
    const effectiveShiftStart = assignedStart.isAfter(todayStart)
      ? assignedStart
      : todayStart;
    const earliestAllowed = effectiveShiftStart.subtract(15, 'minute');

    if (now.isBefore(earliestAllowed)) {
      return {
        canStartNow: false,
        reason: `Chưa đến giờ vào ca (${getCaLamViecLabel(
          myPc.caLamViec
        )}): KTV chỉ được bấm Bắt đầu tối đa trước giờ vào ca 15 phút (từ ${earliestAllowed.format(
          'HH:mm DD/MM/YYYY'
        )}).`,
      };
    }
    return { canStartNow: true, reason: '' };
  }, [woDetail, currentNhanVienId]);

  const assignKtvSelectOptions = useMemo(() => {
    const woDevice = devices.find((d) => d.thietBiId === woDetail?.thietBiId);
    const targetNhomId = woDevice?.nhomThietBiId;

    const toOption = (k: ChuyenMonKtvDto, disabled = false) => {
      const skills = k.nhomThietBi.map((n) => n.tenNhom).join(', ');
      return {
        value: k.nhanVienId,
        disabled,
        label: `${k.hoTen} (${k.nhanVienId}) | ${getCaLamViecLabel(
          k.caLamViec
        )} | Chuyên môn: ${skills || 'Chưa gán'}`,
      };
    };

    const qualified: { value: string; label: string; disabled?: boolean }[] = [];
    const others: { value: string; label: string; disabled?: boolean }[] = [];

    ktvList.forEach((k) => {
      const hasSkill =
        !targetNhomId ||
        k.nhomThietBi.some((n) => n.nhomThietBiId === targetNhomId);
      const ready = k.trangThaiSanSang !== 'NghiPhep';
      const inShift = isWithinShiftClient(
        k.caLamViec,
        assignStartWatch,
        assignEndWatch
      );
      if (ready && hasSkill && inShift) {
        qualified.push(toOption(k, false));
      } else {
        others.push(toOption(k, true));
      }
    });

    const groups: {
      label: string;
      options: { value: string; label: string; disabled?: boolean }[];
    }[] = [];
    if (qualified.length > 0) {
      groups.push({
        label: `KTV khả dụng đúng chuyên môn & ca (${qualified.length})`,
        options: qualified,
      });
    }
    if (others.length > 0) {
      groups.push({
        label: `KTV ngoài ca / khác chuyên môn / nghỉ phép (Không thể chọn) (${others.length})`,
        options: others,
      });
    }
    return groups;
  }, [ktvList, devices, woDetail?.thietBiId, assignStartWatch, assignEndWatch]);

  // Nếu đã chọn KTV nhưng người dùng sửa lại Khung giờ bắt đầu/kết thúc nằm ngoài ca của KTV đó -> tự động bỏ chọn KTV
  useEffect(() => {
    const selectedKtvId = assignForm.getFieldValue('kyThuatVienId');
    if (!selectedKtvId || !assignStartWatch || !assignEndWatch) return;
    const ktv = ktvList.find((k) => k.nhanVienId === selectedKtvId);
    if (!ktv) return;
    const woDevice = devices.find((d) => d.thietBiId === woDetail?.thietBiId);
    const targetNhomId = woDevice?.nhomThietBiId;
    const hasSkill =
      !targetNhomId ||
      ktv.nhomThietBi.some((n) => n.nhomThietBiId === targetNhomId);
    const ready = ktv.trangThaiSanSang !== 'NghiPhep';
    const inShift = isWithinShiftClient(
      ktv.caLamViec,
      assignStartWatch,
      assignEndWatch
    );
    if (!ready || !hasSkill || !inShift) {
      assignForm.setFieldValue('kyThuatVienId', undefined);
      message.warning(
        `Đã bỏ chọn KTV ${ktv.hoTen} do khung giờ bắt đầu (${assignStartWatch.format(
          'HH:mm'
        )}) không nằm trong ca làm việc (${getCaLamViecLabel(ktv.caLamViec)}).`
      );
    }
  }, [assignStartWatch, assignEndWatch, ktvList, devices, woDetail?.thietBiId]);

  const woStats = useMemo(() => {
    return {
      total: workOrders.length,
      waiting: workOrders.filter((w) =>
        ['MoiTao', 'DaPhanCong'].includes(w.trangThaiLenh)
      ).length,
      inProgress: workOrders.filter((w) =>
        ['DangThucHien', 'TamDung'].includes(w.trangThaiLenh)
      ).length,
      pendingClose: workOrders.filter((w) =>
        ['DaHoanThanh', 'DaNghiemThu'].includes(w.trangThaiLenh)
      ).length,
      closed: workOrders.filter((w) => w.trangThaiLenh === 'DaDong').length,
      overdue: workOrders.filter((w) => w.isTreHan).length,
    };
  }, [workOrders]);

  const handleOpenRescheduleModal = (wo: LenhBaoTriDto) => {
    setRescheduleTarget(wo);
    rescheduleForm.setFieldsValue({
      thoiGianDuKienBatDau: dayjs(wo.thoiGianDuKienBatDau),
      thoiGianDuKienKetThuc: dayjs(wo.thoiGianDuKienKetThuc),
    });
    setRescheduleModalOpen(true);
  };

  const handleRescheduleWo = async (values: {
    thoiGianDuKienBatDau: Dayjs;
    thoiGianDuKienKetThuc: Dayjs;
  }) => {
    if (!rescheduleTarget) return;
    setRescheduleSubmitting(true);
    try {
      const res = await maintenanceApi.doiLichLenh(rescheduleTarget.lenhBaoTriId, {
        thoiGianDuKienBatDau: values.thoiGianDuKienBatDau.format(
          'YYYY-MM-DDTHH:mm:ss'
        ),
        thoiGianDuKienKetThuc: values.thoiGianDuKienKetThuc.format(
          'YYYY-MM-DDTHH:mm:ss'
        ),
      });
      if (res.success) {
        message.success(
          res.message ||
            `Đã cập nhật lịch dự kiến cho lệnh ${rescheduleTarget.lenhBaoTriId}.`
        );
        setRescheduleModalOpen(false);
        loadWorkOrdersData();
        loadPlansData();
        if (woDetail?.lenhBaoTriId === rescheduleTarget.lenhBaoTriId) {
          refreshWoDetail(rescheduleTarget.lenhBaoTriId);
        }
      } else {
        message.error(res.message || 'Không thể dời lịch lệnh bảo trì.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi dời lịch lệnh bảo trì.');
    } finally {
      setRescheduleSubmitting(false);
    }
  };

  const refreshWoDetail = async (lenhBaoTriId: string) => {
    setWoDetailLoading(true);
    try {
      const res = await maintenanceApi.getLenhDetail(lenhBaoTriId);
      if (res.success && res.data) {
        const w = res.data;
        setWoDetail(w);

        // Khởi tạo khung giờ mặc định cho form Phân công KTV
        assignForm.setFieldsValue({
          khungGioBatDau: dayjs(w.thoiGianDuKienBatDau),
          khungGioKetThuc: dayjs(w.thoiGianDuKienKetThuc),
          vaiTroTrongLenh: 'ThoChinh',
          choPhepChenNgang: false,
        });
        setAssignChenNgang(false);

        // Tải định mức linh kiện của thiết bị để gợi ý dự trù phụ tùng
        try {
          const bomRes = await equipmentApi.getDinhMuc(w.thietBiId);
          if (bomRes.success && bomRes.data) {
            setDeviceBomForWo(bomRes.data);
          }
        } catch {
          setDeviceBomForWo([]);
        }

        // Nếu là Lệnh bảo trì phòng ngừa -> tải danh sách hạng mục từ mẫu Checklist của kế hoạch
        if (w.loaiLenh === 'BaoTriPhongNgua') {
          let templateItems: HangMucChecklistDto[] = [];
          if (w.keHoachId) {
            try {
              const khRes = await maintenanceApi.getKeHoachs({
                thietBiId: w.thietBiId,
              });
              const kh = khRes.data?.find((k) => k.keHoachId === w.keHoachId);
              if (kh?.mauChecklistId) {
                const ckRes = await catalogApi.getMauChecklistById(kh.mauChecklistId);
                if (ckRes.success && ckRes.data) {
                  templateItems = ckRes.data.hangMuc;
                }
              }
            } catch {
              // ignore
            }
          }
          setWoTemplateItems(templateItems);

          // Khởi tạo giá trị đang nhập trên bảng Checklist
          const map: Record<
            number,
            { giaTriDoThucTe?: number | null; ketLuan?: string; ghiChu?: string }
          > = {};
          const existingMap = new Map(
            (w.ketQuaChecklist || []).map((c) => [c.hangMucId, c])
          );
          const sourceList =
            templateItems.length > 0
              ? templateItems
              : (w.ketQuaChecklist || []).map((c) => ({
                  hangMucId: c.hangMucId,
                  mauChecklistId: '',
                  nhomBoPhan: c.nhomBoPhan,
                  noiDungCongViec: c.noiDungCongViec,
                  kieuKetQua: c.kieuKetQua,
                  tieuChuanYeuCau: '',
                  giaTriMin: c.giaTriMin,
                  giaTriMax: c.giaTriMax,
                  donViDo: c.donViDo,
                  thuTuThucHien: 1,
                }));

          sourceList.forEach((item) => {
            const ex = existingMap.get(item.hangMucId);
            map[item.hangMucId] = {
              giaTriDoThucTe: ex?.giaTriDoThucTe ?? null,
              ketLuan: ex?.ketLuan || 'Dat',
              ghiChu: ex?.ghiChu || '',
            };
          });
          setCkInputValues(map);
        } else {
          // Nếu là Lệnh bảo trì sự cố -> khởi tạo form Báo cáo sự cố:
          // - Thời điểm bắt đầu công việc = thời điểm KTV bấm nhận lệnh (thoiDiemThucTeBatDau)
          // - Thời điểm khôi phục vận hành = thời điểm KTV bấm hoàn thành công việc (thoiDiemThucTeKetThuc)
          const bc = w.baoCaoSuCo;
          const coDung = bc ? bc.coDungMay : true;
          const startDt = w.thoiDiemThucTeBatDau
            ? dayjs(w.thoiDiemThucTeBatDau)
            : bc?.thoiDiemXayRa
              ? dayjs(bc.thoiDiemXayRa)
              : dayjs(w.thoiGianDuKienBatDau);
          const endDt = w.thoiDiemThucTeKetThuc
            ? dayjs(w.thoiDiemThucTeKetThuc)
            : bc?.thoiDiemKhoiPhuc
              ? dayjs(bc.thoiDiemKhoiPhuc)
              : dayjs();
          setIncCoDungMay(coDung);
          setIncStartTime(startDt);
          setIncEndTime(endDt);
          const matchingReq = w.yeuCauId
            ? requests.find((r) => r.yeuCauId === w.yeuCauId)
            : undefined;
          const preliminaryFaultId =
            w.maLoiSoBoId || matchingReq?.maLoiId || undefined;
          incForm.setFieldsValue({
            maLoiChinhThucId: bc?.maLoiChinhThucId || preliminaryFaultId,
            mucDoAnhHuongPhanTram: bc?.mucDoAnhHuongPhanTram ?? 100,
            coDungMay: coDung,
            thoiDiemXayRa: startDt,
            thoiDiemKhoiPhuc: endDt,
            moTaHuHong: bc?.moTaHuHong || w.noiDungCongViec,
            nguyenNhanGocRe: bc?.nguyenNhanGocRe || '',
            bienPhapKhacPhuc: bc?.bienPhapKhacPhuc || '',
          });
          setKbSuggestQuery(w.noiDungCongViec || '');
          knowledgeApi
            .searchKnowledgeBase({ keyword: w.noiDungCongViec || undefined })
            .then((kbRes) => {
              if (kbRes.success && kbRes.data) {
                setKbSuggestItems(kbRes.data.items.slice(0, 3));
              }
            })
            .catch(() => {
              setKbSuggestItems([]);
            });
        }

        // Khởi tạo form Nghiệm thu bàn giao BM-06
        const mainTech =
          w.phanCong.find((p) => p.vaiTroTrongLenh === 'ThoChinh')?.kyThuatVienId ||
          w.phanCong[0]?.kyThuatVienId ||
          staffList[0]?.nhanVienId;
        acceptanceForm.setFieldsValue({
          nguoiBanGiaoId: w.nguoiBanGiaoId || mainTech,
          nguoiKyNhanId:
            w.nguoiKyNhanId || currentNhanVienId || staffList[0]?.nhanVienId,
          tinhTrangSauBaoTri: w.tinhTrangSauBaoTri || 'DatChuan',
          nhanXetNghiemThu: w.nhanXetNghiemThu || '',
        });
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải chi tiết lệnh bảo trì.');
    } finally {
      setWoDetailLoading(false);
    }
  };

  const handleOpenWoDetailModal = async (
    lenhBaoTriId: string,
    defaultTab?: string
  ) => {
    setActiveWoTab(defaultTab || (isTechnicianOnly ? 'execution' : 'overview'));
    setPartPlanRows([]);
    setPartPlanNote('');
    setWoDetailModalOpen(true);
    await refreshWoDetail(lenhBaoTriId);
  };

  // Điều khiển Bắt đầu / Tạm dừng / Tiếp tục / Hoàn thành lệnh (4.4.1)
  const handleStartWo = async () => {
    if (!woDetail) return;
    try {
      const res = await maintenanceApi.batDauLenh(woDetail.lenhBaoTriId);
      if (res.success) {
        message.success(
          res.message ||
            'Đã bắt đầu thực hiện lệnh bảo trì (Trạng thái thiết bị chuyển sang Đang bảo trì).'
        );
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
      } else {
        message.error(res.message || 'Không thể bắt đầu lệnh.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi bắt đầu lệnh bảo trì.');
    }
  };

  const handlePauseWo = async (values: { lyDoTamDung: string }) => {
    if (!woDetail) return;
    setPauseSubmitting(true);
    try {
      const res = await maintenanceApi.tamDungLenh(
        woDetail.lenhBaoTriId,
        values.lyDoTamDung.trim()
      );
      if (res.success) {
        message.success(res.message || 'Đã tạm dừng thực hiện lệnh bảo trì.');
        setPauseModalOpen(false);
        pauseForm.resetFields();
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
      } else {
        message.error(res.message || 'Không thể tạm dừng lệnh.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tạm dừng lệnh bảo trì.');
    } finally {
      setPauseSubmitting(false);
    }
  };

  const handleResumeWo = async () => {
    if (!woDetail) return;
    try {
      const res = await maintenanceApi.tiepTucLenh(woDetail.lenhBaoTriId);
      if (res.success) {
        message.success(res.message || 'Đã tiếp tục thực hiện lệnh bảo trì.');
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
      } else {
        message.error(res.message || 'Không thể tiếp tục lệnh.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tiếp tục lệnh bảo trì.');
    }
  };

  const handleOpenFinishModal = () => {
    if (!woDetail) return;
    setFinishModalOpen(true);
  };

  const handleFinishWo = async () => {
    if (!woDetail) return;
    setFinishSubmitting(true);
    try {
      const res = await maintenanceApi.ketThucLenh(woDetail.lenhBaoTriId, {});
      if (res.success) {
        message.success(
          res.message ||
            'Đã xác nhận hoàn thành công việc; hệ thống tự động chốt giờ công thực tế.'
        );
        setFinishModalOpen(false);
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
      } else {
        message.error(res.message || 'Không thể kết thúc lệnh.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi kết thúc lệnh bảo trì.');
    } finally {
      setFinishSubmitting(false);
    }
  };

  const handleCancelWo = async (values: { lyDoHuy?: string }) => {
    if (!woDetail) return;
    setCancelWoSubmitting(true);
    try {
      const res = await maintenanceApi.huyLenh(
        woDetail.lenhBaoTriId,
        values.lyDoHuy?.trim()
      );
      if (res.success) {
        message.success(res.message || 'Đã hủy lệnh bảo trì và giải phóng vật tư dự trù.');
        setCancelWoModalOpen(false);
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
        loadRequestsData();
      } else {
        message.error(res.message || 'Không thể hủy lệnh bảo trì.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi hủy lệnh bảo trì.');
    } finally {
      setCancelWoSubmitting(false);
    }
  };

  // Phân công KTV vào lệnh (4.3.3)
  const handleAssignKtv = async (values: {
    kyThuatVienId: string;
    khungGioBatDau: Dayjs;
    khungGioKetThuc: Dayjs;
    vaiTroTrongLenh: string;
    choPhepChenNgang?: boolean;
    lyDoTamDung?: string;
  }) => {
    if (!woDetail) return;
    const selectedKtv = ktvList.find((k) => k.nhanVienId === values.kyThuatVienId);
    if (
      selectedKtv &&
      !isWithinShiftClient(
        selectedKtv.caLamViec,
        values.khungGioBatDau,
        values.khungGioKetThuc
      )
    ) {
      message.error(
        `Khung giờ bắt đầu (${values.khungGioBatDau.format(
          'HH:mm'
        )}) không nằm trong ca làm việc (${getCaLamViecLabel(
          selectedKtv.caLamViec
        )}) của KTV ${selectedKtv.hoTen}.`
      );
      return;
    }
    setAssignSubmitting(true);
    try {
      const res = await maintenanceApi.phanCongKtv(woDetail.lenhBaoTriId, {
        kyThuatVienId: values.kyThuatVienId,
        khungGioBatDau: values.khungGioBatDau.format('YYYY-MM-DDTHH:mm:ss'),
        khungGioKetThuc: values.khungGioKetThuc.format('YYYY-MM-DDTHH:mm:ss'),
        vaiTroTrongLenh: values.vaiTroTrongLenh,
        choPhepChenNgang: Boolean(values.choPhepChenNgang),
        lyDoTamDung: values.choPhepChenNgang
          ? values.lyDoTamDung?.trim() || 'Điều chuyển ưu tiên xử lý sự cố khẩn cấp'
          : null,
      });
      if (res.success) {
        message.success(res.message || 'Đã phân công kỹ thuật viên thực hiện lệnh.');
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
      } else {
        message.error(res.message || 'Không thể phân công kỹ thuật viên.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi phân công kỹ thuật viên.');
    } finally {
      setAssignSubmitting(false);
    }
  };

  const handleUnassignKtv = async (phanCongId: number) => {
    if (!woDetail) return;
    try {
      const res = await maintenanceApi.huyPhanCongKtv(phanCongId);
      if (res.success) {
        message.success('Đã gỡ phân công kỹ thuật viên.');
        await refreshWoDetail(woDetail.lenhBaoTriId);
      } else {
        message.error(res.message || 'Không thể gỡ phân công.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi gỡ phân công KTV.');
    }
  };

  // Lưu kết quả Checklist định kỳ (4.4.2)
  const handleSaveChecklistResults = async () => {
    if (!woDetail) return;
    const sourceList =
      woTemplateItems.length > 0
        ? woTemplateItems
        : (woDetail.ketQuaChecklist || []).map((c) => ({
            hangMucId: c.hangMucId,
            noiDungCongViec: c.noiDungCongViec,
            kieuKetQua: c.kieuKetQua,
          }));

    const payload = [];
    for (const item of sourceList) {
      const entry = ckInputValues[item.hangMucId];
      if (item.kieuKetQua === 'NhapSoDo') {
        if (entry?.giaTriDoThucTe === null || entry?.giaTriDoThucTe === undefined) {
          message.error(
            `Vui lòng nhập giá trị đo thực tế cho hạng mục "${item.noiDungCongViec}".`
          );
          return;
        }
        payload.push({
          hangMucId: item.hangMucId,
          giaTriDoThucTe: Number(entry.giaTriDoThucTe),
          ghiChu: entry.ghiChu?.trim() || null,
        });
      } else {
        payload.push({
          hangMucId: item.hangMucId,
          ketLuan: entry?.ketLuan || 'Dat',
          ghiChu: entry?.ghiChu?.trim() || null,
        });
      }
    }

    setCkSaving(true);
    try {
      const res = await maintenanceApi.luuKetQuaChecklist(
        woDetail.lenhBaoTriId,
        payload
      );
      if (res.success) {
        if (res.warnings && res.warnings.length > 0) {
          message.warning(res.warnings.join(' | '));
        } else {
          message.success(res.message || 'Đã lưu kết quả kiểm tra checklist định kỳ.');
        }
        await refreshWoDetail(woDetail.lenhBaoTriId);
      } else {
        message.error(res.message || 'Không thể lưu kết quả checklist.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu kết quả checklist.');
    } finally {
      setCkSaving(false);
    }
  };

  // Lưu Báo cáo xử lý sự cố & tính thời gian dừng máy (4.4.3)
  const computedDowntimeHours = useMemo(() => {
    if (!incCoDungMay || !incStartTime || !incEndTime) return 0;
    const diff = incEndTime.diff(incStartTime, 'hour', true);
    return diff > 0 ? Number(diff.toFixed(2)) : 0;
  }, [incCoDungMay, incStartTime, incEndTime]);

  const handleSaveIncidentReport = async (values: any) => {
    if (!woDetail) return;
    setIncSaving(true);
    try {
      const res = await maintenanceApi.luuBaoCaoSuCo(woDetail.lenhBaoTriId, {
        maLoiChinhThucId: values.maLoiChinhThucId,
        coDungMay: Boolean(values.coDungMay),
        thoiDiemXayRa:
          values.coDungMay && values.thoiDiemXayRa
            ? values.thoiDiemXayRa.format('YYYY-MM-DDTHH:mm:ss')
            : null,
        thoiDiemKhoiPhuc:
          values.coDungMay && values.thoiDiemKhoiPhuc
            ? values.thoiDiemKhoiPhuc.format('YYYY-MM-DDTHH:mm:ss')
            : null,
        moTaHuHong: values.moTaHuHong.trim(),
        nguyenNhanGocRe: values.nguyenNhanGocRe.trim(),
        mucDoAnhHuongPhanTram: Number(values.mucDoAnhHuongPhanTram ?? 100),
        bienPhapKhacPhuc: values.bienPhapKhacPhuc.trim(),
      });
      if (res.success) {
        message.success(res.message || 'Đã lưu báo cáo xử lý sự cố.');
        await refreshWoDetail(woDetail.lenhBaoTriId);
      } else {
        message.error(res.message || 'Không thể lưu báo cáo sự cố.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu báo cáo sự cố.');
    } finally {
      setIncSaving(false);
    }
  };

  const handleSearchKbSuggestions = async (overrideQuery?: string) => {
    const q = overrideQuery !== undefined ? overrideQuery : kbSuggestQuery;
    setKbSuggestLoading(true);
    try {
      const res = await knowledgeApi.searchKnowledgeBase({
        keyword: q.trim() || undefined,
      });
      if (res.success && res.data) {
        setKbSuggestItems(res.data.items.slice(0, 4));
      } else {
        setKbSuggestItems([]);
      }
    } catch {
      setKbSuggestItems([]);
    } finally {
      setKbSuggestLoading(false);
    }
  };

  const handleToggleTypicalLessonOnWo = async () => {
    if (!woDetail?.baoCaoSuCo) return;
    const nextVal = !woDetail.baoCaoSuCo.laBaiHocTieuBieu;
    setTypicalToggling(true);
    try {
      const res = await knowledgeApi.toggleTypicalLesson(
        woDetail.baoCaoSuCo.baoCaoSuCoId,
        nextVal
      );
      if (res.success) {
        message.success(
          res.message ||
            (nextVal
              ? 'Đã gắn báo cáo sự cố vào Kho Bài học tiêu biểu.'
              : 'Đã gỡ khỏi danh mục Bài học tiêu biểu.')
        );
        await refreshWoDetail(woDetail.lenhBaoTriId);
      } else {
        message.error(res.message || 'Không thể cập nhật bài học tiêu biểu.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật bài học tiêu biểu.');
    } finally {
      setTypicalToggling(false);
    }
  };

  const handleSubmitProposeFaultFromWo = async (values: FaultCodeProposeReq) => {
    setProposeFaultSubmitting(true);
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
        message.info(
          `Đã gửi đề xuất mã lỗi ${res.data.maLoiId} (Chờ Trưởng bộ phận duyệt tại Kho tri thức & Mã lỗi trước khi chọn chính thức).`,
          6
        );
        setProposeFaultOpen(false);
      } else {
        message.error(res.message || 'Không thể gửi đề xuất mã lỗi mới.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi đề xuất mã lỗi mới.');
    } finally {
      setProposeFaultSubmitting(false);
    }
  };

  // Lập Phiếu dự trù phụ tùng theo lệnh (4.3.4) & Khai báo thực dùng (4.4.4)
  const handleFillPartsFromDeviceBom = () => {
    if (deviceBomForWo.length === 0) {
      message.info('Thiết bị này chưa được khai báo định mức linh kiện.');
      return;
    }
    const isPm = woDetail?.loaiLenh === 'BaoTriPhongNgua';
    const candidates = isPm
      ? deviceBomForWo.filter((d) => d.thayTheDinhKy)
      : deviceBomForWo;
    const listToUse = candidates.length > 0 ? candidates : deviceBomForWo;
    setPartPlanRows(
      listToUse.map((d) => ({
        phuTungId: d.phuTungId,
        soLuongDuTru: d.soLuongDinhMuc,
        ghiChuGiaiTrinh: d.viTriLapDat || '',
      }))
    );
    message.success(
      `Đã lấy ${listToUse.length} phụ tùng gợi ý từ định mức linh kiện của thiết bị.`
    );
  };

  const handleAddPartPlanRow = () => {
    setPartPlanRows((prev) => [
      ...prev,
      {
        phuTungId: spareParts[0]?.phuTungId || '',
        soLuongDuTru: 1,
        ghiChuGiaiTrinh: '',
      },
    ]);
  };

  const handleSubmitPartPlan = async () => {
    if (!woDetail) return;
    if (partPlanRows.length === 0) {
      message.warning('Vui lòng thêm ít nhất 1 phụ tùng vào phiếu dự trù.');
      return;
    }
    setPartPlanSubmitting(true);
    try {
      const res = await maintenanceApi.taoPhieuDuTru({
        lenhBaoTriId: woDetail.lenhBaoTriId,
        ghiChu: partPlanNote.trim() || null,
        chiTiet: partPlanRows.map((r) => ({
          phuTungId: r.phuTungId,
          soLuongDuTru: Number(r.soLuongDuTru),
          ghiChuGiaiTrinh: r.ghiChuGiaiTrinh?.trim() || null,
        })),
      });
      if (res.success) {
        if (res.warnings && res.warnings.length > 0) {
          message.warning(res.warnings.join(' | '));
        } else {
          message.success(
            res.message || 'Đã lập phiếu dự trù phụ tùng và giữ chỗ tồn kho khả dụng.'
          );
        }
        setPartPlanRows([]);
        setPartPlanNote('');
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadCommonLookups();
      } else {
        message.error(res.message || 'Không thể lập phiếu dự trù.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lập phiếu dự trù phụ tùng.');
    } finally {
      setPartPlanSubmitting(false);
    }
  };

  const handleOpenDeclareVoucherModal = (px: PhieuDuTruXuatDto) => {
    setDeclareTargetVoucher(px);
    const qMap: Record<string, number> = {};
    const nMap: Record<string, string> = {};
    px.chiTiet.forEach((c) => {
      qMap[c.phuTungId] = c.soLuongThucDung ?? c.soLuongDuTru;
      nMap[c.phuTungId] = c.ghiChuGiaiTrinh || '';
    });
    setDeclareQuantities(qMap);
    setDeclareNotes(nMap);
    setDeclareModalOpen(true);
  };

  const handleSaveDeclaredUsage = async () => {
    if (!declareTargetVoucher || !woDetail) return;
    for (const c of declareTargetVoucher.chiTiet) {
      const actual = Number(declareQuantities[c.phuTungId] ?? 0);
      const note = (declareNotes[c.phuTungId] || '').trim();
      if (actual !== c.soLuongDuTru && !note) {
        message.error(
          `Phụ tùng "${c.tenPhuTung}" có số lượng thực dùng (${actual}) khác dự trù (${c.soLuongDuTru}). Vui lòng nhập ghi chú giải trình!`
        );
        return;
      }
    }
    setDeclareSubmitting(true);
    try {
      const res = await maintenanceApi.khaiBaoThucDung(
        declareTargetVoucher.phieuXuatId,
        {
          chiTiet: declareTargetVoucher.chiTiet.map((c) => ({
            phuTungId: c.phuTungId,
            soLuongThucDung: Number(declareQuantities[c.phuTungId] ?? 0),
            ghiChuGiaiTrinh: declareNotes[c.phuTungId]?.trim() || null,
          })),
        }
      );
      if (res.success) {
        message.success(res.message || 'Đã khai báo số lượng phụ tùng thực tế sử dụng.');
        setDeclareModalOpen(false);
        await refreshWoDetail(woDetail.lenhBaoTriId);
      } else {
        message.error(res.message || 'Không thể khai báo thực dùng.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi khai báo phụ tùng thực dùng.');
    } finally {
      setDeclareSubmitting(false);
    }
  };

  const handleApproveOverdraftVoucher = async (
    phieuXuatId: string,
    laPheDuyet: boolean
  ) => {
    if (!woDetail) return;
    try {
      const res = await maintenanceApi.duyetVuotDuTru(
        phieuXuatId,
        laPheDuyet,
        laPheDuyet ? 'Đồng ý duyệt vượt mức dự trù' : 'Từ chối vượt mức dự trù'
      );
      if (res.success) {
        message.success(res.message || 'Đã xử lý duyệt vượt dự trù.');
        await refreshWoDetail(woDetail.lenhBaoTriId);
      } else {
        message.error(res.message || 'Không thể xử lý duyệt vượt.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi duyệt vượt dự trù.');
    }
  };

  const handleConfirmIssueVoucher = async (phieuXuatId: string) => {
    if (!woDetail) return;
    try {
      const res = await maintenanceApi.xacNhanXuatDung(phieuXuatId);
      if (res.success) {
        message.success(
          res.message || 'Đã xác nhận xuất dùng và trừ tồn kho vật lý thành công.'
        );
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadCommonLookups();
      } else {
        message.error(res.message || 'Không thể xác nhận xuất dùng.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xác nhận xuất kho.');
    }
  };

  const handleCancelVoucher = async (phieuXuatId: string) => {
    if (!woDetail) return;
    try {
      const res = await maintenanceApi.huyPhieuDuTru(phieuXuatId);
      if (res.success) {
        message.success(res.message || 'Đã hủy phiếu dự trù và hoàn trả giữ chỗ.');
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadCommonLookups();
      } else {
        message.error(res.message || 'Không thể hủy phiếu dự trù.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi hủy phiếu dự trù.');
    }
  };

  // Ký Biên bản nghiệm thu bàn giao điện tử BM-06 & Phê duyệt đóng lệnh (4.4.5)
  const handleSignAcceptance = async (values: {
    nguoiBanGiaoId: string;
    nguoiKyNhanId: string;
    tinhTrangSauBaoTri: string;
    nhanXetNghiemThu?: string;
  }) => {
    if (!woDetail) return;
    setAcceptanceSubmitting(true);
    try {
      const res = await maintenanceApi.nghiemThuLenh(woDetail.lenhBaoTriId, {
        nguoiBanGiaoId: values.nguoiBanGiaoId,
        nguoiKyNhanId: values.nguoiKyNhanId,
        tinhTrangSauBaoTri: values.tinhTrangSauBaoTri,
        nhanXetNghiemThu: values.nhanXetNghiemThu?.trim() || null,
      });
      if (res.success) {
        message.success(
          res.message ||
            'Đã ghi nhận Biên bản nghiệm thu bàn giao thiết bị (BM-06) thành công.'
        );
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
      } else {
        message.error(res.message || 'Không thể nghiệm thu bàn giao.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi ký nghiệm thu bàn giao.');
    } finally {
      setAcceptanceSubmitting(false);
    }
  };

  const handleCloseWorkOrder = async () => {
    if (!woDetail) return;
    setClosingWo(true);
    try {
      const res = await maintenanceApi.dongLenh(woDetail.lenhBaoTriId);
      if (res.success) {
        message.success(
          res.message ||
            'Đã phê duyệt đóng lệnh bảo trì, cập nhật lịch sử máy và khôi phục trạng thái vận hành.'
        );
        await refreshWoDetail(woDetail.lenhBaoTriId);
        loadWorkOrdersData();
        loadPlansData();
        loadRequestsData();
        loadCommonLookups();
      } else {
        message.error(res.message || 'Không thể đóng lệnh bảo trì.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi phê duyệt đóng lệnh.');
    } finally {
      setClosingWo(false);
    }
  };

  // ============================================================================
  // RENDER CÁC TAB CHÍNH
  // ============================================================================

  const renderRequestsTab = () => {
    const columns = [
      {
        title: 'Mã phiếu',
        dataIndex: 'yeuCauId',
        key: 'yeuCauId',
        width: 145,
        render: (id: string, record: YeuCauBaoTriDto) => (
          <Space direction="vertical" size={2}>
            <Text strong code style={{ color: '#008080' }}>
              {id}
            </Text>
            {record.mayDangDung && (
              <Tag color="error" icon={<WarningOutlined />} style={{ margin: 0 }}>
                Dừng máy
              </Tag>
            )}
          </Space>
        ),
      },
      {
        title: 'Thiết bị gặp sự cố',
        key: 'device',
        width: 210,
        render: (_: any, record: YeuCauBaoTriDto) => (
          <div>
            <Text strong style={{ color: '#0f294a' }}>
              {record.tenThietBi}
            </Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Mã TB: <Text code>{record.thietBiId}</Text>
            </div>
          </div>
        ),
      },
      {
        title: isOperatorRole
          ? 'Triệu chứng & Nhận định từ BP Bảo trì'
          : 'Triệu chứng hư hỏng & Người báo',
        key: 'symptom',
        render: (_: any, record: YeuCauBaoTriDto) => (
          <div>
            <Text style={{ color: '#1e293b' }}>{record.moTaTrieuChung}</Text>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              {isOperatorRole ? (
                <>Thời điểm gửi: {dayjs(record.thoiDiemGui).format('DD/MM/YYYY HH:mm')}</>
              ) : (
                <>
                  Người báo: <Text strong>{record.tenNguoiBao}</Text> | Lúc:{' '}
                  {dayjs(record.thoiDiemGui).format('DD/MM/YYYY HH:mm')}
                </>
              )}
            </div>
            {record.nhanDinhNguyenNhanSoBo && (
              <div style={{ fontSize: 12, color: '#008080', marginTop: 2 }}>
                Nhận định từ BP Bảo trì: {record.nhanDinhNguyenNhanSoBo}
              </div>
            )}
            {record.lyDoTuChoi && (
              <div style={{ fontSize: 12, color: '#dc2626', marginTop: 2 }}>
                Lý do từ chối: {record.lyDoTuChoi}
              </div>
            )}
            {isOperatorRole &&
              !record.nhanDinhNguyenNhanSoBo &&
              !record.lyDoTuChoi && (
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  {record.trangThaiYeuCau === 'ChoTiepNhan'
                    ? 'Tình trạng: Đang chờ Bộ phận Bảo trì tiếp nhận và đánh giá.'
                    : record.trangThaiYeuCau === 'DangXuLy' ||
                        record.trangThaiYeuCau === 'DaPheDuyet'
                      ? 'Tình trạng: Bộ phận Bảo trì đã tiếp nhận và đang xử lý khắc phục.'
                      : record.trangThaiYeuCau === 'HoanThanh'
                        ? 'Tình trạng: Đã hoàn tất sửa chữa khắc phục sự cố.'
                        : null}
                </div>
              )}
          </div>
        ),
      },
      {
        title: isOperatorRole ? 'Mức ưu tiên' : 'Mức ưu tiên & Hạn phản hồi (SLA)',
        key: 'priority',
        width: isOperatorRole ? 185 : 225,
        render: (_: any, record: YeuCauBaoTriDto) => {
          const priorityName =
            record.tenMucUuTienChinhThuc || record.tenMucUuTienDeXuat;
          const colorHex =
            record.maMauChinhThuc || record.maMauDeXuat || '#008080';
          return (
            <Space direction="vertical" size={3}>
              <Space size={6}>
                <span
                  style={{
                    display: 'inline-block',
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    backgroundColor: colorHex,
                  }}
                />
                <Text strong>{priorityName}</Text>
                {record.tenMucUuTienChinhThuc &&
                  record.mucUuTienChinhThucId !== record.mucUuTienDeXuatId && (
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      (Đề xuất: {record.tenMucUuTienDeXuat})
                    </Text>
                  )}
              </Space>
              {!isOperatorRole && (
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Hạn SLA: {dayjs(record.hanPhanHoi).format('DD/MM/YYYY HH:mm')}
                </div>
              )}
              {!isOperatorRole && record.isQuaHanPhanHoi && (
                <Tag color="error" icon={<ClockCircleOutlined />} style={{ margin: 0 }}>
                  Quá hạn phản hồi SLA
                </Tag>
              )}
            </Space>
          );
        },
      },
      {
        title: isOperatorRole ? 'Trạng thái phiếu' : 'Trạng thái & Phân loại',
        key: 'status',
        width: 195,
        render: (_: any, record: YeuCauBaoTriDto) => {
          const meta = TrangThaiYeuCauMetaMap[record.trangThaiYeuCau] || {
            text: record.trangThaiYeuCau,
            color: 'default',
          };
          return (
            <Space direction="vertical" size={2}>
              <Tag color={meta.color} style={{ fontWeight: 600, margin: 0 }}>
                {meta.text}
              </Tag>
              {record.tenLoaiSuCo && (
                <Text style={{ fontSize: 12, color: '#d97706' }}>
                  Lỗi: {record.tenLoaiSuCo}
                </Text>
              )}
              {record.huongXuLy && (
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {HuongXuLyLabelMap[record.huongXuLy] || record.huongXuLy}
                </Text>
              )}
            </Space>
          );
        },
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 260,
        render: (_: any, record: YeuCauBaoTriDto) => {
          const isReporterOrManager =
            record.nguoiBaoId === currentNhanVienId || canApproveRequest;
          return (
            <Space wrap size={6}>
              {record.duongDanAnhSuCo && (
                <Button
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => {
                    setPhotoPreviewTarget(record);
                    setPhotoPreviewOpen(true);
                  }}
                >
                  Ảnh sự cố
                </Button>
              )}

              {canApproveRequest && record.trangThaiYeuCau === 'ChoTiepNhan' && (
                <Button
                  type="primary"
                  size="small"
                  icon={<CheckCircleOutlined />}
                  style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  onClick={() => handleOpenEvalModal(record)}
                >
                  Đánh giá & Duyệt
                </Button>
              )}

              {canDispatchWo && record.trangThaiYeuCau === 'DaPheDuyet' && (
                <Button
                  type="primary"
                  size="small"
                  icon={<ToolOutlined />}
                  onClick={() => handleOpenCreateWoFromReq(record)}
                >
                  Phát lệnh sửa chữa
                </Button>
              )}

              {isReporterOrManager && record.trangThaiYeuCau === 'ChoTiepNhan' && (
                <>
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => handleOpenReqModal(record)}
                  >
                    Sửa
                  </Button>
                  <Popconfirm
                    title="Hủy yêu cầu báo hỏng này?"
                    description="Nếu máy đang dừng do phiếu này, trạng thái máy sẽ được khôi phục."
                    onConfirm={() => handleCancelRequest(record)}
                    okText="Hủy phiếu"
                    cancelText="Đóng"
                    okButtonProps={{ danger: true }}
                  >
                    <Button size="small" danger icon={<CloseCircleOutlined />}>
                      Hủy
                    </Button>
                  </Popconfirm>
                </>
              )}
            </Space>
          );
        },
      },
    ];

    const isTotalActive = !reqStatusFilter && !reqOnlyOverdue && !reqOnlyMachineDown;
    const isPendingActive =
      reqStatusFilter === 'ChoTiepNhan' && !reqOnlyOverdue && !reqOnlyMachineDown;
    const isWaitingDispatchActive =
      !isOperatorRole &&
      reqStatusFilter === 'DaPheDuyet' &&
      !reqOnlyOverdue &&
      !reqOnlyMachineDown;
    const isOverdueOrInProgressActive = isOperatorRole
      ? reqStatusFilter === 'DangXuLy' && !reqOnlyOverdue && !reqOnlyMachineDown
      : reqOnlyOverdue;
    const isMachineDownActive = !isOperatorRole && reqOnlyMachineDown;

    const getStatCardStyle = (
      isActive: boolean,
      _activeColor: string,
      clickable = true
    ): React.CSSProperties => ({
      borderRadius: 8,
      cursor: clickable ? 'pointer' : 'default',
      transition: 'all 0.2s ease',
      border: isActive ? '2px solid #008080' : '1px solid #f0f0f0',
      boxShadow: isActive ? '0 0 0 2px rgba(0, 128, 128, 0.18)' : undefined,
      backgroundColor: isActive ? '#f0fdfa' : undefined,
      height: '100%',
    });

    const reqColStyle: React.CSSProperties | undefined = !isOperatorRole
      ? { flex: '1 1 180px' }
      : undefined;

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row gutter={[12, 12]}>
          <Col xs={12} sm={isOperatorRole ? 6 : 8} style={reqColStyle}>
            <Card
              size="small"
              hoverable
              style={getStatCardStyle(isTotalActive, '#0f294a')}
              onClick={() => {
                setReqStatusFilter(undefined);
                setReqOnlyOverdue(false);
                setReqOnlyMachineDown(false);
              }}
            >
              <Statistic
                title={isOperatorRole ? 'Tổng phiếu đã gửi' : 'Tổng phiếu báo hỏng'}
                value={requestStats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={isOperatorRole ? 6 : 8} style={reqColStyle}>
            <Card
              size="small"
              hoverable
              style={getStatCardStyle(isPendingActive, '#fa8c16')}
              onClick={() => {
                setReqStatusFilter('ChoTiepNhan');
                setReqOnlyOverdue(false);
                setReqOnlyMachineDown(false);
              }}
            >
              <Statistic
                title="Đang chờ tiếp nhận"
                value={requestStats.pending}
                valueStyle={{ color: '#fa8c16', fontWeight: 700 }}
              />
            </Card>
          </Col>
          {!isOperatorRole && (
            <Col xs={12} sm={8} style={reqColStyle}>
              <Card
                size="small"
                hoverable
                style={getStatCardStyle(isWaitingDispatchActive, '#1890ff')}
                onClick={() => {
                  setReqStatusFilter('DaPheDuyet');
                  setReqOnlyOverdue(false);
                  setReqOnlyMachineDown(false);
                }}
              >
                <Statistic
                  title="Chờ phát lệnh"
                  value={requestStats.approvedWaitingWo}
                  prefix={<ToolOutlined />}
                  valueStyle={{ color: '#1890ff', fontWeight: 700 }}
                />
              </Card>
            </Col>
          )}
          <Col xs={12} sm={isOperatorRole ? 6 : 8} style={reqColStyle}>
            <Card
              size="small"
              hoverable
              style={getStatCardStyle(
                isOverdueOrInProgressActive,
                isOperatorRole ? '#008080' : '#f5222d'
              )}
              onClick={() => {
                if (isOperatorRole) {
                  setReqStatusFilter('DangXuLy');
                  setReqOnlyOverdue(false);
                  setReqOnlyMachineDown(false);
                } else {
                  setReqOnlyOverdue(true);
                  setReqStatusFilter(undefined);
                  setReqOnlyMachineDown(false);
                }
              }}
            >
              {isOperatorRole ? (
                <Statistic
                  title="Đang xử lý"
                  value={requestStats.inProgress}
                  prefix={<SyncOutlined />}
                  valueStyle={{ color: '#008080', fontWeight: 700 }}
                />
              ) : (
                <Statistic
                  title="Cảnh báo quá hạn phản hồi SLA"
                  value={requestStats.overdue}
                  prefix={<ClockCircleOutlined />}
                  valueStyle={{ color: '#f5222d', fontWeight: 700 }}
                />
              )}
            </Card>
          </Col>
          <Col xs={12} sm={isOperatorRole ? 6 : 8} style={reqColStyle}>
            <Card
              size="small"
              hoverable={!isOperatorRole}
              style={getStatCardStyle(isMachineDownActive, '#dc2626', !isOperatorRole)}
              onClick={() => {
                if (!isOperatorRole) {
                  setReqOnlyMachineDown(true);
                  setReqStatusFilter(undefined);
                  setReqOnlyOverdue(false);
                }
              }}
            >
              {isOperatorRole ? (
                <Statistic
                  title="Đã hoàn tất / Từ chối"
                  value={requestStats.completedOrRejected}
                  prefix={<CheckCircleOutlined />}
                  valueStyle={{ color: '#16a34a', fontWeight: 700 }}
                />
              ) : (
                <Statistic
                  title="Sự cố dừng máy đang xử lý"
                  value={requestStats.machineDown}
                  prefix={<WarningOutlined />}
                  valueStyle={{ color: '#dc2626', fontWeight: 700 }}
                />
              )}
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
                <AlertOutlined style={{ color: '#d97706', fontSize: 16 }} />
                <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                  {isOperatorRole
                    ? `Phiếu báo hỏng của tôi (${filteredRequests.length})`
                    : `Danh sách Yêu cầu Báo hỏng (${filteredRequests.length})`}
                </Text>
              </Space>

              <Space wrap>
                <Button icon={<ReloadOutlined />} onClick={loadRequestsData}>
                  Làm mới
                </Button>
                {canCreateRequest && (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                    onClick={() => handleOpenReqModal(null)}
                  >
                    Lập phiếu báo hỏng
                  </Button>
                )}
              </Space>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <Input
                placeholder="Tìm mã phiếu, tên máy, triệu chứng..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={reqKeyword}
                onChange={(e) => setReqKeyword(e.target.value)}
                allowClear
                style={{ width: 260 }}
              />
              <Select
                placeholder="Tất cả trạng thái"
                value={reqStatusFilter}
                onChange={(v) => {
                  setReqStatusFilter(v);
                  setReqOnlyMachineDown(false);
                }}
                allowClear
                style={{ width: 180 }}
                options={Object.entries(TrangThaiYeuCauMetaMap).map(([k, v]) => ({
                  value: k,
                  label: v.text,
                }))}
              />
              {!isOperatorRole && (
                <>
                  <Space size={6}>
                    <Switch
                      size="small"
                      checked={reqOnlyOverdue}
                      onChange={(v) => {
                        setReqOnlyOverdue(v);
                        if (v) {
                          setReqStatusFilter(undefined);
                          setReqOnlyMachineDown(false);
                        }
                      }}
                    />
                    <Text style={{ fontSize: 13, color: '#dc2626', fontWeight: 500 }}>
                      Quá hạn SLA
                    </Text>
                  </Space>
                  <Space size={6}>
                    <Switch
                      size="small"
                      checked={reqOnlyMine}
                      onChange={(v) => setReqOnlyMine(v)}
                    />
                    <Text style={{ fontSize: 13 }}>Phiếu của tôi</Text>
                  </Space>
                  {reqOnlyMachineDown && (
                    <Tag
                      color="red"
                      closable
                      onClose={() => setReqOnlyMachineDown(false)}
                      style={{ margin: 0 }}
                    >
                      Sự cố dừng máy đang xử lý
                    </Tag>
                  )}
                </>
              )}
            </div>
          </div>

          <Table
            rowKey="yeuCauId"
            columns={columns}
            dataSource={filteredRequests}
            loading={requestsLoading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 'max-content' }}
          />
        </Card>
      </Space>
    );
  };

  const renderPlansTab = () => {
    const planColumns = [
      {
        title: 'Mã kế hoạch',
        dataIndex: 'keHoachId',
        key: 'keHoachId',
        width: 155,
        render: (id: string) => (
          <Text strong code style={{ color: '#008080' }}>
            {id}
          </Text>
        ),
      },
      {
        title: 'Tên kế hoạch & Thiết bị áp dụng',
        key: 'tenKeHoach',
        render: (_: any, r: KeHoachBaoTriDto) => (
          <div>
            <Text strong style={{ color: '#0f294a' }}>
              {r.tenKeHoach}
            </Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Thiết bị: <Text strong>{r.tenThietBi}</Text> ({r.thietBiId})
            </div>
            <div style={{ fontSize: 12, color: '#008080' }}>
              Mẫu Checklist: {r.tenMauChecklist} ({r.mauChecklistId})
            </div>
          </div>
        ),
      },
      {
        title: 'Chu kỳ cố định',
        key: 'cycle',
        width: 165,
        render: (_: any, r: KeHoachBaoTriDto) => (
          <div>
            <Text strong>
              {r.giaTriChuKy} {DonViChuKyLabelMap[r.donViChuKy] || r.donViChuKy} / lần
            </Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Sinh lệnh trước: {r.soNgaySinhLenhTruoc} ngày
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              Dự kiến: {r.thoiGianDuKienPhut} phút
            </div>
          </div>
        ),
      },
      {
        title: 'Kỳ hoàn thành & Đến hạn tiếp theo',
        key: 'dates',
        width: 215,
        render: (_: any, r: KeHoachBaoTriDto) => (
          <Space direction="vertical" size={2}>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Hoàn thành gần nhất:{' '}
              {r.ngayHoanThanhGanNhat
                ? dayjs(r.ngayHoanThanhGanNhat).format('DD/MM/YYYY')
                : 'Chưa có'}
            </div>
            <div style={{ fontSize: 13 }}>
              Đến hạn tiếp theo:{' '}
              <Text strong style={{ color: '#0f294a' }}>
                {dayjs(r.ngayDenHanTiepTheo).format('DD/MM/YYYY')}
              </Text>
            </div>
            {r.lenhDangMoId && (
              <div>
                <Tag
                  color="processing"
                  style={{ cursor: 'pointer', margin: 0 }}
                  onClick={() => handleOpenWoDetailModal(r.lenhDangMoId!)}
                >
                  Lệnh đang mở: {r.lenhDangMoId}
                </Tag>
              </div>
            )}
          </Space>
        ),
      },
      {
        title: 'Cảnh báo hạn',
        dataIndex: 'trangThaiHan',
        key: 'trangThaiHan',
        width: 185,
        render: (st: string) => {
          const meta = TrangThaiHanKeHoachMetaMap[st] || {
            text: st,
            color: 'default',
          };
          return (
            <Tag color={meta.color} style={{ fontWeight: 600 }}>
              {meta.text}
            </Tag>
          );
        },
      },
      {
        title: 'Trạng thái kế hoạch',
        dataIndex: 'trangThaiKeHoach',
        key: 'trangThaiKeHoach',
        width: 150,
        render: (st: string) => {
          const meta = TrangThaiKeHoachMetaMap[st] || {
            text: st,
            color: 'default',
          };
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
        width: 255,
        render: (_: any, r: KeHoachBaoTriDto) => (
          <Space wrap size={6}>
            <Button
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => handleOpenPlanHistory(r)}
            >
              Lịch sử kỳ
            </Button>
            {canManagePlan && (
              <>
                <Button
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => handleOpenPlanModal(r)}
                >
                  Sửa
                </Button>
                {r.trangThaiKeHoach === 'DangApDung' && (
                  <Button
                    size="small"
                    onClick={() => handleChangePlanStatus(r, 'TamDung')}
                  >
                    Tạm dừng
                  </Button>
                )}
                {r.trangThaiKeHoach === 'TamDung' && (
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    style={{ color: '#008080', borderColor: '#008080' }}
                    onClick={() => handleChangePlanStatus(r, 'DangApDung')}
                  >
                    Kích hoạt
                  </Button>
                )}
              </>
            )}
          </Space>
        ),
      },
    ];

    const forecastColumns = [
      {
        title: 'Ngày dự kiến bảo dưỡng',
        dataIndex: 'ngayDuKien',
        key: 'ngayDuKien',
        width: 170,
        render: (d: string) => (
          <Text strong style={{ color: '#0f294a' }}>
            {dayjs(d).format('DD/MM/YYYY')}
          </Text>
        ),
      },
      {
        title: 'Giờ bắt đầu & Thời lượng',
        key: 'time',
        width: 185,
        render: (_: any, f: LichBaoTriDuKienItemDto) => (
          <span>
            {f.gioBatDauDuKien.slice(0, 5)} ({f.thoiGianDuKienPhut} phút)
          </span>
        ),
      },
      {
        title: 'Thiết bị & Nhóm máy',
        key: 'device',
        render: (_: any, f: LichBaoTriDuKienItemDto) => (
          <div>
            <Text strong>{f.tenThietBi}</Text> ({f.thietBiId})
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Nhóm: {f.tenNhomThietBi}
            </div>
          </div>
        ),
      },
      {
        title: 'Kế hoạch định kỳ',
        dataIndex: 'tenKeHoach',
        key: 'tenKeHoach',
        render: (name: string, f: LichBaoTriDuKienItemDto) => (
          <div>
            <Text>{name}</Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Ngày tự động sinh lệnh:{' '}
              {dayjs(f.ngaySinhLenhDuKien).format('DD/MM/YYYY')}
            </div>
          </div>
        ),
      },
      {
        title: 'Trạng thái kỳ bảo trì',
        dataIndex: 'trangThaiDuKien',
        key: 'trangThaiDuKien',
        width: 190,
        render: (st: string, f: LichBaoTriDuKienItemDto) => {
          const meta = TrangThaiDuKienMetaMap[st] || {
            text: st,
            color: 'default',
          };
          return (
            <Space direction="vertical" size={2}>
              <Tag color={meta.color} style={{ fontWeight: 600, margin: 0 }}>
                {meta.text}
              </Tag>
              {f.lenhDangMoId && (
                <Text code style={{ fontSize: 11 }}>
                  Lệnh: {f.lenhDangMoId}
                </Text>
              )}
            </Space>
          );
        },
      },
    ];

    const isPlanTotalActive =
      !planStatusFilter && !planOnlyDueSoon && !planOnlyOverdue;
    const isPlanActiveFilter =
      planStatusFilter === 'DangApDung' && !planOnlyDueSoon && !planOnlyOverdue;
    const isPlanDueSoonActive = planOnlyDueSoon;
    const isPlanOverdueActive = planOnlyOverdue;

    const getPlanStatCardStyle = (isActive: boolean): React.CSSProperties => ({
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
          <Col xs={12} sm={6}>
            <Card
              size="small"
              hoverable
              style={getPlanStatCardStyle(isPlanTotalActive)}
              onClick={() => {
                setPlanStatusFilter(undefined);
                setPlanOnlyDueSoon(false);
                setPlanOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Tổng kế hoạch định kỳ"
                value={planStats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card
              size="small"
              hoverable
              style={getPlanStatCardStyle(isPlanActiveFilter)}
              onClick={() => {
                setPlanStatusFilter('DangApDung');
                setPlanOnlyDueSoon(false);
                setPlanOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Đang áp dụng"
                value={planStats.active}
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card
              size="small"
              hoverable
              style={getPlanStatCardStyle(isPlanDueSoonActive)}
              onClick={() => {
                setPlanOnlyDueSoon(true);
                setPlanStatusFilter(undefined);
                setPlanOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Sắp đến hạn sinh lệnh"
                value={planStats.dueSoon}
                valueStyle={{ color: '#fa8c16', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card
              size="small"
              hoverable
              style={getPlanStatCardStyle(isPlanOverdueActive)}
              onClick={() => {
                setPlanOnlyOverdue(true);
                setPlanStatusFilter(undefined);
                setPlanOnlyDueSoon(false);
              }}
            >
              <Statistic
                title="Cảnh báo kế hoạch quá hạn"
                value={planStats.overdue}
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
                <ScheduleOutlined style={{ color: '#008080', fontSize: 16 }} />
                <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                  Danh sách Kế hoạch Bảo trì Phòng ngừa Định kỳ ({filteredPlans.length})
                </Text>
              </Space>

              <Space wrap>
                {canSyncPm && (
                  <Button
                    type="primary"
                    ghost
                    icon={<SyncOutlined spin={syncingPm} />}
                    loading={syncingPm}
                    style={{ color: '#008080', borderColor: '#008080' }}
                    onClick={handleSyncPmWorkOrders}
                  >
                    Đồng bộ ngay (Sinh lệnh định kỳ)
                  </Button>
                )}
                {canManagePlan && (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                    onClick={() => handleOpenPlanModal(null)}
                  >
                    Tạo kế hoạch định kỳ
                  </Button>
                )}
              </Space>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <Select
                placeholder="Lọc theo thiết bị"
                value={planDeviceFilter}
                onChange={(v) => setPlanDeviceFilter(v)}
                allowClear
                showSearch
                optionFilterProp="label"
                style={{ width: 240 }}
                options={devices.map((d) => ({
                  value: d.thietBiId,
                  label: `${d.thietBiId} — ${d.tenThietBi}`,
                }))}
              />
              <Select
                placeholder="Trạng thái kế hoạch"
                value={planStatusFilter}
                onChange={(v) => {
                  setPlanStatusFilter(v);
                  setPlanOnlyDueSoon(false);
                }}
                allowClear
                style={{ width: 185 }}
                options={Object.entries(TrangThaiKeHoachMetaMap).map(([k, v]) => ({
                  value: k,
                  label: v.text,
                }))}
              />
              <Space size={6}>
                <Switch
                  size="small"
                  checked={planOnlyOverdue}
                  onChange={(v) => {
                    setPlanOnlyOverdue(v);
                    if (v) {
                      setPlanOnlyDueSoon(false);
                      setPlanStatusFilter(undefined);
                    }
                  }}
                />
                <Text style={{ fontSize: 13, color: '#dc2626', fontWeight: 500 }}>
                  Chỉ kế hoạch quá hạn
                </Text>
              </Space>
              {planOnlyDueSoon && (
                <Tag
                  color="orange"
                  closable
                  onClose={() => setPlanOnlyDueSoon(false)}
                  style={{ margin: 0 }}
                >
                  Sắp đến hạn sinh lệnh
                </Tag>
              )}
            </div>
          </div>

          <Table
            rowKey="keHoachId"
            columns={planColumns}
            dataSource={filteredPlans}
            loading={plansLoading}
            pagination={{ pageSize: 8 }}
            scroll={{ x: 'max-content' }}
          />
        </Card>

        <Card
          style={{ borderRadius: 10 }}
          title={
            <Space>
              <CalendarOutlined style={{ color: '#008080' }} />
              <span>Lịch Bảo trì Định kỳ Dự kiến trong Tháng ({forecastItems.length})</span>
            </Space>
          }
        >
          <Table
            rowKey={(r) => `${r.keHoachId}-${r.ngayDuKien}`}
            columns={forecastColumns}
            dataSource={forecastItems}
            loading={plansLoading}
            size="small"
            pagination={{ pageSize: 8 }}
            scroll={{ x: 900 }}
          />
        </Card>
      </Space>
    );
  };

  const renderWorkOrdersTab = () => {
    const columns = [
      {
        title: 'Số lệnh bảo trì',
        dataIndex: 'lenhBaoTriId',
        key: 'lenhBaoTriId',
        width: 155,
        render: (id: string, r: LenhBaoTriDto) => (
          <Space direction="vertical" size={2}>
            <Text strong code style={{ color: '#0f294a', fontSize: 13 }}>
              {id}
            </Text>
            {r.isTreHan && (
              <Tag color="error" icon={<ClockCircleOutlined />} style={{ margin: 0 }}>
                Trễ hạn
              </Tag>
            )}
          </Space>
        ),
      },
      {
        title: 'Thiết bị & Nội dung công việc',
        key: 'device',
        render: (_: any, r: LenhBaoTriDto) => (
          <div>
            <Text strong style={{ color: '#0f294a' }}>
              {r.tenThietBi} ({r.thietBiId})
            </Text>
            <div style={{ fontSize: 13, color: '#334155', marginTop: 2 }}>
              {r.noiDungCongViec}
            </div>
            {(r.yeuCauId || r.keHoachId) && (
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                {r.yeuCauId
                  ? `Từ phiếu báo hỏng: ${r.yeuCauId}`
                  : `Từ kế hoạch định kỳ: ${r.keHoachId}`}
              </div>
            )}
          </div>
        ),
      },
      {
        title: 'Loại lệnh & Mức ưu tiên',
        key: 'type',
        width: 180,
        render: (_: any, r: LenhBaoTriDto) => {
          const typeMeta = LoaiLenhMetaMap[r.loaiLenh] || {
            text: r.loaiLenh,
            color: 'default',
          };
          return (
            <Space direction="vertical" size={3}>
              <Tag color={typeMeta.color} style={{ margin: 0, fontWeight: 600 }}>
                {typeMeta.text}
              </Tag>
              <Space size={6}>
                <span
                  style={{
                    display: 'inline-block',
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    backgroundColor: r.maMauHienThi || '#008080',
                  }}
                />
                <Text style={{ fontSize: 12 }}>{r.tenMucUuTien}</Text>
              </Space>
            </Space>
          );
        },
      },
      {
        title: 'Lịch dự kiến & Thực tế',
        key: 'schedule',
        width: 225,
        render: (_: any, r: LenhBaoTriDto) => (
          <Space direction="vertical" size={2}>
            <div style={{ fontSize: 12 }}>
              <Text type="secondary">Dự kiến:</Text>{' '}
              {dayjs(r.thoiGianDuKienBatDau).format('DD/MM/YYYY HH:mm')} →{' '}
              {dayjs(r.thoiGianDuKienKetThuc).format('HH:mm')}
            </div>
            {r.thoiDiemThucTeBatDau && (
              <div style={{ fontSize: 12, color: '#008080' }}>
                <Text type="secondary">Thực tế:</Text>{' '}
                {dayjs(r.thoiDiemThucTeBatDau).format('DD/MM HH:mm')}
                {r.thoiDiemThucTeKetThuc
                  ? ` → ${dayjs(r.thoiDiemThucTeKetThuc).format('HH:mm')}`
                  : ' (Đang làm)'}
              </div>
            )}
          </Space>
        ),
      },
      {
        title: 'Trạng thái lệnh',
        dataIndex: 'trangThaiLenh',
        key: 'trangThaiLenh',
        width: 155,
        render: (st: string) => {
          const meta = TrangThaiLenhMetaMap[st] || {
            text: st,
            color: 'default',
          };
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
        width: 245,
        render: (_: any, r: LenhBaoTriDto) => {
          const canReschedule =
            canDispatchWo &&
            !['DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].includes(
              r.trangThaiLenh
            );
          return (
            <Space wrap size={6}>
              <Button
                type="primary"
                size="small"
                icon={
                  canDispatchWo || canExecuteWo || canSignAcceptance ? (
                    <ToolOutlined />
                  ) : (
                    <EyeOutlined />
                  )
                }
                style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                onClick={() => handleOpenWoDetailModal(r.lenhBaoTriId)}
              >
                {canDispatchWo
                  ? 'Điều phối & Đóng lệnh'
                  : canExecuteWo
                    ? 'Thực hiện lệnh'
                    : canSignAcceptance
                      ? 'Chi tiết & Nghiệm thu'
                      : 'Xem chi tiết'}
              </Button>
              {canReschedule && (
                <Button
                  size="small"
                  icon={<CalendarOutlined />}
                  onClick={() => handleOpenRescheduleModal(r)}
                >
                  Dời lịch
                </Button>
              )}
            </Space>
          );
        },
      },
    ];

    const isWoTotalActive =
      !woStatusFilter && !woStatusGroupFilter && !woOnlyOverdue;
    const isWoWaitingActive =
      woStatusGroupFilter === 'waiting' && !woStatusFilter && !woOnlyOverdue;
    const isWoInProgressActive =
      woStatusGroupFilter === 'inProgress' && !woStatusFilter && !woOnlyOverdue;
    const isWoPendingCloseActive =
      woStatusGroupFilter === 'pendingClose' && !woStatusFilter && !woOnlyOverdue;
    const isWoClosedActive =
      woStatusFilter === 'DaDong' && !woStatusGroupFilter && !woOnlyOverdue;
    const isWoOverdueActive = woOnlyOverdue;

    const getWoStatCardStyle = (isActive: boolean): React.CSSProperties => ({
      borderRadius: 8,
      textAlign: 'center',
      cursor: 'pointer',
      transition: 'all 0.2s ease',
      border: isActive ? '2px solid #008080' : '1px solid #f0f0f0',
      boxShadow: isActive ? '0 0 0 2px rgba(0, 128, 128, 0.18)' : undefined,
      backgroundColor: isActive ? '#f0fdfa' : undefined,
    });

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Row gutter={[12, 12]}>
          <Col xs={12} sm={8} md={4}>
            <Card
              size="small"
              hoverable
              style={getWoStatCardStyle(isWoTotalActive)}
              onClick={() => {
                setWoStatusFilter(undefined);
                setWoStatusGroupFilter(undefined);
                setWoOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Tổng lệnh bảo trì"
                value={woStats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              size="small"
              hoverable
              style={getWoStatCardStyle(isWoWaitingActive)}
              onClick={() => {
                setWoStatusGroupFilter('waiting');
                setWoStatusFilter(undefined);
                setWoOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Chờ thực hiện"
                value={woStats.waiting}
                valueStyle={{ color: '#1890ff', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              size="small"
              hoverable
              style={getWoStatCardStyle(isWoInProgressActive)}
              onClick={() => {
                setWoStatusGroupFilter('inProgress');
                setWoStatusFilter(undefined);
                setWoOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Đang thực hiện / Dừng"
                value={woStats.inProgress}
                valueStyle={{ color: '#008080', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              size="small"
              hoverable
              style={getWoStatCardStyle(isWoPendingCloseActive)}
              onClick={() => {
                setWoStatusGroupFilter('pendingClose');
                setWoStatusFilter(undefined);
                setWoOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Chờ nghiệm thu / Đóng"
                value={woStats.pendingClose}
                valueStyle={{ color: '#722ed1', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              size="small"
              hoverable
              style={getWoStatCardStyle(isWoClosedActive)}
              onClick={() => {
                setWoStatusFilter('DaDong');
                setWoStatusGroupFilter(undefined);
                setWoOnlyOverdue(false);
              }}
            >
              <Statistic
                title="Đã đóng hoàn tất"
                value={woStats.closed}
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              size="small"
              hoverable
              style={getWoStatCardStyle(isWoOverdueActive)}
              onClick={() => {
                setWoOnlyOverdue(true);
                setWoStatusFilter(undefined);
                setWoStatusGroupFilter(undefined);
              }}
            >
              <Statistic
                title="Lệnh trễ hạn"
                value={woStats.overdue}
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
                <ToolOutlined style={{ color: '#008080', fontSize: 16 }} />
                <Text strong style={{ fontSize: 16, color: '#0f294a' }}>
                  {isTechnicianOnly
                    ? `Thực hiện Lệnh bảo trì được phân công (${filteredWorkOrders.length})`
                    : `Danh sách Lệnh bảo trì (${filteredWorkOrders.length})`}
                </Text>
              </Space>

              <Space wrap>
                <Button icon={<ReloadOutlined />} onClick={loadWorkOrdersData}>
                  Làm mới
                </Button>
                {canSyncPm && (
                  <Button
                    type="primary"
                    ghost
                    icon={<SyncOutlined spin={syncingPm} />}
                    loading={syncingPm}
                    style={{ color: '#008080', borderColor: '#008080' }}
                    onClick={handleSyncPmWorkOrders}
                  >
                    Đồng bộ ngay
                  </Button>
                )}
              </Space>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <Input
                placeholder="Tìm mã lệnh, tên máy, nội dung..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={woKeyword}
                onChange={(e) => setWoKeyword(e.target.value)}
                allowClear
                style={{ width: 240 }}
              />
              <Select
                placeholder="Loại lệnh"
                value={woTypeFilter}
                onChange={(v) => setWoTypeFilter(v)}
                allowClear
                style={{ width: 175 }}
                options={Object.entries(LoaiLenhMetaMap).map(([k, v]) => ({
                  value: k,
                  label: v.text,
                }))}
              />
              <Select
                placeholder="Trạng thái lệnh"
                value={woStatusFilter}
                onChange={(v) => {
                  setWoStatusFilter(v);
                  setWoStatusGroupFilter(undefined);
                  setWoOnlyOverdue(false);
                }}
                allowClear
                style={{ width: 175 }}
                options={Object.entries(TrangThaiLenhMetaMap).map(([k, v]) => ({
                  value: k,
                  label: v.text,
                }))}
              />
              {woStatusGroupFilter && (
                <Tag
                  color="cyan"
                  closable
                  onClose={() => setWoStatusGroupFilter(undefined)}
                  style={{ margin: 0 }}
                >
                  {woStatusGroupFilter === 'waiting'
                    ? 'Nhóm: Chờ thực hiện'
                    : woStatusGroupFilter === 'inProgress'
                      ? 'Nhóm: Đang thực hiện / Dừng'
                      : 'Nhóm: Chờ nghiệm thu / Đóng'}
                </Tag>
              )}
              {woOnlyOverdue && (
                <Tag
                  color="red"
                  closable
                  onClose={() => setWoOnlyOverdue(false)}
                  style={{ margin: 0 }}
                >
                  Lệnh trễ hạn
                </Tag>
              )}
              <Select
                placeholder="Thiết bị"
                value={woDeviceFilter}
                onChange={(v) => setWoDeviceFilter(v)}
                allowClear
                showSearch
                optionFilterProp="label"
                style={{ width: 220 }}
                options={devices.map((d) => ({
                  value: d.thietBiId,
                  label: `${d.thietBiId} — ${d.tenThietBi}`,
                }))}
              />
              {!isTechnicianOnly && !isOperatorRole && (
                <Space size={6}>
                  <Switch
                    size="small"
                    checked={woOnlyMine}
                    onChange={(v) => setWoOnlyMine(v)}
                  />
                  <Text style={{ fontSize: 13, fontWeight: 500 }}>
                    Chỉ lệnh phân công cho tôi
                  </Text>
                </Space>
              )}
            </div>
          </div>

          <Table
            rowKey="lenhBaoTriId"
            columns={columns}
            dataSource={filteredWorkOrders}
            loading={woLoading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 'max-content' }}
          />
        </Card>
      </Space>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <Title level={3} style={{ margin: 0, color: '#0f294a' }}>
          {isOperatorRole
            ? 'Gửi Yêu cầu Báo hỏng & Nghiệm thu Bàn giao'
            : isTechnicianOnly
              ? 'Thực hiện Lệnh bảo trì được phân công'
              : 'Vận hành bảo trì'}
        </Title>
        <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
          {isOperatorRole
            ? 'Gửi phiếu báo hỏng thiết bị đột xuất tại phân xưởng, theo dõi tiến độ xử lý khắc phục sự cố và ký xác nhận nghiệm thu bàn giao thiết bị sau bảo trì.'
            : isTechnicianOnly
              ? 'Tiếp nhận và thực hiện trực tiếp các lệnh bảo trì được phân công cho bạn: ghi nhận mốc thời gian thực hiện, điền kết quả kiểm tra checklist định kỳ, lập báo cáo xử lý sự cố (chốt mã lỗi thực tế, nguyên nhân gốc rễ, biện pháp khắc phục) và khai báo vật tư thực dùng.'
              : 'Điều phối khép kín quy trình bảo trì sự cố đột xuất và bảo trì phòng ngừa định kỳ: tiếp nhận báo hỏng, giám sát thời hạn phản hồi SLA, lập kế hoạch định kỳ, phân công kỹ thuật viên, dự trù vật tư, thực hiện checklist/báo cáo sự cố và ký nghiệm thu đóng lệnh.'}
        </Paragraph>
      </div>

      {isTechnicianOnly ? (
        renderWorkOrdersTab()
      ) : (
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k)}
          size="large"
          items={[
            ...(canViewRequestsTab
              ? [
                  {
                    key: 'requests',
                    label: (
                      <span>
                        <AlertOutlined /> Tiếp nhận & Xử lý sự cố
                      </span>
                    ),
                    children: renderRequestsTab(),
                  },
                ]
              : []),
            ...(canViewPlansTab
              ? [
                  {
                    key: 'plans',
                    label: (
                      <span>
                        <ScheduleOutlined /> Kế hoạch bảo trì phòng ngừa
                      </span>
                    ),
                    children: renderPlansTab(),
                  },
                ]
              : []),
            ...(canViewWorkOrdersTab
              ? [
                  {
                    key: 'workorders',
                    label: (
                      <span>
                        <ToolOutlined />{' '}
                        {isOperatorRole
                          ? 'Lệnh bảo trì & Ký nghiệm thu bàn giao'
                          : 'Điều phối, Thực hiện & Nghiệm thu Lệnh'}
                      </span>
                    ),
                    children: renderWorkOrdersTab(),
                  },
                ]
              : []),
          ]}
        />
      )}

      {/* ========================================================================
          MODAL 1A: LẬP / CHỈNH SỬA YÊU CẦU BÁO HỎNG THIẾT BỊ (BM-02)
         ======================================================================== */}
      <Modal
        title={
          editingRequest
            ? `Chỉnh sửa Phiếu Báo hỏng — ${editingRequest.yeuCauId}`
            : 'Lập Phiếu Yêu cầu Báo hỏng Thiết bị (BM-02)'
        }
        open={reqModalOpen}
        onCancel={() => setReqModalOpen(false)}
        footer={null}
        width={640}
        destroyOnClose
      >
        <Form form={reqForm} layout="vertical" onFinish={handleSaveRequest}>
          <Form.Item
            name="thietBiId"
            label="Thiết bị gặp sự cố"
            rules={[{ required: true, message: 'Vui lòng chọn thiết bị!' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="-- Chọn thiết bị --"
              options={activeDevices.map((d) => ({
                value: d.thietBiId,
                label: `${d.thietBiId} — ${d.tenThietBi} (${
                  getStatusMeta(d.trangThaiVanHanh).text
                })`,
              }))}
            />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={14}>
              <Form.Item
                name="mucUuTienDeXuatId"
                label="Mức độ ưu tiên đề xuất"
                rules={[{ required: true, message: 'Vui lòng chọn mức ưu tiên!' }]}
              >
                <Select
                  options={slas.map((s) => ({
                    value: s.mucUuTienId,
                    label: `${s.tenMucUuTien} (Hạn phản hồi SLA: ${s.thoiHanPhanHoiPhut} phút)`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item
                name="mayDangDung"
                valuePropName="checked"
                label="Trạng thái dừng máy"
              >
                <Checkbox>
                  <Text strong style={{ color: '#dc2626' }}>
                    Máy đang dừng hoạt động
                  </Text>
                </Checkbox>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="moTaTrieuChung"
            label="Mô tả triệu chứng hư hỏng tại hiện trường"
            rules={[{ required: true, message: 'Vui lòng mô tả triệu chứng sự cố!' }]}
          >
            <Input.TextArea
              rows={3}
              placeholder="Mô tả chi tiết tiếng kêu bất thường, rung lắc, quá nhiệt, rò rỉ dầu hoặc mã báo lỗi trên màn hình..."
            />
          </Form.Item>

          <Form.Item label="Ảnh chụp hiện trường sự cố (Hỗ trợ chụp trực tiếp từ điện thoại)">
            <Space wrap align="center">
              <Upload
                accept=".jpg,.jpeg,.png,.webp"
                showUploadList={false}
                beforeUpload={handleUploadIssuePhoto}
              >
                <Button icon={<UploadOutlined />} loading={uploadingPhoto}>
                  Chọn hoặc chụp ảnh sự cố
                </Button>
              </Upload>
              {uploadedIssuePhotoPath && (
                <Tag
                  color="success"
                  closable
                  onClose={() => setUploadedIssuePhotoPath(null)}
                >
                  Đã đính kèm ảnh: {uploadedIssuePhotoPath}
                </Tag>
              )}
            </Space>
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setReqModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={reqSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              {editingRequest ? 'Lưu cập nhật' : 'Gửi phiếu báo hỏng'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* MODAL 1B: XEM ẢNH HIỆN TRƯỜNG SỰ CỐ */}
      <Modal
        title={`Ảnh Hiện trường Sự cố — ${photoPreviewTarget?.yeuCauId || ''} (${
          photoPreviewTarget?.tenThietBi || ''
        })`}
        open={photoPreviewOpen}
        onCancel={() => setPhotoPreviewOpen(false)}
        footer={[
          <Button key="close" onClick={() => setPhotoPreviewOpen(false)}>
            Đóng
          </Button>,
        ]}
        width={640}
      >
        {photoPreviewTarget && (
          <div style={{ textAlign: 'center' }}>
            <AuthImage
              src={maintenanceApi.getAnhSuCoUrl(photoPreviewTarget.yeuCauId)}
              alt={photoPreviewTarget.yeuCauId}
              width="100%"
              height={360}
              style={{ width: '100%', maxHeight: 420, objectFit: 'contain' }}
              preview={true}
            />
          </div>
        )}
      </Modal>

      {/* ========================================================================
          MODAL 1C: TRƯỞNG BP ĐÁNH GIÁ, GÁN MÃ LỖI, CHỐT ƯU TIÊN & DUYỆT/TỪ CHỐI
         ======================================================================== */}
      <Modal
        title={`Đánh giá & Phê duyệt Yêu cầu Báo hỏng — ${evalTarget?.yeuCauId || ''}`}
        open={evalModalOpen}
        onCancel={() => setEvalModalOpen(false)}
        footer={null}
        width={620}
        destroyOnClose
      >
        {evalTarget && (
          <Form form={evalForm} layout="vertical" onFinish={handleEvaluateRequest}>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={`${evalTarget.tenThietBi} (${evalTarget.thietBiId}) — Mức đề xuất: ${evalTarget.tenMucUuTienDeXuat}`}
              description={`Triệu chứng: ${evalTarget.moTaTrieuChung}`}
            />

            <Form.Item
              name="laPheDuyet"
              label="Quyết định xử lý của Trưởng bộ phận bảo trì"
              rules={[{ required: true }]}
            >
              <Select
                onChange={(val) => setEvalDecision(Boolean(val))}
                options={[
                  { value: true, label: 'Phê duyệt yêu cầu báo hỏng' },
                  { value: false, label: 'Từ chối yêu cầu báo hỏng' },
                ]}
              />
            </Form.Item>

            {evalDecision ? (
              <>
                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="maLoiId"
                      label="Phân loại mã lỗi sự cố sơ bộ (Tùy chọn)"
                    >
                      <Select
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        placeholder="-- Chưa xác định (Chờ KTV kiểm tra thực tế) --"
                        options={[
                          {
                            value: '',
                            label: '-- Chưa xác định (Chờ KTV kiểm tra thực tế) --',
                          },
                          ...(approvedFaultCodes.length > 0
                            ? approvedFaultCodes.map((m) => ({
                                value: m.maLoiId,
                                label: `${m.maLoiId} — ${m.tenLoaiSuCo}`,
                              }))
                            : maLois.map((m) => ({
                                value: m.maLoiId,
                                label: `${m.maLoiId} — ${m.tenLoaiSuCo}`,
                              }))),
                        ]}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="mucUuTienChinhThucId"
                      label="Chốt mức độ ưu tiên chính thức"
                      rules={[{ required: true, message: 'Vui lòng chốt mức ưu tiên!' }]}
                    >
                      <Select
                        options={slas.map((s) => ({
                          value: s.mucUuTienId,
                          label: `${s.tenMucUuTien} (SLA: ${s.thoiHanPhanHoiPhut} phút)`,
                        }))}
                      />
                    </Form.Item>
                  </Col>
                </Row>

                <Form.Item
                  name="huongXuLy"
                  label="Hướng xử lý bảo trì"
                  rules={[{ required: true }]}
                >
                  <Select
                    options={Object.entries(HuongXuLyLabelMap).map(([k, v]) => ({
                      value: k,
                      label: v,
                    }))}
                  />
                </Form.Item>

                <Form.Item
                  name="nhanDinhNguyenNhanSoBo"
                  label="Nhận định nguyên nhân sơ bộ & chỉ đạo kỹ thuật"
                >
                  <Input.TextArea
                    rows={2}
                    placeholder="Ghi nhận định kỹ thuật ban đầu để làm cơ sở phát lệnh sửa chữa..."
                  />
                </Form.Item>
              </>
            ) : (
              <Form.Item
                name="lyDoTuChoi"
                label="Lý do từ chối yêu cầu (Bắt buộc)"
                rules={[{ required: true, message: 'Vui lòng nhập lý do từ chối!' }]}
              >
                <Input.TextArea
                  rows={3}
                  placeholder="Nhập rõ lý do từ chối yêu cầu báo hỏng..."
                />
              </Form.Item>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={() => setEvalModalOpen(false)}>Hủy</Button>
              {evalDecision ? (
                <>
                  <Button
                    loading={evalSubmitting}
                    style={{ color: '#008080', borderColor: '#008080' }}
                    onClick={() =>
                      evalForm
                        .validateFields()
                        .then((vals) => handleEvaluateRequest(vals, false))
                    }
                  >
                    Xác nhận Phê duyệt
                  </Button>
                  <Button
                    type="primary"
                    icon={<ToolOutlined />}
                    loading={evalSubmitting}
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                    onClick={() =>
                      evalForm
                        .validateFields()
                        .then((vals) => handleEvaluateRequest(vals, true))
                    }
                  >
                    Phê duyệt &amp; Phát lệnh ngay
                  </Button>
                </>
              ) : (
                <Button
                  type="primary"
                  danger
                  htmlType="submit"
                  loading={evalSubmitting}
                >
                  Xác nhận Từ chối
                </Button>
              )}
            </div>
          </Form>
        )}
      </Modal>

      {/* ========================================================================
          MODAL 1D: KHỞI TẠO LỆNH SỬA CHỮA TỪ YÊU CẦU ĐÃ DUYỆT (4.3.1)
         ======================================================================== */}
      <Modal
        title={`Khởi tạo Lệnh Sửa chữa Sự cố từ ${createWoSourceReq?.yeuCauId || ''}`}
        open={createWoModalOpen}
        onCancel={() => setCreateWoModalOpen(false)}
        footer={null}
        width={600}
        destroyOnClose
      >
        <Form form={createWoForm} layout="vertical" onFinish={handleCreateWoFromReq}>
          <Form.Item
            name="noiDungCongViec"
            label="Nội dung công việc giao thực hiện"
            rules={[{ required: true, message: 'Vui lòng nhập nội dung công việc!' }]}
          >
            <Input.TextArea rows={3} />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="thoiGianDuKienBatDau"
                label="Thời gian dự kiến bắt đầu"
                rules={[{ required: true, message: 'Chọn thời điểm bắt đầu!' }]}
              >
                <DatePicker
                  showTime
                  format="DD/MM/YYYY HH:mm"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="thoiGianDuKienKetThuc"
                label="Thời gian dự kiến kết thúc"
                rules={[{ required: true, message: 'Chọn thời điểm kết thúc!' }]}
              >
                <DatePicker
                  showTime
                  format="DD/MM/YYYY HH:mm"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setCreateWoModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={createWoSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              Khởi tạo Lệnh sửa chữa
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 2A: TẠO / SỬA KẾ HOẠCH BẢO TRÌ ĐỊNH KỲ (4.2.1)
         ======================================================================== */}
      <Modal
        title={
          editingPlan
            ? `Cập nhật Kế hoạch Bảo trì Định kỳ — ${editingPlan.tenKeHoach}`
            : 'Thiết lập Kế hoạch Bảo trì Phòng ngừa Định kỳ'
        }
        open={planModalOpen}
        onCancel={() => setPlanModalOpen(false)}
        footer={null}
        width={680}
        destroyOnClose
      >
        <Form form={planForm} layout="vertical" onFinish={handleSavePlan}>
          <Row gutter={16}>
            <Col xs={24} sm={9}>
              <Form.Item
                name="keHoachId"
                label="Mã kế hoạch"
                rules={[{ required: true, message: 'Vui lòng nhập mã kế hoạch!' }]}
              >
                <Input
                  placeholder="VD: KH-CNC01-THANG"
                  disabled={Boolean(editingPlan)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={15}>
              <Form.Item
                name="tenKeHoach"
                label="Tên kế hoạch bảo trì định kỳ"
                rules={[{ required: true, message: 'Vui lòng nhập tên kế hoạch!' }]}
              >
                <Input placeholder="Nhập tên kế hoạch bảo dưỡng định kỳ" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="thietBiId"
                label="Thiết bị áp dụng"
                rules={[{ required: true, message: 'Vui lòng chọn thiết bị!' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  onChange={handleDeviceChangeInPlanForm}
                  options={activeDevices.map((d) => ({
                    value: d.thietBiId,
                    label: `${d.thietBiId} — ${d.tenThietBi} (${d.tenNhomThietBi})`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="mauChecklistId"
                label="Mẫu Checklist áp dụng (Khớp nhóm thiết bị)"
                rules={[{ required: true, message: 'Vui lòng chọn mẫu Checklist!' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="-- Chọn mẫu Checklist đang áp dụng --"
                  options={matchingChecklistsForPlanForm.map((c) => ({
                    value: c.mauChecklistId,
                    label: `${c.mauChecklistId} — ${c.tenMau}`,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={12} sm={6}>
              <Form.Item
                name="giaTriChuKy"
                label="Giá trị chu kỳ"
                rules={[{ required: true }]}
              >
                <InputNumber min={1} max={365} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item
                name="donViChuKy"
                label="Đơn vị chu kỳ"
                rules={[{ required: true }]}
              >
                <Select
                  options={Object.entries(DonViChuKyLabelMap).map(([k, v]) => ({
                    value: k,
                    label: v,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item
                name="soNgaySinhLenhTruoc"
                label="Sinh lệnh trước hạn"
                rules={[{ required: true }]}
              >
                <InputNumber
                  min={0}
                  max={60}
                  addonAfter="ngày"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item
                name="thoiGianDuKienPhut"
                label="Thời lượng dự kiến"
                rules={[{ required: true }]}
              >
                <InputNumber
                  min={10}
                  max={2880}
                  addonAfter="phút"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="ngayBatDauApDung"
                label="Ngày bắt đầu áp dụng"
                rules={[{ required: true, message: 'Chọn ngày bắt đầu!' }]}
              >
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                label="Ngày đến hạn tiếp theo (hệ thống tự tính)"
                tooltip="Không cho nhập tay. Hệ thống tính = Ngày hoàn thành gần nhất + Chu kỳ (kỳ đầu tiên = Ngày bắt đầu áp dụng) và tự cập nhật sau mỗi lần đóng lệnh PM."
                extra={
                  planNextDuePreview ? (
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {planNextDuePreview.basis}
                    </Text>
                  ) : null
                }
              >
                <DatePicker
                  format="DD/MM/YYYY"
                  style={{ width: '100%' }}
                  value={planNextDuePreview?.date ?? null}
                  disabled
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="trangThaiKeHoach"
                label="Trạng thái kế hoạch"
                rules={[{ required: true }]}
              >
                <Select
                  options={Object.entries(TrangThaiKeHoachMetaMap).map(([k, v]) => ({
                    value: k,
                    label: v.text,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="moTa" label="Mô tả / Ghi chú thực hiện">
            <Input.TextArea
              rows={2}
              placeholder="Ghi chú khung giờ hoặc yêu cầu chuẩn bị trước kỳ bảo dưỡng..."
            />
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setPlanModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={planSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              {editingPlan ? 'Lưu thay đổi' : 'Tạo kế hoạch'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* MODAL 2B: LỊCH SỬ CÁC KỲ BẢO TRÌ ĐÃ THỰC HIỆN CỦA KẾ HOẠCH */}
      <Modal
        title={`Lịch sử Kỳ Bảo trì Định kỳ — ${planHistoryTarget?.tenKeHoach || ''}`}
        open={planHistoryModalOpen}
        onCancel={() => setPlanHistoryModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setPlanHistoryModalOpen(false)}>
            Đóng
          </Button>,
        ]}
        width={820}
      >
        <Table
          rowKey="lenhBaoTriId"
          size="small"
          loading={planHistoryLoading}
          dataSource={planHistoryList}
          pagination={{ pageSize: 6 }}
          columns={[
            {
              title: 'Mã lệnh',
              dataIndex: 'lenhBaoTriId',
              key: 'lenhBaoTriId',
              width: 140,
              render: (id: string) => <Text strong code>{id}</Text>,
            },
            {
              title: 'Hoàn thành lúc',
              dataIndex: 'thoiDiemThucTeKetThuc',
              key: 'thoiDiemThucTeKetThuc',
              width: 155,
              render: (dt?: string | null) =>
                dt ? dayjs(dt).format('DD/MM/YYYY HH:mm') : '—',
            },
            {
              title: 'Nội dung thực hiện',
              dataIndex: 'noiDungCongViec',
              key: 'noiDungCongViec',
            },
            {
              title: 'Phụ tùng đã thay',
              dataIndex: 'phuTungDaThay',
              key: 'phuTungDaThay',
              render: (parts: string[]) =>
                parts?.length ? (
                  <Space wrap size={[4, 4]}>
                    {parts.map((p, idx) => (
                      <Tag key={idx} color="cyan">
                        {p}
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
              width: 165,
              render: (st?: string | null) => {
                if (!st) return '—';
                const meta = TinhTrangSauBaoTriMetaMap[st] || {
                  text: st,
                  color: 'default',
                };
                return <Tag color={meta.color}>{meta.text}</Tag>;
              },
            },
          ]}
        />
      </Modal>

      {/* ========================================================================
          MODAL 3A: DỜI LỊCH LỆNH BẢO TRÌ (4.3.2)
         ======================================================================== */}
      <Modal
        title={`Điều chỉnh Lịch Dự kiến — ${rescheduleTarget?.lenhBaoTriId || ''}`}
        open={rescheduleModalOpen}
        onCancel={() => setRescheduleModalOpen(false)}
        footer={null}
        width={520}
        destroyOnClose
      >
        <Form form={rescheduleForm} layout="vertical" onFinish={handleRescheduleWo}>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="Thời gian dự kiến kết thúc mới sẽ được dùng làm mốc căn cứ đánh giá tiến độ đúng hạn / trễ hạn của lệnh bảo trì và kế hoạch định kỳ."
          />
          <Form.Item
            name="thoiGianDuKienBatDau"
            label="Thời gian dự kiến bắt đầu mới"
            rules={[{ required: true, message: 'Chọn thời gian bắt đầu!' }]}
          >
            <DatePicker showTime format="DD/MM/YYYY HH:mm" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="thoiGianDuKienKetThuc"
            label="Thời gian dự kiến kết thúc mới"
            rules={[{ required: true, message: 'Chọn thời gian kết thúc!' }]}
          >
            <DatePicker showTime format="DD/MM/YYYY HH:mm" style={{ width: '100%' }} />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setRescheduleModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={rescheduleSubmitting}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              Lưu lịch mới
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ========================================================================
          MODAL 3B: CỬA SỐ ĐIỀU PHỐI, THỰC HIỆN & NGHIỆM THU LỆNH BẢO TRÌ (4.3 & 4.4)
         ======================================================================== */}
      <Modal
        title={
          woDetail ? (
            <Space wrap>
              <ToolOutlined style={{ color: '#008080' }} />
              <span>
                Lệnh Bảo trì {woDetail.lenhBaoTriId} — {woDetail.tenThietBi} (
                {woDetail.thietBiId})
              </span>
              <Tag
                color={
                  TrangThaiLenhMetaMap[woDetail.trangThaiLenh]?.color || 'default'
                }
                style={{ fontWeight: 600 }}
              >
                {TrangThaiLenhMetaMap[woDetail.trangThaiLenh]?.text ||
                  woDetail.trangThaiLenh}
              </Tag>
            </Space>
          ) : (
            'Chi tiết Lệnh Bảo trì'
          )
        }
        open={woDetailModalOpen}
        onCancel={() => setWoDetailModalOpen(false)}
        loading={woDetailLoading}
        width={1100}
        footer={[
          <Button key="close" onClick={() => setWoDetailModalOpen(false)}>
            Đóng cửa sổ
          </Button>,
        ]}
      >
        {woDetail && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            {/* Thanh điều khiển thực hiện nhanh cho Kỹ thuật viên & Trưởng BP */}
            <Card
              size="small"
              style={{
                borderRadius: 8,
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <Space wrap size={12}>
                  <div>
                    <Text type="secondary">Loại lệnh:</Text>{' '}
                    <Tag
                      color={
                        LoaiLenhMetaMap[woDetail.loaiLenh]?.color || 'default'
                      }
                    >
                      {LoaiLenhMetaMap[woDetail.loaiLenh]?.text || woDetail.loaiLenh}
                    </Tag>
                  </div>
                  <div>
                    <Text type="secondary">Mức ưu tiên:</Text>{' '}
                    <Text strong>{woDetail.tenMucUuTien}</Text>
                  </div>
                  <div>
                    <Text type="secondary">Dự kiến:</Text>{' '}
                    <Text strong>
                      {dayjs(woDetail.thoiGianDuKienBatDau).format(
                        'DD/MM/YYYY HH:mm'
                      )}{' '}
                      → {dayjs(woDetail.thoiGianDuKienKetThuc).format('DD/MM/YYYY HH:mm')}
                    </Text>
                  </div>
                  {woDetail.thoiDiemThucTeBatDau && (
                    <div>
                      <Text type="secondary">Thực tế:</Text>{' '}
                      <Text strong style={{ color: '#008080' }}>
                        {dayjs(woDetail.thoiDiemThucTeBatDau).format('DD/MM HH:mm')}
                        {woDetail.thoiDiemThucTeKetThuc
                          ? ` → ${dayjs(woDetail.thoiDiemThucTeKetThuc).format(
                              'DD/MM HH:mm'
                            )}`
                          : ' (Đang thực hiện)'}
                      </Text>
                    </div>
                  )}
                </Space>

                {/* Nhóm nút điều khiển trạng thái lệnh */}
                <Space wrap size={8}>
                  {canExecuteWo &&
                    canActAsAssignedKtv &&
                    ['MoiTao', 'DaPhanCong'].includes(woDetail.trangThaiLenh) && (
                      <Tooltip
                        title={
                          !ktvStartShiftGate.canStartNow
                            ? ktvStartShiftGate.reason
                            : 'Bắt đầu thực hiện công việc khi đã vào ca làm việc (tối đa trước giờ vào ca 15 phút)'
                        }
                      >
                        <span>
                          <Button
                            type="primary"
                            icon={<PlayCircleOutlined />}
                            disabled={!ktvStartShiftGate.canStartNow}
                            style={
                              ktvStartShiftGate.canStartNow
                                ? { backgroundColor: '#008080', borderColor: '#008080' }
                                : undefined
                            }
                            onClick={handleStartWo}
                          >
                            Bắt đầu thực hiện
                          </Button>
                        </span>
                      </Tooltip>
                    )}

                  {canExecuteWo &&
                    canActAsAssignedKtv &&
                    woDetail.trangThaiLenh === 'DangThucHien' && (
                      <Button
                        icon={<PauseCircleOutlined />}
                        onClick={() => setPauseModalOpen(true)}
                      >
                        Tạm dừng
                      </Button>
                    )}

                  {canExecuteWo &&
                    canActAsAssignedKtv &&
                    woDetail.trangThaiLenh === 'TamDung' && (
                      <Button
                        type="primary"
                        icon={<PlayCircleOutlined />}
                        style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                        onClick={handleResumeWo}
                      >
                        Tiếp tục thực hiện
                      </Button>
                    )}

                  {canExecuteWo &&
                    canActAsAssignedKtv &&
                    ['DangThucHien', 'TamDung'].includes(woDetail.trangThaiLenh) && (
                      <Button
                        type="primary"
                        icon={<CheckCircleOutlined />}
                        onClick={handleOpenFinishModal}
                      >
                        Hoàn thành công việc
                      </Button>
                    )}

                  {canDispatchWo && woDetail.trangThaiLenh === 'DaNghiemThu' && (
                    <Button
                      type="primary"
                      icon={<SafetyCertificateOutlined />}
                      loading={closingWo}
                      style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
                      onClick={handleCloseWorkOrder}
                    >
                      Phê duyệt Đóng lệnh
                    </Button>
                  )}

                  {canDispatchWo &&
                    !['DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                      woDetail.trangThaiLenh
                    ) && (
                      <Button
                        danger
                        icon={<StopOutlined />}
                        onClick={() => setCancelWoModalOpen(true)}
                      >
                        Hủy lệnh
                      </Button>
                    )}
                </Space>
              </div>

              {woDetail.lyDoTamDung && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginTop: 10 }}
                  message={`Ghi chú tạm dừng / điều chuyển: ${woDetail.lyDoTamDung}`}
                />
              )}
              {canExecuteWo &&
                canActAsAssignedKtv &&
                ['MoiTao', 'DaPhanCong'].includes(woDetail.trangThaiLenh) &&
                !ktvStartShiftGate.canStartNow && (
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginTop: 10 }}
                    message={ktvStartShiftGate.reason}
                  />
                )}
            </Card>

            {/* Các Tab nghiệp vụ bên trong Lệnh bảo trì */}
            <Tabs
              activeKey={activeWoTab}
              onChange={(k) => setActiveWoTab(k)}
              items={[
                {
                  key: 'overview',
                  label: (
                    <span>
                      <UserAddOutlined /> Phân công Kỹ thuật viên (
                      {woDetail.phanCong.length})
                    </span>
                  ),
                  children: (
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                      {canDispatchWo &&
                        !['DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                          woDetail.trangThaiLenh
                        ) && (
                          <Card
                            size="small"
                            title="Phân công & Điều phối Kỹ thuật viên thực hiện (Kiểm tra chuyên môn nhóm máy, ca làm việc & trùng giờ)"
                            style={{
                              borderRadius: 8,
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            <Form
                              form={assignForm}
                              layout="vertical"
                              onFinish={handleAssignKtv}
                            >
                              <Row gutter={12}>
                                <Col xs={24} sm={9}>
                                  <Form.Item
                                    name="kyThuatVienId"
                                    label="Chọn Kỹ thuật viên"
                                    rules={[
                                      {
                                        required: true,
                                        message: 'Chọn kỹ thuật viên!',
                                      },
                                    ]}
                                  >
                                    <Select
                                      showSearch
                                      optionFilterProp="label"
                                      placeholder="-- Chọn KTV theo chuyên môn & ca --"
                                      options={assignKtvSelectOptions}
                                    />
                                  </Form.Item>
                                </Col>
                                <Col xs={12} sm={5}>
                                  <Form.Item
                                    name="khungGioBatDau"
                                    label="Khung giờ bắt đầu"
                                    rules={[{ required: true }]}
                                  >
                                    <DatePicker
                                      showTime
                                      format="DD/MM/YYYY HH:mm"
                                      style={{ width: '100%' }}
                                    />
                                  </Form.Item>
                                </Col>
                                <Col xs={12} sm={5}>
                                  <Form.Item
                                    name="khungGioKetThuc"
                                    label="Khung giờ kết thúc"
                                    rules={[{ required: true }]}
                                  >
                                    <DatePicker
                                      showTime
                                      format="DD/MM/YYYY HH:mm"
                                      style={{ width: '100%' }}
                                    />
                                  </Form.Item>
                                </Col>
                                <Col xs={12} sm={5}>
                                  <Form.Item
                                    name="vaiTroTrongLenh"
                                    label="Vai trò trong lệnh"
                                    rules={[{ required: true }]}
                                  >
                                    <Select
                                      options={Object.entries(
                                        VaiTroTrongLenhLabelMap
                                      ).map(([k, v]) => ({
                                        value: k,
                                        label: v,
                                      }))}
                                    />
                                  </Form.Item>
                                </Col>
                              </Row>

                              <Row gutter={12} align="middle">
                                <Col xs={24} sm={10}>
                                  <Form.Item
                                    name="choPhepChenNgang"
                                    valuePropName="checked"
                                    style={{ marginBottom: 0 }}
                                  >
                                    <Checkbox
                                      onChange={(e) =>
                                        setAssignChenNgang(e.target.checked)
                                      }
                                    >
                                      <Space size={4}>
                                        <ThunderboltOutlined
                                          style={{ color: '#d97706' }}
                                        />
                                        <span>
                                          Điều chuyển khẩn cấp (Tạm dừng lệnh ưu tiên thấp hơn nếu trùng giờ)
                                        </span>
                                      </Space>
                                    </Checkbox>
                                  </Form.Item>
                                </Col>

                                {assignChenNgang && (
                                  <Col xs={24} sm={9}>
                                    <Form.Item
                                      name="lyDoTamDung"
                                      style={{ marginBottom: 0 }}
                                      rules={[
                                        {
                                          required: true,
                                          message: 'Nhập lý do tạm dừng lệnh cũ!',
                                        },
                                      ]}
                                    >
                                      <Input placeholder="Lý do tạm dừng lệnh ưu tiên thấp hơn..." />
                                    </Form.Item>
                                  </Col>
                                )}

                                <Col
                                  xs={24}
                                  sm={assignChenNgang ? 5 : 14}
                                  style={{ textAlign: 'right' }}
                                >
                                  <Button
                                    type="primary"
                                    htmlType="submit"
                                    loading={assignSubmitting}
                                    icon={<PlusOutlined />}
                                    style={{
                                      backgroundColor: '#008080',
                                      borderColor: '#008080',
                                    }}
                                  >
                                    Phân công KTV
                                  </Button>
                                </Col>
                              </Row>
                            </Form>
                          </Card>
                        )}

                      <Table
                        rowKey="phanCongId"
                        size="small"
                        pagination={false}
                        dataSource={woDetail.phanCong}
                        columns={[
                          {
                            title: 'Kỹ thuật viên',
                            dataIndex: 'tenKyThuatVien',
                            key: 'tenKyThuatVien',
                            render: (name: string, r) => (
                              <div>
                                <Text strong>{name}</Text> ({r.kyThuatVienId})
                              </div>
                            ),
                          },
                          {
                            title: 'Ca làm việc',
                            dataIndex: 'caLamViec',
                            key: 'caLamViec',
                            width: 165,
                            render: (ca?: string | null) => getCaLamViecLabel(ca),
                          },
                          {
                            title: 'Khung giờ phân công',
                            key: 'time',
                            width: 220,
                            render: (_: any, r) => (
                              <span style={{ fontSize: 12 }}>
                                {dayjs(r.khungGioBatDau).format('DD/MM/YYYY HH:mm')} →{' '}
                                {dayjs(r.khungGioKetThuc).format('DD/MM/YYYY HH:mm')}
                              </span>
                            ),
                          },
                          {
                            title: 'Vai trò',
                            dataIndex: 'vaiTroTrongLenh',
                            key: 'vaiTroTrongLenh',
                            width: 120,
                            render: (vt: string) => (
                              <Tag color={vt === 'ThoChinh' ? 'geekblue' : 'default'}>
                                {VaiTroTrongLenhLabelMap[vt] || vt}
                              </Tag>
                            ),
                          },
                          {
                            title: 'Giờ công thực tế',
                            dataIndex: 'soGioCongThucTe',
                            key: 'soGioCongThucTe',
                            width: 135,
                            align: 'right' as const,
                            render: (hrs: number) => <Text strong>{hrs} giờ</Text>,
                          },
                          {
                            title: 'Trạng thái',
                            dataIndex: 'trangThaiPhanCong',
                            key: 'trangThaiPhanCong',
                            width: 145,
                            render: (st: string) => {
                              const meta = TrangThaiPhanCongMetaMap[st] || {
                                text: st,
                                color: 'default',
                              };
                              return <Tag color={meta.color}>{meta.text}</Tag>;
                            },
                          },
                          ...(canDispatchWo &&
                          !['DaDong', 'DaHuy'].includes(woDetail.trangThaiLenh)
                            ? [
                                {
                                  title: 'Thao tác',
                                  key: 'act',
                                  width: 90,
                                  align: 'center' as const,
                                  render: (_: any, r: any) =>
                                    !['HoanThanh', 'HuyDieuChuyen'].includes(
                                      r.trangThaiPhanCong
                                    ) ? (
                                      <Popconfirm
                                        title="Gỡ phân công KTV này?"
                                        onConfirm={() =>
                                          handleUnassignKtv(r.phanCongId)
                                        }
                                        okText="Gỡ"
                                        cancelText="Hủy"
                                        okButtonProps={{ danger: true }}
                                      >
                                        <Button
                                          size="small"
                                          danger
                                          icon={<DeleteOutlined />}
                                        />
                                      </Popconfirm>
                                    ) : (
                                      '—'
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
                  key: 'execution',
                  label:
                    woDetail.loaiLenh === 'BaoTriPhongNgua' ? (
                      <span>
                        <CheckSquareOutlined /> Kết quả Checklist định kỳ (BM-03)
                      </span>
                    ) : (
                      <span>
                        <FileDoneOutlined /> Báo cáo xử lý sự cố & Dừng máy (BM-04)
                      </span>
                    ),
                  children:
                    woDetail.loaiLenh === 'BaoTriPhongNgua' ? (
                      // KHU VỰC ĐIỀN KẾT QUẢ CHECKLIST ĐỊNH KỲ (4.4.2)
                      <Space direction="vertical" size={16} style={{ width: '100%' }}>
                        <Alert
                          type="info"
                          showIcon
                          message="Ghi nhận kết quả kiểm tra Checklist định kỳ"
                          description="Khi kết luận Không đạt hoặc giá trị số đo thực tế vượt ngoài ngưỡng tiêu chuẩn [Min, Max], hệ thống tự động tô đỏ cảnh báo hạng mục không đạt chuẩn."
                        />

                        <Table
                          rowKey="hangMucId"
                          size="small"
                          pagination={false}
                          dataSource={
                            woTemplateItems.length > 0
                              ? woTemplateItems
                              : (woDetail.ketQuaChecklist || []).map((c) => ({
                                  hangMucId: c.hangMucId,
                                  mauChecklistId: '',
                                  nhomBoPhan: c.nhomBoPhan,
                                  noiDungCongViec: c.noiDungCongViec,
                                  kieuKetQua: c.kieuKetQua,
                                  tieuChuanYeuCau: '',
                                  giaTriMin: c.giaTriMin,
                                  giaTriMax: c.giaTriMax,
                                  donViDo: c.donViDo,
                                  thuTuThucHien: 1,
                                }))
                          }
                          columns={[
                            {
                              title: 'Cụm bộ phận & Hạng mục kiểm tra',
                              key: 'item',
                              render: (_: any, r: HangMucChecklistDto) => (
                                <div>
                                  <Text strong style={{ color: '#0f294a' }}>
                                    {r.nhomBoPhan}
                                  </Text>
                                  <div style={{ fontSize: 13 }}>{r.noiDungCongViec}</div>
                                </div>
                              ),
                            },
                            {
                              title: 'Tiêu chuẩn & Ngưỡng [Min, Max]',
                              key: 'standard',
                              width: 240,
                              render: (_: any, r: HangMucChecklistDto) => (
                                <div>
                                  {r.tieuChuanYeuCau && (
                                    <div style={{ fontSize: 12 }}>
                                      {r.tieuChuanYeuCau}
                                    </div>
                                  )}
                                  {r.kieuKetQua === 'NhapSoDo' ? (
                                    <Tag color="purple" style={{ marginTop: 2 }}>
                                      Ngưỡng: [{r.giaTriMin ?? '-∞'},{' '}
                                      {r.giaTriMax ?? '+∞'}] {r.donViDo || ''}
                                    </Tag>
                                  ) : (
                                    <Tag color="blue" style={{ marginTop: 2 }}>
                                      Đánh giá: Đạt / Không đạt
                                    </Tag>
                                  )}
                                </div>
                              ),
                            },
                            {
                              title: 'Kết quả / Số đo thực tế',
                              key: 'result',
                              width: 240,
                              render: (_: any, r: HangMucChecklistDto) => {
                                const cur = ckInputValues[r.hangMucId] || {};
                                const isReadOnly =
                                  !canRecordChecklist ||
                                  !canActAsAssignedKtv ||
                                  ['DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                                    woDetail.trangThaiLenh
                                  );

                                if (r.kieuKetQua === 'NhapSoDo') {
                                  const val = cur.giaTriDoThucTe;
                                  const outOfRange =
                                    val !== null &&
                                    val !== undefined &&
                                    ((r.giaTriMin !== null &&
                                      r.giaTriMin !== undefined &&
                                      Number(val) < Number(r.giaTriMin)) ||
                                      (r.giaTriMax !== null &&
                                        r.giaTriMax !== undefined &&
                                        Number(val) > Number(r.giaTriMax)));
                                  return (
                                    <Space direction="vertical" size={4}>
                                      <InputNumber
                                        style={{ width: 170 }}
                                        step={0.01}
                                        addonAfter={r.donViDo || ''}
                                        disabled={isReadOnly}
                                        status={outOfRange ? 'error' : undefined}
                                        value={val}
                                        placeholder="Nhập số đo..."
                                        onChange={(v) =>
                                          setCkInputValues((prev) => ({
                                            ...prev,
                                            [r.hangMucId]: {
                                              ...prev[r.hangMucId],
                                              giaTriDoThucTe:
                                                v !== null ? Number(v) : null,
                                            },
                                          }))
                                        }
                                      />
                                      {outOfRange && (
                                        <Tag
                                          color="error"
                                          icon={<WarningOutlined />}
                                          style={{ margin: 0 }}
                                        >
                                          Cảnh báo: Vượt ngưỡng [{r.giaTriMin ?? '-∞'}
                                          , {r.giaTriMax ?? '+∞'}]
                                        </Tag>
                                      )}
                                    </Space>
                                  );
                                }

                                const isFail = cur.ketLuan === 'KhongDat';
                                return (
                                  <Space direction="vertical" size={4}>
                                    <Select
                                      style={{ width: 170 }}
                                      disabled={isReadOnly}
                                      status={isFail ? 'error' : undefined}
                                      value={cur.ketLuan || 'Dat'}
                                      onChange={(v) =>
                                        setCkInputValues((prev) => ({
                                          ...prev,
                                          [r.hangMucId]: {
                                            ...prev[r.hangMucId],
                                            ketLuan: v,
                                          },
                                        }))
                                      }
                                      options={Object.entries(
                                        KetLuanChecklistMetaMap
                                      ).map(([k, v]) => ({
                                        value: k,
                                        label: v.text,
                                      }))}
                                    />
                                    {isFail && (
                                      <Tag
                                        color="error"
                                        icon={<WarningOutlined />}
                                        style={{ margin: 0 }}
                                      >
                                        Cảnh báo: Không đạt tiêu chuẩn
                                      </Tag>
                                    )}
                                  </Space>
                                );
                              },
                            },
                            {
                              title: 'Ghi chú kiểm tra',
                              key: 'note',
                              width: 220,
                              render: (_: any, r: HangMucChecklistDto) => {
                                const cur = ckInputValues[r.hangMucId] || {};
                                const isReadOnly =
                                  !canRecordChecklist ||
                                  !canActAsAssignedKtv ||
                                  ['DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                                    woDetail.trangThaiLenh
                                  );
                                return (
                                  <Input
                                    disabled={isReadOnly}
                                    placeholder="Ghi chú hiện trạng..."
                                    value={cur.ghiChu || ''}
                                    onChange={(e) =>
                                      setCkInputValues((prev) => ({
                                        ...prev,
                                        [r.hangMucId]: {
                                          ...prev[r.hangMucId],
                                          ghiChu: e.target.value,
                                        },
                                      }))
                                    }
                                  />
                                );
                              },
                            },
                          ]}
                        />

                        {canRecordChecklist &&
                          canActAsAssignedKtv &&
                          !['DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                            woDetail.trangThaiLenh
                          ) && (
                            <div style={{ textAlign: 'right' }}>
                              <Button
                                type="primary"
                                loading={ckSaving}
                                icon={<CheckSquareOutlined />}
                                style={{
                                  backgroundColor: '#008080',
                                  borderColor: '#008080',
                                }}
                                onClick={handleSaveChecklistResults}
                              >
                                Lưu Kết quả Kiểm tra Checklist
                              </Button>
                            </div>
                          )}
                      </Space>
                    ) : (
                      // KHU VỰC LẬP BÁO CÁO XỬ LÝ SỰ CỐ & TÍNH THỜI GIAN DỪNG MÁY (4.4.3)
                      <Space direction="vertical" size={12} style={{ width: '100%' }}>
                        {woDetail.trangThaiLenh === 'DaDong' && woDetail.baoCaoSuCo && (
                          <Card
                            size="small"
                            style={{
                              borderRadius: 8,
                              borderColor: woDetail.baoCaoSuCo.laBaiHocTieuBieu
                                ? '#f59e0b'
                                : '#99f6e4',
                              background: woDetail.baoCaoSuCo.laBaiHocTieuBieu
                                ? '#fffbeb'
                                : '#f0fdfa',
                            }}
                          >
                            <Row gutter={12} align="middle" justify="space-between">
                              <Col xs={24} sm={16}>
                                <Space>
                                  {woDetail.baoCaoSuCo.laBaiHocTieuBieu ? (
                                    <StarFilled style={{ color: '#d97706', fontSize: 18 }} />
                                  ) : (
                                    <BulbOutlined style={{ color: '#0f766e', fontSize: 18 }} />
                                  )}
                                  <div>
                                    <Text strong>
                                      {woDetail.baoCaoSuCo.laBaiHocTieuBieu
                                        ? 'Hồ sơ này đã được gắn làm Bài học tiêu biểu trong Kho Tri thức'
                                        : 'Hồ sơ đã đóng lệnh — Có thể lưu làm Bài học tiêu biểu (QT-11)'}
                                    </Text>
                                    <div style={{ fontSize: 12, color: '#475569' }}>
                                      Kinh nghiệm thực tế từ ca sửa chữa đã đóng sẽ giúp KTV khác tra cứu nhanh khi gặp triệu chứng tương tự.
                                    </div>
                                  </div>
                                </Space>
                              </Col>
                              {canToggleTypical && (
                                <Col xs={24} sm={8} style={{ textAlign: 'right' }}>
                                  <Button
                                    type={
                                      woDetail.baoCaoSuCo.laBaiHocTieuBieu ? 'primary' : 'default'
                                    }
                                    loading={typicalToggling}
                                    icon={
                                      woDetail.baoCaoSuCo.laBaiHocTieuBieu ? (
                                        <StarFilled />
                                      ) : (
                                        <StarOutlined />
                                      )
                                    }
                                    style={
                                      woDetail.baoCaoSuCo.laBaiHocTieuBieu
                                        ? {
                                            backgroundColor: '#d97706',
                                            borderColor: '#d97706',
                                          }
                                        : undefined
                                    }
                                    onClick={handleToggleTypicalLessonOnWo}
                                  >
                                    {woDetail.baoCaoSuCo.laBaiHocTieuBieu
                                      ? 'Bỏ gắn Tiêu biểu'
                                      : 'Gắn Bài học tiêu biểu'}
                                  </Button>
                                </Col>
                              )}
                            </Row>
                          </Card>
                        )}

                        <Card
                          size="small"
                          title={
                            <Space>
                              <BulbOutlined style={{ color: '#008080' }} />
                              <span>Tra cứu nhanh Kho Tri thức &amp; Ca sự cố tương tự đã đóng</span>
                            </Space>
                          }
                          extra={
                            canProposeFault &&
                            !['DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                              woDetail.trangThaiLenh
                            ) && (
                              <Button
                                size="small"
                                icon={<PlusOutlined />}
                                onClick={() => {
                                  proposeFaultForm.resetFields();
                                  proposeFaultForm.setFieldsValue({
                                    phanHeKyThuat: 'CoKhi',
                                    nguonGocMaLoi: 'ThucTeXuong',
                                  });
                                  setProposeFaultOpen(true);
                                }}
                              >
                                Đề xuất mã lỗi mới (ChoDuyet)
                              </Button>
                            )
                          }
                          style={{ borderRadius: 8, background: '#f8fafc' }}
                        >
                          <Space direction="vertical" size={8} style={{ width: '100%' }}>
                            <Input.Search
                              allowClear
                              size="small"
                              aria-label="Tìm kiếm kinh nghiệm xử lý sự cố tương tự"
                              placeholder="Nhập triệu chứng tự nhiên (VD: rung lắc ồn lớn quá nhiệt kẹt cảm biến)..."
                              value={kbSuggestQuery}
                              onChange={(e) => setKbSuggestQuery(e.target.value)}
                              onSearch={(v) => handleSearchKbSuggestions(v)}
                              loading={kbSuggestLoading}
                              enterButton="Gợi ý kinh nghiệm"
                            />
                            {kbSuggestItems.length > 0 && (
                              <Space direction="vertical" size={6} style={{ width: '100%' }}>
                                {kbSuggestItems.map((kb) => {
                                  const canApplyFault =
                                    approvedFaultCodes.some((a) => a.maLoiId === kb.maLoiId) &&
                                    canRecordIncident &&
                                    canActAsAssignedKtv &&
                                    !['DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                                      woDetail.trangThaiLenh
                                    );
                                  return (
                                    <div
                                      key={kb.baoCaoSuCoId}
                                      style={{
                                        background: '#fff',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: 6,
                                        padding: '8px 10px',
                                      }}
                                    >
                                      <Row gutter={8} justify="space-between" align="top">
                                        <Col xs={24} sm={18}>
                                          <Space wrap size={4}>
                                            <Tag color="volcano">{kb.maLoiId}</Tag>
                                            <Text strong>{kb.tenLoaiSuCo}</Text>
                                            {kb.laBaiHocTieuBieu && (
                                              <Tag color="gold" icon={<StarFilled />}>
                                                Tiêu biểu
                                              </Tag>
                                            )}
                                          </Space>
                                          <div style={{ fontSize: 12, marginTop: 4 }}>
                                            <Text strong>Nguyên nhân:</Text> {kb.nguyenNhanGocRe}
                                          </div>
                                          <div style={{ fontSize: 12 }}>
                                            <Text strong>Khắc phục:</Text> {kb.bienPhapKhacPhuc}
                                          </div>
                                        </Col>
                                        {canApplyFault && (
                                          <Col xs={24} sm={6} style={{ textAlign: 'right' }}>
                                            <Button
                                              size="small"
                                              type="link"
                                              onClick={() => {
                                                incForm.setFieldValue('maLoiChinhThucId', kb.maLoiId);
                                                message.info(`Đã chọn mã lỗi gợi ý ${kb.maLoiId}`);
                                              }}
                                            >
                                              Áp mã lỗi này
                                            </Button>
                                          </Col>
                                        )}
                                      </Row>
                                    </div>
                                  );
                                })}
                              </Space>
                            )}
                          </Space>
                        </Card>

                      <Form
                        form={incForm}
                        layout="vertical"
                        onFinish={handleSaveIncidentReport}
                        disabled={
                          !canRecordIncident ||
                          !canActAsAssignedKtv ||
                          ['DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                            woDetail.trangThaiLenh
                          )
                        }
                      >
                        {woDetail.maLoiSoBoId && (
                          <Alert
                            type="info"
                            showIcon
                            style={{ marginBottom: 12 }}
                            message={`Gợi ý mã lỗi sơ bộ từ Trưởng bộ phận bảo trì: ${woDetail.maLoiSoBoId}${
                              woDetail.tenLoaiSuCoSoBo
                                ? ` — ${woDetail.tenLoaiSuCoSoBo}`
                                : ''
                            }`}
                          />
                        )}
                        <Row gutter={16}>
                          <Col xs={24} sm={14}>
                            <Form.Item
                              name="maLoiChinhThucId"
                              label="Mã lỗi sự cố chính thức (Đã phê duyệt - QT-10)"
                              rules={[
                                {
                                  required: true,
                                  message: 'Vui lòng chọn mã lỗi chính thức!',
                                },
                              ]}
                            >
                              <Select
                                showSearch
                                optionFilterProp="label"
                                placeholder="-- Chọn mã lỗi thực tế sau khi kiểm tra hiện trường --"
                                options={
                                  approvedFaultCodes.length > 0
                                    ? approvedFaultCodes.map((m) => ({
                                        value: m.maLoiId,
                                        label: `${m.maLoiId} — ${m.tenLoaiSuCo} (${
                                          PhanHeKyThuatLabelMap[m.phanHeKyThuat]?.label ||
                                          m.phanHeKyThuat
                                        })`,
                                      }))
                                    : maLois.map((m) => ({
                                        value: m.maLoiId,
                                        label: `${m.maLoiId} — ${m.tenLoaiSuCo}`,
                                      }))
                                }
                              />
                            </Form.Item>
                          </Col>
                          <Col xs={24} sm={10}>
                            <Form.Item
                              name="mucDoAnhHuongPhanTram"
                              label="Mức độ ảnh hưởng công suất (%)"
                              rules={[{ required: true }]}
                            >
                              <InputNumber
                                min={0}
                                max={100}
                                addonAfter="%"
                                style={{ width: '100%' }}
                              />
                            </Form.Item>
                          </Col>
                        </Row>

                        {(() => {
                          const selectedFault = approvedFaultCodes.find(
                            (f) => f.maLoiId === incSelectedFaultWatch
                          );
                          if (
                            !selectedFault ||
                            (!selectedFault.huongDanXuLyNhanh &&
                              !selectedFault.bienPhapPhongNguaChuan)
                          ) {
                            return null;
                          }
                          return (
                            <Alert
                              type="success"
                              showIcon
                              style={{ marginBottom: 12 }}
                              message={`Hướng dẫn chuẩn theo mã lỗi ${selectedFault.maLoiId}`}
                              description={
                                <>
                                  {selectedFault.huongDanXuLyNhanh && (
                                    <div>
                                      <strong>Xử lý nhanh:</strong>{' '}
                                      {selectedFault.huongDanXuLyNhanh}
                                    </div>
                                  )}
                                  {selectedFault.bienPhapPhongNguaChuan && (
                                    <div>
                                      <strong>Phòng ngừa chuẩn:</strong>{' '}
                                      {selectedFault.bienPhapPhongNguaChuan}
                                    </div>
                                  )}
                                </>
                              }
                            />
                          );
                        })()}

                        <Row gutter={16} align="middle">
                          <Col xs={24} sm={6}>
                            <Form.Item
                              name="coDungMay"
                              valuePropName="checked"
                              label="Xác nhận dừng máy"
                            >
                              <Checkbox
                                onChange={(e) => setIncCoDungMay(e.target.checked)}
                              >
                                <Text strong style={{ color: '#dc2626' }}>
                                  Sự cố có gây dừng máy
                                </Text>
                              </Checkbox>
                            </Form.Item>
                          </Col>

                          {incCoDungMay && (
                            <>
                              <Col xs={24} sm={6}>
                                <Form.Item
                                  name="thoiDiemXayRa"
                                  label="Thời điểm bắt đầu công việc"
                                  tooltip="Tự động ghi nhận theo thời điểm Kỹ thuật viên bấm nhận lệnh / bắt đầu công việc."
                                  rules={[
                                    {
                                      required: true,
                                      message: 'Chưa có thời điểm bắt đầu công việc!',
                                    },
                                  ]}
                                >
                                  <DatePicker
                                    showTime
                                    format="DD/MM/YYYY HH:mm"
                                    style={{ width: '100%' }}
                                    disabled={Boolean(woDetail.thoiDiemThucTeBatDau)}
                                    onChange={(d) => setIncStartTime(d)}
                                  />
                                </Form.Item>
                              </Col>
                              <Col xs={24} sm={6}>
                                <Form.Item
                                  name="thoiDiemKhoiPhuc"
                                  label="Thời điểm khôi phục vận hành"
                                  tooltip="Tương đương với thời điểm Kỹ thuật viên bấm Hoàn thành công việc."
                                  extra={
                                    !woDetail.thoiDiemThucTeKetThuc ? (
                                      <Text type="secondary" style={{ fontSize: 11 }}>
                                        Tự động chốt khi bấm Hoàn thành công việc
                                      </Text>
                                    ) : null
                                  }
                                  rules={[
                                    {
                                      required: true,
                                      message: 'Chưa có thời điểm khôi phục!',
                                    },
                                  ]}
                                >
                                  <DatePicker
                                    showTime
                                    format="DD/MM/YYYY HH:mm"
                                    style={{ width: '100%' }}
                                    disabled
                                    onChange={(d) => setIncEndTime(d)}
                                  />
                                </Form.Item>
                              </Col>
                              <Col xs={24} sm={6}>
                                <Card
                                  size="small"
                                  style={{
                                    borderRadius: 8,
                                    background: '#fff1f0',
                                    border: '1px solid #ffa39e',
                                    textAlign: 'center',
                                  }}
                                >
                                  <div style={{ fontSize: 12, color: '#cf1322' }}>
                                    Thời gian xử lý & dừng máy
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 18,
                                      fontWeight: 700,
                                      color: '#cf1322',
                                    }}
                                  >
                                    {computedDowntimeHours} giờ
                                  </div>
                                </Card>
                              </Col>
                            </>
                          )}
                        </Row>

                        <Form.Item
                          name="moTaHuHong"
                          label="Mô tả chi tiết tình trạng hư hỏng"
                          rules={[
                            {
                              required: true,
                              message: 'Vui lòng mô tả tình trạng hư hỏng!',
                            },
                          ]}
                        >
                          <Input.TextArea
                            rows={2}
                            placeholder="Mô tả chi tiết bộ phận hư hỏng được phát hiện khi tháo kiểm tra..."
                          />
                        </Form.Item>

                        <Row gutter={16}>
                          <Col xs={24} sm={12}>
                            <Form.Item
                              name="nguyenNhanGocRe"
                              label="Nguyên nhân gốc rễ"
                              rules={[
                                {
                                  required: true,
                                  message: 'Vui lòng nhập nguyên nhân gốc rễ!',
                                },
                              ]}
                            >
                              <Input.TextArea
                                rows={2}
                                placeholder="Phân tích nguyên nhân gốc gây ra sự cố..."
                              />
                            </Form.Item>
                          </Col>
                          <Col xs={24} sm={12}>
                            <Form.Item
                              name="bienPhapKhacPhuc"
                              label="Biện pháp khắc phục & phòng ngừa tái diễn"
                              rules={[
                                {
                                  required: true,
                                  message: 'Vui lòng nhập biện pháp khắc phục!',
                                },
                              ]}
                            >
                              <Input.TextArea
                                rows={2}
                                placeholder="Mô tả các bước sửa chữa, thay thế linh kiện và hiệu chỉnh..."
                              />
                            </Form.Item>
                          </Col>
                        </Row>

                        {canRecordIncident &&
                          canActAsAssignedKtv &&
                          !['DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                            woDetail.trangThaiLenh
                          ) && (
                            <div style={{ textAlign: 'right' }}>
                              <Button
                                type="primary"
                                htmlType="submit"
                                loading={incSaving}
                                icon={<FileDoneOutlined />}
                                style={{
                                  backgroundColor: '#008080',
                                  borderColor: '#008080',
                                }}
                              >
                                Lưu Báo cáo Xử lý Sự cố
                              </Button>
                            </div>
                          )}
                      </Form>
                      </Space>
                    ),
                },
                {
                  key: 'materials',
                  label: (
                    <span>
                      <InboxOutlined /> Dự trù & Thực dùng Phụ tùng (BM-05) (
                      {woDetail.phieuVatTu.length})
                    </span>
                  ),
                  children: (
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                      {canDeclareParts &&
                        canActAsAssignedKtv &&
                        !['DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                          woDetail.trangThaiLenh
                        ) && (
                          <Card
                            size="small"
                            title="Kỹ thuật viên Lập Phiếu Dự trù Phụ tùng cần sử dụng (Gợi ý từ định mức thiết bị & Đối chiếu tồn khả dụng)"
                            extra={
                              <Space>
                                <Button
                                  size="small"
                                  type="dashed"
                                  icon={<ThunderboltOutlined />}
                                  onClick={handleFillPartsFromDeviceBom}
                                >
                                  Lấy gợi ý từ định mức thiết bị ({deviceBomForWo.length})
                                </Button>
                                <Button
                                  size="small"
                                  icon={<PlusOutlined />}
                                  onClick={handleAddPartPlanRow}
                                >
                                  Thêm dòng phụ tùng
                                </Button>
                              </Space>
                            }
                            style={{
                              borderRadius: 8,
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            {partPlanRows.length === 0 ? (
                              <Text type="secondary">
                                Bấm "Lấy gợi ý từ định mức thiết bị" hoặc "Thêm dòng phụ tùng" để khởi tạo phiếu dự trù vật tư cho lệnh bảo trì này.
                              </Text>
                            ) : (
                              <Space
                                direction="vertical"
                                size={10}
                                style={{ width: '100%' }}
                              >
                                {partPlanRows.map((row, idx) => {
                                  const pt = spareParts.find(
                                    (p) => p.phuTungId === row.phuTungId
                                  );
                                  const available = pt?.tonKhoKhaDung ?? 0;
                                  const isEnough = available >= row.soLuongDuTru;
                                  return (
                                    <Row
                                      key={idx}
                                      gutter={10}
                                      align="middle"
                                      style={{
                                        background: '#ffffff',
                                        padding: '8px',
                                        borderRadius: 6,
                                        border: '1px solid #e2e8f0',
                                      }}
                                    >
                                      <Col xs={24} sm={9}>
                                        <Select
                                          style={{ width: '100%' }}
                                          showSearch
                                          optionFilterProp="label"
                                          value={row.phuTungId}
                                          onChange={(v) =>
                                            setPartPlanRows((prev) =>
                                              prev.map((r, i) =>
                                                i === idx ? { ...r, phuTungId: v } : r
                                              )
                                            )
                                          }
                                          options={spareParts.map((p) => ({
                                            value: p.phuTungId,
                                            label: `${p.phuTungId} — ${p.tenPhuTung} (${p.donViTinh})`,
                                          }))}
                                        />
                                      </Col>
                                      <Col xs={12} sm={4}>
                                        <InputNumber
                                          min={0.01}
                                          step={1}
                                          style={{ width: '100%' }}
                                          addonAfter={pt?.donViTinh || ''}
                                          value={row.soLuongDuTru}
                                          onChange={(v) =>
                                            setPartPlanRows((prev) =>
                                              prev.map((r, i) =>
                                                i === idx
                                                  ? {
                                                      ...r,
                                                      soLuongDuTru: Number(v || 1),
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                        />
                                      </Col>
                                      <Col xs={12} sm={5}>
                                        {isEnough ? (
                                          <Tag color="success">
                                            Đủ khả dụng ({available} {pt?.donViTinh})
                                          </Tag>
                                        ) : (
                                          <Tag color="error">
                                            Thiếu hàng (Khả dụng: {available}{' '}
                                            {pt?.donViTinh})
                                          </Tag>
                                        )}
                                      </Col>
                                      <Col xs={20} sm={4}>
                                        <Input
                                          placeholder="Ghi chú / Vị trí lắp"
                                          value={row.ghiChuGiaiTrinh || ''}
                                          onChange={(e) =>
                                            setPartPlanRows((prev) =>
                                              prev.map((r, i) =>
                                                i === idx
                                                  ? {
                                                      ...r,
                                                      ghiChuGiaiTrinh: e.target.value,
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                        />
                                      </Col>
                                      <Col
                                        xs={4}
                                        sm={2}
                                        style={{ textAlign: 'right' }}
                                      >
                                        <Button
                                          size="small"
                                          danger
                                          icon={<DeleteOutlined />}
                                          onClick={() =>
                                            setPartPlanRows((prev) =>
                                              prev.filter((_, i) => i !== idx)
                                            )
                                          }
                                        />
                                      </Col>
                                    </Row>
                                  );
                                })}

                                <Row gutter={10} align="middle">
                                  <Col xs={24} sm={16}>
                                    <Input
                                      placeholder="Ghi chú phiếu dự trù vật tư..."
                                      value={partPlanNote}
                                      onChange={(e) => setPartPlanNote(e.target.value)}
                                    />
                                  </Col>
                                  <Col
                                    xs={24}
                                    sm={8}
                                    style={{ textAlign: 'right' }}
                                  >
                                    <Button
                                      type="primary"
                                      loading={partPlanSubmitting}
                                      icon={<PlusOutlined />}
                                      style={{
                                        backgroundColor: '#008080',
                                        borderColor: '#008080',
                                      }}
                                      onClick={handleSubmitPartPlan}
                                    >
                                      Lưu Phiếu Dự trù & Giữ chỗ
                                    </Button>
                                  </Col>
                                </Row>
                              </Space>
                            )}
                          </Card>
                        )}

                      {/* Danh sách các Phiếu dự trù & xuất dùng của lệnh */}
                      {woDetail.phieuVatTu.length === 0 ? (
                        <Alert
                          type="info"
                          showIcon
                          message="Lệnh bảo trì này chưa có phiếu dự trù phụ tùng."
                        />
                      ) : (
                        woDetail.phieuVatTu.map((px) => {
                          const stMeta = TrangThaiPhieuXuatMetaMap[
                            px.trangThaiPhieu
                          ] || {
                            text: px.trangThaiPhieu,
                            color: 'default',
                          };
                          return (
                            <Card
                              key={px.phieuXuatId}
                              size="small"
                              title={
                                <Space wrap>
                                  <Text strong code style={{ color: '#008080' }}>
                                    {px.phieuXuatId}
                                  </Text>
                                  <Tag
                                    color={stMeta.color}
                                    style={{ fontWeight: 600 }}
                                  >
                                    {stMeta.text}
                                  </Tag>
                                  <Text type="secondary" style={{ fontSize: 12 }}>
                                    Người lập: {px.tenNguoiLap} (
                                    {dayjs(px.thoiDiemLap).format('DD/MM/YYYY HH:mm')})
                                  </Text>
                                </Space>
                              }
                              extra={
                                <Space wrap size={6}>
                                  {canDeclareParts &&
                                    canActAsAssignedKtv &&
                                    ['DangDuTru', 'DaKhaiBaoThucDung'].includes(
                                      px.trangThaiPhieu
                                    ) &&
                                    !['DaDong', 'DaHuy'].includes(
                                      woDetail.trangThaiLenh
                                    ) && (
                                      <Button
                                        size="small"
                                        type="primary"
                                        style={{
                                          backgroundColor: '#008080',
                                          borderColor: '#008080',
                                        }}
                                        onClick={() =>
                                          handleOpenDeclareVoucherModal(px)
                                        }
                                      >
                                        Khai báo số lượng thực dùng
                                      </Button>
                                    )}

                                  {canApproveOverdraft &&
                                    px.trangThaiPhieu === 'ChoDuyetVuotDuTru' && (
                                      <>
                                        <Button
                                          size="small"
                                          type="primary"
                                          onClick={() =>
                                            handleApproveOverdraftVoucher(
                                              px.phieuXuatId,
                                              true
                                            )
                                          }
                                        >
                                          Duyệt vượt dự trù
                                        </Button>
                                        <Button
                                          size="small"
                                          danger
                                          onClick={() =>
                                            handleApproveOverdraftVoucher(
                                              px.phieuXuatId,
                                              false
                                            )
                                          }
                                        >
                                          Từ chối vượt
                                        </Button>
                                      </>
                                    )}

                                  {canPlanParts &&
                                    px.trangThaiPhieu === 'DaKhaiBaoThucDung' &&
                                    (['DaHoanThanh', 'DaNghiemThu'].includes(
                                      woDetail.trangThaiLenh
                                    ) ? (
                                      <Button
                                        size="small"
                                        type="primary"
                                        style={{
                                          backgroundColor: '#16a34a',
                                          borderColor: '#16a34a',
                                        }}
                                        onClick={() =>
                                          handleConfirmIssueVoucher(px.phieuXuatId)
                                        }
                                      >
                                        Xác nhận xuất dùng & Trừ tồn kho
                                      </Button>
                                    ) : (
                                      <Tooltip title="Trưởng bộ phận bảo trì chỉ xác nhận xuất kho sau khi có thông tin kết thúc công việc từ Kỹ thuật viên.">
                                        <Tag color="gold" style={{ margin: 0 }}>
                                          Chờ KTV hoàn thành công việc để xác nhận xuất kho
                                        </Tag>
                                      </Tooltip>
                                    ))}

                                  {canDeclareParts &&
                                    canActAsAssignedKtv &&
                                    px.trangThaiPhieu === 'DangDuTru' &&
                                    !['DaHoanThanh', 'DaNghiemThu', 'DaDong', 'DaHuy'].includes(
                                      woDetail.trangThaiLenh
                                    ) && (
                                      <Popconfirm
                                        title="Hủy phiếu dự trù này?"
                                        onConfirm={() =>
                                          handleCancelVoucher(px.phieuXuatId)
                                        }
                                        okText="Hủy phiếu"
                                        cancelText="Đóng"
                                        okButtonProps={{ danger: true }}
                                      >
                                        <Button size="small" danger>
                                          Hủy dự trù
                                        </Button>
                                      </Popconfirm>
                                    )}
                                </Space>
                              }
                              style={{ borderRadius: 8 }}
                            >
                              <Table
                                rowKey="chiTietId"
                                size="small"
                                pagination={false}
                                dataSource={px.chiTiet}
                                columns={[
                                  {
                                    title: 'Mã PT',
                                    dataIndex: 'phuTungId',
                                    key: 'phuTungId',
                                    width: 120,
                                    render: (id: string) => <Text code>{id}</Text>,
                                  },
                                  {
                                    title: 'Tên phụ tùng',
                                    dataIndex: 'tenPhuTung',
                                    key: 'tenPhuTung',
                                    render: (n: string) => <Text strong>{n}</Text>,
                                  },
                                  {
                                    title: 'SL Dự trù',
                                    key: 'duTru',
                                    width: 130,
                                    align: 'right' as const,
                                    render: (_: any, c) =>
                                      `${c.soLuongDuTru} ${c.donViTinh}`,
                                  },
                                  {
                                    title: 'SL Thực dùng',
                                    key: 'thucDung',
                                    width: 140,
                                    align: 'right' as const,
                                    render: (_: any, c) =>
                                      c.soLuongThucDung !== null &&
                                      c.soLuongThucDung !== undefined ? (
                                        <Text
                                          strong
                                          style={{
                                            color:
                                              c.soLuongThucDung > c.soLuongDuTru
                                                ? '#dc2626'
                                                : '#008080',
                                          }}
                                        >
                                          {c.soLuongThucDung} {c.donViTinh}
                                        </Text>
                                      ) : (
                                        <Text type="secondary">Chưa khai báo</Text>
                                      ),
                                  },
                                  {
                                    title: 'Chênh lệch',
                                    key: 'diff',
                                    width: 120,
                                    align: 'right' as const,
                                    render: (_: any, c) =>
                                      c.chenhLech !== null &&
                                      c.chenhLech !== undefined ? (
                                        <Tag
                                          color={
                                            c.chenhLech > 0
                                              ? 'error'
                                              : c.chenhLech < 0
                                              ? 'cyan'
                                              : 'success'
                                          }
                                        >
                                          {c.chenhLech > 0
                                            ? `+${c.chenhLech}`
                                            : c.chenhLech}
                                        </Tag>
                                      ) : (
                                        '—'
                                      ),
                                  },
                                  {
                                    title: 'Ghi chú / Giải trình',
                                    dataIndex: 'ghiChuGiaiTrinh',
                                    key: 'ghiChuGiaiTrinh',
                                    render: (g?: string | null) => g || '—',
                                  },
                                ]}
                              />
                            </Card>
                          );
                        })
                      )}
                    </Space>
                  ),
                },
                {
                  key: 'acceptance',
                  label: (
                    <span>
                      <SafetyCertificateOutlined /> Nghiệm thu Bàn giao (BM-06) & Đóng lệnh
                    </span>
                  ),
                  children: (
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                      {woDetail.phieuVatTu.some(
                        (p) =>
                          !['DaXacNhanTruTon', 'DaHuy'].includes(p.trangThaiPhieu)
                      ) && (
                        <Alert
                          type="warning"
                          showIcon
                          message="Lưu ý kiểm soát vật tư trước khi đóng lệnh:"
                          description="Lệnh bảo trì đang có phiếu dự trù phụ tùng chưa ở trạng thái 'Đã xác nhận xuất kho' hoặc 'Đã hủy'. Hệ thống sẽ chặn đóng lệnh cho đến khi toàn bộ phiếu phụ tùng được quyết toán xuất kho hoặc hủy."
                        />
                      )}

                      {woDetail.thoiDiemNghiemThu ? (
                        <Card
                          size="small"
                          title="Thông tin Biên bản Nghiệm thu Bàn giao Thiết bị (BM-06 — Đã xác nhận điện tử)"
                          style={{
                            borderRadius: 8,
                            background: '#f6ffed',
                            border: '1px solid #b7eb8f',
                          }}
                        >
                          <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                            <Descriptions.Item label="Kỹ thuật viên bàn giao">
                              <Text strong>
                                {woDetail.tenNguoiBanGiao || woDetail.nguoiBanGiaoId}
                              </Text>
                            </Descriptions.Item>
                            <Descriptions.Item label="Người dùng thiết bị ký nhận">
                              <Text strong>
                                {woDetail.tenNguoiKyNhan || woDetail.nguoiKyNhanId}
                              </Text>
                            </Descriptions.Item>
                            <Descriptions.Item label="Thời điểm nghiệm thu">
                              {dayjs(woDetail.thoiDiemNghiemThu).format(
                                'DD/MM/YYYY HH:mm'
                              )}
                            </Descriptions.Item>
                            <Descriptions.Item label="Tình trạng thiết bị sau bảo trì">
                              {(() => {
                                const meta =
                                  TinhTrangSauBaoTriMetaMap[
                                    woDetail.tinhTrangSauBaoTri || ''
                                  ];
                                return (
                                  <Tag color={meta?.color || 'success'}>
                                    {meta?.text || woDetail.tinhTrangSauBaoTri}
                                  </Tag>
                                );
                              })()}
                            </Descriptions.Item>
                            <Descriptions.Item label="Nhận xét nghiệm thu" span={2}>
                              {woDetail.nhanXetNghiemThu || 'Thiết bị vận hành ổn định.'}
                            </Descriptions.Item>
                          </Descriptions>

                          {canDispatchWo && woDetail.trangThaiLenh === 'DaNghiemThu' && (
                            <div style={{ marginTop: 16, textAlign: 'right' }}>
                              <Button
                                type="primary"
                                size="large"
                                loading={closingWo}
                                icon={<SafetyCertificateOutlined />}
                                style={{
                                  backgroundColor: '#16a34a',
                                  borderColor: '#16a34a',
                                }}
                                onClick={handleCloseWorkOrder}
                              >
                                Phê duyệt Đóng Lệnh Bảo trì
                              </Button>
                            </div>
                          )}
                        </Card>
                      ) : woDetail.trangThaiLenh === 'DaHoanThanh' &&
                        canSignAcceptance ? (
                        <Card
                          size="small"
                          title="Ký Xác nhận Điện tử Biên bản Nghiệm thu và Bàn giao Thiết bị (BM-06)"
                          style={{ borderRadius: 8 }}
                        >
                          <Form
                            form={acceptanceForm}
                            layout="vertical"
                            onFinish={handleSignAcceptance}
                          >
                            <Row gutter={16}>
                              <Col xs={24} sm={12}>
                                <Form.Item
                                  name="nguoiBanGiaoId"
                                  label="Kỹ thuật viên bàn giao thiết bị"
                                  rules={[
                                    {
                                      required: true,
                                      message: 'Chọn kỹ thuật viên bàn giao!',
                                    },
                                  ]}
                                >
                                  <Select
                                    showSearch
                                    optionFilterProp="label"
                                    options={staffList.map((s) => ({
                                      value: s.nhanVienId,
                                      label: `${s.hoTen} (${s.nhanVienId} — ${s.chucVu})`,
                                    }))}
                                  />
                                </Form.Item>
                              </Col>
                              <Col xs={24} sm={12}>
                                <Form.Item
                                  name="nguoiKyNhanId"
                                  label="Người dùng thiết bị / Đại diện sản xuất ký nhận"
                                  rules={[
                                    {
                                      required: true,
                                      message: 'Chọn người ký nhận bàn giao!',
                                    },
                                  ]}
                                >
                                  <Select
                                    showSearch
                                    optionFilterProp="label"
                                    options={staffList.map((s) => ({
                                      value: s.nhanVienId,
                                      label: `${s.hoTen} (${s.nhanVienId} — ${s.chucVu})`,
                                    }))}
                                  />
                                </Form.Item>
                              </Col>
                            </Row>

                            <Row gutter={16}>
                              <Col xs={24} sm={10}>
                                <Form.Item
                                  name="tinhTrangSauBaoTri"
                                  label="Đánh giá tình trạng hoạt động sau bảo trì"
                                  rules={[{ required: true }]}
                                >
                                  <Select
                                    options={Object.entries(
                                      TinhTrangSauBaoTriMetaMap
                                    ).map(([k, v]) => ({
                                      value: k,
                                      label: v.text,
                                    }))}
                                  />
                                </Form.Item>
                              </Col>
                              <Col xs={24} sm={14}>
                                <Form.Item
                                  name="nhanXetNghiemThu"
                                  label="Nhận xét vận hành thử & nghiệm thu"
                                >
                                  <Input placeholder="Nhập nhận xét sau khi chạy thử tải thiết bị..." />
                                </Form.Item>
                              </Col>
                            </Row>

                            <div style={{ textAlign: 'right' }}>
                              <Button
                                type="primary"
                                htmlType="submit"
                                loading={acceptanceSubmitting}
                                icon={<CheckCircleOutlined />}
                                style={{
                                  backgroundColor: '#008080',
                                  borderColor: '#008080',
                                }}
                              >
                                Xác nhận Ký Nghiệm thu & Bàn giao (BM-06)
                              </Button>
                            </div>
                          </Form>
                        </Card>
                      ) : (
                        <Alert
                          type="info"
                          showIcon
                          message="Chưa đến bước ký nghiệm thu bàn giao"
                          description="Kỹ thuật viên cần hoàn tất công việc (điền đủ kết quả Checklist định kỳ hoặc Báo cáo xử lý sự cố và bấm 'Hoàn thành & Chốt giờ công') trước khi ký Biên bản nghiệm thu bàn giao thiết bị (BM-06)."
                        />
                      )}
                    </Space>
                  ),
                },
              ]}
            />
          </Space>
        )}
      </Modal>

      {/* MODAL PHỤ 3C: TẠM DỪNG LỆNH BẢO TRÌ CÓ LÝ DO */}
      <Modal
        title={`Tạm dừng Thực hiện Lệnh — ${woDetail?.lenhBaoTriId || ''}`}
        open={pauseModalOpen}
        onCancel={() => setPauseModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="Hệ thống tự động ghi nhận mốc thời gian tạm dừng và tính giờ công cho phiên làm việc hiện tại. KTV không cần (và không được) tự nhập số giờ công; đối với công việc nhiều ngày hãy nhấn 'Tiếp tục thực hiện' ở các ca tiếp theo."
        />
        <Form form={pauseForm} layout="vertical" onFinish={handlePauseWo}>
          <Form.Item
            name="lyDoTamDung"
            label="Lý do tạm dừng thực hiện"
            rules={[{ required: true, message: 'Bắt buộc nhập lý do tạm dừng!' }]}
          >
            <Input.TextArea
              rows={3}
              placeholder="VD: Chờ phụ tùng thay thế / Công việc kéo dài nhiều ngày tiếp tục vào ca sau..."
            />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setPauseModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={pauseSubmitting}>
              Xác nhận Tạm dừng
            </Button>
          </div>
        </Form>
      </Modal>

      {/* MODAL PHỤ 3D: XÁC NHẬN HOÀN THÀNH CÔNG VIỆC (GIỜ CÔNG TỰ ĐỘNG TÍNH) */}
      <Modal
        title={`Xác nhận Hoàn thành Công việc — ${
          woDetail?.lenhBaoTriId || ''
        }`}
        open={finishModalOpen}
        onCancel={() => setFinishModalOpen(false)}
        onOk={handleFinishWo}
        confirmLoading={finishSubmitting}
        okText="Xác nhận Hoàn thành"
        cancelText="Hủy"
        okButtonProps={{
          style: { backgroundColor: '#008080', borderColor: '#008080' },
        }}
        destroyOnClose
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            message="Số giờ công thực tế của các kỹ thuật viên được hệ thống tự động tính theo thời gian làm việc thực tế (đã loại trừ các khoảng tạm dừng giữa các ca/ngày). KTV không được tự nhập giờ công."
          />
          {woDetail?.thoiDiemThucTeBatDau && (
            <div
              style={{
                padding: '8px 12px',
                background: '#f8fafc',
                borderRadius: 6,
                border: '1px solid #e2e8f0',
                fontSize: 13,
              }}
            >
              <Text type="secondary">Bắt đầu thực tế:</Text>{' '}
              <Text strong>
                {dayjs(woDetail.thoiDiemThucTeBatDau).format('DD/MM/YYYY HH:mm')}
              </Text>
              {' · '}
              <Text type="secondary">Trạng thái hiện tại:</Text>{' '}
              <Tag color={woDetail.trangThaiLenh === 'TamDung' ? 'warning' : 'processing'}>
                {TrangThaiLenhMetaMap[woDetail.trangThaiLenh]?.text ||
                  woDetail.trangThaiLenh}
              </Tag>
            </div>
          )}
          {(woDetail?.phanCong || [])
            .filter((p) => p.trangThaiPhanCong !== 'HuyDieuChuyen')
            .map((p) => (
              <div
                key={p.phanCongId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  background: '#f8fafc',
                  borderRadius: 6,
                  border: '1px solid #e2e8f0',
                  gap: 8,
                }}
              >
                <div>
                  <Text strong>{p.tenKyThuatVien}</Text> (
                  {VaiTroTrongLenhLabelMap[p.vaiTroTrongLenh] || p.vaiTroTrongLenh})
                </div>
                <Tag color="cyan" style={{ marginRight: 0 }}>
                  {p.soGioCongThucTe > 0
                    ? `Đã tích lũy: ${p.soGioCongThucTe} giờ (tự động chốt khi hoàn thành)`
                    : 'Tự động tính bởi hệ thống'}
                </Tag>
              </div>
            ))}
        </Space>
      </Modal>

      {/* MODAL PHỤ 3E: KHAI BÁO SỐ LƯỢNG PHỤ TÙNG THỰC TẾ SỬ DỤNG (4.4.4) */}
      <Modal
        title={`Khai báo Phụ tùng Thực tế Sử dụng — ${
          declareTargetVoucher?.phieuXuatId || ''
        }`}
        open={declareModalOpen}
        onCancel={() => setDeclareModalOpen(false)}
        onOk={handleSaveDeclaredUsage}
        confirmLoading={declareSubmitting}
        okText="Lưu khai báo thực dùng"
        cancelText="Hủy"
        okButtonProps={{
          style: { backgroundColor: '#008080', borderColor: '#008080' },
        }}
        width={680}
        destroyOnClose
      >
        {declareTargetVoucher && (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Alert
              type="info"
              showIcon
              message="Nhập số lượng phụ tùng thực tế đã sử dụng. Nếu số lượng thực dùng sai lệch so với dự trù, bắt buộc nhập ghi chú giải trình (trường hợp vượt dự trù sẽ chuyển sang chờ cấp thẩm quyền phê duyệt)."
            />
            {declareTargetVoucher.chiTiet.map((c) => {
              const actual = Number(declareQuantities[c.phuTungId] ?? c.soLuongDuTru);
              const isDiff = actual !== c.soLuongDuTru;
              return (
                <Card
                  key={c.chiTietId}
                  size="small"
                  style={{
                    borderRadius: 8,
                    background: isDiff ? '#fffbe6' : '#f8fafc',
                    border: isDiff ? '1px solid #ffe58f' : '1px solid #e2e8f0',
                  }}
                >
                  <div style={{ marginBottom: 8 }}>
                    <Text strong>{c.tenPhuTung}</Text> (<Text code>{c.phuTungId}</Text>
                    ) — Dự trù:{' '}
                    <Text strong style={{ color: '#008080' }}>
                      {c.soLuongDuTru} {c.donViTinh}
                    </Text>
                  </div>
                  <Row gutter={12}>
                    <Col xs={24} sm={9}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        Số lượng thực dùng *
                      </div>
                      <InputNumber
                        min={0}
                        step={1}
                        addonAfter={c.donViTinh}
                        style={{ width: '100%' }}
                        value={actual}
                        onChange={(v) =>
                          setDeclareQuantities((prev) => ({
                            ...prev,
                            [c.phuTungId]: Number(v ?? 0),
                          }))
                        }
                      />
                    </Col>
                    <Col xs={24} sm={15}>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        Ghi chú giải trình {isDiff ? '(Bắt buộc do lệch dự trù) *' : ''}
                      </div>
                      <Input
                        placeholder="Giải trình lý do chênh lệch so với dự trù..."
                        status={
                          isDiff && !(declareNotes[c.phuTungId] || '').trim()
                            ? 'error'
                            : undefined
                        }
                        value={declareNotes[c.phuTungId] || ''}
                        onChange={(e) =>
                          setDeclareNotes((prev) => ({
                            ...prev,
                            [c.phuTungId]: e.target.value,
                          }))
                        }
                      />
                    </Col>
                  </Row>
                </Card>
              );
            })}
          </Space>
        )}
      </Modal>

      {/* MODAL PHỤ 3F: HỦY LỆNH BẢO TRÌ */}
      <Modal
        title={`Hủy Lệnh Bảo trì — ${woDetail?.lenhBaoTriId || ''}`}
        open={cancelWoModalOpen}
        onCancel={() => setCancelWoModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={cancelWoForm} layout="vertical" onFinish={handleCancelWo}>
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message="Khi hủy lệnh bảo trì, toàn bộ các phiếu dự trù phụ tùng đang giữ chỗ của lệnh sẽ tự động hủy và hoàn trả số lượng vào tồn khả dụng."
          />
          <Form.Item name="lyDoHuy" label="Lý do hủy lệnh bảo trì">
            <Input.TextArea rows={2} placeholder="Nhập lý do hủy lệnh..." />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setCancelWoModalOpen(false)}>Đóng</Button>
            <Button
              danger
              type="primary"
              htmlType="submit"
              loading={cancelWoSubmitting}
            >
              Xác nhận Hủy lệnh
            </Button>
          </div>
        </Form>
      </Modal>

      {/* MODAL PHỤ 3G: ĐỀ XUẤT BỔ SUNG MÃ LỖI MỚI (TRẠNG THÁI ChoDuyet) */}
      <Modal
        title="Đề xuất Mã lỗi Mới từ Hiện trường"
        open={proposeFaultOpen}
        onCancel={() => setProposeFaultOpen(false)}
        footer={null}
        width={640}
        destroyOnClose
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="Mã lỗi mới đề xuất sẽ ở trạng thái 'Chờ phê duyệt' (ChoDuyet)"
          description="Trưởng bộ phận bảo trì sẽ rà soát và phê duyệt chuẩn hóa tại mục 'Kho tri thức & Mã lỗi' trước khi chọn chính thức vào báo cáo."
        />
        <Form form={proposeFaultForm} layout="vertical" onFinish={handleSubmitProposeFaultFromWo}>
          <Row gutter={12}>
            <Col xs={24} sm={10}>
              <Form.Item name="maLoiId" label="Mã lỗi gợi ý (Tùy chọn)">
                <Input maxLength={20} placeholder="Để trống để tự sinh" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={14}>
              <Form.Item
                name="tenLoaiSuCo"
                label="Tên loại sự cố"
                rules={[{ required: true, message: 'Vui lòng nhập tên loại sự cố!' }]}
              >
                <Input maxLength={150} placeholder="VD: Rung lắc trục chính vượt ngưỡng" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item name="nhomThietBiId" label="Nhóm thiết bị">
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
              <Form.Item name="nguonGocMaLoi" label="Nguồn gốc" rules={[{ required: true }]}>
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
            name="moTaDauHieu"
            label="Dấu hiệu nhận biết tại hiện trường"
            rules={[{ required: true, message: 'Vui lòng nhập dấu hiệu nhận biết!' }]}
          >
            <Input.TextArea rows={2} placeholder="Mô tả tiếng ồn, độ rung, cảnh báo PLC..." />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="huongDanXuLyNhanh" label="Hướng dẫn xử lý nhanh">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="bienPhapPhongNguaChuan" label="Biện pháp phòng ngừa">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setProposeFaultOpen(false)}>Đóng</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={proposeFaultSubmitting}
                style={{ backgroundColor: '#008080', borderColor: '#008080' }}
              >
                Gửi đề xuất mã lỗi
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
