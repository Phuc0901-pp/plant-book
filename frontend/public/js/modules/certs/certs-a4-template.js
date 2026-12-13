(function (root) {
  function escVal(v) {
    if (root.PBCertsHelpers && typeof root.PBCertsHelpers.escHtml === 'function') {
      return root.PBCertsHelpers.escHtml(v);
    }
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildA4StyleAndToolbarHtml() {
    return `
      <style>
        .a4-edit-field { border: 1px dashed #94a3b8 !important; background: #f8fafc !important; padding: 2px 5px !important; border-radius: 4px !important; font-family: inherit !important; color: inherit !important; box-sizing: border-box !important; transition: all 0.2s ease !important; }
        .a4-edit-field:focus { border-color: #2563eb !important; background: #ffffff !important; outline: none !important; box-shadow: 0 0 0 2px rgba(37,99,235,0.25) !important; }
        .a4-print-mode .a4-edit-field { border: none !important; background: transparent !important; padding: 0 !important; box-shadow: none !important; appearance: none !important; -webkit-appearance: none !important; }
      </style>
      <div style="width: 100%; max-width: 1100px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; color: #fff; background: rgba(30, 41, 59, 0.9); padding: 12px 20px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.15); box-shadow: 0 4px 20px rgba(0,0,0,0.5);">
        <div style="display:flex; align-items:center; gap:10px;">
          <i data-lucide="compass" class="lucide-sm" style="font-size:22px; color:#4ade80;"></i>
          <div>
            <h3 style="font-size:16px; font-weight:800; margin:0; color:#4ade80;">XUẤT BẢN VẼ KỸ THUẬT TRANG TRẠI A4 NẰM NGANG</h3>
            <p style="font-size:12px; color:#94a3b8; margin:0;">Nhập trực tiếp thông tin hồ sơ | Tỷ lệ 1:1 | Sai số ±3% | Chú giải dải màu đồng mức</p>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:12px;">
          <button id="btn-do-print-a4" type="button" style="background: #3b82f6; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px; box-shadow: 0 2px 8px rgba(59,130,246,0.4);">
            <i data-lucide="printer" class="lucide-sm"></i> In bản vẽ (Print)
          </button>
          <button id="btn-download-pdf-a4" type="button" style="background: #16a34a; color: #fff; border: none; padding: 8px 18px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px; box-shadow: 0 2px 8px rgba(22,163,74,0.4);">
            <i data-lucide="file-text" class="lucide-sm"></i> Tải PDF (A4 Nằm Ngang)
          </button>
          <button id="btn-close-a4-modal" type="button" style="background: rgba(255,255,255,0.15); color: #fff; border: none; padding: 8px 14px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
            <i data-lucide="x" class="lucide-xs"></i> Đóng
          </button>
        </div>
      </div>
    `;
  }

  function buildA4PaperHtml(d) {
    const q1 = Math.round(d.minEle + (d.maxEle - d.minEle) * 0.25);
    const q2 = Math.round(d.minEle + (d.maxEle - d.minEle) * 0.5);
    const q3 = Math.round(d.minEle + (d.maxEle - d.minEle) * 0.75);

    return `
      <div id="a4-drawing-paper" style="width: 297mm; min-height: 210mm; background: #ffffff; color: #0f172a; box-shadow: 0 10px 40px rgba(0,0,0,0.6); border-radius: 4px; padding: 8mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; border: 2px solid #000; font-family: 'Segoe UI', Roboto, sans-serif;">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2.5px solid #16a34a; padding-bottom:6px; margin-bottom:8px;">
          <div style="display:flex; align-items:center; gap:12px; flex:1;">
            <img id="a4-paper-logo" src="/assets/logo.png" style="height:38px;">
            <div style="flex:1;">
              <h2 style="font-size:15px; font-weight:800; color:#15803d; margin:0; text-transform:uppercase; letter-spacing:0.5px;">TANBAO CORP — HỆ THỐNG GIS BẢN VẼ TRANG TRẠI</h2>
              <input type="text" id="a4-input-doc-title" class="a4-edit-field" value="HỒ SƠ BẢN VẼ KỸ THUẬT ĐỊA HÌNH, RANH GIỚI & KÍCH THƯỚC CHI TIẾT" style="font-size:10.5px; font-weight:700; color:#475569; width:95%; margin-top:2px;">
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:13px; font-weight:800; color:#0f172a; text-transform:uppercase;">BẢN VẼ A4 CHUẨN TỶ LỆ</div>
            <div style="font-size:10px; color:#64748b; margin-top:2px; display:flex; align-items:center; justify-content:flex-end; gap:4px;">
              <span>Mã Hồ Sơ:</span>
              <input type="text" id="a4-input-doc-code" class="a4-edit-field" value="${escVal(d.docCodeDefault)}" style="font-size:10px; font-weight:800; color:#0f172a; width:160px; text-align:right;">
            </div>
          </div>
        </div>
        <div style="display:flex; gap:12px; flex:1; overflow:hidden;">
          <div style="flex:1.75; border:1.5px solid #000; position:relative; overflow:hidden; border-radius:4px; display:flex; align-items:center; justify-content:center; background:#e2e8f0;">
            <img src="${d.mapImageDataUrl}" style="width:100%; height:100%; object-fit:cover;">
            <div style="position:absolute; top:10px; right:10px; background:rgba(255,255,255,0.92); padding:4px 10px; border-radius:4px; border:1px solid #000; font-weight:800; font-size:11px; box-shadow:0 2px 6px rgba(0,0,0,0.2); display:flex; align-items:center; gap:5px;">
              <i data-lucide="compass" class="lucide-sm" style="color:#0f172a;"></i> HƯỚNG BẮC (N)
            </div>
            <div style="position:absolute; bottom:10px; left:10px; background:rgba(15,23,42,0.85); color:#fff; padding:4px 10px; border-radius:4px; font-size:10px; font-weight:700; display:flex; align-items:center; gap:5px;">
              <i data-lucide="mountain-snow" class="lucide-sm" style="color:#4ade80;"></i> Đường đồng mức interval = ${d.contourInterval}m
            </div>
          </div>
          <div style="flex:1; display:flex; flex-direction:column; gap:6px;">
            <div style="border:1.5px solid #000; border-radius:4px; padding:8px; background:#f0fdf4;">
              <div style="font-weight:800; font-size:11px; color:#15803d; border-bottom:1px solid #bbf7d0; padding-bottom:4px; margin-bottom:6px; text-transform:uppercase; display:flex; align-items:center; gap:6px;">
                <i data-lucide="pie-chart" class="lucide-sm"></i> THỐNG KÊ KÍCH THƯỚC TRANG TRẠI
              </div>
              <table style="width:100%; font-size:10.5px; border-collapse:collapse;">
                <tr><td style="padding:3px 0; color:#475569;">Diện tích trang trại:</td><td style="padding:3px 0; text-align:right; font-weight:800; color:#15803d;">${d.areaSqM.toLocaleString('vi-VN')} m² (${(d.areaSqM / 10000).toFixed(2)} ha)</td></tr>
                <tr><td style="padding:3px 0; color:#475569;">Chu vi ranh giới:</td><td style="padding:3px 0; text-align:right; font-weight:800; color:#0f172a;">${d.perimeter.toLocaleString('vi-VN')} m</td></tr>
                ${d.plantCount ? `<tr><td style="padding:3px 0; color:#475569;">Số lượng cây trồng:</td><td style="padding:3px 0; text-align:right; font-weight:800; color:#2563eb;">${d.plantCount} cây</td></tr>` : ''}
                <tr><td style="padding:3px 0; color:#475569;">Chênh lệch cao độ:</td><td style="padding:3px 0; text-align:right; font-weight:800; color:#d97706;">${d.minEle}m — ${d.maxEle}m (Δ ${d.maxEle - d.minEle}m)</td></tr>
                <tr><td style="padding:3px 0; color:#dc2626; font-weight:700;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Kích thước sai số:</td><td style="padding:3px 0; text-align:right; font-weight:800; color:#dc2626;">± 3%</td></tr>
              </table>
            </div>
            <div style="border:1.5px solid #000; border-radius:4px; padding:6px 8px; background:#fff;">
              <div style="font-weight:800; font-size:10px; color:#0f172a; border-bottom:1px solid #cbd5e1; padding-bottom:3px; margin-bottom:5px; text-transform:uppercase; display:flex; align-items:center; justify-content:space-between;">
                <span style="display:flex; align-items:center; gap:5px;"><i data-lucide="palette" class="lucide-sm" style="color:#2563eb;"></i> CHÚ GIẢI DẢI MÀU CAO ĐỘ (${d.contourInterval}M/BẬC)</span>
                <span style="font-size:9px; color:#15803d; font-weight:700; display:flex; align-items:center; gap:3px;"><i data-lucide="layers" class="lucide-xs"></i> Nét vẽ CAD</span>
              </div>
              <div style="height:12px; width:100%; border-radius:3px; background: linear-gradient(to right, #000080, #0066ff, #00ff99, #ffff00, #ff6600, #800000); border:1px solid #94a3b8; margin-bottom:4px; box-shadow: inset 0 1px 2px rgba(0,0,0,0.2);"></div>
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:9.5px; font-weight:700;">
                <div style="text-align:left; color:#000080;"><div>${d.minEle}m</div><div style="font-size:8px; color:#64748b; font-weight:600;">(Thấp nhất)</div></div>
                <div style="text-align:center; color:#0284c7;"><div>${q1}m</div></div>
                <div style="text-align:center; color:#ca8a04;"><div>${q2}m</div></div>
                <div style="text-align:center; color:#ea580c;"><div>${q3}m</div></div>
                <div style="text-align:right; color:#b91c1c;"><div>${d.maxEle}m</div><div style="font-size:8px; color:#64748b; font-weight:600;">(Cao nhất)</div></div>
              </div>
            </div>
            <div style="flex:1; border:1.5px solid #000; border-radius:4px; padding:8px; background:#fff; overflow-y:auto;">
              <div style="font-weight:800; font-size:11px; color:#1e293b; border-bottom:1px solid #cbd5e1; padding-bottom:4px; margin-bottom:6px; text-transform:uppercase; display:flex; align-items:center; gap:6px;"><i data-lucide="ruler" class="lucide-sm"></i> CHIỀU DÀI CÁC CẠNH RANH GIỚI</div>
              <table style="width:100%; font-size:10px; border-collapse:collapse;">
                <thead><tr style="background:#f1f5f9; text-align:left; border-bottom:1px solid #cbd5e1;"><th style="padding:4px;">Đoạn Cạnh</th><th style="padding:4px; text-align:right;">Chiều Dài (m)</th></tr></thead>
                <tbody>${d.edgeRowsHtml}</tbody>
              </table>
            </div>
          </div>
        </div>
        <div style="margin-top:10px; border:2px solid #000; background:#fff;">
          <table style="width:100%; border-collapse:collapse; font-size:10.5px;">
            <tr>
              <td style="width:33%; border-right:1.5px solid #000; padding:6px 8px; vertical-align:top;"><div style="font-size:9px; color:#64748b; font-weight:700; text-transform:uppercase; display:flex; align-items:center; gap:4px;"><i data-lucide="home" class="lucide-sm" style="color:#15803d;"></i> TÊN TRANG TRẠI</div><input type="text" id="a4-input-farm-name" class="a4-edit-field" value="${escVal(d.farmName)}" style="font-size:12px; font-weight:800; color:#15803d; width:100%; margin-top:2px;"></td>
              <td style="width:27%; border-right:1.5px solid #000; padding:6px 8px; vertical-align:top;"><div style="font-size:9px; color:#64748b; font-weight:700; text-transform:uppercase; display:flex; align-items:center; gap:4px;"><i data-lucide="user" class="lucide-sm" style="color:#0f172a;"></i> KHÁCH HÀNG / NÔNG HỘ</div><input type="text" id="a4-input-owner-name" class="a4-edit-field" value="${escVal(d.ownerName)}" style="font-size:11px; font-weight:700; color:#0f172a; width:100%; margin-top:2px;"></td>
              <td style="width:22%; border-right:1.5px solid #000; padding:6px 8px; vertical-align:top;"><div style="font-size:9px; color:#64748b; font-weight:700; text-transform:uppercase; display:flex; align-items:center; gap:4px;"><i data-lucide="user-cog" class="lucide-sm" style="color:#0f172a;"></i> NGƯỜI THỰC HIỆN</div><input type="text" id="a4-input-performer-name" class="a4-edit-field" value="${escVal(d.performerName)}" style="font-size:11px; font-weight:700; color:#0f172a; width:100%; margin-top:2px;"></td>
              <td style="width:10%; border-right:1.5px solid #000; padding:6px 8px; vertical-align:top;"><div style="font-size:9px; color:#64748b; font-weight:700; text-transform:uppercase; display:flex; align-items:center; gap:4px;"><i data-lucide="calendar-days" class="lucide-sm" style="color:#64748b;"></i> NGÀY XUẤT</div><div style="font-size:11px; font-weight:700; margin-top:4px;">${escVal(d.exportDate)}</div></td>
              <td style="width:8%; padding:6px 8px; vertical-align:top;"><div style="font-size:9px; color:#64748b; font-weight:700; text-transform:uppercase; display:flex; align-items:center; gap:4px;"><i data-lucide="ruler" class="lucide-sm" style="color:#2563eb;"></i> TỶ LỆ</div><input type="text" id="a4-input-scale-text" class="a4-edit-field" value="1 : 1" style="font-size:11.5px; font-weight:800; color:#2563eb; width:100%; margin-top:2px;"></td>
            </tr>
          </table>
        </div>
      </div>
    `;
  }

  root.PBCertsA4Template = {
    buildA4ModalHtml: function (data) {
      return buildA4StyleAndToolbarHtml() + buildA4PaperHtml(data);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
