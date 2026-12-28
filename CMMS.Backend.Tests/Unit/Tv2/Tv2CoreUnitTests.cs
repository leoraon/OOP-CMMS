using System.Net;
using System.Reflection;
using System.Security;
using CMMS.Backend.Domain.States.LenhBaoTri;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Helpers.Search;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Security;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace CMMS.Backend.Tests.Unit.Tv2;

[Trait("Category", "Unit")]
public sealed class Tv2CoreUnitTests
{
    private static LENH_BAO_TRI CreateSampleWorkOrder(string id = "WO-UNIT-01")
        => LENH_BAO_TRI.CreateIncident(
            id,
            "TB-CNC-01",
            "YC-01",
            "Kiểm tra rung trục chính",
            1,
            new DateTime(2026, 6, 1, 8, 0, 0),
            new DateTime(2026, 6, 1, 10, 0, 0),
            "NV002");

    // 1. GoF State Pattern: Registry enforces allowed state transitions cleanly
    [Fact]
    public void WorkOrderStateRegistry_InvalidTransitions_ThrowInvalidStateTransitionException()
    {
        var registry = new WorkOrderStateRegistry();
        var wo = CreateSampleWorkOrder();

        var moiTaoState = registry.Resolve(CmmsConstants.TrangThaiLenh.MoiTao);
        Assert.Throws<InvalidStateTransitionException>(() => moiTaoState.EnsureCanStart(wo));
        Assert.Throws<InvalidStateTransitionException>(() => moiTaoState.EnsureCanClose(wo));

        var daHuyState = registry.Resolve(CmmsConstants.TrangThaiLenh.DaHuy);
        Assert.Throws<InvalidStateTransitionException>(() => daHuyState.EnsureCanAssignTechnician(wo));
        Assert.Throws<InvalidStateTransitionException>(() => daHuyState.EnsureCanReschedule(wo));

        var daDongState = registry.Resolve(CmmsConstants.TrangThaiLenh.DaDong);
        Assert.Throws<InvalidStateTransitionException>(() => daDongState.EnsureCanComplete(wo));
    }

    // 2. Port Separation (TV2 -> TV1 IKhoInventoryPort): Closure blocked when pending slip exists (0 DB)
    [Fact]
    public async Task LenhBaoTriService_DongLenhAsync_BlocksClosure_WhenKhoPortReportsPendingSlip()
    {
        var repo = new FakeLenhBaoTriRepository();
        var wo = CreateSampleWorkOrder("WO-UNIT-CLOSE");
        wo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.DaNghiemThu);
        repo.WorkOrders[wo.LenhBaoTriId] = wo;

        var uow = new FakeUnitOfWork();
        var khoPort = new FakeKhoInventoryPort { HasPendingSlips = true };
        var eventBus = new FakeDomainEventBus();
        var svc = new LenhBaoTriService(
            repo, uow, khoPort, new FakeEquipmentPort(), eventBus,
            new WorkOrderStateRegistry(), new DocumentSubmissionValidator(), new FakeAuditWriter(),
            new FixedTimeProvider(new DateTime(2026, 6, 1, 10, 0, 0)));

        var res = await svc.DongLenhAsync("WO-UNIT-CLOSE", "NV002", 3);

