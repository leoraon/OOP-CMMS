-- ============================================================
-- MIGRATION SCRIPT (KHÔNG PHÁ HỦY DỮ LIỆU): WEB CMMS AUDIT TRAIL
-- Dành cho CSDL cmms_db đã import sẵn trên MySQL 8.0+
-- Idempotent: có thể chạy lại nhiều lần mà không gây lỗi trùng cột/chỉ mục
-- ============================================================

SET NAMES utf8mb4;

SET @db_name := DATABASE();

-- 1. Bổ sung cột DiaChiIP nếu chưa tồn tại
SET @has_ip := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @db_name
      AND TABLE_NAME = 'NHAT_KY_HE_THONG'
      AND COLUMN_NAME = 'DiaChiIP'
);
SET @sql_ip := IF(
    @has_ip = 0,
    'ALTER TABLE `NHAT_KY_HE_THONG` ADD COLUMN `DiaChiIP` VARCHAR(45) NULL AFTER `ThoiDiem`',
    'SELECT ''Column DiaChiIP already exists'' AS Info'
);
PREPARE stmt_ip FROM @sql_ip;
EXECUTE stmt_ip;
DEALLOCATE PREPARE stmt_ip;

-- 2. Bổ sung cột NguonTruyCap nếu chưa tồn tại
SET @has_nguon := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @db_name
      AND TABLE_NAME = 'NHAT_KY_HE_THONG'
      AND COLUMN_NAME = 'NguonTruyCap'
);
SET @sql_nguon := IF(
    @has_nguon = 0,
    'ALTER TABLE `NHAT_KY_HE_THONG` ADD COLUMN `NguonTruyCap` VARCHAR(20) NOT NULL DEFAULT ''LAN'' AFTER `DiaChiIP`',
    'SELECT ''Column NguonTruyCap already exists'' AS Info'
);
PREPARE stmt_nguon FROM @sql_nguon;
EXECUTE stmt_nguon;
DEALLOCATE PREPARE stmt_nguon;

-- Chuẩn hóa dữ liệu cũ (có điều kiện khóa chính NhatKyId > 0 để tương thích Safe Update Mode của MySQL Workbench)
UPDATE `NHAT_KY_HE_THONG`
SET `NguonTruyCap` = 'LAN'
WHERE `NhatKyId` > 0
  AND (`NguonTruyCap` IS NULL OR `NguonTruyCap` NOT IN ('LAN', 'Internet'));

-- 3. Bổ sung ràng buộc CHECK CHK_NhatKy_NguonTruyCap nếu chưa tồn tại
SET @has_chk := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = @db_name
      AND TABLE_NAME = 'NHAT_KY_HE_THONG'
      AND CONSTRAINT_NAME = 'CHK_NhatKy_NguonTruyCap'
);
SET @sql_chk := IF(
    @has_chk = 0,
    'ALTER TABLE `NHAT_KY_HE_THONG` ADD CONSTRAINT `CHK_NhatKy_NguonTruyCap` CHECK (`NguonTruyCap` IN (''LAN'', ''Internet''))',
    'SELECT ''Constraint CHK_NhatKy_NguonTruyCap already exists'' AS Info'
);
PREPARE stmt_chk FROM @sql_chk;
EXECUTE stmt_chk;
DEALLOCATE PREPARE stmt_chk;

-- 4. Bổ sung chỉ mục IDX_NhatKy_Nguon_ThoiDiem nếu chưa tồn tại
SET @has_idx := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = @db_name
      AND TABLE_NAME = 'NHAT_KY_HE_THONG'
      AND INDEX_NAME = 'IDX_NhatKy_Nguon_ThoiDiem'
);
SET @sql_idx := IF(
    @has_idx = 0,
    'CREATE INDEX `IDX_NhatKy_Nguon_ThoiDiem` ON `NHAT_KY_HE_THONG` (`NguonTruyCap`, `ThoiDiem`)',
    'SELECT ''Index IDX_NhatKy_Nguon_ThoiDiem already exists'' AS Info'
);
PREPARE stmt_idx FROM @sql_idx;
EXECUTE stmt_idx;
DEALLOCATE PREPARE stmt_idx;

