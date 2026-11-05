import prisma from '../lib/prisma';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
const JWT_SECRET = process.env.JWT_SECRET || 'homesync-dev-secret-change-in-production';

export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function generateInviteCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function signToken(userId: string): string {
  return jwt.sign({ userId, tokenVersion: 0 }, JWT_SECRET, { expiresIn: '7d' });
}

export function signTokenWithVersion(userId: string, tokenVersion: number): string {
  return jwt.sign({ userId, tokenVersion }, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): { userId: string; tokenVersion: number } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: string; tokenVersion: number };
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function requestOTP(phone: string): Promise<string> {
  const code = generateOTP();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.oTPRequest.create({ data: { phone, code, expiresAt } });
  console.log(`[HOMESYNC MOCK OTP] Phone: ${phone} | Code: ${code}`);
  return code;
}

export async function verifyOTP(phone: string, code: string): Promise<string | null> {
  const otp = await prisma.oTPRequest.findFirst({
    where: { phone, code, used: false, expiresAt: { gte: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp) return null;
  await prisma.oTPRequest.update({ where: { id: otp.id }, data: { used: true } });
  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    user = await prisma.user.create({ data: { email: `${phone}@placeholder.homesync`, phone, name: '', ageGroup: 'adult', role: 'owner' } });
  }
  return signToken(user.id);
}
