// Hands files to other programs on this laptop. Nothing here talks to the internet.
//   Share.exe apps            says which of telegram and whatsapp are installed
//   Share.exe clip            puts files on the clipboard, ready to paste into a chat
//   Share.exe telegram        opens Telegram on its own "choose a chat" window with the files
//   Share.exe sheet           opens the share window of Windows
// The paths come in on standard input, one per line, in UTF-8. With "dry" as second word it only says what it would do.
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text;
using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer;
using Windows.Foundation;
using Windows.Storage;
using Clipboard = System.Windows.Forms.Clipboard;

static class Share {
  const string TELEGRAM = "TelegramMessengerLLP.TelegramDesktop_t4vj0pshhgkwm", TELEGRAM_APP = TELEGRAM + "!Telegram.TelegramDesktop.Store", WHATSAPP = "5319275A.WhatsAppDesktop_cv1g1gvanyjgm";

  [ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IActivation { [PreserveSig] int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string app, [MarshalAs(UnmanagedType.LPWStr)] string args, int options, out uint pid); }
  [ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")] class Activation { }
  [ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ITransfer { IntPtr GetForWindow(IntPtr window, ref Guid id); void ShowShareUIForWindow(IntPtr window); }
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);

  static void Say(string s) { var b = new UTF8Encoding(false).GetBytes(s + "\n"); using (var o = Console.OpenStandardOutput()) o.Write(b, 0, b.Length); }
  static bool Packaged(string family) { return Directory.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Packages", family)); }
  // Telegram from its own website lives in the person's profile, or where its links point to.
  static string TelegramExe() {
    string f = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Telegram Desktop", "Telegram.exe"); if (File.Exists(f)) return f;
    using (var k = Microsoft.Win32.Registry.ClassesRoot.OpenSubKey(@"tg\shell\open\command")) { var v = k == null ? null : k.GetValue("") as string; if (v != null && v.StartsWith("\"")) { f = v.Substring(1, Math.Max(0, v.IndexOf('"', 1) - 1)); if (File.Exists(f) && Path.GetFileName(f).Equals("Telegram.exe", StringComparison.OrdinalIgnoreCase)) return f; } }
    return null;
  }

  [STAThread] static int Main(string[] a) {
    string what = a.Length > 0 ? a[0] : ""; bool dry = a.Length > 1 && a[1] == "dry";
    try {
      if (what == "apps") { Say((TelegramExe() != null || Packaged(TELEGRAM) ? "telegram " : "") + (Packaged(WHATSAPP) ? "whatsapp" : "")); return 0; }
      var files = new List<string>(); using (var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false))) { string l; while ((l = r.ReadLine()) != null) if (l.Length > 0) { if (!Path.IsPathRooted(l) || !File.Exists(l)) { Console.Error.WriteLine("missing"); return 3; } files.Add(Path.GetFullPath(l)); } }
      if (files.Count == 0) return 2;
      if (what == "clip") { if (dry) { Say("clip " + files.Count); return 0; } Clip(files); return 0; }
      if (what == "telegram") {
        var s = new StringBuilder("-sendpath"); foreach (var f in files) s.Append(" \"").Append(f).Append('"'); if (s.Length > 30000) return 4; // Windows allows no longer command
        string exe = TelegramExe(); if (dry) { Say((exe ?? TELEGRAM_APP) + " " + s); return 0; }
        if (exe != null) { Process.Start(new ProcessStartInfo(exe, s.ToString()) { UseShellExecute = false }); return 0; }
        if (!Packaged(TELEGRAM)) return 5; AllowSetForegroundWindow(-1); uint pid; int hr = ((IActivation)new Activation()).ActivateApplication(TELEGRAM_APP, s.ToString(), 0, out pid); if (hr != 0) { Console.Error.WriteLine("0x" + hr.ToString("x8")); return 6; } return 0;
      }
      if (what == "sheet") { var w = new Sheet(files, dry); Application.Run(w); if (dry) Say("sheet " + w.Ready); return 0; }
      return 1;
    } catch (Exception e) { Console.Error.WriteLine(e.GetType().Name + " " + e.Message); return 9; }
  }

  static void Clip(List<string> files) {
    var list = new StringCollection(); list.AddRange(files.ToArray()); var d = new DataObject(); d.SetFileDropList(list); d.SetData("Preferred DropEffect", new MemoryStream(new byte[] { 1, 0, 0, 0 })); // a copy, never a move
    Clipboard.SetDataObject(d, true, 10, 80);
  }

  // The share window of Windows needs a window to belong to: an empty one, in the middle of the screen.
  class Sheet : Form {
    readonly List<string> files; readonly Timer end = new Timer(); DateTime shown; bool chosen; readonly bool dry; public int Ready;
    public Sheet(List<string> f, bool only) { files = f; dry = only; FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; var s = Screen.FromPoint(Cursor.Position).WorkingArea; Bounds = new System.Drawing.Rectangle(s.X + s.Width / 2 - 200, s.Y + s.Height / 2 - 200, 400, 400); Opacity = 0; Text = "Share"; }
    protected override bool ShowWithoutActivation { get { return dry; } }
    protected override void OnShown(EventArgs e) {
      base.OnShown(e); if (!dry) SetForegroundWindow(Handle); var items = new List<IStorageItem>(); foreach (var f in files) items.Add(Wait(StorageFile.GetFileFromPathAsync(f)));
      var t = (ITransfer)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager)); var id = new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C"); var p = t.GetForWindow(Handle, ref id); var m = (DataTransferManager)Marshal.GetObjectForIUnknown(p); Marshal.Release(p);
      TypedEventHandler<DataTransferManager, DataRequestedEventArgs> give = (s, q) => { var d = q.Request.Data; d.Properties.Title = files.Count == 1 ? Path.GetFileName(files[0]) : files.Count + " photos and videos"; d.SetStorageItems(items); d.RequestedOperation = DataPackageOperation.Copy; };
      m.DataRequested += give;
      TypedEventHandler<DataTransferManager, TargetApplicationChosenEventArgs> took = (s, q) => { chosen = true; };
      m.TargetApplicationChosen += took;
      Ready = items.Count; if (dry) { Close(); return; } t.ShowShareUIForWindow(Handle); shown = DateTime.Now;
      // The other program may still be reading the files after it was chosen, so this stays for a while then.
      end.Interval = 500; end.Tick += (s, q) => { double n = (DateTime.Now - shown).TotalSeconds; if (n > 600 || (chosen && n > 90) || (!chosen && n > 2 && ContainsFocus && ActiveForm == this)) Close(); }; end.Start();
    }
    static T Wait<T>(IAsyncOperation<T> o) { while (o.Status == AsyncStatus.Started) System.Threading.Thread.Sleep(5); return o.GetResults(); }
  }
}
