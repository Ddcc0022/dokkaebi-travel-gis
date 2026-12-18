using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

namespace DokkaebiApp
{
    public sealed class SqliteException : Exception
    {
        public int ErrorCode { get; private set; }
        public SqliteException(string message, int code) : base(message)
        {
            ErrorCode = code;
        }
    }

    /// <summary>
    /// Thin thread-safe SQLite wrapper using Windows built-in C:\Windows\System32\winsqlite3.dll.
    /// Requires zero external NuGet native DLLs on Windows 10/11.
    /// </summary>
    public sealed class SqliteDb
    {
        private const string DLL = "winsqlite3.dll";
        private const int SQLITE_OK = 0;
        private const int SQLITE_ROW = 100;
        private const int SQLITE_DONE = 101;
        private const int SQLITE_OPEN_READWRITE = 0x00000002;
        private const int SQLITE_OPEN_CREATE = 0x00000004;
        private const int SQLITE_INTEGER = 1;
        private const int SQLITE_FLOAT = 2;
        private const int SQLITE_TEXT = 3;
        private const int SQLITE_BLOB = 4;
        private const int SQLITE_NULL = 5;

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_open_v2(IntPtr filename, out IntPtr ppDb, int flags, IntPtr zVfs);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_close_v2(IntPtr db);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_busy_timeout(IntPtr db, int ms);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_prepare_v2(IntPtr db, IntPtr zSql, int nByte, out IntPtr ppStmt, out IntPtr pzTail);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_step(IntPtr pStmt);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_finalize(IntPtr pStmt);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_column_count(IntPtr pStmt);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern IntPtr sqlite3_column_name(IntPtr pStmt, int iCol);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_column_type(IntPtr pStmt, int iCol);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern long sqlite3_column_int64(IntPtr pStmt, int iCol);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern double sqlite3_column_double(IntPtr pStmt, int iCol);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern IntPtr sqlite3_column_text(IntPtr pStmt, int iCol);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_column_bytes(IntPtr pStmt, int iCol);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_bind_null(IntPtr pStmt, int idx);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_bind_int64(IntPtr pStmt, int idx, long val);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_bind_double(IntPtr pStmt, int idx, double val);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_bind_text(IntPtr pStmt, int idx, IntPtr val, int nBytes, IntPtr destructor);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern IntPtr sqlite3_errmsg(IntPtr db);

