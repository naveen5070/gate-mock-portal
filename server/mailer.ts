import nodemailer from "nodemailer";

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

function createTransport() {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER!.trim(),
      pass: process.env.SMTP_PASS!.trim(),
    },
  });
}

export async function sendPasswordResetEmail(opts: {
  to: string;
  username: string;
  resetUrl: string;
}): Promise<{ sent: boolean; smtpConfigured: boolean }> {
  if (!isSmtpConfigured()) {
    return { sent: false, smtpConfigured: false };
  }
  const transporter = createTransport();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER!;
  await transporter.sendMail({
    from: `"GATE CS Mock Arena" <${from}>`,
    to: opts.to,
    subject: "Reset your GATE CS Mock Arena password",
    text: `Hi @${opts.username},\n\nClick the link below to set a new password (valid for 15 minutes):\n\n${opts.resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #1e293b; margin-top: 0;">Reset Your Password</h2>
        <p style="color: #475569; font-size: 14px;">Hi <strong>@${opts.username}</strong>,</p>
        <p style="color: #475569; font-size: 14px;">Click the button below to choose a new password for your GATE CS Mock Arena account. This link expires in 15 minutes.</p>
        <p style="margin: 24px 0;">
          <a href="${opts.resetUrl}" style="background: #4f46e5; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px;">Reset Password</a>
        </p>
        <p style="color: #94a3b8; font-size: 12px;">If you did not request a password reset, you can ignore this email.</p>
      </div>
    `,
  });
  return { sent: true, smtpConfigured: true };
}

export async function sendUsernameReminderEmail(opts: {
  to: string;
  usernames: string[];
}): Promise<{ sent: boolean; smtpConfigured: boolean }> {
  if (!isSmtpConfigured()) {
    return { sent: false, smtpConfigured: false };
  }
  const transporter = createTransport();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER!;
  const list = opts.usernames.map((u) => `@${u}`).join(", ");
  await transporter.sendMail({
    from: `"GATE CS Mock Arena" <${from}>`,
    to: opts.to,
    subject: "Your GATE CS Mock Arena Username",
    text: `Hello,\n\nYour registered username(s) for GATE CS Mock Arena: ${list}\n\nYou can sign in anytime using your username and password.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #1e293b; margin-top: 0;">Username Recovery</h2>
        <p style="color: #475569; font-size: 14px;">Your registered username(s) on <strong>GATE CS Mock Arena</strong>:</p>
        <p style="font-size: 16px; font-weight: bold; color: #4f46e5;">${list}</p>
      </div>
    `,
  });
  return { sent: true, smtpConfigured: true };
}
