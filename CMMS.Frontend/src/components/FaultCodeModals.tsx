import React, { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Col,
  Descriptions,
  Divider,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import { CheckCircleOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { knowledgeApi } from '../api/knowledgeApi';
import { MucUuTienDto, NhomThietBiDto } from '../types/catalog';
import {
  FaultCodeDetailDto,
  FaultCodeProposeReq,
  NguonGocMaLoiLabelMap,
  PhanHeKyThuatLabelMap,
  TrangThaiDuyetMaLoiMetaMap,
} from '../types/knowledge';

const { Text } = Typography;

export type FaultCodeModalMode = 'create_approved' | 'propose' | 'edit_approve';

interface FaultCodeFormValues extends FaultCodeProposeReq {
  ghiChuDuyet?: string | null;
}

interface FaultCodeFormModalProps {
  open: boolean;
  mode: FaultCodeModalMode;
  initialFault?: FaultCodeDetailDto | null;
  nhomThietBis: NhomThietBiDto[];
  slas: MucUuTienDto[];
  onCancel: () => void;
  onSaved: (saved: FaultCodeDetailDto) => void | Promise<void>;
}

export const FaultCodeFormModal: React.FC<FaultCodeFormModalProps> = ({
  open,
  mode,
  initialFault,
  nhomThietBis,
  slas,
  onCancel,
  onSaved,
}) => {
  const [form] = Form.useForm<FaultCodeFormValues>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (mode === 'edit_approve' && initialFault) {
      form.setFieldsValue({
        maLoiId: initialFault.maLoiId,
        tenLoaiSuCo: initialFault.tenLoaiSuCo,
        moTaDauHieu: initialFault.moTaDauHieu,
        nhomThietBiId: initialFault.nhomThietBiId || undefined,
        phanHeKyThuat: initialFault.phanHeKyThuat || 'CoKhi',
        nguonGocMaLoi: initialFault.nguonGocMaLoi || 'ManualNSX',
        mucUuTienMacDinhId: initialFault.mucUuTienMacDinhId || undefined,
        huongDanXuLyNhanh: initialFault.huongDanXuLyNhanh || '',
        bienPhapPhongNguaChuan: initialFault.bienPhapPhongNguaChuan || '',
        ghiChuDuyet: '',
      });
    } else {
      form.setFieldsValue({
        phanHeKyThuat: 'CoKhi',
        nguonGocMaLoi: mode === 'create_approved' ? 'ManualNSX' : 'ThucTeXuong',
      });
    }
  }, [open, mode, initialFault, form]);

  const handleFinish = async (values: FaultCodeFormValues) => {
    setSubmitting(true);
    try {
      if (mode === 'edit_approve') {
        if (!initialFault) return;
        const res = await knowledgeApi.reviewFaultCode(initialFault.maLoiId, {
          pheDuyet: true,
          tenLoaiSuCo: values.tenLoaiSuCo.trim(),
          moTaDauHieu: values.moTaDauHieu.trim(),
          nhomThietBiId: values.nhomThietBiId || '',
          phanHeKyThuat: values.phanHeKyThuat,
          nguonGocMaLoi: values.nguonGocMaLoi,
          mucUuTienMacDinhId: values.mucUuTienMacDinhId ?? 0,
          huongDanXuLyNhanh: values.huongDanXuLyNhanh?.trim() ?? '',
          bienPhapPhongNguaChuan: values.bienPhapPhongNguaChuan?.trim() ?? '',
          ghiChuDuyet: values.ghiChuDuyet?.trim() || undefined,
        });
        if (res.success && res.data) {
          message.success(res.message || `Đã cập nhật chuẩn hóa mã lỗi ${res.data.maLoiId}.`);
          await onSaved(res.data);
          onCancel();
        } else {
          message.error(res.message || 'Không thể lưu chuẩn hóa mã lỗi.');
        }
        return;
      }

      const payload: FaultCodeProposeReq = {
        maLoiId: values.maLoiId?.trim() ? values.maLoiId.trim().toUpperCase() : undefined,
        tenLoaiSuCo: values.tenLoaiSuCo.trim(),
        moTaDauHieu: values.moTaDauHieu.trim(),
        nhomThietBiId: values.nhomThietBiId || undefined,
        phanHeKyThuat: values.phanHeKyThuat,
        nguonGocMaLoi: values.nguonGocMaLoi,
        mucUuTienMacDinhId: values.mucUuTienMacDinhId || undefined,
        huongDanXuLyNhanh: values.huongDanXuLyNhanh?.trim() || undefined,
        bienPhapPhongNguaChuan: values.bienPhapPhongNguaChuan?.trim() || undefined,
      };

      const res =
        mode === 'create_approved'
          ? await knowledgeApi.createApprovedFaultCode(payload)
          : await knowledgeApi.proposeFaultCode(payload);

      if (res.success && res.data) {
        message.success(
          res.message ||
            (mode === 'create_approved'
              ? `Đã thêm và áp dụng mã lỗi ${res.data.maLoiId}.`
              : `Đã gửi đề xuất mã lỗi ${res.data.maLoiId} (Chờ phê duyệt).`)
        );
        await onSaved(res.data);
        onCancel();
      } else {
        message.error(res.message || 'Không thể lưu mã lỗi.');
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xử lý mã lỗi.');
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'edit_approve'
      ? initialFault?.trangThaiDuyet === 'ChoDuyet'
        ? `Phê duyệt & Chuẩn hóa Mã lỗi — ${initialFault.maLoiId}`
        : initialFault?.trangThaiDuyet === 'NgungApDung'
          ? `Khôi phục & Chuẩn hóa Mã lỗi — ${initialFault.maLoiId}`
          : `Cập nhật Mã lỗi Chuẩn hóa — ${initialFault?.maLoiId || ''}`
      : mode === 'create_approved'
        ? 'Thêm Mã lỗi Sự cố Chuẩn hóa'
        : 'Đề xuất Bổ sung Mã lỗi Mới từ Hiện trường';

  const submitLabel =
    mode === 'edit_approve'
      ? initialFault?.trangThaiDuyet === 'ChoDuyet'
        ? 'Phê duyệt & Áp dụng chính thức'
        : initialFault?.trangThaiDuyet === 'NgungApDung'
          ? 'Khôi phục áp dụng & Lưu'
          : 'Lưu chuẩn hóa'
      : mode === 'create_approved'
        ? 'Thêm & Áp dụng chính thức'
        : 'Gửi đề xuất mã lỗi';

  return (
    <Modal
      title={title}
      open={open}
      onCancel={onCancel}
      footer={null}
      width={680}
      destroyOnClose
    >
      {mode === 'create_approved' && (
        <Alert
          type="success"
          showIcon
          icon={<SafetyCertificateOutlined />}
          style={{ marginBottom: 14 }}
          message="Mã lỗi mới sẽ được áp dụng chính thức ngay (DaDuyet)"
          description="Lưu đầy đủ phân hệ kỹ thuật, nguồn chuẩn hóa, SLA mặc định, SOP xử lý nhanh và tự động ghi Nhật ký hệ thống."
        />
      )}
      {mode === 'propose' && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message="Mã lỗi mới đề xuất sẽ ở trạng thái 'Chờ phê duyệt' (ChoDuyet)"
          description="Sau khi Trưởng bộ phận bảo trì rà soát và phê duyệt chuẩn hóa (DaDuyet), mã lỗi mới được chọn chính thức vào Báo cáo sự cố."
        />
      )}

      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <Row gutter={12}>
          <Col xs={24} sm={10}>
            <Form.Item
              name="maLoiId"
              label={mode === 'edit_approve' ? 'Mã lỗi chuẩn hóa' : 'Mã lỗi (Tùy chọn)'}
              extra={
                mode === 'edit_approve'
                  ? undefined
                  : 'Để trống để tự sinh theo tên sự cố (tối đa 20 ký tự).'
              }
              rules={[{ max: 20, message: 'Mã lỗi tối đa 20 ký tự!' }]}
            >
              <Input
                maxLength={20}
                disabled={mode === 'edit_approve'}
                placeholder="VD: LOI-QUA-NHIET"
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={14}>
            <Form.Item
              name="tenLoaiSuCo"
              label="Tên loại sự cố chuẩn hóa"
              rules={[
                { required: true, message: 'Vui lòng nhập tên loại sự cố!' },
                { max: 100, message: 'Tên loại sự cố tối đa 100 ký tự!' },
              ]}
            >
              <Input maxLength={100} placeholder="VD: Quá nhiệt động cơ & trục chính" />
            </Form.Item>
          </Col>
        </Row>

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
            <Form.Item
              name="phanHeKyThuat"
              label="Phân hệ kỹ thuật"
              rules={[{ required: true, message: 'Chọn phân hệ kỹ thuật!' }]}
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
              label="Nguồn chuẩn hóa"
              rules={[{ required: true, message: 'Chọn nguồn tham chiếu!' }]}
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

        <Form.Item name="mucUuTienMacDinhId" label="Mức độ ưu tiên SLA gợi ý">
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
          label="Dấu hiệu nhận biết tại hiện trường"
          rules={[
            { required: true, message: 'Vui lòng mô tả dấu hiệu nhận biết!' },
            { max: 255, message: 'Mô tả dấu hiệu tối đa 255 ký tự!' },
          ]}
        >
          <Input.TextArea
            rows={2}
            maxLength={255}
            placeholder="Mô tả âm thanh, rung động, mã cảnh báo PLC hoặc triệu chứng quan sát được..."
          />
        </Form.Item>

        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item name="huongDanXuLyNhanh" label="Hướng dẫn kiểm tra & xử lý nhanh (SOP)">
              <Input.TextArea rows={2} placeholder="Các bước xử lý an toàn ban đầu..." />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="bienPhapPhongNguaChuan" label="Biện pháp phòng ngừa chuẩn">
              <Input.TextArea rows={2} placeholder="Chu kỳ vệ sinh, căn chỉnh định kỳ..." />
            </Form.Item>
          </Col>
        </Row>

        {mode === 'edit_approve' && (
          <Form.Item
            name="ghiChuDuyet"
            label="Ghi chú chuẩn hóa / phê duyệt (ghi vào Nhật ký hệ thống)"
          >
            <Input placeholder="VD: Đã đối chiếu tài liệu OEM và chuẩn hóa quy trình xử lý..." />
          </Form.Item>
        )}

        <Divider style={{ margin: '12px 0' }} />
        <div style={{ textAlign: 'right' }}>
          <Space>
            <Button onClick={onCancel}>Đóng</Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={mode === 'edit_approve' ? <CheckCircleOutlined /> : undefined}
              loading={submitting}
              style={{
                backgroundColor: mode === 'edit_approve' && initialFault?.trangThaiDuyet === 'ChoDuyet'
                  ? '#16a34a'
                  : '#008080',
                borderColor: mode === 'edit_approve' && initialFault?.trangThaiDuyet === 'ChoDuyet'
                  ? '#16a34a'
                  : '#008080',
              }}
            >
              {submitLabel}
            </Button>
          </Space>
        </div>
      </Form>
    </Modal>
  );
};

interface FaultCodeDetailModalProps {
  fault: FaultCodeDetailDto | null;
  onClose: () => void;
}

export const FaultCodeDetailModal: React.FC<FaultCodeDetailModalProps> = ({
  fault,
  onClose,
}) => (
  <Modal
    title={`Thông tin Chi tiết Mã lỗi — ${fault?.maLoiId || ''}`}
    open={Boolean(fault)}
    onCancel={onClose}
    width={680}
    footer={[
      <Button key="close" onClick={onClose}>
        Đóng
      </Button>,
    ]}
  >
    {fault && (
      <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
        <Descriptions.Item label="Mã lỗi">{fault.maLoiId}</Descriptions.Item>
        <Descriptions.Item label="Trạng thái duyệt">
          <Tag color={TrangThaiDuyetMaLoiMetaMap[fault.trangThaiDuyet]?.color}>
            {TrangThaiDuyetMaLoiMetaMap[fault.trangThaiDuyet]?.text || fault.trangThaiDuyet}
          </Tag>
        </Descriptions.Item>
        <Descriptions.Item label="Tên loại sự cố" span={2}>
          <Text strong>{fault.tenLoaiSuCo}</Text>
        </Descriptions.Item>
        <Descriptions.Item label="Nhóm thiết bị">
          {fault.tenNhomThietBi || 'Áp dụng chung toàn nhà máy'}
        </Descriptions.Item>
        <Descriptions.Item label="Phân hệ kỹ thuật">
          {PhanHeKyThuatLabelMap[fault.phanHeKyThuat]?.label || fault.phanHeKyThuat}
        </Descriptions.Item>
        <Descriptions.Item label="Nguồn gốc mã lỗi">
          {NguonGocMaLoiLabelMap[fault.nguonGocMaLoi]?.label || fault.nguonGocMaLoi}
        </Descriptions.Item>
        <Descriptions.Item label="Mức ưu tiên gợi ý">
          {fault.tenMucUuTienMacDinh || 'Không mặc định'}
        </Descriptions.Item>
        <Descriptions.Item label="Người đề xuất">
          {fault.tenNguoiDeXuat || fault.nguoiDeXuatId || '—'}
        </Descriptions.Item>
        <Descriptions.Item label="Người phê duyệt / Cập nhật">
          {fault.tenNguoiDuyet || fault.nguoiDuyetId || '—'}
          {fault.ngayCapNhat ? ` (${dayjs(fault.ngayCapNhat).format('DD/MM/YYYY HH:mm')})` : ''}
        </Descriptions.Item>
        <Descriptions.Item label="Mô tả dấu hiệu nhận biết" span={2}>
          {fault.moTaDauHieu}
        </Descriptions.Item>
        <Descriptions.Item label="Hướng dẫn xử lý nhanh (SOP)" span={2}>
          {fault.huongDanXuLyNhanh || 'Chưa cập nhật'}
        </Descriptions.Item>
        <Descriptions.Item label="Biện pháp phòng ngừa chuẩn" span={2}>
          {fault.bienPhapPhongNguaChuan || 'Chưa cập nhật'}
        </Descriptions.Item>
      </Descriptions>
    )}
  </Modal>
);
