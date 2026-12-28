// Talks to phones over Windows Portable Devices (Android MTP and iPhone PTP).
// Protocol: one JSON object per line on stdin, one JSON object per line on stdout.
// The phone is opened read-only for everything except the "delete" command.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using MediaDevices;

static class PhoneBridge
{
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static readonly HashSet<string> Extensions = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        ".jpg",".jpeg",".png",".gif",".webp",".bmp",".heic",".heif",".avif",".dng",".tif",".tiff",
        ".mp4",".mov",".m4v",".3gp",".mkv",".webm",".avi" };
    static TextWriter Out;

    static void Send(Dictionary<string, object> o) { Out.WriteLine(Json.Serialize(o)); Out.Flush(); }
    static Dictionary<string, object> Msg(object id, string ev)
    { return new Dictionary<string, object> { { "id", id }, { "ev", ev } }; }
    static string Stamp(DateTime? d) { return d.HasValue ? d.Value.ToString("yyyy-MM-ddTHH:mm:ss") : null; }
    static string Try(Func<string> f) { try { return f(); } catch { return null; } }

    static int Main()
    {
        var utf8 = new UTF8Encoding(false);
        Out = new StreamWriter(Console.OpenStandardOutput(), utf8);
        var input = new StreamReader(Console.OpenStandardInput(), utf8);
        string line;
        while ((line = input.ReadLine()) != null)
        {
            if (line.Trim().Length == 0) continue;
            object id = null;
            try
            {
                var q = Json.Deserialize<Dictionary<string, object>>(line);
                id = q["id"];
                switch ((string)q["cmd"])
                {
                    case "devices": Devices(id); break;
                    case "scan": Scan(id, (string)q["device"]); break;
                    case "pull": Pull(id, q); break;
                    case "thumb": Thumb(id, q); break;
                    case "delete": Delete(id, q); break;
                    case "deleteMany": DeleteMany(id, q); break;
                    default: throw new Exception("Unknown command");
                }
            }
            catch (Exception e)
            {
                Drop(); // start the next request on a fresh connection
                var m = Msg(id, "error"); m["message"] = e.Message; m["type"] = e.GetType().Name; Send(m);
            }
        }
        return 0;
    }

    static IEnumerable<MediaDevice> Phones()
    {
        // USB sticks and card readers also show up as portable devices; they are not phones.
        return MediaDevice.GetDevices().Where(d => d.DeviceId.IndexOf("wpdbusenum", StringComparison.OrdinalIgnoreCase) < 0);
    }

    static MediaDevice Open(string deviceId, bool write)
    {
        var d = Phones().FirstOrDefault(x => x.DeviceId == deviceId);
        if (d == null) throw new Exception("DEVICE_GONE");
        d.Connect(write ? MediaDeviceAccess.GenericRead | MediaDeviceAccess.GenericWrite : MediaDeviceAccess.GenericRead,
                  MediaDeviceShare.Read | MediaDeviceShare.Write, false);
        return d;
    }

    // One connection is kept open between files; reconnecting for every photo is slow.
    static MediaDevice held; static string heldId;
    static MediaDevice Hold(string deviceId)
    {
        if (held != null && heldId == deviceId) return held;
        Drop(); held = Open(deviceId, false); heldId = deviceId; return held;
    }
    static void Drop() { if (held != null) try { held.Dispose(); } catch { } held = null; heldId = null; }

    // Looking a file up by path makes Windows list its whole folder again, every time. The phone's own id goes
    // straight to it. The id is trusted only if it still points at the same name and size.
    static MediaFileInfo ById(MediaDevice d, Dictionary<string, object> q)
    {
        object uid, size; if (!q.TryGetValue("uid", out uid) || string.IsNullOrEmpty(uid as string)) return null;
        try
        {
            var f = d.GetFileSystemInfoFromPersistentUniqueId((string)uid) as MediaFileInfo;
            if (f == null || f.Name != Path.GetFileName((string)q["path"])) return null;
            if (!q.TryGetValue("size", out size) || Convert.ToDecimal(f.Length) != Convert.ToDecimal(size)) return null;
            return f;
        }
        catch { return null; }
    }

    static void Devices(object id)
    {
        var list = new List<object>();
        foreach (var d in Phones())
        {
            var o = new Dictionary<string, object> { { "id", d.DeviceId } };
            string maker = Try(() => d.Manufacturer) ?? "";
            string name = Try(() => d.FriendlyName);
            if (string.IsNullOrEmpty(name)) name = Try(() => d.Description);
            bool ready = false; string model = null, serial = null;
            try
            {
                d.Connect(MediaDeviceAccess.GenericRead, MediaDeviceShare.Read | MediaDeviceShare.Write, false);
                model = Try(() => d.Model); serial = Try(() => d.SerialNumber);
                // A locked phone, or one in charge-only mode, connects but exposes no storage.
                ready = d.GetRootDirectory().EnumerateDirectories().Any();
            }
            catch { }
            finally { try { d.Disconnect(); } catch { } }
            o["name"] = string.IsNullOrEmpty(name) ? (model ?? "Phone") : name;
            o["model"] = model; o["serial"] = serial; o["maker"] = maker; o["ready"] = ready;
            o["os"] = maker.IndexOf("apple", StringComparison.OrdinalIgnoreCase) >= 0 ? "ios" : "android";
            list.Add(o);
        }
        var m = Msg(id, "done"); m["devices"] = list; Send(m);
    }

    static bool SkipDirectory(string full, string name)
    {
        if (name.StartsWith(".") || name.EndsWith("Stickers", StringComparison.OrdinalIgnoreCase)) return true;
        var p = full.Replace('/', '\\').TrimEnd('\\').ToLowerInvariant();
        return p.EndsWith("\\android\\data") || p.EndsWith("\\android\\obb");
    }

    static void Scan(object id, string deviceId)
    {
        using (var d = Open(deviceId, false))
        {
            var stack = new Stack<MediaDirectoryInfo>();
            stack.Push(d.GetRootDirectory());
            var batch = new List<object>(); int count = 0, dirs = 0, failed = 0; var sent = DateTime.UtcNow;
            while (stack.Count > 0)
            {
                var dir = stack.Pop(); dirs++; var subs = new List<MediaDirectoryInfo>();
                try
                {
                    foreach (var e in dir.EnumerateFileSystemInfos())
                    {
                        var sub = e as MediaDirectoryInfo;
                        if (sub != null) { if (!SkipDirectory(sub.FullName, sub.Name)) subs.Add(sub); continue; }
                        if (!Extensions.Contains(Path.GetExtension(e.Name) ?? "")) continue;
                        batch.Add(new Dictionary<string, object> {
                            { "path", e.FullName }, { "name", e.Name }, { "size", e.Length },
                            { "mtime", Stamp(e.LastWriteTime ?? e.CreationTime) }, { "authored", Stamp(e.DateAuthored) }, { "uid", Try(() => e.PersistentUniqueId) } });
                        count++;
                        if (count % 25 == 0) { var q = Msg(id, "progress"); q["count"] = count; q["folder"] = dir.Name; Send(q); }
                        if (batch.Count >= 200 || (DateTime.UtcNow - sent).TotalSeconds > 1) { var m = Msg(id, "items"); m["items"] = batch; Send(m); batch = new List<object>(); sent = DateTime.UtcNow; }
                    }
                }
                catch (Exception)
                {
                    failed++;
                    // If the phone itself went away, stop: a partial scan must not look complete.
                    if (!Phones().Any(x => x.DeviceId == deviceId)) throw new Exception("DEVICE_GONE");
                }
                // Camera folders first, so the photos people care about show up right away.
                foreach (var sub in subs.OrderBy(x => x.Name.Equals("Camera", StringComparison.OrdinalIgnoreCase) || x.Name.Equals("DCIM", StringComparison.OrdinalIgnoreCase) ? 1 : 0)) stack.Push(sub);
                var p = Msg(id, "progress"); p["count"] = count; p["folder"] = dir.Name; Send(p);
            }
            if (batch.Count > 0) { var m = Msg(id, "items"); m["items"] = batch; Send(m); }
            var done = Msg(id, "done"); done["count"] = count; done["folders"] = dirs; done["failedFolders"] = failed; Send(done);
        }
    }

    sealed class HashingStream : Stream
    {
        readonly Stream inner; readonly SHA256 sha = SHA256.Create(); readonly Action<long> report;
        long total, last;
        public HashingStream(Stream s, Action<long> r) { inner = s; report = r; }
        public override void Write(byte[] b, int o, int c)
        {
            inner.Write(b, o, c); sha.TransformBlock(b, o, c, null, 0); total += c;
            if (total - last > 4 << 20) { last = total; report(total); }
        }
        public string Finish() { sha.TransformFinalBlock(new byte[0], 0, 0); return BitConverter.ToString(sha.Hash).Replace("-", "").ToLowerInvariant(); }
        public long Total { get { return total; } }
        public override bool CanRead { get { return false; } }
        public override bool CanSeek { get { return false; } }
        public override bool CanWrite { get { return true; } }
        public override long Length { get { return total; } }
        public override long Position { get { return total; } set { throw new NotSupportedException(); } }
        public override void Flush() { inner.Flush(); }
        public override int Read(byte[] b, int o, int c) { throw new NotSupportedException(); }
        public override long Seek(long o, SeekOrigin s) { throw new NotSupportedException(); }
        public override void SetLength(long v) { throw new NotSupportedException(); }
    }

    static void Pull(object id, Dictionary<string, object> q)
    {
        var d = Hold((string)q["device"]);
        using (var file = new FileStream((string)q["dest"], FileMode.CreateNew, FileAccess.Write))
        {
            var h = new HashingStream(file, n => { var p = Msg(id, "progress"); p["bytes"] = n; Send(p); });
            var f = ById(d, q);
            if (f != null) using (var s = f.OpenRead()) s.CopyTo(h, 1 << 18);
            else d.DownloadFile((string)q["path"], h);
            file.Flush(true);
            var m = Msg(id, "done"); m["size"] = h.Total; m["sha256"] = h.Finish(); Send(m);
        }
    }

    static void Thumb(object id, Dictionary<string, object> q)
    {
        var d = Hold((string)q["device"]);
        using (var file = new FileStream((string)q["dest"], FileMode.Create, FileAccess.Write))
        {
            var f = ById(d, q);
            if (f != null) using (var s = f.OpenThumbnail()) s.CopyTo(file);
            else d.DownloadThumbnail((string)q["path"], file);
            var m = Msg(id, "done"); m["size"] = file.Length; Send(m);
        }
    }

    // The phone library deletes by path, and to find a path it lists every folder on the way, for each file again.
    // The file found by its id already knows how to delete itself; only the public door to it is missing.
    static readonly FieldInfo ItemOf = typeof(MediaFileSystemInfo).GetField("item", BindingFlags.Instance | BindingFlags.NonPublic);
    static readonly MethodInfo DeleteItem = ItemOf == null ? null : ItemOf.FieldType.GetMethod("Delete", BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public, null, new[] { typeof(bool) }, null);
    static void Remove(MediaDevice d, MediaFileInfo f, string path)
    {
        if (DeleteItem == null) { d.DeleteFile(path); return; }
        try { DeleteItem.Invoke(ItemOf.GetValue(f), new object[] { false }); }
        catch (TargetInvocationException e) { throw e.InnerException ?? e; }
    }
    // Same day and minute, allowing for whole quarter hours: phones shift their clock when the time zone changes.
    static bool SameTime(MediaFileInfo f, string mtime)
    {
        DateTime was; var now = f.LastWriteTime ?? f.CreationTime;
        if (string.IsNullOrEmpty(mtime) || !now.HasValue || !DateTime.TryParse(mtime, CultureInfo.InvariantCulture, DateTimeStyles.None, out was)) return true;
        var off = Math.Abs((now.Value - was).TotalSeconds); if (off > 26 * 3600) return false; off %= 900; return off <= 2 || off >= 898;
    }
    static string Text(Dictionary<string, object> q, string key) { object v; return q.TryGetValue(key, out v) ? v as string : null; }

    static void DeleteMany(object id, Dictionary<string, object> q)
    {
        var folders = new Dictionary<string, Dictionary<string, MediaFileInfo>>(); int n = -1;
        using (var d = Open((string)q["device"], true))
        {
            foreach (var o in (System.Collections.IEnumerable)q["files"])
            {
                n++; var file = (Dictionary<string, object>)o; var path = (string)file["path"]; string status;
                try
                {
                    var f = ById(d, file);
                    if (f != null && Try(() => f.FullName) != path) f = null;
                    if (f == null)
                    {
                        // The phone handed out new ids since the scan. List the folder once and use that for all its files.
                        var dir = Path.GetDirectoryName(path); Dictionary<string, MediaFileInfo> names;
                        if (!folders.TryGetValue(dir, out names))
                        {
                            names = new Dictionary<string, MediaFileInfo>();
                            if (d.DirectoryExists(dir)) foreach (var x in d.GetDirectoryInfo(dir).EnumerateFiles()) names[x.Name] = x;
                            folders[dir] = names;
                        }
                        names.TryGetValue(Path.GetFileName(path), out f);
                    }
                    if (f == null) status = "missing";
                    // Refuse if the file is no longer the one that was backed up.
                    else if (Convert.ToDecimal(f.Length) != Convert.ToDecimal(file["size"]) || !SameTime(f, Text(file, "mtime"))) status = "changed";
                    else { var uid = Try(() => f.PersistentUniqueId); Remove(d, f, path); status = Gone(d, uid, path) ? "deleted" : "refused"; }
                }
                catch (Exception e)
                {
                    if (!Phones().Any(x => x.DeviceId == (string)q["device"])) throw new Exception("DEVICE_GONE");
                    status = e is UnauthorizedAccessException ? "refused" : e.Message;
                }
                var m = Msg(id, "gone"); m["n"] = n; m["status"] = status; Send(m);
            }
        }
        Send(Msg(id, "done"));
    }
    static bool Gone(MediaDevice d, string uid, string path)
    {
        if (string.IsNullOrEmpty(uid)) return !d.FileExists(path);
        try { return d.GetFileSystemInfoFromPersistentUniqueId(uid) == null; }
        catch (FileNotFoundException) { return true; }
        catch { return !d.FileExists(path); }
    }

    static void Delete(object id, Dictionary<string, object> q)
    {
        using (var d = Open((string)q["device"], true))
        {
            var path = (string)q["path"];
            string status;
            var f = ById(d, q);
            // Same name, size and full path: this is the very file that was backed up.
            if (f != null && Try(() => f.FullName) == path) { d.DeleteFile(path); status = d.FileExists(path) ? "refused" : "deleted"; }
            else if (!d.FileExists(path)) status = "missing";
            else
            {
                var info = d.GetFileInfo(path);
                // Refuse if the file is no longer the one that was backed up.
                if (Convert.ToDecimal(info.Length) != Convert.ToDecimal(q["size"])) status = "changed";
                else { d.DeleteFile(path); status = d.FileExists(path) ? "refused" : "deleted"; }
            }
            var m = Msg(id, "done"); m["status"] = status; Send(m);
        }
    }
}