        [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
        private static extern int sqlite3_changes(IntPtr db);

        private readonly object _sync = new object();
        public string DbPath { get; private set; }

        public SqliteDb(string dbPath)
        {
            DbPath = dbPath;
        }

        private static IntPtr AllocUtf8(string s, out int byteLen)
        {
            byte[] bytes = Encoding.UTF8.GetBytes(s ?? "");
            byteLen = bytes.Length;
            IntPtr ptr = Marshal.AllocHGlobal(byteLen + 1);
            if (byteLen > 0) Marshal.Copy(bytes, 0, ptr, byteLen);
            Marshal.WriteByte(ptr, byteLen, 0);
            return ptr;
        }

        private static string ReadUtf8(IntPtr ptr, int byteLen = -1)
        {
            if (ptr == IntPtr.Zero) return "";
            if (byteLen < 0)
            {
                int len = 0;
                while (Marshal.ReadByte(ptr, len) != 0) len++;
                byteLen = len;
            }
            if (byteLen == 0) return "";
            byte[] buf = new byte[byteLen];
            Marshal.Copy(ptr, buf, 0, byteLen);
            return Encoding.UTF8.GetString(buf);
        }

        private IntPtr OpenConnection()
        {
            int len;
            IntPtr pathPtr = AllocUtf8(DbPath, out len);
            try
            {
                IntPtr db;
                int rc = sqlite3_open_v2(pathPtr, out db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, IntPtr.Zero);
                if (rc != SQLITE_OK)
                {
                    string err = db != IntPtr.Zero ? ReadUtf8(sqlite3_errmsg(db)) : ("Code " + rc);
                    if (db != IntPtr.Zero) sqlite3_close_v2(db);
                    throw new SqliteException("Không mở được CSDL SQLite: " + err, rc);
                }
                sqlite3_busy_timeout(db, 5000);
                ExecRaw(db, "PRAGMA foreign_keys = ON;");
                return db;
            }
            finally
            {
                Marshal.FreeHGlobal(pathPtr);
            }
        }

        private static void ExecRaw(IntPtr db, string sql)
        {
            int len;
            IntPtr sqlPtr = AllocUtf8(sql, out len);
            IntPtr stmt = IntPtr.Zero;
            IntPtr tail;
            try
            {
                int rc = sqlite3_prepare_v2(db, sqlPtr, len, out stmt, out tail);
                if (rc != SQLITE_OK)
                    throw new SqliteException(ReadUtf8(sqlite3_errmsg(db)), rc);
                rc = sqlite3_step(stmt);
                if (rc != SQLITE_DONE && rc != SQLITE_ROW)
                    throw new SqliteException(ReadUtf8(sqlite3_errmsg(db)), rc);
            }
            finally
            {
                if (stmt != IntPtr.Zero) sqlite3_finalize(stmt);
                Marshal.FreeHGlobal(sqlPtr);
            }
        }

        private static List<IntPtr> BindParameters(IntPtr stmt, object[] parameters)
        {
            List<IntPtr> allocs = new List<IntPtr>();
            if (parameters == null) return allocs;
            for (int i = 0; i < parameters.Length; i++)
            {
                int idx = i + 1;
                object v = parameters[i];
                if (v == null || v == DBNull.Value)
                {
                    sqlite3_bind_null(stmt, idx);
                }
                else if (v is bool)
                {
                    sqlite3_bind_int64(stmt, idx, ((bool)v) ? 1L : 0L);
                }
                else if (v is int || v is long || v is short || v is byte)
                {
                    sqlite3_bind_int64(stmt, idx, Convert.ToInt64(v));
                }
                else if (v is double || v is float || v is decimal)
                {
                    sqlite3_bind_double(stmt, idx, Convert.ToDouble(v));
                }
                else
                {
                    int blen;
                    IntPtr ptr = AllocUtf8(v.ToString(), out blen);
                    allocs.Add(ptr);
                    // SQLITE_STATIC (0): ptr stays alive until finalize
                    sqlite3_bind_text(stmt, idx, ptr, blen, IntPtr.Zero);
                }
            }
            return allocs;
        }

        public List<Dictionary<string, object>> Query(string sql, params object[] parameters)
        {
            lock (_sync)
            {
                IntPtr db = OpenConnection();
                IntPtr stmt = IntPtr.Zero;
                IntPtr sqlPtr = IntPtr.Zero;
                List<IntPtr> paramPtrs = null;
                try
                {
                    int sqlLen;
                    sqlPtr = AllocUtf8(sql, out sqlLen);
                    IntPtr tail;
                    int rc = sqlite3_prepare_v2(db, sqlPtr, sqlLen, out stmt, out tail);
                    if (rc != SQLITE_OK)
                        throw new SqliteException(ReadUtf8(sqlite3_errmsg(db)), rc);

                    paramPtrs = BindParameters(stmt, parameters);
                    int colCount = sqlite3_column_count(stmt);
                    string[] cols = new string[colCount];
                    for (int c = 0; c < colCount; c++)
                        cols[c] = ReadUtf8(sqlite3_column_name(stmt, c));

                    List<Dictionary<string, object>> rows = new List<Dictionary<string, object>>();
                    while (true)
                    {
                        rc = sqlite3_step(stmt);
                        if (rc == SQLITE_ROW)
                        {
                            Dictionary<string, object> row = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
                            for (int c = 0; c < colCount; c++)
                            {
                                int t = sqlite3_column_type(stmt, c);
                                object val = null;
                                if (t == SQLITE_INTEGER) val = sqlite3_column_int64(stmt, c);
                                else if (t == SQLITE_FLOAT) val = sqlite3_column_double(stmt, c);
                                else if (t == SQLITE_TEXT)
                                {
                                    int bl = sqlite3_column_bytes(stmt, c);
                                    val = ReadUtf8(sqlite3_column_text(stmt, c), bl);
                                }
                                row[cols[c]] = val;
                            }
                            rows.Add(row);
                        }
                        else if (rc == SQLITE_DONE)
                        {
                            break;
                        }
                        else
                        {
                            throw new SqliteException(ReadUtf8(sqlite3_errmsg(db)), rc);
                        }
                    }
                    return rows;
                }
                finally
                {
                    if (stmt != IntPtr.Zero) sqlite3_finalize(stmt);
                    if (paramPtrs != null)
                        foreach (IntPtr p in paramPtrs) Marshal.FreeHGlobal(p);
                    if (sqlPtr != IntPtr.Zero) Marshal.FreeHGlobal(sqlPtr);
                    sqlite3_close_v2(db);
                }
            }
        }

        public Dictionary<string, object> QueryOne(string sql, params object[] parameters)
        {
            List<Dictionary<string, object>> rows = Query(sql, parameters);
            return rows.Count > 0 ? rows[0] : null;
        }

        public object Scalar(string sql, params object[] parameters)
        {
            Dictionary<string, object> row = QueryOne(sql, parameters);
            if (row == null) return null;
            foreach (object v in row.Values) return v;
            return null;
        }

        public int Execute(string sql, params object[] parameters)
        {
            lock (_sync)
            {
                IntPtr db = OpenConnection();
                IntPtr stmt = IntPtr.Zero;
                IntPtr sqlPtr = IntPtr.Zero;
                List<IntPtr> paramPtrs = null;
                try
                {
                    int sqlLen;
                    sqlPtr = AllocUtf8(sql, out sqlLen);
                    IntPtr tail;
                    int rc = sqlite3_prepare_v2(db, sqlPtr, sqlLen, out stmt, out tail);
                    if (rc != SQLITE_OK)
                        throw new SqliteException(ReadUtf8(sqlite3_errmsg(db)), rc);
                    paramPtrs = BindParameters(stmt, parameters);
                    rc = sqlite3_step(stmt);
                    if (rc != SQLITE_DONE && rc != SQLITE_ROW)
                        throw new SqliteException(ReadUtf8(sqlite3_errmsg(db)), rc);
                    return sqlite3_changes(db);
                }
                finally
                {
                    if (stmt != IntPtr.Zero) sqlite3_finalize(stmt);
                    if (paramPtrs != null)
                        foreach (IntPtr p in paramPtrs) Marshal.FreeHGlobal(p);
                    if (sqlPtr != IntPtr.Zero) Marshal.FreeHGlobal(sqlPtr);
                    sqlite3_close_v2(db);
                }
            }
        }

        public void RunTransaction(Action<SqliteTx> work)
        {
            lock (_sync)
            {
                IntPtr db = OpenConnection();
                ExecRaw(db, "BEGIN IMMEDIATE;");
                try
                {
                    SqliteTx tx = new SqliteTx(db);
                    work(tx);
                    ExecRaw(db, "COMMIT;");
                }
                catch
                {
                    try { ExecRaw(db, "ROLLBACK;"); } catch { }
                    throw;
                }
                finally
                {
                    sqlite3_close_v2(db);
                }
            }
        }

        public static bool ValidateBackupDatabase(string candidatePath, out string error)
        {
            error = "";
            if (!File.Exists(candidatePath))
            {
                error = "Tệp không tồn tại.";
                return false;
            }
            string[] reqTables = new string[]
            {
                "XaPhuong", "LoaiDDDV", "DiemDenDichVu", "LoaiDVDK", "DVDiKem",
                "LoaiNV", "NhanVien", "LoaiKH", "KhachHang", "LichTrinh", "ChiTietLichTrinh"
            };
            try
            {
                SqliteDb testDb = new SqliteDb(candidatePath);
                string integrity = Convert.ToString(testDb.Scalar("PRAGMA integrity_check;"));
                if (!string.Equals(integrity, "ok", StringComparison.OrdinalIgnoreCase))
                {
                    error = "Tệp CSDL bị hỏng: " + integrity;
                    return false;
                }
                List<Dictionary<string, object>> tbls = testDb.Query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
                HashSet<string> set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                HashSet<string> erdSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var r in tbls)
                {
                    string tname = Convert.ToString(r["name"]);
                    set.Add(tname);
                    if (!tname.StartsWith("sys_", StringComparison.OrdinalIgnoreCase))
                        erdSet.Add(tname);
                }
                foreach (string req in reqTables)
                {
                    if (!set.Contains(req))
                    {
                        error = "Tệp sao lưu thiếu bảng dữ liệu chuẩn: " + req;
                        return false;
                    }
                }
                if (erdSet.Count != 11)
                {
                    error = "Tệp sao lưu không đúng chuẩn 11 bảng ERD (tìm thấy " + erdSet.Count + " bảng nghiệp vụ).";
                    return false;
                }
                int totalCols = 0;
                int totalFks = 0;
                foreach (string req in reqTables)
                {
                    totalCols += testDb.Query("PRAGMA table_info(" + req + ");").Count;
                    totalFks += testDb.Query("PRAGMA foreign_key_list(" + req + ");").Count;
                }
                if ((totalCols != 52 && totalCols != 53) || totalFks != 10)
                {
                    error = "Tệp sao lưu chưa đúng lược đồ ERD 11 bảng (yêu cầu 52–53 cột, 10 khóa ngoại; hiện có " + totalCols + " cột, " + totalFks + " FK).";
                    return false;
                }
                return true;
            }
            catch (Exception ex)
            {
                error = ex.Message;
                return false;
            }
        }

