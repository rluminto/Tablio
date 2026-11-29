import nodemailer, { type Transporter } from "nodemailer";
import type { Env } from "./env.js";
import { logger } from "./logger.js";

type AccountEmailPurpose = "verify-email" | "reset-password";

type AccountEmail = {
  to: string;
  name?: string | null;
  link: string;
  purpose: AccountEmailPurpose;
};

let transporter: Transporter | null = null;

function getSubject(purpose: AccountEmailPurpose) {
  return purpose === "verify-email" ? "Verify your Tablio email" : "Reset your Tablio password";
}

function getBody({ name, link, purpose }: AccountEmail) {
  const greeting = name ? `Hi ${name},` : "Hi,";
  const action =
    purpose === "verify-email"
      ? "Verify your email address to finish securing your Tablio account."
      : "Reset your password using the secure link below.";

  return `${greeting}

${action}

${link}

This link expires automatically. If you did not request this, you can ignore this email.`;
}

function getTransporter(env: Env) {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? {
              user: env.SMTP_USER,
              pass: env.SMTP_PASS,
            }
          : undefined,
    });
  }
  return transporter;
}

export async function sendAccountEmail(env: Env, email: AccountEmail) {
  if (env.EMAIL_DELIVERY === "disabled") return;
  if (env.EMAIL_DELIVERY === "log") {
    logger.info(
      {
        event: "account_email_link",
        purpose: email.purpose,
        to: email.to,
        link: email.link,
      },
      "account email link generated",
    );
    return;
  }

  const body = getBody(email);
  if (env.EMAIL_DELIVERY === "resend") {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [email.to], subject: getSubject(email.purpose), text: body }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`Email provider rejected the request (HTTP ${response.status})`);
    return;
  }
  await getTransporter(env).sendMail({
    from: env.EMAIL_FROM,
    to: email.to,
    subject: getSubject(email.purpose),
    text: body,
  });
}
