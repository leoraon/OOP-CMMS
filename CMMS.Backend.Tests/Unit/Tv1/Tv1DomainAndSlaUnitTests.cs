using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Backend.Tests.Unit.Tv2;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using CMMS.Shared.Policies;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.FileProviders;
using Xunit;

namespace CMMS.Backend.Tests.Unit.Tv1;

public sealed class Tv1DomainAndSlaUnitTests
{
    private sealed class DummyWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "CMMS.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public string EnvironmentName { get; set; } = "Testing";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    // 1. CriticalMachineStopSlaPolicy: CanHandle (MayDangDung = true/false) & boundary cases (base < 15, base = 30, base = 60)
    [Theory]
    [InlineData(false, 60, false)]
    [InlineData(true, 60, true)]
    public void CriticalMachineStopSlaPolicy_CanHandle_MatchesMachineStopFlag(
        bool mayDangDung, int baseMinutes, bool expectedCanHandle)
    {
        var policy = new CriticalMachineStopSlaPolicy();
        var ctx = new IncidentSlaContext(1, baseMinutes, mayDangDung, "NHOM-CNC", new DateTime(2026, 6, 1, 8, 0, 0));

        Assert.Equal(expectedCanHandle, policy.CanHandle(ctx));
    }

    [Theory]
    [InlineData(10, 10)] // Ca biên base < 15: không được đẩy lên 15 phút
    [InlineData(14, 14)] // Ca biên base < 15: giữ nguyên base
    [InlineData(15, 15)] // Ca biên base == 15: giữ nguyên 15 phút
    [InlineData(20, 15)] // 50% = 10 -> nâng tối thiểu 15 nhưng không vượt base (20)
    [InlineData(30, 15)] // Ca biên base = 30 -> 50% = 15 phút
    [InlineData(60, 30)] // Ca biên base = 60 -> 50% = 30 phút
    public void CriticalMachineStopSlaPolicy_CalculateResponseDeadline_HandlesBoundariesCorrectly(
        int baseMinutes, int expectedMinutes)
    {
        var policy = new CriticalMachineStopSlaPolicy();
        var submittedAt = new DateTime(2026, 6, 1, 8, 0, 0);
        var ctx = new IncidentSlaContext(1, baseMinutes, true, "NHOM-CNC", submittedAt);

        var deadline = policy.CalculateResponseDeadline(ctx);

        Assert.Equal(submittedAt.AddMinutes(expectedMinutes), deadline);
    }

    // 2. PHU_TUNG invariants: ValidateInvariants, AdjustStock, Consume never allow negative available stock or over-release
    [Fact]
    public void PhuTung_Create_BlocksReservedExceedingStock()
    {
        Assert.Throws<BusinessRuleException>(() =>
            PHU_TUNG.Create(
                "PT-TEST-01", "Vòng bi 6205", CmmsConstants.LoaiPhuTung.CoKhi,
                "25x52x15", "Cái", soLuongTonHienCo: 5, mucTonToiThieu: 2,
                soLuongDangDuTru: 6));
    }

    [Fact]
    public void PhuTung_AdjustStock_BlocksReducingBelowReservedQuantity()
    {
        var part = PHU_TUNG.Create(
            "PT-TEST-02", "Dây đai thang", CmmsConstants.LoaiPhuTung.CoKhi,
            "B-65", "Sợi", soLuongTonHienCo: 10, mucTonToiThieu: 2);
        part.Reserve(8);

        // Giảm 5 -> tồn còn 5 < đang giữ chỗ 8 -> phải chặn để TonKhoKhaDung không âm
        Assert.Throws<BusinessRuleException>(() => part.AdjustStock(-5));
        Assert.Equal(10, part.SoLuongTonHienCo);
        Assert.Equal(2, part.TonKhoKhaDung);

        // Giảm 2 -> tồn còn 8 == đang giữ chỗ 8 -> hợp lệ (khả dụng = 0)
        part.AdjustStock(-2);
        Assert.Equal(8, part.SoLuongTonHienCo);
        Assert.Equal(0, part.TonKhoKhaDung);
    }

