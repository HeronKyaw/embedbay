<#
.SYNOPSIS
  Generates crisp 2x HiDPI 24-bit Windows BMP installer assets for Emvect (NSIS + WiX).
.DESCRIPTION
  Produces 2x HiDPI bitmaps matching the exact aspect ratios required by Tauri v2's
  NSIS and WiX bundlers, styled for clean white/light Windows installer dialogs with
  Emvect's Deep Harbor Charcoal (#090C12 / #10151F) + Bay Teal (#14B8A6 / #38BDF8)
  branding from frontend/app/styles/theme.css and installer/icons/icon.png.

  Outputs (2x native HiDPI, 24-bit uncompressed BMP):
    - installer/windows/nsis/sidebar.bmp  (328 x 628, 2x of 164 x 314)
    - installer/windows/nsis/header.bmp   (300 x 114, 2x of 150 x 57)
    - installer/windows/wix/dialog.bmp    (986 x 624, 2x of 493 x 312)
    - installer/windows/wix/banner.bmp    (986 x 116, 2x of 493 x 58)
#>

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$IconPath = Join-Path $RepoRoot "installer\icons\icon.png"
$NsisDir  = Join-Path $RepoRoot "installer\windows\nsis"
$WixDir   = Join-Path $RepoRoot "installer\windows\wix"

if (-not (Test-Path $IconPath)) {
    throw "Missing source icon: $IconPath"
}

New-Item -ItemType Directory -Force -Path $NsisDir | Out-Null
New-Item -ItemType Directory -Force -Path $WixDir  | Out-Null

# Emvect Design Tokens (frontend/app/styles/theme.css)
$ColorBgCanvas      = [System.Drawing.Color]::FromArgb(255, 0x09, 0x0C, 0x12) # #090C12
$ColorBgSurface     = [System.Drawing.Color]::FromArgb(255, 0x10, 0x15, 0x1F) # #10151F
$ColorTextPrimary   = [System.Drawing.Color]::FromArgb(255, 0xF1, 0xF5, 0xF9) # #F1F5F9
$ColorTextSecondary = [System.Drawing.Color]::FromArgb(255, 0x94, 0xA3, 0xB8) # #94A3B8
$ColorAccentTeal    = [System.Drawing.Color]::FromArgb(255, 0x14, 0xB8, 0xA6) # #14B8A6
$ColorAccentTealHi  = [System.Drawing.Color]::FromArgb(255, 0x2D, 0xD4, 0xBF) # #2DD4BF
$ColorAccentSky     = [System.Drawing.Color]::FromArgb(255, 0x38, 0xBD, 0xF8) # #38BDF8
$ColorWhite         = [System.Drawing.Color]::FromArgb(255, 0xFF, 0xFF, 0xFF) # #FFFFFF

function New-HighQualityGraphics {
    param([System.Drawing.Bitmap]$Bitmap)
    $g = [System.Drawing.Graphics]::FromImage($Bitmap)
    $g.SmoothingMode      = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.InterpolationMode  = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode    = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.TextRenderingHint  = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    return $g
}

function Save-24BitBmp {
    param(
        [System.Drawing.Bitmap]$Source,
        [string]$OutPath
    )
    $w = $Source.Width
    $h = $Source.Height
    $bmp24 = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = New-HighQualityGraphics -Bitmap $bmp24
    try {
        $g.DrawImage($Source, 0, 0, $w, $h)
    } finally {
        $g.Dispose()
    }
    try {
        $bmp24.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Bmp)
    } finally {
        $bmp24.Dispose()
    }
    Write-Host "Generated $OutPath ($($w)x$($h), 24-bit BMP)"
}

function Draw-RadialGlow {
    param(
        [System.Drawing.Graphics]$Graphics,
        [float]$CenterX,
        [float]$CenterY,
        [float]$Radius,
        [System.Drawing.Color]$CenterColor
    )
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddEllipse(($CenterX - $Radius), ($CenterY - $Radius), ($Radius * 2), ($Radius * 2))
    $brush = New-Object System.Drawing.Drawing2D.PathGradientBrush($path)
    $brush.CenterPoint = New-Object System.Drawing.PointF($CenterX, $CenterY)
    $brush.CenterColor = $CenterColor
    $brush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, $CenterColor.R, $CenterColor.G, $CenterColor.B))
    $Graphics.FillPath($brush, $path)
    $brush.Dispose()
    $path.Dispose()
}