        Assert.False(res.Success);
        Assert.Contains("phiếu vật tư", res.Message);
        Assert.Equal(0, uow.CommitCount);
        Assert.Empty(eventBus.PublishedEvents);
    }

    // 3. GoF Observer Pattern: Cancelling Work Order publishes WorkOrderCancelledEvent via IDomainEventBus
    [Fact]
    public async Task LenhBaoTriService_HuyLenhAsync_PublishesWorkOrderCancelledEvent_ToEventBus()
    {
        var repo = new FakeLenhBaoTriRepository();
        var wo = CreateSampleWorkOrder("WO-UNIT-CANCEL");
        repo.WorkOrders[wo.LenhBaoTriId] = wo;

        var uow = new FakeUnitOfWork();
        var eventBus = new FakeDomainEventBus();
        var audit = new FakeAuditWriter();
        var svc = new LenhBaoTriService(
            repo, uow, new FakeKhoInventoryPort(), new FakeEquipmentPort(), eventBus,
            new WorkOrderStateRegistry(), new DocumentSubmissionValidator(), audit,
            new FixedTimeProvider(new DateTime(2026, 6, 1, 9, 0, 0)));

        var res = await svc.HuyLenhAsync("WO-UNIT-CANCEL", new HuyLenhReq { LyDoHuy = "Khách hủy yêu cầu" }, 3);

        Assert.True(res.Success);
        Assert.Equal(CmmsConstants.TrangThaiLenh.DaHuy, wo.TrangThaiLenh);
        Assert.Equal(1, uow.CommitCount);
        var ev = Assert.IsType<WorkOrderCancelledEvent>(Assert.Single(eventBus.PublishedEvents));
        Assert.Equal("WO-UNIT-CANCEL", ev.LenhBaoTriId);
        Assert.Equal("TB-CNC-01", ev.ThietBiId);
        Assert.Equal("YC-01", ev.YeuCauId);
        Assert.Contains(audit.Entries, a => a.Action == CmmsConstants.LoaiThaoTacLog.HuyLenhBaoTri);
    }

    // 4. QT-10 Fault Code 2-Step Governance: Technicians cannot report using unapproved (ChoDuyet) fault codes
    [Fact]
    public async Task LenhBaoTriService_LuuBaoCaoSuCoAsync_RejectsUnapprovedFaultCode()
    {
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        var repo = new FakeLenhBaoTriRepository();
        var wo = CreateSampleWorkOrder("WO-UNIT-FAULT");
        wo.AssignTechnician("NV003", "NV002", now, now.AddHours(2), CmmsConstants.VaiTroTrongLenh.ThoChinh, now);
        wo.StartOrResume(now);
        repo.WorkOrders[wo.LenhBaoTriId] = wo;
        repo.FaultCodes["LOI-CHO-DUYET"] = DANH_MUC_MA_LOI.ProposeByTechnician(
            "LOI-CHO-DUYET", "Lỗi mới đề xuất", "Rung mạnh", null,
            CmmsConstants.PhanHeKyThuat.CoKhi, CmmsConstants.NguonGocMaLoi.ThucTeXuong,
            2, null, null, "NV003", now);

        var uow = new FakeUnitOfWork();
        var svc = new LenhBaoTriService(
            repo, uow, new FakeKhoInventoryPort(), new FakeEquipmentPort(), new FakeDomainEventBus(),
            new WorkOrderStateRegistry(), new DocumentSubmissionValidator(), new FakeAuditWriter(),
            new FixedTimeProvider(now));

        var res = await svc.LuuBaoCaoSuCoAsync("WO-UNIT-FAULT", new BaoCaoSuCoUpsertReq
        {
            MaLoiChinhThucId = "LOI-CHO-DUYET",
            CoDungMay = false,
            MoTaHuHong = "Rung",
            NguyenNhanGocRe = "Mòn bạc đạn",
            BienPhapKhacPhuc = "Thay bạc đạn",
            MucDoAnhHuongPhanTram = 50
        }, "NV003");

        Assert.False(res.Success);
        Assert.Contains("ChoDuyet", res.Message);
        Assert.Equal(0, uow.SaveChangesCount);
    }

    // 5. Cross-Module Liskov Substitution Principle (LSP): Polymorphic batch validation without casting
    [Fact]
    public void DocumentSubmissionValidator_ProcessesAllSubclassesPolymorphically_ViaCmmsDocumentBase()
    {
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        CmmsDocumentBase wo = CreateSampleWorkOrder("WO-LSP-01");
        CmmsDocumentBase fault = DANH_MUC_MA_LOI.CreateApproved(
            "LOI-LSP-01", "Lỗi cảm biến", "Mất tín hiệu", null,
            CmmsConstants.PhanHeKyThuat.Dien, CmmsConstants.NguonGocMaLoi.ManualNsx,
            2, null, null, "NV002", now);
        CmmsDocumentBase plan = KE_HOACH_BAO_TRI.Create(
            "KH-LSP-01", "Bảo dưỡng chuẩn", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Thang, 1, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 1), null);

        var validator = new DocumentSubmissionValidator();
        var labels = validator.ValidateBatch([wo, fault, plan]);

        Assert.Equal(3, labels.Count);
        Assert.Contains("LenhBaoTri:WO-LSP-01", labels[0]);
        Assert.Contains("LOI-LSP-01", labels[1]);
        Assert.Contains("KeHoachPM:KH-LSP-01", labels[2]);
        Assert.Throws<ValidationException>(() => validator.ValidateAndBuildAuditLabel(null!));
    }

    // 6. QT-10 Step 1: Propose Fault Code sets ChoDuyet, auto-generates normalized ID, publishes event & audit log
    [Fact]
    public async Task KnowledgeBaseService_ProposeFaultCodeAsync_CreatesChoDuyet_PublishesEvent_AndAudits()
    {
        var repo = new FakeKnowledgeBaseRepository();
        var uow = new FakeUnitOfWork();
        var eventBus = new FakeDomainEventBus();
        var audit = new FakeAuditWriter();
        var svc = new KnowledgeBaseService(
            repo, uow, new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            eventBus, audit, [new FakeReportExporter()],
            new FixedTimeProvider(new DateTime(2026, 6, 1, 10, 0, 0)));

        var res = await svc.ProposeFaultCodeAsync(new FaultCodeProposeReq
        {
            TenLoaiSuCo = "Lệch chùm tia đầu cắt",
            MoTaDauHieu = "Đường cắt lệch tâm 0.5mm",
            NhomThietBiId = "NHOM-TIEN-CNC",
            PhanHeKyThuat = CmmsConstants.PhanHeKyThuat.CoKhi,
            NguonGocMaLoi = CmmsConstants.NguonGocMaLoi.ThucTeXuong
        }, "NV003", 4);

        Assert.True(res.Success);
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.ChoDuyet, res.Data!.TrangThaiDuyet);
        Assert.StartsWith("LOI-", res.Data.MaLoiId);
        Assert.Equal("NV003", res.Data.NguoiDeXuatId);
        Assert.IsType<FaultCodeProposedEvent>(Assert.Single(eventBus.PublishedEvents));
        Assert.Contains(audit.Entries, e => e.Action == CmmsConstants.LoaiThaoTacLog.DeXuatMaLoi);
    }

    // 6b. Trưởng BP creates approved fault code directly -> DaDuyet 1 step, no proposal event, audits approval
    [Fact]
    public async Task KnowledgeBaseService_CreateApprovedFaultCodeAsync_CreatesDaDuyetDirectly_AndAudits()
    {
        var repo = new FakeKnowledgeBaseRepository();
        var uow = new FakeUnitOfWork();
        var eventBus = new FakeDomainEventBus();
        var audit = new FakeAuditWriter();
        var svc = new KnowledgeBaseService(
            repo, uow, new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            eventBus, audit, [new FakeReportExporter()],
            new FixedTimeProvider(new DateTime(2026, 6, 1, 10, 30, 0)));

        var res = await svc.CreateApprovedFaultCodeAsync(new FaultCodeProposeReq
        {
            MaLoiId = "loi-ap-suat-dau",
            TenLoaiSuCo = "Tụt áp suất bơm thủy lực chính",
            MoTaDauHieu = "Áp suất đo tụt dưới 90 bar khi chạy tải",
            NhomThietBiId = "NHOM-TIEN-CNC",
            PhanHeKyThuat = CmmsConstants.PhanHeKyThuat.ThuyLuc,
            NguonGocMaLoi = CmmsConstants.NguonGocMaLoi.ManualNsx,
            MucUuTienMacDinhId = 1,
            HuongDanXuLyNhanh = "Kiểm tra van tràn và lọc hút dầu"
        }, "NV002", 3);

        Assert.True(res.Success);
        Assert.Equal("LOI-AP-SUAT-DAU", res.Data!.MaLoiId);
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet, res.Data.TrangThaiDuyet);
        Assert.Equal("NV002", res.Data.NguoiDuyetId);
        Assert.Empty(eventBus.PublishedEvents);
        Assert.Contains(audit.Entries, e => e.Action == CmmsConstants.LoaiThaoTacLog.PheDuyetMaLoi);
    }

    // 7. QT-10 Step 2: Lead approves and normalizes pending fault code -> DaDuyet -> NgungApDung
    [Fact]
    public async Task KnowledgeBaseService_ReviewFaultCodeAsync_ApprovesAndDeactivatesCleanly()
    {
        var now = new DateTime(2026, 6, 1, 10, 0, 0);
        var repo = new FakeKnowledgeBaseRepository();
        repo.FaultCodes["LOI-NEW"] = DANH_MUC_MA_LOI.ProposeByTechnician(
            "LOI-NEW", "Rung cổ trục", "Rung ở vòng tua cao", null,
            CmmsConstants.PhanHeKyThuat.CoKhi, CmmsConstants.NguonGocMaLoi.ThucTeXuong,
            null, null, null, "NV003", now);

        var audit = new FakeAuditWriter();
        var svc = new KnowledgeBaseService(
            repo, new FakeUnitOfWork(), new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            new FakeDomainEventBus(), audit, [new FakeReportExporter()], new FixedTimeProvider(now));

        var approveRes = await svc.ReviewFaultCodeAsync("LOI-NEW", new FaultCodeApproveReq
        {
            PheDuyet = true,
            HuongDanXuLyNhanh = "Kiểm tra cân bằng động và siết mâm cặp",
            BienPhapPhongNguaChuan = "Kiểm tra độ đảo trục mỗi 500 giờ"
        }, "NV002", 3);

        Assert.True(approveRes.Success);
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet, approveRes.Data!.TrangThaiDuyet);
        Assert.Equal("NV002", approveRes.Data.NguoiDuyetId);

        var disableRes = await svc.ReviewFaultCodeAsync("LOI-NEW", new FaultCodeApproveReq
        {
            PheDuyet = false,
            GhiChuDuyet = "Gộp sang mã chuẩn ISO"
        }, "NV002", 3);

        Assert.True(disableRes.Success);
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.NgungApDung, disableRes.Data!.TrangThaiDuyet);
        Assert.Equal(2, audit.Entries.Count(e => e.Action == CmmsConstants.LoaiThaoTacLog.PheDuyetMaLoi));
    }

    // 7b. System fallback fault code LOI-CHUA-PHAN-LOAI cannot be deactivated at Domain or Service layer
    [Fact]
    public async Task KnowledgeBaseService_And_DomainEntity_BlockDeactivatingSystemFallbackFaultCode()
    {
        var now = new DateTime(2026, 6, 1, 10, 0, 0);
        var fallback = DANH_MUC_MA_LOI.CreateApproved(
            CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            "Sự cố phát sinh mới (Chưa phân loại)",
            "Lỗi mới phát sinh tại hiện trường chưa có trong danh mục chuẩn",
            null,
            CmmsConstants.PhanHeKyThuat.Chung,
            CmmsConstants.NguonGocMaLoi.ThucTeXuong,
            3,
            "Ghi nhận triệu chứng đầy đủ",
            "Đề xuất mã lỗi mới sau khi hoàn thành",
            "NV002",
            now);

        Assert.True(fallback.IsSystemFallback);
        Assert.Throws<BusinessRuleException>(() => fallback.Deactivate("NV002", now));

        var repo = new FakeKnowledgeBaseRepository();
        repo.FaultCodes[CmmsConstants.MaLoiHeThong.ChuaPhanLoai] = fallback;
        var audit = new FakeAuditWriter();
        var svc = new KnowledgeBaseService(
            repo, new FakeUnitOfWork(), new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            new FakeDomainEventBus(), audit, [new FakeReportExporter()], new FixedTimeProvider(now));

        var disableRes = await svc.ReviewFaultCodeAsync(CmmsConstants.MaLoiHeThong.ChuaPhanLoai, new FaultCodeApproveReq
        {
            PheDuyet = false,
            GhiChuDuyet = "Thử ngừng áp dụng mã dự phòng hệ thống"
        }, "NV002", 3);

        Assert.False(disableRes.Success);
        Assert.Contains(CmmsConstants.MaLoiHeThong.ChuaPhanLoai, disableRes.Message);
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet, fallback.TrangThaiDuyet);
        Assert.Empty(audit.Entries);
    }

    // 8. GoF Strategy Pattern: WeightedNaturalSearchStrategy vs ExactPrefixSearchStrategy
    [Fact]
    public void SearchStrategies_CompareNaturalRankedOrMatching_VsStrictAndMatching()
    {
        ISearchScoringStrategy natural = new WeightedNaturalSearchStrategy();
        ISearchScoringStrategy strict = new ExactPrefixSearchStrategy();

        var tokens = natural.ExtractTokens("máy bị rung lắc và phát hiện quá nhiệt ở trục chính");
        Assert.DoesNotContain("may", tokens);
        Assert.DoesNotContain("bi", tokens);
        Assert.Contains("rung", tokens);
        Assert.Contains("nhiet", tokens);

        var weightedRes = natural.Evaluate("máy bị rung trục chính quá nhiệt", "Quá nhiệt vòng bi trục chính", "Tăng nhiệt và rung");
        var strictRes = strict.Evaluate("máy bị rung trục chính quá nhiệt", "Quá nhiệt vòng bi trục chính", "Tăng nhiệt và rung");

        Assert.True(weightedRes.IsMatch);
        Assert.True(weightedRes.Score > 0);
        Assert.False(strictRes.IsMatch); // Strict AND fails because stop words/extra tokens ("may", "bi") are absent
    }

    // 9. QT-11 Knowledge Base: Closed WO is not auto-curated; Search returns curated only; Review returns pending & ranks typical
    [Fact]
    public async Task KnowledgeBaseService_EnforcesClosedOrderForTypicalFlag_RanksTypicalHigher_AndExports()
    {
        var now = new DateTime(2026, 6, 1, 10, 0, 0);
        var repo = new FakeKnowledgeBaseRepository();
        repo.ClosedKnowledgeRows.AddRange([
            new KnowledgeReportRow(1, "WO-01", "TB-CNC-01", "Máy Tiện CNC 01", "NHOM-TIEN-CNC", "Tiện CNC", "LOI-QUA-NHIET", "Quá nhiệt trục chính", "CoKhi", true, now.AddHours(-3), now.AddHours(-1), "Trục nóng ran", "Tắc ống dầu", "Thông rửa ống dầu", "Kiểm tra bơm dầu", "Vệ sinh bộ giải nhiệt", "NV003", "Lê Văn Ba", now, false),
            new KnowledgeReportRow(2, "WO-02", "TB-CNC-02", "Máy Tiện CNC 02", "NHOM-TIEN-CNC", "Tiện CNC", "LOI-QUA-NHIET", "Quá nhiệt trục chính", "CoKhi", true, now.AddHours(-5), now.AddHours(-2), "Trục nóng và kẹt phôi", "Tắc lọc dầu", "Thay lõi lọc dầu", "Kiểm tra áp dầu", "Thay lọc 3 tháng/lần", "NV003", "Lê Văn Ba", now, true)
        ]);
        var pendingReport = BAO_CAO_SU_CO.Create(
            "WO-OPEN", "LOI-QUA-NHIET", false, null, null,
            "Quá nhiệt", "Tắc dầu", 50, "Thông dầu", "NV003", baoCaoSuCoId: 99);
        repo.IncidentReports[99] = (pendingReport, CmmsConstants.TrangThaiLenh.DaNghiemThu, false);

        var exporter = new FakeReportExporter("excel");
        var svc = new KnowledgeBaseService(
            repo, new FakeUnitOfWork(), new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            new FakeDomainEventBus(), new FakeAuditWriter(), [exporter], new FixedTimeProvider(now));

        var blockRes = await svc.ToggleTypicalLessonAsync(99, true, "NV002", 3);
        Assert.False(blockRes.Success);
        Assert.Contains("DaDong", blockRes.Message);

        var search = await svc.SearchKnowledgeBaseAsync("trục nóng tắc dầu");
        Assert.True(search.Success);
        Assert.Equal(1, search.Data!.TotalMatched);
        Assert.Equal(1, search.Data.TypicalCount);
        Assert.Equal("WO-02", search.Data.Items[0].LenhBaoTriId); // Only curated lesson appears in KB search

        var reviewPending = await svc.ReviewClosedIncidentReportsAsync("trục nóng tắc dầu", curationStatus: "pending");
        Assert.True(reviewPending.Success);
        Assert.Equal(1, reviewPending.Data!.TotalMatched);
        Assert.Equal("WO-01", reviewPending.Data.Items[0].LenhBaoTriId);

        var reviewAll = await svc.ReviewClosedIncidentReportsAsync("trục nóng tắc dầu", curationStatus: "all");
        Assert.True(reviewAll.Success);
        Assert.Equal(2, reviewAll.Data!.TotalMatched);
        Assert.Equal("WO-02", reviewAll.Data.Items[0].LenhBaoTriId); // Typical lesson ranks higher

        var exp = await svc.ExportKnowledgeReportAsync("excel", "trục nóng", null, null);
        Assert.True(exp.Success);
        Assert.Equal(1, exporter.CallCount);
        Assert.Equal(1, exporter.LastRowCount);
    }

    // 10. GoF Decorator Pattern: AuditLoggingExporterDecorator validates before invoking inner exporter
    [Fact]
    public void AuditLoggingExporterDecorator_ValidatesEmptyMetadata_AndWrapsInnerExporter()
    {
        var inner = new FakeReportExporter("pdf");
        var decorator = new AuditLoggingExporterDecorator(inner, NullLogger<AuditLoggingExporterDecorator>.Instance);

        Assert.Throws<ValidationException>(() => decorator.Export("", "sub", ["A"], [["1"]]));
        Assert.Throws<ValidationException>(() => decorator.Export("Tiêu đề", "sub", [], [["1"]]));
        Assert.Equal(0, inner.CallCount);

        var bytes = decorator.Export("Báo cáo Tri thức", "Tất cả", ["Cột 1"], [["Dữ liệu 1"]]);
        Assert.Equal(1, inner.CallCount);
        Assert.NotEmpty(bytes);
        Assert.Equal("application/pdf", decorator.ContentType);
    }

    // 11. Security & Account Lockout: 5 consecutive failed attempts lock for 15 minutes via MutableTimeProvider
    [Fact]
    public async Task AuthService_FiveFailedAttempts_Locks15Minutes_ThenRecoversAfterExpiry()
    {
        var clock = new MutableTimeProvider(new DateTime(2026, 6, 1, 8, 0, 0));
        var authRepo = new FakeAuthRepository();
        var emp = NHAN_VIEN.Create("NV010", "KTV An Toàn", "0901234567", "at@cmms.vn", "BP-BAOTRI", "KTV");
        var role = VAI_TRO.Create(4, "Kỹ thuật viên");
        var acc = TAI_KHOAN.CreateActive("NV010", "ktv.antoan", BCrypt.Net.BCrypt.HashPassword("DungPass!2026"), 4, clock.GetLocalNow().DateTime, "NV020");
        UnitTestEntityWiring.WireAccountRelations(acc, emp, role, MaQuyen.WO_EXECUTE);
        authRepo.Employees.Add(emp);
        authRepo.Accounts.Add(acc);

        var jwt = new JwtTokenHelper(Options.Create(new JwtSettings
        {
            SecretKey = "CMMS_Unit_Test_Jwt_Secret_Key_Must_Be_Long_Enough_2026!",
            Issuer = "CMMS",
            Audience = "Web",
            ExpireMinutes = 60
        }), clock);
        var config = new ConfigurationBuilder().Build();
        var audit = new FakeAuditWriter();
        var svc = new AuthService(authRepo, new FakeUnitOfWork(), jwt, audit, config, clock);

        for (int i = 1; i <= 4; i++)
        {
            var r = await svc.LoginAsync(new LoginRequest { TenDangNhap = "ktv.antoan", MatKhau = "SaiMatKhau" });
            Assert.False(r.Success);
            Assert.Equal(i, acc.SoLanDangNhapSai);
        }

        var lockRes = await svc.LoginAsync(new LoginRequest { TenDangNhap = "ktv.antoan", MatKhau = "SaiMatKhau" });
        Assert.False(lockRes.Success);
        Assert.Contains("15 phút", lockRes.Message);
        Assert.True(acc.IsTemporarilyLocked(clock.GetLocalNow().DateTime));

        // Even with correct password at +10m, must remain blocked
        clock.SetLocalTime(new DateTime(2026, 6, 1, 8, 10, 0));
        var stillLocked = await svc.LoginAsync(new LoginRequest { TenDangNhap = "ktv.antoan", MatKhau = "DungPass!2026" });
        Assert.False(stillLocked.Success);

        // After 15 minutes have elapsed, valid login succeeds and resets counter
        clock.SetLocalTime(new DateTime(2026, 6, 1, 8, 16, 0));
        var okRes = await svc.LoginAsync(new LoginRequest { TenDangNhap = "ktv.antoan", MatKhau = "DungPass!2026" });
        Assert.True(okRes.Success);
        Assert.Equal(0, acc.SoLanDangNhapSai);
    }

    // 12. BVA Schedule Helper: Month-end drift & Leap year boundaries
    [Theory]
    [InlineData(CmmsConstants.DonViChuKy.Thang, 1, "2026-01-31", "2026-02-28", "2026-02-28", "2026-03-31")]
    [InlineData(CmmsConstants.DonViChuKy.Nam, 1, "2024-02-29", "2024-02-29", "2024-02-29", "2025-02-28")]
    [InlineData(CmmsConstants.DonViChuKy.Nam, 1, "2024-02-29", "2027-02-28", "2027-02-28", "2028-02-29")]
    public void MaintenanceScheduleHelper_BoundaryValues_PreserveAnchorDates(
        string unit, int val, string anchorStr, string curDueStr, string actualStr, string expectedStr)
    {
        var next = MaintenanceScheduleHelper.CalculateNextDueDateAfterCompletion(
            DateOnly.Parse(curDueStr),
            DateOnly.Parse(actualStr),
            unit,
            val,
            DateOnly.Parse(anchorStr));

        Assert.Equal(DateOnly.Parse(expectedStr), next);
    }

    // 13. Service-layer Integrity without DB: Reject tampered NgayDenHanTiepTheo and duplicates
    [Fact]
    public async Task KeHoachService_CreateAsync_BlocksManualDueTampering_AndDuplicates()
    {
        var repo = new FakeKeHoachRepository();
        repo.EquipmentInfos["TB-01"] = (true, CmmsConstants.TrangThaiThietBi.DangHoatDong, "NHOM-TIEN-CNC", 30);
        repo.Templates["CK-01"] = MAU_CHECKLIST.Create("CK-01", "Mẫu CNC", "NHOM-TIEN-CNC", null);
        repo.Plans["KH-EXIST"] = KE_HOACH_BAO_TRI.Create(
            "KH-EXIST", "Kế hoạch có sẵn", "TB-01", "CK-01",
            CmmsConstants.DonViChuKy.Thang, 1, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 1), null);

        var svc = new KeHoachService(repo, new FakeUnitOfWork(), new FakeAuditWriter(), new FixedTimeProvider(new DateTime(2026, 6, 1, 8, 0, 0)));

        var tamperedRes = await svc.CreateAsync(new KeHoachUpsertReq
        {
            KeHoachId = "KH-NEW",
            TenKeHoach = "Kế hoạch mới",
            ThietBiId = "TB-01",
            MauChecklistId = "CK-01",
            DonViChuKy = CmmsConstants.DonViChuKy.Thang,
            GiaTriChuKy = 1,
            SoNgaySinhLenhTruoc = 3,
            ThoiGianDuKienPhut = 60,
            NgayBatDauApDung = new DateOnly(2026, 6, 1),
            NgayDenHanTiepTheo = new DateOnly(2026, 6, 10)
        });

        Assert.False(tamperedRes.Success);
        Assert.Contains("không được nhập tùy ý", tamperedRes.Message);

        var dupRes = await svc.CreateAsync(new KeHoachUpsertReq
        {
            KeHoachId = "KH-DUP",
            TenKeHoach = "Kế hoạch trùng",
            ThietBiId = "TB-01",
            MauChecklistId = "CK-01",
            DonViChuKy = CmmsConstants.DonViChuKy.Thang,
            GiaTriChuKy = 1,
            SoNgaySinhLenhTruoc = 3,
            ThoiGianDuKienPhut = 60,
            NgayBatDauApDung = new DateOnly(2026, 6, 1)
        });

        Assert.False(dupRes.Success);
        Assert.Contains("đã có một kế hoạch đang áp dụng", dupRes.Message);
    }

    // 14. IUnitOfWork ACID Transaction Rollback test
    [Fact]
    public async Task KeHoachService_SyncWorkOrdersAsync_InvokesRollback_WhenAuditThrows()
    {
        var now = new DateTime(2026, 6, 1, 8, 0, 0);
        var repo = new FakeKeHoachRepository();
        var plan = KE_HOACH_BAO_TRI.Create(
            "KH-SYNC-ROLL", "Kế hoạch sync lỗi", "TB-01", "CK-01",
            CmmsConstants.DonViChuKy.Ngay, 30, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 1), null);
        var tb = THIET_BI.Create(
            "TB-01", "CNC 01", null, "NHOM-TIEN-CNC",
            "DC-CNC-01", "DC-CNC-01", "M1", "SN-01", "Doosan",
            new DateOnly(2024, 1, 1), 30, "Tiện");
        UnitTestEntityWiring.WirePlanEquipment(plan, tb);
        repo.Plans[plan.KeHoachId] = plan;

        var uow = new FakeUnitOfWork();
        var audit = new FakeAuditWriter { ThrowOnWrite = true };
        var svc = new KeHoachService(repo, uow, audit, new FixedTimeProvider(now));

        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.SyncWorkOrdersAsync(3));
        Assert.Equal(1, uow.BeginCount);
        Assert.Equal(1, uow.RollbackCount);
        Assert.Equal(0, uow.CommitCount);
    }

    // 15. TV1 Port Isolation #2 (IEquipmentPort): DashboardService computes fleet total strictly through mocked port
    [Fact]
    public async Task DashboardService_GetSummaryAsync_UsesMockedEquipmentPort_WithoutRealDatabase()
    {
        var equipPort = new FakeEquipmentPort();
        equipPort.Map["TB-01"] = new CMMS.Backend.Services.Contracts.EquipmentBasicInfo(
            "TB-01", "Máy tiện CNC", "NHOM-TIEN-CNC", "Máy Tiện CNC", CmmsConstants.TrangThaiThietBi.DangHoatDong, 30);
        equipPort.Map["TB-02"] = new CMMS.Backend.Services.Contracts.EquipmentBasicInfo(
            "TB-02", "Máy phay CNC", "NHOM-PHAY-CNC", "Máy Phay CNC", CmmsConstants.TrangThaiThietBi.DungDoSuCo, 30);

        var repo = new FakeDashboardQueryRepository
        {
            Parts =
            [
                PHU_TUNG.Create("PT-01", "Vòng bi", "CoKhi", "6205", "Cái", 3, 5)
            ]
        };

        var svc = new DashboardService(repo, equipPort, new FixedTimeProvider(new DateTime(2026, 12, 20, 9, 0, 0)));
        var res = await svc.GetSummaryAsync();

        Assert.True(res.Success);
        Assert.Equal(2, res.Data!.TongSoThietBi);
        Assert.Equal(1, res.Data.SoPhuTungDuoiToiThieu);
    }

    private sealed class ExternalIncidentIntakeDoc : CmmsDocumentBase
    {
        public ExternalIncidentIntakeDoc(string code, string status)
        {
            DocumentCode = code;
            Status = status;
        }

        public override void ValidateBeforeSubmit()
        {
            if (string.IsNullOrWhiteSpace(DocumentCode))
                throw new ValidationException("External intake code is required.");
        }
    }

    // 16. Cross-Module LSP with external/TV1-style CmmsDocumentBase subclass without type checks or casting
    [Fact]
    public void DocumentSubmissionValidator_CrossModuleLsp_AcceptsExtendedSubclassesPolymorphically()
    {
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        CmmsDocumentBase[] batch =
        [
            CreateSampleWorkOrder("WO-LSP-X1"),
            DANH_MUC_MA_LOI.CreateApproved("LOI-LSP-X1", "Quá nhiệt", "Nóng > 70C", null,
                CmmsConstants.PhanHeKyThuat.Nhiet, CmmsConstants.NguonGocMaLoi.ManualNsx, 1, null, null, "NV002", now),
            new ExternalIncidentIntakeDoc("YC-EXT-01", "ChoTiepNhan")
        ];

        var validator = new DocumentSubmissionValidator();
        var labels = validator.ValidateBatch(batch);

        Assert.Equal(3, labels.Count);
        Assert.Contains("ExternalIncidentIntakeDoc:YC-EXT-01 [ChoTiepNhan]", labels);
        Assert.Throws<ValidationException>(() => validator.ValidateAndBuildAuditLabel(new ExternalIncidentIntakeDoc("", "MoiTao")));
    }

    // 16b. Real Cross-Module LSP: Pair TV1 YEU_CAU_BAO_TRI (+ PHIEU_DU_TRU_XUAT_DUNG) with TV2 LENH_BAO_TRI via CmmsDocumentBase
    [Fact]
    public void CrossModuleLsp_YeuCauBaoTriAndLenhBaoTri_SubstitutePolymorphicallyViaCmmsDocumentBase()
    {
        var now = new DateTime(2026, 12, 22, 9, 0, 0);

        // TV1 real entities (private set, inheriting CmmsDocumentBase)
        var yeuCau = YEU_CAU_BAO_TRI.Create(
            "YC-LSP-2212",
            "TB-CNC-01",
            "NV013",
            now,
            "Trục chính rung bất thường",
            null,
            mayDangDung: true,
            mucUuTienDeXuatId: 1,
            hanPhanHoi: now.AddMinutes(30));

        var phieuXuat = PHIEU_DU_TRU_XUAT_DUNG.Create(
            "PX-LSP-2212",
            "WO-LSP-2212",
            "NV002",
            now,
            "Dự trù vòng bi");

        // TV2 real entity (private set, inheriting CmmsDocumentBase)
        var lenhBaoTri = LENH_BAO_TRI.CreateIncident(
            "WO-LSP-2212",
            "TB-CNC-01",
            yeuCau.YeuCauId,
            "Kiểm tra và thay vòng bi trục chính",
            1,
            now,
            now.AddHours(2),
            "NV002");

        CmmsDocumentBase[] crossModuleBatch = [yeuCau, lenhBaoTri, phieuXuat];

        var validator = new DocumentSubmissionValidator();
        var labels = validator.ValidateBatch(crossModuleBatch);

        Assert.Equal(3, labels.Count);
        Assert.Equal("YC-LSP-2212", crossModuleBatch[0].DocumentCode);
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.ChoTiepNhan, crossModuleBatch[0].Status);
        Assert.Equal(now, crossModuleBatch[0].CreatedAt);
        Assert.Contains("YEU_CAU_BAO_TRI:YC-LSP-2212", labels[0]);

        Assert.Equal("WO-LSP-2212", crossModuleBatch[1].DocumentCode);
        Assert.Equal(CmmsConstants.TrangThaiLenh.MoiTao, crossModuleBatch[1].Status);
        Assert.Equal(now, crossModuleBatch[1].CreatedAt);
        Assert.Contains("LenhBaoTri:WO-LSP-2212", labels[1]);

        Assert.Equal("PX-LSP-2212", crossModuleBatch[2].DocumentCode);
        Assert.Equal(CmmsConstants.TrangThaiPhieuXuat.DangDuTru, crossModuleBatch[2].Status);
        Assert.Contains("PHIEU_DU_TRU_XUAT_DUNG:PX-LSP-2212", labels[2]);

        // Polymorphic state updates are immediately reflected through base contract properties
        yeuCau.Approve("NV002", now.AddMinutes(5), 1, CmmsConstants.HuongXuLy.SuaChuaKhanCap, "LOI-QUA-NHIET", "Kiểm tra ngay");
        lenhBaoTri.AssignTechnician("NV003", "NV002", now, now.AddHours(2), CmmsConstants.VaiTroTrongLenh.ThoChinh, now.AddMinutes(10));

        Assert.Equal(CmmsConstants.TrangThaiYeuCau.DaPheDuyet, crossModuleBatch[0].Status);
        Assert.Equal(CmmsConstants.TrangThaiLenh.DaPhanCong, crossModuleBatch[1].Status);
    }

    // 17. CAU_HINH_MUC_UU_TIEN domain invariants for Create & Update
    [Fact]
    public void CauHinhMucUuTien_CreateAndUpdate_EnforceDomainInvariants()
    {
        var sla = CAU_HINH_MUC_UU_TIEN.Create(1, "Khẩn cấp", 1, "#FF0000", 30);
        sla.Update("Siêu khẩn cấp", 1, "#B91C1C", 15);

        Assert.Equal("Siêu khẩn cấp", sla.TenMucUuTien);
        Assert.Equal(15, sla.ThoiHanPhanHoiPhut);
        Assert.Throws<ValidationException>(() => sla.Update("", 1, "#B91C1C", 15));
        Assert.Throws<ValidationException>(() => sla.Update("Hợp lệ", 0, "#B91C1C", 15));
        Assert.Throws<ValidationException>(() => sla.Update("Hợp lệ", 1, "#B91C1C", 0));
    }

    // 18. ReportFormatHelper & ExcelReportExporter numeric (#,##0) formatting and right alignment
    [Fact]
    public void ReportFormatHelper_AndExcelExporter_FormatCountsAndRightAlignNumericCells()
    {
        Assert.Equal("1,250", ReportFormatHelper.FormatInt(1250));
        Assert.Equal("291.94", ReportFormatHelper.FormatDecimal(291.94m));
        Assert.True(ReportFormatHelper.TryParseFormattedNumericCell("1,250", out var n, out var hasDec));
        Assert.Equal(1250d, n);
        Assert.False(hasDec);
        Assert.False(ReportFormatHelper.TryParseFormattedNumericCell("0900000020", out _, out _));
        Assert.False(ReportFormatHelper.TryParseFormattedNumericCell("21/12/2026", out _, out _));

        var bytes = new ExcelReportExporter().Export(
            "TEST FORMAT",
            "Kỳ 01/2026 – 11/2026",
            ["Mã thiết bị", "Số lệnh", "Tổng giờ"],
            [["TB-CNC-01", "1,250", "291.94"]]);

        using var wb = new ClosedXML.Excel.XLWorkbook(new MemoryStream(bytes));
        var ws = wb.Worksheet("BaoCao");
        Assert.Equal(ClosedXML.Excel.XLAlignmentHorizontalValues.Right, ws.Cell(8, 2).Style.Alignment.Horizontal);
        Assert.Equal("#,##0", ws.Cell(8, 2).Style.NumberFormat.Format);
        Assert.Equal(1250d, ws.Cell(8, 2).GetDouble());
        Assert.Equal(ClosedXML.Excel.XLAlignmentHorizontalValues.Right, ws.Cell(8, 3).Style.Alignment.Horizontal);
        Assert.Equal("#,##0.00", ws.Cell(8, 3).Style.NumberFormat.Format);
        Assert.Equal("TB-CNC-01", ws.Cell(8, 1).GetString());
    }

    // 19. Gate 4.3: 0/18 service files & 0/18 controller files use EF Core; 0/17 service classes expose CmmsDbContext in DI ctor or fields
    [Fact]
    public void Gate43_AllServiceImplementations_HaveZeroDirectEfCoreOrDbContextDependencies()
    {
        var repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", ".."));
        var servicesDir = Path.Combine(repoRoot, "CMMS.Backend", "Services", "Implementations");
        var csFiles = Directory.GetFiles(servicesDir, "*.cs", SearchOption.TopDirectoryOnly)
            .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
            .ToArray();

        Assert.Equal(18, csFiles.Length);
        foreach (var file in csFiles)
        {
            var content = File.ReadAllText(file);
            Assert.DoesNotContain("using Microsoft.EntityFrameworkCore", content, StringComparison.Ordinal);
            Assert.DoesNotContain("Microsoft.EntityFrameworkCore.", content, StringComparison.Ordinal);
        }

        var controllersDir = Path.Combine(repoRoot, "CMMS.Backend", "Controllers");
        var controllerFiles = Directory.GetFiles(controllersDir, "*.cs", SearchOption.TopDirectoryOnly)
            .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
            .ToArray();

        Assert.Equal(18, controllerFiles.Length);
        foreach (var file in controllerFiles)
        {
            var content = File.ReadAllText(file);
            Assert.DoesNotContain("using Microsoft.EntityFrameworkCore", content, StringComparison.Ordinal);
            Assert.DoesNotContain("CmmsDbContext", content, StringComparison.Ordinal);
        }

        var backendAsm = typeof(ThietBiService).Assembly;
        var serviceTypes = backendAsm.GetTypes()
            .Where(t => t.IsClass && t.IsPublic && !t.IsAbstract
                        && t.Namespace == "CMMS.Backend.Services.Implementations"
                        && t.Name.EndsWith("Service", StringComparison.Ordinal))
            .OrderBy(t => t.Name, StringComparer.Ordinal)
            .ToArray();

        Assert.Equal(17, serviceTypes.Length);
        foreach (var svcType in serviceTypes)
        {
            var publicCtors = svcType.GetConstructors(BindingFlags.Public | BindingFlags.Instance);
            Assert.NotEmpty(publicCtors);
            foreach (var ctor in publicCtors)
            {
                Assert.DoesNotContain(ctor.GetParameters(), p => p.ParameterType == typeof(CmmsDbContext));
            }

            var dbContextFields = svcType
                .GetFields(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)
                .Where(f => f.FieldType == typeof(CmmsDbContext))
                .ToArray();
            Assert.Empty(dbContextFields);
        }

        // Verify the 5 TV1 services inject their corresponding repository interfaces in public DI constructors
        var expectedRepos = new (Type Service, Type Repo)[]
        {
            (typeof(ThietBiService), typeof(IThietBiRepository)),
            (typeof(YeuCauService), typeof(IYeuCauRepository)),
            (typeof(KhoService), typeof(IKhoRepository)),
            (typeof(DanhMucService), typeof(IDanhMucRepository)),
            (typeof(BaoCaoService), typeof(ITv1ReportQueryRepository))
        };

        foreach (var (svcType, repoType) in expectedRepos)
        {
            Assert.Contains(
                svcType.GetConstructors(BindingFlags.Public | BindingFlags.Instance),
                ctor => ctor.GetParameters().Any(p => p.ParameterType == repoType));
        }
    }

    // 20. CAU_HINH_MUC_UU_TIEN encapsulation lock: private parameterless ctor and private setters on all properties
    [Fact]
    public void CauHinhMucUuTien_Encapsulation_UsesPrivateConstructorAndPrivateSetters()
    {
        var type = typeof(CAU_HINH_MUC_UU_TIEN);
        var ctor = type.GetConstructor(BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public, null, Type.EmptyTypes, null);
        Assert.NotNull(ctor);
        Assert.True(ctor!.IsPrivate);

        var propNames = new[]
        {
            nameof(CAU_HINH_MUC_UU_TIEN.MucUuTienId),
            nameof(CAU_HINH_MUC_UU_TIEN.TenMucUuTien),
            nameof(CAU_HINH_MUC_UU_TIEN.ThuTuUuTien),
            nameof(CAU_HINH_MUC_UU_TIEN.MaMauHienThi),
            nameof(CAU_HINH_MUC_UU_TIEN.ThoiHanPhanHoiPhut)
        };

        foreach (var name in propNames)
        {
            var prop = type.GetProperty(name);
            Assert.NotNull(prop);
            Assert.NotNull(prop!.SetMethod);
            Assert.True(prop.SetMethod!.IsPrivate, $"Property {name} must have a private setter.");
        }
    }

    // 21. KnowledgeBaseService edge cases: reject negative priority id, exclude system fallback in suggestions, deduplicate auto-generated code
    [Fact]
    public async Task KnowledgeBaseService_ReviewSuggestAndAutoCode_HandleEdgeCasesCleanly()
    {
        var now = new DateTime(2026, 6, 1, 10, 0, 0);
        var repo = new FakeKnowledgeBaseRepository();
        repo.FaultCodes[CmmsConstants.MaLoiHeThong.ChuaPhanLoai] = DANH_MUC_MA_LOI.CreateApproved(
            CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            "Sự cố chưa phân loại",
            "Lỗi mới chưa có trong danh mục chuẩn",
            null,
            CmmsConstants.PhanHeKyThuat.Chung,
            CmmsConstants.NguonGocMaLoi.ThucTeXuong,
            null,
            null,
            null,
            "NV002",
            now);

        var svc = new KnowledgeBaseService(
            repo, new FakeUnitOfWork(), new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            new FakeDomainEventBus(), new FakeAuditWriter(), [new FakeReportExporter()], new FixedTimeProvider(now));

        // 1) ReviewFaultCodeAsync rejects negative MucUuTienMacDinhId (while preserving 0 as clear sentinel)
        var negRes = await svc.ReviewFaultCodeAsync(CmmsConstants.MaLoiHeThong.ChuaPhanLoai, new FaultCodeApproveReq
        {
            PheDuyet = true,
            MucUuTienMacDinhId = -1
        }, "NV002", 3);
        Assert.False(negRes.Success);

        // 2) SuggestFaultCodesAsync excludes system fallback LOI-CHUA-PHAN-LOAI
        var suggestions = await svc.SuggestFaultCodesAsync("chưa phân loại");
        Assert.DoesNotContain(suggestions, x => x.MaLoiId == CmmsConstants.MaLoiHeThong.ChuaPhanLoai);

        // 3) Auto-generated fault codes with matching 16-char prefix get unique suffix (<= 20 chars)
        var first = await svc.CreateApprovedFaultCodeAsync(new FaultCodeProposeReq
        {
            TenLoaiSuCo = "Hỏng vòng bi trục chính trước",
            MoTaDauHieu = "Tiếng rít ổ trước"
        }, "NV002", 3);
        var second = await svc.CreateApprovedFaultCodeAsync(new FaultCodeProposeReq
        {
            TenLoaiSuCo = "Hỏng vòng bi trục chính sau",
            MoTaDauHieu = "Tiếng rít ổ sau"
        }, "NV002", 3);

        Assert.True(first.Success, first.Message);
        Assert.True(second.Success, second.Message);
        Assert.NotEqual(first.Data!.MaLoiId, second.Data!.MaLoiId);
        Assert.True(second.Data.MaLoiId.Length <= 20);
        Assert.EndsWith("-2", second.Data.MaLoiId);
    }

    // 22. GoF State & Domain alignment: TamDungState allows Complete; LENH_BAO_TRI.Cancel blocks DaNghiemThu
    [Fact]
    public void WorkOrderState_TamDungAllowsComplete_AndDomainCancelBlocksDaNghiemThu()
    {
        var now = new DateTime(2026, 6, 1, 10, 0, 0);
        var registry = new WorkOrderStateRegistry();
        var wo = LENH_BAO_TRI.CreateIncident(
            "WO-ST-ALIGN-01", "TB-CNC-01", "YC-01", "Sửa lỗi", 1, now, now.AddHours(2), "NV002");

        wo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.TamDung);
        registry.Resolve(wo.TrangThaiLenh).EnsureCanComplete(wo);

        wo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.DaNghiemThu);
        Assert.Throws<InvalidStateTransitionException>(() => registry.Resolve(wo.TrangThaiLenh).EnsureCanCancel(wo));
        Assert.Throws<InvalidStateTransitionException>(() => wo.Cancel("Thử hủy lệnh đã nghiệm thu"));
    }

    // 23. Issue 1 (Fallback fault code): block typical lesson while LOI-CHUA-PHAN-LOAI, reassign with DaDuyet + audit, count & include non-closed reports
    [Fact]
    public async Task KnowledgeBaseService_ReassignFaultCode_BlocksFallbackTypicalLesson_AndCountsUnclassified()
    {
        var now = new DateTime(2026, 12, 23, 10, 0, 0);
        var repo = new FakeKnowledgeBaseRepository();
        var uow = new FakeUnitOfWork();
        var audit = new FakeAuditWriter();

        repo.FaultCodes[CmmsConstants.MaLoiHeThong.ChuaPhanLoai] = DANH_MUC_MA_LOI.CreateApproved(
            CmmsConstants.MaLoiHeThong.ChuaPhanLoai, "Sự cố chưa phân loại", "Dùng tạm",
            null, CmmsConstants.PhanHeKyThuat.Chung, CmmsConstants.NguonGocMaLoi.ThucTeXuong,
            null, null, null, "NV002", now);
        repo.FaultCodes["LOI-CHO-DUYET"] = DANH_MUC_MA_LOI.ProposeByTechnician(
            "LOI-CHO-DUYET", "Lỗi chờ duyệt", "Dấu hiệu",
            null, CmmsConstants.PhanHeKyThuat.CoKhi, CmmsConstants.NguonGocMaLoi.ThucTeXuong,
            null, null, null, "NV003", now);
        repo.FaultCodes["LOI-CHUAN-MOI"] = DANH_MUC_MA_LOI.CreateApproved(
            "LOI-CHUAN-MOI", "Lỗi van áp suất mới", "Áp suất dao động mạnh",
            "NHOM-TIEN-CNC", CmmsConstants.PhanHeKyThuat.ThuyLuc, CmmsConstants.NguonGocMaLoi.ManualNsx,
            2, "Xả khí đường dầu", "Kiểm tra van 3 tháng/lần", "NV002", now);

        var closedReport = BAO_CAO_SU_CO.Create(
            "WO-202612-001", CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            true, now.AddHours(-2), now.AddHours(-1),
            "Van rung mạnh", "Mòn lõi van", 80, "Thay lõi van", "NV003", baoCaoSuCoId: 101);
        var cancelledReport = BAO_CAO_SU_CO.Create(
            "WO-202612-002", CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            false, null, null, "Hỏng nhẹ", "Chưa rõ", 10, "Hủy lệnh", "NV003", baoCaoSuCoId: 102);
        repo.IncidentReports[101] = (closedReport, CmmsConstants.TrangThaiLenh.DaDong, false);
        repo.IncidentReports[102] = (cancelledReport, CmmsConstants.TrangThaiLenh.DaHuy, false);

        repo.ClosedKnowledgeRows.AddRange(
        [
            new KnowledgeReportRow(101, "WO-202612-001", "TB-CNC-01", "Máy CNC 01", "NHOM-TIEN-CNC", "Tiện CNC",
                CmmsConstants.MaLoiHeThong.ChuaPhanLoai, "Sự cố chưa phân loại", "Chung", true, now.AddHours(-2), now.AddHours(-1),
                "Van rung mạnh", "Mòn lõi van", "Thay lõi van", null, null, "NV003", "Lê Văn Ba", now, false, CmmsConstants.TrangThaiLenh.DaDong),
            new KnowledgeReportRow(103, "WO-202612-003", "TB-CNC-01", "Máy CNC 01", "NHOM-TIEN-CNC", "Tiện CNC",
                CmmsConstants.MaLoiHeThong.ChuaPhanLoai, "Sự cố chưa phân loại", "Chung", false, null, null,
                "Lỗi cảm biến mới", "Đứt dây tín hiệu", "Thay cáp tín hiệu", null, null, "NV003", "Lê Văn Ba", now, false, CmmsConstants.TrangThaiLenh.DaHoanThanh)
        ]);

        var svc = new KnowledgeBaseService(
            repo, uow, new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            new FakeDomainEventBus(), audit, [new FakeReportExporter()], new FixedTimeProvider(now));

        // 1) Tab Rà soát khi lọc LOI-CHUA-PHAN-LOAI phải thấy cả lệnh DaHoanThanh lẫn DaDong & trả UnclassifiedCount
        var reviewFallback = await svc.ReviewClosedIncidentReportsAsync(null, maLoiId: CmmsConstants.MaLoiHeThong.ChuaPhanLoai);
        Assert.True(reviewFallback.Success);
        Assert.Equal(2, reviewFallback.Data!.TotalMatched);
        Assert.Equal(1, reviewFallback.Data.UnclassifiedCount);
        Assert.Contains(reviewFallback.Data.Items, x => x.BaoCaoSuCoId == 103 && x.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaHoanThanh);

        // 2) Chặn gắn Bài học tiêu biểu khi đang mang LOI-CHUA-PHAN-LOAI
        var blockTypical = await svc.ToggleTypicalLessonAsync(101, true, "NV002", 3);
        Assert.False(blockTypical.Success);
        Assert.Contains(CmmsConstants.MaLoiHeThong.ChuaPhanLoai, blockTypical.Message);

        // 3) Chặn gán về chính LOI-CHUA-PHAN-LOAI, mã ChoDuyet, hoặc lệnh DaHuy
        Assert.False((await svc.ReassignIncidentFaultCodeAsync(101, new ReassignIncidentFaultCodeReq { MaLoiMoiId = CmmsConstants.MaLoiHeThong.ChuaPhanLoai }, "NV002", 3)).Success);
        Assert.False((await svc.ReassignIncidentFaultCodeAsync(101, new ReassignIncidentFaultCodeReq { MaLoiMoiId = "LOI-CHO-DUYET" }, "NV002", 3)).Success);
        Assert.False((await svc.ReassignIncidentFaultCodeAsync(102, new ReassignIncidentFaultCodeReq { MaLoiMoiId = "LOI-CHUAN-MOI" }, "NV002", 3)).Success);

        // 4) Gán lại mã chuẩn DaDuyet thành công -> bảo toàn trường cũ, ghi audit, giảm UnclassifiedCount về 0 & cho phép đưa vào tri thức
        var reassignOk = await svc.ReassignIncidentFaultCodeAsync(101, new ReassignIncidentFaultCodeReq
        {
            MaLoiMoiId = "LOI-CHUAN-MOI",
            GhiChu = "Chuẩn hóa sau rà soát định kỳ"
        }, "NV002", 3);
        Assert.True(reassignOk.Success, reassignOk.Message);
        Assert.Equal("LOI-CHUAN-MOI", closedReport.MaLoiChinhThucId);
        Assert.Equal("Van rung mạnh", closedReport.MoTaHuHong);
        Assert.Equal(80, closedReport.MucDoAnhHuongPhanTram);
        Assert.Equal("NV003", closedReport.NguoiLapBaoCaoId);
        Assert.Contains(audit.Entries, e => e.Action == CmmsConstants.LoaiThaoTacLog.PheDuyetMaLoi && e.Target == "BAO_CAO_SU_CO:101" && e.Detail.Contains("LOI-CHUAN-MOI"));
        Assert.Equal(0, await repo.CountUnclassifiedIncidentReportsAsync());

        var typicalAfterReassign = await svc.ToggleTypicalLessonAsync(101, true, "NV002", 3);
        Assert.True(typicalAfterReassign.Success, typicalAfterReassign.Message);
    }

    // 24. Issue 2 (BC1/BC5 & Dashboard): accumulate transferred hours, deduplicate reassigned WO count, expose unclassified count
    [Fact]
    public async Task BaoCaoAndDashboard_AccumulateTransferredHours_DeduplicateReassignedWo_AndReportUnclassifiedCount()
    {
        var now = new DateTime(2026, 12, 23, 10, 0, 0);
        var queryRepo = new FakeDashboardQueryRepository
        {
            UnclassifiedIncidentCount = 4,
            CompletedAssignments =
            [
                // KTV NV003 bị điều chuyển khỏi WO-01 (2.00h) rồi được giao lại chính WO-01 làm tiếp (3.00h) -> 1 lệnh, 5.00h
                ("NV003", "WO-01", 2.00m, "BP-BAOTRI", "Bộ phận Bảo trì", "Lê Văn Ba"),
                ("NV003", "WO-01", 3.00m, "BP-BAOTRI", "Bộ phận Bảo trì", "Lê Văn Ba"),
                // WO-02: NV003 làm 1.50h bị điều chuyển, NV004 làm tiếp 2.50h -> tổng 4.00h
                ("NV003", "WO-02", 1.50m, "BP-BAOTRI", "Bộ phận Bảo trì", "Lê Văn Ba"),
                ("NV004", "WO-02", 2.50m, "BP-BAOTRI", "Bộ phận Bảo trì", "Phạm Minh Đức")
            ]
        };

        var bcSvc = new BaoCaoService([new FakeReportExporter()], queryRepo, new FixedTimeProvider(now));
        var filter = new ReportFilterReq { TuNgay = new DateTime(2026, 12, 1), DenNgay = new DateTime(2026, 12, 31) };

        var bc1 = await bcSvc.GetBc1TongHopAsync(filter);
        Assert.True(bc1.Success);
        Assert.Equal(9.00m, bc1.Data!.TongGioCongKtv);

        var bc5 = await bcSvc.GetBc5KhoiLuongKtvAsync(filter);
        Assert.True(bc5.Success);
        var nv3 = Assert.Single(bc5.Data!.TheoKyThuatVien, x => x.NhanVienId == "NV003");
        Assert.Equal(2, nv3.SoLenhThamGia); // WO-01 và WO-02 (không đếm trùng WO-01)
        Assert.Equal(6.50m, nv3.TongGioCong);

        var nv4 = Assert.Single(bc5.Data.TheoKyThuatVien, x => x.NhanVienId == "NV004");
        Assert.Equal(1, nv4.SoLenhThamGia);
        Assert.Equal(2.50m, nv4.TongGioCong);

        var dept = Assert.Single(bc5.Data.TheoBoPhan);
        Assert.Equal(3, dept.SoLuotThamGia); // (NV003,WO-01), (NV003,WO-02), (NV004,WO-02)
        Assert.Equal(9.00m, dept.TongGioCong);

        var dashSvc = new DashboardService(queryRepo, new FakeEquipmentPort(), new FixedTimeProvider(now));
        var dash = await dashSvc.GetSummaryAsync();
        Assert.True(dash.Success);
        Assert.Equal(4, dash.Data!.SoBaoCaoChuaPhanLoai);
    }

    // 25. Regression B3: Chặn hủy lệnh DaHoanThanh khi đã có phiếu xuất dùng trừ tồn thật (DaXacNhanTruTon)
    [Fact]
    public async Task LenhBaoTriService_HuyLenh_BlocksCancellation_WhenConfirmedMaterialSlipExists()
    {
        var repo = new FakeLenhBaoTriRepository();
        var wo = CreateSampleWorkOrder("WO-CANCEL-GUARD-01");
        wo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.DaHoanThanh);
        repo.WorkOrders[wo.LenhBaoTriId] = wo;

        var uow = new FakeUnitOfWork();
        var khoPort = new FakeKhoInventoryPort { HasConfirmedSlips = true };
        var eventBus = new FakeDomainEventBus();
        var svc = new LenhBaoTriService(
            repo, uow, khoPort, new FakeEquipmentPort(), eventBus,
            new WorkOrderStateRegistry(), new DocumentSubmissionValidator(), new FakeAuditWriter(),
            new FixedTimeProvider(new DateTime(2026, 6, 1, 10, 0, 0)));

        var res = await svc.HuyLenhAsync(wo.LenhBaoTriId, new HuyLenhReq { LyDoHuy = "Thử hủy sau khi đã trừ tồn kho" });

        Assert.False(res.Success);
        Assert.Contains("DaXacNhanTruTon", res.Message);
        Assert.Equal(CmmsConstants.TrangThaiLenh.DaHoanThanh, wo.TrangThaiLenh);
        Assert.Empty(eventBus.PublishedEvents);
        Assert.Equal(0, uow.BeginCount);
    }

    // 26. Regression B9 + B11: Complete từ TamDung bảo toàn LyDoTamDung; KE_HOACH_BAO_TRI.UpdateSchedule cập nhật NgayBatDauApDung
    [Fact]
    public void DomainRegressions_CompleteFromPausedPreservesReason_AndPmUpdateScheduleUpdatesAnchorDate()
    {
        var start = new DateTime(2026, 6, 1, 8, 0, 0);
        var wo = CreateSampleWorkOrder("WO-PAUSE-DONE-01");
        wo.AssignTechnician("NV003", "NV002", start, start.AddHours(2), CmmsConstants.VaiTroTrongLenh.ThoChinh, start);
        wo.StartOrResume(start);
        wo.Pause("Chờ phụ tùng vòng bi");
        wo.Complete(start.AddHours(3));

        Assert.Equal(CmmsConstants.TrangThaiLenh.DaHoanThanh, wo.TrangThaiLenh);
        Assert.Equal("Chờ phụ tùng vòng bi", wo.LyDoTamDung);

        var plan = KE_HOACH_BAO_TRI.Create(
            "KH-ANCHOR-01", "PM định kỳ", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Thang, 1, 3, 60,
            new DateOnly(2026, 1, 15), new DateOnly(2026, 2, 15), null);
        plan.UpdateSchedule(
            "PM định kỳ mới", "CK-CNC-01", CmmsConstants.DonViChuKy.Thang, 1, 3, 60,
            new DateOnly(2026, 3, 31), "Đổi ngày neo cuối tháng", new DateOnly(2026, 1, 31));

        Assert.Equal(new DateOnly(2026, 1, 31), plan.NgayBatDauApDung);
        Assert.Equal(new DateOnly(2026, 3, 31), plan.NgayDenHanTiepTheo);
    }

    // 27. Regression B10 + Export filename: Chặn giới hạn NhomThietBiId lên LOI-CHUA-PHAN-LOAI và tên tệp xuất không bị '..xlsx'/'..pdf'
    [Fact]
    public async Task KnowledgeBaseAndBaoCao_BlockFallbackGroupRestriction_AndProduceSingleDotExportFilenames()
    {
        var now = new DateTime(2026, 12, 24, 9, 0, 0);
        var kbRepo = new FakeKnowledgeBaseRepository();
        kbRepo.FaultCodes[CmmsConstants.MaLoiHeThong.ChuaPhanLoai] = DANH_MUC_MA_LOI.CreateApproved(
            CmmsConstants.MaLoiHeThong.ChuaPhanLoai, "Sự cố chưa phân loại", "Dùng tạm",
            null, CmmsConstants.PhanHeKyThuat.Chung, CmmsConstants.NguonGocMaLoi.ThucTeXuong,
            null, null, null, "NV002", now);

        var realExporters = new IReportExporter[] { new ExcelReportExporter(), new PdfReportExporter() };
        var kbSvc = new KnowledgeBaseService(
            kbRepo, new FakeUnitOfWork(), new WeightedNaturalSearchStrategy(), new DocumentSubmissionValidator(),
            new FakeDomainEventBus(), new FakeAuditWriter(), realExporters, new FixedTimeProvider(now));

        var restrictRes = await kbSvc.ReviewFaultCodeAsync(
            CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            new FaultCodeApproveReq { PheDuyet = true, NhomThietBiId = "NHOM-TIEN-CNC" },
            "NV002", 3);
        Assert.False(restrictRes.Success);
        Assert.Null(kbRepo.FaultCodes[CmmsConstants.MaLoiHeThong.ChuaPhanLoai].NhomThietBiId);

        var kbXlsx = await kbSvc.ExportKnowledgeReportAsync("excel", null, null, null);
        Assert.True(kbXlsx.Success);
        Assert.EndsWith(".xlsx", kbXlsx.FileName);
        Assert.DoesNotContain("..", kbXlsx.FileName);

        var bcSvc = new BaoCaoService(realExporters, new FakeDashboardQueryRepository(), new FixedTimeProvider(now));
        var bc1Pdf = await bcSvc.ExportAsync("BC1", "pdf", new ReportFilterReq
        {
            TuNgay = new DateTime(2026, 12, 1),
            DenNgay = new DateTime(2026, 12, 31)
        });
        Assert.True(bc1Pdf.Ok);
        Assert.EndsWith(".pdf", bc1Pdf.FileName);
        Assert.DoesNotContain("..", bc1Pdf.FileName);
    }

    // 28. Regression S4: ClientNetworkHelper không cho phép client Internet/LAN giả mạo header CF-Connecting-IP/X-Forwarded-For
    [Fact]
    public void ClientNetworkHelper_IgnoresSpoofedProxyHeaders_FromNonLoopbackRemoteIp()
    {
        var internetCtx = new DefaultHttpContext();
        internetCtx.Connection.RemoteIpAddress = IPAddress.Parse("203.0.113.50");
        internetCtx.Request.Headers["CF-Connecting-IP"] = "127.0.0.1";
        internetCtx.Request.Headers["X-Forwarded-For"] = "192.168.1.10";

        var (ip1, src1) = ClientNetworkHelper.Resolve(internetCtx);
        Assert.Equal("203.0.113.50", ip1);
        Assert.Equal(CmmsConstants.NguonTruyCap.Internet, src1);

        var lanCtx = new DefaultHttpContext();
        lanCtx.Connection.RemoteIpAddress = IPAddress.Parse("192.168.1.50");
        lanCtx.Request.Headers["X-Forwarded-For"] = "203.113.152.10";

        var (ip2, src2) = ClientNetworkHelper.Resolve(lanCtx);
        Assert.Equal("192.168.1.50", ip2);
        Assert.Equal(CmmsConstants.NguonTruyCap.Lan, src2);

        // Kết nối từ loopback (cloudflared tunnel cục bộ) vẫn giải mã CF-Connecting-IP hợp lệ
        var tunnelCtx = new DefaultHttpContext();
        tunnelCtx.Connection.RemoteIpAddress = IPAddress.Loopback;
        tunnelCtx.Request.Headers["CF-Connecting-IP"] = "198.51.100.77";

        var (ip3, src3) = ClientNetworkHelper.Resolve(tunnelCtx);
        Assert.Equal("198.51.100.77", ip3);
        Assert.Equal(CmmsConstants.NguonTruyCap.Internet, src3);
    }
}
