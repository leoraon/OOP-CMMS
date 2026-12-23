using CMMS.Backend.Entities;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Domain.States.LenhBaoTri;

/// <summary>
/// GoF Behavioral Pattern — State:
/// Định nghĩa hợp đồng chuyển trạng thái và các phép toán hợp lệ theo từng trạng thái của <see cref="LENH_BAO_TRI"/>.
/// </summary>
public interface ILenhBaoTriState
{
    string StateCode { get; }
    void EnsureCanReschedule(LENH_BAO_TRI wo);
    void EnsureCanAssignTechnician(LENH_BAO_TRI wo);
    void EnsureCanStart(LENH_BAO_TRI wo);
    void EnsureCanPause(LENH_BAO_TRI wo);
    void EnsureCanComplete(LENH_BAO_TRI wo);
    void EnsureCanRecordExecutionData(LENH_BAO_TRI wo);
    void EnsureCanAcceptHandover(LENH_BAO_TRI wo);
    void EnsureCanClose(LENH_BAO_TRI wo);
    void EnsureCanCancel(LENH_BAO_TRI wo);
}

public abstract class WorkOrderStateBase(string stateCode) : ILenhBaoTriState
{
    public string StateCode { get; } = stateCode;

    protected InvalidStateTransitionException Deny(LENH_BAO_TRI wo, string action)
        => new($"Lệnh '{wo.LenhBaoTriId}' đang ở trạng thái '{StateCode}', không thể thực hiện '{action}'.");

    public virtual void EnsureCanReschedule(LENH_BAO_TRI wo) => throw Deny(wo, "điều chỉnh lịch");
    public virtual void EnsureCanAssignTechnician(LENH_BAO_TRI wo) => throw Deny(wo, "phân công KTV");
    public virtual void EnsureCanStart(LENH_BAO_TRI wo) => throw Deny(wo, "bắt đầu/tiếp tục");
    public virtual void EnsureCanPause(LENH_BAO_TRI wo) => throw Deny(wo, "tạm dừng");
    public virtual void EnsureCanComplete(LENH_BAO_TRI wo) => throw Deny(wo, "hoàn thành công việc");
    public virtual void EnsureCanRecordExecutionData(LENH_BAO_TRI wo) => throw Deny(wo, "ghi nhận checklist/báo cáo sự cố");
    public virtual void EnsureCanAcceptHandover(LENH_BAO_TRI wo) => throw Deny(wo, "nghiệm thu bàn giao");
    public virtual void EnsureCanClose(LENH_BAO_TRI wo) => throw Deny(wo, "duyệt đóng lệnh");
    public virtual void EnsureCanCancel(LENH_BAO_TRI wo) => throw Deny(wo, "hủy lệnh");
}

public sealed class MoiTaoState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.MoiTao)
{
    public override void EnsureCanReschedule(LENH_BAO_TRI wo) { }
    public override void EnsureCanAssignTechnician(LENH_BAO_TRI wo) { }
    public override void EnsureCanCancel(LENH_BAO_TRI wo) { }
}

public sealed class DaPhanCongState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.DaPhanCong)
{
    public override void EnsureCanReschedule(LENH_BAO_TRI wo) { }
    public override void EnsureCanAssignTechnician(LENH_BAO_TRI wo) { }
    public override void EnsureCanStart(LENH_BAO_TRI wo) { }
    public override void EnsureCanCancel(LENH_BAO_TRI wo) { }
}

public sealed class DangThucHienState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.DangThucHien)
{
    public override void EnsureCanReschedule(LENH_BAO_TRI wo) { }
    public override void EnsureCanAssignTechnician(LENH_BAO_TRI wo) { }
    public override void EnsureCanStart(LENH_BAO_TRI wo) { } // Idempotent cho KTV thứ 2 vào ca
    public override void EnsureCanPause(LENH_BAO_TRI wo) { }
    public override void EnsureCanComplete(LENH_BAO_TRI wo) { }
    public override void EnsureCanRecordExecutionData(LENH_BAO_TRI wo) { }
    public override void EnsureCanCancel(LENH_BAO_TRI wo) { }
}

public sealed class TamDungState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.TamDung)
{
    public override void EnsureCanReschedule(LENH_BAO_TRI wo) { }
    public override void EnsureCanAssignTechnician(LENH_BAO_TRI wo) { }
    public override void EnsureCanStart(LENH_BAO_TRI wo) { }
    public override void EnsureCanComplete(LENH_BAO_TRI wo) { }
    public override void EnsureCanCancel(LENH_BAO_TRI wo) { }
}

public sealed class DaHoanThanhState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.DaHoanThanh)
{
    public override void EnsureCanRecordExecutionData(LENH_BAO_TRI wo) { }
    public override void EnsureCanAcceptHandover(LENH_BAO_TRI wo) { }
    public override void EnsureCanCancel(LENH_BAO_TRI wo) { }
}

public sealed class DaNghiemThuState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.DaNghiemThu)
{
    public override void EnsureCanClose(LENH_BAO_TRI wo) { }
}

public sealed class DaDongState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.DaDong);

public sealed class DaHuyState() : WorkOrderStateBase(CmmsConstants.TrangThaiLenh.DaHuy);

public interface IWorkOrderStateRegistry
{
    ILenhBaoTriState Resolve(string status);
}

/// <summary>
/// Registry ánh xạ trạng thái chuỗi trong CSDL sang đối tượng Concrete State tương ứng.
/// </summary>
public sealed class WorkOrderStateRegistry : IWorkOrderStateRegistry
{
    private readonly IReadOnlyDictionary<string, ILenhBaoTriState> _states =
        new Dictionary<string, ILenhBaoTriState>(StringComparer.Ordinal)
        {
            [CmmsConstants.TrangThaiLenh.MoiTao] = new MoiTaoState(),
            [CmmsConstants.TrangThaiLenh.DaPhanCong] = new DaPhanCongState(),
            [CmmsConstants.TrangThaiLenh.DangThucHien] = new DangThucHienState(),
            [CmmsConstants.TrangThaiLenh.TamDung] = new TamDungState(),
            [CmmsConstants.TrangThaiLenh.DaHoanThanh] = new DaHoanThanhState(),
            [CmmsConstants.TrangThaiLenh.DaNghiemThu] = new DaNghiemThuState(),
            [CmmsConstants.TrangThaiLenh.DaDong] = new DaDongState(),
            [CmmsConstants.TrangThaiLenh.DaHuy] = new DaHuyState(),
        };

    public ILenhBaoTriState Resolve(string status)
    {
        if (string.IsNullOrWhiteSpace(status) || !_states.TryGetValue(status, out var state))
            throw new InvalidStateTransitionException($"Trạng thái lệnh '{status}' không tồn tại trong máy trạng thái.");

        return state;
    }
}
