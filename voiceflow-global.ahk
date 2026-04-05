; ═══════════════════════════════════════════════════════════════════════════
; VoiceFlow Global Shortcut (AutoHotkey v2)
; ═══════════════════════════════════════════════════════════════════════════
;
; Systemweiter Alt+Y Handler für VoiceFlow Spracheingabe.
; Funktioniert in jeder Anwendung: Terminal, VS Code, Notepad, etc.
;
; ── Voraussetzungen ───────────────────────────────────────────────────────
;   1. AutoHotkey v2 installieren: https://www.autohotkey.com/
;      → Download → v2.0 → Installer ausführen
;   2. Chrome mit VoiceFlow-Extension installiert
;   3. VoiceFlow Diktat-Fenster einmal öffnen (Extension Popup → "Diktat-Fenster öffnen")
;
; ── Autostart einrichten ──────────────────────────────────────────────────
;   1. Win+R → "shell:startup" eingeben → Enter
;   2. Rechtsklick → Neu → Verknüpfung
;   3. Ziel: Pfad zu dieser Datei (z.B. C:\Users\...\voiceflow\voiceflow-global.ahk)
;   4. Name: "VoiceFlow Global"
;   → Script startet automatisch bei jedem Windows-Start
;
; ── Benutzung ─────────────────────────────────────────────────────────────
;   Alt+Y (1×) → Merkt aktives Fenster, wechselt zu VoiceFlow, startet Diktat
;   Alt+Y (2×) → Stoppt Diktat, wechselt zurück, fügt Text ein (Ctrl+V)
;
; ═══════════════════════════════════════════════════════════════════════════

#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent

; ── Configuration ─────────────────────────────────────────────────────────

DICTATION_TITLE  := "VoiceFlow Diktat"   ; Window title to match (partial)
CLIPBOARD_WAIT   := 600                   ; ms — wait for clipboard after stop
PASTE_DELAY      := 200                   ; ms — wait after window switch before paste

; ── State ─────────────────────────────────────────────────────────────────

isRecording := false
prevWindow  := 0

; ── Init ──────────────────────────────────────────────────────────────────

SetTitleMatchMode(2)
EnsureIcons()
SetupTray()
UpdateState("ready")

; ── Hotkey ($ = keyboard hook, prevents self-triggering via SendInput) ────

$!y::ToggleVoiceFlow()

; ══════════════════════════════════════════════════════════════════════════
; Core Logic
; ══════════════════════════════════════════════════════════════════════════

ToggleVoiceFlow() {
    global isRecording
    isRecording ? StopAndPaste() : StartRecording()
}

StartRecording() {
    global isRecording, prevWindow

    prevWindow := WinGetID("A")

    hwnd := FindDictationWindow()
    if !hwnd {
        ShowTip("VoiceFlow Diktat-Fenster nicht gefunden!`nBitte in Chrome öffnen (Extension Popup).")
        return
    }

    WinActivate(hwnd)
    if !WinWaitActive(hwnd, , 2) {
        ShowTip("Fenster konnte nicht aktiviert werden.")
        return
    }
    Sleep(150)
    SendInput("!y")

    isRecording := true
    UpdateState("recording")
}

StopAndPaste() {
    global isRecording, prevWindow, CLIPBOARD_WAIT, PASTE_DELAY

    hwnd := FindDictationWindow()
    if hwnd {
        WinActivate(hwnd)
        if WinWaitActive(hwnd, , 2)
            Sleep(150)
        SendInput("!y")
    }

    Sleep(CLIPBOARD_WAIT)

    if prevWindow {
        try {
            WinActivate(prevWindow)
            WinWaitActive(prevWindow, , 2)
        }
        Sleep(PASTE_DELAY)
        SendInput("^v")
    }

    isRecording := false
    prevWindow := 0
    UpdateState("ready")
}

FindDictationWindow() {
    global DICTATION_TITLE
    hwnd := WinExist(DICTATION_TITLE " ahk_exe chrome.exe")
    if hwnd
        return hwnd
    hwnd := WinExist(DICTATION_TITLE)
    if hwnd
        return hwnd
    hwnd := WinExist("dictation.html ahk_exe chrome.exe")
    if hwnd
        return hwnd
    return WinExist("dictation.html")
}

ShowTip(text) {
    ToolTip(text)
    SetTimer(() => ToolTip(), -3000)
}

; ══════════════════════════════════════════════════════════════════════════
; Tray Icon & Menu
; ══════════════════════════════════════════════════════════════════════════

SetupTray() {
    tray := A_TrayMenu
    tray.Delete()
    tray.Add("VoiceFlow Global (Alt+Y)", (name, pos, menu) => 0)
    tray.Disable("VoiceFlow Global (Alt+Y)")
    tray.Add()
    tray.Add("Beenden", (name, pos, menu) => ExitApp())
}

UpdateState(state) {
    greenIco := A_ScriptDir "\voiceflow-tray-green.ico"
    redIco   := A_ScriptDir "\voiceflow-tray-red.ico"
    if state = "recording" {
        try TraySetIcon(redIco)
        A_IconTip := "VoiceFlow — Aufnahme läuft"
    } else {
        try TraySetIcon(greenIco)
        A_IconTip := "VoiceFlow — Bereit"
    }
}

; ══════════════════════════════════════════════════════════════════════════
; Icon Generation (first run only — creates .ico files via PowerShell)
; ══════════════════════════════════════════════════════════════════════════

EnsureIcons() {
    greenIco := A_ScriptDir "\voiceflow-tray-green.ico"
    redIco   := A_ScriptDir "\voiceflow-tray-red.ico"
    if FileExist(greenIco) && FileExist(redIco)
        return

    psFile := A_Temp "\vf_create_icons.ps1"
    try FileDelete(psFile)

    ps := "
(LTrim
Add-Type -AssemblyName System.Drawing
function New-CircleIcon([string]$outPath, [int]$r, [int]$g, [int]$b) {
    $bmp = New-Object System.Drawing.Bitmap(16, 16)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $color = [System.Drawing.Color]::FromArgb(255, $r, $g, $b)
    $brush = New-Object System.Drawing.SolidBrush($color)
    $gfx.FillEllipse($brush, 1, 1, 14, 14)
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(60, 0, 0, 0), 0.8)
    $gfx.DrawEllipse($pen, 1, 1, 14, 14)
    $pen.Dispose(); $brush.Dispose(); $gfx.Dispose()
    $hIcon = $bmp.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($hIcon)
    $fs = [System.IO.File]::Create($outPath)
    $icon.Save($fs)
    $fs.Close(); $icon.Dispose(); $bmp.Dispose()
}
)"
    ps .= "`n" . 'New-CircleIcon "' . greenIco . '" 34 197 94'
    ps .= "`n" . 'New-CircleIcon "' . redIco . '" 239 68 68'

    FileAppend(ps, psFile, "UTF-8-RAW")
    RunWait('powershell -NoProfile -ExecutionPolicy Bypass -File "' . psFile . '"', , "Hide")
    try FileDelete(psFile)
}
