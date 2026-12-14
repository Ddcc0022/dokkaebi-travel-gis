# -*- coding: utf-8 -*-
"""Emit C# (app/src/NhaTrangRoadGraph.cs) and Access VBA (build/road_vba_data.py) from nt_road_network.json."""
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(__file__))
NET_PATH = os.path.join(ROOT, "build", "nt_road_network.json")
CS_OUT = os.path.join(ROOT, "app", "src", "NhaTrangRoadGraph.cs")
VBA_OUT = os.path.join(ROOT, "build", "road_vba_data.py")


def dp_vba(pts, eps=0.00045):
    """Slightly coarser simplification for MS Access VBA canvas (~6-10 vertices per corridor)."""
    if len(pts) <= 2:
        return pts
    la1, ln1 = pts[0]
    la2, ln2 = pts[-1]
    dx, dy = ln2 - ln1, la2 - la1
    denom = math.hypot(dx, dy)
    best_d, best_i = -1.0, 0
    for i in range(1, len(pts) - 1):
        la0, ln0 = pts[i]
        d = math.hypot(ln0 - ln1, la0 - la1) if denom == 0 else abs(dy * ln0 - dx * la0 + ln2 * la1 - la2 * ln1) / denom
        if d > best_d:
            best_d, best_i = d, i
    if best_d > eps:
        l = dp_vba(pts[: best_i + 1], eps)
        r = dp_vba(pts[best_i:], eps)
        return l[:-1] + r
    return [pts[0], pts[-1]]


def cs_str(s):
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


def vba_ascii(s):
    """Return VBA expression reconstructing Unicode Vietnamese text safely via ChrW."""
    out = []
    buf = []
    for ch in s:
        if ord(ch) < 128 and ch != '"':
            buf.append(ch)
        else:
            if buf:
                out.append('"' + "".join(buf) + '"')
                buf = []
            if ch == '"':
                out.append('Chr(34)')
            else:
                out.append(f"ChrW({ord(ch)})")
    if buf:
        out.append('"' + "".join(buf) + '"')
    return " & ".join(out) if out else '""'


