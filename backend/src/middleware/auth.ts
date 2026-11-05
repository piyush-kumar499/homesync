import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { verifyToken } from '../services/auth';

export interface AuthRequest extends Request {
  userId?: string;
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  req.userId = decoded.userId;

  // Check token version (logout-all-devices support)
  verifyTokenVersion(decoded.userId, decoded.tokenVersion).then(valid => {
    if (!valid) {
      res.status(401).json({ error: 'Token revoked. Please log in again.' });
      return;
    }
    next();
  });
}

async function verifyTokenVersion(userId: string, tokenVersionInJwt: number): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { tokenVersion: true } });
    if (!user) return false;
    return user.tokenVersion === tokenVersionInJwt;
  } catch {
    return true; // allow on error to prevent lockout
  }
}
