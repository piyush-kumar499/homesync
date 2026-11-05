import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { logActivity } from '../services/activityLog';
import { computeNextDate } from '../services/recurrence';
import { getDownloadUrl, deleteFile } from '../lib/storage';

const router = Router();

router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const bills = await prisma.bill.findMany({
      where: { householdId: user.householdId },
      include: { createdBy: { select: { id: true, name: true } }, paidBy: { select: { id: true, name: true } } },
      orderBy: { dueDate: 'asc' },
    });

    const billsWithUrls = await Promise.all(bills.map(async (bill) => {
      let photoUrl: string | null = null;
      if (bill.fileKey) {
        try { photoUrl = await getDownloadUrl(bill.fileKey); } catch {}
      }
      return { ...bill, photoUrl };
    }));
    res.json(billsWithUrls);
  } catch (err) { res.status(500).json({ error: 'Failed to fetch bills' }); }
});

// Get single bill with fresh presigned URL
router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const bill = await prisma.bill.findUnique({
      where: { id: req.params.id as string },
      include: { createdBy: { select: { id: true, name: true } }, paidBy: { select: { id: true, name: true } } },
    });
    if (!bill) { res.status(404).json({ error: 'Bill not found' }); return; }
    let photoUrl: string | null = null;
    if (bill.fileKey) {
      try { photoUrl = await getDownloadUrl(bill.fileKey); } catch {}
    }
    res.json({ ...bill, photoUrl });
  } catch (err) { res.status(500).json({ error: 'Failed to fetch bill' }); }
});

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    if (user.role === 'restricted_member' || user.role === 'elder_viewer') {
      res.status(403).json({ error: 'Not authorized to add bills' }); return;
    }

    const { name, description, amount, category, dueDate, recurrence, fileKey } = req.body;
    const bill = await prisma.bill.create({
      data: {
        name, description, amount, category, dueDate: new Date(dueDate), recurrence, fileKey,
        householdId: user.householdId,
        createdById: req.userId!,
      },
    });

    // Set nextDueDate for recurring bills
    if (recurrence && recurrence !== 'one-time') {
      const nextDate = computeNextDate(new Date(dueDate), recurrence);
      if (nextDate) {
        await prisma.bill.update({ where: { id: bill.id }, data: { nextDueDate: nextDate } });
      }
    }

    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'bill_added', targetId: bill.id, targetName: bill.name });
    res.json(bill);
  } catch (err) { res.status(500).json({ error: 'Failed to create bill' }); }
});

// Update a bill
router.put('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const bill = await prisma.bill.findUnique({ where: { id: req.params.id as string } });
    if (!bill) { res.status(404).json({ error: 'Bill not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = bill.createdById === req.userId;
    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to edit this bill' }); return;
    }

    const { name, description, amount, category, dueDate, recurrence, fileKey } = req.body;
    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (amount !== undefined) updateData.amount = amount;
    if (category !== undefined) updateData.category = category;
    if (dueDate !== undefined) updateData.dueDate = new Date(dueDate);
    if (recurrence !== undefined) updateData.recurrence = recurrence;
    if (fileKey !== undefined) updateData.fileKey = fileKey;

    const updated = await prisma.bill.update({ where: { id: req.params.id as string }, data: updateData });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'bill_updated', targetId: updated.id, targetName: updated.name });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: 'Failed to update bill' }); }
});

// Stop recurrence on a bill
router.post('/:id/stop-recurrence', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const bill = await prisma.bill.findUnique({ where: { id: req.params.id as string } });
    if (!bill) { res.status(404).json({ error: 'Bill not found' }); return; }
    await prisma.bill.update({ where: { id: req.params.id as string }, data: { recurrence: 'one-time', nextDueDate: null } });
    res.json({ message: 'Recurrence stopped' });
  } catch (err) { res.status(500).json({ error: 'Failed to stop recurrence' }); }
});

router.put('/:id/pay', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const bill = await prisma.bill.findUnique({ where: { id: req.params.id as string } });
    if (!bill) { res.status(404).json({ error: 'Bill not found' }); return; }

    // Advance nextDueDate for recurring bills instead of creating a lookahead
    if (bill.recurrence !== 'one-time' && bill.nextDueDate) {
      const nextDate = computeNextDate(bill.nextDueDate, bill.recurrence);
      await prisma.bill.update({
        where: { id: req.params.id as string },
        data: { paid: true, paidAt: new Date(), paidById: req.userId, nextDueDate: nextDate },
      });
    } else {
      await prisma.bill.update({
        where: { id: req.params.id as string },
        data: { paid: true, paidAt: new Date(), paidById: req.userId },
      });
    }
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'bill_paid', targetId: bill.id, targetName: bill.name });

    res.json({ message: 'Bill marked as paid' });
  } catch (err) { res.status(500).json({ error: 'Failed to pay bill' }); }
});

router.put('/:id/unpay', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const bill = await prisma.bill.findUnique({ where: { id: req.params.id as string } });
    if (!bill) { res.status(404).json({ error: 'Bill not found' }); return; }
    await prisma.bill.update({
      where: { id: req.params.id as string },
      data: { paid: false, paidAt: null, paidById: null },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'bill_unpaid', targetId: bill.id, targetName: bill.name });
    res.json({ message: 'Bill payment reverted' });
  } catch (err) { res.status(500).json({ error: 'Failed to unpay bill' }); }
});

// Skip a single occurrence of a recurring bill
router.post('/:id/skip-occurrence', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const bill = await prisma.bill.findUnique({ where: { id: req.params.id as string } });
    if (!bill) { res.status(404).json({ error: 'Bill not found' }); return; }
    if (!bill.recurrence || bill.recurrence === 'one-time') { res.status(400).json({ error: 'Bill is not recurring' }); return; }
    const skipDate = bill.nextDueDate || bill.dueDate;
    await prisma.recurrenceException.create({
      data: { parentType: 'bill', parentId: bill.id, skippedDate: skipDate },
    });
    res.json({ message: 'Occurrence skipped' });
  } catch (err) { res.status(500).json({ error: 'Failed to skip occurrence' }); }
});

router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const bill = await prisma.bill.findUnique({ where: { id: req.params.id as string } });
    if (!bill) { res.status(404).json({ error: 'Bill not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = bill.createdById === req.userId;

    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to delete this bill' }); return;
    }

    if (bill.fileKey) {
      try { await deleteFile(bill.fileKey); } catch {}
    }

    await prisma.bill.delete({ where: { id: req.params.id as string } });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'bill_deleted', targetId: bill.id, targetName: bill.name });
    res.json({ message: 'Bill deleted' });
  } catch (err) { res.status(500).json({ error: 'Failed to delete bill' }); }
});

export default router;
