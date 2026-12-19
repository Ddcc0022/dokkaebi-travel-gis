using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace DokkaebiApp
{
    public sealed class ApiException : Exception
    {
        public int StatusCode { get; private set; }
        public ApiException(string message, int statusCode = 400) : base(message)
        {
            StatusCode = statusCode;
        }
    }

    public sealed class SessionState
    {
        public string Username = "";
        public string Identifier = "";
        public string Role = "";
        public string Id = "";
        public string MaNV = "";
        public string MaKH = "";
        public string HoTen = "";
        public string Title = "";
        public string MaLoai = "";
        public bool IsLoggedIn { get { return !string.IsNullOrEmpty(Identifier) || !string.IsNullOrEmpty(Username); } }
        public bool IsAdmin { get { return Role == "Quản trị viên"; } }
        public bool IsNV { get { return Role == "Nhân viên"; } }
        public bool IsKH { get { return Role == "Khách hàng"; } }
        public bool IsGuest { get { return Role == "Khách vãng lai"; } }
    }

    public sealed class ApiServer : IDisposable
    {
        private readonly string _wwwDir;
        private readonly string _assetsDir;
        private readonly AppService _svc;
        private readonly Func<string, string, string> _nativeDialogCallback;
        private readonly bool _onlineProxy;
        private readonly string _cloudBaseUrl;
        private long _cloudDownUntilTicks;
        private static readonly JavaScriptSerializer _js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        private HttpListener _listener;
        private Thread _acceptThread;
        private volatile bool _running;

        public int Port { get; private set; }
        public string BaseUrl { get { return "http://127.0.0.1:" + Port + "/"; } }

        public ApiServer(string wwwDir, string assetsDir, AppService svc, Func<string, string, string> nativeDialogCallback, bool onlineProxy = false)
        {
            _wwwDir = wwwDir;
            _assetsDir = assetsDir;
            _svc = svc;
            _nativeDialogCallback = nativeDialogCallback;
            _onlineProxy = onlineProxy && Environment.GetEnvironmentVariable("DOKKAEBI_OFFLINE") != "1";
            _cloudBaseUrl = (Environment.GetEnvironmentVariable("DOKKAEBI_CLOUD_URL") ?? "https://dokkaebi-travel-gis.vercel.app").TrimEnd('/');
            try
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12 | (SecurityProtocolType)3072;
                ServicePointManager.DefaultConnectionLimit = 64;
                ServicePointManager.Expect100Continue = false;
                ServicePointManager.MaxServicePointIdleTime = 60000;
            }
            catch { }
            Port = FindFreePort();
        }

        private static int FindFreePort()
        {
            TcpListener tl = new TcpListener(IPAddress.Loopback, 0);
            tl.Start();
            int port = ((IPEndPoint)tl.LocalEndpoint).Port;
            tl.Stop();
            return port;
        }

        public void Start()
        {
            _listener = new HttpListener();
            _listener.Prefixes.Add(BaseUrl);
            _listener.Start();
            _running = true;
            _acceptThread = new Thread(AcceptLoop) { IsBackground = true };
            _acceptThread.Start();
            if (_onlineProxy)
            {
                // Pre-warm DNS + TCP + TLS handshake so the very first login click is instant
                ThreadPool.QueueUserWorkItem(_ =>
                {
                    try
                    {
                        HttpWebRequest warm = (HttpWebRequest)WebRequest.Create(_cloudBaseUrl + "/api/me");
                        warm.Method = "GET";
                        warm.Proxy = null;
                        warm.Timeout = 4500;
                        warm.KeepAlive = true;
                        warm.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
                        using (HttpWebResponse r = (HttpWebResponse)warm.GetResponse()) { }
                        Interlocked.Exchange(ref _cloudDownUntilTicks, 0);
                    }
                    catch { }
                });
            }
        }

        private void AcceptLoop()
        {
            while (_running)
            {
                HttpListenerContext ctx = null;
                try
                {
                    ctx = _listener.GetContext();
                }
                catch
                {
                    if (!_running) break;
                    continue;
                }
                ThreadPool.QueueUserWorkItem(_ => HandleContext(ctx));
            }
        }

        public void Dispose()
        {
            _running = false;
            try { if (_listener != null) _listener.Stop(); } catch { }
            try { if (_listener != null) _listener.Close(); } catch { }
        }

        private void HandleContext(HttpListenerContext ctx)
        {
            try
            {
                string rawPath = ctx.Request.Url.AbsolutePath ?? "/";
                string method = (ctx.Request.HttpMethod ?? "GET").ToUpperInvariant();

                if (rawPath.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
                {
                    HandleApi(ctx, method, rawPath);
                    return;
                }

                if (rawPath.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase))
                {
                    string rel = Uri.UnescapeDataString(rawPath.Substring("/assets/".Length)).Replace('/', Path.DirectorySeparatorChar);
                    ServeFile(ctx, Path.Combine(_assetsDir, rel));
                    return;
                }

                string fileRel = rawPath == "/" ? "index.html" : Uri.UnescapeDataString(rawPath.TrimStart('/')).Replace('/', Path.DirectorySeparatorChar);
                string fullPath = Path.Combine(_wwwDir, fileRel);
                if (!File.Exists(fullPath)) fullPath = Path.Combine(_wwwDir, "index.html");
                ServeFile(ctx, fullPath);
            }
            catch (Exception ex)
            {
                WriteJson(ctx.Response, 500, new Dictionary<string, object>
                {
                    { "ok", false },
                    { "error", ex.Message }
                });
            }
        }

        private static bool IsAuthSessionPath(string method, string path)
        {
            return (path == "/api/login" && method == "POST") ||
                   (path == "/api/guest" && method == "POST") ||
                   (path == "/api/logout" && method == "POST") ||
                   (path == "/api/me" && method == "GET") ||
                   (path == "/api/session" && method == "GET");
        }

        private static bool IsLocalOnlyApiPath(string path)
        {
            return path.StartsWith("/api/native/", StringComparison.OrdinalIgnoreCase);
        }

        private void TrySyncCloudAuthResponse(string rawPath, int statusCode, byte[] outBytes)
        {
            if (statusCode < 200 || statusCode >= 300 || outBytes == null || outBytes.Length == 0) return;
            try
            {
                if (string.Equals(rawPath, "/api/logout", StringComparison.OrdinalIgnoreCase))
                {
                    _svc.Logout();
                    return;
                }
                if (string.Equals(rawPath, "/api/login", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(rawPath, "/api/guest", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(rawPath, "/api/me", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(rawPath, "/api/session", StringComparison.OrdinalIgnoreCase))
                {
                    string json = Encoding.UTF8.GetString(outBytes);
                    var obj = _js.DeserializeObject(json) as Dictionary<string, object>;
                    if (obj == null) return;
                    Dictionary<string, object> user = null;
                    if (obj.ContainsKey("user") && obj["user"] is Dictionary<string, object>)
                        user = (Dictionary<string, object>)obj["user"];
                    else if (obj.ContainsKey("data") && obj["data"] is Dictionary<string, object>)
                    {
                        var data = (Dictionary<string, object>)obj["data"];
                        if (data.ContainsKey("user") && data["user"] is Dictionary<string, object>)
                            user = (Dictionary<string, object>)data["user"];
                        else if (data.ContainsKey("loggedIn") && Convert.ToBoolean(data["loggedIn"]))
                            user = data;
                    }
                    _svc.SyncCloudSession(user);
                }
            }
            catch { }
        }

        private bool TryProxyToCloud(HttpListenerContext ctx, string method, string rawPath)
        {
            if (!_onlineProxy || IsLocalOnlyApiPath(rawPath))
                return false;
            long downUntil = Interlocked.Read(ref _cloudDownUntilTicks);
            if (downUntil > DateTime.UtcNow.Ticks)
                return false;
            try
            {
                string target = _cloudBaseUrl + (ctx.Request.RawUrl ?? rawPath);
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(target);
                req.Method = method;
                req.Proxy = null;
                req.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
                int timeoutMs = (rawPath.StartsWith("/api/ai/", StringComparison.OrdinalIgnoreCase) ||
                                 rawPath.StartsWith("/api/backup", StringComparison.OrdinalIgnoreCase) ||
                                 rawPath.StartsWith("/api/restore", StringComparison.OrdinalIgnoreCase))
                                 ? 25000 : 8000;
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                req.KeepAlive = true;
                req.AllowAutoRedirect = false;

                string tok = ctx.Request.Headers["X-Dkt-Token"];
                if (!string.IsNullOrEmpty(tok)) req.Headers["X-Dkt-Token"] = tok;
                string auth = ctx.Request.Headers["Authorization"];
                if (!string.IsNullOrEmpty(auth)) req.Headers["Authorization"] = auth;
                string ck = ctx.Request.Headers["Cookie"];
                if (!string.IsNullOrEmpty(ck)) req.Headers["Cookie"] = ck;

                if (method != "GET" && method != "HEAD" && ctx.Request.HasEntityBody)
                {
                    req.ContentType = string.IsNullOrEmpty(ctx.Request.ContentType) ? "application/json; charset=utf-8" : ctx.Request.ContentType;
                    using (MemoryStream ms = new MemoryStream())
                    {
                        ctx.Request.InputStream.CopyTo(ms);
                        byte[] payload = ms.ToArray();
                        req.ContentLength = payload.Length;
                        if (payload.Length > 0)
                        {
                            using (Stream reqStream = req.GetRequestStream()) reqStream.Write(payload, 0, payload.Length);
                        }
                    }
                }

                HttpWebResponse cloudResp;
                try
                {
                    cloudResp = (HttpWebResponse)req.GetResponse();
                }
                catch (WebException wex)
                {
                    if (wex.Response == null)
                    {
                        // Circuit breaker: fail fast to offline SQLite for 15s when network is down
                        Interlocked.Exchange(ref _cloudDownUntilTicks, DateTime.UtcNow.AddSeconds(15).Ticks);
                        return false;
                    }
                    cloudResp = (HttpWebResponse)wex.Response;
                }
                Interlocked.Exchange(ref _cloudDownUntilTicks, 0);

                using (cloudResp)
                using (MemoryStream outMs = new MemoryStream())
                {
                    Stream s = cloudResp.GetResponseStream();
                    if (s != null) s.CopyTo(outMs);
                    byte[] outBytes = outMs.ToArray();
                    TrySyncCloudAuthResponse(rawPath, (int)cloudResp.StatusCode, outBytes);
                    ctx.Response.StatusCode = (int)cloudResp.StatusCode;
                    ctx.Response.ContentType = string.IsNullOrEmpty(cloudResp.ContentType) ? "application/json; charset=utf-8" : cloudResp.ContentType;
                    ctx.Response.AddHeader("Cache-Control", "no-store");
                    string setCookie = cloudResp.Headers["Set-Cookie"];
                    if (!string.IsNullOrEmpty(setCookie)) ctx.Response.AddHeader("Set-Cookie", setCookie);
                    string disp = cloudResp.Headers["Content-Disposition"];
                    if (!string.IsNullOrEmpty(disp)) ctx.Response.AddHeader("Content-Disposition", disp);
                    ctx.Response.ContentLength64 = outBytes.Length;
                    ctx.Response.OutputStream.Write(outBytes, 0, outBytes.Length);
                    ctx.Response.OutputStream.Close();
                    return true;
                }
            }
            catch
            {
                Interlocked.Exchange(ref _cloudDownUntilTicks, DateTime.UtcNow.AddSeconds(15).Ticks);
                return false;
            }
        }

        private void HandleApi(HttpListenerContext ctx, string method, string path)
        {
            if (TryProxyToCloud(ctx, method, path)) return;
            try
            {
                Dictionary<string, object> body = ReadJsonBody(ctx.Request);
                var q = ctx.Request.QueryString;

                // Native UI hooks
                if (path == "/api/native/pick-backup" && method == "POST")
                {
                    string picked = _nativeDialogCallback != null ? _nativeDialogCallback("pick_backup", "") : "";
                    WriteOk(ctx.Response, new Dictionary<string, object> { { "path", picked ?? "" } });
                    return;
                }
                if (path == "/api/native/save-csv" && method == "POST")
                {
                    string csvText = _svc.ExportStatsCsv(
                        q["code"] ?? Str(body, "code"),
                        q["from"] ?? Str(body, "from"),
                        q["to"] ?? Str(body, "to"),
                        q["year"] ?? Str(body, "year"));
                    string defaultName = "ThongKe_" + (Str(body, "code") != "" ? Str(body, "code") : "BaoCao") + "_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".csv";
                    string saved = _nativeDialogCallback != null ? _nativeDialogCallback("save_csv", defaultName) : "";
                    if (!string.IsNullOrEmpty(saved))
                    {
                        byte[] bom = new byte[] { 0xEF, 0xBB, 0xBF };
                        byte[] data = Encoding.UTF8.GetBytes(csvText);
                        using (FileStream fs = new FileStream(saved, FileMode.Create, FileAccess.Write))
                        {
                            fs.Write(bom, 0, bom.Length);
                            fs.Write(data, 0, data.Length);
                        }
                    }
                    WriteOk(ctx.Response, new Dictionary<string, object> { { "path", saved ?? "" } });
                    return;
                }
                if (path == "/api/native/save-pdf" && method == "POST")
                {
                    if (_nativeDialogCallback == null)
                    {
                        WriteJson(ctx.Response, 404, new Dictionary<string, object> { { "ok", false }, { "error", "NO_NATIVE_DIALOG" } });
                        return;
                    }
                    string defName = Str(body, "filename");
                    if (string.IsNullOrEmpty(defName)) defName = "Dokkaebi_BaoCao_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".pdf";
                    string b64 = Str(body, "base64");
                    if (string.IsNullOrEmpty(b64))
                    {
                        WriteJson(ctx.Response, 400, new Dictionary<string, object> { { "ok", false }, { "error", "MISSING_PDF_DATA" } });
                        return;
                    }
                    byte[] pdfBytes = Convert.FromBase64String(b64);
                    string saved = _nativeDialogCallback("save_pdf", defName);
                    if (string.IsNullOrEmpty(saved))
                    {
                        WriteOk(ctx.Response, new Dictionary<string, object> { { "cancelled", true } });
                        return;
                    }
                    File.WriteAllBytes(saved, pdfBytes);
                    WriteOk(ctx.Response, new Dictionary<string, object> { { "path", saved } });
                    return;
                }
                if (path == "/api/native/open-url" && method == "POST")
                {
                    string url = Str(body, "url");
                    if (_nativeDialogCallback != null && !string.IsNullOrEmpty(url))
                        _nativeDialogCallback("open_url", url);
                    WriteOk(ctx.Response, new Dictionary<string, object>());
                    return;
                }
                if (path == "/api/native/quit" && method == "POST")
                {
                    WriteOk(ctx.Response, new Dictionary<string, object>());
                    if (_nativeDialogCallback != null) _nativeDialogCallback("quit", "");
                    return;
                }

                // Special CSV file download endpoint
                if (path == "/api/stats/csv")
                {
                    string csv = _svc.ExportStatsCsv(q["code"], q["from"], q["to"], q["year"]);
                    byte[] bom = new byte[] { 0xEF, 0xBB, 0xBF };
                    byte[] utf8 = Encoding.UTF8.GetBytes(csv);
                    byte[] full = new byte[bom.Length + utf8.Length];
                    Buffer.BlockCopy(bom, 0, full, 0, bom.Length);
                    Buffer.BlockCopy(utf8, 0, full, bom.Length, utf8.Length);
                    ctx.Response.StatusCode = 200;
                    ctx.Response.ContentType = "text/csv; charset=utf-8";
                    ctx.Response.AddHeader("Content-Disposition", "attachment; filename=\"ThongKe_" + (q["code"] ?? "BaoCao") + ".csv\"");
                    ctx.Response.ContentLength64 = full.Length;
                    ctx.Response.OutputStream.Write(full, 0, full.Length);
                    ctx.Response.OutputStream.Close();
                    return;
                }

                // Raw GIS export file download endpoint (GeoJSON / KML / GPX)
                if (path == "/api/gis/export" && method == "GET")
                {
                    string format = q["format"] ?? "geojson";
                    string mode = q["mode"] ?? "DD_ALL";
                    Dictionary<string, object> exp = _svc.GisExport(format, mode);
                    string content = Convert.ToString(exp["content"] ?? "");
                    string mime = Convert.ToString(exp["mime"] ?? "application/octet-stream");
                    string filename = Convert.ToString(exp["filename"] ?? "export.geojson").Replace("\"", "");
                    byte[] utf8 = Encoding.UTF8.GetBytes(content);
                    ctx.Response.StatusCode = 200;
                    ctx.Response.ContentType = mime;
                    ctx.Response.AddHeader("Content-Disposition", "attachment; filename=\"" + filename + "\"");
                    ctx.Response.AddHeader("Cache-Control", "no-store");
                    ctx.Response.ContentLength64 = utf8.Length;
                    ctx.Response.OutputStream.Write(utf8, 0, utf8.Length);
                    ctx.Response.OutputStream.Close();
                    return;
                }

                object result = DispatchApi(method, path, q, body);
                if (IsAuthSessionPath(method, path) && result is Dictionary<string, object>)
                {
                    var sessDict = (Dictionary<string, object>)result;
                    WriteJson(ctx.Response, 200, new Dictionary<string, object>
                    {
                        { "ok", true },
                        { "user", sessDict.ContainsKey("user") ? sessDict["user"] : null },
                        { "data", sessDict }
                    });
                    return;
                }
                WriteOk(ctx.Response, result);
            }
            catch (ApiException ex)
            {
                WriteJson(ctx.Response, ex.StatusCode, new Dictionary<string, object>
                {
                    { "ok", false },
                    { "error", ex.Message }
                });
            }
            catch (SqliteException ex)
            {
                WriteJson(ctx.Response, 400, new Dictionary<string, object>
                {
                    { "ok", false },
                    { "error", SqliteDb.FriendlyError(ex) }
                });
            }
            catch (Exception ex)
            {
                WriteJson(ctx.Response, 500, new Dictionary<string, object>
                {
                    { "ok", false },
                    { "error", SqliteDb.FriendlyError(ex) }
                });
            }
        }

        private object DispatchApi(string method, string path, System.Collections.Specialized.NameValueCollection q, Dictionary<string, object> body)
        {
            // Auth & Session
            if ((path == "/api/me" || path == "/api/session") && method == "GET") return _svc.GetSessionInfo();
            if (path == "/api/login" && method == "POST")
            {
                string ident = Str(body, "TenDangNhap");
                if (string.IsNullOrEmpty(ident)) ident = Str(body, "identifier");
                if (string.IsNullOrEmpty(ident)) ident = Str(body, "username");
                string pwd = body.ContainsKey("MatKhau") && body["MatKhau"] != null
                    ? Convert.ToString(body["MatKhau"])
                    : (body.ContainsKey("password") && body["password"] != null ? Convert.ToString(body["password"]) : "");
                return _svc.Login(ident, pwd);
            }
            if (path == "/api/guest" && method == "POST") return _svc.GuestLogin();
            if (path == "/api/logout" && method == "POST") return _svc.Logout();
            if (path == "/api/register" && method == "POST") return _svc.RegisterCustomer(body);
            if (path == "/api/auth/change-password" && method == "POST")
            {
                string oldPw = body.ContainsKey("oldPassword") && body["oldPassword"] != null
                    ? Convert.ToString(body["oldPassword"])
                    : Str(body, "MatKhauCu");
                string newPw = body.ContainsKey("newPassword") && body["newPassword"] != null
                    ? Convert.ToString(body["newPassword"])
                    : Str(body, "MatKhauMoi");
                return _svc.ChangePassword(oldPw, newPw);
            }
            if (path == "/api/dashboard" && method == "GET") return _svc.GetDashboard();
            if (path == "/api/help" && method == "GET") return _svc.GetHelpTopics();

            // Users / Staff Management (Admin only)
            if ((path == "/api/users" || path == "/api/accounts") && method == "GET")
                return _svc.GetUsers(q["role"] ?? q["maLoaiNV"]);
            if ((path == "/api/users" || path == "/api/users/save" || path == "/api/accounts/save") && method == "POST")
                return _svc.SaveUser(body);
            bool cascade = string.Equals(Str(body, "cascade"), "true", StringComparison.OrdinalIgnoreCase) ||
                Str(body, "cascade") == "1" ||
                string.Equals(q != null ? q["cascade"] : null, "1", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(q != null ? q["cascade"] : null, "true", StringComparison.OrdinalIgnoreCase);

            if (path == "/api/users/reset-password" && method == "POST")
                return _svc.ResetUserPassword(
                    Str(body, "TenDangNhap") != "" ? Str(body, "TenDangNhap") : Str(body, "username"),
                    body.ContainsKey("MatKhau") && body["MatKhau"] != null ? Convert.ToString(body["MatKhau"]) : Str(body, "newPassword"));
            if (path == "/api/users/toggle-status" && method == "POST")
                return _svc.ToggleAccountStatus(Str(body, "TenDangNhap") != "" ? Str(body, "TenDangNhap") : Str(body, "username"));
            if (path == "/api/users/delete" && method == "POST")
                return _svc.DeleteUser(Str(body, "MaNV") != "" ? Str(body, "MaNV") : Str(body, "id"), cascade);
            if (path.StartsWith("/api/users/") && method == "DELETE")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/users/".Length)).Trim();
                return _svc.DeleteUser(id, cascade);
            }

            // Backups
            if (path == "/api/backups" && method == "GET") return _svc.ListBackups();
            if (path == "/api/backup" && method == "POST") return _svc.CreateBackup();
            if (path == "/api/restore" && method == "POST") return _svc.RestoreBackup(Str(body, "path"));

            // Destinations (DiemDenDichVu)
            if (path == "/api/destinations" && method == "GET") return _svc.GetDestinations(q);
            if ((path == "/api/destinations" || path == "/api/destinations/save") && method == "POST") return _svc.SaveDestination(body);
            if (path == "/api/destinations/delete" && method == "POST")
                return _svc.DeleteDestination(Str(body, "MaDDDV") != "" ? Str(body, "MaDDDV") : Str(body, "id"), cascade);
            if (path.StartsWith("/api/destinations/") && path.EndsWith("/history") && method == "GET")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/destinations/".Length, path.Length - "/api/destinations//history".Length));
                return _svc.GetDestinationHistory(id);
            }
            if (path.StartsWith("/api/destinations/") && method == "DELETE")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/destinations/".Length)).Trim();
                return _svc.DeleteDestination(id, cascade);
            }

            // Partners (DVDiKem)
            if (path == "/api/partners" && method == "GET") return _svc.GetPartners(q);
            if ((path == "/api/partners" || path == "/api/partners/save") && method == "POST") return _svc.SavePartner(body);
            if (path == "/api/partners/delete" && method == "POST")
                return _svc.DeletePartner(Str(body, "MaDVDK") != "" ? Str(body, "MaDVDK") : Str(body, "id"), cascade);
            if (path.StartsWith("/api/partners/") && method == "DELETE")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/partners/".Length)).Trim();
                return _svc.DeletePartner(id, cascade);
            }

            // Wards (XaPhuong)
            if (path == "/api/wards" && method == "GET") return _svc.GetWards();
            if ((path == "/api/wards" || path == "/api/wards/save") && method == "POST") return _svc.SaveWard(body);
            if (path == "/api/wards/delete" && method == "POST")
                return _svc.DeleteCatalog("XaPhuong", Str(body, "MaXP") != "" ? Str(body, "MaXP") : Str(body, "id"), cascade);
            if (path.StartsWith("/api/wards/") && method == "DELETE")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/wards/".Length)).Trim();
                return _svc.DeleteCatalog("XaPhuong", id, cascade);
            }

            // Customers (KhachHang)
            if (path == "/api/customers" && method == "GET") return _svc.GetCustomers(q);
            if ((path == "/api/customers" || path == "/api/customers/save") && method == "POST") return _svc.SaveCustomer(body);
            if (path == "/api/customers/delete" && method == "POST")
                return _svc.DeleteCustomer(Str(body, "MaKH") != "" ? Str(body, "MaKH") : Str(body, "id"), cascade);
            if ((path == "/api/customers/extend" || path == "/api/customers/extend-membership") && method == "POST")
                return _svc.ExtendMembership(body);
            if (path.StartsWith("/api/customers/") && path.EndsWith("/detail") && method == "GET")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/customers/".Length, path.Length - "/api/customers//detail".Length));
                return _svc.GetCustomerDetail(id);
            }
            if (path.StartsWith("/api/customers/") && method == "GET")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/customers/".Length)).Trim();
                return _svc.GetCustomerDetail(id);
            }
            if (path.StartsWith("/api/customers/") && method == "DELETE")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/customers/".Length)).Trim();
                return _svc.DeleteCustomer(id, cascade);
            }

            // Catalogs (7 tables) & Lookups
            if (path == "/api/lookups" && method == "GET") return _svc.GetAllLookups();
            if (path.StartsWith("/api/catalog/") && path.EndsWith("/save") && method == "POST")
            {
                string tbl = path.Substring("/api/catalog/".Length, path.Length - "/api/catalog//save".Length);
                return _svc.SaveCatalog(tbl, body);
            }
            if (path.StartsWith("/api/catalog/") && path.EndsWith("/delete") && method == "POST")
            {
                string tbl = path.Substring("/api/catalog/".Length, path.Length - "/api/catalog//delete".Length);
                return _svc.DeleteCatalog(tbl, Str(body, "id"), cascade);
            }
            if (path.StartsWith("/api/catalog/") && method == "POST")
            {
                string tbl = path.Substring("/api/catalog/".Length).Trim();
                return _svc.SaveCatalog(tbl, body);
            }
            if (path.StartsWith("/api/catalog/") && method == "DELETE")
            {
                string rest = path.Substring("/api/catalog/".Length);
                int slash = rest.IndexOf('/');
                if (slash > 0)
                {
                    string tbl = rest.Substring(0, slash);
                    string id = Uri.UnescapeDataString(rest.Substring(slash + 1));
                    return _svc.DeleteCatalog(tbl, id, cascade);
                }
            }
            if (path.StartsWith("/api/catalog/") && method == "GET")
            {
                string tbl = path.Substring("/api/catalog/".Length);
                return _svc.GetCatalog(tbl, q);
            }

            // Itineraries
            if (path == "/api/itineraries" && method == "GET") return _svc.GetItineraries(q);
            if (path == "/api/itineraries/next-code" && method == "GET") return _svc.GetNextItineraryCode();
            if ((path == "/api/itineraries" || path == "/api/itineraries/save") && method == "POST") return _svc.SaveItinerary(body);
            if (path == "/api/itineraries/delete" && method == "POST")
                return _svc.DeleteItinerary(Str(body, "MaLT") != "" ? Str(body, "MaLT") : Str(body, "id"));
            if ((path == "/api/itineraries/optimize" || path == "/api/itineraries/preview/optimize") && method == "POST")
                return _svc.PreviewOptimize(body);
            if (path == "/api/itineraries/preview/auto-pick" && method == "POST") return _svc.PreviewAutoPick(body);
            if (path == "/api/itineraries/preview/recalc" && method == "POST") return _svc.PreviewRecalc(body);
            if (path == "/api/itineraries/preview/conflicts" && method == "POST") return _svc.PreviewConflicts(body);
            if (path == "/api/itineraries/preview/confirm" && method == "POST") return _svc.PreviewConfirm(body);
            if (path == "/api/itineraries/preview/service-suggestions" && method == "POST") return _svc.PreviewServiceSuggestions(body);
            if (path == "/api/itineraries/preview/incident-candidates" && method == "POST") return _svc.PreviewIncidentCandidates(body);
            if (path == "/api/itineraries/preview/incident" && method == "POST") return _svc.PreviewIncident(body);
            if (path == "/api/itineraries/preview/map" && method == "POST") return _svc.PreviewMapData(body);
            if (path.StartsWith("/api/itineraries/") && method == "DELETE")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/itineraries/".Length)).Trim();
                return _svc.DeleteItinerary(id);
            }
            if (path.StartsWith("/api/itineraries/") && method == "GET")
            {
                string rest = path.Substring("/api/itineraries/".Length);
                int slash = rest.IndexOf('/');
                if (slash < 0) return _svc.GetItineraryDetail(Uri.UnescapeDataString(rest));
                string id = Uri.UnescapeDataString(rest.Substring(0, slash));
                string sub = rest.Substring(slash + 1);
                if (sub == "conflicts") return _svc.CheckItineraryConflicts(id);
                if (sub == "service-suggestions" || sub == "suggest-services" || sub == "services/suggest")
                    return _svc.GetServiceSuggestions(id, q["scope"], q["type"]);
                if (sub == "incident-candidates") return _svc.GetIncidentCandidates(id, q["maDDDV"], q["loaiSuCo"]);
            }
            if (path.StartsWith("/api/itineraries/") && method == "POST")
            {
                string rest = path.Substring("/api/itineraries/".Length);
                int slash = rest.IndexOf('/');
                if (slash > 0)
                {
                    string id = Uri.UnescapeDataString(rest.Substring(0, slash));
                    string sub = rest.Substring(slash + 1);
                    if (sub == "stops/add") return _svc.AddItineraryStop(id, body);
                    if (sub == "stops/delete") return _svc.DeleteItineraryStop(id, Str(body, "MaDDDV"));
                    if (sub == "stops/toggle-status") return _svc.ToggleStopStatus(id, Str(body, "MaDDDV"), Str(body, "TrangThai"));
                    if (sub == "auto-pick") return _svc.AutoPickItineraryStops(id, body);
                    if (sub == "optimize") return _svc.OptimizeItinerary(id);
                    if (sub == "confirm") return _svc.ConfirmItinerary(id);
                    if (sub == "services/book" || sub == "book-service") return _svc.BookService(id, body);
                    if (sub == "services/action") return _svc.ServiceBookingAction(id, body);
                    if (sub == "incident") return _svc.ExecuteIncident(id, body);
                }
            }

            // GIS Map
            if (path.StartsWith("/api/map/") && method == "GET")
            {
                string mode = Uri.UnescapeDataString(path.Substring("/api/map/".Length));
                return _svc.GetMapData(mode);
            }

            // Real GIS Spatial Engine & Export
            if (path == "/api/gis/live-location" && method == "POST")
                return _svc.UpsertLiveLocation(body);
            if (path == "/api/gis/live-locations" && method == "GET")
                return _svc.GetLiveLocations();
            if (path == "/api/gis/layers" && method == "GET")
                return _svc.GetGisLayers();
            if (path == "/api/gis/wards" && method == "GET")
                return _svc.GetGisWards();
            if (path == "/api/gis/buffer" && method == "GET")
            {
                double lat, lng;
                string lngParam = q["lng"] ?? q["lon"] ?? "";
                if (!double.TryParse((q["lat"] ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out lat) ||
                    !double.TryParse(lngParam.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out lng))
                {
                    throw new ApiException("Vui lòng truyền tham số tọa độ lat và lng hợp lệ.", 400);
                }
                double radiusKm = 2.0;
                string radStr = (q["radiusKm"] ?? q["radius"] ?? "").Trim();
                if (!string.IsNullOrEmpty(radStr) &&
                    !double.TryParse(radStr, NumberStyles.Float, CultureInfo.InvariantCulture, out radiusKm))
                {
                    throw new ApiException("Tham số radiusKm không hợp lệ.", 400);
                }
                string incStr = (q["includeDv"] ?? "").Trim();
                bool includeDv = incStr == "1" || string.Equals(incStr, "true", StringComparison.OrdinalIgnoreCase);
                return _svc.GisBuffer(lat, lng, radiusKm, includeDv);
            }
            if (path.StartsWith("/api/gis/ward/") && method == "GET")
            {
                string maXP = Uri.UnescapeDataString(path.Substring("/api/gis/ward/".Length)).Trim();
                return _svc.GisWard(maXP);
            }
            if (path == "/api/gis/locate" && method == "GET")
            {
                double lat, lng;
                string lngParam = q["lng"] ?? q["lon"] ?? "";
                if (!double.TryParse((q["lat"] ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out lat) ||
                    !double.TryParse(lngParam.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out lng))
                {
                    throw new ApiException("Vui lòng truyền tham số tọa độ lat và lng hợp lệ.", 400);
                }
                return _svc.GisLocate(lat, lng);
            }
            if (path == "/api/gis/measure" && (method == "GET" || method == "POST"))
            {
                var pts = ExtractMeasurePoints(q, body);
                return _svc.GisMeasure(pts);
            }
            if (path == "/api/gis/route" && (method == "GET" || method == "POST"))
            {
                double fromLat, fromLng, toLat, toLng;
                TryParseDbl(q["fromLat"] ?? Str(body, "fromLat"), out fromLat);
                TryParseDbl(q["fromLng"] ?? Str(body, "fromLng"), out fromLng);
                TryParseDbl(q["toLat"] ?? Str(body, "toLat"), out toLat);
                TryParseDbl(q["toLng"] ?? Str(body, "toLng"), out toLng);
                if (fromLat == 0 || fromLng == 0 || toLat == 0 || toLng == 0)
                    throw new ApiException("Vui lòng chọn điểm đi và điểm đến hợp lệ.", 400);
                double km = Math.Round(GisEngine.HaversineKm(fromLat, fromLng, toLat, toLng) * 1.24, 2);
                int mins = Math.Max(2, (int)Math.Round((km / 28.0) * 60.0));
                return new Dictionary<string, object>
                {
                    { "km", km },
                    { "minutes", mins },
                    { "kind", "road" },
                    { "streets", new List<string> { "Tuyến đường Nha Trang" } },
                    { "pts", new List<double[]> { new[] { fromLat, fromLng }, new[] { toLat, toLng } } }
                };
            }
            if (path == "/api/gis/routes-batch" && method == "POST")
            {
                double fromLat, fromLng;
                TryParseDbl(Str(body, "fromLat"), out fromLat);
                TryParseDbl(Str(body, "fromLng"), out fromLng);
                var results = new List<object>();
                if (body.ContainsKey("targets") && body["targets"] is System.Collections.IEnumerable)
                {
                    foreach (var item in (System.Collections.IEnumerable)body["targets"])
                    {
                        var td = item as Dictionary<string, object>;
                        double toLat = 0, toLng = 0;
                        if (td != null)
                        {
                            TryParseDbl(td.ContainsKey("lat") ? td["lat"] : null, out toLat);
                            TryParseDbl(td.ContainsKey("lng") ? td["lng"] : null, out toLng);
                        }
                        if (fromLat == 0 || fromLng == 0 || toLat == 0 || toLng == 0)
                        {
                            results.Add(new Dictionary<string, object> { { "km", 0 }, { "minutes", 2 }, { "streets", new List<string> { "Tuyến đường Nha Trang" } }, { "pts", new List<double[]>() } });
                            continue;
                        }
                        double km = Math.Round(GisEngine.HaversineKm(fromLat, fromLng, toLat, toLng) * 1.24, 2);
                        int mins = Math.Max(2, (int)Math.Round((km / 28.0) * 60.0));
                        results.Add(new Dictionary<string, object>
                        {
                            { "km", km },
                            { "minutes", mins },
                            { "kind", "road" },
                            { "streets", new List<string> { "Tuyến đường Nha Trang" } },
                            { "pts", new List<double[]> { new[] { fromLat, fromLng }, new[] { toLat, toLng } } }
                        });
                    }
                }
                return results;
            }
            if (path == "/api/gis/save-export" && method == "POST")
            {
                string format = Str(body, "format");
                if (string.IsNullOrEmpty(format)) format = "geojson";
                string mode = Str(body, "mode");
                if (string.IsNullOrEmpty(mode)) mode = "DD_ALL";
                Dictionary<string, object> exp = _svc.GisExport(format, mode);
                string filename = Convert.ToString(exp["filename"] ?? "export.geojson");
                string mime = Convert.ToString(exp["mime"] ?? "application/octet-stream");
                string content = Convert.ToString(exp["content"] ?? "");
                string saved = _nativeDialogCallback != null ? _nativeDialogCallback("save_gis", filename) : "";
                if (!string.IsNullOrEmpty(saved))
                {
                    File.WriteAllText(saved, content, new UTF8Encoding(false));
                    return new Dictionary<string, object>
                    {
                        { "saved", true },
                        { "path", saved },
                        { "filename", Path.GetFileName(saved) }
                    };
                }
                return new Dictionary<string, object>
                {
                    { "saved", false },
                    { "filename", filename },
                    { "mime", mime },
                    { "content", content }
                };
            }

            // Stats & Reports
            if (path == "/api/stats" && method == "GET") return _svc.GetStats(q["code"], q["from"], q["to"], q["year"]);
            if ((path == "/api/reports" || path == "/api/report") && method == "GET") return _svc.GetReportData(q["type"], q["id"], q["code"], q["from"], q["to"], q["year"]);

            // Offline fallback for Hybrid AI endpoint
            if (path == "/api/ai/status" && method == "GET")
            {
                return new Dictionary<string, object>
                {
                    { "configured", false },
                    { "hybridReady", false },
                    { "cooldownReason", "offline" }
                };
            }
            if (path == "/api/ai/assist" && method == "POST")
            {
                return new Dictionary<string, object>
                {
                    { "source", "fallback" },
                    { "fallbackReason", "offline" },
                    { "model", "" }
                };
            }

            throw new ApiException("Không tìm thấy endpoint: " + method + " " + path, 404);
        }

        private static List<double[]> ExtractMeasurePoints(System.Collections.Specialized.NameValueCollection q, Dictionary<string, object> body)
        {
            var pts = new List<double[]>();
            if (body != null && body.ContainsKey("points") && body["points"] != null)
            {
                var seq = body["points"] as System.Collections.IEnumerable;
                if (seq != null && !(body["points"] is string))
                {
                    foreach (var item in seq)
                    {
                        var d = item as Dictionary<string, object>;
                        if (d != null)
                        {
                            var ci = ToCaseInsensitive(d);
                            double la, lo;
                            if (TryParseDbl(ci.ContainsKey("lat") ? ci["lat"] : null, out la) &&
                                TryParseDbl(ci.ContainsKey("lng") ? ci["lng"] : (ci.ContainsKey("lon") ? ci["lon"] : null), out lo))
                            {
                                pts.Add(new double[] { la, lo });
                            }
                        }
                        else
                        {
                            var arr = item as System.Collections.IEnumerable;
                            if (arr != null && !(item is string))
                            {
                                var nums = new List<double>();
                                foreach (var n in arr)
                                {
                                    double v;
                                    if (TryParseDbl(n, out v)) nums.Add(v);
                                }
                                if (nums.Count >= 2) pts.Add(new double[] { nums[0], nums[1] });
                            }
                        }
                    }
                }
            }
            if (pts.Count >= 2) return pts;

            // Fallback: lat1/lng1/lat2/lng2 from query string or JSON body
            double lat1, lng1, lat2, lng2;
            string sLat1 = q != null && !string.IsNullOrEmpty(q["lat1"]) ? q["lat1"] : Str(body, "lat1");
            string sLng1 = q != null && !string.IsNullOrEmpty(q["lng1"] ?? q["lon1"]) ? (q["lng1"] ?? q["lon1"]) : (Str(body, "lng1") != "" ? Str(body, "lng1") : Str(body, "lon1"));
            string sLat2 = q != null && !string.IsNullOrEmpty(q["lat2"]) ? q["lat2"] : Str(body, "lat2");
            string sLng2 = q != null && !string.IsNullOrEmpty(q["lng2"] ?? q["lon2"]) ? (q["lng2"] ?? q["lon2"]) : (Str(body, "lng2") != "" ? Str(body, "lng2") : Str(body, "lon2"));
            if (TryParseDbl(sLat1, out lat1) && TryParseDbl(sLng1, out lng1) &&
                TryParseDbl(sLat2, out lat2) && TryParseDbl(sLng2, out lng2))
            {
                pts.Add(new double[] { lat1, lng1 });
                pts.Add(new double[] { lat2, lng2 });
            }
            return pts;
        }

        private static bool TryParseDbl(object val, out double result)
        {
            result = 0.0;
            if (val == null) return false;
            return double.TryParse(Convert.ToString(val, CultureInfo.InvariantCulture).Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out result);
        }

        private static string Str(Dictionary<string, object> d, string key)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return "";
            return Convert.ToString(d[key]).Trim();
        }

        private static Dictionary<string, object> ToCaseInsensitive(Dictionary<string, object> src)
        {
            var dst = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            if (src == null) return dst;
            foreach (var kv in src)
            {
                if (!dst.ContainsKey(kv.Key))
                {
                    dst[kv.Key] = kv.Value;
                }
                else
                {
                    string existing = dst[kv.Key] != null ? Convert.ToString(dst[kv.Key]).Trim() : "";
                    string incoming = kv.Value != null ? Convert.ToString(kv.Value).Trim() : "";
                    if (string.IsNullOrEmpty(existing) && !string.IsNullOrEmpty(incoming))
                        dst[kv.Key] = kv.Value;
                }
            }
            return dst;
        }

        private static Dictionary<string, object> ReadJsonBody(HttpListenerRequest req)
        {
            if (!req.HasEntityBody) return new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            using (StreamReader sr = new StreamReader(req.InputStream, Encoding.UTF8))
            {
                string raw = sr.ReadToEnd();
                if (string.IsNullOrWhiteSpace(raw)) return new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
                JavaScriptSerializer js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
                var obj = js.DeserializeObject(raw) as Dictionary<string, object>;
                if (obj == null) return new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
                return ToCaseInsensitive(obj);
            }
        }

        private static void WriteOk(HttpListenerResponse resp, object data)
        {
            WriteJson(resp, 200, new Dictionary<string, object>
            {
                { "ok", true },
                { "data", data }
            });
        }

        private static void WriteJson(HttpListenerResponse resp, int statusCode, object payload)
        {
            JavaScriptSerializer js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            string json = js.Serialize(payload);
            byte[] buf = Encoding.UTF8.GetBytes(json);
            resp.StatusCode = statusCode;
            resp.ContentType = "application/json; charset=utf-8";
            resp.AddHeader("Cache-Control", "no-store");
            resp.ContentLength64 = buf.Length;
            resp.OutputStream.Write(buf, 0, buf.Length);
            resp.OutputStream.Close();
        }

        private static void ServeFile(HttpListenerContext ctx, string path)
        {
            if (!File.Exists(path))
            {
                ctx.Response.StatusCode = 404;
                ctx.Response.OutputStream.Close();
                return;
            }
            string ext = Path.GetExtension(path).ToLowerInvariant();
            string mime = "application/octet-stream";
            if (ext == ".html") mime = "text/html; charset=utf-8";
            else if (ext == ".css") mime = "text/css; charset=utf-8";
            else if (ext == ".js") mime = "application/javascript; charset=utf-8";
            else if (ext == ".png") mime = "image/png";
            else if (ext == ".jpg" || ext == ".jpeg") mime = "image/jpeg";
            else if (ext == ".ico") mime = "image/x-icon";
            else if (ext == ".svg") mime = "image/svg+xml";
            else if (ext == ".json") mime = "application/json; charset=utf-8";
            else if (ext == ".geojson") mime = "application/geo+json; charset=utf-8";
            else if (ext == ".kml") mime = "application/vnd.google-earth.kml+xml; charset=utf-8";
            else if (ext == ".gpx") mime = "application/gpx+xml; charset=utf-8";

            byte[] bytes = File.ReadAllBytes(path);
            string rawPath = ctx.Request.Url.AbsolutePath ?? "";
            if (rawPath.StartsWith("/assets/ol/", StringComparison.OrdinalIgnoreCase) ||
                rawPath.StartsWith("/assets/tiles", StringComparison.OrdinalIgnoreCase))
            {
                ctx.Response.AddHeader("Cache-Control", "public, max-age=86400");
            }
            else if (ext == ".html" || ext == ".js" || ext == ".css")
            {
                ctx.Response.AddHeader("Cache-Control", "no-cache");
            }
            ctx.Response.StatusCode = 200;
            ctx.Response.ContentType = mime;
            ctx.Response.ContentLength64 = bytes.Length;
            ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
            ctx.Response.OutputStream.Close();
        }
    }
}
