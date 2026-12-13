(function (root) {
  function esc(val) {
    return String(val == null ? '' : val).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  var SOP_STEPS = [
    {
      id: 'step_farm',
      order: 1,
      shortTitle: 'Trang trại & PUC',
      title: '1. Thiết lập Trang trại & Mã vùng trồng (PUC)',
      standardRef: 'Tham chiếu quy trình TCVN 11892-1 VietGAP / GIS',
      badge: 'TCVN 11892-1 · GIS',
      action: 'Bấm Trang trại -> Thêm/Sửa trang trại & vẽ ranh giới',
      result: 'Có mã vùng trồng PUC và diện tích chuẩn',
      description: 'Thiết lập hồ sơ trang trại, ranh giới thửa đất và mã vùng trồng (PUC) làm gốc cho toàn bộ nhật ký.',
      tips: ['Thao tác: Bấm Trang trại -> Thêm/Sửa trang trại & vẽ ranh giới.', 'Kết quả: Có mã vùng trồng PUC và diện tích chuẩn.'],
      ctaLabel: 'Mở Trang trại',
      ctaPage: 'farms',
      ownerOnly: false,
      rolesAllowed: ['farm_owner', 'manager', 'care_worker', 'auditor_readonly']
    },
    {
      id: 'step_plant_nfc',
      order: 2,
      shortTitle: 'Cây, GPS & NFC',
      title: '2. Khởi tạo Cây trồng, GPS & Thẻ NFC / GS1',
      standardRef: 'Tham chiếu TCVN 12850 / Chuẩn GS1 Digital Link',
      badge: 'TCVN 12850 · GS1',
      action: 'Vào Trang trại -> Thêm cây, lấy GPS thực địa & gán thẻ NTAG213',
      result: 'Mỗi cây có mã QR/GS1 định danh và vị trí trên bản đồ',
      description: 'Định danh từng gốc cây hoặc lô trồng bằng tọa độ GPS thực địa, thẻ NFC NTAG213 và mã GS1 Digital Link.',
      tips: ['Thao tác: Vào Trang trại -> Thêm cây, lấy GPS thực địa & gán thẻ NTAG213.', 'Kết quả: Mỗi cây có mã QR/GS1 định danh và vị trí trên bản đồ.'],
      ctaLabel: 'Mở Danh sách cây',
      ctaPage: 'plants',
      ownerOnly: false,
      rolesAllowed: ['farm_owner', 'manager', 'care_worker', 'auditor_readonly']
    },
    {
      id: 'step_care_phi',
      order: 3,
      shortTitle: 'Nhật ký & PHI',
      title: '3. Ghi Nhật ký Canh tác & Cách ly PHI / Vi sinh',
      standardRef: 'Tham chiếu quy trình TCVN 11892-1 VietGAP',
      badge: 'VietGAP · PHI',
      action: 'Chọn cây -> Ghi nhật ký (tưới, bón, BVTV, tỉa) và chú ý cách 10-15 ngày với chế phẩm vi sinh',
      result: 'Lưu vết nhật ký có dấu thời gian & kiểm soát PHI trước thu hoạch',
      description: 'Ghi chép hoạt động chăm sóc tại vườn kèm liều lượng, ảnh hiện trường và kiểm tra thời gian cách ly PHI.',
      tips: ['Thao tác: Chọn cây -> Ghi nhật ký (tưới, bón, BVTV, tỉa) và chú ý cách 10-15 ngày với chế phẩm vi sinh.', 'Kết quả: Lưu vết nhật ký có dấu thời gian & kiểm soát PHI trước thu hoạch.'],
      ctaLabel: 'Mở Lịch sử nhật ký',
      ctaPage: 'logs',
      ownerOnly: false,
      rolesAllowed: ['farm_owner', 'manager', 'care_worker', 'auditor_readonly']
    },
    {
      id: 'step_supplies',
      order: 4,
      shortTitle: 'Kho Vật tư',
      title: '4. Quản lý Kho Vật tư & Chi phí Vụ mùa',
      standardRef: 'Tham chiếu quy trình ISO 9241 / ERP',
      badge: 'ISO 9241 · ERP',
      action: 'Vào Vật tư -> Nhập kho, liên kết hoạt chất & theo dõi tồn kho',
      result: 'Tự động tính chi phí vật tư và cảnh báo sắp hết hàng',
      description: 'Theo dõi nhập xuất kho phân bón, thuốc BVTV, hoạt chất và định mức chi phí theo từng vụ mùa.',
      tips: ['Thao tác: Vào Vật tư -> Nhập kho, liên kết hoạt chất & theo dõi tồn kho.', 'Kết quả: Tự động tính chi phí vật tư và cảnh báo sắp hết hàng.'],
      ctaLabel: 'Mở Vật tư',
      ctaPage: 'supplies',
      ownerOnly: false,
      rolesAllowed: ['farm_owner', 'manager', 'care_worker', 'auditor_readonly']
    },
    {
      id: 'step_iot_rules',
      order: 5,
      shortTitle: 'IoT & Ngưỡng',
      title: '5. Giám sát IoT & Cài Ngưỡng Cảnh báo Tự động',
      standardRef: 'Tham chiếu thiết kế ISO/IEC 27001 RBAC',
      badge: 'Chủ vườn · RBAC',
      action: 'Vào Cài đặt -> Quy tắc cảnh báo -> Chọn trang trại sở hữu và đặt ngưỡng độ ẩm/nhiệt độ/pH',
      result: 'Nhận cảnh báo tức thời khi cảm biến vượt ngưỡng',
      description: 'Chỉ Chủ trang trại cấu hình ngưỡng độ ẩm, nhiệt độ, pH và phân quyền nhân sự dưới quyền.',
      tips: ['Thao tác: Vào Cài đặt -> Quy tắc cảnh báo -> Chọn trang trại sở hữu và đặt ngưỡng độ ẩm/nhiệt độ/pH.', 'Kết quả: Nhận cảnh báo tức thời khi cảm biến vượt ngưỡng.'],
      ctaLabel: 'Cài quy tắc cảnh báo',
      ctaPage: 'settings',
      ctaAction: 'openAddThresholdRuleModal',
      ownerOnly: true,
      rolesAllowed: ['farm_owner']
    },
    {
      id: 'step_gs1_privacy',
      order: 6,
      shortTitle: 'GS1 & Dữ liệu',
      title: '6. Truy xuất QR Công khai, Xuất Sổ & Quyền Dữ liệu',
      standardRef: 'Tham chiếu Chuẩn GS1 Digital Link 1.2 & Nghị định 13/2023/NĐ-CP',
      badge: 'GS1 1.2 · NĐ 13',
      action: 'Sao chép link GS1/QR trên thẻ cây hoặc vào Lịch sử -> Xuất báo cáo; xem Chính sách & Quyền xóa tài khoản trong Cài đặt',
      result: 'Minh bạch nhật ký cho đối tác thu mua và chủ động kiểm soát dữ liệu cá nhân',
      description: 'Chia sẻ liên kết truy xuất QR/GS1, xuất sổ canh tác A4 và quản lý quyền dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP.',
      tips: ['Thao tác: Sao chép link GS1/QR trên thẻ cây hoặc vào Lịch sử -> Xuất báo cáo; xem Chính sách & Quyền xóa tài khoản trong Cài đặt.', 'Kết quả: Minh bạch nhật ký cho đối tác thu mua và chủ động kiểm soát dữ liệu cá nhân.'],
      ctaLabel: 'Mở Cài đặt & Pháp lý',
      ctaPage: 'settings',
      ownerOnly: false,
      rolesAllowed: ['farm_owner', 'manager', 'care_worker', 'auditor_readonly']
    }
  ];

  var FAQ_ITEMS = [
    {
      id: 'faq_gps_accuracy',
      question: '1. GPS ngoài vườn bị sai số hoặc nhảy tọa độ thì xử lý thế nào?',
      answer: 'Đứng ở khoảng thoáng tán cây 5-10 giây, bật chế độ Định vị chính xác cao trên điện thoại rồi bấm Lấy GPS. Nếu tán dày gây lệch vài mét, bạn có thể kéo nhẹ điểm ghim hoặc nhập tay kinh độ, vĩ độ trên bản đồ trang trại.',
      actionLabel: 'Mở Trang trại kiểm tra bản đồ',
      ctaPage: 'farms'
    },
    {
      id: 'faq_rbac_iot',
      question: '2. Vì sao tài khoản nhân viên không thấy nút Cài ngưỡng cảnh báo IoT?',
      answer: 'Theo cơ chế phân quyền RBAC (tham chiếu ISO/IEC 27001), chức năng thiết lập ngưỡng cảm biến IoT và quản lý nhân sự chỉ hiển thị cho Chủ trang trại (farm_owner). Tài khoản quản đốc, nhân công và kiểm định viên tập trung vào nhật ký và theo dõi kỹ thuật.',
      actionLabel: 'Xem thông tin phân quyền',
      ctaPage: 'settings'
    },
    {
      id: 'faq_offline_sync',
      question: '3. Mất sóng 4G ngoài đồng có ghi nhật ký canh tác được không?',
      answer: 'Có. Bạn vẫn bấm Ghi nhật ký như bình thường, dữ liệu được lưu an toàn vào hàng đợi ngoại tuyến trên thiết bị. Khi có sóng trở lại, hệ thống tự đồng bộ hoặc bạn bấm nút Trạng thái đồng bộ ở góc trên bên phải để đẩy ngay lên máy chủ.',
      actionLabel: 'Mở Lịch sử nhật ký',
      ctaPage: 'logs'
    },
    {
      id: 'faq_nfc_qr',
      question: '4. Quét thẻ NFC hoặc mã QR mà không lên thông tin cây thì kiểm tra gì?',
      answer: 'Kiểm tra thẻ NTAG213 đã được gán cho cây trong mục Trang trại chưa, bật NFC trên điện thoại (đưa sát lưng trên của máy) hoặc quét đúng mã QR theo Chuẩn GS1 Digital Link trên thẻ cây.',
      actionLabel: 'Kiểm tra danh sách cây',
      ctaPage: 'plants'
    },
    {
      id: 'faq_vietgap_phi',
      question: '5. Khi xuất sổ tham chiếu TCVN 11892-1 VietGAP cần lưu ý gì về 10-15 ngày vi sinh?',
      answer: 'Luôn kiểm tra khoảng cách 10-15 ngày giữa lần phun thuốc BVTV hóa học và lần bón/phun chế phẩm vi sinh (Trichoderma, EM) để không làm chết hệ vi sinh có lợi, đồng thời đảm bảo đủ thời gian cách ly PHI trước ngày thu hoạch.',
      actionLabel: 'Mở Lịch sử xuất sổ',
      ctaPage: 'logs'
    },
    {
      id: 'faq_decree13_privacy',
      question: '6. Cách tải lại dữ liệu canh tác hoặc yêu cầu xóa tài khoản theo Nghị định 13/2023/NĐ-CP?',
      answer: 'Vào mục Lịch sử để xuất báo cáo sổ canh tác về máy. Để xem Chính sách bảo mật, quản lý đồng ý dữ liệu hoặc gửi yêu cầu xóa tài khoản theo Nghị định 13/2023/NĐ-CP, vào Cài đặt -> Thông tin cá nhân.',
      actionLabel: 'Mở Cài đặt & Quyền dữ liệu',
      ctaPage: 'settings'
    }
  ];

  root.PBUserGuideData = {
    esc: esc,
    SOP_STEPS: SOP_STEPS,
    FAQ_ITEMS: FAQ_ITEMS
  };
})(typeof window !== 'undefined' ? window : globalThis);
