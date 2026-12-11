import nodemailer, { type Transporter } from "nodemailer";

// Brevo's relay host and port are fixed, so they are not configuration.
const BREVO_HOST = "smtp-relay.brevo.com";
const BREVO_PORT = 587;
const BREVO_PORT_TLS = 465;

export type MailMode = "log" | "smtp";

export function mailMode(): MailMode {
  return process.env.MAIL_MODE === "smtp" ? "smtp" : "log";
}

function appUrl(): string {
  // VERCEL_PROJECT_PRODUCTION_URL is provided by Vercel for the production
  // deployment, so reset links work without extra configuration.
  const production = process.env.NODE_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : undefined;
  return (process.env.NEXT_PUBLIC_APP_URL ?? (production ? `https://${production}` : "http://localhost:3000")).replace(/\/+$/, "");
}

// Lazily built and cached, so a missing credential only breaks mail rather than
// every request that happens to import this module.
export function transporter(): Transporter {
  const globalForMail = globalThis as unknown as { mailTransporter?: Transporter };

  globalForMail.mailTransporter ??= nodemailer.createTransport({
    host: BREVO_HOST,
    // STARTTLS on 587. 465 is the fallback for networks that block 587.
    port: process.env.SMTP_PORT === "465" ? BREVO_PORT_TLS : BREVO_PORT,
    secure: process.env.SMTP_PORT === "465",
    auth: {
      user: process.env.BREVO_SMTP_LOGIN,
      pass: process.env.BREVO_SMTP_KEY,
    },
  });

  return globalForMail.mailTransporter;
}

// A successful handshake proves the credentials work. It does not prove the
// From domain is authenticated; only a delivered message proves that.
export async function verifyMailTransport(): Promise<{ mode: MailMode }> {
  if (mailMode() === "log") return { mode: "log" };
  await transporter().verify();
  return { mode: "smtp" };
}

export async function sendPasswordResetEmail(to: string, token: string): Promise<void> {
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;

  if (mailMode() === "log") {
    console.log(`[mail:log] password reset for ${to}\n[mail:log] ${link}`);
    return;
  }

  await transporter().sendMail({
    from: process.env.MAIL_FROM ?? "Campus Lost & Found <noreply@example.edu>",
    to,
    subject: "Reset your campus lost and found password",
    // Plain text only, so there is no HTML template and no injection surface.
    text: [
      "Someone asked to reset the password for this account on the campus lost and found site.",
      "",
      `Open this link to choose a new password:`,
      link,
      "",
      "The link works once and expires in 30 minutes.",
      "",
      "If you did not ask for this, you can ignore this message. Your password has not changed.",
    ].join("\n"),
  });
}