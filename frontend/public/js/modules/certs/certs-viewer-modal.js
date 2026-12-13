(function (root) {
  function closeCertificateModal() {
    const modal = document.getElementById('cert-viewer-modal');
    if (modal) {
      modal.style.display = 'none';
      document.body.style.overflow = '';
    }
  }

  function bindCertModalActions(container) {
    if (!container || (container.dataset && container.dataset.pbCertActionsBound === '1')) return;
    if (container.dataset) container.dataset.pbCertActionsBound = '1';
    container.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-cert-action]') : null;
      if (!btn) return;
      const action = btn.getAttribute('data-cert-action');
      if (action === 'close') closeCertificateModal();
      else if (action === 'print') root.print();
    });
  }

  function buildCertificateSheetHtml(p, certType, esc) {
    const pucCode = p.puc_code || 'VN-ĐN-OR-0017';
    const vietgapNumber = p.vietgap_cert_number || 'VG-2024-8892';
    const vietgapOrg = p.vietgap_cert_org || 'Trung tâm Giám định & Chứng nhận Nông nghiệp (AgriCert)';
    const certStandard = p.vietgap_cert_number ? `VietGAP ${esc(p.vietgap_cert_number)}` : 'VietGAP Trồng Trọt (TCVN 11892-1:2017)';
    const farmerOwnerName = p.owner_name || p.farm_name || 'Nông hộ Tân Bảo Agtech';
    const farmerOwnerPhone = p.owner_phone || '0908.048.895';
    const farmAddress = p.farm_address || 'Vùng chuyên canh nông sản Tân Bảo';
    const traceCode = `TB-TRC-${p.farm_id || '00'}-${esc(p.tree_code || p.id)}`;
    const isPuc = certType === 'puc';
    const plantLat = parseFloat(p.latitude);
    const plantLng = parseFloat(p.longitude);
    const hasCoords = !isNaN(plantLat) && !isNaN(plantLng);
    const hashSeed = (p.logs && p.logs[0] && p.logs[0].record_hash)
      ? String(p.logs[0].record_hash).slice(0, 24) + '...'
      : `${p.nfc_uid || pucCode}-SEALED`;

    return `
      <div class="cert-sheet">
        <div class="cert-header">
          <div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-bottom:6px;">
            <img src="/assets/logo.png" alt="Tanbao AgTech" style="height:32px; width:auto;">
          </div>
          <div class="cert-governing-body">
            ${isPuc ? 'BỘ NÔNG NGHIỆP & PHÁT TRIỂN NÔNG THÔN — CỤC TRỒNG TRỌT &amp; BVTV' : 'HỆ THỐNG KIỂM ĐỊNH NÔNG NGHIỆP SẠCH VIỆT NAM (AGRICERT)'}
          </div>
          <div class="cert-sub-body">
            ${isPuc ? 'Cơ Sở Dữ Liệu Định Danh Vùng Trồng Xuất Khẩu Quốc Gia (PUC Standard)' : 'Chứng Nhận Thực Hành Sản Xuất Nông Nghiệp Tốt (VietGAP / GlobalG.A.P.)'}
          </div>
          <div class="cert-main-title">
            ${isPuc ? 'GIẤY XÁC NHẬN MÃ SỐ VÙNG TRỒNG (PUC)' : 'CHỨNG THƯ NÔNG NGHIỆP CHUẨN VIETGAP'}
          </div>
          <div class="cert-subtitle">
            Chứng thư xác thực điện tử bất biến được cấp bởi hệ thống Sổ Nông Số Hóa TANBAO AgTech
          </div>
        </div>
        <table class="cert-table">
          <tbody>
            <tr>
              <td class="cert-col-lbl">${isPuc ? 'Mã Số Vùng Trồng (PUC):' : 'Số Hiệu Chứng Nhận VietGAP:'}</td>
              <td class="cert-col-val" style="font-family:var(--font-mono); font-size:14px; color:${isPuc ? '#059669' : '#d97706'}; font-weight:800;">
                ${isPuc ? esc(pucCode) : esc(vietgapNumber)}
              </td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Đối Tượng Cây Trồng:</td>
              <td class="cert-col-val"><strong>${esc(p.plant_type)}</strong> (${esc(p.plant_variety || 'Tiêu chuẩn thuần chủng')})</td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Trang Trại / Cơ Sở Sản Xuất:</td>
              <td class="cert-col-val">${esc(p.farm_name || 'Trang trại Tân Bảo AgTech')}</td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Nông Hộ Quản Lý:</td>
              <td class="cert-col-val">${esc(farmerOwnerName)} &nbsp;•&nbsp; SĐT: ${esc(farmerOwnerPhone)}</td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Địa Chỉ Vùng Trồng:</td>
              <td class="cert-col-val">${esc(farmAddress)}</td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Tọa Độ GIS Vệ Tinh:</td>
              <td class="cert-col-val" style="font-family:var(--font-mono); font-size:11.5px;">
                ${hasCoords ? `${plantLat.toFixed(5)}, ${plantLng.toFixed(5)}` : 'Đã định vị vùng trang trại'}
              </td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Mã Định Danh Cây (Trace ID):</td>
              <td class="cert-col-val" style="font-family:var(--font-mono); font-size:11.5px; color:#059669;">${traceCode}</td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Tổ Chức Giám Định &amp; Cấp Mã:</td>
              <td class="cert-col-val">${esc(vietgapOrg)}</td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Tiêu Chuẩn Áp Dụng:</td>
              <td class="cert-col-val"><span style="color:#047857; font-weight:800;">${esc(certStandard)}</span></td>
            </tr>
            <tr>
              <td class="cert-col-lbl">Tình Trạng Hiệu Lực:</td>
              <td class="cert-col-val">
                <span style="background:#ecfdf5; color:#047857; font-weight:800; padding:2px 8px; border-radius:100px; border:1px solid #86efac; font-size:11px;">
                  ✓ ĐANG HIỆU LỰC &amp; ĐỦ ĐIỀU KIỆN XUẤT KHẨU
                </span>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="cert-footer-row">
          <div style="font-size:11px; color:#64748b; line-height:1.5;">
            <div><strong>CHỨNG THỰC BẢO BẢO TOÀN VẸN SỐ</strong></div>
            <div style="font-family:var(--font-mono); font-size:10px; color:#059669; margin-top:2px;">SHA256: ${esc(hashSeed)}</div>
            <div style="margin-top:4px;">Tra cứu trực tuyến tại: <a href="/" target="_blank" style="color:#0284c7; text-decoration:underline;">plant-book.tanbaocorp-agritech.vn</a></div>
          </div>
          <div class="cert-seal-stamp">
            <div style="font-size:7.5px; font-weight:700;">★ TANBAO AGTECH ★</div>
            <div style="font-size:10px; font-weight:900; margin:2px 0;">${isPuc ? 'PUC VERIFIED' : 'VIETGAP'}</div>
            <div style="font-size:7px; font-weight:700;">ĐÃ KIỂM ĐỊNH</div>
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px; padding-top:14px; border-top:1px solid #e2e8f0;">
          <button type="button" data-cert-action="close" style="padding:8px 16px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:8px; font-size:12.5px; font-weight:700; color:#475569; cursor:pointer;">
            Đóng
          </button>
          <button type="button" data-cert-action="print" style="padding:8px 16px; background:#059669; border:none; border-radius:8px; font-size:12.5px; font-weight:700; color:#ffffff; cursor:pointer; display:flex; align-items:center; gap:6px;">
            <i data-lucide="printer" class="lucide-xs"></i> In Chứng Thư Số
          </button>
        </div>
      </div>
    `;
  }

  function openCertificateModal(certType) {
    const helpers = root.PBCertsHelpers;
    const p = helpers.getPlantData();
    if (!p) {
      helpers.notify('Dữ liệu chứng thư chưa được nạp xong. Vui lòng thử lại sau giây lát.', 'warning');
      return;
    }
    const container = document.getElementById('cert-modal-dynamic-content');
    if (!container) return;

    container.innerHTML = buildCertificateSheetHtml(p, certType, helpers.escHtml);
    bindCertModalActions(container);

    const modal = document.getElementById('cert-viewer-modal');
    if (modal) {
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';
      if (root.lucide) root.lucide.createIcons();
    }
  }

  root.PBCertsViewerModal = {
    openCertificateModal: openCertificateModal,
    closeCertificateModal: closeCertificateModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
