const nodemailer = require('nodemailer');
require('dotenv').config();

function escapeHtml(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig() {
  const user = process.env.SMTP_USER || process.env.SMTP_USERNAME || '';
  const pass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '';
  const adminEmail = process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_EMAIL || process.env.REPORT_RECIPIENT_EMAIL || user || '';
  const fromAddr = process.env.SMTP_FROM || user || adminEmail;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const secure = process.env.SMTP_SECURE !== undefined ? process.env.SMTP_SECURE !== 'false' : port === 465;

  return { user, pass, adminEmail, fromAddr, port, secure };
}

function createTransporter() {
  const { user, pass, port, secure } = getSmtpConfig();

  if (!user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 5000,
    auth: { user, pass }
  });
}

async function sendAdminResetNotification({ user, requestToken, baseUrl, note }) {
  const { adminEmail, fromAddr } = getSmtpConfig();
  const safeBaseUrl = escapeHtml(baseUrl);
  const safeToken = encodeURIComponent(String(requestToken || ''));
  const approveUrl = `${safeBaseUrl}/api/auth/approve-reset-password?token=${safeToken}`;
  const rejectUrl = `${safeBaseUrl}/api/auth/reject-reset-password?token=${safeToken}`;
  const safeName = escapeHtml(user.full_name || user.name || 'Khách hàng');
  const safeEmail = escapeHtml(user.email || '');
  const safePhone = escapeHtml(user.phone || 'Chưa cập nhật');
  const safeNote = note ? escapeHtml(note) : '';

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
      <div style="background: linear-gradient(135deg, #1b4d3e 0%, #22c55e 100%); padding: 24px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700;">Hệ Thống Quản Lý Cây Trồng - Tanbao AgTech</h1>
        <p style="color: #e2e8f0; margin: 6px 0 0 0; font-size: 14px;">Yêu cầu cấp lại mật khẩu từ khách hàng</p>
      </div>

      <div style="padding: 28px;">
        <div style="background-color: #f8fafc; border-left: 4px solid #22c55e; padding: 16px; margin-bottom: 24px; border-radius: 4px;">
          <h3 style="margin: 0 0 8px 0; color: #1e293b; font-size: 16px;">Thông tin tài khoản yêu cầu:</h3>
          <p style="margin: 4px 0; color: #475569; font-size: 14px;"><strong>Họ và tên:</strong> ${safeName}</p>
          <p style="margin: 4px 0; color: #475569; font-size: 14px;"><strong>Email:</strong> ${safeEmail}</p>
          <p style="margin: 4px 0; color: #475569; font-size: 14px;"><strong>Số điện thoại:</strong> ${safePhone}</p>
          <p style="margin: 4px 0; color: #475569; font-size: 14px;"><strong>Thời gian gửi:</strong> ${escapeHtml(new Date().toLocaleString('vi-VN'))}</p>
          ${safeNote ? `<p style="margin: 8px 0 0 0; color: #0f172a; font-size: 14px; font-style: italic;"><strong>Ghi chú từ khách:</strong> "${safeNote}"</p>` : ''}
        </div>

        <p style="color: #334155; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
          Vui lòng bấm nút bên dưới để <strong>Phê duyệt & Tự động cấp mật khẩu mới</strong> cho khách hàng. Hệ thống sẽ tạo mật khẩu mới an toàn và gửi về cho khách hàng ngay lập tức.
        </p>

        <div style="text-align: center; margin: 32px 0;">
          <a href="${approveUrl}" style="background-color: #22c55e; color: #ffffff; font-weight: bold; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-size: 16px; display: inline-block; box-shadow: 0 4px 12px rgba(34,197,94,0.35);">
            ✓ PHÊ DUYỆT & CẤP MẬT KHẨU MỚI
          </a>
        </div>

        <div style="text-align: center; margin-top: 16px;">
          <a href="${rejectUrl}" style="color: #ef4444; font-size: 13px; text-decoration: underline;">Từ chối yêu cầu này</a>
        </div>
      </div>

      <div style="background-color: #f1f5f9; padding: 16px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
        Email này được gửi tự động từ hệ thống Tanbao AgTech. Vui lòng không trả lời trực tiếp email này.
      </div>
    </div>
  `;

  const transporter = createTransporter();
  if (transporter && adminEmail) {
    try {
      await transporter.sendMail({
        from: `"Tanbao AgTech System" <${fromAddr}>`,
        to: adminEmail,
        subject: `[Yêu cầu cấp lại mật khẩu] Tài khoản: ${String(user.email || '').replace(/[\r\n]/g, '')}`,
        html,
      });
    } catch (err) {
      console.error('⚠️ Lỗi gửi mail qua SMTP:', err.message);
    }
  }
}

async function sendCustomerNewPassword({ user, newPassword }) {
  const { fromAddr } = getSmtpConfig();
  const safeName = escapeHtml(user.full_name || user.name || 'Quý khách hàng');
  const safeEmail = escapeHtml(user.email || '');
  const safePassword = escapeHtml(newPassword);

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #1b4d3e 0%, #22c55e 100%); padding: 24px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 20px;">Tanbao AgTech - Thông báo Cấp lại Mật khẩu</h1>
      </div>

      <div style="padding: 28px;">
        <p style="color: #1e293b; font-size: 15px;">Kính gửi <strong>${safeName}</strong>,</p>
        <p style="color: #334155; font-size: 15px; line-height: 1.6;">
          Yêu cầu cấp lại mật khẩu cho tài khoản <strong>${safeEmail}</strong> của bạn đã được Ban Quản trị xét duyệt và phê duyệt thành công.
        </p>

        <div style="background-color: #f0fdf4; border: 1.5px dashed #22c55e; border-radius: 10px; padding: 20px; text-align: center; margin: 24px 0;">
          <div style="font-size: 13px; color: #166534; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Mật khẩu mới của bạn:</div>
          <div style="font-size: 24px; font-family: monospace; font-weight: bold; color: #15803d; letter-spacing: 2px;">${safePassword}</div>
        </div>

        <p style="color: #64748b; font-size: 13px; line-height: 1.5;">
          * Vì lý do bảo mật, vui lòng đăng nhập vào ứng dụng và đổi lại mật khẩu mới trong phần <strong>Cài đặt tài khoản</strong> ngay sau khi đăng nhập thành công.
        </p>
      </div>
    </div>
  `;

  const transporter = createTransporter();
  if (transporter) {
    try {
      await transporter.sendMail({
        from: `"Tanbao AgTech Support" <${fromAddr}>`,
        to: user.email,
        subject: `[Tanbao AgTech] Thông báo cấp lại mật khẩu tài khoản ${String(user.email || '').replace(/[\r\n]/g, '')}`,
        html,
      });
    } catch (err) {
      console.error('⚠️ Lỗi gửi mail tới khách hàng:', err.message);
    }
  }
}