function Draw-SubtleGrid {
    param(
        [System.Drawing.Graphics]$Graphics,
        [int]$X,
        [int]$Y,
        [int]$Width,
        [int]$Height,
        [int]$Step,
        [System.Drawing.Color]$LineColor
    )
    $pen = New-Object System.Drawing.Pen($LineColor, 1.0)
    try {
        for ($gx = $X + $Step; $gx -lt ($X + $Width); $gx += $Step) {
            $Graphics.DrawLine($pen, $gx, $Y, $gx, ($Y + $Height))
        }
        for ($gy = $Y + $Step; $gy -lt ($Y + $Height); $gy += $Step) {
            $Graphics.DrawLine($pen, $X, $gy, ($X + $Width), $gy)
        }
    } finally {
        $pen.Dispose()
    }
}

function Draw-BrandSidebarPanel {
    param(
        [System.Drawing.Graphics]$Graphics,
        [System.Drawing.Image]$Icon,
        [int]$Width,
        [int]$Height
    )

    # Vertical Deep Harbor Charcoal gradient
    $bgRect = New-Object System.Drawing.Rectangle(0, 0, $Width, $Height)
    $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point(0, 0)),
        (New-Object System.Drawing.Point(0, $Height)),
        $ColorBgCanvas,
        $ColorBgSurface
    )
    $Graphics.FillRectangle($bgBrush, $bgRect)
    $bgBrush.Dispose()

    # Subtle architectural vector grid
    Draw-SubtleGrid -Graphics $Graphics -X 0 -Y 0 -Width $Width -Height $Height -Step 40 -LineColor ([System.Drawing.Color]::FromArgb(22, 0x38, 0xBD, 0xF8))

    # Top teal glow + lower sky glow
    Draw-RadialGlow -Graphics $Graphics -CenterX ($Width * 0.5) -CenterY ($Height * 0.30) -Radius ($Width * 0.72) -CenterColor ([System.Drawing.Color]::FromArgb(62, 0x14, 0xB8, 0xA6))
    Draw-RadialGlow -Graphics $Graphics -CenterX ($Width * 0.85) -CenterY ($Height * 0.82) -Radius ($Width * 0.58) -CenterColor ([System.Drawing.Color]::FromArgb(34, 0x38, 0xBD, 0xF8))

    # Top Bay Teal -> Sky brand bar
    $topBarBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point(0, 0)),
        (New-Object System.Drawing.Point($Width, 0)),
        $ColorAccentTeal,
        $ColorAccentSky
    )
    $Graphics.FillRectangle($topBarBrush, 0, 0, $Width, 6)
    $topBarBrush.Dispose()

    # Crisp Emvect icon centered
    $iconSize = [int]([Math]::Round($Width * 0.50))
    $iconX = [int]([Math]::Round(($Width - $iconSize) / 2.0))
    $iconY = [int]([Math]::Round($Height * 0.19))
    $Graphics.DrawImage($Icon, $iconX, $iconY, $iconSize, $iconSize)

    # Bold Wordmark: "Emvect"
    $sfCenter = New-Object System.Drawing.StringFormat
    $sfCenter.Alignment = [System.Drawing.StringAlignment]::Center
    $sfCenter.LineAlignment = [System.Drawing.StringAlignment]::Near

    $titleFont = New-Object System.Drawing.Font("Segoe UI", 32, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $titleBrush = New-Object System.Drawing.SolidBrush($ColorTextPrimary)
    $titleY = $iconY + $iconSize + 24
    $titleRect = New-Object System.Drawing.RectangleF(0, $titleY, $Width, 44)
    $Graphics.DrawString("Emvect", $titleFont, $titleBrush, $titleRect, $sfCenter)
    $titleFont.Dispose()
    $titleBrush.Dispose()

    # Teal-to-sky accent divider
    $divW = 84
    $divH = 4
    $divX = [int](($Width - $divW) / 2)
    $divY = $titleY + 48
    $divEnd = $divX + $divW
    $divBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point($divX, $divY)),
        (New-Object System.Drawing.Point($divEnd, $divY)),
        $ColorAccentTealHi,
        $ColorAccentSky
    )
    $Graphics.FillRectangle($divBrush, $divX, $divY, $divW, $divH)
    $divBrush.Dispose()

    # Crisp Tagline
    $subFont = New-Object System.Drawing.Font("Segoe UI", 17, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $subBrush = New-Object System.Drawing.SolidBrush($ColorTextSecondary)
    $subRect = New-Object System.Drawing.RectangleF(16, ($divY + 18), ($Width - 32), 54)
    $Graphics.DrawString("Local Vector DB`nManager & Explorer", $subFont, $subBrush, $subRect, $sfCenter)
    $subFont.Dispose()
    $subBrush.Dispose()
    $sfCenter.Dispose()

    # Decorative vector embedding bars near bottom
    $barY = $Height - 62
    $barTeal  = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(165, 0x14, 0xB8, 0xA6))
    $barSky   = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(165, 0x38, 0xBD, 0xF8))
    $barMuted = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(120, 0x2B, 0x37, 0x4D))
    $Graphics.FillRectangle($barTeal, 44, $barY, 64, 6)
    $Graphics.FillRectangle($barSky, 118, $barY, 38, 6)
    $Graphics.FillRectangle($barMuted, 166, $barY, 72, 6)
    $Graphics.FillRectangle($barMuted, 44, ($barY + 16), 104, 6)
    $Graphics.FillRectangle($barTeal, 158, ($barY + 16), 54, 6)
    $barTeal.Dispose()
    $barSky.Dispose()
    $barMuted.Dispose()

    # Crisp Bay Teal -> Sky right edge separating dark sidebar from white content pane
    $edgeX = $Width - 4
    $edgeBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point($edgeX, 0)),
        (New-Object System.Drawing.Point($edgeX, $Height)),
        $ColorAccentTeal,
        $ColorAccentSky
    )
    $Graphics.FillRectangle($edgeBrush, $edgeX, 0, 4, $Height)
    $edgeBrush.Dispose()
}