def build_cs(data):
    node_keys = list(data["nodes"].keys())
    n_idx = {k: i for i, k in enumerate(node_keys)}
    edges = data["edges"]

    lines = [
        "using System;",
        "using System.Collections.Generic;",
        "using System.Globalization;",
        "using System.Text;",
        "",
        "namespace DokkaebiApp",
        "{",
        "    public sealed class RoadSubLeg",
        "    {",
        "        public string Mode; // road | sea | cable",
        "        public string StreetSummary;",
        "        public double DistKm;",
        "        public int Minutes;",
        "        public List<double[]> Points;",
        "        public List<string> Steps;",
        "    }",
        "",
        "    public sealed class RoadRouteResult",
        "    {",
        "        public double TotalKm;",
        "        public int TotalMinutes;",
        "        public string StreetSummary;",
        "        public List<RoadSubLeg> SubLegs = new List<RoadSubLeg>();",
        "        public List<string> Steps = new List<string>();",
        "        public List<double[]> AllPoints = new List<double[]>();",
        "    }",
        "",
        "    public static class NhaTrangRoadGraph",
        "    {",
        "        private struct RNode",
        "        {",
        "            public string Id, Name;",
        "            public double Lat, Lng;",
        "            public bool IsIsland;",
        "        }",
        "",
        "        private struct REdge",
        "        {",
        "            public int U, V;",
        "            public string Kind, Street;",
        "            public double Km;",
        "            public double[,] Pts;",
        "        }",
        "",
        "        private static readonly RNode[] Nodes = new RNode[]",
        "        {",
    ]
    for k in node_keys:
        nd = data["nodes"][k]
        lines.append(
            f"            new RNode {{ Id = {cs_str(k)}, Name = {cs_str(nd['name'])}, Lat = {nd['lat']}, Lng = {nd['lng']}, IsIsland = {'true' if nd['kind']=='island' else 'false'} }},"
        )
    lines.append("        };")
    lines.append("")
    lines.append("        private static readonly REdge[] Edges = new REdge[]")
    lines.append("        {")
    for e in edges:
        pts_init = ", ".join(f"{{ {p[0]}, {p[1]} }}" for p in e["pts"])
        lines.append(
            f"            new REdge {{ U = {n_idx[e['u']]}, V = {n_idx[e['v']]}, Kind = {cs_str(e['kind'])}, Street = {cs_str(e['street'])}, Km = {e['km']}, Pts = new double[,] {{ {pts_init} }} }},"
        )
    lines.extend([
        "        };",
        "",
        "        private static int SnapNode(double lat, double lng)",
        "        {",
        "            // Detect offshore island points (Hon Mun, Hon Tam, Hon Tre)",
        "            bool wantIsland = (lng > 109.225 && lat < 12.238);",
        "            if (!wantIsland)",
        "            {",
        "                for (int i = 0; i < Nodes.Length; i++)",
        "                {",
        "                    if (Nodes[i].IsIsland && TravelAlgorithms.KcChimBay(lat, lng, Nodes[i].Lat, Nodes[i].Lng) < 1.2)",
        "                    { wantIsland = true; break; }",
        "                }",
        "            }",
        "            int best = -1; double bestD = double.MaxValue;",
        "            for (int i = 0; i < Nodes.Length; i++)",
        "            {",
        "                if (wantIsland != Nodes[i].IsIsland) continue;",
        "                double d = TravelAlgorithms.KcChimBay(lat, lng, Nodes[i].Lat, Nodes[i].Lng);",
        "                if (d < bestD) { bestD = d; best = i; }",
        "            }",
        "            if (best < 0)",
        "            {",
        "                for (int i = 0; i < Nodes.Length; i++)",
        "                {",
        "                    double d = TravelAlgorithms.KcChimBay(lat, lng, Nodes[i].Lat, Nodes[i].Lng);",
        "                    if (d < bestD) { bestD = d; best = i; }",
        "                }",
        "            }",
        "            return best;",
        "        }",
        "",
        "        private static bool InNhaTrangBounds(double lat, double lng)",
        "        {",
        "            return lat >= 12.10 && lat <= 12.40 && lng >= 109.12 && lng <= 109.36;",
        "        }",
        "",
        "        public static RoadRouteResult RouteLeg(double lat1, double lng1, double lat2, double lng2)",
        "        {",
        "            var res = new RoadRouteResult();",
        "            double straight = TravelAlgorithms.KcChimBay(lat1, lng1, lat2, lng2);",
        "            if (straight < 0.02 || !InNhaTrangBounds(lat1, lng1) || !InNhaTrangBounds(lat2, lng2))",
        "            {",
        "                double km = straight < 0.02 ? Math.Round(straight * TravelAlgorithms.HeSoDuong, 2) : TravelAlgorithms.KcChimBay(lat1, lng1, lat2, lng2) * TravelAlgorithms.HeSoDuong;",
        "                km = Math.Round(km, 2);",
        "                int mins = km <= 0 ? 0 : Math.Max(1, (int)Math.Round(km / 25.0 * 60.0));",
        "                var pts = new List<double[]> { new double[] { lat1, lng1 }, new double[] { lat2, lng2 } };",
        "                res.TotalKm = km; res.TotalMinutes = mins; res.StreetSummary = \"Đường nội bộ Nha Trang\";",
        "                res.AllPoints = pts;",
        "                res.Steps.Add(\"Di chuyển trực tiếp (~\" + km.ToString(\"0.00\", CultureInfo.InvariantCulture) + \" km)\");",
        "                res.SubLegs.Add(new RoadSubLeg { Mode = \"road\", StreetSummary = res.StreetSummary, DistKm = km, Minutes = mins, Points = pts, Steps = new List<string>(res.Steps) });",
        "                return res;",
        "            }",
        "",
        "            int s = SnapNode(lat1, lng1);",
        "            int t = SnapNode(lat2, lng2);",
        "            if (s == t)",
        "            {",
        "                double km = Math.Round(Math.Max(0.05, straight * 1.15), 2);",
        "                int mins = Math.Max(2, (int)Math.Round(km / 22.0 * 60.0));",
        "                var pts = new List<double[]> { new double[] { lat1, lng1 }, new double[] { lat2, lng2 } };",
        "                string street = \"Đường \" + Nodes[s].Name;",
        "                res.TotalKm = km; res.TotalMinutes = mins; res.StreetSummary = Nodes[s].Name;",
        "                res.AllPoints = pts;",
        "                res.Steps.Add(\"Đi dọc \" + Nodes[s].Name + \" (\" + km.ToString(\"0.00\", CultureInfo.InvariantCulture) + \" km — ~\" + mins + \" phút)\");",
        "                res.SubLegs.Add(new RoadSubLeg { Mode = Nodes[s].IsIsland ? \"sea\" : \"road\", StreetSummary = street, DistKm = km, Minutes = mins, Points = pts, Steps = new List<string>(res.Steps) });",
        "                return res;",
        "            }",
        "",
        "            int n = Nodes.Length;",
        "            double[] dist = new double[n];",
        "            int[] prevNode = new int[n];",
        "            int[] prevEdge = new int[n];",
        "            bool[] used = new bool[n];",
        "            for (int i = 0; i < n; i++) { dist[i] = 1e18; prevNode[i] = -1; prevEdge[i] = -1; }",
        "            dist[s] = 0;",
        "            for (int iter = 0; iter < n; iter++)",
        "            {",
        "                int u = -1;",
        "                for (int i = 0; i < n; i++)",
        "                    if (!used[i] && (u < 0 || dist[i] < dist[u])) u = i;",
        "                if (u < 0 || dist[u] >= 1e17 || u == t) break;",
        "                used[u] = true;",
        "                for (int e = 0; e < Edges.Length; e++)",
        "                {",
        "                    int v = -1;",
        "                    if (Edges[e].U == u) v = Edges[e].V;",
        "                    else if (Edges[e].V == u) v = Edges[e].U;",
        "                    if (v < 0) continue;",
        "                    double w = Edges[e].Km;",
        "                    if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prevNode[v] = u; prevEdge[v] = e; }",
        "                }",
        "            }",
        "",
        "            var pathEdges = new List<int>();",
        "            var pathDirs = new List<bool>(); // true = U->V, false = V->U",
        "            int cur = t;",
        "            while (cur != s && prevEdge[cur] >= 0)",
        "            {",
        "                int ei = prevEdge[cur];",
        "                pathEdges.Add(ei);",
        "                pathDirs.Add(Edges[ei].V == cur);",
        "                cur = prevNode[cur];",
        "            }",
        "            pathEdges.Reverse();",
        "            pathDirs.Reverse();",
        "",
        "            if (pathEdges.Count == 0)",
        "            {",
        "                double km = Math.Round(straight * TravelAlgorithms.HeSoDuong, 2);",
        "                int mins = Math.Max(3, (int)Math.Round(km / 25.0 * 60.0));",
        "                var pts = new List<double[]> { new double[] { lat1, lng1 }, new double[] { lat2, lng2 } };",
        "                res.TotalKm = km; res.TotalMinutes = mins; res.StreetSummary = \"Nha Trang\"; res.AllPoints = pts;",
        "                res.SubLegs.Add(new RoadSubLeg { Mode = \"road\", StreetSummary = \"Nha Trang\", DistKm = km, Minutes = mins, Points = pts, Steps = new List<string> { \"Di chuyển (~\" + km.ToString(\"0.00\", CultureInfo.InvariantCulture) + \" km)\" } });",
        "                return res;",
        "            }",
        "",
        "            // Group consecutive path edges into sub-legs split whenever transport mode changes (road <-> sea/cable)",
        "            double snapStartKm = Nodes[s].IsIsland ? 0 : TravelAlgorithms.KcChimBay(lat1, lng1, Nodes[s].Lat, Nodes[s].Lng);",
        "            double snapEndKm = Nodes[t].IsIsland ? 0 : TravelAlgorithms.KcChimBay(Nodes[t].Lat, Nodes[t].Lng, lat2, lng2);",
        "            RoadSubLeg activeSub = null;",
        "            string curStepStreet = null;",
        "            double curStepKm = 0;",
        "            string curStepMode = null;",
        "            var uniqueStreets = new List<string>();",
        "",
        "            Action flushStep = () => {",
        "                if (activeSub == null || string.IsNullOrEmpty(curStepStreet)) return;",
        "                double k = Math.Round(curStepKm, 2);",
        "                double spd = (curStepMode == \"sea\") ? 26.0 : ((curStepMode == \"cable\") ? 24.0 : 25.0);",
        "                int m = Math.Max(1, (int)Math.Round(k / spd * 60.0));",
        "                string verb = curStepMode == \"sea\" ? \"Đi tàu / cano qua \" : (curStepMode == \"cable\" ? \"Đi cáp treo / tàu cao tốc: \" : \"Đi theo \");",
        "                string txt = verb + curStepStreet + \" (\" + k.ToString(\"0.00\", CultureInfo.InvariantCulture) + \" km — ~\" + m + \" phút)\";",
        "                activeSub.Steps.Add(txt);",
        "                res.Steps.Add(txt);",
        "                curStepStreet = null; curStepKm = 0;",
        "            };",
        "",
        "            for (int i = 0; i < pathEdges.Count; i++)",
        "            {",
        "                REdge ed = Edges[pathEdges[i]];",
        "                bool fwd = pathDirs[i];",
        "                if (activeSub == null || activeSub.Mode != ed.Kind)",
        "                {",
        "                    flushStep();",
        "                    activeSub = new RoadSubLeg { Mode = ed.Kind, Points = new List<double[]>(), Steps = new List<string>() };",
        "                    res.SubLegs.Add(activeSub);",
        "                    if (res.SubLegs.Count == 1 && !Nodes[s].IsIsland && snapStartKm > 0.03)",
        "                        activeSub.Points.Add(new double[] { lat1, lng1 });",
        "                }",
        "                int pCount = ed.Pts.GetLength(0);",
        "                for (int pi = 0; pi < pCount; pi++)",
        "                {",
        "                    int srcIdx = fwd ? pi : (pCount - 1 - pi);",
        "                    double plat = ed.Pts[srcIdx, 0], plng = ed.Pts[srcIdx, 1];",
        "                    if (activeSub.Points.Count > 0)",
        "                    {",
        "                        var last = activeSub.Points[activeSub.Points.Count - 1];",
        "                        if (Math.Abs(last[0] - plat) < 1e-6 && Math.Abs(last[1] - plng) < 1e-6) continue;",
        "                    }",
        "                    activeSub.Points.Add(new double[] { plat, plng });",
        "                }",
        "                activeSub.DistKm += ed.Km;",
        "                if (curStepStreet == ed.Street && curStepMode == ed.Kind) { curStepKm += ed.Km; }",
        "                else { flushStep(); curStepStreet = ed.Street; curStepMode = ed.Kind; curStepKm = ed.Km; }",
        "                if (uniqueStreets.Count == 0 || uniqueStreets[uniqueStreets.Count - 1] != ed.Street)",
        "                    uniqueStreets.Add(ed.Street);",
        "            }",
        "            flushStep();",
        "",
        "            if (activeSub != null && !Nodes[t].IsIsland && snapEndKm > 0.03)",
        "            {",
        "                activeSub.Points.Add(new double[] { lat2, lng2 });",
        "            }",
        "            if (res.SubLegs.Count > 0)",
        "            {",
        "                if (!Nodes[s].IsIsland) res.SubLegs[0].DistKm += snapStartKm;",
        "                if (!Nodes[t].IsIsland) res.SubLegs[res.SubLegs.Count - 1].DistKm += snapEndKm;",
        "            }",
        "",
        "            double sumKm = 0; int sumMin = 0;",
        "            foreach (var sub in res.SubLegs)",
        "            {",
        "                sub.DistKm = Math.Round(Math.Max(0.05, sub.DistKm), 2);",
        "                double spd = (sub.Mode == \"sea\") ? 26.0 : ((sub.Mode == \"cable\") ? 24.0 : 25.0);",
        "                sub.Minutes = Math.Max(1, (int)Math.Round(sub.DistKm / spd * 60.0));",
        "                sub.StreetSummary = string.Join(\" → \", sub.Steps.Count > 0 ? new string[] { uniqueStreets[0] } : new string[0]);",
        "                if (sub.Steps.Count > 0)",
        "                {",
        "                    var names = new List<string>();",
        "                    foreach (var st in sub.Steps)",
        "                    {",
        "                        int paren = st.IndexOf('(');",
        "                        string clean = paren > 0 ? st.Substring(0, paren).Trim() : st;",
        "                        clean = clean.Replace(\"Đi theo \", \"\").Replace(\"Đi tàu / cano qua \", \"\").Replace(\"Đi cáp treo / tàu cao tốc: \", \"\");",
        "                        if (!names.Contains(clean)) names.Add(clean);",
        "                    }",
        "                    sub.StreetSummary = string.Join(\" → \", names.ToArray());",
        "                }",
        "                sumKm += sub.DistKm; sumMin += sub.Minutes;",
        "                foreach (var pt in sub.Points)",
        "                {",
        "                    if (res.AllPoints.Count == 0 || Math.Abs(res.AllPoints[res.AllPoints.Count - 1][0] - pt[0]) > 1e-6 || Math.Abs(res.AllPoints[res.AllPoints.Count - 1][1] - pt[1]) > 1e-6)",
        "                        res.AllPoints.Add(pt);",
        "                }",
        "            }",
        "            res.TotalKm = Math.Round(Math.Max(0.05, sumKm), 2);",
        "            res.TotalMinutes = Math.Max(1, sumMin);",
        "            res.StreetSummary = string.Join(\" → \", uniqueStreets.ToArray());",
        "            return res;",
        "        }",
        "",
        "        public static double CalcDistanceKm(double lat1, double lng1, double lat2, double lng2)",
        "        {",
        "            double straight = TravelAlgorithms.KcChimBay(lat1, lng1, lat2, lng2);",
        "            if (straight < 0.02) return Math.Round(straight * TravelAlgorithms.HeSoDuong, 2);",
        "            if (!InNhaTrangBounds(lat1, lng1) || !InNhaTrangBounds(lat2, lng2))",
        "                return Math.Round(straight * TravelAlgorithms.HeSoDuong, 2);",
        "            return RouteLeg(lat1, lng1, lat2, lng2).TotalKm;",
        "        }",
        "    }",
        "}",
    ])
    return "\n".join(lines) + "\n"


