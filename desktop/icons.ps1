# Pixel Cat desktop-icon probe. Reads icon cells of the desktop through the shell COM path
# (IShellWindows -> IShellBrowser -> IShellView -> IFolderView). Prints one JSON line per pass. Read-only.
# With -Hwnd it also keeps the pet window at the very bottom of the z-order, directly above the desktop window (icons), twice a second.
# Usage: powershell -NoProfile -STA -File icons.ps1 [-Loop <seconds>] [-ParentPid <pid>] [-Hwnd <pet window handle>]
param([int]$Loop = 0, [int]$ParentPid = 0, [long]$Hwnd = 0)
$ErrorActionPreference = 'Stop'
$src = @'
using System;
using System.Runtime.InteropServices;
using System.Text;

[StructLayout(LayoutKind.Sequential)] public struct PT { public int x, y; }
[StructLayout(LayoutKind.Explicit, Size = 272)] public struct STRRET { [FieldOffset(0)] public uint uType; [FieldOffset(8)] public IntPtr p; }

[ComImport, Guid("85CB6900-4D95-11CF-960C-0080C7F4EE85"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
public interface IShellWindows {
  int Count { get; }
  [return: MarshalAs(UnmanagedType.IDispatch)] object Item(object index);
  [return: MarshalAs(UnmanagedType.IUnknown)] object _NewEnum();
  void Register([MarshalAs(UnmanagedType.IDispatch)] object pid, int hwnd, int swClass, out int cookie);
  void RegisterPending(int threadId, ref object loc, ref object root, int swClass, out int cookie);
  void Revoke(int cookie);
  void OnNavigate(int cookie, ref object loc);
  void OnActivated(int cookie, [MarshalAs(UnmanagedType.VariantBool)] bool active);
  [return: MarshalAs(UnmanagedType.IDispatch)] object FindWindowSW(ref object loc, ref object root, int swClass, out int hwnd, int options);
  void OnCreated(int cookie, [MarshalAs(UnmanagedType.IUnknown)] object punk);
  void ProcessAttachDetach([MarshalAs(UnmanagedType.VariantBool)] bool attach);
}
[ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IServProv { [return: MarshalAs(UnmanagedType.IUnknown)] object QueryService(ref Guid service, ref Guid riid); }
[ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellBrowser {
  [PreserveSig] int GetWindow(out IntPtr h);
  [PreserveSig] int ContextSensitiveHelp(int mode);
  [PreserveSig] int InsertMenusSB(IntPtr a, IntPtr b);
  [PreserveSig] int SetMenuSB(IntPtr a, IntPtr b, IntPtr c);
  [PreserveSig] int RemoveMenusSB(IntPtr a);
  [PreserveSig] int SetStatusTextSB(IntPtr a);
  [PreserveSig] int EnableModelessSB(int a);
  [PreserveSig] int TranslateAcceleratorSB(IntPtr a, short b);
  [PreserveSig] int BrowseObject(IntPtr a, uint b);
  [PreserveSig] int GetViewStateStream(uint a, out IntPtr b);
  [PreserveSig] int GetControlWindow(uint a, out IntPtr b);
  [PreserveSig] int SendControlMsg(uint a, uint b, IntPtr c, IntPtr d, out IntPtr e);
  [PreserveSig] int QueryActiveShellView([MarshalAs(UnmanagedType.IUnknown)] out object view);
}
[ComImport, Guid("CDE725B0-CCC9-4519-917E-325D72FAB4CE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFolderView {
  [PreserveSig] int GetCurrentViewMode(out uint m);
  [PreserveSig] int SetCurrentViewMode(uint m);
  [PreserveSig] int GetFolder(ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppv);
  [PreserveSig] int Item(int index, out IntPtr pidl);
  [PreserveSig] int ItemCount(uint flags, out int count);
  [PreserveSig] int Items(uint flags, ref Guid riid, out IntPtr ppv);
  [PreserveSig] int GetSelectionMarkedItem(out int i);
  [PreserveSig] int GetFocusedItem(out int i);
  [PreserveSig] int GetItemPosition(IntPtr pidl, out PT pt);
  [PreserveSig] int GetSpacing(out PT pt);
}
[ComImport, Guid("000214E6-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellFolder {
  [PreserveSig] int ParseDisplayName(IntPtr h, IntPtr bc, [MarshalAs(UnmanagedType.LPWStr)] string name, out uint eaten, out IntPtr pidl, ref uint attrs);
  [PreserveSig] int EnumObjects(IntPtr h, uint flags, out IntPtr e);
  [PreserveSig] int BindToObject(IntPtr pidl, IntPtr bc, ref Guid riid, out IntPtr ppv);
  [PreserveSig] int BindToStorage(IntPtr pidl, IntPtr bc, ref Guid riid, out IntPtr ppv);
  [PreserveSig] int CompareIDs(IntPtr l, IntPtr a, IntPtr b);
  [PreserveSig] int CreateViewObject(IntPtr h, ref Guid riid, out IntPtr ppv);
  [PreserveSig] int GetAttributesOf(uint n, ref IntPtr pidl, ref uint attrs);
  [PreserveSig] int GetUIObjectOf(IntPtr h, uint n, ref IntPtr pidl, ref Guid riid, IntPtr rgf, out IntPtr ppv);
  [PreserveSig] int GetDisplayNameOf(IntPtr pidl, uint flags, out STRRET s);
  [PreserveSig] int SetNameOf(IntPtr h, IntPtr pidl, [MarshalAs(UnmanagedType.LPWStr)] string name, uint flags, out IntPtr o);
}

public static class DI {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref PT p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string cls, string title);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] static extern int StrRetToBuf(ref STRRET s, IntPtr pidl, StringBuilder b, int n);
  [DllImport("ole32.dll")] static extern void CoTaskMemFree(IntPtr p);

  public static void Init() { try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); } catch { SetProcessDPIAware(); } }

  static string Esc(string s) {
    var b = new StringBuilder("\"");
    foreach (char c in s) { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32 || c > 126) b.AppendFormat("\\u{0:x4}", (int)c); else b.Append(c); }
    return b.Append('"').ToString();
  }
  static string Name(IShellFolder f, IntPtr pidl, uint flags) {
    STRRET s; if (f.GetDisplayNameOf(pidl, flags, out s) != 0) return "";
    var b = new StringBuilder(520); StrRetToBuf(ref s, pidl, b, b.Capacity); return b.ToString();
  }

  // The desktop list lives in Progman, or in a WorkerW window when a wallpaper slideshow is active.
  static IntPtr Holder; // top-level window (Progman or WorkerW) that holds the desktop list
  static IntPtr DefView() {
    Holder = FindWindow("Progman", null);
    IntPtr v = FindWindowEx(Holder, IntPtr.Zero, "SHELLDLL_DefView", null);
    for (IntPtr w = IntPtr.Zero; v == IntPtr.Zero; ) {
      w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null);
      if (w == IntPtr.Zero) break;
      v = FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null);
      if (v != IntPtr.Zero) Holder = w;
    }
    return v;
  }

  // Pet window z-order: directly above the desktop window (icons stay under the cat, every app window is over it).
  // Also restores it if "Show desktop" minimized it. Returns true when the order is right.
  public static bool Z(IntPtr pet) {
    if (DefView() == IntPtr.Zero) return false;
    if (IsIconic(pet)) ShowWindow(pet, 8); // SW_SHOWNA
    if (GetWindow(pet, 2) == Holder) return true; // GW_HWNDNEXT: the window right below the pet
    IntPtr above = GetWindow(Holder, 3); // GW_HWNDPREV: put the pet right after it, i.e. right above the desktop window
    SetWindowPos(pet, above, 0, 0, 0, 0, 0x13); // NOMOVE | NOSIZE | NOACTIVATE (above == 0 is HWND_TOP)
    return GetWindow(pet, 2) == Holder;
  }

  // One JSON object: pixel (physical) coordinates of each icon cell, on screen.
  public static string Run() {
    var sw = (IShellWindows)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39")));
    object loc = 0, root = null; int hwnd;
    object disp = sw.FindWindowSW(ref loc, ref root, 8, out hwnd, 1);
    var sp = (IServProv)disp;
    Guid top = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837"), ibr = typeof(IShellBrowser).GUID;
    var br = (IShellBrowser)sp.QueryService(ref top, ref ibr);
    object view; br.QueryActiveShellView(out view);
    IntPtr vw = DefView(), lv = vw == IntPtr.Zero ? IntPtr.Zero : FindWindowEx(vw, IntPtr.Zero, "SysListView32", null);
    bool visible = lv != IntPtr.Zero && IsWindowVisible(lv);
    var fv = (IFolderView)view;
    PT org = new PT(); ClientToScreen(vw, ref org);
    PT sp2; fv.GetSpacing(out sp2);
    int n; fv.ItemCount(2, out n);
    Guid isf = typeof(IShellFolder).GUID; object fo; fv.GetFolder(ref isf, out fo);
    var folder = (IShellFolder)fo;
    var o = new StringBuilder();
    o.Append("{\"visible\":").Append(visible ? "true" : "false").Append(",\"cell\":[").Append(sp2.x).Append(',').Append(sp2.y).Append("],\"icons\":[");
    bool first = true;
    for (int i = 0; i < n; i++) {
      IntPtr pidl; if (fv.Item(i, out pidl) != 0) continue;
      try {
        PT p; if (fv.GetItemPosition(pidl, out p) != 0) continue;
        string parse = Name(folder, pidl, 0x8000), disp2 = Name(folder, pidl, 0);
        bool bin = parse.Equals("::{645FF040-5081-101B-9F08-00AA002F954E}", StringComparison.OrdinalIgnoreCase);
        if (!first) o.Append(','); first = false;
        o.Append("{\"id\":").Append(Esc(parse)).Append(",\"n\":").Append(Esc(disp2)).Append(",\"x\":").Append(org.x + p.x).Append(",\"y\":").Append(org.y + p.y).Append(",\"bin\":").Append(bin ? "true" : "false").Append('}');
      } finally { CoTaskMemFree(pidl); }
    }
    return o.Append("]}").ToString();
  }
}
'@
Add-Type -TypeDefinition $src
[DI]::Init()
# Microphone in use = some app has LastUsedTimeStart set and LastUsedTimeStop 0 (Windows privacy consent store). Fails soft: missing key = false.
function Test-Mic {
  $stale = [DateTime]::UtcNow.AddHours(-12).ToFileTimeUtc() # a crashed app can leave Stop=0 forever: ignore starts older than 12 h
  $root = $null; $np = $null
  try {
    $root = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone')
    if (-not $root) { return $false }
    $np = $root.OpenSubKey('NonPackaged')
    $parents = @($root, $np)
    foreach ($p in $parents) {
      if (-not $p) { continue }
      $names = $p.GetSubKeyNames()
      if ($p -eq $root) { $names = $names | Where-Object { $_ -ne 'NonPackaged' } }
      foreach ($n in $names) {
        $k = $null
        try {
          if ($n -match 'Pixel.?Cat') { continue }
          $k = $p.OpenSubKey($n)
          if (-not $k) { continue }
          $st = [int64]$k.GetValue('LastUsedTimeStart', 0)
          if ($st -gt $stale -and [int64]$k.GetValue('LastUsedTimeStop', 0) -eq 0) { return $true }
        } catch { } finally { if ($k) { $k.Close() } }
      }
    }
  } catch { } finally { if ($np) { $np.Close() }; if ($root) { $root.Close() } }
  return $false
}
$micLast = $null
$tick = 0; $zok = $false; $probeEvery = [Math]::Max(1, $Loop * 2) # one tick = 0.5 s
while ($true) {
  if ($Hwnd -ne 0) {
    try { if ([DI]::Z([IntPtr]$Hwnd) -and -not $zok) { $zok = $true; [Console]::Out.WriteLine('{"z":true}') } } catch { }
  }
  if ($tick % 4 -eq 0) { # every 2 s; reported on change only
    $m = Test-Mic
    if ($m -ne $micLast) { $micLast = $m; [Console]::Out.WriteLine('{"mic":' + $(if ($m) { 'true' } else { 'false' }) + '}') }
  }
  if ($tick % $probeEvery -eq 0) {
    try { [Console]::Out.WriteLine([DI]::Run()) }
    catch { [Console]::Out.WriteLine('{"error":' + ($_.Exception.Message | ConvertTo-Json -Compress) + '}') }
  }
  if ($Loop -le 0 -and $Hwnd -eq 0) { break }
  Start-Sleep -Milliseconds 500
  $tick++
  if ($tick % 10 -eq 0 -and $ParentPid -gt 0 -and -not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) { break }
}
