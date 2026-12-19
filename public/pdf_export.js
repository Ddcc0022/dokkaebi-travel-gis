/* ============================================================================
 * Dokkaebi Travel — 100% Offline Multi-Page Unicode PDF Generator & Downloader
 * Generates valid %PDF-1.4 documents from HiDPI Canvas pages (supports full
 * Vietnamese diacritics, structured A4 reports, and OpenLayers GIS map prints)
 * across Web Browsers, Windows WebView2 (.exe), and Android Capacitor APK.
 * ============================================================================ */
(function () {
  "use strict";

  const PAGE_SIZES_PT = {
    a4_p: [595.28, 841.89],
    a4_l: [841.89, 595.28],
    a3_l: [1190.55, 841.89]
  };

  function u8Concat(chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }

  function strToBytes(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function dataUrlToBytes(dataUrl) {
    const comma = dataUrl.indexOf(",");
    const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function buildPdfBlobFromCanvases(canvases, pageKey = "a4_p") {
    const [ptW, ptH] = PAGE_SIZES_PT[pageKey] || PAGE_SIZES_PT.a4_p;
    const chunks = [strToBytes("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n")];
    const offsets = [0];
    let pos = chunks[0].length;

    const pushBytes = (bytes) => {
      chunks.push(bytes);
      pos += bytes.length;
    };
    const pushObj = (id, bodyBytesOrStr) => {
      offsets[id] = pos;
      pushBytes(strToBytes(`${id} 0 obj\n`));
      pushBytes(typeof bodyBytesOrStr === "string" ? strToBytes(bodyBytesOrStr) : bodyBytesOrStr);
      pushBytes(strToBytes("\nendobj\n"));
    };

    const n = canvases.length;
    // Object IDs: 1=Catalog, 2=Pages, per page i: pageId = 3 + i*3, contentId = 4 + i*3, imgId = 5 + i*3
    const pageIds = [];
    for (let i = 0; i < n; i++) pageIds.push(3 + i * 3);

    pushObj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    pushObj(2, `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${n} >>`);

    for (let i = 0; i < n; i++) {
      const cv = canvases[i];
      const pageId = 3 + i * 3;
      const contentId = 4 + i * 3;
      const imgId = 5 + i * 3;
      const imgName = `Im${i + 1}`;
      const jpgDataUrl = cv.toDataURL("image/jpeg", 0.92);
      const jpgBytes = dataUrlToBytes(jpgDataUrl);

      pushObj(
        pageId,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW.toFixed(2)} ${ptH.toFixed(2)}] ` +
        `/Resources << /ProcSet [/PDF /ImageC] /XObject << /${imgName} ${imgId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
      );

      const drawCmd = `q\n${ptW.toFixed(2)} 0 0 ${ptH.toFixed(2)} 0 0 cm\n/${imgName} Do\nQ\n`;
      pushObj(contentId, `<< /Length ${drawCmd.length} >>\nstream\n${drawCmd}endstream`);

      const imgHead = strToBytes(
        `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpgBytes.length} >>\nstream\n`
      );
      const imgTail = strToBytes("\nendstream");
      offsets[imgId] = pos;
      pushBytes(strToBytes(`${imgId} 0 obj\n`));
      pushBytes(imgHead);
      pushBytes(jpgBytes);
      pushBytes(imgTail);
      pushBytes(strToBytes("\nendobj\n"));
    }

    const totalObjs = 2 + n * 3;
    const xrefPos = pos;
    let xref = `xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= totalObjs; id++) {
      xref += String(offsets[id] || 0).padStart(10, "0") + " 00000 n \n";
    }
    xref += `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    pushBytes(strToBytes(xref));

    return new Blob([u8Concat(chunks)], { type: "application/pdf" });
  }

  function uint8ToBase64(u8) {
    let bin = "";
    const step = 0x8000;
    for (let i = 0; i < u8.length; i += step) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + step));
    }
    return btoa(bin);
  }

  async function savePdfBlob(blob, filename = "Dokkaebi_BaoCao.pdf") {
    const safeName = String(filename || "Dokkaebi_BaoCao.pdf").replace(/[^A-Za-z0-9_.-]/g, "_");
    const ab = await blob.arrayBuffer();
    const u8 = new Uint8Array(ab);
    const b64 = uint8ToBase64(u8);

    // 0. Native Android APK bridge (MediaStore Downloads/DokkaebiTravel + FileProvider viewer/share)
    if (window.DokkaebiNative && typeof window.DokkaebiNative.savePdfBase64 === "function") {
      try {
        const raw = window.DokkaebiNative.savePdfBase64(b64, safeName);
        const res = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (res && res.ok) {
          if (typeof showToast === "function") {
            showToast(`Đã lưu tệp PDF vào ${res.savedTo || safeName}!`, "ok");
          }
          return { ok: true, filename: safeName, savedTo: res.savedTo || safeName };
        }
        const errMsg = (res && res.error) ? res.error : "Không thể lưu tệp PDF trên thiết bị Android.";
        if (typeof showToast === "function") showToast(errMsg, "err");
        return { ok: false, error: errMsg };
      } catch (e) {
        const errMsg = `Lỗi xuất PDF Android: ${e?.message || e}`;
        if (typeof showToast === "function") showToast(errMsg, "err");
        return { ok: false, error: errMsg };
      }
    }

    const isCap = Boolean(window.Capacitor?.isNativePlatform?.());

    // 1. Desktop Windows WebView2 native SaveFileDialog endpoint if running under C# Host
    if (!isCap) {
      try {
        const r = await fetch("/api/native/save-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: safeName, base64: b64 })
        });
        if (r.ok) {
          const j = await r.json().catch(() => null);
          const d = (j && j.data) ? j.data : j;
          if (d && d.cancelled) {
            if (typeof showToast === "function") showToast("Đã hủy lưu tệp PDF.", "warn");
            return { ok: false, cancelled: true };
          }
          if (d && d.path) {
            if (typeof showToast === "function") showToast(`Đã xuất tệp PDF thành công:\n${d.path}`, "ok");
            return { ok: true, path: d.path };
          }
        }
      } catch {}
    }

    // 2. Web Share fallback when running in mobile PWA/Capacitor & file share is supported
    if (isCap) {
      try {
        if (navigator.canShare && navigator.share) {
          const f = new File([blob], safeName, { type: "application/pdf" });
          if (navigator.canShare({ files: [f] })) {
            await navigator.share({ files: [f], title: safeName });
            if (typeof showToast === "function") showToast(`Đã chia sẻ/lưu PDF: ${safeName}`, "ok");
            return { ok: true, filename: safeName };
          }
        }
      } catch (e) {
        if (e?.name === "AbortError") return { ok: false, cancelled: true };
      }
      if (typeof showToast === "function") {
        showToast("Hãy cập nhật bản APK Dokkaebi Travel mới nhất (v11.0 / v13.1) để lưu & mở PDF trực tiếp trên Android.", "warn");
      }
      return { ok: false, error: "Unsupported WebView PDF download" };
    }

    // 3. Standard browser / desktop PWA Blob file download
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeName;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 15000);

    if (typeof showToast === "function") showToast(`Đã xuất file PDF: ${safeName}`, "ok");
    return { ok: true, filename: safeName };
  }

  function loadLogoImage() {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "/assets/logo.png";
    });
  }

  function wrapCanvasText(ctx, text, maxW) {
    const rawLines = String(text ?? "").split(/\r?\n/);
    const out = [];
    for (const raw of rawLines) {
      const trimmed = raw.trim();
      if (!trimmed) { out.push(""); continue; }
      const words = trimmed.split(/\s+/);
      let line = "";
      for (const w of words) {
        const cand = line ? `${line} ${w}` : w;
        if (ctx.measureText(cand).width <= maxW) {
          line = cand;
        } else {
          if (line) out.push(line);
          if (ctx.measureText(w).width <= maxW) {
            line = w;
          } else {
            let chunk = "";
            for (const ch of w) {
              if (ctx.measureText(chunk + ch).width > maxW && chunk) {
                out.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            line = chunk;
          }
        }
      }
      if (line) out.push(line);
    }
    return out.length ? out : [""];
  }

  function drawRoundedBox(ctx, x, y, w, h, r, fillStyle, strokeStyle) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
    if (strokeStyle) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = 1.5; ctx.stroke(); }
  }

  async function renderStructuredReportCanvases(spec) {
    const W = 1240;
    const H = 1754; // A4 Portrait @ ~150 DPI
    const M = 64;
    const CONTENT_W = W - M * 2;
    const FOOTER_Y = H - 54;
    const logo = await loadLogoImage();
    const pages = [];

    const makePage = () => {
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, W, H);
      pages.push(cv);
      return { cv, ctx };
    };

    let { ctx } = makePage();
    let y = M;

    const drawHeader = (isContinuation) => {
      let tx = M;
      if (logo && !isContinuation) {
        ctx.drawImage(logo, M, y, 68, 68);
        tx = M + 84;
      }
      ctx.fillStyle = "#0B2545";
      ctx.font = isContinuation ? "700 18px 'Segoe UI', Arial, sans-serif" : "800 24px 'Segoe UI', Arial, sans-serif";
      const titleLines = wrapCanvasText(ctx, spec.title || "BÁO CÁO DOKKAEBI TRAVEL", CONTENT_W - (tx - M) - 180);
      titleLines.forEach((ln, idx) => {
        ctx.fillText(ln, tx, y + 24 + idx * 28);
      });
      const afterTitleY = y + Math.max(isContinuation ? 32 : 70, titleLines.length * 28 + 16);

      ctx.fillStyle = "#475569";
      ctx.font = "500 15px 'Segoe UI', Arial, sans-serif";
      if (!isContinuation) {
        ctx.fillText("Công ty TNHH Dokkaebi Travel • 37 Tô Hiến Thành, P. Tân Lập, TP. Nha Trang • MST: 0108646416", tx, y + 54);
      }
      const dateStr = `Ngày xuất PDF: ${new Date().toLocaleString("vi-VN")}`;
      ctx.textAlign = "right";
      ctx.fillText(dateStr, W - M, y + 22);
      ctx.textAlign = "left";

      y = afterTitleY + 4;
      ctx.fillStyle = "#0284C7";
      ctx.fillRect(M, y, CONTENT_W, 4);
      y += 20;
    };

    const ensureSpace = (neededH) => {
      if (y + neededH > FOOTER_Y - 18) {
        ({ ctx } = makePage());
        y = M;
        drawHeader(true);
        return true;
      }
      return false;
    };

    drawHeader(false);

    // Optional info box (2-col grid of bold label + value)
    if (Array.isArray(spec.metaPairs) && spec.metaPairs.length) {
      const colW = (CONTENT_W - 28) / 2;
      ctx.font = "500 16px 'Segoe UI', Arial, sans-serif";
      const pairs = spec.metaPairs.map(pair => {
        const lines = wrapCanvasText(ctx, `${pair.label}: ${pair.value}`, colW - 20);
        return { ...pair, lines };
      });
      const rowHeights = [];
      for (let i = 0; i < pairs.length; i += 2) {
        const l1 = pairs[i].lines.length;
        const l2 = pairs[i + 1] ? pairs[i + 1].lines.length : 1;
        rowHeights.push(Math.max(l1, l2) * 23 + 8);
      }
      const boxH = 22 + rowHeights.reduce((a, b) => a + b, 0);
      ensureSpace(boxH + 14);
      drawRoundedBox(ctx, M, y, CONTENT_W, boxH, 10, "#F8FAFC", "#CBD5E1");
      let py = y + 26;
      for (let r = 0; r < rowHeights.length; r++) {
        for (let c = 0; c < 2; c++) {
          const item = pairs[r * 2 + c];
          if (!item) continue;
          const px = M + 18 + c * (colW + 10);
          item.lines.forEach((ln, li) => {
            ctx.fillStyle = li === 0 && item.accent ? "#0D9488" : "#0F172A";
            ctx.font = (li === 0 && item.accent) ? "700 16px 'Segoe UI', Arial, sans-serif" : "500 16px 'Segoe UI', Arial, sans-serif";
            ctx.fillText(ln, px, py + li * 22);
          });
        }
        py += rowHeights[r];
      }
      y += boxH + 18;
    }

    // Sections (tables, paragraphs, totals)
    for (const sec of (spec.sections || [])) {
      if (sec.heading) {
        ensureSpace(46);
        ctx.fillStyle = "#0B2545";
        ctx.font = "700 19px 'Segoe UI', Arial, sans-serif";
        ctx.fillText(sec.heading, M, y + 18);
        y += 30;
      }

      if (sec.paragraph) {
        ctx.font = "500 16px 'Segoe UI', Arial, sans-serif";
        const pLines = wrapCanvasText(ctx, sec.paragraph, CONTENT_W);
        for (const pl of pLines) {
          ensureSpace(26);
          ctx.fillStyle = "#1E293B";
          ctx.fillText(pl, M, y + 16);
          y += 23;
        }
        y += 8;
      }

      if (sec.type === "table") {
        const cols = sec.columns || [];
        const rawWeights = sec.weights && sec.weights.length === cols.length
          ? sec.weights
          : cols.map(() => 1);
        const wSum = rawWeights.reduce((a, b) => a + b, 0) || 1;
        const colWidths = rawWeights.map(wt => (wt / wSum) * CONTENT_W);

        const drawTableHead = () => {
          ctx.font = "700 15px 'Segoe UI', Arial, sans-serif";
          const headWrapped = cols.map((c, idx) => wrapCanvasText(ctx, c, colWidths[idx] - 14));
          const maxL = Math.max(1, ...headWrapped.map(arr => arr.length));
          const rowH = Math.max(36, maxL * 20 + 14);
          ensureSpace(rowH + 34);
          ctx.fillStyle = "#0B2545";
          ctx.fillRect(M, y, CONTENT_W, rowH);
          ctx.strokeStyle = "#0B2545";
          ctx.lineWidth = 1;
          ctx.strokeRect(M, y, CONTENT_W, rowH);
          let cx = M;
          ctx.fillStyle = "#FFFFFF";
          headWrapped.forEach((lines, idx) => {
            lines.forEach((ln, li) => {
              ctx.fillText(ln, cx + 7, y + 22 + li * 20);
            });
            cx += colWidths[idx];
          });
          y += rowH;
        };

        drawTableHead();
        const rows = sec.rows || [];
        if (!rows.length) {
          ensureSpace(44);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(M, y, CONTENT_W, 40);
          ctx.strokeStyle = "#CBD5E1";
          ctx.strokeRect(M, y, CONTENT_W, 40);
          ctx.fillStyle = "#64748B";
          ctx.font = "500 15px 'Segoe UI', Arial, sans-serif";
          ctx.fillText(sec.emptyText || "Không có dữ liệu.", M + 16, y + 25);
          y += 40;
        } else {
          for (let ri = 0; ri < rows.length; ri++) {
            const row = rows[ri];
            ctx.font = "500 14.5px 'Segoe UI', Arial, sans-serif";
            const cellLines = cols.map((_, idx) => wrapCanvasText(ctx, row[idx] ?? "", colWidths[idx] - 14));
            const maxL = Math.max(1, ...cellLines.map(a => a.length));
            const rowH = Math.max(32, maxL * 19 + 14);
            if (y + rowH > FOOTER_Y - 18) {
              ({ ctx } = makePage());
              y = M;
              drawHeader(true);
              drawTableHead();
            }
            ctx.fillStyle = ri % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
            ctx.fillRect(M, y, CONTENT_W, rowH);
            ctx.strokeStyle = "#CBD5E1";
            ctx.lineWidth = 1;
            ctx.strokeRect(M, y, CONTENT_W, rowH);
            let cx = M;
            cellLines.forEach((lines, idx) => {
              if (idx > 0) {
                ctx.beginPath();
                ctx.moveTo(cx, y);
                ctx.lineTo(cx, y + rowH);
                ctx.stroke();
              }
              ctx.fillStyle = "#0F172A";
              ctx.font = "500 14.5px 'Segoe UI', Arial, sans-serif";
              lines.forEach((ln, li) => {
                ctx.fillText(ln, cx + 7, y + 21 + li * 19);
              });
              cx += colWidths[idx];
            });
            y += rowH;
          }
        }
        y += 14;
      }

      if (sec.type === "totals" && Array.isArray(sec.lines)) {
        const blockH = sec.lines.length * 28 + 18;
        ensureSpace(blockH);
        drawRoundedBox(ctx, M, y, CONTENT_W, blockH, 8, "#F0FDF4", "#99F6E4");
        let ty = y + 28;
        sec.lines.forEach(item => {
          ctx.textAlign = "right";
          ctx.font = item.bold ? "800 18px 'Segoe UI', Arial, sans-serif" : "600 16px 'Segoe UI', Arial, sans-serif";
          ctx.fillStyle = item.accent ? "#0D9488" : "#0B2545";
          ctx.fillText(`${item.label}: ${item.value}`, W - M - 18, ty);
          ctx.textAlign = "left";
          ty += 28;
        });
        y += blockH + 14;
      }
    }

    // Add consistent page numbers footer
    const totalP = pages.length;
    pages.forEach((cv, idx) => {
      const pctx = cv.getContext("2d");
      pctx.fillStyle = "#CBD5E1";
      pctx.fillRect(M, FOOTER_Y - 12, CONTENT_W, 1.5);
      pctx.fillStyle = "#64748B";
      pctx.font = "500 13.5px 'Segoe UI', Arial, sans-serif";
      pctx.fillText("Hệ thống Quản trị & Tối ưu Lịch trình Du lịch Dokkaebi Travel — TP. Nha Trang", M, FOOTER_Y + 12);
      pctx.textAlign = "right";
      pctx.fillText(`Trang ${idx + 1} / ${totalP}`, W - M, FOOTER_Y + 12);
      pctx.textAlign = "left";
    });

    return pages;
  }

  window.exportStructuredReportPdf = async function exportStructuredReportPdf(spec, filename) {
    const canvases = await renderStructuredReportCanvases(spec);
    const blob = buildPdfBlobFromCanvases(canvases, "a4_p");
    return await savePdfBlob(blob, filename);
  };

  window.exportMapCanvasPdf = async function exportMapCanvasPdf({ mapCanvas, title, subtitle, pageSize = "a4_l", dpi = "150", filename = "Dokkaebi_WebGIS.pdf" }) {
    const [ptW, ptH] = PAGE_SIZES_PT[pageSize] || PAGE_SIZES_PT.a4_l;
    const scale = Math.min(2.6, Math.max(1.4, Number(dpi || 150) / 72));
    const W = Math.round(ptW * scale);
    const H = Math.round(ptH * scale);
    const M = Math.round(34 * scale);

    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    const logo = await loadLogoImage();
    let tx = M;
    const logoSz = Math.round(36 * scale);
    if (logo) {
      ctx.drawImage(logo, M, M, logoSz, logoSz);
      tx += logoSz + Math.round(10 * scale);
    }
    ctx.fillStyle = "#0B2545";
    ctx.font = `800 ${Math.round(15 * scale)}px 'Segoe UI', Arial, sans-serif`;
    ctx.fillText(title || "BẢN ĐỒ WEBGIS DU LỊCH TP. NHA TRANG — DOKKAEBI TRAVEL", tx, M + Math.round(15 * scale));
    ctx.fillStyle = "#475569";
    ctx.font = `500 ${Math.round(10 * scale)}px 'Segoe UI', Arial, sans-serif`;
    ctx.fillText(subtitle || `Xuất từ WebGIS OpenLayers • ${new Date().toLocaleString("vi-VN")}`, tx, M + Math.round(31 * scale));

    const divY = M + Math.round(42 * scale);
    ctx.fillStyle = "#0284C7";
    ctx.fillRect(M, divY, W - M * 2, Math.max(2, Math.round(2 * scale)));

    const boxTop = divY + Math.round(10 * scale);
    const boxW = W - M * 2;
    const boxH = H - boxTop - M - Math.round(18 * scale);

    if (mapCanvas) {
      const ratio = Math.min(boxW / mapCanvas.width, boxH / mapCanvas.height);
      const dw = Math.round(mapCanvas.width * ratio);
      const dh = Math.round(mapCanvas.height * ratio);
      const dx = M + Math.round((boxW - dw) / 2);
      const dy = boxTop + Math.round((boxH - dh) / 2);
      ctx.drawImage(mapCanvas, dx, dy, dw, dh);
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = Math.max(1.5, scale);
      ctx.strokeRect(dx, dy, dw, dh);
    } else {
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(M, boxTop, boxW, boxH);
      ctx.fillStyle = "#475569";
      ctx.font = `600 ${Math.round(12 * scale)}px 'Segoe UI', Arial, sans-serif`;
      ctx.fillText("Nền bản đồ ngoài bị giới hạn CORS canvas; chọn nền OpenStreetMap/Nha Trang Ngoại tuyến để xuất ảnh bản đồ.", M + 20, boxTop + 40);
    }

    ctx.fillStyle = "#64748B";
    ctx.font = `500 ${Math.round(9 * scale)}px 'Segoe UI', Arial, sans-serif`;
    ctx.fillText("Công ty TNHH Dokkaebi Travel • Hệ thống WebGIS TP. Nha Trang • EPSG:4326 / Web Mercator", M, H - M + Math.round(4 * scale));

    const blob = buildPdfBlobFromCanvases([cv], pageSize);
    return await savePdfBlob(blob, filename);
  };

  window.buildPdfBlobFromCanvases = buildPdfBlobFromCanvases;
})();
