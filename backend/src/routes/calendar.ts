import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { logActivity } from '../services/activityLog';

const router = Router();

router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const { month, year } = req.query;
    let dateFilter: any = {};
    if (month && year) {
      const m = parseInt(month as string);
      const y = parseInt(year as string);
      dateFilter = { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) };
    }

    // Parallelize 4 independent queries with per-query error isolation
    const [events, bills, tasks, medicines] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: { householdId: user.householdId, ...(month ? { date: dateFilter } as any : {}) },
        include: { createdBy: { select: { id: true, name: true } } },
        orderBy: { date: 'asc' },
      }).catch((e) => { console.error('Calendar events query failed:', e); return []; }),
      prisma.bill.findMany({
        where: { householdId: user.householdId, ...(month ? { dueDate: dateFilter } as any : {}) },
        select: { id: true, name: true, dueDate: true, amount: true, paid: true, category: true },
      }).catch((e) => { console.error('Calendar bills query failed:', e); return []; }),
      prisma.task.findMany({
        where: { householdId: user.householdId, dueDate: { not: null }, ...(month ? { dueDate: dateFilter } as any : {}) },
        select: { id: true, title: true, dueDate: true, completed: true, assignee: { select: { name: true } } },
      }).catch((e) => { console.error('Calendar tasks query failed:', e); return []; }),
      prisma.medicine.findMany({
        where: { householdId: user.householdId, active: true },
        select: { id: true, name: true, scheduledTimes: true, patient: { select: { name: true } } },
      }).catch((e) => { console.error('Calendar meds query failed:', e); return []; }),
    ]);

    const billEvents = bills.map(b => ({
      id: `bill-${b.id}`,
      title: b.name,
      date: b.dueDate,
      type: 'bill',
      color: '#E74C3C',
      data: { amount: b.amount, paid: b.paid },
    }));

    const taskEvents = tasks.map(t => ({
      id: `task-${t.id}`,
      title: t.title,
      date: t.dueDate!,
      type: 'task',
      color: '#2ECC71',
      data: { completed: t.completed, assignee: t.assignee?.name },
    }));

    const medEvents = medicines.map(m => ({
      id: `med-${m.id}`,
      title: `${m.name} - ${m.patient.name}`,
      date: new Date(),
      type: 'medicine',
      color: '#9B59B6',
      data: {},
    }));

    res.json({ events, billEvents, taskEvents, medEvents });
  } catch (err) { res.status(500).json({ error: 'Failed to fetch calendar' }); }
});

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    if (user.role === 'restricted_member' || user.role === 'elder_viewer') {
      res.status(403).json({ error: 'Not authorized to create events' }); return;
    }

    const { title, description, date, color, type } = req.body;
    const event = await prisma.calendarEvent.create({
      data: {
        title, description, date: new Date(date), color: color || '#4A90D9',
        type: type || 'manual',
        householdId: user.householdId, createdById: req.userId!,
      },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'event_added', targetId: event.id, targetName: event.title });
    res.json(event);
  } catch (err) { res.status(500).json({ error: 'Failed to create event' }); }
});

router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const event = await prisma.calendarEvent.findUnique({ where: { id: req.params.id as string } });
    if (!event) { res.status(404).json({ error: 'Event not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = event.createdById === req.userId;

    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to delete this event' }); return;
    }

    await prisma.calendarEvent.delete({ where: { id: req.params.id as string } });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'event_deleted', targetId: event.id, targetName: event.title });
    res.json({ message: 'Event deleted' });
  } catch (err) { res.status(500).json({ error: 'Failed to delete event' }); }
});

export default router;