SELECT 'Migration Web Audit Trail hoàn tất (27 bảng 3NF).' AS Result;


-- ============================================================
-- PHẦN 2 (12/2026): ĐỒNG BỘ MÃ LỖI CHUẨN HÓA, HỌC LIỆU & CONCURRENCY (IDEMPOTENT)
-- ============================================================
DROP PROCEDURE IF EXISTS `sp_cmms_upgrade_2026_12`;
DELIMITER $$
CREATE PROCEDURE `sp_cmms_upgrade_2026_12`()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'DANH_MUC_MA_LOI' AND COLUMN_NAME = 'NhomThietBiId') THEN
        ALTER TABLE `DANH_MUC_MA_LOI`
            ADD COLUMN `NhomThietBiId` VARCHAR(30) NULL,
            ADD COLUMN `PhanHeKyThuat` VARCHAR(30) NOT NULL DEFAULT 'CoKhi',
            ADD COLUMN `NguonGocMaLoi` VARCHAR(30) NOT NULL DEFAULT 'ManualNSX',
            ADD COLUMN `MucUuTienMacDinhId` INT NULL,
            ADD COLUMN `HuongDanXuLyNhanh` TEXT NULL,
            ADD COLUMN `BienPhapPhongNguaChuan` TEXT NULL,
            ADD COLUMN `TrangThaiDuyet` VARCHAR(20) NOT NULL DEFAULT 'DaDuyet',
            ADD COLUMN `NguoiDeXuatId` VARCHAR(20) NULL,
            ADD COLUMN `NguoiDuyetId` VARCHAR(20) NULL,
            ADD COLUMN `NgayCapNhat` DATETIME NULL,
            ADD KEY `IDX_MaLoi_TrangThai_Nhom` (`TrangThaiDuyet`, `NhomThietBiId`, `PhanHeKyThuat`),
            ADD CONSTRAINT `FK_MaLoi_NhomThietBi` FOREIGN KEY (`NhomThietBiId`) REFERENCES `NHOM_THIET_BI` (`NhomThietBiId`) ON DELETE SET NULL ON UPDATE CASCADE,
            ADD CONSTRAINT `FK_MaLoi_MucUuTien` FOREIGN KEY (`MucUuTienMacDinhId`) REFERENCES `CAU_HINH_MUC_UU_TIEN` (`MucUuTienId`) ON DELETE SET NULL ON UPDATE CASCADE,
            ADD CONSTRAINT `FK_MaLoi_NguoiDeXuat` FOREIGN KEY (`NguoiDeXuatId`) REFERENCES `NHAN_VIEN` (`NhanVienId`) ON DELETE SET NULL ON UPDATE CASCADE,
            ADD CONSTRAINT `FK_MaLoi_NguoiDuyet` FOREIGN KEY (`NguoiDuyetId`) REFERENCES `NHAN_VIEN` (`NhanVienId`) ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'BAO_CAO_SU_CO' AND COLUMN_NAME = 'LaBaiHocTieuBieu') THEN
        ALTER TABLE `BAO_CAO_SU_CO`
            ADD COLUMN `LaBaiHocTieuBieu` TINYINT(1) NOT NULL DEFAULT 0,
            ADD KEY `IDX_BaoCaoSuCo_TieuBieu` (`LaBaiHocTieuBieu`, `MaLoiChinhThucId`);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'LENH_BAO_TRI' AND COLUMN_NAME = 'RowVersion') THEN
        ALTER TABLE `LENH_BAO_TRI` ADD COLUMN `RowVersion` INT NOT NULL DEFAULT 1;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'PHU_TUNG' AND COLUMN_NAME = 'RowVersion') THEN
        ALTER TABLE `PHU_TUNG` ADD COLUMN `RowVersion` INT NOT NULL DEFAULT 1;
    END IF;
END$$
DELIMITER ;
CALL `sp_cmms_upgrade_2026_12`();
DROP PROCEDURE IF EXISTS `sp_cmms_upgrade_2026_12`;
