import nodemailer from "nodemailer";
import { env } from "../config/env.js";

export async function sendEmail(to: string, subject: string, html: string) {
  if (env.resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: env.smtpFrom, to: [to], subject, html }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Resend failed: ${text}`);
    }
    return;
  }

  if (env.smtpHost) {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
    });
    await transporter.sendMail({ from: env.smtpFrom, to, subject, html });
    return;
  }

  console.log("\n=== EMAIL (dev fallback — configure SMTP or RESEND_API_KEY) ===");
  console.log(`To: ${to}`);
  console.log(`Subject: ${subject}`);
  console.log(html);
  console.log("================================================================\n");
}

export async function sendVerificationEmail(email: string, token: string) {
  const link = `${env.clientUrl}/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail(
    email,
    "Verify your CV Platform account",
    `<p>Welcome to CV Platform.</p><p>Please verify your email by opening this link:</p><p><a href="${link}">${link}</a></p><p>This link expires in 24 hours.</p>`
  );
}
