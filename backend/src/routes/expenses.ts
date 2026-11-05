import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { notifyAllHouseholdMembers } from '../services/notifications';
import { logActivity } from '../services/activityLog';
import { computeNextDate } from '../services/recurrence';
import { getDownloadUrl, deleteFile } from '../lib/storage';

const router = Router();

// Get all expenses for household
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const { month, year } = req.query;
    const dateFilter: any = {};
    if (month && year) {
      const m = parseInt(month as string);
      const y = parseInt(year as string);
      dateFilter.gte = new Date(y, m - 1, 1);
      dateFilter.lt = new Date(y, m, 1);
    }

    const expenses = await prisma.expense.findMany({
      where: { householdId: user.householdId, ...(month ? { date: dateFilter } : {}) },
      include: { paidBy: { select: { id: true, name: true, avatar: true } }, shares: { include: { user: { select: { id: true, name: true, avatar: true } } } } },
      orderBy: { date: 'desc' },
    });

    const expensesWithUrls = await Promise.all(expenses.map(async (expense) => {
      let photoUrl: string | null = null;
      if (expense.fileKey) {
        try { photoUrl = await getDownloadUrl(expense.fileKey); } catch {}
      }
      return { ...expense, photoUrl };
    }));
    res.json(expensesWithUrls);
  } catch (err) { res.status(500).json({ error: 'Failed to fetch expenses' }); }
});

// Get settlement summary
router.get('/settlements', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const expenses = await prisma.expense.findMany({
      where: { householdId: user.householdId, settled: false },
      include: { shares: true, paidBy: true },
    });

    // Simplified debt settlement algorithm
    const balances: Record<string, number> = {};
    const members = await prisma.user.findMany({ where: { householdId: user.householdId }, select: { id: true, name: true } });
    members.forEach(m => { balances[m.id] = 0; });

    for (const expense of expenses) {
      balances[expense.paidById] += expense.amount;
      if (expense.splitType === 'single' && expense.shares.length > 0) {
        expense.shares.forEach(s => { balances[s.userId] -= s.amount; });
      } else if (expense.splitType === 'equal') {
        const shareAmount = expense.amount / members.length;
        members.forEach(m => { balances[m.id] -= shareAmount; });
      } else if (expense.shares.length > 0) {
        expense.shares.forEach(s => { balances[s.userId] -= s.amount; });
      }
    }

    // Minimize transactions
    const debtors = Object.entries(balances).filter(([_, v]) => v < 0).map(([k, v]) => ({ id: k, amount: -v }));
    const creditors = Object.entries(balances).filter(([_, v]) => v > 0).map(([k, v]) => ({ id: k, amount: v }));
    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const transactions: { from: string; to: string; amount: number }[] = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const min = Math.min(debtors[i].amount, creditors[j].amount);
      transactions.push({ from: debtors[i].id, to: creditors[j].id, amount: Math.round(min * 100) / 100 });
      debtors[i].amount -= min;
      creditors[j].amount -= min;
      if (debtors[i].amount < 0.01) i++;
      if (creditors[j].amount < 0.01) j++;
    }

    const memberMap = Object.fromEntries(members.map(m => [m.id, m.name]));
    res.json({ balances, transactions: transactions.map(t => ({ ...t, fromName: memberMap[t.from], toName: memberMap[t.to] })) });
  } catch (err) { res.status(500).json({ error: 'Failed to calculate settlements' }); }
});

// Get monthly summary
router.get('/summary', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const { month, year } = req.query;
    const m = parseInt(month as string) || (new Date().getMonth() + 1);
    const y = parseInt(year as string) || new Date().getFullYear();

    const expenses = await prisma.expense.findMany({
      where: {
        householdId: user.householdId,
        date: { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) },
      },
    });

    const total = expenses.reduce((sum, e) => sum + e.amount, 0);
    const byCategory: Record<string, number> = {};
    expenses.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + e.amount; });

    res.json({ total, month: m, year: y, byCategory, expenses });
  } catch (err) { res.status(500).json({ error: 'Failed to get summary' }); }
});

// Get single expense with fresh presigned URL
router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const expense = await prisma.expense.findUnique({
      where: { id: req.params.id as string },
      include: { paidBy: { select: { id: true, name: true, avatar: true } }, shares: { include: { user: { select: { id: true, name: true, avatar: true } } } } },
    });
    if (!expense) { res.status(404).json({ error: 'Expense not found' }); return; }
    let photoUrl: string | null = null;
    if (expense.fileKey) {
      try { photoUrl = await getDownloadUrl(expense.fileKey); } catch {}
    }
    res.json({ ...expense, photoUrl });
  } catch (err) { res.status(500).json({ error: 'Failed to fetch expense' }); }
});

