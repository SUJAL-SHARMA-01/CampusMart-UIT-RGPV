import nodemailer from 'nodemailer';

export interface EmailSendResult {
  delivered: boolean;
  mode: 'smtp' | 'unconfigured';
}

export async function sendOtpEmail(
  recipientEmail: string,
  studentName: string,
  otpCode: string
): Promise<EmailSendResult> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const from = process.env.SMTP_FROM?.trim() || 'UIT CampusMart <no-reply@campusmart.local>';

  if (!host || !user || !pass) {
    return { delivered: false, mode: 'unconfigured' };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to: recipientEmail,
    subject: 'UIT CampusMart — Student Account Verification Code',
    text: `Hello ${studentName},\n\nYour UIT CampusMart verification code is: ${otpCode}\nThis code expires in 15 minutes.\n\nIf you did not initiate this registration, please ignore this email.\n\nUIT CampusMart — Your Campus. Your Marketplace.`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #0f1e36; margin-top: 0;">UIT CampusMart Verification</h2>
        <p style="color: #334155;">Hello ${studentName.replace(/[<>&"]/g, '')},</p>
        <p style="color: #334155;">Enter the following 6-digit verification code to activate your UIT RGPV student marketplace account:</p>
        <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #15803d; background: #f0fdf4; padding: 14px 20px; border-radius: 8px; text-align: center; margin: 20px 0;">
          ${otpCode}
        </div>
        <p style="color: #64748b; font-size: 13px;">This code expires in 15 minutes.</p>
      </div>
    `,
  });

  return { delivered: true, mode: 'smtp' };
}