async function sendSecurityAlertEmail({ email, farmName, treeCode, distance, reason, severity = 'WARNING' }) {
  const { adminEmail, fromAddr } = getSmtpConfig();
  const timestamp = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const icon = severity === 'CRITICAL' ? '🚨 [BÁO ĐỘNG ĐỎ]' : '⚠️ [CẢNH BÁO AN NINH]';
  const distText = distance !== undefined && distance !== null ? `\n• Khoảng cách lệch: ${distance} mét (Quy định ≤ 8m)` : '';

  const messageText = `${icon} PLANTBOOK - AN NINH CÂY TRỒNG\n` +
    `• Trang trại: ${farmName || 'Hệ thống Tân Bảo'}\n` +
    `• Cây trồng: #${treeCode}\n` +
    `• Nội dung: ${reason}${distText}\n` +
    `• Thời gian: ${timestamp}\n` +
    `Vui lòng kiểm tra lại hiện trường hoặc truy cập Web Admin để xử lý!`;

  const targetEmail = email || adminEmail;
  const transporter = createTransporter();
  if (!transporter || !targetEmail) {
    return {
      success: true,
      mode: 'IN_APP_ONLY',
      channel: 'in_app',
      recipient: targetEmail || 'Admin',
      message: messageText
    };
  }

  const safeFarm = escapeHtml(farmName || 'Hệ thống Tân Bảo');
  const safeTree = escapeHtml(treeCode);
  const safeReason = escapeHtml(reason);
  const safeTime = escapeHtml(timestamp);
  const safeDist = distance !== undefined && distance !== null
    ? `<p style="margin:4px 0;color:#b91c1c;font-size:14px;"><strong>Khoảng cách lệch:</strong> ${escapeHtml(distance)} mét (Quy định ≤ 8m)</p>`
    : '';
  const headerBg = severity === 'CRITICAL' ? '#b91c1c' : '#d97706';

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: ${headerBg}; padding: 20px 24px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 18px;">${escapeHtml(icon)} PLANTBOOK - AN NINH CÂY TRỒNG</h1>
      </div>
      <div style="padding: 24px; color: #1e293b;">
        <p style="margin: 4px 0; font-size: 14px;"><strong>Trang trại:</strong> ${safeFarm}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Cây trồng:</strong> #${safeTree}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Nội dung:</strong> ${safeReason}</p>
        ${safeDist}
        <p style="margin: 4px 0; font-size: 14px;"><strong>Thời gian:</strong> ${safeTime}</p>
        <p style="margin-top: 16px; font-size: 13px; color: #475569;">Vui lòng kiểm tra lại hiện trường hoặc truy cập Web Admin để xử lý.</p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"Tanbao AgTech Security" <${fromAddr}>`,
      to: targetEmail,
      subject: `[PlantBook] Cảnh báo an ninh #${String(treeCode || '').replace(/[\r\n]/g, '')}`,
      text: messageText,
      html,
    });
    return {
      success: true,
      mode: 'EMAIL_DISPATCHED',
      channel: 'email',
      recipient: targetEmail,
      message: messageText
    };
  } catch (err) {
    console.error('⚠️ Lỗi gửi email cảnh báo an ninh:', err.message);
    return {
      success: false,
      mode: 'EMAIL_FAILED',
      channel: 'email',
      recipient: targetEmail,
      error: err.message,
      message: messageText
    };
  }
}

