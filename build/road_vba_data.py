# -*- coding: utf-8 -*-
"""Auto-generated Access VBA Road Routing Module (modRoad) from nt_road_network.json."""

MOD_ROAD = r'''
Option Compare Database
Option Explicit

Private Const R_N As Integer = 35
Private Const R_M As Integer = 46

Private mRoadReady As Boolean
Private R_NName(0 To 34) As String
Private R_NLat(0 To 34) As Double
Private R_NLng(0 To 34) As Double
Private R_NIsIsl(0 To 34) As Boolean

Private R_EU(0 To 45) As Integer
Private R_EV(0 To 45) As Integer
Private R_EKind(0 To 45) As String
Private R_EStreet(0 To 45) As String
Private R_EKm(0 To 45) As Double
Private R_EPts(0 To 45) As String

Public Sub EnsureRoadGraph()
    If mRoadReady Then Exit Sub
    InitNodes_0
    InitNodes_1
    InitNodes_2
    InitEdges_0
    InitEdges_1
    InitEdges_2
    InitEdges_3
    InitEdges_4
    mRoadReady = True
End Sub

Private Sub InitNodes_0()
    R_NName(0) = "Ga C" & ChrW(225) & "p treo Vinpearl (C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225) & ")": R_NLat(0) = 12.2016: R_NLng(0) = 109.2159: R_NIsIsl(0) = False
    R_NName(1) = "Khu bi" & ChrW(7879) & "t th" & ChrW(7921) & " B" & ChrW(7843) & "o " & ChrW(272) & ChrW(7841) & "i (C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225) & ")": R_NLat(1) = 12.2028: R_NLng(1) = 109.2178: R_NIsIsl(1) = False
    R_NName(2) = "C" & ChrW(7843) & "ng Du l" & ChrW(7883) & "ch C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225): R_NLat(2) = 12.2066: R_NLng(2) = 109.2155: R_NIsIsl(2) = False
    R_NName(3) = "Vi" & ChrW(7879) & "n H" & ChrW(7843) & "i d" & ChrW(432) & ChrW(417) & "ng h" & ChrW(7885) & "c (C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225) & ")": R_NLat(3) = 12.2075: R_NLng(3) = 109.2144: R_NIsIsl(3) = False
    R_NName(4) = ChrW(272) & ChrW(7847) & "u " & ChrW(273) & ChrW(432) & ChrW(7901) & "ng C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225) & " - Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_NLat(4) = 12.2102: R_NLng(4) = 109.2118: R_NIsIsl(4) = False
    R_NName(5) = "Tr" & ChrW(7847) & "n Ph" & ChrW(250) & " - An Vi" & ChrW(234) & "n / Ph" & ChrW(432) & ChrW(7899) & "c Long": R_NLat(5) = 12.216: R_NLng(5) = 109.2055: R_NIsIsl(5) = False
    R_NName(6) = "Tr" & ChrW(7847) & "n Ph" & ChrW(250) & " - Ho" & ChrW(224) & "ng Di" & ChrW(7879) & "u (Sailing Club)": R_NLat(6) = 12.2335: R_NLng(6) = 109.1988: R_NIsIsl(6) = False
    R_NName(7) = "Tr" & ChrW(7847) & "n Ph" & ChrW(250) & " - Nguy" & ChrW(7877) & "n Th" & ChrW(7883) & " Minh Khai": R_NLat(7) = 12.2386: R_NLng(7) = 109.1972: R_NIsIsl(7) = False
    R_NName(8) = "Qu" & ChrW(7843) & "ng tr" & ChrW(432) & ChrW(7901) & "ng 2/4 (Tr" & ChrW(7847) & "n Ph" & ChrW(250) & ")": R_NLat(8) = 12.2422: R_NLng(8) = 109.1967: R_NIsIsl(8) = False
    R_NName(9) = "Tr" & ChrW(7847) & "n Ph" & ChrW(250) & " - L" & ChrW(234) & " Th" & ChrW(225) & "nh T" & ChrW(244) & "n": R_NLat(9) = 12.2435: R_NLng(9) = 109.1962: R_NIsIsl(9) = False
    R_NName(10) = "Tr" & ChrW(7847) & "n Ph" & ChrW(250) & " - Pasteur (Sheraton)": R_NLat(10) = 12.2448: R_NLng(10) = 109.1959: R_NIsIsl(10) = False
    R_NName(11) = "Tr" & ChrW(7847) & "n Ph" & ChrW(250) & " - Yersin (B" & ChrW(7843) & "o t" & ChrW(224) & "ng Yersin)": R_NLat(11) = 12.248: R_NLng(11) = 109.1963: R_NIsIsl(11) = False
    R_NName(12) = ChrW(272) & ChrW(7847) & "u nam C" & ChrW(7847) & "u Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_NLat(12) = 12.2562: R_NLng(12) = 109.1958: R_NIsIsl(12) = False
    R_NName(13) = ChrW(272) & ChrW(7847) & "u b" & ChrW(7855) & "c C" & ChrW(7847) & "u Tr" & ChrW(7847) & "n Ph" & ChrW(250) & " (C" & ChrW(249) & " Lao - X" & ChrW(243) & "m C" & ChrW(7891) & "n)": R_NLat(13) = 12.262: R_NLng(13) = 109.1992: R_NIsIsl(13) = False
    R_NName(14) = "Ph" & ChrW(7841) & "m V" & ChrW(259) & "n " & ChrW(272) & ChrW(7891) & "ng - Nguy" & ChrW(7877) & "n " & ChrW(272) & ChrW(236) & "nh Chi" & ChrW(7875) & "u (H" & ChrW(242) & "n Ch" & ChrW(7891) & "ng)": R_NLat(14) = 12.272: R_NLng(14) = 109.2044: R_NIsIsl(14) = False
End Sub

Private Sub InitNodes_1()
    R_NName(15) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Ph" & ChrW(7841) & "m V" & ChrW(259) & "n " & ChrW(272) & ChrW(7891) & "ng (B" & ChrW(227) & "i Ti" & ChrW(234) & "n)": R_NLat(15) = 12.2994: R_NLng(15) = 109.2116: R_NIsIsl(15) = False
    R_NName(16) = "Qu" & ChrW(7889) & "c l" & ChrW(7897) & " 1A (V" & ChrW(297) & "nh L" & ChrW(432) & ChrW(417) & "ng)": R_NLat(16) = 12.3418: R_NLng(16) = 109.2145: R_NIsIsl(16) = False
    R_NName(17) = "H" & ChrW(249) & "ng V" & ChrW(432) & ChrW(417) & "ng - Nguy" & ChrW(7877) & "n Th" & ChrW(7883) & " Minh Khai": R_NLat(17) = 12.2392: R_NLng(17) = 109.1945: R_NIsIsl(17) = False
    R_NName(18) = "T" & ChrW(244) & " Hi" & ChrW(7871) & "n Th" & ChrW(224) & "nh - Nguy" & ChrW(7877) & "n Th" & ChrW(7883) & " Minh Khai": R_NLat(18) = 12.2405: R_NLng(18) = 109.1925: R_NIsIsl(18) = False
    R_NName(19) = "Ng" & ChrW(244) & " Gia T" & ChrW(7921) & " - H" & ChrW(7891) & "ng B" & ChrW(224) & "ng": R_NLat(19) = 12.2408: R_NLng(19) = 109.1892: R_NIsIsl(19) = False
    R_NName(20) = "L" & ChrW(234) & " Th" & ChrW(225) & "nh T" & ChrW(244) & "n - H" & ChrW(249) & "ng V" & ChrW(432) & ChrW(417) & "ng": R_NLat(20) = 12.2442: R_NLng(20) = 109.1932: R_NIsIsl(20) = False
    R_NName(21) = "Ng" & ChrW(227) & " 6 Nh" & ChrW(224) & " th" & ChrW(7901) & " N" & ChrW(250) & "i (Th" & ChrW(225) & "i Nguy" & ChrW(234) & "n - L" & ChrW(234) & " Th" & ChrW(225) & "nh T" & ChrW(244) & "n)": R_NLat(21) = 12.2468: R_NLng(21) = 109.1889: R_NIsIsl(21) = False
    R_NName(22) = "Quang Trung - L" & ChrW(227) & "n " & ChrW(212) & "ng (Ch" & ChrW(7907) & " " & ChrW(272) & ChrW(7847) & "m Nam)": R_NLat(22) = 12.2522: R_NLng(22) = 109.1922: R_NIsIsl(22) = False
    R_NName(23) = "Phan B" & ChrW(7897) & "i Ch" & ChrW(226) & "u - Ch" & ChrW(7907) & " " & ChrW(272) & ChrW(7847) & "m": R_NLat(23) = 12.2545: R_NLng(23) = 109.1917: R_NIsIsl(23) = False
    R_NName(24) = "Nguy" & ChrW(7877) & "n B" & ChrW(7881) & "nh Khi" & ChrW(234) & "m - L" & ChrW(234) & " L" & ChrW(7907) & "i": R_NLat(24) = 12.2535: R_NLng(24) = 109.1936: R_NIsIsl(24) = False
    R_NName(25) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng 23/10 (Ch" & ChrW(249) & "a Long S" & ChrW(417) & "n)": R_NLat(25) = 12.2506: R_NLng(25) = 109.1806: R_NIsIsl(25) = False
    R_NName(26) = "N" & ChrW(250) & "t giao Ng" & ChrW(7885) & "c H" & ChrW(7897) & "i (" & ChrW(272) & ChrW(432) & ChrW(7901) & "ng 23/10)": R_NLat(26) = 12.2545: R_NLng(26) = 109.1665: R_NIsIsl(26) = False
    R_NName(27) = ChrW(272) & ChrW(7847) & "u nam C" & ChrW(7847) & "u X" & ChrW(243) & "m B" & ChrW(243) & "ng - Hai Th" & ChrW(225) & "ng T" & ChrW(432): R_NLat(27) = 12.2602: R_NLng(27) = 109.1924: R_NIsIsl(27) = False
    R_NName(28) = "Hai Th" & ChrW(225) & "ng T" & ChrW(432) & " - Th" & ChrW(225) & "p B" & ChrW(224) & " Ponagar": R_NLat(28) = 12.2654: R_NLng(28) = 109.1951: R_NIsIsl(28) = False
    R_NName(29) = "Ng" & ChrW(244) & " " & ChrW(272) & ChrW(7871) & "n - Su" & ChrW(7889) & "i kho" & ChrW(225) & "ng n" & ChrW(243) & "ng Th" & ChrW(225) & "p B" & ChrW(224): R_NLat(29) = 12.2681: R_NLng(29) = 109.1899: R_NIsIsl(29) = False
End Sub

Private Sub InitNodes_2()
    R_NName(30) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Xu" & ChrW(226) & "n Ng" & ChrW(7885) & "c - I-Resort V" & ChrW(297) & "nh Ng" & ChrW(7885) & "c": R_NLat(30) = 12.2921: R_NLng(30) = 109.1715: R_NIsIsl(30) = False
    R_NName(31) = "L" & ChrW(432) & ChrW(417) & "ng " & ChrW(272) & ChrW(7883) & "nh C" & ChrW(7911) & "a - V" & ChrW(297) & "nh Ng" & ChrW(7885) & "c": R_NLat(31) = 12.275: R_NLng(31) = 109.1715: R_NIsIsl(31) = False
    R_NName(32) = ChrW(272) & ChrW(7843) & "o H" & ChrW(242) & "n T" & ChrW(7857) & "m (V" & ChrW(7883) & "nh Nha Trang)": R_NLat(32) = 12.1792: R_NLng(32) = 109.2542: R_NIsIsl(32) = True
    R_NName(33) = ChrW(272) & ChrW(7843) & "o H" & ChrW(242) & "n Mun (V" & ChrW(7883) & "nh Nha Trang)": R_NLat(33) = 12.1676: R_NLng(33) = 109.3011: R_NIsIsl(33) = True
    R_NName(34) = "VinWonders Nha Trang (" & ChrW(272) & ChrW(7843) & "o H" & ChrW(242) & "n Tre)": R_NLat(34) = 12.2183: R_NLng(34) = 109.242: R_NIsIsl(34) = True
End Sub

Private Sub InitEdges_0()
    R_EU(0) = 0: R_EV(0) = 1: R_EKind(0) = "road": R_EStreet(0) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225): R_EKm(0) = 0.3: R_EPts(0) = "12.20160,109.21590;12.20165,109.21685;12.20280,109.21780"
    R_EU(1) = 1: R_EV(1) = 2: R_EKind(1) = "road": R_EStreet(1) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225): R_EKm(1) = 1.467: R_EPts(1) = "12.20280,109.21780;12.20020,109.21474;12.20144,109.21356;12.20377,109.21562;12.20532,109.21489;12.20685,109.21483;12.20660,109.21550"
    R_EU(2) = 2: R_EV(2) = 3: R_EKind(2) = "road": R_EStreet(2) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng C" & ChrW(7847) & "u " & ChrW(272) & ChrW(225): R_EKm(2) = 0.192: R_EPts(2) = "12.20660,109.21550;12.20750,109.21440"
    R_EU(3) = 3: R_EV(3) = 4: R_EKind(3) = "road": R_EStreet(3) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(3) = 0.886: R_EPts(3) = "12.20750,109.21440;12.21131,109.21321;12.21020,109.21180"
    R_EU(4) = 4: R_EV(4) = 5: R_EKind(4) = "road": R_EStreet(4) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(4) = 1.16: R_EPts(4) = "12.21020,109.21180;12.21145,109.21304;12.21600,109.20550"
    R_EU(5) = 5: R_EV(5) = 6: R_EKind(5) = "road": R_EStreet(5) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(5) = 2.298: R_EPts(5) = "12.21600,109.20550;12.21705,109.20697;12.22027,109.20378;12.22381,109.20173;12.22981,109.19881;12.23350,109.19880"
    R_EU(6) = 6: R_EV(6) = 7: R_EKind(6) = "road": R_EStreet(6) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(6) = 0.593: R_EPts(6) = "12.23350,109.19880;12.23860,109.19720"
    R_EU(7) = 7: R_EV(7) = 8: R_EKind(7) = "road": R_EStreet(7) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(7) = 0.404: R_EPts(7) = "12.23860,109.19720;12.24220,109.19670"
    R_EU(8) = 8: R_EV(8) = 9: R_EKind(8) = "road": R_EStreet(8) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(8) = 0.463: R_EPts(8) = "12.24220,109.19670;12.24097,109.19643;12.24350,109.19620"
    R_EU(9) = 9: R_EV(9) = 10: R_EKind(9) = "road": R_EStreet(9) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(9) = 0.259: R_EPts(9) = "12.24350,109.19620;12.24521,109.19637;12.24480,109.19590"
End Sub

Private Sub InitEdges_1()
    R_EU(10) = 10: R_EV(10) = 11: R_EKind(10) = "road": R_EStreet(10) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(10) = 0.379: R_EPts(10) = "12.24480,109.19590;12.24800,109.19630"
    R_EU(11) = 11: R_EV(11) = 12: R_EKind(11) = "road": R_EStreet(11) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(11) = 1.176: R_EPts(11) = "12.24800,109.19630;12.25354,109.19652;12.25676,109.19743;12.25620,109.19580"
    R_EU(12) = 12: R_EV(12) = 13: R_EKind(12) = "road": R_EStreet(12) = "C" & ChrW(7847) & "u Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(12) = 0.801: R_EPts(12) = "12.25620,109.19580;12.25676,109.19743;12.26200,109.19920"
    R_EU(13) = 13: R_EV(13) = 14: R_EKind(13) = "road": R_EStreet(13) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Ph" & ChrW(7841) & "m V" & ChrW(259) & "n " & ChrW(272) & ChrW(7891) & "ng": R_EKm(13) = 1.968: R_EPts(13) = "12.26200,109.19920;12.26619,109.20136;12.26662,109.20427;12.26835,109.20565;12.26983,109.20562;12.27330,109.20301;12.27200,109.20440"
    R_EU(14) = 14: R_EV(14) = 15: R_EKind(14) = "road": R_EStreet(14) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Ph" & ChrW(7841) & "m V" & ChrW(259) & "n " & ChrW(272) & ChrW(7891) & "ng": R_EKm(14) = 3.558: R_EPts(14) = "12.27200,109.20440;12.27498,109.20216;12.28142,109.20275;12.29137,109.20733;12.29327,109.21105;12.29940,109.21160"
    R_EU(15) = 15: R_EV(15) = 16: R_EKind(15) = "road": R_EStreet(15) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Ph" & ChrW(7841) & "m V" & ChrW(259) & "n " & ChrW(272) & ChrW(7891) & "ng - QL1A": R_EKm(15) = 10.646: R_EPts(15) = "12.29940,109.21160;12.29869,109.21580;12.29707,109.21594;12.29735,109.21864;12.29507,109.22363;12.29533,109.22603;12.29442,109.22975;12.29576,109.23397;12.30090,109.23161;12.30514,109.23589;12.31032,109.23195;12.31128,109.22882;12.31443,109.22737;12.31564,109.22480;12.31549,109.22252;12.32047,109.22059;12.32059,109.21974;12.31889,109.21801;12.31946,109.21639;12.31906,109.21509;12.32141,109.20906;12.32497,109.20813;12.32968,109.20905;12.33146,109.20841;12.34180,109.21450"
    R_EU(16) = 7: R_EV(16) = 17: R_EKind(16) = "road": R_EStreet(16) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Nguy" & ChrW(7877) & "n Th" & ChrW(7883) & " Minh Khai": R_EKm(16) = 0.862: R_EPts(16) = "12.23860,109.19720;12.24111,109.19647;12.23874,109.19670;12.23920,109.19450"
    R_EU(17) = 17: R_EV(17) = 18: R_EKind(17) = "road": R_EStreet(17) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Nguy" & ChrW(7877) & "n Th" & ChrW(7883) & " Minh Khai": R_EKm(17) = 0.498: R_EPts(17) = "12.23920,109.19450;12.23857,109.19461;12.23849,109.19359;12.23995,109.19348;12.24050,109.19250"
    R_EU(18) = 18: R_EV(18) = 19: R_EKind(18) = "road": R_EStreet(18) = "T" & ChrW(244) & " Hi" & ChrW(7871) & "n Th" & ChrW(224) & "nh - Ng" & ChrW(244) & " Gia T" & ChrW(7921): R_EKm(18) = 0.569: R_EPts(18) = "12.24050,109.19250;12.23989,109.19274;12.24027,109.19165;12.23945,109.19092;12.24080,109.18920"
    R_EU(19) = 9: R_EV(19) = 20: R_EKind(19) = "road": R_EStreet(19) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng L" & ChrW(234) & " Th" & ChrW(225) & "nh T" & ChrW(244) & "n": R_EKm(19) = 0.785: R_EPts(19) = "12.24350,109.19620;12.24602,109.19636;12.24566,109.19393;12.24433,109.19392;12.24420,109.19320"
End Sub

Private Sub InitEdges_2()
    R_EU(20) = 20: R_EV(20) = 17: R_EKind(20) = "road": R_EStreet(20) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng H" & ChrW(249) & "ng V" & ChrW(432) & ChrW(417) & "ng": R_EKm(20) = 0.744: R_EPts(20) = "12.24420,109.19320;12.24433,109.19392;12.24303,109.19392;12.24242,109.19469;12.23929,109.19506;12.23920,109.19450"
    R_EU(21) = 20: R_EV(21) = 18: R_EKind(21) = "road": R_EStreet(21) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng T" & ChrW(244) & " Hi" & ChrW(7871) & "n Th" & ChrW(224) & "nh": R_EKm(21) = 0.913: R_EPts(21) = "12.24420,109.19320;12.24433,109.19392;12.24303,109.19392;12.24371,109.19312;12.23995,109.19348;12.24050,109.19250"
    R_EU(22) = 20: R_EV(22) = 21: R_EKind(22) = "road": R_EStreet(22) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng L" & ChrW(234) & " Th" & ChrW(225) & "nh T" & ChrW(244) & "n": R_EKm(22) = 1.085: R_EPts(22) = "12.24420,109.19320;12.24433,109.19392;12.24303,109.19392;12.24743,109.18926;12.24680,109.18890"
    R_EU(23) = 19: R_EV(23) = 21: R_EKind(23) = "road": R_EStreet(23) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng H" & ChrW(7891) & "ng B" & ChrW(224) & "ng - Th" & ChrW(225) & "i Nguy" & ChrW(234) & "n": R_EKm(23) = 0.855: R_EPts(23) = "12.24080,109.18920;12.24321,109.18664;12.24680,109.18890"
    R_EU(24) = 21: R_EV(24) = 25: R_EKind(24) = "road": R_EStreet(24) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Th" & ChrW(225) & "i Nguy" & ChrW(234) & "n - 23 Th" & ChrW(225) & "ng 10": R_EKm(24) = 1.099: R_EPts(24) = "12.24680,109.18890;12.24948,109.18157;12.25060,109.18060"
    R_EU(25) = 25: R_EV(25) = 26: R_EKind(25) = "road": R_EStreet(25) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng 23 Th" & ChrW(225) & "ng 10": R_EKm(25) = 2.417: R_EPts(25) = "12.25060,109.18060;12.24956,109.18187;12.25070,109.17807;12.25449,109.17092;12.25523,109.16550;12.25382,109.16554;12.25450,109.16650"
    R_EU(26) = 21: R_EV(26) = 22: R_EKind(26) = "road": R_EStreet(26) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Quang Trung": R_EKm(26) = 0.811: R_EPts(26) = "12.24680,109.18890;12.24961,109.19066;12.25147,109.19034;12.25220,109.19220"
    R_EU(27) = 22: R_EV(27) = 23: R_EKind(27) = "road": R_EStreet(27) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Phan B" & ChrW(7897) & "i Ch" & ChrW(226) & "u": R_EKm(27) = 0.358: R_EPts(27) = "12.25220,109.19220;12.25270,109.19184;12.25355,109.19261;12.25450,109.19170"
    R_EU(28) = 22: R_EV(28) = 24: R_EKind(28) = "road": R_EStreet(28) = "L" & ChrW(227) & "n " & ChrW(212) & "ng - Nguy" & ChrW(7877) & "n B" & ChrW(7881) & "nh Khi" & ChrW(234) & "m": R_EKm(28) = 0.21: R_EPts(28) = "12.25220,109.19220;12.25350,109.19360"
    R_EU(29) = 24: R_EV(29) = 11: R_EKind(29) = "road": R_EStreet(29) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Pasteur - Nguy" & ChrW(7877) & "n B" & ChrW(7881) & "nh Khi" & ChrW(234) & "m": R_EKm(29) = 1.025: R_EPts(29) = "12.25350,109.19360;12.25361,109.19454;12.25177,109.19529;12.24759,109.19473;12.24754,109.19638;12.24800,109.19630"
End Sub

Private Sub InitEdges_3()
    R_EU(30) = 24: R_EV(30) = 12: R_EKind(30) = "road": R_EStreet(30) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Tr" & ChrW(7847) & "n Ph" & ChrW(250): R_EKm(30) = 0.631: R_EPts(30) = "12.25350,109.19360;12.25439,109.19538;12.25675,109.19473;12.25620,109.19580"
    R_EU(31) = 23: R_EV(31) = 27: R_EKind(31) = "road": R_EStreet(31) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Hai Th" & ChrW(225) & "ng T" & ChrW(432): R_EKm(31) = 1.555: R_EPts(31) = "12.25450,109.19170;12.25400,109.19236;12.25387,109.18959;12.25698,109.18856;12.26050,109.19000;12.25968,109.19219;12.26020,109.19240"
    R_EU(32) = 27: R_EV(32) = 28: R_EKind(32) = "road": R_EStreet(32) = "C" & ChrW(7847) & "u X" & ChrW(243) & "m B" & ChrW(243) & "ng - Hai Th" & ChrW(225) & "ng T" & ChrW(432): R_EKm(32) = 1.448: R_EPts(32) = "12.26020,109.19240;12.25968,109.19219;12.26050,109.19000;12.26205,109.19515;12.26541,109.19624;12.26540,109.19510"
    R_EU(33) = 13: R_EV(33) = 28: R_EKind(33) = "road": R_EStreet(33) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Th" & ChrW(225) & "p B" & ChrW(224) & " (X" & ChrW(243) & "m C" & ChrW(7891) & "n)": R_EKm(33) = 2.418: R_EPts(33) = "12.26200,109.19920;12.25824,109.19807;12.26461,109.20022;12.26624,109.20158;12.26810,109.19681;12.26541,109.19624;12.26540,109.19510"
    R_EU(34) = 28: R_EV(34) = 14: R_EKind(34) = "road": R_EStreet(34) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Th" & ChrW(225) & "p B" & ChrW(224) & " - Ph" & ChrW(7841) & "m V" & ChrW(259) & "n " & ChrW(272) & ChrW(7891) & "ng": R_EKm(34) = 1.937: R_EPts(34) = "12.26540,109.19510;12.26541,109.19624;12.27035,109.19794;12.26876,109.20056;12.27112,109.20566;12.27206,109.20576;12.27200,109.20440"
    R_EU(35) = 28: R_EV(35) = 29: R_EKind(35) = "road": R_EStreet(35) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Hai Th" & ChrW(225) & "ng T" & ChrW(432) & " - Ng" & ChrW(244) & " " & ChrW(272) & ChrW(7871) & "n": R_EKm(35) = 1.151: R_EPts(35) = "12.26540,109.19510;12.26541,109.19624;12.26623,109.19641;12.26660,109.19525;12.26933,109.19353;12.26810,109.18990"
    R_EU(36) = 28: R_EV(36) = 30: R_EKind(36) = "road": R_EStreet(36) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Hai Th" & ChrW(225) & "ng T" & ChrW(432) & " - Xu" & ChrW(226) & "n Ng" & ChrW(7885) & "c": R_EKm(36) = 5.509: R_EPts(36) = "12.26540,109.19510;12.26541,109.19624;12.27044,109.19797;12.27474,109.19800;12.28813,109.18975;12.28770,109.18518;12.28584,109.18299;12.28576,109.17897;12.28672,109.17530;12.28895,109.17310;12.29088,109.17249;12.29048,109.17142;12.29210,109.17150"
    R_EU(37) = 29: R_EV(37) = 30: R_EKind(37) = "road": R_EStreet(37) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Ng" & ChrW(244) & " " & ChrW(272) & ChrW(7871) & "n - Xu" & ChrW(226) & "n Ng" & ChrW(7885) & "c": R_EKm(37) = 6.154: R_EPts(37) = "12.26810,109.18990;12.26933,109.19353;12.26660,109.19525;12.26668,109.19651;12.27063,109.19801;12.27428,109.19805;12.28813,109.18975;12.28770,109.18518;12.28584,109.18299;12.28576,109.17897;12.28672,109.17530;12.28895,109.17310;12.29088,109.17249;12.29048,109.17142;12.29210,109.17150"
    R_EU(38) = 25: R_EV(38) = 31: R_EKind(38) = "road": R_EStreet(38) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng H" & ChrW(432) & ChrW(417) & "ng L" & ChrW(7897) & " Ng" & ChrW(7885) & "c Hi" & ChrW(7879) & "p - L" & ChrW(432) & ChrW(417) & "ng " & ChrW(272) & ChrW(7883) & "nh C" & ChrW(7911) & "a": R_EKm(38) = 7.658: R_EPts(38) = "12.25060,109.18060;12.24954,109.18231;12.25217,109.19013;12.25657,109.18857;12.25877,109.18904;12.26100,109.19046;12.26213,109.19522;12.27063,109.19801;12.27507,109.19790;12.27952,109.19520;12.27929,109.19213;12.28003,109.18884;12.27889,109.18511;12.27915,109.18123;12.27864,109.18078;12.27970,109.17765;12.27642,109.17437;12.27500,109.17150"
    R_EU(39) = 26: R_EV(39) = 31: R_EKind(39) = "road": R_EStreet(39) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng V" & ChrW(224) & "nh " & ChrW(273) & "ai Ng" & ChrW(7885) & "c H" & ChrW(7897) & "i - V" & ChrW(297) & "nh Ng" & ChrW(7885) & "c": R_EKm(39) = 9.712: R_EPts(39) = "12.25450,109.16650;12.25382,109.16554;12.25523,109.16550;12.25446,109.17103;12.25078,109.17787;12.24956,109.18187;12.25217,109.19013;12.25657,109.18857;12.25931,109.18925;12.26109,109.19063;12.26213,109.19522;12.27044,109.19797;12.27489,109.19796;12.27956,109.19508;12.27929,109.19213;12.28003,109.18884;12.27889,109.18511;12.27915,109.18123;12.27864,109.18062;12.27970,109.17765;12.27642,109.17437;12.27500,109.17150"
End Sub

Private Sub InitEdges_4()
    R_EU(40) = 31: R_EV(40) = 30: R_EKind(40) = "road": R_EStreet(40) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Xu" & ChrW(226) & "n Ng" & ChrW(7885) & "c": R_EKm(40) = 2.668: R_EPts(40) = "12.27500,109.17150;12.27650,109.17450;12.27970,109.17765;12.28049,109.17770;12.28353,109.17671;12.28535,109.17482;12.28662,109.17546;12.28895,109.17310;12.29088,109.17249;12.29048,109.17142;12.29210,109.17150"
    R_EU(41) = 30: R_EV(41) = 16: R_EKind(41) = "road": R_EStreet(41) = ChrW(272) & ChrW(432) & ChrW(7901) & "ng Hai Th" & ChrW(225) & "ng T" & ChrW(432) & " - Qu" & ChrW(7889) & "c l" & ChrW(7897) & " 1A": R_EKm(41) = 12.984: R_EPts(41) = "12.29210,109.17150;12.29048,109.17142;12.29088,109.17249;12.28895,109.17310;12.28672,109.17530;12.28567,109.17951;12.28586,109.18307;12.28770,109.18518;12.28890,109.18928;12.29280,109.18693;12.29865,109.18613;12.30256,109.18880;12.31486,109.18692;12.32144,109.18865;12.32776,109.19267;12.34658,109.19733;12.34254,109.20153;12.33762,109.20126;12.33572,109.20196;12.33146,109.20841;12.34180,109.21450"
    R_EU(42) = 2: R_EV(42) = 32: R_EKind(42) = "sea": R_EStreet(42) = "T" & ChrW(224) & "u th" & ChrW(7911) & "y / Cano V" & ChrW(7883) & "nh Nha Trang": R_EKm(42) = 5.202: R_EPts(42) = "12.20660,109.21550;12.19650,109.22800;12.18650,109.24200;12.17920,109.25420"
    R_EU(43) = 32: R_EV(43) = 33: R_EKind(43) = "sea": R_EStreet(43) = "T" & ChrW(224) & "u th" & ChrW(7911) & "y / Cano H" & ChrW(242) & "n T" & ChrW(7857) & "m - H" & ChrW(242) & "n Mun": R_EKm(43) = 5.259: R_EPts(43) = "12.17920,109.25420;12.17450,109.27200;12.17050,109.28800;12.16760,109.30110"
    R_EU(44) = 2: R_EV(44) = 33: R_EKind(44) = "sea": R_EStreet(44) = "T" & ChrW(224) & "u th" & ChrW(7911) & "y / Cano V" & ChrW(7883) & "nh Nha Trang": R_EKm(44) = 10.268: R_EPts(44) = "12.20660,109.21550;12.19450,109.24000;12.18100,109.27200;12.16760,109.30110"
    R_EU(45) = 0: R_EV(45) = 34: R_EKind(45) = "cable": R_EStreet(45) = "C" & ChrW(225) & "p treo v" & ChrW(432) & ChrW(7907) & "t bi" & ChrW(7875) & "n / T" & ChrW(224) & "u cao t" & ChrW(7889) & "c Vinpearl": R_EKm(45) = 3.39: R_EPts(45) = "12.20160,109.21590;12.20720,109.22480;12.21280,109.23360;12.21830,109.24200"
End Sub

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
