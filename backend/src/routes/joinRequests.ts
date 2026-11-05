import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { createNotification } from '../services/notifications';
import { logActivity } from '../services/activityLog';

const router = Router();

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  return local.charAt(0) + '***@' + domain;
}

interface JoinRequestWithUser {
  id: string;
  userId: string;
  householdId: string;
  requestedRole: string;
  status: string;
  createdAt: Date;
  user: { id: string; name: string | null; phone: string; email: string };
}

// GET /api/households/:householdId/join-requests — list pending join requests
router.get('/households/:householdId/join-requests', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!admin || (admin.role !== 'owner' && admin.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can view join requests' });
      return;
    }
    const householdId = req.params.householdId as string;
    if (admin.householdId !== householdId) {
      res.status(403).json({ error: 'You can only view requests for your own household' });
      return;
    }

    const requests = await prisma.joinRequest.findMany({
      where: { householdId, status: 'pending' },
      include: {
        user: {
          select: { id: true, name: true, phone: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const result = (requests as unknown as JoinRequestWithUser[]).map((r) => ({
      id: r.id,
      userId: r.user.id,
      name: r.user.name,
      phone: r.user.phone,
      email: maskEmail(r.user.email),
      requestedRole: r.requestedRole,
      createdAt: r.createdAt,
    }));

    res.json(result);
  } catch {
    res.status(500).json({ error: 'Failed to get join requests' });
  }
});

// POST /api/join-requests/:id/approve — approve a join request
router.post('/join-requests/:id/approve', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { role } = req.body;
    if (!role || !['member', 'coadmin', 'elder_viewer'].includes(role)) {
      res.status(400).json({ error: 'Valid role required: member, coadmin, or elder_viewer' });
      return;
    }

    const admin = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!admin || (admin.role !== 'owner' && admin.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can approve requests' });
      return;
    }

    const requestId = req.params.id as string;

    const joinRequest = await prisma.joinRequest.findUnique({
      where: { id: requestId },
      include: { user: true, household: true },
    });

    if (!joinRequest || joinRequest.status !== 'pending') {
      res.status(409).json({ error: 'Request no longer exists' });
      return;
    }

    const jr = joinRequest as unknown as JoinRequestWithUser & { household: { id: string; name: string } };

    // Co-admin cannot assign co-admin role
    if (role === 'coadmin' && admin.role !== 'owner') {
      res.status(403).json({ error: 'Only the owner can assign co-admin' });
      return;
    }

    // Atomically approve the join request (prevents double-approve races)
    const updated = await prisma.joinRequest.updateMany({
      where: { id: requestId, status: 'pending' },
      data: { status: 'approved' },
    });

    if (updated.count === 0) {
      res.status(409).json({ error: 'Request no longer exists' });
      return;
    }

    await prisma.user.update({
      where: { id: jr.userId },
      data: { status: 'active', role },
    });

    // Notify the approved member
    await createNotification({
      type: 'join_request_approved',
      title: 'Welcome to the family!',
      body: `You have been approved as a ${role.replace('_', ' ')} by ${admin.fullName || admin.name || 'the owner'}.`,
      householdId: jr.householdId,
      userId: jr.userId,
      createdById: req.userId,
    });

    // Log activity
    await logActivity({
      householdId: jr.householdId,
      actorId: req.userId!,
      actorName: admin.fullName || admin.name || 'Unknown',
      actionType: 'member_approved',
      targetId: jr.userId,
      targetName: jr.user.name || jr.user.phone,
    });

    res.json({ message: 'Join request approved' });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({ error: err.message || 'Failed to approve request' });
  }
});

// POST /api/join-requests/:id/reject — reject a join request
router.post('/join-requests/:id/reject', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!admin || (admin.role !== 'owner' && admin.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can reject requests' });
      return;
    }

    const requestId = req.params.id as string;

    const joinRequest = await prisma.joinRequest.findUnique({
      where: { id: requestId },
      include: { user: true, household: true },
    });

    if (!joinRequest || joinRequest.status !== 'pending') {
      res.status(409).json({ error: 'Request no longer exists' });
      return;
    }

    const jr = joinRequest as unknown as JoinRequestWithUser & { household: { id: string; name: string } };

    // Atomically reject the join request
    const updated = await prisma.joinRequest.updateMany({
      where: { id: requestId, status: 'pending' },
      data: { status: 'rejected' },
    });

    if (updated.count === 0) {
      res.status(409).json({ error: 'Request no longer exists' });
      return;
    }

    await prisma.user.update({
      where: { id: jr.userId },
      data: { status: 'rejected' },
    });

    // Notify the rejected user
    await createNotification({
      type: 'join_request_rejected',
      title: 'Join request declined',
      body: `Your request to join was declined by ${admin.fullName || admin.name || 'the owner'}.`,
      householdId: jr.householdId,
      userId: jr.userId,
      createdById: req.userId,
    });

    // Log activity
    await logActivity({
      householdId: jr.householdId,
      actorId: req.userId!,
      actorName: admin.fullName || admin.name || 'Unknown',
      actionType: 'member_rejected',
      targetId: jr.userId,
      targetName: jr.user.name || jr.user.phone,
    });

    res.json({ message: 'Join request rejected' });
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({ error: err.message || 'Failed to reject request' });
  }
});

export default router;
