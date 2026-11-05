import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { notifyAllHouseholdMembers } from '../services/notifications';
import { logActivity } from '../services/activityLog';

const router = Router();

router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const [announcements, memberCount, readCounts] = await Promise.all([
      prisma.announcement.findMany({
        where: { householdId: user.householdId },
        include: {
          author: { select: { id: true, name: true, avatar: true } },
          readReceipts: { where: { userId: req.userId! }, select: { userId: true, readAt: true } },
        },
        orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.user.count({ where: { householdId: user.householdId } }),
      prisma.announcementReadReceipt.groupBy({
        by: ['announcementId'],
        where: { announcement: { householdId: user.householdId } },
        _count: { userId: true },
      }),
    ]);

    const countMap = new Map(readCounts.map(r => [r.announcementId, r._count.userId]));

    const result = announcements.map(a => ({
      ...a,
      hasCurrentUserRead: a.readReceipts.length > 0,
      readReceipts: undefined,
      totalMemberCount: memberCount,
      readReceiptCount: countMap.get(a.id) || 0,
    }));

    res.json(result);
  } catch (err) { res.status(500).json({ error: 'Failed to fetch announcements' }); }
});

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    if (user.role === 'restricted_member' || user.role === 'elder_viewer') {
      res.status(403).json({ error: 'Not authorized to post announcements' }); return;
    }

    const { content, pinned } = req.body;
    const announcement = await prisma.announcement.create({
      data: { content, pinned: pinned || false, householdId: user.householdId, authorId: req.userId! },
      include: { author: { select: { id: true, name: true, avatar: true } } },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'announcement_added', targetId: announcement.id, targetName: announcement.content.substring(0, 50) });
    // Notify all household members
    prisma.announcementReadReceipt.create({
      data: { announcementId: announcement.id, userId: req.userId! },
    });
    notifyAllHouseholdMembers(
      user.householdId, 'announcement',
      'New Announcement', `${user.name || 'Someone'}: ${content.substring(0, 100)}`,
      { announcementId: announcement.id }, req.userId,
    );

    res.json(announcement);
  } catch (err) { res.status(500).json({ error: 'Failed to create announcement' }); }
});

router.put('/:id/pin', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const current = await prisma.announcement.findUnique({ where: { id: req.params.id as string } });
    if (!current) { res.status(404).json({ error: 'Announcement not found' }); return; }
    const announcement = await prisma.announcement.update({
      where: { id: req.params.id as string },
      data: { pinned: !current.pinned },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: announcement.pinned ? 'announcement_pinned' : 'announcement_unpinned', targetId: announcement.id, targetName: announcement.content.substring(0, 50) });
    res.json(announcement);
  } catch (err) { res.status(500).json({ error: 'Failed to toggle pin' }); }
});

router.put('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const announcement = await prisma.announcement.findUnique({ where: { id: req.params.id as string } });
    if (!announcement) { res.status(404).json({ error: 'Announcement not found' }); return; }
    if (announcement.authorId !== req.userId && user.role !== 'owner' && user.role !== 'coadmin') {
      res.status(403).json({ error: 'Not authorized to edit this announcement' }); return;
    }
    const { content } = req.body;
    if (!content || !content.trim()) { res.status(400).json({ error: 'Content is required' }); return; }
    const updated = await prisma.announcement.update({
      where: { id: req.params.id as string },
      data: { content: content.trim() },
      include: { author: { select: { id: true, name: true, avatar: true } } },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'announcement_edited', targetId: updated.id, targetName: updated.content.substring(0, 50) });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: 'Failed to edit announcement' }); }
});

router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const announcement = await prisma.announcement.findUnique({
      where: { id: req.params.id as string },
      include: { author: { select: { id: true, name: true, avatar: true } } },
    });
    if (!announcement) { res.status(404).json({ error: 'Announcement not found' }); return; }
    if (announcement.householdId !== user.householdId) { res.status(403).json({ error: 'Not authorized' }); return; }

    const [readReceipts, totalMembers] = await Promise.all([
      prisma.announcementReadReceipt.findMany({
        where: { announcementId: announcement.id },
        include: { user: { select: { id: true, name: true, fullName: true, avatar: true } } },
        orderBy: { readAt: 'desc' },
      }),
      prisma.user.count({ where: { householdId: announcement.householdId } }),
    ]);

    res.json({
      ...announcement,
      viewedBy: readReceipts.map(r => ({
        userId: r.userId,
        name: r.user.fullName || r.user.name,
        avatar: r.user.avatar,
        readAt: r.readAt,
      })),
      viewedCount: readReceipts.length,
      totalMembers,
      hasCurrentUserRead: readReceipts.some(r => r.userId === req.userId),
    });
  } catch (err) { res.status(500).json({ error: 'Failed to fetch announcement' }); }
});