        public void EnsureV9Schema()
        {
            lock (_sync)
            {
                var ddCols = Query("PRAGMA table_info(DiemDenDichVu);");
                bool hasGiaVe = false;
                foreach (var c in ddCols)
                {
                    if (string.Equals(Convert.ToString(c["name"] ?? ""), "GiaVe", StringComparison.OrdinalIgnoreCase))
                        hasGiaVe = true;
                }

                var ctCols = Query("PRAGMA table_info(ChiTietLichTrinh);");
                bool hasSoLuongVe = false;
                bool hasMaDVDK = false;
                bool hasSoLuongDVDK = false;
                bool hasLegacyCtCols = false;
                foreach (var c in ctCols)
                {
                    string cn = Convert.ToString(c["name"] ?? "");
                    if (string.Equals(cn, "SoLuongVeDDDV", StringComparison.OrdinalIgnoreCase)) hasSoLuongVe = true;
                    if (string.Equals(cn, "MaDVDK", StringComparison.OrdinalIgnoreCase)) hasMaDVDK = true;
                    if (string.Equals(cn, "SoLuongDVDK", StringComparison.OrdinalIgnoreCase)) hasSoLuongDVDK = true;
                    if (string.Equals(cn, "TrangThai", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "GhiChu", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "SoLuongDV", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "LoaiSuCo", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(cn, "MaDDDVThayThe", StringComparison.OrdinalIgnoreCase))
                    {
                        hasLegacyCtCols = true;
                    }
                }

                var ctIdx = Query("PRAGMA index_list(ChiTietLichTrinh);");
                bool hasUniqueOrderIdx = false;
                foreach (var idx in ctIdx)
                {
                    string idxName = Convert.ToString(idx["name"] ?? "");
                    if (string.Equals(idxName, "IX_ChiTiet_MaLT_ThuTu", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(idxName, "UX_ChiTiet_MaLT_ThuTu", StringComparison.OrdinalIgnoreCase))
                        hasUniqueOrderIdx = true;
                }

                int totalFks = 0;
                string[] allTables = new string[]
                {
                    "XaPhuong", "LoaiDDDV", "DiemDenDichVu", "LoaiDVDK", "DVDiKem",
                    "LoaiNV", "NhanVien", "LoaiKH", "KhachHang", "LichTrinh", "ChiTietLichTrinh"
                };
                foreach (string t in allTables)
                    totalFks += Query("PRAGMA foreign_key_list(" + t + ");").Count;

                int v9TriggersCount = Convert.ToInt32(Scalar(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' " +
                    "AND name IN ('TR_ChiTiet_R12_Insert','TR_ChiTiet_R12_Update','TR_LichTrinh_R12_Update','TR_ChiTiet_R13_GioDen_Insert','TR_ChiTiet_R13_GioDen_Update') " +
                    "AND sql NOT LIKE '%TrangThai%'") ?? 0);

                bool hasSysChiTietDvdk = Query("SELECT name FROM sqlite_master WHERE type='table' AND name='sys_ChiTietDVDK'").Count > 0;
                bool ctMatchesV9 = hasSoLuongVe && !hasMaDVDK && hasSoLuongDVDK && !hasLegacyCtCols && ctCols.Count == 7 && hasUniqueOrderIdx && totalFks == 10;
                if (hasGiaVe && ctMatchesV9 && hasSysChiTietDvdk && v9TriggersCount == 5)
                    return;

                IntPtr db = OpenConnection();
                try
                {
                    ExecRaw(db, "PRAGMA foreign_keys = OFF;");
                    ExecRaw(db, "BEGIN IMMEDIATE;");
                    try
                    {
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R12_Insert;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R12_Update;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_LichTrinh_R12_Update;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R13_GioDen_Insert;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R13_GioDen_Update;");

                        if (!hasGiaVe)
                        {
                            ExecRaw(db,
                                "CREATE TABLE DiemDenDichVu_v9 (" +
                                "MaDDDV TEXT PRIMARY KEY, " +
                                "MaLoaiDDDV TEXT NOT NULL, " +
                                "MaXP TEXT NOT NULL, " +
                                "TenDDDV TEXT NOT NULL, " +
                                "GioMo TEXT, " +
                                "GioDong TEXT, " +
                                "ShapeDDDV TEXT NOT NULL, " +
                                "GiaVe REAL NOT NULL DEFAULT 0 CONSTRAINT R14_DiemDen_GiaVe CHECK (GiaVe >= 0), " +
                                "CONSTRAINT R3_DiemDen_Gio CHECK ((GioMo IS NULL AND GioDong IS NULL) OR (GioMo IS NOT NULL AND GioDong IS NOT NULL AND GioDong > GioMo)), " +
                                "CONSTRAINT R9_DiemDen_Shape CHECK (upper(TRIM(ShapeDDDV)) LIKE 'POINT(% %)' AND CAST(substr(TRIM(ShapeDDDV), 7, instr(substr(TRIM(ShapeDDDV), 7), ' ') - 1) AS REAL) BETWEEN 108.8 AND 109.6 AND CAST(substr(TRIM(ShapeDDDV), instr(TRIM(ShapeDDDV), ' ') + 1, length(TRIM(ShapeDDDV)) - instr(TRIM(ShapeDDDV), ' ') - 1) AS REAL) BETWEEN 11.5 AND 12.6), " +
                                "CONSTRAINT FK_DiemDen_XaPhuong FOREIGN KEY (MaXP) REFERENCES XaPhuong(MaXP) ON UPDATE CASCADE ON DELETE RESTRICT, " +
                                "CONSTRAINT FK_DiemDen_LoaiDDDV FOREIGN KEY (MaLoaiDDDV) REFERENCES LoaiDDDV(MaLoaiDDDV) ON UPDATE CASCADE ON DELETE RESTRICT" +
                                ");");
                            ExecRaw(db,
                                "INSERT INTO DiemDenDichVu_v9 (MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, GiaVe) " +
                                "SELECT MaDDDV, MaLoaiDDDV, MaXP, TenDDDV, GioMo, GioDong, ShapeDDDV, " +
                                "CASE MaDDDV " +
                                "WHEN 'DD01' THEN 30000 " +
                                "WHEN 'DD04' THEN 30000 " +
                                "WHEN 'DD05' THEN 50000 " +
                                "WHEN 'DD06' THEN 40000 " +
                                "WHEN 'DD07' THEN 250000 " +
                                "WHEN 'DD08' THEN 350000 " +
                                "WHEN 'DD10' THEN 30000 " +
                                "WHEN 'DD12' THEN 950000 " +
                                "WHEN 'DD16' THEN 250000 " +
                                "WHEN 'DD18' THEN 200000 " +
                                "WHEN 'DD19' THEN 150000 " +
                                "WHEN 'DD20' THEN 250000 " +
                                "WHEN 'DD26' THEN 150000 " +
                                "ELSE 0 END " +
                                "FROM DiemDenDichVu;");
                            ExecRaw(db, "DROP TABLE DiemDenDichVu;");
                            ExecRaw(db, "ALTER TABLE DiemDenDichVu_v9 RENAME TO DiemDenDichVu;");
                            ExecRaw(db, "CREATE INDEX IF NOT EXISTS IX_DiemDen_MaXP ON DiemDenDichVu(MaXP);");
                        }

                        if (!hasSysChiTietDvdk)
                        {
                            ExecRaw(db,
                                "CREATE TABLE IF NOT EXISTS sys_ChiTietDVDK (" +
                                "MaLT TEXT NOT NULL, " +
                                "MaDDDV TEXT NOT NULL, " +
                                "MaDVDK TEXT NOT NULL, " +
                                "SoLuongDVDK INTEGER NOT NULL CHECK (SoLuongDVDK > 0), " +
                                "PRIMARY KEY (MaLT, MaDDDV, MaDVDK), " +
                                "CONSTRAINT FK_sys_CTDVDK_ChiTiet FOREIGN KEY (MaDDDV, MaLT) REFERENCES ChiTietLichTrinh(MaDDDV, MaLT) ON UPDATE CASCADE ON DELETE CASCADE, " +
                                "CONSTRAINT FK_sys_CTDVDK_DVDK FOREIGN KEY (MaDVDK) REFERENCES DVDiKem(MaDVDK) ON UPDATE CASCADE ON DELETE RESTRICT" +
                                ");");
                            ExecRaw(db, "CREATE INDEX IF NOT EXISTS IX_sys_ChiTietDVDK_Stop ON sys_ChiTietDVDK(MaLT, MaDDDV);");
                            ExecRaw(db, "CREATE INDEX IF NOT EXISTS IX_sys_ChiTietDVDK_MaDVDK ON sys_ChiTietDVDK(MaDVDK);");
                        }

                        if (!ctMatchesV9)
                        {
                            if (hasMaDVDK)
                            {
                                ExecRaw(db,
                                    "INSERT OR IGNORE INTO sys_ChiTietDVDK (MaLT, MaDDDV, MaDVDK, SoLuongDVDK) " +
                                    "SELECT c.MaLT, c.MaDDDV, c.MaDVDK, " +
                                    (hasSoLuongDVDK ? "CASE WHEN c.SoLuongDVDK IS NOT NULL AND c.SoLuongDVDK > 0 THEN c.SoLuongDVDK ELSE 1 END " : "1 ") +
                                    "FROM ChiTietLichTrinh c " +
                                    "WHERE c.MaDVDK IS NOT NULL AND EXISTS (SELECT 1 FROM DVDiKem dv WHERE dv.MaDVDK = c.MaDVDK);");
                            }

                            ExecRaw(db,
                                "CREATE TABLE ChiTietLichTrinh_v9 (" +
                                "MaDDDV TEXT NOT NULL, " +
                                "MaLT TEXT NOT NULL, " +
                                "ThuTu INTEGER CONSTRAINT R11_ChiTiet_ThuTu CHECK (ThuTu IS NULL OR ThuTu > 0), " +
                                "NgayThamQuan TEXT, " +
                                "GioDen TEXT, " +
                                "SoLuongVeDDDV INTEGER CONSTRAINT R12_ChiTiet_SoLuongVe CHECK (SoLuongVeDDDV IS NULL OR SoLuongVeDDDV > 0), " +
                                "SoLuongDVDK INTEGER CONSTRAINT R15_ChiTiet_SoLuongDVDK CHECK (SoLuongDVDK IS NULL OR SoLuongDVDK > 0), " +
                                "PRIMARY KEY (MaDDDV, MaLT), " +
                                "CONSTRAINT FK_ChiTiet_LichTrinh FOREIGN KEY (MaLT) REFERENCES LichTrinh(MaLT) ON UPDATE CASCADE ON DELETE CASCADE, " +
                                "CONSTRAINT FK_ChiTiet_DDDV FOREIGN KEY (MaDDDV) REFERENCES DiemDenDichVu(MaDDDV) ON UPDATE CASCADE ON DELETE RESTRICT" +
                                ");");

                            string veExpr = hasSoLuongVe
                                ? "CASE WHEN c.SoLuongVeDDDV IS NOT NULL AND c.SoLuongVeDDDV > 0 THEN c.SoLuongVeDDDV ELSE 1 END"
                                : "1";
                            string slDvExpr =
                                "COALESCE((SELECT SUM(s.SoLuongDVDK) FROM sys_ChiTietDVDK s WHERE s.MaLT = c.MaLT AND s.MaDDDV = c.MaDDDV), " +
                                (hasSoLuongDVDK ? "CASE WHEN c.SoLuongDVDK IS NOT NULL AND c.SoLuongDVDK > 0 THEN c.SoLuongDVDK ELSE NULL END" : "NULL") +
                                ")";

                            ExecRaw(db,
                                "INSERT INTO ChiTietLichTrinh_v9 (MaDDDV, MaLT, ThuTu, NgayThamQuan, GioDen, SoLuongVeDDDV, SoLuongDVDK) " +
                                "SELECT c.MaDDDV, c.MaLT, " +
                                "CASE WHEN c.ThuTu IS NULL THEN NULL ELSE (" +
                                "  SELECT COUNT(*) FROM ChiTietLichTrinh c2 " +
                                "  WHERE c2.MaLT = c.MaLT AND c2.ThuTu IS NOT NULL AND (c2.ThuTu < c.ThuTu OR (c2.ThuTu = c.ThuTu AND c2.MaDDDV <= c.MaDDDV))" +
                                ") END, " +
                                "c.NgayThamQuan, c.GioDen, " + veExpr + ", " + slDvExpr + " " +
                                "FROM ChiTietLichTrinh c;");
                            ExecRaw(db, "DROP TABLE ChiTietLichTrinh;");
                            ExecRaw(db, "ALTER TABLE ChiTietLichTrinh_v9 RENAME TO ChiTietLichTrinh;");
                            ExecRaw(db, "CREATE INDEX IF NOT EXISTS IX_ChiTiet_MaLT ON ChiTietLichTrinh(MaLT);");
                            ExecRaw(db, "CREATE UNIQUE INDEX IF NOT EXISTS UX_ChiTiet_MaLT_ThuTu ON ChiTietLichTrinh(MaLT, ThuTu) WHERE ThuTu IS NOT NULL;");
                        }

                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R12_Insert;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R12_Update;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_LichTrinh_R12_Update;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R13_GioDen_Insert;");
                        ExecRaw(db, "DROP TRIGGER IF EXISTS TR_ChiTiet_R13_GioDen_Update;");
                        ExecRaw(db,
                            "CREATE TRIGGER TR_ChiTiet_R12_Insert BEFORE INSERT ON ChiTietLichTrinh " +
                            "WHEN NEW.NgayThamQuan IS NOT NULL " +
                            "AND EXISTS (SELECT 1 FROM LichTrinh lt WHERE lt.MaLT = NEW.MaLT AND (NEW.NgayThamQuan < lt.NgayBD OR NEW.NgayThamQuan > lt.NgayKT)) " +
                            "BEGIN SELECT RAISE(ABORT, 'R12: Ngày tham quan của điểm đến phải nằm trong khoảng [NgayBD, NgayKT] của lịch trình.'); END;");
                        ExecRaw(db,
                            "CREATE TRIGGER TR_ChiTiet_R12_Update BEFORE UPDATE ON ChiTietLichTrinh " +
                            "WHEN NEW.NgayThamQuan IS NOT NULL " +
                            "AND EXISTS (SELECT 1 FROM LichTrinh lt WHERE lt.MaLT = NEW.MaLT AND (NEW.NgayThamQuan < lt.NgayBD OR NEW.NgayThamQuan > lt.NgayKT)) " +
                            "BEGIN SELECT RAISE(ABORT, 'R12: Ngày tham quan của điểm đến phải nằm trong khoảng [NgayBD, NgayKT] của lịch trình.'); END;");
                        ExecRaw(db,
                            "CREATE TRIGGER TR_LichTrinh_R12_Update BEFORE UPDATE OF NgayBD, NgayKT ON LichTrinh " +
                            "WHEN EXISTS (SELECT 1 FROM ChiTietLichTrinh ct WHERE ct.MaLT = NEW.MaLT AND ct.NgayThamQuan IS NOT NULL AND (ct.NgayThamQuan < NEW.NgayBD OR ct.NgayThamQuan > NEW.NgayKT)) " +
                            "BEGIN SELECT RAISE(ABORT, 'R12: Khoảng ngày lịch trình [NgayBD, NgayKT] mới không bao phủ hết các chặng đã lên lịch.'); END;");
                        ExecRaw(db,
                            "CREATE TRIGGER TR_ChiTiet_R13_GioDen_Insert BEFORE INSERT ON ChiTietLichTrinh " +
                            "WHEN NEW.GioDen IS NOT NULL " +
                            "AND EXISTS (SELECT 1 FROM DiemDenDichVu d WHERE d.MaDDDV = NEW.MaDDDV AND d.GioMo IS NOT NULL AND d.GioDong IS NOT NULL AND (NEW.GioDen < d.GioMo OR NEW.GioDen > d.GioDong)) " +
                            "BEGIN SELECT RAISE(ABORT, 'R12: Giờ đến phải nằm trong khung giờ hoạt động [GioMo, GioDong] của điểm đến.'); END;");
                        ExecRaw(db,
                            "CREATE TRIGGER TR_ChiTiet_R13_GioDen_Update BEFORE UPDATE ON ChiTietLichTrinh " +
                            "WHEN NEW.GioDen IS NOT NULL " +
                            "AND EXISTS (SELECT 1 FROM DiemDenDichVu d WHERE d.MaDDDV = NEW.MaDDDV AND d.GioMo IS NOT NULL AND d.GioDong IS NOT NULL AND (NEW.GioDen < d.GioMo OR NEW.GioDen > d.GioDong)) " +
                            "BEGIN SELECT RAISE(ABORT, 'R12: Giờ đến phải nằm trong khung giờ hoạt động [GioMo, GioDong] của điểm đến.'); END;");

                        ExecRaw(db,
                            "CREATE TABLE IF NOT EXISTS sys_TaiKhoan (" +
                            "TenDangNhap TEXT PRIMARY KEY, " +
                            "MatKhauHash TEXT NOT NULL, " +
                            "LoaiTK TEXT NOT NULL CHECK (LoaiTK IN ('NV', 'KH')), " +
                            "MaNV TEXT UNIQUE REFERENCES NhanVien(MaNV) ON UPDATE CASCADE ON DELETE CASCADE, " +
                            "MaKH TEXT UNIQUE REFERENCES KhachHang(MaKH) ON UPDATE CASCADE ON DELETE CASCADE, " +
                            "TrangThai TEXT NOT NULL DEFAULT 'Hoạt động' CHECK (TrangThai IN ('Hoạt động', 'Tạm khóa')), " +
                            "NgayTao TEXT DEFAULT (datetime('now', '+7 hours')), " +
                            "LanDangNhapCuoi TEXT" +
                            ");");
                        ExecRaw(db, "CREATE INDEX IF NOT EXISTS IX_sys_TaiKhoan_MaNV ON sys_TaiKhoan(MaNV);");
                        ExecRaw(db, "CREATE INDEX IF NOT EXISTS IX_sys_TaiKhoan_MaKH ON sys_TaiKhoan(MaKH);");
                        ExecRaw(db,
                            "CREATE TABLE IF NOT EXISTS sys_ViTriLive (" +
                            "MaPhien TEXT PRIMARY KEY, " +
                            "TenDangNhap TEXT NOT NULL DEFAULT '', " +
                            "HoTen TEXT NOT NULL DEFAULT '', " +
                            "VaiTro TEXT NOT NULL DEFAULT '', " +
                            "MaLT TEXT REFERENCES LichTrinh(MaLT) ON UPDATE CASCADE ON DELETE SET NULL, " +
                            "ViDo REAL NOT NULL, " +
                            "KinhDo REAL NOT NULL, " +
                            "DoChinhXac REAL NOT NULL DEFAULT 15, " +
                            "TocDoKmh REAL NOT NULL DEFAULT 0, " +
                            "HuongDi REAL NOT NULL DEFAULT 0, " +
                            "CapNhatLuc TEXT NOT NULL DEFAULT (datetime('now', '+7 hours'))" +
                            ");");
                        ExecRaw(db, "CREATE INDEX IF NOT EXISTS IX_sys_ViTriLive_CapNhat ON sys_ViTriLive(CapNhatLuc);");

                        ExecRaw(db, "COMMIT;");
                    }
                    catch
                    {
                        try { ExecRaw(db, "ROLLBACK;"); } catch { }
                        throw;
                    }
                }
                finally
                {
                    try { ExecRaw(db, "PRAGMA foreign_keys = ON;"); } catch { }
                    sqlite3_close_v2(db);
                }
            }
            EnsureSeededAccounts();
        }

        private void EnsureSeededAccounts()
        {
            var missingNv = Query("SELECT MaNV FROM NhanVien WHERE MaNV NOT IN (SELECT MaNV FROM sys_TaiKhoan WHERE MaNV IS NOT NULL)");
            foreach (var r in missingNv)
            {
                string id = Convert.ToString(r["MaNV"] ?? "").Trim();
                if (string.IsNullOrEmpty(id)) continue;
                string uname = id.ToLowerInvariant();
                string hash = ComputeSaltedSha256("123456", "dkt_" + uname);
                Execute(
                    "INSERT OR IGNORE INTO sys_TaiKhoan (TenDangNhap, MatKhauHash, LoaiTK, MaNV, MaKH, TrangThai) VALUES (?,?,?,?,?,?)",
                    uname, hash, "NV", id, null, "Hoạt động");
            }
            var missingKh = Query("SELECT MaKH FROM KhachHang WHERE MaKH NOT IN (SELECT MaKH FROM sys_TaiKhoan WHERE MaKH IS NOT NULL)");
            foreach (var r in missingKh)
            {
                string id = Convert.ToString(r["MaKH"] ?? "").Trim();
                if (string.IsNullOrEmpty(id)) continue;
                string uname = id.ToLowerInvariant();
                string hash = ComputeSaltedSha256("123456", "dkt_" + uname);
                Execute(
                    "INSERT OR IGNORE INTO sys_TaiKhoan (TenDangNhap, MatKhauHash, LoaiTK, MaNV, MaKH, TrangThai) VALUES (?,?,?,?,?,?)",
                    uname, hash, "KH", null, id, "Hoạt động");
            }
        }

        public static string ComputeSaltedSha256(string password, string salt)
        {
            using (SHA256 sha = SHA256.Create())
            {
                byte[] bytes = Encoding.UTF8.GetBytes((salt ?? "") + ":" + (password ?? ""));
                byte[] dig = sha.ComputeHash(bytes);
                StringBuilder sb = new StringBuilder(dig.Length * 2);
                foreach (byte b in dig) sb.Append(b.ToString("x2"));
                return "sha256:" + salt + ":" + sb.ToString();
            }
        }

        public sealed class SqliteTx
        {
            private readonly IntPtr _db;
            internal SqliteTx(IntPtr db) { _db = db; }

            public int Execute(string sql, params object[] parameters)
            {
                IntPtr stmt = IntPtr.Zero;
                IntPtr sqlPtr = IntPtr.Zero;
                List<IntPtr> paramPtrs = null;
                try
                {
                    int sqlLen;
                    sqlPtr = AllocUtf8(sql, out sqlLen);
                    IntPtr tail;
                    int rc = sqlite3_prepare_v2(_db, sqlPtr, sqlLen, out stmt, out tail);
                    if (rc != SQLITE_OK)
                        throw new SqliteException(ReadUtf8(sqlite3_errmsg(_db)), rc);
                    paramPtrs = BindParameters(stmt, parameters);
                    rc = sqlite3_step(stmt);
                    if (rc != SQLITE_DONE && rc != SQLITE_ROW)
                        throw new SqliteException(ReadUtf8(sqlite3_errmsg(_db)), rc);
                    return sqlite3_changes(_db);
                }
                finally
                {
                    if (stmt != IntPtr.Zero) sqlite3_finalize(stmt);
                    if (paramPtrs != null)
                        foreach (IntPtr p in paramPtrs) Marshal.FreeHGlobal(p);
                    if (sqlPtr != IntPtr.Zero) Marshal.FreeHGlobal(sqlPtr);
                }
            }
        }

        public static string FriendlyError(Exception ex)
        {
            string m = ex.Message ?? "Lỗi không xác định";
            if (m.StartsWith("R1:") || m.StartsWith("R2:") || m.StartsWith("R3:") || m.StartsWith("R4:") ||
                m.StartsWith("R5:") || m.StartsWith("R6:") || m.StartsWith("R7:") || m.StartsWith("R8:") ||
                m.StartsWith("R9:") || m.StartsWith("R10:") || m.StartsWith("R11:") || m.StartsWith("R12:") ||
                m.StartsWith("R13:") || m.StartsWith("R14:") || m.StartsWith("R15:"))
                return m;
            if (m.Contains("KhachHang.SDT") || m.Contains("R7_SDT")) return "R7: Số điện thoại này đã tồn tại trên hệ thống!";
            if (m.Contains("KhachHang.Gmail") || m.Contains("R7_Gmail")) return "R7: Địa chỉ Gmail không hợp lệ hoặc đã tồn tại trên hệ thống!";
            if (m.Contains("FOREIGN KEY constraint failed"))
                return "Vi phạm liên kết khóa ngoại (FK): Dữ liệu đang được tham chiếu ở bảng khác hoặc mã khóa ngoại không tồn tại (10 FK chuẩn ERD + sys_ChiTietDVDK)!";
            if (m.Contains("NgayKT >= NgayBD") || m.Contains("R1_")) return "R1: Ngày kết thúc lịch trình phải lớn hơn hoặc bằng ngày bắt đầu!";
            if (m.Contains("QuangDuong") || m.Contains("R2_")) return "R2: Quãng đường lịch trình phải >= 0 (và > 0 khi có tuyến ShapeLT)!";
            if (m.Contains("GioDong > GioMo") || m.Contains("R3_")) return "R3: Giờ đóng cửa phải lớn hơn giờ mở cửa!";
            if (m.Contains("ChiPhi >= 0") || m.Contains("R4_")) return "R4: Chi phí loại dịch vụ đi kèm không được âm!";
            if (m.Contains("GioiTinh") || m.Contains("R5_")) return "R5: Giới tính khách hàng chỉ nhận 'Nam', 'Nữ' hoặc 'Khác'!";
            if (m.Contains("NgaySinh") || m.Contains("R6_")) return "R6: Ngày sinh khách hàng phải nhỏ hơn ngày hiện tại!";
            if (m.Contains("ThoiLuongThamQuan") || m.Contains("R8_")) return "R8: Thời lượng tham quan phải lớn hơn 0 phút!";
            if (m.Contains("ShapeDDDV") || m.Contains("ShapeDVDK") || m.Contains("R9_")) return "R9: Hình học POINT(KinhDo ViDo) không hợp lệ hoặc ngoài phạm vi Nha Trang!";
            if (m.Contains("ShapeXP") || m.Contains("R10_")) return "R10: Hình học POLYGON của Xã/Phường không hợp lệ (cần tối thiểu 4 đỉnh)!";
            if (m.Contains("IX_ChiTiet_MaLT_ThuTu") || m.Contains("ChiTietLichTrinh.MaLT, ChiTietLichTrinh.ThuTu") || m.Contains("R13_"))
                return "R13: Hai chặng trong cùng lịch trình không được trùng thứ tự (ThuTu)!";
            if (m.Contains("SoLuongDVDK") || m.Contains("R15_"))
                return "R15: Số lượng dịch vụ đi kèm (SoLuongDVDK) phải lớn hơn 0!";
            if (m.Contains("NgayThamQuan") || m.Contains("GioDen") || m.Contains("SoLuongVeDDDV") || m.Contains("R12_"))
                return "R12: Ngày tham quan, giờ đến hoặc số lượng vé (SoLuongVeDDDV > 0) không hợp lệ!";
            if (m.Contains("ThuTu") || m.Contains("R11_")) return "R11: Thứ tự điểm dừng trong lịch trình phải lớn hơn 0!";
            if (m.Contains("GiaVe") || m.Contains("R14_")) return "R14: Giá vé điểm đến (GiaVe) phải lớn hơn hoặc bằng 0!";
            if (m.Contains("UNIQUE constraint failed")) return "Mã định danh hoặc giá trị duy nhất này đã tồn tại trong bảng!";
            return m;
        }
    }
}
