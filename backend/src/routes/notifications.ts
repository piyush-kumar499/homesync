import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// Get all notifications for current user
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(401).json({ error: 'User not found' }); return; }

    const notifications = await prisma.notification.findMany({
      where: { userId: req.userId!, dismissed: false },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(notifications);
  } catch { res.status(500).json({ error: 'Failed to fetch notifications' }); }
});

// Get unread count
router.get('/unread-count', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(401).json({ error: 'User not found' }); return; }

    const count = await prisma.notification.count({
      where: { userId: req.userId, read: false, dismissed: false },
    });
    res.json({ count });
  } catch { res.status(500).json({ error: 'Failed to get count' }); }
});

// Mark single notification as read
router.put('/:id/read', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = req.params.id as string;
    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification) { res.status(404).json({ error: 'Notification not found' }); return; }
    if (notification.userId !== req.userId) { res.status(403).json({ error: 'Not your notification' }); return; }

    await prisma.notification.update({ where: { id }, data: { read: true } });
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed to mark as read' }); }
});

// Mark all as read
router.put('/read-all', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.userId, read: false },
      data: { read: true },
    });
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed to mark all as read' }); }
});

// Dismiss notification (hide from list)
router.put('/:id/dismiss', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = req.params.id as string;
    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification) { res.status(404).json({ error: 'Notification not found' }); return; }
    if (notification.userId !== req.userId) { res.status(403).json({ error: 'Not your notification' }); return; }

    await prisma.notification.update({ where: { id }, data: { dismissed: true } });
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed to dismiss notification' }); }
});

export default router;
