import prisma from '../lib/prisma';
import bcrypt from 'bcryptjs';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = 10;
const COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const RATE_LIMIT_COUNT = 3;
const RATE_LIMIT_WINDOW_MINUTES = 15;

type OtpPurpose = 'registration' | 'pin_reset' | 'password_reset';

function generateCode(): string {
  return Math.floor(10 ** (OTP_LENGTH - 1) + Math.random() * 9 * 10 ** (OTP_LENGTH - 1)).toString();
}

function getEmailSubject(purpose: OtpPurpose): string {
  switch (purpose) {
    case 'registration':
      return 'Verify your HomeSync account';
    case 'pin_reset':
      return 'Reset your HomeSync PIN';
    case 'password_reset':
      return 'Reset your HomeSync password';
  }
}

function getEmailBody(purpose: OtpPurpose, code: string): string {
  const messages: Record<OtpPurpose, string> = {
    registration: 'Thank you for joining HomeSync! Use the code below to verify your email address and complete your registration.',
    pin_reset: 'We received a request to reset your HomeSync PIN. Use the code below to verify your identity.',
    password_reset: 'We received a request to reset your HomeSync password. Use the code below to verify your identity.',
  };

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="font-size: 24px; color: #333; margin: 0;">HomeSync</h1>
      </div>
      <p style="font-size: 16px; color: #555; line-height: 1.5;">${messages[purpose]}</p>
      <div style="text-align: center; margin: 32px 0;">
        <div style="font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #1a73e8; background: #f5f7fa; border-radius: 12px; padding: 16px 24px; display: inline-block;">
          ${code}
        </div>
      </div>
      <p style="font-size: 14px; color: #888; line-height: 1.5;">This code expires in ${OTP_EXPIRY_MINUTES} minutes. If you didn't request this, you can safely ignore this email.</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
      <p style="font-size: 12px; color: #aaa; text-align: center;">HomeSync — Your household management app</p>
    </div>
  `;
}

async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY;

  if (!apiKey) {
    console.log(`[HOMESYNC EMAIL MOCK] To: ${to}`);
    console.log(`[HOMESYNC EMAIL MOCK] Subject: ${subject}`);
    console.log(`[HOMESYNC EMAIL MOCK] Body: ${html}`);
    return;
  }

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sender: {
        name: process.env.BREVO_SENDER_NAME || 'HomeSync',
        email: process.env.BREVO_SENDER_EMAIL || 'noreply@homesync.app',
      },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });

  if (!response.ok) {
    const result: any = await response.json();
    throw new Error(`Brevo API error (${response.status}): ${JSON.stringify(result)}`);
  }

  const result: any = await response.json();
  console.log(`Brevo messageId: ${result.messageId}`);
}

export async function generateAndSendOtp(
  identifier: string,
  purpose: OtpPurpose
): Promise<void> {
  const now = new Date();

  // Rate limit: max 3 sends per identifier+purpose per 15 minutes
  const rateLimitSince = new Date(now.getTime() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000);
  const recentCount = await prisma.otpToken.count({
    where: {
      identifier,
      purpose,
      createdAt: { gte: rateLimitSince },
    },
  });

  if (recentCount >= RATE_LIMIT_COUNT) {
    throw new Error(`Too many OTP requests. Please try again later.`);
  }

  // Cooldown: reject if a non-expired, non-consumed OTP was created less than 60s ago
  const cooldownSince = new Date(now.getTime() - COOLDOWN_SECONDS * 1000);
  const recentOtp = await prisma.otpToken.findFirst({
    where: {
      identifier,
      purpose,
      consumedAt: null,
      expiresAt: { gte: now },
      createdAt: { gte: cooldownSince },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (recentOtp) {
    const elapsedSeconds = Math.floor((now.getTime() - recentOtp.createdAt.getTime()) / 1000);
    const remainingSeconds = COOLDOWN_SECONDS - elapsedSeconds;
    throw new Error(`Please wait ${remainingSeconds} seconds before requesting a new code`);
  }

  // Generate and hash OTP
  const code = generateCode();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

  // Store in database
  await prisma.otpToken.create({
    data: {
      identifier,
      purpose,
      codeHash,
      expiresAt,
    },
  });

  // Send via Brevo
  const subject = getEmailSubject(purpose);
  const html = getEmailBody(purpose, code);
  await sendEmail(identifier, subject, html);
}

export async function verifyOtp(
  identifier: string,
  purpose: string,
  code: string
): Promise<{ success: boolean; error?: string }> {
  const now = new Date();

  const otpToken = await prisma.otpToken.findFirst({
    where: {
      identifier,
      purpose,
      consumedAt: null,
      expiresAt: { gte: now },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!otpToken) {
    return { success: false, error: 'Code expired or not found, please request a new one' };
  }

  if (otpToken.attempts >= MAX_ATTEMPTS) {
    await prisma.otpToken.update({
      where: { id: otpToken.id },
      data: { consumedAt: now },
    });
    return { success: false, error: 'Too many attempts, please request a new code' };
  }

  await prisma.otpToken.update({
    where: { id: otpToken.id },
    data: { attempts: { increment: 1 } },
  });

  const isValid = await bcrypt.compare(code, otpToken.codeHash);

  if (!isValid) {
    return { success: false, error: 'Incorrect code' };
  }

  await prisma.otpToken.update({
    where: { id: otpToken.id },
    data: { consumedAt: now },
  });

  return { success: true };
}
