/**
 * EZAttain Email Template System
 * Brand colors:
 *   Primary (Rose):   #E8184A  (hsl 340 82% 52%)
 *   Dark bg:          #120B1E  (hsl 270 30% 6%)
 *   Success (Teal):   #0FA874  (hsl 160 84% 39%)
 *   Warning (Amber):  #F59E0B  (hsl 38 92% 50%)
 *   Danger (Red):     #EF4444
 *
 * Mobile-first: table-based layout compatible with Outlook, Gmail, Apple Mail,
 * and all major mobile clients. Media queries handle narrow viewports.
 */

// ─── Shared layout wrapper ────────────────────────────────────────────────────
export function emailLayout(content: string, preheader = ""): string {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <title>EZAttain</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

    /* Reset */
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; display: block; max-width: 100%; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    body { background-color: #F4F3F8; font-family: Inter, 'Segoe UI', Arial, sans-serif; color: #1a1a2e; }
    a { color: #E8184A; text-decoration: none; }

    /* Outer wrapper */
    .email-outer { width: 100%; background-color: #F4F3F8; }

    /* Card */
    .email-card { width: 100%; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; }

    /* Header */
    .email-header { background: linear-gradient(135deg, #E8184A 0%, #9B1DCA 100%); padding: 36px 40px 28px; text-align: center; }
    .email-header h1 { color: #ffffff; font-size: 22px; font-weight: 700; letter-spacing: 0.5px; margin-top: 12px; }
    .logo-text { color: #ffffff; font-size: 20px; font-weight: 700; letter-spacing: 1px; }

    /* Body */
    .email-body { padding: 36px 40px; }

    /* Footer */
    .email-footer { background: #120B1E; padding: 24px 40px; text-align: center; }
    .email-footer p { color: rgba(255,255,255,0.45); font-size: 12px; line-height: 1.7; }
    .email-footer a { color: rgba(255,255,255,0.60); }

    /* Typography */
    h2.section-title { font-size: 20px; font-weight: 700; color: #120B1E; margin-bottom: 6px; }
    p.section-sub { font-size: 14px; color: #6b7280; margin-bottom: 24px; }
    p.greeting { font-size: 15px; color: #374151; margin-bottom: 16px; }

    /* Info block */
    .info-block { background: #FAFAFA; border: 1px solid #EDE9F5; border-left: 4px solid #E8184A; border-radius: 10px; padding: 4px 0; margin: 20px 0; overflow: hidden; }
    .info-block table { width: 100%; border-collapse: collapse; }
    .info-row-tr td { padding: 10px 20px; vertical-align: top; border-bottom: 1px solid #EDE9F5; font-size: 14px; }
    .info-row-tr:last-child td { border-bottom: none; }
    .info-label-td { font-size: 12px; font-weight: 600; color: #6b7280; white-space: nowrap; text-transform: uppercase; letter-spacing: 0.4px; padding-right: 12px; width: 130px; }
    .info-value-td { font-size: 14px; color: #111827; word-break: break-word; }
    .info-value-mono { font-family: 'Courier New', monospace; font-size: 15px; letter-spacing: 2px; color: #E8184A; font-weight: 700; }

    /* Badges */
    .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .badge-primary { background: #FDE8EE; color: #C01039; }
    .badge-success { background: #D1FAE5; color: #065F46; }
    .badge-warning { background: #FEF3C7; color: #92400E; }
    .badge-danger  { background: #FEE2E2; color: #991B1B; }

    /* OTP */
    .otp-box { background: linear-gradient(135deg, #FDE8EE, #F3E8FF); border: 2px dashed #E8184A; border-radius: 12px; padding: 24px 16px; text-align: center; margin: 24px 0; }
    .otp-code { font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #E8184A; font-family: 'Courier New', monospace; word-break: break-all; }
    .otp-label { font-size: 12px; color: #9B1DCA; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 8px; }
    .otp-expiry { font-size: 12px; color: #6b7280; margin-top: 10px; }

    /* Notice blocks */
    .notice-block { border-radius: 10px; margin: 20px 0; overflow: hidden; }
    .notice-block table { width: 100%; border-collapse: collapse; }
    .notice-block td { padding: 14px 18px; vertical-align: top; font-size: 13px; line-height: 1.6; }
    .notice-icon-td { width: 32px; padding-right: 4px; font-size: 18px; white-space: nowrap; }
    .notice-block.warning { background: #FFFBEB; border: 1px solid #FDE68A; }
    .notice-block.info    { background: #EFF6FF; border: 1px solid #BFDBFE; }
    .notice-block.success { background: #ECFDF5; border: 1px solid #6EE7B7; }
    .notice-block.danger  { background: #FEF2F2; border: 1px solid #FECACA; }
    .notice-text-warning { color: #92400E; }
    .notice-text-info    { color: #1E40AF; }
    .notice-text-success { color: #065F46; }
    .notice-text-danger  { color: #991B1B; }

    /* Button */
    .btn-primary { display: inline-block; background: linear-gradient(135deg, #E8184A, #9B1DCA); color: #ffffff !important; font-size: 14px; font-weight: 600; padding: 12px 28px; border-radius: 8px; text-align: center; margin-top: 20px; }

    /* Divider */
    .divider { border: none; border-top: 1px solid #EDE9F5; margin: 28px 0; }

    /* ── Mobile overrides ───────────────────────────────────────── */
    @media only screen and (max-width: 620px) {
      .email-card   { border-radius: 0 !important; }
      .email-header { padding: 24px 20px 20px !important; }
      .email-header h1 { font-size: 18px !important; }
      .email-body   { padding: 24px 20px !important; }
      .email-footer { padding: 20px !important; }
      h2.section-title { font-size: 18px !important; }
      .otp-code { font-size: 28px !important; letter-spacing: 6px !important; }
      .info-label-td { display: block; width: 100% !important; padding-bottom: 2px !important; padding-right: 20px !important; border-bottom: none !important; }
      .info-value-td { display: block; width: 100% !important; padding-top: 0 !important; }
      .info-row-tr td { padding: 8px 16px !important; }
    }
    @media only screen and (max-width: 400px) {
      .otp-code { font-size: 22px !important; letter-spacing: 4px !important; }
    }
  </style>
</head>
<body>
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;font-size:1px;color:#F4F3F8;">${preheader}</div>` : ""}

<!--[if mso]>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F4F3F8;">
<tr><td align="center" style="padding:32px 16px;">
<![endif]-->

<table role="presentation" class="email-outer" cellpadding="0" cellspacing="0" border="0">
  <tr>
    <td align="center" style="padding:32px 16px;">

      <!--[if mso]>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600">
      <tr><td>
      <![endif]-->

      <table role="presentation" class="email-card" cellpadding="0" cellspacing="0" border="0"
             style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(30,10,50,0.10);">

        <!-- HEADER -->
        <tr>
          <td class="email-header" style="background:linear-gradient(135deg,#E8184A 0%,#9B1DCA 100%);padding:36px 40px 28px;text-align:center;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
              <tr>
                <td style="background:rgba(255,255,255,0.15);border:1.5px solid rgba(255,255,255,0.30);border-radius:12px;padding:8px 18px;">
                  <span class="logo-text" style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:1px;">EZAttain</span>
                </td>
              </tr>
            </table>
            <h1 class="email-header" style="color:#ffffff;font-size:22px;font-weight:700;letter-spacing:0.5px;margin-top:12px;">Facility Management Platform</h1>
          </td>
        </tr>

        <!-- CONTENT -->
        <tr>
          <td>${content}</td>
        </tr>

        <!-- FOOTER -->
        <tr>
          <td class="email-footer" style="background:#120B1E;padding:24px 40px;text-align:center;">
            <p style="color:rgba(255,255,255,0.45);font-size:12px;line-height:1.7;">
              This is an automated message from <strong style="color:rgba(255,255,255,0.70);">EZAttain</strong>. Please do not reply to this email.
            </p>
            <p style="color:rgba(255,255,255,0.45);font-size:12px;line-height:1.7;margin-top:6px;">
              If you did not expect this message, please contact your administrator.
            </p>
            <p style="color:rgba(255,255,255,0.45);font-size:12px;line-height:1.7;margin-top:14px;">
              &copy; ${new Date().getFullYear()} EZAttain &mdash; All rights reserved.
            </p>
          </td>
        </tr>

      </table>

      <!--[if mso]>
      </td></tr>
      </table>
      <![endif]-->

    </td>
  </tr>
</table>

<!--[if mso]>
</td></tr>
</table>
<![endif]-->

</body>
</html>`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Render an info-block table row (label / value pair). */
function infoRow(label: string, value: string, mono = false): string {
  return `
    <tr class="info-row-tr">
      <td class="info-label-td" style="font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.4px;vertical-align:top;padding:10px 12px 10px 20px;width:130px;border-bottom:1px solid #EDE9F5;">${label}</td>
      <td class="info-value-td ${mono ? "info-value-mono" : ""}" style="font-size:${mono ? "15px" : "14px"};color:${mono ? "#E8184A" : "#111827"};${mono ? "font-family:'Courier New',monospace;letter-spacing:2px;font-weight:700;" : ""}vertical-align:top;padding:10px 20px 10px 0;word-break:break-word;border-bottom:1px solid #EDE9F5;">${value}</td>
    </tr>`;
}

/** Wrap rows in an info block. */
function infoBlock(rows: string, accentColor = "#E8184A"): string {
  return `
    <table role="presentation" class="info-block" cellpadding="0" cellspacing="0" border="0"
           style="width:100%;background:#FAFAFA;border:1px solid #EDE9F5;border-left:4px solid ${accentColor};border-radius:10px;margin:20px 0;border-collapse:separate;border-spacing:0;overflow:hidden;">
      ${rows}
    </table>`;
}

/** Remove bottom border from the last row of an info block. */
function closeInfoBlock(rows: string): string {
  // Strip the last border-bottom
  const lastIdx = rows.lastIndexOf("border-bottom:1px solid #EDE9F5;");
  if (lastIdx === -1) return rows;
  return (
    rows.slice(0, lastIdx) +
    rows.slice(lastIdx).replace("border-bottom:1px solid #EDE9F5;", "")
  );
}

/** Notice block: warning | info | success | danger */
function noticeBlock(
  type: "warning" | "info" | "success" | "danger",
  icon: string,
  text: string,
): string {
  const styles: Record<string, { bg: string; border: string; color: string }> =
    {
      warning: { bg: "#FFFBEB", border: "#FDE68A", color: "#92400E" },
      info: { bg: "#EFF6FF", border: "#BFDBFE", color: "#1E40AF" },
      success: { bg: "#ECFDF5", border: "#6EE7B7", color: "#065F46" },
      danger: { bg: "#FEF2F2", border: "#FECACA", color: "#991B1B" },
    };
  const s = styles[type];
  return `
    <table role="presentation" class="notice-block ${type}" cellpadding="0" cellspacing="0" border="0"
           style="width:100%;background:${s.bg};border:1px solid ${s.border};border-radius:10px;margin:20px 0;border-collapse:collapse;">
      <tr>
        <td class="notice-icon-td" style="width:36px;padding:14px 4px 14px 18px;vertical-align:top;font-size:18px;white-space:nowrap;">${icon}</td>
        <td style="padding:14px 18px 14px 6px;vertical-align:top;font-size:13px;line-height:1.6;color:${s.color};">${text}</td>
      </tr>
    </table>`;
}

// ─── 1. Login OTP ─────────────────────────────────────────────────────────────
export function loginOtpHtml(
  otp: string,
  userName?: string,
  expiresInMinutes = 10,
): string {
  const greeting = userName ? `Hello <strong>${userName}</strong>,` : "Hello,";
  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Login Verification</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Two-factor authentication code for your session</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">${greeting}</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Your EzAttain Verification Code is:</p>

      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
             style="background:linear-gradient(135deg,#FDE8EE,#F3E8FF);border:2px dashed #E8184A;border-radius:12px;margin:24px 0;">
        <tr>
          <td style="padding:24px 16px;text-align:center;">
            <p class="otp-label" style="font-size:12px;color:#9B1DCA;font-weight:600;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">&#128274; One-Time Password</p>
            <p class="otp-code" style="font-size:36px;font-weight:700;letter-spacing:8px;color:#E8184A;font-family:'Courier New',monospace;word-break:break-all;">${otp}</p>
            <p class="otp-expiry" style="font-size:12px;color:#6b7280;margin-top:10px;">&#8987; Expires in ${expiresInMinutes} minutes &nbsp;&middot;&nbsp; Do not share this code</p>
          </td>
        </tr>
      </table>

      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">This code will expire in ${expiresInMinutes} minutes for your security purposes.<br/>Please do not share this code with anyone.</p>

      ${noticeBlock("warning", "&#9888;&#65039;", "If you did not attempt to log in, please secure your account immediately by resetting your password.")}
    </div>
  `,
    `Your EzAttain Verification Code is: ${otp}. Expires in ${expiresInMinutes} minutes.`,
  );
}

// ─── 2. Password Reset OTP ───────────────────────────────────────────────────
export function passwordResetOtpHtml(otp: string, userName: string): string {
  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Password Reset Request</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">You requested a password reset for your EZAttain account</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${userName}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Use the one-time code below to reset your password. This code expires in <strong>10 minutes</strong>.</p>

      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
             style="background:linear-gradient(135deg,#FDE8EE,#F3E8FF);border:2px dashed #E8184A;border-radius:12px;margin:24px 0;">
        <tr>
          <td style="padding:24px 16px;text-align:center;">
            <p class="otp-label" style="font-size:12px;color:#9B1DCA;font-weight:600;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">&#128273; Reset Code</p>
            <p class="otp-code" style="font-size:36px;font-weight:700;letter-spacing:8px;color:#E8184A;font-family:'Courier New',monospace;word-break:break-all;">${otp}</p>
            <p class="otp-expiry" style="font-size:12px;color:#6b7280;margin-top:10px;">&#8987; Expires in 10 minutes &nbsp;&middot;&nbsp; Do not share this code</p>
          </td>
        </tr>
      </table>

      ${noticeBlock("danger", "&#128721;", "If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.")}
    </div>
  `,
    `Your EZAttain password reset OTP: ${otp}`,
  );
}

// ─── 3. Password Reset Confirmation ─────────────────────────────────────────
export function passwordResetConfirmHtml(userName: string): string {
  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Password Successfully Reset</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Your EZAttain account password has been updated</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${userName}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Your password has been successfully reset. You can now log in with your new credentials.</p>
      ${noticeBlock("success", "&#9989;", "Password was changed successfully. If this was not you, contact your administrator immediately.")}
      <hr class="divider" style="border:none;border-top:1px solid #EDE9F5;margin:28px 0;" />
      <p style="font-size:13px;color:#6b7280;text-align:center;">For security, we recommend using a strong, unique password.</p>
    </div>
  `,
    "Your EZAttain password has been reset successfully.",
  );
}

// ─── 4. Account Credentials (Employee / Shelter Created or Updated) ──────────
export interface AccountCredentialsData {
  name: string;
  email: string;
  password: string;
  role: "employee" | "facility" | "shelter";
  type: "created" | "updated";
  phone?: string;
  department?: string;
  status?: string;
}

export function accountCredentialsHtml(data: AccountCredentialsData): string {
  const isNew = data.type === "created";
  const roleLabel =
    data.role === "employee"
      ? "Employee"
      : data.role === "shelter"
        ? "Shelter"
        : "Facility";
  const badge = isNew
    ? `<span class="badge badge-success" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#D1FAE5;color:#065F46;">&#10003; Account Created</span>`
    : `<span class="badge badge-primary" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#FDE8EE;color:#C01039;">&#8635; Account Updated</span>`;

  const rows = closeInfoBlock(
    [
      infoRow("Full Name", data.name),
      infoRow("Email / Login", data.email),
      infoRow("Password", data.password, true),
      infoRow(
        "Role",
        `<span class="badge badge-primary" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#FDE8EE;color:#C01039;">${roleLabel}</span>`,
      ),
      data.phone ? infoRow("Phone", data.phone) : "",
      data.department ? infoRow("Department", data.department) : "",
      data.status
        ? infoRow(
            "Status",
            `<span class="badge badge-success" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#D1FAE5;color:#065F46;">${data.status}</span>`,
          )
        : "",
    ].join(""),
  );

  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">${isNew ? "Welcome to EZAttain!" : "Your Account Has Been Updated"}</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Your ${roleLabel.toLowerCase()} account credentials</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${data.name}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Your ${roleLabel.toLowerCase()} account has been <strong>${data.type}</strong> successfully. Below are your login details &mdash; keep them safe.</p>
      ${infoBlock(rows)}
      ${noticeBlock("warning", "&#9888;&#65039;", "<strong>Security Notice:</strong> Please change your password after your first login. Never share your credentials with anyone.")}
    </div>
  `,
    `Your EZAttain ${roleLabel} account has been ${data.type}.`,
  );
}

// ─── 5. Password Update (admin changed password) ─────────────────────────────
export function passwordUpdateHtml(
  name: string,
  email: string,
  password: string,
  role: "employee" | "facility" | "shelter",
): string {
  const roleLabel =
    role === "employee"
      ? "Employee"
      : role === "shelter"
        ? "Shelter"
        : "Facility";
  const badge = `<span class="badge badge-warning" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#FEF3C7;color:#92400E;">&#128274; Password Changed</span>`;

  const rows = closeInfoBlock(
    [
      infoRow("Email / Login", email),
      infoRow("New Password", password, true),
    ].join(""),
  );

  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Your Password Has Been Updated</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">An administrator updated your ${roleLabel.toLowerCase()} account password</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${name}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Your account password was changed by an administrator. Use the new credentials below to access EZAttain.</p>
      ${infoBlock(rows)}
      ${noticeBlock("info", "&#8505;&#65039;", "If you did not expect this change, contact your administrator immediately.")}
    </div>
  `,
    `Your EZAttain account password has been updated by an administrator.`,
  );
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
  const changeRowsHtml = changes.length
    ? changes
        .map((c) => {
          const formatted = c
            .replace(/<strong>/g, '<strong style="color:#111827;">')
            .replace(
              /→/g,
              '<span style="color:#E8184A;font-weight:600;margin:0 4px;">→</span>',
            );
          return `
          <tr class="info-row-tr">
            <td colspan="2" style="padding:8px 20px;font-size:14px;color:#374151;border-bottom:1px solid #EDE9F5;word-break:break-word;">${formatted}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="2" style="padding:10px 20px;font-size:14px;color:#6b7280;">No field changes detected.</td></tr>`;

  const pwBlock = updatedData.password
    ? `
    <p style="font-size:13px;font-weight:600;color:#0FA874;text-transform:uppercase;letter-spacing:0.5px;margin:24px 0 8px;">&#128274; New Password</p>
    ${infoBlock(closeInfoBlock(infoRow("New Password", updatedData.password, true)), "#0FA874")}`
    : "";

  const currentRowsList = [
    updatedData.fullName !== undefined
      ? infoRow("Full Name", updatedData.fullName)
      : "",
    updatedData.email !== undefined ? infoRow("Email", updatedData.email) : "",
    updatedData.phone !== undefined
      ? infoRow("Phone", updatedData.phone || "N/A")
      : "",
    updatedData.department !== undefined
      ? infoRow("Department", updatedData.department || "N/A")
      : "",
    updatedData.sex !== undefined
      ? infoRow(
          "Gender",
          updatedData.sex === 0
            ? "Male"
            : updatedData.sex === 1
              ? "Female"
              : "N/A",
        )
      : "",
    updatedData.status !== undefined
      ? infoRow(
          "Status",
          `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#D1FAE5;color:#065F46;">${updatedData.status}</span>`,
        )
      : "",
    updatedData.isActive !== undefined
      ? infoRow(
          "Account",
          `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:${updatedData.isActive ? "#D1FAE5" : "#FEE2E2"};color:${updatedData.isActive ? "#065F46" : "#991B1B"};">${updatedData.isActive ? "Active" : "Inactive"}</span>`,
        )
      : "",
  ].join("");

  const badge = `<span class="badge badge-primary" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#FDE8EE;color:#C01039;">&#8635; Profile Updated</span>`;

  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Your Account Has Been Updated</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Changes made to your employee profile</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${finalName}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Your employee account has been updated by an administrator. Here is a summary of what changed.</p>

      <p style="font-size:13px;font-weight:600;color:#E8184A;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">&#128221; Changes Made</p>
      <table role="presentation" class="info-block" cellpadding="0" cellspacing="0" border="0"
             style="width:100%;background:#FAFAFA;border:1px solid #EDE9F5;border-left:4px solid #E8184A;border-radius:10px;margin:0 0 20px;border-collapse:separate;border-spacing:0;overflow:hidden;">
        ${changeRowsHtml}
      </table>

      ${pwBlock}

      <p style="font-size:13px;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.5px;margin:24px 0 8px;">&#128100; Current Profile</p>
      ${infoBlock(closeInfoBlock(currentRowsList), "#9B1DCA")}

      ${noticeBlock("warning", "&#9888;&#65039;", "If you did not expect these changes, please contact your administrator immediately.")}
    </div>
  `,
    `Your EZAttain employee profile has been updated.`,
  );
}

// ─── 7. Announcement ─────────────────────────────────────────────────────────
export function announcementHtml(subject: string, message: string): string {
  const safeMessage = message.replace(/\n/g, "<br />");
  const badge = `<span class="badge badge-primary" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#FDE8EE;color:#C01039;">&#128226; Announcement</span>`;
  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">${subject}</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Important notice from your facility administrator</p>

      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
             style="background:#FAF7FF;border:1px solid #EDE9F5;border-left:4px solid #9B1DCA;border-radius:10px;margin:20px 0;">
        <tr>
          <td style="padding:20px 24px;font-size:15px;color:#1a1a2e;line-height:1.75;word-break:break-word;">${safeMessage}</td>
        </tr>
      </table>

      ${noticeBlock("info", "&#8505;&#65039;", "Please read this announcement carefully. Contact your administrator if you have questions.")}
    </div>
  `,
    `EZAttain Announcement: ${subject}`,
  );
}

// ─── 8 & 9. Work Order Notification ─────────────────────────────────────────
export interface WorkOrderEmailData {
  title: string;
  category?: string;
  facility?: string;
  floor?: string | number;
  roomNo?: string | number;
  bedNo?: string | number;
  status?: string;
  description?: string;
  priority?: string;
  mode: "updated" | "details";
}

export function workOrderEmailHtml(data: WorkOrderEmailData): string {
  const location =
    [
      data.floor ? `Floor ${data.floor}` : "",
      data.roomNo ? `Room ${data.roomNo}` : "",
      data.bedNo ? `Bed ${data.bedNo}` : "",
    ]
      .filter(Boolean)
      .join(", ") || "N/A";

  const statusBadgeStyle = data.status?.toLowerCase().includes("complet")
    ? "background:#D1FAE5;color:#065F46;"
    : data.status?.toLowerCase().includes("pend")
      ? "background:#FEF3C7;color:#92400E;"
      : "background:#FDE8EE;color:#C01039;";

  const priorityBadgeStyle =
    data.priority?.toLowerCase() === "high"
      ? "background:#FEE2E2;color:#991B1B;"
      : data.priority?.toLowerCase() === "medium"
        ? "background:#FEF3C7;color:#92400E;"
        : "background:#D1FAE5;color:#065F46;";

  const statusBadge = data.status
    ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;${statusBadgeStyle}">${data.status}</span>`
    : "";
  const priorityBadge = data.priority
    ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;${priorityBadgeStyle}">${data.priority} Priority</span>`
    : "";

  const heading =
    data.mode === "updated" ? "Work Order Updated" : "Work Order Details";
  const subheading =
    data.mode === "updated"
      ? "A work order you are assigned to has been updated"
      : "Details of the requested work order";
  const badgeLabel =
    data.mode === "updated"
      ? "&#128295; Work Order Updated"
      : "&#128203; Work Order Details";
  const badge = `<span class="badge badge-primary" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#FDE8EE;color:#C01039;">${badgeLabel}</span>`;

  const descRow = data.description
    ? `
    <tr class="info-row-tr">
      <td class="info-label-td" style="font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.4px;vertical-align:top;padding:10px 12px 10px 20px;width:130px;">Description</td>
      <td class="info-value-td" style="font-size:14px;color:#374151;vertical-align:top;padding:10px 20px 10px 0;word-break:break-word;">${data.description}</td>
    </tr>`
    : "";

  const rows = closeInfoBlock(
    [
      infoRow("Title", `<strong>${data.title}</strong>`),
      data.category ? infoRow("Category", data.category) : "",
      data.facility ? infoRow("Facility", data.facility) : "",
      infoRow("Location", location),
      data.status ? infoRow("Status", statusBadge) : "",
      data.priority ? infoRow("Priority", priorityBadge) : "",
      descRow,
    ].join(""),
  );

  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">${heading}</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">${subheading}</p>
      ${infoBlock(rows)}
      ${noticeBlock("info", "&#8505;&#65039;", "Please log in to EZAttain to view the full work order and take any required actions.")}
    </div>
  `,
    `EZAttain Work Order: ${data.title}`,
  );
}

// ─── 10. Device Deletion Request (internal / support) ───────────────────────
export function deviceDeletionRequestHtml(
  facilityName: string,
  facilityCode: string,
  deviceName: string,
  deviceSeries: string,
  facilityId: string,
): string {
  const badge = `<span class="badge badge-danger" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#FEE2E2;color:#991B1B;">&#128465; Deletion Request</span>`;
  const requestedAt = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  const rows = closeInfoBlock(
    [
      infoRow("Facility", `<strong>${facilityName}</strong>`),
      infoRow("Facility Code", facilityCode),
      infoRow("Device Name", deviceName),
      infoRow("Device Series", deviceSeries, true),
      infoRow("Requested At", `${requestedAt} IST`),
    ].join(""),
  );

  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Device Deletion Requested</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">A facility has requested removal of a registered device</p>
      ${infoBlock(rows, "#EF4444")}
      ${noticeBlock("warning", "&#9888;&#65039;", "Please verify this request with the facility before proceeding with deletion.")}
    </div>
  `,
    `Device Deletion Request from ${facilityName}`,
  );
}

// ─── 11. Company Registration Activation ────────────────────────────────────
export function companyActivationHtml(
  userName: string,
  companyName: string,
  activationUrl: string,
): string {
  const rows = closeInfoBlock(
    [infoRow("Company", companyName), infoRow("Contact", userName)].join(""),
  );

  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Your Company Registration Was Approved</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Complete your account setup to start using EZAttain</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${userName}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Your company registration for <strong>${companyName}</strong> has been approved. Click the button below to set your password and activate your account.</p>
      ${infoBlock(rows)}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td align="center" style="padding:24px 0;">
            <a href="${activationUrl}" class="btn-primary" style="display:inline-block;background:linear-gradient(135deg,#E8184A,#9B1DCA);color:#ffffff !important;font-size:14px;font-weight:600;padding:12px 28px;border-radius:8px;text-align:center;text-decoration:none;">Activate My Account</a>
          </td>
        </tr>
      </table>
      ${noticeBlock("info", "&#8505;", 'This activation link expires in <strong>24 hours</strong>. If the button does not work, copy and paste this URL into your browser:<br/><br/><span style="word-break:break-all;color:#E8184A;">' + activationUrl + "</span>")}
    </div>
  `,
    `Activate your EZAttain company account for ${companyName}`,
  );
}

// ─── 12. Client Email Verification ───────────────────────────────────────────
export function employeeEmailVerificationHtml(
  employeeName: string,
  verificationUrl: string,
): string {
  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Verify Your Email Address</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Confirm the email on your EZAttain employee profile</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${employeeName}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Please verify your email address by clicking the button below.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td align="center" style="padding:24px 0;">
            <a href="${verificationUrl}" class="btn-primary" style="display:inline-block;background:linear-gradient(135deg,#E8184A,#9B1DCA);color:#ffffff !important;font-size:14px;font-weight:600;padding:12px 28px;border-radius:8px;text-align:center;text-decoration:none;">Verify Email</a>
          </td>
        </tr>
      </table>
      ${noticeBlock("info", "&#8505;", 'This link expires in <strong>24 hours</strong>. If the button does not work, copy and paste this URL into your browser:<br/><br/><span style="word-break:break-all;color:#E8184A;">' + verificationUrl + "</span>")}
    </div>
  `,
    "Verify your EZAttain employee email",
  );
}

export function clientEmailVerificationHtml(
  clientName: string,
  verificationUrl: string,
): string {
  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">Verify Your Email Address</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">Confirm the email on your EZAttain client profile</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${clientName}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Please verify your email address by clicking the button below.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td align="center" style="padding:24px 0;">
            <a href="${verificationUrl}" class="btn-primary" style="display:inline-block;background:linear-gradient(135deg,#E8184A,#9B1DCA);color:#ffffff !important;font-size:14px;font-weight:600;padding:12px 28px;border-radius:8px;text-align:center;text-decoration:none;">Verify Email</a>
          </td>
        </tr>
      </table>
      ${noticeBlock("info", "&#8505;", 'This link expires in <strong>24 hours</strong>. If the button does not work, copy and paste this URL into your browser:<br/><br/><span style="word-break:break-all;color:#E8184A;">' + verificationUrl + "</span>")}
    </div>
  `,
    "Verify your EZAttain client email",
  );
}

// ─── 14. Plan Expiry Notification ───────────────────────────────────────────
export function planExpiryHtml(
  companyName: string,
  planName: string,
  daysLeft: number,
  endDate: string,
  renewalLink: string,
): string {
  const isExpired = daysLeft <= 0;
  const title = isExpired ? "Your Subscription Has Expired" : "Your Subscription is Expiring Soon";
  const subheading = isExpired 
    ? "Your EZAttain plan has expired. Please renew to avoid service interruption."
    : `Your EZAttain plan will expire in ${daysLeft} day(s).`;
  
  const badgeStyle = isExpired
    ? "background:#FEE2E2;color:#991B1B;"
    : "background:#FEF3C7;color:#92400E;";
  
  const badgeText = isExpired ? "&#10060; Expired" : "&#9888;&#65039; Expiring Soon";
  const badge = `<span class="badge" style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;${badgeStyle}">${badgeText}</span>`;

  const rows = closeInfoBlock(
    [
      infoRow("Company", companyName),
      infoRow("Plan", planName),
      infoRow("Expiration Date", endDate, true),
    ].join(""),
  );

  return emailLayout(
    `
    <div class="email-body" style="padding:36px 40px;">
      <div style="margin-bottom:16px;">${badge}</div>
      <h2 class="section-title" style="font-size:20px;font-weight:700;color:#120B1E;margin-bottom:6px;">${title}</h2>
      <p class="section-sub" style="font-size:14px;color:#6b7280;margin-bottom:24px;">${subheading}</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">Hello <strong>${companyName}</strong>,</p>
      <p class="greeting" style="font-size:15px;color:#374151;margin-bottom:16px;">
        ${isExpired 
          ? "This is a notification that your subscription plan has expired. Certain services may now be restricted until you renew your plan." 
          : "This is a reminder that your subscription plan is approaching its expiration date."}
      </p>
      
      ${infoBlock(rows)}
      
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td align="center" style="padding:24px 0;">
            <a href="${renewalLink}" class="btn-primary" style="display:inline-block;background:linear-gradient(135deg,#E8184A,#9B1DCA);color:#ffffff !important;font-size:14px;font-weight:600;padding:12px 28px;border-radius:8px;text-align:center;text-decoration:none;">Renew Plan Now</a>
          </td>
        </tr>
      </table>
      
      ${noticeBlock(isExpired ? "danger" : "warning", "&#9888;&#65039;", isExpired ? "Please renew immediately to restore full access." : "Please renew before the expiration date to ensure uninterrupted service.")}
    </div>
  `,
    title,
  );
}
