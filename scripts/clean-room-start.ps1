<#
.SYNOPSIS
    Clean-room bootstrap script for OOP-CMMS (MI4090 / BTL HTTTQL 2026).
.DESCRIPTION
    Kiểm tra môi trường .NET, khôi phục appsettings.json từ appsettings.Example.json nếu chưa có,
    tùy chọn nạp lại MySQL DDL + seed_data.sql (hoặc kiểm chứng build + test cô lập + /health).
#>
[CmdletBinding()]
param(
    [switch]$InitDatabase,
    [string]$MySqlServer = "localhost",
    [int]$MySqlPort = 3306,
    [string]$MySqlUser = "root",
    [string]$DatabaseName = "cmms_db",
    [switch]$StartServer
)

$ErrorActionPreference = "Stop"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = "1"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$BackendDir = Join-Path $RepoRoot "CMMS.Backend"
$TestProj = Join-Path $RepoRoot "CMMS.Backend.Tests\CMMS.Backend.Tests.csproj"
$FrontendDir = Join-Path $RepoRoot "CMMS.Frontend"
$AppSettingsPath = Join-Path $BackendDir "appsettings.json"
$ExampleSettingsPath = Join-Path $BackendDir "appsettings.Example.json"

Write-Host "== OOP-CMMS Clean-Room Verification ==" -ForegroundColor Cyan
Write-Host "Repo root: $RepoRoot"

# 1. Verify .NET SDK
$dotnetVer = & dotnet --version
Write-Host "[1/5] .NET SDK: $dotnetVer" -ForegroundColor Green

# 2. Ensure local appsettings.json exists (without committing secrets)
if (-not (Test-Path $AppSettingsPath)) {
    Copy-Item $ExampleSettingsPath $AppSettingsPath
    Write-Warning "Đã tạo mới CMMS.Backend\appsettings.json từ appsettings.Example.json. Vui lòng cập nhật YOUR_MYSQL_PASSWORD trước khi chạy MySQL thật."
} else {
    Write-Host "[2/5] CMMS.Backend\appsettings.json đã sẵn sàng (gitignored)." -ForegroundColor Green
}

# 3. Optional MySQL cleanroom initialization
if ($InitDatabase) {
    $mysqlExe = Get-Command mysql -ErrorAction SilentlyContinue
    if (-not $mysqlExe) {
        throw "Không tìm thấy lệnh 'mysql' trong PATH để chạy -InitDatabase."
    }
    $ddl = Join-Path $RepoRoot "Database\create-database.sql"
    $seed = Join-Path $RepoRoot "Database\seed_data.sql"
    Write-Host "[DB] Đang chạy create-database.sql + seed_data.sql trên $MySqlServer`:$MySqlPort/$DatabaseName..." -ForegroundColor Yellow
    Get-Content $ddl -Raw -Encoding UTF8 | & $mysqlExe.Source -h $MySqlServer -P $MySqlPort -u $MySqlUser -p
    Get-Content $seed -Raw -Encoding UTF8 | & $mysqlExe.Source -h $MySqlServer -P $MySqlPort -u $MySqlUser -p $DatabaseName
}

# 4. Restore & Build Backend + check SPA assets
Write-Host "[3/5] Đang biên dịch Backend & Test suite..." -ForegroundColor Cyan
& dotnet build (Join-Path $RepoRoot "CMMS.slnx") --no-restore -m:1 --disable-build-servers
if ($LASTEXITCODE -ne 0) { throw "dotnet build thất bại." }

$assetsCount = (Get-ChildItem (Join-Path $BackendDir "wwwroot\assets") -File -ErrorAction SilentlyContinue | Measure-Object).Count
Write-Host "[3/5] Số tệp bundle frontend trong wwwroot/assets: $assetsCount" -ForegroundColor Green

# 5. Run isolated Unit Tests (không chạm DB thật)
Write-Host "[4/5] Đang chạy Unit tests cô lập (--filter Category=Unit)..." -ForegroundColor Cyan
& dotnet test $TestProj --no-build --filter "Category=Unit" -m:1 --disable-build-servers
if ($LASTEXITCODE -ne 0) { throw "Unit tests thất bại." }

if ($StartServer) {
    Write-Host "[5/5] Khởi chạy CMMS.Backend trên http://localhost:5189 và kiểm tra /health..." -ForegroundColor Cyan
    $proc = Start-Process -FilePath "dotnet" -ArgumentList @("run", "--project", $BackendDir, "--no-build", "--urls", "http://localhost:5189") -PassThru
    try {
        Start-Sleep -Seconds 3
        $health = Invoke-RestMethod -Uri "http://localhost:5189/health" -Method Get -TimeoutSec 5
        Write-Host "Health check OK: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
    } finally {
        if ($proc -and -not $proc.HasExited) {
            Stop-Process -Id $proc.Id -Force
        }
    }
} else {
    Write-Host "[5/5] Clean-room check hoàn tất! Dùng -StartServer để tự động chạy & kiểm tra GET /health." -ForegroundColor Green
}