function Draw-AngledHeaderBadge {
    param(
        [System.Drawing.Graphics]$Graphics,
        [System.Drawing.Image]$Icon,
        [int]$Width,
        [int]$Height,
        [int]$BadgeTopWidth,
        [int]$BadgeBottomWidth
    )

    # Pure white background matching native Windows NSIS & MSI light headers
    $Graphics.Clear($ColorWhite)

    # Angled Deep Harbor brand badge on right side
    $badgeTopX = $Width - $BadgeTopWidth
    $badgeBotX = $Width - $BadgeBottomWidth
    $badgePath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $badgePath.AddPolygon(@(
        (New-Object System.Drawing.Point($badgeTopX, 0)),
        (New-Object System.Drawing.Point($Width, 0)),
        (New-Object System.Drawing.Point($Width, $Height)),
        (New-Object System.Drawing.Point($badgeBotX, $Height))
    ))
    $badgeBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point($badgeBotX, 0)),
        (New-Object System.Drawing.Point($Width, $Height)),
        $ColorBgSurface,
        $ColorBgCanvas
    )
    $Graphics.FillPath($badgeBrush, $badgePath)
    $badgeBrush.Dispose()

    # Subtle teal glow behind icon inside badge
    $state = $Graphics.Save()
    $Graphics.SetClip($badgePath)
    Draw-RadialGlow -Graphics $Graphics -CenterX ($Width - 62) -CenterY ($Height / 2.0) -Radius 90 -CenterColor ([System.Drawing.Color]::FromArgb(65, 0x14, 0xB8, 0xA6))
    $Graphics.Restore($state)
    $badgePath.Dispose()

    # Angled Bay Teal accent edge
    $slantPen = New-Object System.Drawing.Pen($ColorAccentTeal, 4.0)
    $Graphics.DrawLine($slantPen, $badgeTopX, 0, $badgeBotX, $Height)
    $slantPen.Dispose()

    # Emvect icon + bold wordmark inside badge
    $iconSz = 68
    $iconX = $Width - $iconSz - 24
    $iconY = [int](($Height - $iconSz) / 2)
    $Graphics.DrawImage($Icon, $iconX, $iconY, $iconSz, $iconSz)

    $sfR = New-Object System.Drawing.StringFormat
    $sfR.Alignment = [System.Drawing.StringAlignment]::Far
    $sfR.LineAlignment = [System.Drawing.StringAlignment]::Center
    $font = New-Object System.Drawing.Font("Segoe UI", 26, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $textBrush = New-Object System.Drawing.SolidBrush($ColorTextPrimary)
    $textX = $badgeBotX + 12
    $textW = $iconX - $textX - 14
    $rect = New-Object System.Drawing.RectangleF($textX, 0, $textW, $Height)
    $Graphics.DrawString("Emvect", $font, $textBrush, $rect, $sfR)
    $font.Dispose()
    $textBrush.Dispose()
    $sfR.Dispose()

    # Bottom Bay Teal -> Sky accent rule
    $ruleY = $Height - 4
    $ruleBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point(0, $ruleY)),
        (New-Object System.Drawing.Point($Width, $ruleY)),
        $ColorAccentTeal,
        $ColorAccentSky
    )
    $Graphics.FillRectangle($ruleBrush, 0, $ruleY, $Width, 4)
    $ruleBrush.Dispose()
}

