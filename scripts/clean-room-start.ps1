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
    Write-Warning "Đã tạo mới CMMS.Backend\appsettings.json từ appsettings.Example.json. Vui lòng cập nhật YOUR_MYSQL_PASSWORD và REPLACE_WITH_AT_LEAST_32_CHARS_JWT_SECRET_KEY trước khi chạy môi trường thật."
} else {
    Write-Host "[2/5] CMMS.Backend\appsettings.json đã sẵn sàng (gitignored)." -ForegroundColor Green
}

# 3. Optional MySQL cleanroom initialization
if ($InitDatabase) {
    $mysqlExe = Get-Command mysql -ErrorAction SilentlyContinue
    if (-not $mysqlExe) {
        throw "Không tìm thấy lệnh 'mysql' trong PATH để chạy -InitDatabase."
    }
    $ddl = (Resolve-Path (Join-Path $RepoRoot "Database\create-database.sql")).Path.Replace('\', '/')
    $seed = (Resolve-Path (Join-Path $RepoRoot "Database\seed_data.sql")).Path.Replace('\', '/')
    $secPwd = Read-Host -Prompt "Nhập mật khẩu MySQL cho user '$MySqlUser'" -AsSecureString
    $plainPwd = [System.Net.NetworkCredential]::new("", $secPwd).Password
    $env:MYSQL_PWD = $plainPwd
    try {
        Write-Host "[DB] Đang chạy create-database.sql + seed_data.sql trên $MySqlServer`:$MySqlPort/$DatabaseName (utf8mb4)..." -ForegroundColor Yellow
        & $mysqlExe.Source --default-character-set=utf8mb4 -h $MySqlServer -P $MySqlPort -u $MySqlUser -e "source $ddl"
        if ($LASTEXITCODE -ne 0) { throw "Chạy create-database.sql thất bại." }
        & $mysqlExe.Source --default-character-set=utf8mb4 -h $MySqlServer -P $MySqlPort -u $MySqlUser $DatabaseName -e "source $seed"
        if ($LASTEXITCODE -ne 0) { throw "Chạy seed_data.sql thất bại." }
    } finally {
        Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
        $plainPwd = $null
    }
}

# 4. Restore & Build Backend + check SPA assets
$SolutionPath = Join-Path $RepoRoot "CMMS.slnx"
Write-Host "[3/5] Đang restore & biên dịch Backend + Test suite..." -ForegroundColor Cyan
& dotnet restore $SolutionPath -m:1 --disable-build-servers
if ($LASTEXITCODE -ne 0) { throw "dotnet restore thất bại." }
& dotnet build $SolutionPath --no-restore -m:1 --disable-build-servers
if ($LASTEXITCODE -ne 0) { throw "dotnet build thất bại." }

$IndexHtmlPath = Join-Path $BackendDir "wwwroot\index.html"
$AssetsDir = Join-Path $BackendDir "wwwroot\assets"
$jsBundles = @(Get-ChildItem $AssetsDir -Filter "index-*.js" -File -ErrorAction SilentlyContinue)
$assetsCount = (Get-ChildItem $AssetsDir -File -ErrorAction SilentlyContinue | Measure-Object).Count
if (-not (Test-Path $IndexHtmlPath)) {
    throw "Thiếu CMMS.Backend\wwwroot\index.html."
}
$indexHtml = Get-Content $IndexHtmlPath -Raw -Encoding UTF8
if ($indexHtml -notmatch '/assets/(index-[^"]+\.js)') {
    throw "Không tìm thấy tham chiếu bundle index-*.js trong wwwroot/index.html."
}
$activeBundle = $Matches[1]
if (-not (Test-Path (Join-Path $AssetsDir $activeBundle))) {
    throw "Thiếu bundle frontend đang được tham chiếu: wwwroot/assets/$activeBundle"
}
if ($jsBundles.Count -gt 1) {
    Write-Warning "Phát hiện nhiều bundle JS trong wwwroot/assets ($($jsBundles.Name -join ', ')); bundle đang dùng là $activeBundle."
}
Write-Host "[3/5] Frontend bundle OK: wwwroot/assets/$activeBundle (tổng $assetsCount tệp assets)" -ForegroundColor Green

# 5. Run isolated Unit Tests (không chạm DB thật)
Write-Host "[4/5] Đang chạy Unit tests cô lập (--filter Category=Unit)..." -ForegroundColor Cyan
& dotnet test $TestProj --no-build --filter "Category=Unit" -m:1 --disable-build-servers
if ($LASTEXITCODE -ne 0) { throw "Unit tests thất bại." }

if ($StartServer) {
    Write-Host "[5/5] Khởi chạy CMMS.Backend trên http://localhost:5189 và kiểm tra /health..." -ForegroundColor Cyan
    $proc = Start-Process -FilePath "dotnet" -ArgumentList @("run", "--project", $BackendDir, "--no-build", "--urls", "http://localhost:5189") -PassThru
    try {
        $health = $null
        $deadline = (Get-Date).AddSeconds(20)
        while ((Get-Date) -lt $deadline) {
            if ($proc.HasExited) {
                throw "Tiến trình CMMS.Backend đã thoát sớm với mã $($proc.ExitCode)."
            }
            try {
                $health = Invoke-RestMethod -Uri "http://localhost:5189/health" -Method Get -TimeoutSec 2
                break
            } catch {
                Start-Sleep -Milliseconds 500
            }
        }
        if ($null -eq $health) {
            throw "Hết thời gian chờ (20s) nhưng GET http://localhost:5189/health chưa phản hồi."
        }
        Write-Host "Health check OK: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
    } finally {
        if ($proc -and -not $proc.HasExited) {
            Stop-Process -Id $proc.Id -Force
        }
    }
} else {
    Write-Host "[5/5] Clean-room check hoàn tất! Dùng -StartServer để tự động chạy & kiểm tra GET /health." -ForegroundColor Green
}
