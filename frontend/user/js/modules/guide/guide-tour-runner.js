(function (root) {
  var TOUR_DONE_KEY = 'pb_user_tour_v1_done';

  function isOwner(rbac) {
    if (root.PBUserGuideProgress && typeof root.PBUserGuideProgress.isOwnerRole === 'function') {
      return root.PBUserGuideProgress.isOwnerRole(rbac);
    }
    if (!rbac) return true;
    var sr = rbac.subRole || rbac.sub_role || '';
    if (rbac.isOwner === false || rbac.isSubAccount === true || rbac.isReadonlyAuditor === true || rbac.parent_user_id != null) return false;
    if (sr && sr !== 'farm_owner') return false;
    return rbac.isOwner === true || sr === 'farm_owner';
  }

  function isElVisible(el) {
    if (!el) return false;
    if (typeof el.getBoundingClientRect === 'function') {
      var r = el.getBoundingClientRect();
      if (r.width <= 0 && r.height <= 0) return false;
    }
    if (typeof root.getComputedStyle === 'function') {
      var cs = root.getComputedStyle(el);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) return false;
    }
    return true;
  }

  function pickSelector(candidates) {
    if (!Array.isArray(candidates) || !candidates.length) return '';
    var doc = root.document;
    if (doc && typeof doc.querySelector === 'function') {
      for (var i = 0; i < candidates.length; i += 1) {
        var el = doc.querySelector(candidates[i]);
        if (isElVisible(el)) return candidates[i];
      }
    }
    return candidates[0];
  }

  function buildTourStops(rbac) {
    var owner = isOwner(rbac);
    var defs = [
      {
        id: 'tour_farm',
        candidates: ['.sidebar .nav-item[data-page="myplants"]', '.bottom-nav-item[data-page="myplants"]'],
        badge: 'Bước 1-2',
        title: 'Trang trại, Cây trồng & Thẻ NFC/GS1',
        description: 'Tạo trang trại có mã PUC, lấy tọa độ GPS thực địa, thêm cây và gán thẻ NFC NTAG213 hoặc mã QR GS1.'
      },
      {
        id: 'tour_care',
        candidates: ['#fab-btn'],
        badge: 'Bước 3',
        title: 'Ghi Nhật ký Nhanh & Cách ly PHI',
        description: 'Bấm nút dấu cộng để ghi tưới nước, bón phân, BVTV ngay tại vườn và lưu ý khoảng cách 10-15 ngày với vi sinh.'
      },
      {
        id: 'tour_supplies',
        candidates: ['.sidebar .nav-item[data-page="supplies"]', '.bottom-nav-item[data-page="supplies"]'],
        badge: 'Bước 4',
        title: 'Kho Vật tư & Chi phí Vụ mùa',
        description: 'Nhập kho vật tư, liên kết hoạt chất và theo dõi cảnh báo sắp hết hàng cùng chi phí đầu tư.'
      },
      {
        id: 'tour_logs',
        candidates: ['.sidebar .nav-item[data-page="logs"]', '.bottom-nav-item[data-page="logs"]'],
        badge: 'Bước 3 & 6',
        title: 'Lịch sử Canh tác & Xuất Sổ A4',
        description: 'Tra cứu nhật ký có dấu thời gian, lọc theo lô cây và xuất sổ tham chiếu TCVN 11892-1 VietGAP.'
      }
    ];
    if (owner) {
      defs.push({
        id: 'tour_iot_rules',
        ownerOnly: true,
        candidates: ['#subtab-btn-thresholds', '.sidebar .nav-item[data-page="settings"]', '.bottom-nav-item[data-page="settings"]'],
        badge: 'Chủ vườn · Bước 5',
        title: 'Cài Ngưỡng Cảnh báo IoT & Phân quyền',
        description: 'Chủ trang trại thiết lập ngưỡng độ ẩm, nhiệt độ, pH tự động và quản lý tài khoản nhân sự trong Cài đặt.'
      });
    }
    defs.push({
      id: 'tour_sync_guide',
      candidates: ['#offline-sync-badge', '.sidebar .nav-item[data-page="wiki"]', '.sidebar .nav-item[data-page="settings"]', '.bottom-nav-item[data-page="settings"]'],
      badge: 'Bước 6',
      title: 'Đồng bộ Ngoại tuyến & Quyền Dữ liệu',
      description: 'Theo dõi trạng thái đồng bộ khi mất sóng ngoài vườn và quản lý quyền dữ liệu theo Nghị định 13/2023/NĐ-CP.'
    });
    return defs.map(function (d) {
      return {
        id: d.id,
        ownerOnly: Boolean(d.ownerOnly),
        selector: pickSelector(d.candidates),
        candidates: d.candidates.slice(),
        badge: d.badge,
        title: d.title,
        description: d.description
      };
    });
  }

  function markTourDone() {
    try {
      if (root.localStorage && typeof root.localStorage.setItem === 'function') {
        root.localStorage.setItem(TOUR_DONE_KEY, '1');
      }
    } catch (_) {}
  }

  function isTourDone() {
    try {
      return Boolean(root.localStorage && root.localStorage.getItem(TOUR_DONE_KEY) === '1');
    } catch (_) {
      return false;
    }
  }

  function startTour(opts) {
    var cfg = opts || {};
    var stops = buildTourStops(cfg.rbac);
    var doc = root.document;
    var visibleStops = stops.filter(function (st) {
      if (!st.selector) return false;
      if (!doc || typeof doc.querySelector !== 'function') return true;
      var matched = null;
      var list = Array.isArray(st.candidates) && st.candidates.length ? st.candidates : [st.selector];
      for (var i = 0; i < list.length; i += 1) {
        var el = doc.querySelector(list[i]);
        if (isElVisible(el)) {
          st.selector = list[i];
          matched = el;
          break;
        }
      }
      return Boolean(matched);
    });

    if (!visibleStops.length || !root.LucianTour197 || typeof root.LucianTour197.start !== 'function') {
      if (typeof cfg.onEmpty === 'function') cfg.onEmpty();
      return false;
    }

    root.LucianTour197.start(visibleStops, {
      onComplete: function () {
        markTourDone();
        if (typeof cfg.onComplete === 'function') cfg.onComplete();
      },
      onClose: function () {
        markTourDone();
        if (typeof cfg.onClose === 'function') cfg.onClose();
      },
      onEmpty: cfg.onEmpty
    });
    return true;
  }

  function maybeAutoStartOnce(rbac) {
    if (isTourDone()) return false;
    return startTour({ rbac: rbac });
  }

  root.PBUserGuideTour = {
    TOUR_DONE_KEY: TOUR_DONE_KEY,
    buildTourStops: buildTourStops,
    startTour: startTour,
    maybeAutoStartOnce: maybeAutoStartOnce,
    isTourDone: isTourDone
  };
})(typeof window !== 'undefined' ? window : globalThis);