    [Fact]
    public void PhuTung_Consume_BlocksOverReleaseAndNegativeAvailableStock()
    {
        var part = PHU_TUNG.Create(
            "PT-TEST-03", "Phớt chắn dầu", CmmsConstants.LoaiPhuTung.CoKhi,
            "TC 30x50x8", "Cái", soLuongTonHienCo: 10, mucTonToiThieu: 2);
        part.Reserve(6);

        // Giải phóng quá số đang giữ chỗ (7 > 6) -> phải ném BusinessRuleException thay vì âm thầm ép về 0
        Assert.Throws<BusinessRuleException>(() => part.Consume(actualUsed: 4, reservedToRelease: 7));
        Assert.Equal(10, part.SoLuongTonHienCo);
        Assert.Equal(6, part.SoLuongDangDuTru);

        // Xuất dùng 8 nhưng chỉ giải phóng 2 -> tồn còn 2 < giữ chỗ còn lại 4 -> phải chặn
        Assert.Throws<BusinessRuleException>(() => part.Consume(actualUsed: 8, reservedToRelease: 2));
        Assert.Equal(10, part.SoLuongTonHienCo);
        Assert.Equal(6, part.SoLuongDangDuTru);

        // Xuất dùng hợp lệ: thực dùng 4, giải phóng 4 -> tồn còn 6, giữ chỗ còn 2, khả dụng 4
        part.Consume(actualUsed: 4, reservedToRelease: 4);
        Assert.Equal(6, part.SoLuongTonHienCo);
        Assert.Equal(2, part.SoLuongDangDuTru);
        Assert.Equal(4, part.TonKhoKhaDung);
    }

    // 3. YeuCauService DI order independence: StandardSlaPolicy registered BEFORE CriticalMachineStopSlaPolicy
    [Fact]
    public async Task YeuCauService_UsesStandardSlaPolicyAsFinalFallback_RegardlessOfDiOrder()
    {
        using var handle = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 1, 8, 0, 0);
        var files = new FileStorageHelper(new DummyWebHostEnvironment());

        // Cố tình đặt StandardSlaPolicy ĐỨNG TRƯỚC CriticalMachineStopSlaPolicy
        var svc = new YeuCauService(
            handle.Db,
            files,
            new FixedTimeProvider(now),
            [new StandardSlaPolicy(), new CriticalMachineStopSlaPolicy()]);

        // Mức ưu tiên 2 (Cao) trong seed có ThoiHanPhanHoiPhut = 120 phút
        var stopRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Trục chính dừng khẩn cấp do quá tải",
            MayDangDung = true,
            MucUuTienDeXuatId = 2
        }, "NV013");

        Assert.True(stopRes.Success);
        // CriticalMachineStopSlaPolicy rút ngắn 120 -> 60 phút (không bị StandardSlaPolicy nuốt mất)
        Assert.Equal(now.AddMinutes(60), stopRes.Data!.HanPhanHoi);

        var normalRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Rung nhẹ khi cắt tinh, máy vẫn chạy được",
            MayDangDung = false,
            MucUuTienDeXuatId = 2
        }, "NV013");

        Assert.True(normalRes.Success);
        // MayDangDung = false -> rơi về fallback StandardSlaPolicy = 120 phút
        Assert.Equal(now.AddMinutes(120), normalRes.Data!.HanPhanHoi);
    }

    // 4. YEU_CAU_BAO_TRI invariants: MarkCompleted blocks ChoTiepNhan & Approve blocks thoiDiemDuyet < ThoiDiemGui
    [Fact]
    public void YeuCauBaoTri_StateAndTimeInvariants_Enforced()
    {
        var submittedAt = new DateTime(2026, 6, 1, 10, 0, 0);
        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-TEST-01", "TB-CNC-01", "NV013", submittedAt,
            "Kẹt trục", null, false, 2, submittedAt.AddMinutes(60));

        // Không được nhảy cóc từ ChoTiepNhan -> HoanThanh
        Assert.Throws<InvalidStateTransitionException>(() => yc.MarkCompleted());

        // Không được duyệt với thời điểm trước ThoiDiemGui
        Assert.Throws<ValidationException>(() => yc.Approve(
            "NV002", submittedAt.AddMinutes(-5), 2, CmmsConstants.HuongXuLy.SuaChuaKhanCap, null, null));

        // Duyệt hợp lệ -> MarkInProgress -> MarkCompleted thành công
        yc.Approve("NV002", submittedAt.AddMinutes(10), 2, CmmsConstants.HuongXuLy.SuaChuaKhanCap, null, null);
        yc.MarkInProgress();
        yc.MarkCompleted();
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.HoanThanh, yc.TrangThaiYeuCau);
    }

    // 5. PHIEU_CAP_NHAT_TON_KHO requires at least 1 detail line
    [Fact]
    public void PhieuCapNhatTonKho_Create_BlocksEmptyDetails()
    {
        Assert.Throws<ValidationException>(() => PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-TEST-01",
            CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe,
            null,
            new DateTime(2026, 6, 1, 8, 0, 0),
            "NV002",
            "Kiểm kê đầu tháng",
            []));
    }
}