def build_vba_module(data):
    """Build pure VBA standard module MOD_ROAD using nt_road_network.json (simplified vertices for fast VBA canvas & HTML)."""
    node_keys = list(data["nodes"].keys())
    n_idx = {k: i for i, k in enumerate(node_keys)}
    edges = data["edges"]
    n_cnt = len(node_keys)
    e_cnt = len(edges)

    # Simplify edge geometry gently for Access VBA (~4-8 pts per road corridor)
    simp_edges = []
    for e in edges:
        spts = dp_vba(e["pts"], eps=0.00045) if e["kind"] == "road" else e["pts"]
        simp_edges.append({**e, "spts": spts})

    init_chunks = []
    # Build node init statements in small batches (15 nodes per sub so VBA stays far below procedure limit)
    for bi in range(0, n_cnt, 15):
        sub_name = f"InitNodes_{bi // 15}"
        sub_lines = [f"Private Sub {sub_name}()"]
        for i in range(bi, min(bi + 15, n_cnt)):
            k = node_keys[i]
            nd = data["nodes"][k]
            sub_lines.append(
                f'    R_NName({i}) = {vba_ascii(nd["name"])}: R_NLat({i}) = {nd["lat"]}: R_NLng({i}) = {nd["lng"]}: R_NIsIsl({i}) = {"True" if nd["kind"]=="island" else "False"}'
            )
        sub_lines.append("End Sub")
        init_chunks.append((sub_name, "\n".join(sub_lines)))

    for bi in range(0, e_cnt, 10):
        sub_name = f"InitEdges_{bi // 10}"
        sub_lines = [f"Private Sub {sub_name}()"]
        for i in range(bi, min(bi + 10, e_cnt)):
            e = simp_edges[i]
            pstr = ";".join(f"{p[0]:.5f},{p[1]:.5f}" for p in e["spts"])
            sub_lines.append(
                f'    R_EU({i}) = {n_idx[e["u"]]}: R_EV({i}) = {n_idx[e["v"]]}: R_EKind({i}) = "{e["kind"]}": R_EStreet({i}) = {vba_ascii(e["street"])}: R_EKm({i}) = {e["km"]}: R_EPts({i}) = "{pstr}"'
            )
        sub_lines.append("End Sub")
        init_chunks.append((sub_name, "\n".join(sub_lines)))

    call_all = "\n    ".join(f"{nm}" for nm, _ in init_chunks)
    all_subs = "\n\n".join(code for _, code in init_chunks)

    vba = f'''
Option Compare Database
Option Explicit

Private Const R_N As Integer = {n_cnt}
Private Const R_M As Integer = {e_cnt}

Private mRoadReady As Boolean
Private R_NName(0 To {n_cnt - 1}) As String
Private R_NLat(0 To {n_cnt - 1}) As Double
Private R_NLng(0 To {n_cnt - 1}) As Double
Private R_NIsIsl(0 To {n_cnt - 1}) As Boolean

Private R_EU(0 To {e_cnt - 1}) As Integer
Private R_EV(0 To {e_cnt - 1}) As Integer
Private R_EKind(0 To {e_cnt - 1}) As String
Private R_EStreet(0 To {e_cnt - 1}) As String
Private R_EKm(0 To {e_cnt - 1}) As Double
Private R_EPts(0 To {e_cnt - 1}) As String

Public Sub EnsureRoadGraph()
    If mRoadReady Then Exit Sub
    {call_all}
    mRoadReady = True
End Sub

{all_subs}

Private Function RoadHavKm(ByVal la1 As Double, ByVal ln1 As Double, ByVal la2 As Double, ByVal ln2 As Double) As Double
    Const PI As Double = 3.14159265358979
    Dim dLa As Double, dLn As Double, a As Double
    dLa = (la2 - la1) * PI / 180#
    dLn = (ln2 - ln1) * PI / 180#
    a = Sin(dLa / 2#) ^ 2 + Cos(la1 * PI / 180#) * Cos(la2 * PI / 180#) * Sin(dLn / 2#) ^ 2
    If a > 1# Then a = 1#
    RoadHavKm = 6371# * 2# * Atn(Sqr(a) / Sqr(IIf(1# - a <= 0#, 1E-12, 1# - a)))
End Function

Private Function SnapRoadNode(ByVal lat As Double, ByVal lng As Double) As Integer
    Dim i As Integer, wantIsl As Boolean, best As Integer, bestD As Double, d As Double
    EnsureRoadGraph
    wantIsl = (lng > 109.225 And lat < 12.238)
    If Not wantIsl Then
        For i = 0 To R_N - 1
            If R_NIsIsl(i) Then
                If RoadHavKm(lat, lng, R_NLat(i), R_NLng(i)) < 1.2 Then
                    wantIsl = True
                    Exit For
                End If
            End If
        Next
    End If
    best = -1: bestD = 1E+18
    For i = 0 To R_N - 1
        If R_NIsIsl(i) = wantIsl Then
            d = RoadHavKm(lat, lng, R_NLat(i), R_NLng(i))
            If d < bestD Then bestD = d: best = i
        End If
    Next
    SnapRoadNode = best
End Function

Public Function RoadLegDistanceKm(ByVal lat1 As Double, ByVal lng1 As Double, ByVal lat2 As Double, ByVal lng2 As Double) As Double
    Dim pts As String, modes As String, stepsTxt As String, km As Double
    RoadRouteLeg lat1, lng1, lat2, lng2, pts, modes, stepsTxt, km
    RoadLegDistanceKm = km
End Function

' Tra ve:
' - outPts: "lat,lng;lat,lng;..." (hoac nhieu sub-leg tach bang "|", tuong ung outModes "road|sea")
' - outModes: "road" hoac "road|sea" / "sea|road" / "cable"
' - outSteps: huong dan tung tuyen duong ngan cach bang vbCrLf
' - outKm: tong quang duong thuc te (km)
Public Sub RoadRouteLeg(ByVal lat1 As Double, ByVal lng1 As Double, ByVal lat2 As Double, ByVal lng2 As Double, _
                        ByRef outPts As String, ByRef outModes As String, ByRef outSteps As String, ByRef outKm As Double)
    Dim s As Integer, t As Integer, straight As Double, i As Integer, k As Integer, u As Integer, v As Integer
    Dim dist(0 To R_N - 1) As Double, prevN(0 To R_N - 1) As Integer, prevE(0 To R_N - 1) As Integer, used(0 To R_N - 1) As Boolean
    Dim pEdges() As Integer, pFwd() As Boolean, peCnt As Integer, cur As Integer, ei As Integer

    EnsureRoadGraph
    straight = RoadHavKm(lat1, lng1, lat2, lng2)
    If straight < 0.02 Or lat1 < 12.1 Or lat1 > 12.4 Or lng1 < 109.12 Or lng1 > 109.36 Or _
       lat2 < 12.1 Or lat2 > 12.4 Or lng2 < 109.12 Or lng2 > 109.36 Then
        outKm = Round(straight * 1.3, 2)
        If outKm < 0.05 And straight > 0.005 Then outKm = 0.05
        outPts = Trim$(Replace(Format(lat1, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng1, "0.00000"), ",", ".")) & ";" & _
                 Trim$(Replace(Format(lat2, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng2, "0.00000"), ",", "."))
        outModes = "road"
        outSteps = ChrW(272) & "i chuy" & ChrW(7875) & "n n" & ChrW(7897) & "i b" & ChrW(7897) & " (" & Format(outKm, "0.00") & " km)"
        Exit Sub
    End If

    s = SnapRoadNode(lat1, lng1)
    t = SnapRoadNode(lat2, lng2)
    If s < 0 Or t < 0 Or s = t Then
        outKm = Round(IIf(straight * 1.15 < 0.05, 0.05, straight * 1.15), 2)
        outPts = Trim$(Replace(Format(lat1, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng1, "0.00000"), ",", ".")) & ";" & _
                 Trim$(Replace(Format(lat2, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng2, "0.00000"), ",", "."))
        outModes = IIf(s >= 0 And R_NIsIsl(s), "sea", "road")
        outSteps = "Theo " & R_NName(IIf(s >= 0, s, 0)) & " (" & Format(outKm, "0.00") & " km)"
        Exit Sub
    End If

    For i = 0 To R_N - 1: dist(i) = 1E+18: prevN(i) = -1: prevE(i) = -1: used(i) = False: Next
    dist(s) = 0#
    For k = 0 To R_N - 1
        u = -1
        For i = 0 To R_N - 1
            If Not used(i) Then
                If u < 0 Then
                    u = i
                ElseIf dist(i) < dist(u) Then
                    u = i
                End If
            End If
        Next
        If u < 0 Or dist(u) >= 1E+17 Or u = t Then Exit For
        used(u) = True
        For i = 0 To R_M - 1
            v = -1
            If R_EU(i) = u Then
                v = R_EV(i)
            ElseIf R_EV(i) = u Then
                v = R_EU(i)
            End If
            If v >= 0 Then
                If dist(u) + R_EKm(i) < dist(v) Then
                    dist(v) = dist(u) + R_EKm(i)
                    prevN(v) = u
                    prevE(v) = i
                End If
            End If
        Next
    Next

    peCnt = 0: cur = t
    Do While cur <> s And prevE(cur) >= 0
        ReDim Preserve pEdges(peCnt): ReDim Preserve pFwd(peCnt)
        ei = prevE(cur)
        pEdges(peCnt) = ei
        pFwd(peCnt) = (R_EV(ei) = cur)
        peCnt = peCnt + 1
        cur = prevN(cur)
    Loop

    If peCnt = 0 Then
        outKm = Round(straight * 1.3, 2)
        outPts = Trim$(Replace(Format(lat1, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng1, "0.00000"), ",", ".")) & ";" & _
                 Trim$(Replace(Format(lat2, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng2, "0.00000"), ",", "."))
        outModes = "road"
        outSteps = "Di chuyen (" & Format(outKm, "0.00") & " km)"
        Exit Sub
    End If

    Dim curMode As String, subPts As String, curSt As String, curStKm As Double, curStMode As String
    Dim arr() As String, pi As Integer, ptStr As String, totalKm As Double
    Dim snapS As Double, snapE As Double
    snapS = IIf(R_NIsIsl(s), 0#, RoadHavKm(lat1, lng1, R_NLat(s), R_NLng(s)))
    snapE = IIf(R_NIsIsl(t), 0#, RoadHavKm(R_NLat(t), R_NLng(t), lat2, lng2))
    totalKm = snapS + snapE
    outPts = "": outModes = "": outSteps = ""
    curMode = "": subPts = "": curSt = "": curStKm = 0: curStMode = ""

    For k = peCnt - 1 To 0 Step -1
        ei = pEdges(k)
        If curMode <> R_EKind(ei) Then
            If subPts <> "" Then
                outPts = IIf(outPts = "", subPts, outPts & "|" & subPts)
                outModes = IIf(outModes = "", curMode, outModes & "|" & curMode)
            End If
            curMode = R_EKind(ei)
            subPts = ""
            If outPts = "" And Not R_NIsIsl(s) And snapS > 0.03 Then
                subPts = Trim$(Replace(Format(lat1, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng1, "0.00000"), ",", "."))
            End If
        End If
        arr = Split(R_EPts(ei), ";")
        If pFwd(k) Then
            For pi = 0 To UBound(arr)
                subPts = IIf(subPts = "", arr(pi), subPts & ";" & arr(pi))
            Next
        Else
            For pi = UBound(arr) To 0 Step -1
                subPts = IIf(subPts = "", arr(pi), subPts & ";" & arr(pi))
            Next
        End If
        totalKm = totalKm + R_EKm(ei)
        If curSt = R_EStreet(ei) And curStMode = R_EKind(ei) Then
            curStKm = curStKm + R_EKm(ei)
        Else
            If curSt <> "" Then
                outSteps = IIf(outSteps = "", "", outSteps & vbCrLf) & "• " & curSt & " (" & Format(curStKm, "0.00") & " km)"
            End If
            curSt = R_EStreet(ei): curStMode = R_EKind(ei): curStKm = R_EKm(ei)
        End If
    Next
    If curSt <> "" Then
        outSteps = IIf(outSteps = "", "", outSteps & vbCrLf) & "• " & curSt & " (" & Format(curStKm, "0.00") & " km)"
    End If
    If Not R_NIsIsl(t) And snapE > 0.03 Then
        ptStr = Trim$(Replace(Format(lat2, "0.00000"), ",", ".")) & "," & Trim$(Replace(Format(lng2, "0.00000"), ",", "."))
        subPts = IIf(subPts = "", ptStr, subPts & ";" & ptStr)
    End If
    If subPts <> "" Then
        outPts = IIf(outPts = "", subPts, outPts & "|" & subPts)
        outModes = IIf(outModes = "", curMode, outModes & "|" & curMode)
    End If
    outKm = Round(IIf(totalKm < 0.05, 0.05, totalKm), 2)
End Sub
'''
    return vba.strip()


def main():
    with open(NET_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    cs_src = build_cs(data)
    with open(CS_OUT, "w", encoding="utf-8") as f:
        f.write(cs_src)
    print(f"Wrote {CS_OUT} ({len(cs_src)} chars)")

    vba_src = build_vba_module(data)
    py_wrapper = (
        "# -*- coding: utf-8 -*-\n"
        '"""Auto-generated Access VBA Road Routing Module (modRoad) from nt_road_network.json."""\n\n'
        "MOD_ROAD = r'''\n"
        + vba_src
        + "\n'''\n"
    )
    with open(VBA_OUT, "w", encoding="utf-8") as f:
        f.write(py_wrapper)
    print(f"Wrote {VBA_OUT} ({len(py_wrapper)} chars, vba={len(vba_src)} chars)")


if __name__ == "__main__":
    main()