router.post('/:id/viewed', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.json({ message: 'ok' }); return; }
    const announcement = await prisma.announcement.findUnique({ where: { id: req.params.id as string } });
    if (!announcement) { res.json({ message: 'ok' }); return; }

    // Use new AnnouncementReadReceipt model - keep original readAt if exists
    const existing = await prisma.announcementReadReceipt.findUnique({
      where: { announcementId_userId: { announcementId: announcement.id, userId: req.userId! } },
    });
    if (!existing) {
      await prisma.announcementReadReceipt.create({
        data: { announcementId: announcement.id, userId: req.userId! },
      });
    }

    // Also maintain legacy viewedBy field for backward compat
    const viewedBy = JSON.parse(announcement.viewedBy || '[]');
    const alreadyViewed = viewedBy.some((v: any) => v.userId === req.userId);
    if (!alreadyViewed) {
      viewedBy.push({ userId: req.userId, name: user.fullName || user.name, viewedAt: new Date().toISOString() });
      prisma.announcement.update({ where: { id: req.params.id as string }, data: { viewedBy: JSON.stringify(viewedBy) } });
    }

    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'announcement_viewed', targetId: announcement.id, targetName: announcement.content.substring(0, 50) });
    res.json({ message: 'ok' });
  } catch (err) { res.status(500).json({ error: 'Failed to mark viewed' }); }
});

router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const announcement = await prisma.announcement.findUnique({ where: { id: req.params.id as string } });
    if (!announcement) { res.status(404).json({ error: 'Announcement not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = announcement.authorId === req.userId;

    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to delete this announcement' }); return;
    }

    await prisma.announcement.delete({ where: { id: req.params.id as string } });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'announcement_deleted', targetId: announcement.id, targetName: announcement.content.substring(0, 50) });
    res.json({ message: 'Announcement deleted' });
  } catch (err) { res.status(500).json({ error: 'Failed to delete announcement' }); }
});

// Get read receipts for a specific announcement
router.get('/:id/read-receipts', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const announcement = await prisma.announcement.findUnique({ where: { id: req.params.id as string } });
    if (!announcement) { res.status(404).json({ error: 'Announcement not found' }); return; }

    const [readReceipts, memberCount] = await Promise.all([
      prisma.announcementReadReceipt.findMany({
        where: { announcementId: announcement.id },
        include: { user: { select: { id: true, name: true, fullName: true, avatar: true } } },
        orderBy: { readAt: 'desc' },
      }),
      prisma.user.count({ where: { householdId: announcement.householdId } }),
    ]);

    res.json({
      readReceipts: readReceipts.map(r => ({
        userId: r.userId,
        name: r.user.fullName || r.user.name,
        avatar: r.user.avatar,
        readAt: r.readAt,
      })),
      readCount: readReceipts.length,
      totalMemberCount: memberCount,
    });
  } catch (err) { res.status(500).json({ error: 'Failed to fetch read receipts' }); }
});

// POST /api/announcements/:id/read — upserts a read receipt without overwriting readAt
router.post('/:id/read', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.json({ message: 'ok' }); return; }
    const announcement = await prisma.announcement.findUnique({ where: { id: req.params.id as string } });
    if (!announcement) { res.json({ message: 'ok' }); return; }

    // Only create if not already exists — never overwrite readAt
    const existing = await prisma.announcementReadReceipt.findUnique({
      where: { announcementId_userId: { announcementId: announcement.id, userId: req.userId! } },
    });
    if (!existing) {
      await prisma.announcementReadReceipt.create({
        data: { announcementId: announcement.id, userId: req.userId! },
      });
    }

    res.json({ message: 'ok' });
  } catch (err) { res.status(500).json({ error: 'Failed to mark read' }); }
});

export default router;
