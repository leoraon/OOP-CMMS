using CMMS.Backend.Entities;
using CMMS.Shared.Enums;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Tests.Fixtures;

public sealed class TestDbContextHandle : IDisposable
{
    public SqliteConnection Connection { get; }
    public CmmsDbContext Db { get; }

    public TestDbContextHandle()
    {
        Connection = new SqliteConnection("DataSource=:memory:");
        Connection.Open();

        var options = new DbContextOptionsBuilder<CmmsDbContext>()
            .UseSqlite(Connection)
            .Options;

        Db = new CmmsDbContext(options);
        Db.Database.EnsureCreated();
        Seed(Db);
    }

    public static void Seed(CmmsDbContext db)
    {
        if (db.VAI_TRO.Any()) return;

        db.VAI_TRO.AddRange(
            VAI_TRO.Create(1, "Quản trị hệ thống"),
            VAI_TRO.Create(2, "Quản lý nhà máy"),
            VAI_TRO.Create(3, "Trưởng bộ phận bảo trì"),
            VAI_TRO.Create(4, "Kỹ thuật viên"),
            VAI_TRO.Create(5, "Người dùng thiết bị")
        );

        db.VAI_TRO_QUYEN.AddRange(
            VAI_TRO_QUYEN.Create(1, MaQuyen.USER_MANAGE),
            VAI_TRO_QUYEN.Create(1, MaQuyen.ROLE_MANAGE),
            VAI_TRO_QUYEN.Create(1, MaQuyen.SYSTEM_CONFIG),
            VAI_TRO_QUYEN.Create(1, MaQuyen.AUDIT_VIEW),
            VAI_TRO_QUYEN.Create(1, MaQuyen.BACKUP_EXECUTE),
            VAI_TRO_QUYEN.Create(2, MaQuyen.ACCOUNT_APPROVE),
            VAI_TRO_QUYEN.Create(2, MaQuyen.STOCK_ADJUST_APPROVE),
            VAI_TRO_QUYEN.Create(2, MaQuyen.REPORT_VIEW_ALL),
            VAI_TRO_QUYEN.Create(2, MaQuyen.KPI_MONITOR),
            VAI_TRO_QUYEN.Create(3, MaQuyen.DEVICE_MANAGE),
            VAI_TRO_QUYEN.Create(3, MaQuyen.REQUEST_APPROVE),
            VAI_TRO_QUYEN.Create(3, MaQuyen.WO_CREATE_DISPATCH),
            VAI_TRO_QUYEN.Create(3, MaQuyen.STOCK_PROPOSAL_CREATE),
            VAI_TRO_QUYEN.Create(3, MaQuyen.CHECKLIST_MANAGE),
            VAI_TRO_QUYEN.Create(3, MaQuyen.REPORT_MAINTENANCE_VIEW),
            VAI_TRO_QUYEN.Create(4, MaQuyen.WO_EXECUTE),
            VAI_TRO_QUYEN.Create(4, MaQuyen.CHECKLIST_RECORD),
            VAI_TRO_QUYEN.Create(4, MaQuyen.MATERIAL_DECLARE),
            VAI_TRO_QUYEN.Create(4, MaQuyen.INCIDENT_REPORT_CREATE),
            VAI_TRO_QUYEN.Create(5, MaQuyen.REQUEST_CREATE),
            VAI_TRO_QUYEN.Create(5, MaQuyen.WO_ACCEPTANCE_SIGN),
            VAI_TRO_QUYEN.Create(5, MaQuyen.DEVICE_STATUS_VIEW)
        );

        db.THU_VIEN_BIEU_MAU.AddRange(
            THU_VIEN_BIEU_MAU.Create("BM-01", "Sổ Lý Lịch Thiết Bị", "LyLichThietBi", "DOCX", "/bieu-mau/BM-01_So_Ly_Lich_Thiet_Bi.docx"),
            THU_VIEN_BIEU_MAU.Create("BM-02", "Phiếu Báo Hỏng", "BaoHong", "DOCX", "/bieu-mau/BM-02_Phieu_Bao_Hong.docx"),
            THU_VIEN_BIEU_MAU.Create("BM-03", "Mẫu Checklist", "Checklist", "PDF", "/bieu-mau/BM-03_Checklist_Bao_Tri.pdf"),
            THU_VIEN_BIEU_MAU.Create("BM-04", "Lệnh Bảo Trì", "LenhSuaChua", "DOCX", "/bieu-mau/BM-04_Lenh_Bao_Tri.docx"),
            THU_VIEN_BIEU_MAU.Create("BM-05", "Dự Trù Xuất Dùng", "DuTruXuatDung", "DOCX", "/bieu-mau/BM-05_Du_Tru_Xuat_Dung.docx"),
            THU_VIEN_BIEU_MAU.Create("BM-06", "Biên Bản Nghiệm Thu", "NghiemThuBanGiao", "PDF", "/bieu-mau/BM-06_Bien_Ban_Nghiem_Thu.pdf")
        );

        db.PHAN_XUONG_BO_PHAN.AddRange(
            new PHAN_XUONG_BO_PHAN { DonViId = "PX-COKHI", TenDonVi = "Phân xưởng Cơ khí", LoaiDonVi = "PhanXuong" },
            new PHAN_XUONG_BO_PHAN { DonViId = "DC-CNC-01", TenDonVi = "Dây chuyền CNC 01", DonViChaId = "PX-COKHI", LoaiDonVi = "DayChuyen" },
            new PHAN_XUONG_BO_PHAN { DonViId = "BP-BAOTRI", TenDonVi = "Bộ phận Bảo trì", LoaiDonVi = "BoPhanQuanLy" },
            new PHAN_XUONG_BO_PHAN { DonViId = "BP-QUANLY", TenDonVi = "Ban Giám đốc", LoaiDonVi = "BoPhanQuanLy" }
        );

        var seedNow = new DateTime(2026, 1, 1, 8, 0, 0);
        db.NHAN_VIEN.AddRange(
            NHAN_VIEN.Create("NV020", "Đinh Xuân Hùng", "0900000020", "hung@cmms.vn", "BP-QUANLY", "Admin IT", caLamViec: "HanhChinh"),
            NHAN_VIEN.Create("NV001", "Nguyễn Văn An", "0900000001", "an@cmms.vn", "BP-QUANLY", "Giám đốc", caLamViec: "HanhChinh"),
            NHAN_VIEN.Create("NV002", "Trần Đình Trọng", "0900000002", "trong@cmms.vn", "BP-BAOTRI", "Trưởng BP Bảo trì", caLamViec: "HanhChinh"),
            NHAN_VIEN.Create("NV003", "Lê Văn Ba", "0900000003", "ba@cmms.vn", "BP-BAOTRI", "KTV Cơ khí", chuyenNganh: "Cơ khí", bacTho: "6/7", caLamViec: "Ca 1"),
            NHAN_VIEN.Create("NV013", "Vũ Quốc Cường", "0900000013", "cuong@cmms.vn", "DC-CNC-01", "Công nhân CNC", caLamViec: "Ca 1")
        );

        const string placeholderHash = "$2a$12$e8YQ6zD5iF2N7uF7Q/E5y.v5A6sOqE.6i9nNf9qWj5sOqE6i9nNf9";
        db.TAI_KHOAN.AddRange(
            TAI_KHOAN.CreateActive("NV020", "admin.hung", placeholderHash, 1, seedNow, "NV020"),
            TAI_KHOAN.CreateActive("NV001", "manager.an", placeholderHash, 2, seedNow, "NV020"),
            TAI_KHOAN.CreateActive("NV002", "lead.trong", placeholderHash, 3, seedNow, "NV020"),
            TAI_KHOAN.CreateActive("NV003", "ktv.bale", placeholderHash, 4, seedNow, "NV020"),
            TAI_KHOAN.CreateActive("NV013", "op.cuong", placeholderHash, 5, seedNow, "NV020")
        );

        db.NHOM_THIET_BI.AddRange(
            new NHOM_THIET_BI { NhomThietBiId = "NHOM-TIEN-CNC", TenNhom = "Máy Tiện CNC", LaCumChiTiet = false },
            new NHOM_THIET_BI { NhomThietBiId = "NHOM-PHAY-CNC", TenNhom = "Máy Phay CNC", LaCumChiTiet = false },
            new NHOM_THIET_BI { NhomThietBiId = "NHOM-MAY-EP", TenNhom = "Máy Ép Thủy lực", LaCumChiTiet = false },
            new NHOM_THIET_BI { NhomThietBiId = "NHOM-NEN-KHI", TenNhom = "Máy Nén Khí", LaCumChiTiet = false },
            new NHOM_THIET_BI { NhomThietBiId = "CUM-SPINDLE", TenNhom = "Cụm Trục Chính", LaCumChiTiet = true }
        );

        db.CAU_HINH_MUC_UU_TIEN.AddRange(
            CAU_HINH_MUC_UU_TIEN.Create(1, "Khẩn cấp", 1, "#FF0000", 30),
            CAU_HINH_MUC_UU_TIEN.Create(2, "Cao", 2, "#FFA500", 120),
            CAU_HINH_MUC_UU_TIEN.Create(3, "Trung bình", 3, "#FFFF00", 480),
            CAU_HINH_MUC_UU_TIEN.Create(4, "Thấp", 4, "#008000", 1440)
        );

        db.DANH_MUC_MA_LOI.AddRange(
            DANH_MUC_MA_LOI.CreateApproved(
                "LOI-QUA-NHIET", "Quá nhiệt trục chính", "Nhiệt độ > 65 độ C",
                "NHOM-TIEN-CNC", CmmsConstants.PhanHeKyThuat.CoKhi, CmmsConstants.NguonGocMaLoi.ManualNsx, 1,
                "Dừng trục chính và kiểm tra hệ thống dầu làm mát", "Vệ sinh bộ giải nhiệt dầu định kỳ",
                "NV002", seedNow),
            DANH_MUC_MA_LOI.CreateApproved(
                "LOI-RO-RI-DAU", "Rò rỉ dầu", "Có dầu loang sàn máy",
                null, CmmsConstants.PhanHeKyThuat.ThuyLuc, CmmsConstants.NguonGocMaLoi.ManualNsx, 2,
                "Kiểm tra phớt chắn dầu và siết chặt khớp nối thủy lực", "Thay thế gioăng phớt theo giờ chạy máy",
                "NV002", seedNow)
        );

        db.THIET_BI.AddRange(
            new THIET_BI
            {
                ThietBiId = "TB-CNC-01", TenThietBi = "Máy Tiện CNC Doosan", NhomThietBiId = "NHOM-TIEN-CNC",
                ViTriLapDatId = "DC-CNC-01", BoPhanQuanLyId = "DC-CNC-01", Model = "Lynx 220", Serial = "SN-001",
                NhaSanXuat = "Doosan", NgayDuaVaoSuDung = new DateOnly(2023, 1, 15), ChuKyBaoTriKhuyenNghiNgay = 30,
                CongDungMoTa = "Tiện trục chính xác", TrangThaiVanHanh = "DangHoatDong",
                DuongDanAnh = "/anh-may/tb-cnc-01.jpg", DuongDanTaiLieu = "/tai-lieu/Lynx220_Manual.pdf"
            },
            new THIET_BI
            {
                ThietBiId = "CUM-SP-01", TenThietBi = "Cụm Spindle Doosan", ThietBiChaId = "TB-CNC-01", NhomThietBiId = "CUM-SPINDLE",
                ViTriLapDatId = "DC-CNC-01", BoPhanQuanLyId = "DC-CNC-01", Model = "SP-6K", Serial = "SN-SP-001",
                NhaSanXuat = "Doosan", NgayDuaVaoSuDung = new DateOnly(2023, 1, 15), ChuKyBaoTriKhuyenNghiNgay = 30,
                CongDungMoTa = "Trục chính tốc độ cao", TrangThaiVanHanh = "DangHoatDong"
            }
        );

        db.CHUYEN_MON_KTV.Add(CHUYEN_MON_KTV.Create("NV003", "NHOM-TIEN-CNC", "Chính"));

        db.MAU_CHECKLIST.Add(MAU_CHECKLIST.Create(
            "CK-CNC-01",
            "Checklist CNC Tiêu chuẩn",
            "NHOM-TIEN-CNC",
            null,
            [
                HANG_MUC_CHECKLIST.Create("CK-CNC-01", "Trục chính", "Đo nhiệt độ", "NhapSoDo", "40-80 độ C", 40, 80, "C", 1),
                HANG_MUC_CHECKLIST.Create("CK-CNC-01", "Bôi trơn", "Kiểm tra mức dầu", "Dat_KhongDat", "Đủ vạch", null, null, null, 2)
            ]));

        db.PHU_TUNG.AddRange(
            new PHU_TUNG { PhuTungId = "PT-VB-6205", TenPhuTung = "Vòng bi NSK 6205", LoaiPhuTung = "CoKhi", QuyCach = "25x52x15", DonViTinh = "Cái", SoLuongTonHienCo = 10, SoLuongDangDuTru = 0, MucTonToiThieu = 7 },
            new PHU_TUNG { PhuTungId = "PT-DAU-VG68", TenPhuTung = "Dầu rãnh trượt VG68", LoaiPhuTung = "TieuHao", QuyCach = "Can 20L", DonViTinh = "Lít", SoLuongTonHienCo = 50, SoLuongDangDuTru = 0, MucTonToiThieu = 10 }
        );

        db.DINH_MUC_LINH_KIEN.Add(new DINH_MUC_LINH_KIEN
        {
            ThietBiId = "TB-CNC-01", PhuTungId = "PT-VB-6205", SoLuongDinhMuc = 2, ThayTheDinhKy = true, ViTriLapDat = "Đầu trục"
        });

        db.SaveChanges();
    }

    public void Dispose()
    {
        Db.Dispose();
        Connection.Dispose();
    }
}
