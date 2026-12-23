<#
  make-icons-from-image.ps1 — Elizabeth Fitness App
  由插畫原圖產生 PWA 圖示（免安裝任何嘢，用 Windows 內建 System.Drawing）

  用法（喺專案根目錄）：
    powershell -ExecutionPolicy Bypass -File icons\make-icons-from-image.ps1
    powershell -ExecutionPolicy Bypass -File icons\make-icons-from-image.ps1 -Source "D:\art\elizabeth.png"

  輸出（覆蓋 icons\ 內同名檔案，檔名同 manifest.json 一致）：
    icon-192.png / icon-512.png / icon-maskable-512.png / apple-touch-icon.png

  設計：深海軍藍底 #14213d + 置中裁正方形插畫 + 圓形遮罩 + 黃銅雙圓環（#c9a24b / #e8d198）
#>
param(
  [string]$Source = '',
  # 插畫圓佔畫布邊長嘅比例（maskable 會細啲，留安全區）
  [double]$ArtPct = 0.92,
  [double]$MaskableArtPct = 0.80
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = $PSScriptRoot

if ([string]::IsNullOrWhiteSpace($Source)) {
  $candidates = @(
    (Join-Path $outDir 'elizabeth-source.png'),
    (Join-Path $outDir 'elizabeth-source.jpg')
  )
  foreach ($c in $candidates) {
    if (Test-Path -LiteralPath $c) { $Source = $c; break }
  }
}
if ([string]::IsNullOrWhiteSpace($Source)) {
  throw '搵唔到來源圖片，請用 -Source 指定路徑（例如 -Source "C:\Users\me\Downloads\e.png"）。'
}
if (-not (Test-Path -LiteralPath $Source)) {
  throw "來源圖片唔存在：$Source"
}

$bg      = [System.Drawing.Color]::FromArgb(255, 20, 33, 61)     # #14213d
$brass   = [System.Drawing.Color]::FromArgb(255, 201, 162, 75)   # #c9a24b
$brassHi = [System.Drawing.Color]::FromArgb(255, 232, 209, 152)  # #e8d198

$targets = @(
  @{ Name = 'icon-192.png';          Size = 192; Pct = $ArtPct },
  @{ Name = 'icon-512.png';          Size = 512; Pct = $ArtPct },
  @{ Name = 'icon-maskable-512.png'; Size = 512; Pct = $MaskableArtPct },
  @{ Name = 'apple-touch-icon.png';  Size = 180; Pct = $ArtPct }
)

$srcFull = (Resolve-Path -LiteralPath $Source).Path
$src = [System.Drawing.Image]::FromFile($srcFull)
$square = $null
try {
  Write-Host ("來源：" + $srcFull + "  (" + $src.Width + " x " + $src.Height + ")")

  # 1) 置中裁成正方形（原圖唔一定係正方形）
  $side = [Math]::Min($src.Width, $src.Height)
  $sx = [int][Math]::Floor(($src.Width - $side) / 2)
  $sy = [int][Math]::Floor(($src.Height - $side) / 2)

  $square = New-Object System.Drawing.Bitmap -ArgumentList @(
    $side, $side, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  )
  $gs = [System.Drawing.Graphics]::FromImage($square)
  try {
    $gs.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $dstRect = New-Object System.Drawing.Rectangle -ArgumentList @(0, 0, $side, $side)
    $srcRect = New-Object System.Drawing.Rectangle -ArgumentList @($sx, $sy, $side, $side)
    $gs.DrawImage($src, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  } finally {
    $gs.Dispose()
  }
  Write-Host ("裁切正方形：" + $side + " x " + $side)

  foreach ($t in $targets) {
    $size = [int]$t.Size
    $artD = $size * [double]$t.Pct

    $bmp = New-Object System.Drawing.Bitmap -ArgumentList @(
      $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    )
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
      $g.Clear($bg)

      # 2) 圓形遮罩裁插畫
      $artOffset = [single](($size - $artD) / 2)
      $path = New-Object System.Drawing.Drawing2D.GraphicsPath
      $path.AddEllipse($artOffset, $artOffset, [single]$artD, [single]$artD)
      $g.SetClip($path)
      $g.DrawImage($square, $artOffset, $artOffset, [single]$artD, [single]$artD)
      $g.ResetClip()
      $path.Dispose()

      # 3) 黃銅雙圓環（Art Nouveau 相框感）
      $outerW = [single]([Math]::Max(2, $size * 0.016))
      $penOuter = New-Object System.Drawing.Pen -ArgumentList @($brass, $outerW)
      $o = [single]($artOffset + $outerW / 2)
      $od = [single]($artD - $outerW)
      $g.DrawEllipse($penOuter, $o, $o, $od, $od)
      $penOuter.Dispose()

      $innerW = [single]([Math]::Max(1, $size * 0.005))
      $penInner = New-Object System.Drawing.Pen -ArgumentList @($brassHi, $innerW)
      $gap = [single]($size * 0.030)
      $io = [single]($artOffset + $gap)
      $id = [single]($artD - $gap * 2)
      if ($id -gt 0) { $g.DrawEllipse($penInner, $io, $io, $id, $id) }
      $penInner.Dispose()
    } finally {
      $g.Dispose()
    }

    $outPath = Join-Path $outDir $t.Name
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()

    Write-Host ("OK  " + $t.Name + "  " + $size + "x" + $size +
      "  插畫圓 " + [math]::Round($artD / $size * 100) + "%")
  }
} finally {
  if ($square) { $square.Dispose() }
  $src.Dispose()
}

Write-Host ("完成，圖示已寫入 " + $outDir)
