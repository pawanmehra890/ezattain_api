/**
 * EZAttain Email Template System
 * Brand colors:
 *   Primary (Rose):   #E8184A  (hsl 340 82% 52%)
 *   Dark bg:          #120B1E  (hsl 270 30% 6%)
 *   Success (Teal):   #0FA874  (hsl 160 84% 39%)
 *   Warning (Amber):  #F59E0B  (hsl 38 92% 50%)
 *   Danger (Red):     #EF4444
 */

// ─── Shared layout wrapper ────────────────────────────────────────────────────
export function emailLayout(content: string, preheader = ''): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <title>EZAttain</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background-color: #F4F3F8; font-family: Inter, 'Segoe UI', Arial, sans-serif; color: #1a1a2e; -webkit-text-size-adjust: 100%; }
    a { color: #E8184A; text-decoration: none; }
    img { border: 0; display: block; max-width: 100%; }
    .email-wrapper { width: 100%; background-color: #F4F3F8; padding: 32px 16px; }
    .email-card   { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(30,10,50,0.10); }
    .email-header { background: linear-gradient(135deg, #E8184A 0%, #9B1DCA 100%); padding: 36px 40px 28px; text-align: center; }
    .email-header h1 { color: #ffffff; font-size: 24px; font-weight: 700; letter-spacing: 0.5px; margin-top: 12px; }
    .email-header p.tagline { color: rgba(255,255,255,0.80); font-size: 13px; margin-top: 4px; }
    .logo-badge { display: inline-flex; align-items: center; justify-content: center; background: rgba(255,255,255,0.15); border: 1.5px solid rgba(255,255,255,0.30); border-radius: 12px; padding: 8px 18px; }
    .logo-badge span { color: #ffffff; font-size: 20px; font-weight: 700; letter-spacing: 1px; }
    .email-body   { padding: 36px 40px; }
    .email-footer { background: #120B1E; padding: 24px 40px; text-align: center; }
    .email-footer p { color: rgba(255,255,255,0.45); font-size: 12px; line-height: 1.7; }
    .email-footer a { color: rgba(255,255,255,0.60); }
    h2.section-title { font-size: 20px; font-weight: 700; color: #120B1E; margin-bottom: 6px; }
    p.section-sub { font-size: 14px; color: #6b7280; margin-bottom: 24px; }
    .greeting { font-size: 15px; color: #374151; margin-bottom: 16px; }
    .info-block { background: #FAFAFA; border: 1px solid #EDE9F5; border-left: 4px solid #E8184A; border-radius: 10px; padding: 20px 24px; margin: 20px 0; }
    .info-row { display: flex; align-items: flex-start; padding: 8px 0; border-bottom: 1px solid #EDE9F5; }
    .info-row:last-child { border-bottom: none; padding-bottom: 0; }
    .info-label { font-size: 13px; font-weight: 600; color: #6b7280; min-width: 130px; padding-top: 1px; text-transform: uppercase; letter-spacing: 0.4px; }
    .info-value  { font-size: 14px; color: #111827; flex: 1; word-break: break-all; }
    .info-value.mono { font-family: 'Courier New', monospace; font-size: 15px; letter-spacing: 2px; color: #E8184A; font-weight: 700; }
    .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .badge-primary { background: #FDE8EE; color: #C01039; }
    .badge-success { background: #D1FAE5; color: #065F46; }
    .badge-warning { background: #FEF3C7; color: #92400E; }
    .badge-danger  { background: #FEE2E2; color: #991B1B; }
    .otp-box { background: linear-gradient(135deg, #FDE8EE, #F3E8FF); border: 2px dashed #E8184A; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0; }
    .otp-box .otp-code { font-size: 40px; font-weight: 700; letter-spacing: 12px; color: #E8184A; font-family: 'Courier New', monospace; }
    .otp-box .otp-label { font-size: 12px; color: #9B1DCA; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; }
    .otp-box .otp-expiry { font-size: 12px; color: #6b7280; margin-top: 10px; }
    .notice-block { border-radius: 10px; padding: 14px 18px; margin: 20px 0; display: flex; gap: 12px; align-items: flex-start; }
    .notice-block.warning { background: #FFFBEB; border: 1px solid #FDE68A; }
    .notice-block.info    { background: #EFF6FF; border: 1px solid #BFDBFE; }
    .notice-block.success { background: #ECFDF5; border: 1px solid #6EE7B7; }
    .notice-block.danger  { background: #FEF2F2; border: 1px solid #FECACA; }
    .notice-icon  { font-size: 18px; line-height: 1; flex-shrink: 0; }
    .notice-text  { font-size: 13px; line-height: 1.6; }
    .notice-text.warning { color: #92400E; }
    .notice-text.info    { color: #1E40AF; }
    .notice-text.success { color: #065F46; }
    .notice-text.danger  { color: #991B1B; }
    .btn-primary { display: inline-block; background: linear-gradient(135deg, #E8184A, #9B1DCA); color: #ffffff !important; font-size: 14px; font-weight: 600; padding: 12px 28px; border-radius: 8px; text-align: center; margin-top: 20px; }
    .divider { border: none; border-top: 1px solid #EDE9F5; margin: 28px 0; }
    .changes-list p { font-size: 14px; color: #374151; padding: 6px 0; border-bottom: 1px solid #F3F4F6; }
    .changes-list p:last-child { border-bottom: none; }
    .changes-list strong { color: #111827; }
  </style>
</head>
<body>
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;color:#F4F3F8;font-size:1px;">${preheader}</div>` : ''}
<div class="email-wrapper">
  <div class="email-card">
    <div class="email-header">
      <div class="logo-badge"><span>EZAttain</span></div>
      <h1>Shelter Management Platform</h1>
    </div>
    ${content}
    <div class="email-footer">
      <p>This is an automated message from <strong style="color:rgba(255,255,255,0.70)">EZAttain</strong>. Please do not reply to this email.</p>
      <p style="margin-top:6px;">If you did not expect this message, please contact your administrator.</p>
      <p style="margin-top:14px;">&copy; ${new Date().getFullYear()} EZAttain &mdash; All rights reserved.</p>
    </div>
  </div>
</div>
</body>
</html>`;
}

// ─── 1. Login OTP ─────────────────────────────────────────────────────────────
export function loginOtpHtml(otp: string, userName?: string): string {
  const greeting = userName
    ? `Hello <strong>${userName}</strong>,`
    : 'Hello,';
  return emailLayout(`
    <div class="email-body">
      <h2 class="section-title">Login Verification</h2>
      <p class="section-sub">Two-factor authentication code for your session</p>
      <p class="greeting">${greeting}</p>
      <p class="greeting">Use the one-time code below to complete your login to EZAttain. This code is valid for <strong>10 minutes</strong>.</p>
      <div class="otp-box">
        <p class="otp-label">&#128274; One-Time Password</p>
        <div class="otp-code">${otp}</div>
        <p class="otp-expiry">&#8987; Expires in 10 minutes &nbsp;&middot;&nbsp; Do not share this code</p>
      </div>
      <div class="notice-block warning">
        <span class="notice-icon">&#9888;&#65039;</span>
        <span class="notice-text warning">If you did not attempt to log in, please secure your account immediately by resetting your password.</span>
      </div>
    </div>
  `, `Your EZAttain login OTP: ${otp}`);
}

// ─── 2. Password Reset OTP ───────────────────────────────────────────────────
export function passwordResetOtpHtml(otp: string, userName: string): string {
  return emailLayout(`
    <div class="email-body">
      <h2 class="section-title">Password Reset Request</h2>
      <p class="section-sub">You requested a password reset for your EZAttain account</p>
      <p class="greeting">Hello <strong>${userName}</strong>,</p>
      <p class="greeting">Use the one-time code below to reset your password. This code expires in <strong>10 minutes</strong>.</p>
      <div class="otp-box">
        <p class="otp-label">&#128273; Reset Code</p>
        <div class="otp-code">${otp}</div>
        <p class="otp-expiry">&#8987; Expires in 10 minutes &nbsp;&middot;&nbsp; Do not share this code</p>
      </div>
      <div class="notice-block danger">
        <span class="notice-icon">&#128721;</span>
        <span class="notice-text danger">If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.</span>
      </div>
    </div>
  `, `Your EZAttain password reset OTP: ${otp}`);
}

// ─── 3. Password Reset Confirmation ─────────────────────────────────────────
export function passwordResetConfirmHtml(userName: string): string {
  return emailLayout(`
    <div class="email-body">
      <h2 class="section-title">Password Successfully Reset</h2>
      <p class="section-sub">Your EZAttain account password has been updated</p>
      <p class="greeting">Hello <strong>${userName}</strong>,</p>
      <p class="greeting">Your password has been successfully reset. You can now log in with your new credentials.</p>
      <div class="notice-block success">
        <span class="notice-icon">&#9989;</span>
        <span class="notice-text success">Password was changed successfully. If this was not you, contact your administrator immediately.</span>
      </div>
      <hr class="divider" />
      <p style="font-size:13px;color:#6b7280;text-align:center;">For security, we recommend using a strong, unique password.</p>
    </div>
  `, 'Your EZAttain password has been reset successfully.');
}

// ─── 4. Account Credentials (Employee / Shelter Created or Updated) ──────────
export interface AccountCredentialsData {
  name: string;
  email: string;
  password: string;
  role: 'employee' | 'shelter';
  type: 'created' | 'updated';
  phone?: string;
  department?: string;
  status?: string;
}

export function accountCredentialsHtml(data: AccountCredentialsData): string {
  const isNew = data.type === 'created';
  const roleLabel = data.role === 'employee' ? 'Employee' : 'Shelter';
  const badge = isNew
    ? `<span class="badge badge-success">&#10003; Account Created</span>`
    : `<span class="badge badge-primary">&#8635; Account Updated</span>`;

  const extraRows = [
    data.phone      ? `<div class="info-row"><span class="info-label">Phone</span><span class="info-value">${data.phone}</span></div>` : '',
    data.department ? `<div class="info-row"><span class="info-label">Department</span><span class="info-value">${data.department}</span></div>` : '',
    data.status     ? `<div class="info-row"><span class="info-label">Status</span><span class="info-value"><span class="badge badge-success">${data.status}</span></span></div>` : '',
  ].join('');

  return emailLayout(`
    <div class="email-body">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title">${isNew ? 'Welcome to EZAttain!' : 'Your Account Has Been Updated'}</h2>
      <p class="section-sub">Your ${roleLabel.toLowerCase()} account credentials</p>
      <p class="greeting">Hello <strong>${data.name}</strong>,</p>
      <p class="greeting">Your ${roleLabel.toLowerCase()} account has been <strong>${data.type}</strong> successfully. Below are your login details &mdash; keep them safe.</p>

      <div class="info-block">
        <div class="info-row"><span class="info-label">Full Name</span><span class="info-value">${data.name}</span></div>
        <div class="info-row"><span class="info-label">Email / Login</span><span class="info-value">${data.email}</span></div>
        <div class="info-row"><span class="info-label">Password</span><span class="info-value mono">${data.password}</span></div>
        <div class="info-row"><span class="info-label">Role</span><span class="info-value"><span class="badge badge-primary">${roleLabel}</span></span></div>
        ${extraRows}
      </div>

      <div class="notice-block warning">
        <span class="notice-icon">&#9888;&#65039;</span>
        <span class="notice-text warning"><strong>Security Notice:</strong> Please change your password after your first login. Never share your credentials with anyone.</span>
      </div>
    </div>
  `, `Your EZAttain ${roleLabel} account has been ${data.type}.`);
}

// ─── 5. Password Update (admin changed password) ─────────────────────────────
export function passwordUpdateHtml(name: string, email: string, password: string, role: 'employee' | 'shelter'): string {
  const roleLabel = role === 'employee' ? 'Employee' : 'Shelter';
  return emailLayout(`
    <div class="email-body">
      <div style="margin-bottom:16px;"><span class="badge badge-warning">&#128274; Password Changed</span></div>
      <h2 class="section-title">Your Password Has Been Updated</h2>
      <p class="section-sub">An administrator updated your ${roleLabel.toLowerCase()} account password</p>
      <p class="greeting">Hello <strong>${name}</strong>,</p>
      <p class="greeting">Your account password was changed by an administrator. Use the new credentials below to access EZAttain.</p>

      <div class="info-block">
        <div class="info-row"><span class="info-label">Email / Login</span><span class="info-value">${email}</span></div>
        <div class="info-row"><span class="info-label">New Password</span><span class="info-value mono">${password}</span></div>
      </div>

      <div class="notice-block info">
        <span class="notice-icon">&#8505;&#65039;</span>
        <span class="notice-text info">If you did not expect this change, contact your administrator immediately.</span>
      </div>
    </div>
  `, `Your EZAttain account password has been updated by an administrator.`);
}

// ─── 6. Employee Update (profile/data changed) ───────────────────────────────
export interface EmployeeUpdateData {
  fullName?: string;
  email?: string;
  phone?: string;
  department?: string;
  sex?: number;
  status?: string;
  isActive?: boolean;
  password?: string;
}

export function employeeUpdateHtml(
  finalName: string,
  finalEmail: string,
  updatedData: EmployeeUpdateData,
  oldData: Partial<EmployeeUpdateData>,
  changes: string[],
): string {
  const changeRows = changes.length
    ? changes.map(c => `<div class="info-row"><span class="info-value" style="padding:4px 0;">${c.replace(/<strong>/g,'<strong style="color:#111827;">').replace(/→/g,'<span style="color:#E8184A;font-weight:600;margin:0 6px;">→</span>')}</span></div>`).join('')
    : `<p style="font-size:14px;color:#6b7280;padding:8px 0;">No field changes detected.</p>`;

  const pwBlock = updatedData.password ? `
    <div class="info-block" style="border-left-color:#0FA874;margin-top:16px;">
      <div class="info-row"><span class="info-label">New Password</span><span class="info-value mono">${updatedData.password}</span></div>
    </div>` : '';

  const currentRows = [
    updatedData.fullName   !== undefined ? `<div class="info-row"><span class="info-label">Full Name</span><span class="info-value">${updatedData.fullName}</span></div>` : '',
    updatedData.email      !== undefined ? `<div class="info-row"><span class="info-label">Email</span><span class="info-value">${updatedData.email}</span></div>` : '',
    updatedData.phone      !== undefined ? `<div class="info-row"><span class="info-label">Phone</span><span class="info-value">${updatedData.phone || 'N/A'}</span></div>` : '',
    updatedData.department !== undefined ? `<div class="info-row"><span class="info-label">Department</span><span class="info-value">${updatedData.department || 'N/A'}</span></div>` : '',
    updatedData.sex        !== undefined ? `<div class="info-row"><span class="info-label">Gender</span><span class="info-value">${updatedData.sex === 0 ? 'Male' : updatedData.sex === 1 ? 'Female' : 'N/A'}</span></div>` : '',
    updatedData.status     !== undefined ? `<div class="info-row"><span class="info-label">Status</span><span class="info-value"><span class="badge badge-success">${updatedData.status}</span></span></div>` : '',
    updatedData.isActive   !== undefined ? `<div class="info-row"><span class="info-label">Account</span><span class="info-value"><span class="badge ${updatedData.isActive ? 'badge-success' : 'badge-danger'}">${updatedData.isActive ? 'Active' : 'Inactive'}</span></span></div>` : '',
  ].join('');

  return emailLayout(`
    <div class="email-body">
      <div style="margin-bottom:16px;"><span class="badge badge-primary">&#8635; Profile Updated</span></div>
      <h2 class="section-title">Your Account Has Been Updated</h2>
      <p class="section-sub">Changes made to your employee profile</p>
      <p class="greeting">Hello <strong>${finalName}</strong>,</p>
      <p class="greeting">Your employee account has been updated by an administrator. Here is a summary of what changed.</p>

      <p style="font-size:13px;font-weight:600;color:#E8184A;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">&#128221; Changes Made</p>
      <div class="info-block">${changeRows}</div>

      ${pwBlock}

      <p style="font-size:13px;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.5px;margin:24px 0 8px;">&#128100; Current Profile</p>
      <div class="info-block" style="border-left-color:#9B1DCA;">${currentRows}</div>

      <div class="notice-block warning">
        <span class="notice-icon">&#9888;&#65039;</span>
        <span class="notice-text warning">If you did not expect these changes, please contact your administrator immediately.</span>
      </div>
    </div>
  `, `Your EZAttain employee profile has been updated.`);
}

// ─── 7. Announcement ─────────────────────────────────────────────────────────
export function announcementHtml(subject: string, message: string): string {
  const safeMessage = message.replace(/\n/g, '<br />');
  return emailLayout(`
    <div class="email-body">
      <div style="margin-bottom:16px;"><span class="badge badge-primary">&#128226; Announcement</span></div>
      <h2 class="section-title">${subject}</h2>
      <p class="section-sub">Important notice from your shelter administrator</p>
      <div class="info-block" style="border-left-color:#9B1DCA;background:#FAF7FF;">
        <p style="font-size:15px;color:#1a1a2e;line-height:1.75;white-space:pre-wrap;">${safeMessage}</p>
      </div>
      <div class="notice-block info">
        <span class="notice-icon">&#8505;&#65039;</span>
        <span class="notice-text info">Please read this announcement carefully. Contact your administrator if you have questions.</span>
      </div>
    </div>
  `, `EZAttain Announcement: ${subject}`);
}

// ─── 8 & 9. Work Order Notification ─────────────────────────────────────────
export interface WorkOrderEmailData {
  title: string;
  category?: string;
  shelter?: string;
  floor?: string | number;
  roomNo?: string | number;
  bedNo?: string | number;
  status?: string;
  description?: string;
  priority?: string;
  mode: 'updated' | 'details';
}

export function workOrderEmailHtml(data: WorkOrderEmailData): string {
  const location = [
    data.floor  ? `Floor ${data.floor}`  : '',
    data.roomNo ? `Room ${data.roomNo}`  : '',
    data.bedNo  ? `Bed ${data.bedNo}`    : '',
  ].filter(Boolean).join(', ') || 'N/A';

  const statusBadge = data.status
    ? `<span class="badge badge-${data.status.toLowerCase().includes('complet') ? 'success' : data.status.toLowerCase().includes('pend') ? 'warning' : 'primary'}">${data.status}</span>`
    : '';

  const priorityBadge = data.priority
    ? `<span class="badge badge-${data.priority.toLowerCase() === 'high' ? 'danger' : data.priority.toLowerCase() === 'medium' ? 'warning' : 'success'}">${data.priority} Priority</span>`
    : '';

  const heading   = data.mode === 'updated' ? 'Work Order Updated' : 'Work Order Details';
  const subheading = data.mode === 'updated' ? 'A work order you are assigned to has been updated' : 'Details of the requested work order';
  const badgeLabel = data.mode === 'updated' ? '&#128295; Work Order Updated' : '&#128203; Work Order Details';

  return emailLayout(`
    <div class="email-body">
      <div style="margin-bottom:16px;"><span class="badge badge-primary">${badgeLabel}</span></div>
      <h2 class="section-title">${heading}</h2>
      <p class="section-sub">${subheading}</p>

      <div class="info-block">
        <div class="info-row"><span class="info-label">Title</span><span class="info-value"><strong>${data.title}</strong></span></div>
        ${data.category ? `<div class="info-row"><span class="info-label">Category</span><span class="info-value">${data.category}</span></div>` : ''}
        ${data.shelter  ? `<div class="info-row"><span class="info-label">Shelter</span><span class="info-value">${data.shelter}</span></div>` : ''}
        <div class="info-row"><span class="info-label">Location</span><span class="info-value">${location}</span></div>
        ${data.status   ? `<div class="info-row"><span class="info-label">Status</span><span class="info-value">${statusBadge}</span></div>` : ''}
        ${data.priority ? `<div class="info-row"><span class="info-label">Priority</span><span class="info-value">${priorityBadge}</span></div>` : ''}
        ${data.description ? `<div class="info-row" style="flex-direction:column;gap:6px;"><span class="info-label">Description</span><span class="info-value" style="color:#374151;">${data.description}</span></div>` : ''}
      </div>

      <div class="notice-block info">
        <span class="notice-icon">&#8505;&#65039;</span>
        <span class="notice-text info">Please log in to EZAttain to view the full work order and take any required actions.</span>
      </div>
    </div>
  `, `EZAttain Work Order: ${data.title}`);
}

// ─── 10. Device Deletion Request (internal / support) ───────────────────────
export function deviceDeletionRequestHtml(shelterName: string, shelterCode: string, deviceName: string, deviceSeries: string, shelterId: string): string {
  return emailLayout(`
    <div class="email-body">
      <div style="margin-bottom:16px;"><span class="badge badge-danger">&#128465; Deletion Request</span></div>
      <h2 class="section-title">Device Deletion Requested</h2>
      <p class="section-sub">A shelter has requested removal of a registered device</p>

      <div class="info-block" style="border-left-color:#EF4444;">
        <div class="info-row"><span class="info-label">Shelter</span><span class="info-value"><strong>${shelterName}</strong></span></div>
        <div class="info-row"><span class="info-label">Shelter Code</span><span class="info-value">${shelterCode}</span></div>
        <div class="info-row"><span class="info-label">Shelter ID</span><span class="info-value mono" style="font-size:12px;">${shelterId}</span></div>
        <div class="info-row"><span class="info-label">Device Name</span><span class="info-value">${deviceName}</span></div>
        <div class="info-row"><span class="info-label">Device Series</span><span class="info-value mono">${deviceSeries}</span></div>
        <div class="info-row"><span class="info-label">Requested At</span><span class="info-value">${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST</span></div>
      </div>

      <div class="notice-block warning">
        <span class="notice-icon">&#9888;&#65039;</span>
        <span class="notice-text warning">Please verify this request with the shelter before proceeding with deletion.</span>
      </div>
    </div>
  `, `Device Deletion Request from ${shelterName}`);
}
