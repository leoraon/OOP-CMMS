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
  Select,
  Typography,
  Row,
  Col,
  Statistic,
  Checkbox,
  Alert,
  DatePicker,
  Segmented,
  Tooltip,
  Badge,
  Divider,
  message,
} from 'antd';
import {
  UserAddOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  LockOutlined,
  UnlockOutlined,
  SafetyCertificateOutlined,
  AuditOutlined,
  FileTextOutlined,
  ReloadOutlined,
  SearchOutlined,
  GlobalOutlined,
  WifiOutlined,
  SwapOutlined,
  SaveOutlined,
  TeamOutlined,
  ClockCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { systemApi } from '../../api/systemApi';
import { useAuthStore } from '../../store/authStore';
import {
  AccountStatusMetaMap,
  LoaiThaoTacLabelMap,
  MaQuyen,
  PermissionTitleMap,
} from '../../types/common';
import {
  NhanVienDto,
  NhatKyDto,
  NhatKySummaryDto,
  QuyenInfoDto,
  TaiKhoanDto,
  VaiTroDto,
} from '../../types/system';
import { TemplatesTableSection } from './TemplatesView';

const { Title, Text, Paragraph } = Typography;
const { RangePicker } = DatePicker;

export const SystemAdminView: React.FC = () => {
  const { user, hasPermission, setNetworkSource } = useAuthStore();

  const canManageUsers = hasPermission(MaQuyen.USER_MANAGE);
  const canApproveAccounts = hasPermission(MaQuyen.ACCOUNT_APPROVE);
  const canViewAccountsTab = canManageUsers || canApproveAccounts;

  const canManageRoles = hasPermission(MaQuyen.ROLE_MANAGE);
  const canViewRolesTab = canManageRoles;

  const canAssignRole = hasPermission(MaQuyen.ROLE_MANAGE, MaQuyen.USER_MANAGE);

  const canViewAuditTab = hasPermission(
    MaQuyen.AUDIT_VIEW,
    MaQuyen.REPORT_VIEW_ALL
  );

  const canViewTemplatesTab = hasPermission(
    MaQuyen.SYSTEM_CONFIG,
    MaQuyen.ROLE_MANAGE,
    MaQuyen.AUDIT_VIEW
  );

  const isApprovalOnlyUser = canApproveAccounts && !canManageUsers;

  const defaultTabKey = useMemo(() => {
    if (canViewAccountsTab) return 'accounts';
    if (canViewRolesTab) return 'roles';
    if (canViewAuditTab) return 'audit';
    if (canViewTemplatesTab) return 'templates';
    return 'accounts';
  }, [
    canViewAccountsTab,
    canViewRolesTab,
    canViewAuditTab,
    canViewTemplatesTab,
  ]);

  const [activeTab, setActiveTab] = useState<string>(defaultTabKey);

  // ============================================================================
  // 1. STATE QUẢN LÝ NGƯỜI DÙNG & TÀI KHOẢN
  // ============================================================================
  const [accounts, setAccounts] = useState<TaiKhoanDto[]>([]);
  const [employees, setEmployees] = useState<NhanVienDto[]>([]);
  const [roles, setRoles] = useState<VaiTroDto[]>([]);
  const [accountsLoading, setAccountsLoading] = useState<boolean>(false);
  const [accountStatusFilter, setAccountStatusFilter] = useState<string>('');
  const [accountSearch, setAccountSearch] = useState<string>('');

  // Modal Đề xuất cấp tài khoản mới
  const [proposeModalOpen, setProposeModalOpen] = useState<boolean>(false);
  const [proposeSubmitting, setProposeSubmitting] = useState<boolean>(false);
  const [proposeForm] = Form.useForm();

  // Modal Từ chối đề xuất cấp tài khoản
  const [rejectModalOpen, setRejectModalOpen] = useState<boolean>(false);
  const [rejectTarget, setRejectTarget] = useState<TaiKhoanDto | null>(null);
  const [rejectSubmitting, setRejectSubmitting] = useState<boolean>(false);
  const [rejectForm] = Form.useForm();

  // Modal Khóa / Mở khóa tài khoản
  const [lockModalOpen, setLockModalOpen] = useState<boolean>(false);
  const [lockTarget, setLockTarget] = useState<{ account: TaiKhoanDto; khoa: boolean } | null>(
    null
  );
  const [lockSubmitting, setLockSubmitting] = useState<boolean>(false);
  const [lockForm] = Form.useForm();

  // Modal Gán / Đổi vai trò cho tài khoản
  const [roleAssignModalOpen, setRoleAssignModalOpen] = useState<boolean>(false);
  const [roleAssignTarget, setRoleAssignTarget] = useState<TaiKhoanDto | null>(null);
  const [roleAssignSubmitting, setRoleAssignSubmitting] = useState<boolean>(false);
  const [roleAssignForm] = Form.useForm();

  // ============================================================================
  // 2. STATE MA TRẬN PHÂN QUYỀN THEO VAI TRÒ
  // ============================================================================
  const [quyenCatalog, setQuyenCatalog] = useState<QuyenInfoDto[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number>(1);
  const [checkedPermissions, setCheckedPermissions] = useState<string[]>([]);
  const [rolesLoading, setRolesLoading] = useState<boolean>(false);
  const [savingMatrix, setSavingMatrix] = useState<boolean>(false);

  // ============================================================================
  // 3. STATE NHẬT KÝ HỆ THỐNG
  // ============================================================================
  const [auditSummary, setAuditSummary] = useState<NhatKySummaryDto | null>(null);
  const [auditLogs, setAuditLogs] = useState<NhatKyDto[]>([]);
  const [auditLoading, setAuditLoading] = useState<boolean>(false);
  const [auditAccountFilter, setAuditAccountFilter] = useState<number | undefined>(undefined);
  const [auditActionFilter, setAuditActionFilter] = useState<string | undefined>(undefined);
  const [auditSourceFilter, setAuditSourceFilter] = useState<string>('');
  const [auditIpFilter, setAuditIpFilter] = useState<string>('');
  const [auditKeywordFilter, setAuditKeywordFilter] = useState<string>('');
  const [auditDateRange, setAuditDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);

  // Tải dữ liệu cho Tab Quản lý tài khoản
  const loadAccountsData = async () => {
    if (!canViewAccountsTab) return;
    setAccountsLoading(true);
    try {
      const [tkRes, nvRes, vtRes] = await Promise.all([
        systemApi.getTaiKhoans(),
        systemApi.getNhanViens(),
        systemApi.getVaiTros(),
      ]);
      if (tkRes.success && tkRes.data) setAccounts(tkRes.data);
      if (nvRes.success && nvRes.data) setEmployees(nvRes.data);
      if (vtRes.success && vtRes.data) setRoles(vtRes.data);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách tài khoản.');
    } finally {
      setAccountsLoading(false);
    }
  };

  // Tải dữ liệu cho Tab Ma trận phân quyền
  const loadRolesMatrixData = async () => {
    if (!canViewRolesTab) return;
    setRolesLoading(true);
    try {
      const [vtRes, catRes] = await Promise.all([
        systemApi.getVaiTros(),
        systemApi.getQuyenCatalog(),
      ]);
      if (vtRes.success && vtRes.data) {
        setRoles(vtRes.data);
        const currentRole =
          vtRes.data.find((r) => r.vaiTroId === selectedRoleId) || vtRes.data[0];
        if (currentRole) {
          setSelectedRoleId(currentRole.vaiTroId);
          setCheckedPermissions(currentRole.danhSachQuyen || []);
        }
      }
      if (catRes.success && catRes.data) {
        setQuyenCatalog(catRes.data);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải ma trận phân quyền.');
    } finally {
      setRolesLoading(false);
    }
  };

  // Tải dữ liệu cho Tab Nhật ký hệ thống
  const loadAuditData = async (overrides?: {
    taiKhoanId?: number;
    loaiThaoTac?: string;
    nguonTruyCap?: string;
    diaChiIP?: string;
    keyword?: string;
    dateRange?: [Dayjs | null, Dayjs | null] | null;
  }) => {
    if (!canViewAuditTab) return;
    setAuditLoading(true);
    try {
      const activeTaiKhoanId =
        overrides && 'taiKhoanId' in overrides ? overrides.taiKhoanId : auditAccountFilter;
      const activeLoaiThaoTac =
        overrides && 'loaiThaoTac' in overrides ? overrides.loaiThaoTac : auditActionFilter;
      const activeNguon =
        overrides && 'nguonTruyCap' in overrides ? overrides.nguonTruyCap : auditSourceFilter;
      const activeIp =
        overrides && 'diaChiIP' in overrides ? overrides.diaChiIP : auditIpFilter;
      const activeKw =
        overrides && 'keyword' in overrides ? overrides.keyword : auditKeywordFilter;
      const activeRange =
        overrides && 'dateRange' in overrides ? overrides.dateRange : auditDateRange;

      const tuNgay = activeRange?.[0]
        ? activeRange[0].startOf('day').format('YYYY-MM-DDTHH:mm:ss')
        : undefined;
      const denNgay = activeRange?.[1]
        ? activeRange[1].endOf('day').format('YYYY-MM-DDTHH:mm:ss')
        : undefined;

      const [sumRes, logRes, tkRes] = await Promise.all([
        systemApi.getNhatKySummary(),
        systemApi.searchNhatKy({
          taiKhoanId: activeTaiKhoanId,
          loaiThaoTac: activeLoaiThaoTac || undefined,
          nguonTruyCap: activeNguon || undefined,
          diaChiIP: activeIp?.trim() || undefined,
          tuNgay,
          denNgay,
          keyword: activeKw?.trim() || undefined,
        }),
        accounts.length === 0 ? systemApi.getTaiKhoans() : Promise.resolve(null),
      ]);

      if (sumRes.success && sumRes.data) {
        setAuditSummary(sumRes.data);
        setNetworkSource(sumRes.data.nguonHienTai, sumRes.data.diaChiIPHienTai);
      }
      if (logRes.success && logRes.data) {
        setAuditLogs(logRes.data);
      } else if (!logRes.success) {
        message.warning(logRes.message);
      }
      if (tkRes && tkRes.success && tkRes.data) {
        setAccounts(tkRes.data);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải nhật ký hệ thống.');
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'accounts') {
      loadAccountsData();
    } else if (activeTab === 'roles') {
      loadRolesMatrixData();
    } else if (activeTab === 'audit') {
      loadAuditData();
    }
  }, [activeTab]);

  // ============================================================================
  // XỬ LÝ NGHIỆP VỤ TAB 1: QUẢN LÝ NGƯỜI DÙNG & TÀI KHOẢN
  // ============================================================================

  const eligibleEmployees = useMemo(() => {
    const rejectedEmpIds = new Set(
      accounts.filter((a) => a.trangThaiTaiKhoan === 'TuChoi').map((a) => a.nhanVienId)
    );
    return employees.filter(
      (e) =>
        e.trangThai === 'DangLamViec' &&
        (!e.coTaiKhoan || rejectedEmpIds.has(e.nhanVienId))
    );
  }, [employees, accounts]);

  const filteredAccounts = useMemo(() => {
    const kw = accountSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (accountStatusFilter && a.trangThaiTaiKhoan !== accountStatusFilter) {
        return false;
      }
      if (!kw) return true;
      return (
        a.tenDangNhap.toLowerCase().includes(kw) ||
        a.hoTenNhanVien.toLowerCase().includes(kw) ||
        a.nhanVienId.toLowerCase().includes(kw) ||
        a.tenVaiTro.toLowerCase().includes(kw)
      );
    });
  }, [accounts, accountStatusFilter, accountSearch]);

  const accountStats = useMemo(() => {
    return {
      total: accounts.length,
      active: accounts.filter((a) => a.trangThaiTaiKhoan === 'DangHoatDong').length,
      pending: accounts.filter((a) => a.trangThaiTaiKhoan === 'ChoDuyet').length,
      locked: accounts.filter((a) => a.trangThaiTaiKhoan === 'DangKhoa').length,
    };
  }, [accounts]);

  const handleOpenProposeModal = () => {
    proposeForm.resetFields();
    if (eligibleEmployees.length > 0) {
      proposeForm.setFieldsValue({
        nhanVienId: eligibleEmployees[0].nhanVienId,
        vaiTroId: roles[roles.length - 1]?.vaiTroId || 5,
      });
    }
    setProposeModalOpen(true);
  };

  const handleProposeAccount = async (values: {
    nhanVienId: string;
    tenDangNhap: string;
    matKhauKhoiTao: string;
    vaiTroId: number;
  }) => {
    setProposeSubmitting(true);
    try {
      const res = await systemApi.deXuatTaiKhoan({
        nhanVienId: values.nhanVienId,
        tenDangNhap: values.tenDangNhap.trim(),
        matKhauKhoiTao: values.matKhauKhoiTao,
        vaiTroId: values.vaiTroId,
      });
      if (res.success) {
        message.success(res.message || 'Đã gửi đề xuất cấp tài khoản mới.');
        setProposeModalOpen(false);
        loadAccountsData();
      } else {
        message.error(res.message || 'Không thể đề xuất tài khoản.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi gửi đề xuất cấp tài khoản.');
    } finally {
      setProposeSubmitting(false);
    }
  };

  const handleApproveAccount = async (record: TaiKhoanDto) => {
    try {
      const res = await systemApi.pheDuyetTaiKhoan(record.taiKhoanId, {
        pheDuyet: true,
      });
      if (res.success) {
        message.success(
          res.message || `Đã phê duyệt kích hoạt tài khoản ${record.tenDangNhap}.`
        );
        loadAccountsData();
      } else {
        message.error(res.message || 'Không thể phê duyệt tài khoản.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi phê duyệt tài khoản.');
    }
  };

  const handleOpenRejectModal = (record: TaiKhoanDto) => {
    setRejectTarget(record);
    rejectForm.resetFields();
    setRejectModalOpen(true);
  };

  const handleRejectAccount = async (values: { ghiChu: string }) => {
    if (!rejectTarget) return;
    setRejectSubmitting(true);
    try {
      const res = await systemApi.pheDuyetTaiKhoan(rejectTarget.taiKhoanId, {
        pheDuyet: false,
        ghiChu: values.ghiChu.trim(),
      });
      if (res.success) {
        message.success(res.message || 'Đã từ chối đề xuất cấp tài khoản.');
        setRejectModalOpen(false);
        loadAccountsData();
      } else {
        message.error(res.message || 'Không thể từ chối tài khoản.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi từ chối đề xuất tài khoản.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleOpenLockModal = (account: TaiKhoanDto, khoa: boolean) => {
    setLockTarget({ account, khoa });
    lockForm.resetFields();
    setLockModalOpen(true);
  };

  const handleLockUnlockAccount = async (values: { lyDo?: string }) => {
    if (!lockTarget) return;
    setLockSubmitting(true);
    try {
      const res = await systemApi.khoaMoTaiKhoan(lockTarget.account.taiKhoanId, {
        khoa: lockTarget.khoa,
        lyDo: values.lyDo?.trim(),
      });
      if (res.success) {
        message.success(
          res.message ||
            (lockTarget.khoa ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.')
        );
        setLockModalOpen(false);
        loadAccountsData();
      } else {
        message.error(res.message || 'Thao tác không thành công.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi khóa/mở khóa tài khoản.');
    } finally {
      setLockSubmitting(false);
    }
  };

  const handleOpenRoleAssignModal = (account: TaiKhoanDto) => {
    setRoleAssignTarget(account);
    roleAssignForm.setFieldsValue({ vaiTroId: account.vaiTroId });
    setRoleAssignModalOpen(true);
  };

  const handleAssignRole = async (values: { vaiTroId: number }) => {
    if (!roleAssignTarget) return;
    setRoleAssignSubmitting(true);
    try {
      const res = await systemApi.ganVaiTroTaiKhoan(roleAssignTarget.taiKhoanId, {
        vaiTroId: values.vaiTroId,
      });
      if (res.success) {
        message.success(res.message || 'Đã cập nhật vai trò cho tài khoản.');
        setRoleAssignModalOpen(false);
        loadAccountsData();
      } else {
        message.error(res.message || 'Không thể đổi vai trò.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi gán vai trò tài khoản.');
    } finally {
      setRoleAssignSubmitting(false);
    }
  };

  // ============================================================================
  // XỬ LÝ NGHIỆP VỤ TAB 2: MA TRẬN PHÂN QUYỀN THEO VAI TRÒ
  // ============================================================================
  const selectedRole = useMemo(
    () => roles.find((r) => r.vaiTroId === selectedRoleId) || roles[0] || null,
    [roles, selectedRoleId]
  );

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, QuyenInfoDto[]>();
    quyenCatalog.forEach((item) => {
      const group = item.nhomChucNang.replace(/^\d+\.\d+\s+/, '');
      if (!map.has(group)) map.set(group, []);
      map.get(group)!.push(item);
    });
    return Array.from(map.entries());
  }, [quyenCatalog]);

  const handleSelectRoleForMatrix = (role: VaiTroDto) => {
    setSelectedRoleId(role.vaiTroId);
    setCheckedPermissions(role.danhSachQuyen || []);
  };

  const handleTogglePermission = (code: string, checked: boolean) => {
    if (!canManageRoles) return;
    setCheckedPermissions((prev) =>
      checked ? Array.from(new Set([...prev, code])) : prev.filter((c) => c !== code)
    );
  };

  const handleSaveRolePermissions = async () => {
    if (!selectedRole || !canManageRoles) return;
    setSavingMatrix(true);
    try {
      const res = await systemApi.capNhatQuyenVaiTro(selectedRole.vaiTroId, {
        danhSachQuyen: checkedPermissions,
      });
      if (res.success) {
        message.success(
          res.message || `Đã lưu ma trận phân quyền cho vai trò ${selectedRole.tenVaiTro}.`
        );
        loadRolesMatrixData();
      } else {
        message.error(res.message || 'Không thể lưu ma trận phân quyền.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi cập nhật phân quyền.');
    } finally {
      setSavingMatrix(false);
    }
  };

  // ============================================================================
  // XỬ LÝ NGHIỆP VỤ TAB 3: NHẬT KÝ HỆ THỐNG
  // ============================================================================
  const distinctActionTypes = useMemo(() => {
    const keys = Object.keys(LoaiThaoTacLabelMap);
    return keys.map((k) => ({
      value: k,
      label: LoaiThaoTacLabelMap[k].label,
    }));
  }, []);

  const handleResetAuditFilters = () => {
    setAuditAccountFilter(undefined);
    setAuditActionFilter(undefined);
    setAuditSourceFilter('');
    setAuditIpFilter('');
    setAuditKeywordFilter('');
    setAuditDateRange(null);
    loadAuditData({
      taiKhoanId: undefined,
      loaiThaoTac: undefined,
      nguonTruyCap: '',
      diaChiIP: '',
      keyword: '',
      dateRange: null,
    });
  };

  // ============================================================================
  // RENDER CÁC TAB CON
  // ============================================================================

  const renderAccountsTab = () => {
    const columns = [
      {
        title: 'ID',
        dataIndex: 'taiKhoanId',
        key: 'taiKhoanId',
        width: 70,
      },
      {
        title: 'Tên đăng nhập',
        dataIndex: 'tenDangNhap',
        key: 'tenDangNhap',
        width: 150,
        render: (uname: string) => (
          <Text strong code style={{ color: '#0f294a', fontSize: 13 }}>
            {uname}
          </Text>
        ),
      },
      {
        title: 'Nhân viên',
        key: 'nhanVien',
        render: (_: any, record: TaiKhoanDto) => (
          <div>
            <Text strong>{record.hoTenNhanVien}</Text>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Mã NV: <Text code>{record.nhanVienId}</Text>
            </div>
          </div>
        ),
      },
      {
        title: 'Vai trò',
        dataIndex: 'tenVaiTro',
        key: 'tenVaiTro',
        width: 210,
        render: (roleName: string) => (
          <Tag color="geekblue" style={{ fontWeight: 600 }}>
            {roleName}
          </Tag>
        ),
      },
      {
        title: 'Trạng thái tài khoản',
        dataIndex: 'trangThaiTaiKhoan',
        key: 'trangThaiTaiKhoan',
        width: 170,
        render: (status: string, record: TaiKhoanDto) => {
          const meta = AccountStatusMetaMap[status] || {
            color: 'default',
            text: status,
          };
          const isTempLocked =
            record.thoiDiemMoKhoaTam && dayjs(record.thoiDiemMoKhoaTam).isAfter(dayjs());
          return (
            <Space direction="vertical" size={2}>
              <Tag color={meta.color} style={{ fontWeight: 600, margin: 0 }}>
                {meta.text}
              </Tag>
              {isTempLocked && (
                <Text type="danger" style={{ fontSize: 11 }}>
                  <ClockCircleOutlined /> Khóa tạm đến{' '}
                  {dayjs(record.thoiDiemMoKhoaTam).format('HH:mm DD/MM')}
                </Text>
              )}
            </Space>
          );
        },
      },
      {
        title: 'Người phê duyệt',
        dataIndex: 'tenNguoiDuyet',
        key: 'tenNguoiDuyet',
        width: 170,
        render: (approver?: string | null, record?: TaiKhoanDto) =>
          approver ? (
            <div>
              <Text>{approver}</Text>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Ngày tạo: {dayjs(record?.ngayTao).format('DD/MM/YYYY')}
              </div>
            </div>
          ) : (
            <Text type="secondary">Chưa phê duyệt</Text>
          ),
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 280,
        render: (_: any, record: TaiKhoanDto) => {
          const isSelf = user?.taiKhoanId === record.taiKhoanId;
          return (
            <Space wrap size={6}>
              {canApproveAccounts && record.trangThaiTaiKhoan === 'ChoDuyet' && (
                <>
                  <Button
                    type="primary"
                    size="small"
                    icon={<CheckCircleOutlined />}
                    style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                    onClick={() => handleApproveAccount(record)}
                  >
                    Phê duyệt
                  </Button>
                  <Button
                    danger
                    size="small"
                    icon={<CloseCircleOutlined />}
                    onClick={() => handleOpenRejectModal(record)}
                  >
                    Từ chối
                  </Button>
                </>
              )}

              {canManageUsers && record.trangThaiTaiKhoan === 'DangHoatDong' && (
                <Tooltip
                  title={
                    isSelf
                      ? 'Không thể tự khóa tài khoản đang đăng nhập'
                      : 'Khóa tài khoản người dùng'
                  }
                >
                  <Button
                    danger
                    size="small"
                    disabled={isSelf}
                    icon={<LockOutlined />}
                    onClick={() => handleOpenLockModal(record, true)}
                  >
                    Khóa
                  </Button>
                </Tooltip>
              )}

              {canManageUsers && record.trangThaiTaiKhoan === 'DangKhoa' && (
                <Button
                  type="primary"
                  ghost
                  size="small"
                  icon={<UnlockOutlined />}
                  style={{ color: '#008080', borderColor: '#008080' }}
                  onClick={() => handleOpenLockModal(record, false)}
                >
                  Mở khóa
                </Button>
              )}

              {canAssignRole && (
                <Button
                  size="small"
                  icon={<SwapOutlined />}
                  onClick={() => handleOpenRoleAssignModal(record)}
                >
                  Đổi vai trò
                </Button>
              )}
            </Space>
          );
        },
      },
    ];

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {/* Thống kê nhanh tài khoản */}
        <Row gutter={[16, 16]}>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Tổng số tài khoản"
                value={accountStats.total}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Đang hoạt động"
                value={accountStats.active}
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Chờ phê duyệt"
                value={accountStats.pending}
                valueStyle={{ color: '#fa8c16', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Đang khóa"
                value={accountStats.locked}
                valueStyle={{ color: '#f5222d', fontWeight: 700 }}
              />
            </Card>
          </Col>
        </Row>

        {/* Bộ lọc và nút Đề xuất cấp tài khoản mới */}
        <Card
          style={{ borderRadius: 10 }}
          title={
            <Space>
              <TeamOutlined style={{ color: '#008080' }} />
              <span>Danh sách Tài khoản Người dùng ({filteredAccounts.length})</span>
            </Space>
          }
          extra={
            <Space wrap>
              <Input
                placeholder="Tìm tên đăng nhập, họ tên, mã NV..."
                prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                allowClear
                style={{ width: 250 }}
              />
              <Select
                placeholder="Tất cả trạng thái"
                value={accountStatusFilter || undefined}
                onChange={(v) => setAccountStatusFilter(v || '')}
                allowClear
                style={{ width: 170 }}
                options={[
                  { value: 'ChoDuyet', label: 'Chờ duyệt' },
                  { value: 'DangHoatDong', label: 'Đang hoạt động' },
                  { value: 'DangKhoa', label: 'Đang khóa' },
                  { value: 'TuChoi', label: 'Từ chối' },
                ]}
              />
              <Button icon={<ReloadOutlined />} onClick={loadAccountsData}>
                Làm mới
              </Button>
              {canManageUsers && (
                <Button
                  type="primary"
                  icon={<UserAddOutlined />}
                  style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  onClick={handleOpenProposeModal}
                >
                  Đề xuất cấp tài khoản
                </Button>
              )}
            </Space>
          }
        >
          <Table
            rowKey="taiKhoanId"
            columns={columns}
            dataSource={filteredAccounts}
            loading={accountsLoading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 980 }}
          />
        </Card>
      </Space>
    );
  };

  const renderRolesMatrixTab = () => {
    const roleColumns = [
      {
        title: 'Mã',
        dataIndex: 'vaiTroId',
        key: 'vaiTroId',
        width: 65,
      },
      {
        title: 'Tên vai trò',
        dataIndex: 'tenVaiTro',
        key: 'tenVaiTro',
        render: (name: string, record: VaiTroDto) => (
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
        title: 'Số quyền',
        key: 'count',
        width: 95,
        align: 'center' as const,
        render: (_: any, record: VaiTroDto) => (
          <Badge
            count={record.danhSachQuyen?.length || 0}
            showZero
            style={{ backgroundColor: '#008080' }}
          />
        ),
      },
      {
        title: 'Chọn',
        key: 'pick',
        width: 110,
        align: 'center' as const,
        render: (_: any, record: VaiTroDto) => {
          const isSelected = record.vaiTroId === selectedRoleId;
          return (
            <Button
              type={isSelected ? 'primary' : 'default'}
              size="small"
              style={
                isSelected
                  ? { backgroundColor: '#008080', borderColor: '#008080' }
                  : undefined
              }
              onClick={() => handleSelectRoleForMatrix(record)}
            >
              {isSelected ? 'Đang chọn' : 'Xem quyền'}
            </Button>
          );
        },
      },
    ];

    return (
      <Row gutter={[20, 20]}>
        <Col xs={24} lg={10}>
          <Card
            title={
              <Space>
                <SafetyCertificateOutlined style={{ color: '#008080' }} />
                <span>Danh mục Vai trò Hệ thống ({roles.length})</span>
              </Space>
            }
            style={{ borderRadius: 10, height: '100%' }}
          >
            <Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 12 }}>
              Chọn một vai trò bên dưới để xem hoặc thiết lập quyền truy cập các chức năng trong hệ thống.
            </Paragraph>
            <Table
              rowKey="vaiTroId"
              columns={roleColumns}
              dataSource={roles}
              loading={rolesLoading}
              pagination={false}
              size="small"
            />
          </Card>
        </Col>

        <Col xs={24} lg={14}>
          <Card
            title={
              <Space>
                <SafetyCertificateOutlined style={{ color: '#008080' }} />
                <span>
                  Ma trận Phân quyền:{' '}
                  <Tag color="geekblue" style={{ fontSize: 14, fontWeight: 600 }}>
                    {selectedRole?.tenVaiTro || '—'}
                  </Tag>
                </span>
              </Space>
            }
            extra={
              canManageRoles ? (
                <Button
                  type="primary"
                  icon={<SaveOutlined />}
                  loading={savingMatrix}
                  style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                  onClick={handleSaveRolePermissions}
                >
                  Lưu Phân quyền
                </Button>
              ) : (
                <Tag color="default">Chế độ Chỉ xem</Tag>
              )
            }
            style={{ borderRadius: 10 }}
          >
            {!canManageRoles && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Bạn đang xem ma trận phân quyền ở chế độ chỉ đọc. Chỉ Quản trị hệ thống mới được phép thay đổi cấu hình quyền của các vai trò."
              />
            )}

            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              {groupedPermissions.map(([groupName, perms]) => (
                <Card
                  key={groupName}
                  size="small"
                  title={
                    <Text strong style={{ color: '#0f294a' }}>
                      {groupName}
                    </Text>
                  }
                  style={{
                    borderRadius: 8,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    {perms.map((perm) => {
                      const isChecked = checkedPermissions.includes(perm.code);
                      const isLastAdminRoleManage =
                        selectedRole?.vaiTroId === 1 && perm.code === MaQuyen.ROLE_MANAGE;
                      const titleVi =
                        PermissionTitleMap[perm.code] || perm.tenHienThi;
                      return (
                        <div
                          key={perm.code}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            background: isChecked ? '#ffffff' : 'transparent',
                            borderRadius: 6,
                            border: isChecked
                              ? '1px solid #99f6e4'
                              : '1px solid transparent',
                          }}
                        >
                          <Checkbox
                            checked={isChecked}
                            disabled={!canManageRoles}
                            onChange={(e) =>
                              handleTogglePermission(perm.code, e.target.checked)
                            }
                          >
                            <Space direction="vertical" size={2}>
                              <Space size={8} wrap>
                                <Text strong style={{ color: '#0f294a', fontSize: 14 }}>
                                  {titleVi}
                                </Text>
                                {isLastAdminRoleManage && (
                                  <Tag color="gold" style={{ fontSize: 11, margin: 0 }}>
                                    Quyền cốt lõi Quản trị
                                  </Tag>
                                )}
                              </Space>
                              <Text style={{ color: '#475569', fontSize: 13 }}>
                                {perm.tenHienThi}
                              </Text>
                            </Space>
                          </Checkbox>
                        </div>
                      );
                    })}
                  </Space>
                </Card>
              ))}
            </Space>
          </Card>
        </Col>
      </Row>
    );
  };

  const renderAuditTrailTab = () => {
    const auditColumns = [
      {
        title: 'Thời điểm',
        dataIndex: 'thoiDiem',
        key: 'thoiDiem',
        width: 155,
        render: (dt: string) => (
          <Text style={{ whiteSpace: 'nowrap', fontSize: 13 }}>
            {dayjs(dt).format('DD/MM/YYYY HH:mm:ss')}
          </Text>
        ),
      },
      {
        title: 'Nguồn truy cập & IP',
        key: 'network',
        width: 195,
        render: (_: any, record: NhatKyDto) => {
          const isInternet = record.nguonTruyCap === 'Internet';
          return (
            <Space direction="vertical" size={2}>
              <Tag
                color={isInternet ? 'warning' : 'success'}
                icon={isInternet ? <GlobalOutlined /> : <WifiOutlined />}
                style={{ fontWeight: 600, margin: 0 }}
              >
                {isInternet ? 'Internet' : 'Mạng LAN'}
              </Tag>
              <Text code style={{ fontSize: 12 }}>
                IP: {record.diaChiIP || '—'}
              </Text>
            </Space>
          );
        },
      },
      {
        title: 'Tài khoản thực hiện',
        key: 'actor',
        width: 175,
        render: (_: any, record: NhatKyDto) =>
          record.tenDangNhap ? (
            <div>
              <Text strong style={{ color: '#0f294a' }}>
                {record.tenDangNhap}
              </Text>
              {record.hoTenNhanVien && (
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {record.hoTenNhanVien}
                </div>
              )}
            </div>
          ) : (
            <Text type="secondary" italic>
              Hệ thống / Ẩn danh
            </Text>
          ),
      },
      {
        title: 'Thao tác',
        dataIndex: 'loaiThaoTac',
        key: 'loaiThaoTac',
        width: 190,
        render: (action: string) => {
          const meta = LoaiThaoTacLabelMap[action];
          return (
            <Tag color={meta?.color || 'blue'} style={{ fontWeight: 600 }}>
              {meta?.label || action}
            </Tag>
          );
        },
      },
      {
        title: 'Đối tượng',
        dataIndex: 'doiTuongTacDong',
        key: 'doiTuongTacDong',
        width: 140,
        render: (target?: string | null) =>
          target ? <Text code>{target}</Text> : <Text type="secondary">—</Text>,
      },
      {
        title: 'Mô tả chi tiết thao tác',
        dataIndex: 'moTaChiTiet',
        key: 'moTaChiTiet',
        render: (desc: string) => (
          <Text style={{ fontSize: 13, color: '#1e293b', wordBreak: 'break-word' }}>
            {desc}
          </Text>
        ),
      },
    ];

    return (
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {/* Khối KPI Tổng quan Nhật ký */}
        <Row gutter={[16, 16]}>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Tổng bản ghi nhật ký"
                value={auditSummary?.tongSoBanGhi || 0}
                valueStyle={{ color: '#0f294a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Thao tác qua Mạng LAN"
                value={auditSummary?.soTruyCapLan || 0}
                prefix={<WifiOutlined />}
                valueStyle={{ color: '#52c41a', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Thao tác qua Internet"
                value={auditSummary?.soTruyCapInternet || 0}
                prefix={<GlobalOutlined />}
                valueStyle={{ color: '#fa8c16', fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" style={{ borderRadius: 8 }}>
              <Statistic
                title="Internet 24h / Sai mật khẩu 24h"
                value={`${auditSummary?.soThaoTacInternet24h || 0} / ${
                  auditSummary?.soDangNhapThatBai24h || 0
                }`}
                prefix={<WarningOutlined />}
                valueStyle={{ color: '#f5222d', fontWeight: 700 }}
              />
            </Card>
          </Col>
        </Row>

        {/* Bộ lọc tra cứu Nhật ký hệ thống */}
        <Card
          title={
            <Space>
              <AuditOutlined style={{ color: '#008080' }} />
              <span>Bộ lọc tra cứu nhật ký hệ thống</span>
            </Space>
          }
          extra={
            <Space wrap>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Nguồn truy cập:
              </Text>
              <Segmented
                value={auditSourceFilter}
                onChange={(val) => {
                  const nextSource = String(val);
                  setAuditSourceFilter(nextSource);
                  loadAuditData({ nguonTruyCap: nextSource });
                }}
                options={[
                  { label: 'Tất cả nguồn', value: '' },
                  {
                    label: (
                      <Space size={4}>
                        <WifiOutlined style={{ color: '#52c41a' }} />
                        <span>Mạng LAN</span>
                      </Space>
                    ),
                    value: 'LAN',
                  },
                  {
                    label: (
                      <Space size={4}>
                        <GlobalOutlined style={{ color: '#fa8c16' }} />
                        <span>Internet</span>
                      </Space>
                    ),
                    value: 'Internet',
                  },
                ]}
              />
              <Button icon={<ReloadOutlined />} onClick={handleResetAuditFilters}>
                Đặt lại
              </Button>
            </Space>
          }
          style={{ borderRadius: 10 }}
        >
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} sm={12} md={5}>
              <Select
                style={{ width: '100%' }}
                placeholder="-- Lọc theo Tài khoản --"
                value={auditAccountFilter}
                onChange={(val) => {
                  setAuditAccountFilter(val);
                  loadAuditData({ taiKhoanId: val });
                }}
                allowClear
                showSearch
                optionFilterProp="label"
                options={accounts.map((a) => ({
                  value: a.taiKhoanId,
                  label: `${a.tenDangNhap} — ${a.hoTenNhanVien}`,
                }))}
              />
            </Col>

            <Col xs={24} sm={12} md={5}>
              <Select
                style={{ width: '100%' }}
                placeholder="-- Lọc theo Thao tác --"
                value={auditActionFilter}
                onChange={(val) => {
                  setAuditActionFilter(val);
                  loadAuditData({ loaiThaoTac: val });
                }}
                allowClear
                showSearch
                optionFilterProp="label"
                options={distinctActionTypes}
              />
            </Col>

            <Col xs={24} sm={12} md={6}>
              <RangePicker
                style={{ width: '100%' }}
                format="DD/MM/YYYY"
                placeholder={['Từ ngày', 'Đến ngày']}
                value={auditDateRange}
                onChange={(dates) => {
                  setAuditDateRange(dates);
                  loadAuditData({ dateRange: dates });
                }}
              />
            </Col>

            <Col xs={24} sm={12} md={3}>
              <Input
                placeholder="Địa chỉ IP (VD: 192.168...)"
                value={auditIpFilter}
                onChange={(e) => setAuditIpFilter(e.target.value)}
                onPressEnter={() => loadAuditData()}
                allowClear
              />
            </Col>

            <Col xs={24} sm={18} md={3}>
              <Input
                placeholder="Từ khóa đối tượng / mô tả..."
                value={auditKeywordFilter}
                onChange={(e) => setAuditKeywordFilter(e.target.value)}
                onPressEnter={() => loadAuditData()}
                allowClear
              />
            </Col>

            <Col xs={24} sm={6} md={2}>
              <Button
                type="primary"
                icon={<SearchOutlined />}
                block
                style={{ backgroundColor: '#008080', borderColor: '#008080' }}
                onClick={() => loadAuditData()}
              >
                Lọc
              </Button>
            </Col>
          </Row>
        </Card>

        {/* Bảng kết quả Nhật ký hệ thống */}
        <Card style={{ borderRadius: 10 }} styles={{ body: { padding: '16px 24px' } }}>
          <Table
            rowKey="nhatKyId"
            columns={auditColumns}
            dataSource={auditLogs}
            loading={auditLoading}
            pagination={{ pageSize: 15, showSizeChanger: true }}
            scroll={{ x: 980 }}
          />
        </Card>
      </Space>
    );
  };

  const tabItems = [
    ...(canViewAccountsTab
      ? [
          {
            key: 'accounts',
            label: (
              <span>
                <TeamOutlined /> Quản lý người dùng & tài khoản
              </span>
            ),
            children: renderAccountsTab(),
          },
        ]
      : []),
    ...(canViewRolesTab
      ? [
          {
            key: 'roles',
            label: (
              <span>
                <SafetyCertificateOutlined /> Vai trò & Phân quyền
              </span>
            ),
            children: renderRolesMatrixTab(),
          },
        ]
      : []),
    ...(canViewAuditTab
      ? [
          {
            key: 'audit',
            label: (
              <span>
                <AuditOutlined /> Nhật ký hệ thống
              </span>
            ),
            children: renderAuditTrailTab(),
          },
        ]
      : []),
    ...(canViewTemplatesTab
      ? [
          {
            key: 'templates',
            label: (
              <span>
                <FileTextOutlined /> Thư viện biểu mẫu
              </span>
            ),
            children: <TemplatesTableSection />,
          },
        ]
      : []),
  ];

  useEffect(() => {
    if (tabItems.length > 0 && !tabItems.some((t) => t.key === activeTab)) {
      setActiveTab(tabItems[0].key);
    }
  }, [
    canViewAccountsTab,
    canViewRolesTab,
    canViewAuditTab,
    canViewTemplatesTab,
    activeTab,
  ]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <Title level={3} style={{ margin: 0, color: '#0f294a' }}>
          Quản trị hệ thống
        </Title>
        <Paragraph type="secondary" style={{ margin: '4px 0 0 0' }}>
          {isApprovalOnlyUser
            ? 'Xem trạng thái tài khoản toàn xưởng và phê duyệt hoặc từ chối kích hoạt các đề xuất cấp tài khoản mới.'
            : 'Đề xuất cấp tài khoản, khóa/mở khóa, thiết lập vai trò phân quyền và tra cứu nhật ký hoạt động hệ thống.'}
        </Paragraph>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key)}
        items={tabItems}
        size="large"
      />

      {/* MODAL 1: ĐỀ XUẤT CẤP TÀI KHOẢN MỚI */}
      <Modal
        title="Đề xuất Cấp Tài khoản Mới"
        open={proposeModalOpen}
        onCancel={() => setProposeModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        {eligibleEmployees.length === 0 ? (
          <Alert
            type="warning"
            showIcon
            message="Tất cả nhân viên đang làm việc trong nhà máy đều đã được cấp tài khoản hoặc đang có đề xuất chờ duyệt."
          />
        ) : (
          <Form form={proposeForm} layout="vertical" onFinish={handleProposeAccount}>
            <Form.Item
              name="nhanVienId"
              label="Nhân viên"
              rules={[{ required: true, message: 'Vui lòng chọn nhân viên!' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="-- Chọn nhân viên --"
                options={eligibleEmployees.map((e) => ({
                  value: e.nhanVienId,
                  label: `${e.nhanVienId} — ${e.hoTen} (${e.chucVu} - ${e.tenDonVi})`,
                }))}
              />
            </Form.Item>

            <Form.Item
              name="tenDangNhap"
              label="Tên đăng nhập"
              rules={[
                { required: true, message: 'Vui lòng nhập tên đăng nhập!' },
                { min: 3, message: 'Tên đăng nhập tối thiểu 3 ký tự!' },
              ]}
            >
              <Input placeholder="Ví dụ: ktv.minh hoặc op.nam" autoComplete="off" />
            </Form.Item>

            <Form.Item
              name="matKhauKhoiTao"
              label="Mật khẩu khởi tạo"
              rules={[
                { required: true, message: 'Vui lòng nhập mật khẩu khởi tạo!' },
                { min: 6, message: 'Mật khẩu phải có ít nhất 6 ký tự!' },
              ]}
            >
              <Input.Password
                placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
                autoComplete="new-password"
              />
            </Form.Item>

            <Form.Item
              name="vaiTroId"
              label="Vai trò"
              rules={[{ required: true, message: 'Vui lòng chọn vai trò!' }]}
            >
              <Select
                placeholder="-- Chọn vai trò --"
                options={roles.map((r) => ({
                  value: r.vaiTroId,
                  label: `${r.tenVaiTro}`,
                }))}
              />
            </Form.Item>

            <Divider style={{ margin: '12px 0' }} />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={() => setProposeModalOpen(false)}>Hủy</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={proposeSubmitting}
                icon={<UserAddOutlined />}
                style={{ backgroundColor: '#008080', borderColor: '#008080' }}
              >
                Gửi đề xuất
              </Button>
            </div>
          </Form>
        )}
      </Modal>

      {/* MODAL 2: TỪ CHỐI ĐỀ XUẤT CẤP TÀI KHOẢN */}
      <Modal
        title={`Từ chối Đề xuất Tài khoản — ${rejectTarget?.tenDangNhap || ''}`}
        open={rejectModalOpen}
        onCancel={() => setRejectModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={rejectForm} layout="vertical" onFinish={handleRejectAccount}>
          <Form.Item
            name="ghiChu"
            label="Lý do từ chối phê duyệt"
            rules={[{ required: true, message: 'Bắt buộc nhập lý do từ chối!' }]}
          >
            <Input.TextArea
              rows={3}
              placeholder="Nhập lý do từ chối đề xuất cấp tài khoản..."
            />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setRejectModalOpen(false)}>Hủy</Button>
            <Button
              danger
              type="primary"
              htmlType="submit"
              loading={rejectSubmitting}
              icon={<CloseCircleOutlined />}
            >
              Xác nhận Từ chối
            </Button>
          </div>
        </Form>
      </Modal>

      {/* MODAL 3: KHÓA / MỞ KHÓA TÀI KHOẢN */}
      <Modal
        title={
          lockTarget?.khoa
            ? `Khóa Tài khoản — ${lockTarget?.account.tenDangNhap}`
            : `Mở khóa Tài khoản — ${lockTarget?.account.tenDangNhap}`
        }
        open={lockModalOpen}
        onCancel={() => setLockModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={lockForm} layout="vertical" onFinish={handleLockUnlockAccount}>
          <Form.Item
            name="lyDo"
            label={lockTarget?.khoa ? 'Lý do khóa tài khoản' : 'Ghi chú mở khóa'}
          >
            <Input
              placeholder={
                lockTarget?.khoa
                  ? 'Ví dụ: Nhân sự luân chuyển / Vi phạm quy định bảo mật...'
                  : 'Ví dụ: Đã xác minh thông tin nhân sự...'
              }
            />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setLockModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              danger={lockTarget?.khoa}
              htmlType="submit"
              loading={lockSubmitting}
              icon={lockTarget?.khoa ? <LockOutlined /> : <UnlockOutlined />}
              style={
                !lockTarget?.khoa
                  ? { backgroundColor: '#008080', borderColor: '#008080' }
                  : undefined
              }
            >
              {lockTarget?.khoa ? 'Xác nhận Khóa' : 'Xác nhận Mở khóa'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* MODAL 4: ĐỔI VAI TRÒ TÀI KHOẢN */}
      <Modal
        title={`Đổi Vai trò — ${roleAssignTarget?.tenDangNhap || ''}`}
        open={roleAssignModalOpen}
        onCancel={() => setRoleAssignModalOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={roleAssignForm} layout="vertical" onFinish={handleAssignRole}>
          <Form.Item
            name="vaiTroId"
            label={`Vai trò của nhân viên ${roleAssignTarget?.hoTenNhanVien || ''}`}
            rules={[{ required: true, message: 'Vui lòng chọn vai trò!' }]}
          >
            <Select
              options={roles.map((r) => ({
                value: r.vaiTroId,
                label: `${r.tenVaiTro}`,
              }))}
            />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setRoleAssignModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={roleAssignSubmitting}
              icon={<SwapOutlined />}
              style={{ backgroundColor: '#008080', borderColor: '#008080' }}
            >
              Lưu Vai trò
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