async function sendFarmingAlertEmail({ email, farmName, title, message }) {
  const { adminEmail, fromAddr } = getSmtpConfig();
  const timestamp = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

  const formattedText = `🌱 PLANTBOOK - THÔNG BÁO NÔNG VỤ\n` +
    `• Trang trại: ${farmName || 'Tân Bảo Farm'}\n` +
    `• Tiêu đề: ${title}\n` +
    `• Hướng dẫn: ${message}\n` +
    `• Thời gian: ${timestamp}`;

  const targetEmail = email || adminEmail;
  const transporter = createTransporter();
  if (!transporter || !targetEmail) {
    return {
      success: true,
      mode: 'IN_APP_ONLY',
      channel: 'in_app',
      recipient: targetEmail || 'Admin',
      message: formattedText
    };
  }

  const safeFarm = escapeHtml(farmName || 'Tân Bảo Farm');
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeTime = escapeHtml(timestamp);

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #065f46 0%, #059669 100%); padding: 20px 24px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 18px;">🌱 PLANTBOOK - THÔNG BÁO NÔNG VỤ</h1>
      </div>
      <div style="padding: 24px; color: #1e293b;">
        <p style="margin: 4px 0; font-size: 14px;"><strong>Trang trại:</strong> ${safeFarm}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Tiêu đề:</strong> ${safeTitle}</p>
        <p style="margin: 8px 0; font-size: 14px; line-height: 1.6;"><strong>Hướng dẫn:</strong> ${safeMessage}</p>
        <p style="margin: 4px 0; font-size: 13px; color: #64748b;"><strong>Thời gian:</strong> ${safeTime}</p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"Tanbao AgTech Farming" <${fromAddr}>`,
      to: targetEmail,
      subject: `[PlantBook] ${String(title || 'Thông báo nông vụ').replace(/[\r\n]/g, '')}`,
      text: formattedText,
      html,
    });
    return {
      success: true,
      mode: 'EMAIL_DISPATCHED',
      channel: 'email',
      recipient: targetEmail,
      message: formattedText
    };
  } catch (err) {
    console.error('⚠️ Lỗi gửi email thông báo nông vụ:', err.message);
    return {
      success: false,
      mode: 'EMAIL_FAILED',
      channel: 'email',
      recipient: targetEmail,
      error: err.message,
      message: formattedText
    };
  }
}

module.exports = {
  escapeHtml,
  sendAdminResetNotification,
  sendCustomerNewPassword,
  sendSecurityAlertEmail,
  sendFarmingAlertEmail,
};
