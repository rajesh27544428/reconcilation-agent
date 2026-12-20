import nodemailer from 'nodemailer';
import { env, isEmailConfigured } from '../config/env.js';
import { buildHtmlExport, buildTextExport } from './exportService.js';

export const sendReconciliationEmail = async (run, recipientEmail) => {
  if (!isEmailConfigured()) {
    const err = new Error('Email service is not configured. Set SMTP_USER and SMTP_PASS in server/.env to enable email delivery.');
    err.statusCode = 503;
    throw err;
  }

  const transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
  });

  const info = await transporter.sendMail({
    from: env.smtp.from,
    to: recipientEmail,
    subject: `[ReconFlow] ${run.overallStatus} — ${run.runName}`,
    text: buildTextExport(run),
    html: buildHtmlExport(run),
  });

  return { messageId: info.messageId, accepted: info.accepted };
};