$IconImg = [System.Drawing.Image]::FromFile($IconPath)

try {
    # -------------------------------------------------------------------------
    # 1. NSIS Sidebar: 328 x 628 (2x HiDPI of 164 x 314)
    # -------------------------------------------------------------------------
    $nsisSidebar = New-Object System.Drawing.Bitmap(328, 628, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = New-HighQualityGraphics -Bitmap $nsisSidebar
    try {
        Draw-BrandSidebarPanel -Graphics $g -Icon $IconImg -Width 328 -Height 628
    } finally {
        $g.Dispose()
    }
    Save-24BitBmp -Source $nsisSidebar -OutPath (Join-Path $NsisDir "sidebar.bmp")
    $nsisSidebar.Dispose()

    # -------------------------------------------------------------------------
    # 2. NSIS Header: 300 x 114 (2x HiDPI of 150 x 57)
    #    White left edge blending seamlessly into NSIS's white header bar,
    #    with Emvect's angled Deep Harbor Charcoal + Bay Teal badge on the right.
    # -------------------------------------------------------------------------
    $nsisHeader = New-Object System.Drawing.Bitmap(300, 114, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = New-HighQualityGraphics -Bitmap $nsisHeader
    try {
        Draw-AngledHeaderBadge -Graphics $g -Icon $IconImg -Width 300 -Height 114 -BadgeTopWidth 236 -BadgeBottomWidth 268
    } finally {
        $g.Dispose()
    }
    Save-24BitBmp -Source $nsisHeader -OutPath (Join-Path $NsisDir "header.bmp")
    $nsisHeader.Dispose()

    # -------------------------------------------------------------------------
    # 3. WiX Dialog: 986 x 624 (2x HiDPI of 493 x 312)
    #    Left 328px: Deep Harbor Charcoal + Bay Teal brand sidebar.
    #    Right 658px: Pure white (#FFFFFF) matching standard MSI & NSIS pages.
    # -------------------------------------------------------------------------
    $dW = 986; $dH = 624; $sideW = 328
    $wixDialog = New-Object System.Drawing.Bitmap($dW, $dH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = New-HighQualityGraphics -Bitmap $wixDialog
    try {
        $g.Clear($ColorWhite)

        # Subtle top accent bar continuing onto right panel
        $topRightBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            (New-Object System.Drawing.Point($sideW, 0)),
            (New-Object System.Drawing.Point($dW, 0)),
            $ColorAccentSky,
            ([System.Drawing.Color]::FromArgb(20, 0x14, 0xB8, 0xA6))
        )
        $g.FillRectangle($topRightBrush, $sideW, 0, ($dW - $sideW), 6)
        $topRightBrush.Dispose()

        # Left dark sidebar clipped to $sideW
        $state = $g.Save()
        $g.SetClip((New-Object System.Drawing.Rectangle(0, 0, $sideW, $dH)))
        Draw-BrandSidebarPanel -Graphics $g -Icon $IconImg -Width $sideW -Height $dH
        $g.Restore($state)
    } finally {
        $g.Dispose()
    }
    Save-24BitBmp -Source $wixDialog -OutPath (Join-Path $WixDir "dialog.bmp")
    $wixDialog.Dispose()

    # -------------------------------------------------------------------------
    # 4. WiX Banner: 986 x 116 (2x HiDPI of 493 x 58)
    #    Matches NSIS header 1:1 — white text area + angled dark brand badge.
    # -------------------------------------------------------------------------
    $wixBanner = New-Object System.Drawing.Bitmap(986, 116, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = New-HighQualityGraphics -Bitmap $wixBanner
    try {
        Draw-AngledHeaderBadge -Graphics $g -Icon $IconImg -Width 986 -Height 116 -BadgeTopWidth 236 -BadgeBottomWidth 268
    } finally {
        $g.Dispose()
    }
    Save-24BitBmp -Source $wixBanner -OutPath (Join-Path $WixDir "banner.bmp")
    $wixBanner.Dispose()
} finally {
    $IconImg.Dispose()
}
