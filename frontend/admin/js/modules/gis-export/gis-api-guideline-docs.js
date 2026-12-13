(function (root) {
  function renderApiDocsHtml(baseUrl, liveUrl, esc) {
    var safeBase = esc(baseUrl);
    var safeUrl = esc(liveUrl);
    return (
      '<div>' +
        '<div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:10px;display:flex;align-items:center;gap:7px;"><i data-lucide="sliders" style="width:16px;height:16px;color:#0284c7;"></i> 1. HƯỚNG DẪN ĐIỀU KHIỂN &amp; PHÂN QUYỀN TRUY CẬP API</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;">' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;"><div style="font-size:12px;font-weight:800;color:#059669;display:flex;align-items:center;gap:6px;margin-bottom:5px;"><i data-lucide="copy" style="width:14px;height:14px;"></i> Cấp Link API cho Đối tác</div><div style="font-size:12px;color:#475569;line-height:1.5;">Bấm <strong>Lấy / Copy Link API</strong> để gửi cho đối tác ERP, PowerBI hoặc hệ thống truy xuất. Dữ liệu luôn tự động cập nhật tức thì (Real-time No-Cache).</div></div>' +
          '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:12px;"><div style="font-size:12px;font-weight:800;color:#dc2626;display:flex;align-items:center;gap:6px;margin-bottom:5px;"><i data-lucide="unplug" style="width:14px;height:14px;"></i> Ngắt / Mở Lại Đường Dẫn API</div><div style="font-size:12px;color:#475569;line-height:1.5;">Bấm <strong>Ngắt Đường Dẫn API</strong> khi cần tạm dừng kết nối. Mọi truy cập từ bên ngoài sẽ bị chặn ngay lập tức với mã <code>403 API_ACCESS_DISABLED</code>.</div></div>' +
          '<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px;"><div style="font-size:12px;font-weight:800;color:#b45309;display:flex;align-items:center;gap:6px;margin-bottom:5px;"><i data-lucide="key-round" style="width:14px;height:14px;"></i> Đổi Key Mới (Thu Hồi Link Cũ)</div><div style="font-size:12px;color:#475569;line-height:1.5;">Bấm <strong>Đổi Key Mới</strong> để tăng phiên bản khóa (<code>v1 &rarr; v2</code>). Đường dẫn cũ bị hủy vĩnh viễn (<code>401 INVALID_OR_REVOKED_API_KEY</code>).</div></div>' +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:10px;display:flex;align-items:center;gap:7px;"><i data-lucide="terminal" style="width:16px;height:16px;color:#7c3aed;"></i> 2. CÁC THAM SỐ TRUY VẤN NÂNG CAO (GALLAGHER 8.30 REST STANDARD)</div>' +
        '<div style="display:flex;flex-direction:column;gap:8px;">' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;display:flex;align-items:flex-start;gap:10px;"><i data-lucide="compass" style="width:16px;height:16px;color:#0284c7;flex-shrink:0;margin-top:2px;"></i><div style="flex:1;min-width:0;"><div style="font-size:12px;font-weight:800;color:#0f172a;">Khám phá gốc hệ thống HATEOAS (Root Discovery)</div><code style="display:block;font-size:11.5px;color:#0369a1;margin-top:3px;word-break:break-all;">GET ' + safeBase + '/api</code></div></div>' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;display:flex;align-items:flex-start;gap:10px;"><i data-lucide="refresh-cw" style="width:16px;height:16px;color:#059669;flex-shrink:0;margin-top:2px;"></i><div style="flex:1;min-width:0;"><div style="font-size:12px;font-weight:800;color:#0f172a;">Đồng bộ gia tăng (Delta Sync — chỉ tải dữ liệu mới thay đổi sau mốc thời gian)</div><code style="display:block;font-size:11.5px;color:#047857;margin-top:3px;word-break:break-all;">' + safeUrl + '&amp;updated_after=2026-10-13T00:00:00Z</code></div></div>' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;display:flex;align-items:flex-start;gap:10px;"><i data-lucide="filter" style="width:16px;height:16px;color:#7c3aed;flex-shrink:0;margin-top:2px;"></i><div style="flex:1;min-width:0;"><div style="font-size:12px;font-weight:800;color:#0f172a;">Chọn lọc khối dữ liệu cần lấy (Field Specifiers — tiết kiệm băng thông)</div><code style="display:block;font-size:11.5px;color:#6d28d9;margin-top:3px;word-break:break-all;">' + safeUrl + '&amp;fields=farm_profile,iso27001_governance_and_carbon_mrv</code></div></div>' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;display:flex;align-items:flex-start;gap:10px;"><i data-lucide="eye-off" style="width:16px;height:16px;color:#d97706;flex-shrink:0;margin-top:2px;"></i><div style="flex:1;min-width:0;"><div style="font-size:12px;font-weight:800;color:#0f172a;">Chế độ ẩn dữ liệu tài chính nhạy cảm (Role-based Field Privilege cho nhân công / kiểm toán kỹ thuật)</div><code style="display:block;font-size:11.5px;color:#b45309;margin-top:3px;word-break:break-all;">' + safeUrl + '&amp;role=care_worker</code></div></div>' +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div style="font-size:13px;font-weight:800;color:#0f172a;margin-bottom:10px;display:flex;align-items:center;gap:7px;"><i data-lucide="layers" style="width:16px;height:16px;color:#059669;"></i> 3. CẤU TRÚC 7 KHỐI DỮ LIỆU TRẢ VỀ TRONG JSON</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;font-size:11.5px;">' +
          '<div style="padding:9px 11px;border:1px solid #e2e8f0;border-radius:8px;display:flex;align-items:center;gap:8px;"><i data-lucide="globe" style="width:15px;height:15px;color:#059669;flex-shrink:0;"></i><span><strong>1. farm_profile</strong>: Global DID, PUC, VietGAP, đa giác GeoJSON</span></div>' +
          '<div style="padding:9px 11px;border:1px solid #e2e8f0;border-radius:8px;display:flex;align-items:center;gap:8px;"><i data-lucide="landmark" style="width:15px;height:15px;color:#0284c7;flex-shrink:0;"></i><span><strong>2. financial_and_yield_summary</strong>: Chi phí vật tư, Doanh thu, ROI%</span></div>' +
          '<div style="padding:9px 11px;border:1px solid #e2e8f0;border-radius:8px;display:flex;align-items:center;gap:8px;"><i data-lucide="package" style="width:15px;height:15px;color:#d97706;flex-shrink:0;"></i><span><strong>3. supplies_and_inventory</strong>: Tồn kho SKU &amp; Sổ cái tiêu hao</span></div>' +
          '<div style="padding:9px 11px;border:1px solid #e2e8f0;border-radius:8px;display:flex;align-items:center;gap:8px;"><i data-lucide="sprout" style="width:15px;height:15px;color:#10b981;flex-shrink:0;"></i><span><strong>4. plants_and_cultivation</strong>: Hồ sơ từng cây, NFC IssueLevel, Sinh khối</span></div>' +
          '<div style="padding:9px 11px;border:1px solid #e2e8f0;border-radius:8px;display:flex;align-items:center;gap:8px;"><i data-lucide="shield-alert" style="width:15px;height:15px;color:#dc2626;flex-shrink:0;"></i><span><strong>5. phytosanitary_and_harvest_logs</strong>: Dịch hại &amp; Lô thu hoạch</span></div>' +
          '<div style="padding:9px 11px;border:1px solid #e2e8f0;border-radius:8px;display:flex;align-items:center;gap:8px;"><i data-lucide="cpu" style="width:15px;height:15px;color:#6366f1;flex-shrink:0;"></i><span><strong>6. iot_nfc_and_media</strong>: Cảm biến IoT, Thẻ PIV CHUID &amp; Media</span></div>' +
          '<div style="padding:9px 11px;border:1.5px solid #a7f3d0;background:#ecfdf5;border-radius:8px;display:flex;align-items:center;gap:8px;grid-column:1 / -1;"><i data-lucide="leaf" style="width:16px;height:16px;color:#047857;flex-shrink:0;"></i><span><strong>7. iso27001_governance_and_carbon_mrv</strong>: Chuỗi băm bất biến <code>SHA-256 (VERIFIED_IMMUTABLE)</code> &amp; Tín chỉ Carbon ròng (<code>net_carbon_credit_tco2e</code> theo chuẩn IPCC AFOLU Tier-2)</span></div>' +
        '</div>' +
      '</div>'
    );
  }

  root.PBAdminGisExportApiDocs = {
    renderApiDocsHtml: renderApiDocsHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