// Add expense
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    if (user.role === 'restricted_member' || user.role === 'elder_viewer') {
      res.status(403).json({ error: 'Not authorized to add expenses' }); return;
    }

    const { amount, description, category, splitType, shares, recurrence, fileKey } = req.body;
    const expense = await prisma.expense.create({
      data: {
        amount, description, category, splitType,
        recurrence: recurrence || 'none',
        fileKey: fileKey || null,
        paidById: req.userId!,
        householdId: user.householdId,
        shares: { create: shares || [] },
      },
      include: { shares: true, paidBy: { select: { id: true, name: true, avatar: true } } },
    });

    // Set nextDueDate for recurring expenses
    if (recurrence && recurrence !== 'none') {
      const nextDate = computeNextDate(new Date(expense.date), recurrence);
      if (nextDate) {
        await prisma.expense.update({ where: { id: expense.id }, data: { nextDueDate: nextDate } });
      }
    }

    // Log activity
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'expense_added', targetId: expense.id, targetName: description || category });

    // Notify household members
    notifyAllHouseholdMembers(
      user.householdId, 'expense_added',
      'New Expense', `${user.name || 'Someone'} added $${amount.toFixed(2)} for ${description || category}`,
      { expenseId: expense.id, amount, category }, req.userId,
    );

    res.json(expense);
  } catch (err) { res.status(500).json({ error: 'Failed to create expense' }); }
});

// Settle expense
router.post('/:id/settle', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const expense = await prisma.expense.update({
      where: { id: req.params.id as string },
      data: { settled: true },
    });
    res.json(expense);
  } catch (err) { res.status(500).json({ error: 'Failed to settle expense' }); }
});

// Update an expense
router.put('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const expense = await prisma.expense.findUnique({ where: { id: req.params.id as string } });
    if (!expense) { res.status(404).json({ error: 'Expense not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = expense.paidById === req.userId;
    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to edit this expense' }); return;
    }

    const { amount, description, category, splitType, shares, recurrence, fileKey } = req.body;
    const updateData: any = {};
    if (amount !== undefined) updateData.amount = amount;
    if (description !== undefined) updateData.description = description;
    if (category !== undefined) updateData.category = category;
    if (splitType !== undefined) updateData.splitType = splitType;
    if (recurrence !== undefined) updateData.recurrence = recurrence;
    if (fileKey !== undefined) updateData.fileKey = fileKey;

    // Handle shares update for custom split
    if (shares !== undefined) {
      await prisma.expenseShare.deleteMany({ where: { expenseId: expense.id } });
      if (shares.length > 0) {
        await prisma.expenseShare.createMany({
          data: shares.map((s: any) => ({ expenseId: expense.id, userId: s.userId, amount: s.amount })),
        });
      }
    }

    const updated = await prisma.expense.update({
      where: { id: req.params.id as string },
      data: updateData,
      include: { shares: true, paidBy: { select: { id: true, name: true, avatar: true } } },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'expense_updated', targetId: updated.id, targetName: description || category });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: 'Failed to update expense' }); }
});

// Delete an expense
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const expense = await prisma.expense.findUnique({ where: { id: req.params.id as string } });
    if (!expense) { res.status(404).json({ error: 'Expense not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = expense.paidById === req.userId;
    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to delete this expense' }); return;
    }

    if (expense.fileKey) {
      try { await deleteFile(expense.fileKey); } catch {}
    }

    await prisma.expenseShare.deleteMany({ where: { expenseId: expense.id } });
    await prisma.expense.delete({ where: { id: req.params.id as string } });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'expense_deleted', targetId: expense.id, targetName: expense.description || expense.category });
    res.json({ message: 'Expense deleted' });
  } catch (err) { res.status(500).json({ error: 'Failed to delete expense' }); }
});

// Skip a single occurrence of a recurring expense
router.post('/:id/skip-occurrence', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const expense = await prisma.expense.findUnique({ where: { id: req.params.id as string } });
    if (!expense) { res.status(404).json({ error: 'Expense not found' }); return; }
    if (!expense.recurrence || expense.recurrence === 'none') { res.status(400).json({ error: 'Expense is not recurring' }); return; }
    const skipDate = expense.nextDueDate || expense.date;
    await prisma.recurrenceException.create({
      data: { parentType: 'expense', parentId: expense.id, skippedDate: skipDate },
    });
    res.json({ message: 'Occurrence skipped' });
  } catch (err) { res.status(500).json({ error: 'Failed to skip occurrence' }); }
});

// Stop recurrence on an expense
router.post('/:id/stop-recurrence', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const expense = await prisma.expense.findUnique({ where: { id: req.params.id as string } });
    if (!expense) { res.status(404).json({ error: 'Expense not found' }); return; }
    await prisma.expense.update({ where: { id: req.params.id as string }, data: { recurrence: 'none', nextDueDate: null } });
    res.json({ message: 'Recurrence stopped' });
  } catch (err) { res.status(500).json({ error: 'Failed to stop recurrence' }); }
});

export default router;
