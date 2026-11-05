import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { createNotification, notifyAllHouseholdMembers } from '../services/notifications';
import { logActivity } from '../services/activityLog';
import { computeNextDate } from '../services/recurrence';

const router = Router();

router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const tasks = await prisma.task.findMany({
      where: { householdId: user.householdId },
      include: {
        assignee: { select: { id: true, name: true, avatar: true } },
        createdBy: { select: { id: true, name: true } },
        completions: { include: { user: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(tasks);
  } catch (err) { res.status(500).json({ error: 'Failed to fetch tasks' }); }
});

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    if (user.role === 'restricted_member' || user.role === 'elder_viewer') {
      res.status(403).json({ error: 'Not authorized to create tasks' }); return;
    }

    const { title, description, dueDate, recurrence, assigneeId, rotation } = req.body;
    const task = await prisma.task.create({
      data: {
        title, description, dueDate: dueDate ? new Date(dueDate) : null,
        recurrence, assigneeId, rotation: rotation ? JSON.stringify(rotation) : null,
        householdId: user.householdId,
        createdById: req.userId!,
      },
    });

    // Set nextDueDate for recurring tasks
    if (recurrence && recurrence !== 'none') {
      const base = dueDate ? new Date(dueDate) : new Date();
      const nextDate = computeNextDate(base, recurrence);
      if (nextDate) {
        await prisma.task.update({ where: { id: task.id }, data: { nextDueDate: nextDate } });
      }
    }

    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'task_added', targetId: task.id, targetName: task.title });
    // Notify assignee if assigned
    if (assigneeId && assigneeId !== req.userId) {
      createNotification({
        type: 'task_assigned', title: 'Task Assigned', body: `${user.name || 'Someone'} assigned "${title}" to you`,
        data: { taskId: task.id }, householdId: user.householdId, userId: assigneeId, createdById: req.userId,
      });
    }

    res.json(task);
  } catch (err) { res.status(500).json({ error: 'Failed to create task' }); }
});

router.post('/:id/complete', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const task = await prisma.task.findUnique({ where: { id: req.params.id as string } });
    if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
    await prisma.taskCompletion.create({
      data: { taskId: req.params.id as string, userId: req.userId! },
    });

    const completions = await prisma.taskCompletion.count({ where: { taskId: req.params.id as string } });
    if (completions >= 1) {
      // For recurring tasks, advance nextDueDate and keep the template active
      if (task.recurrence && task.recurrence !== 'none' && task.nextDueDate) {
        const nextDate = computeNextDate(task.nextDueDate, task.recurrence);
        await prisma.task.update({
          where: { id: req.params.id as string },
          data: { completed: false, nextDueDate: nextDate },
        });
      } else {
        await prisma.task.update({ where: { id: req.params.id as string }, data: { completed: true } });
      }
    }

    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'task_completed', targetId: task.id, targetName: task.title });
    res.json({ message: 'Task marked complete' });
  } catch (err) { res.status(500).json({ error: 'Failed to complete task' }); }
});

router.post('/:id/uncomplete', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const task = await prisma.task.findUnique({ where: { id: req.params.id as string } });
    if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
    const latestCompletion = await prisma.taskCompletion.findFirst({
      where: { taskId: req.params.id as string },
      orderBy: { createdAt: 'desc' },
    });
    if (latestCompletion) {
      await prisma.taskCompletion.delete({ where: { id: latestCompletion.id } });
    }

    const remaining = await prisma.taskCompletion.count({ where: { taskId: req.params.id as string } });
    await prisma.task.update({ where: { id: req.params.id as string }, data: { completed: remaining > 0 } });

    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'task_uncompleted', targetId: task.id, targetName: task.title });
    res.json({ message: 'Task completion reverted' });
  } catch (err) { res.status(500).json({ error: 'Failed to uncomplete task' }); }
});

// Update a task
router.put('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const task = await prisma.task.findUnique({ where: { id: req.params.id as string } });
    if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = task.createdById === req.userId;
    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to edit this task' }); return;
    }

    const { title, description, dueDate, recurrence, assigneeId, rotation } = req.body;
    const updateData: any = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (dueDate !== undefined) updateData.dueDate = dueDate ? new Date(dueDate) : null;
    if (recurrence !== undefined) updateData.recurrence = recurrence;
    if (assigneeId !== undefined) updateData.assigneeId = assigneeId || null;
    if (rotation !== undefined) updateData.rotation = rotation ? JSON.stringify(rotation) : null;

    const updated = await prisma.task.update({ where: { id: req.params.id as string }, data: updateData });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'task_updated', targetId: updated.id, targetName: updated.title });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: 'Failed to update task' }); }
});

// Skip a single occurrence of a recurring task
router.post('/:id/skip-occurrence', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const task = await prisma.task.findUnique({ where: { id: req.params.id as string } });
    if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
    if (!task.recurrence || task.recurrence === 'none') { res.status(400).json({ error: 'Task is not recurring' }); return; }
    const skipDate = task.nextDueDate || task.dueDate || task.createdAt;
    await prisma.recurrenceException.create({
      data: { parentType: 'task', parentId: task.id, skippedDate: skipDate },
    });
    res.json({ message: 'Occurrence skipped' });
  } catch (err) { res.status(500).json({ error: 'Failed to skip occurrence' }); }
});

// Stop recurrence (set to none)
router.post('/:id/stop-recurrence', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const task = await prisma.task.findUnique({ where: { id: req.params.id as string } });
    if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
    await prisma.task.update({ where: { id: req.params.id as string }, data: { recurrence: 'none', nextDueDate: null } });
    res.json({ message: 'Recurrence stopped' });
  } catch (err) { res.status(500).json({ error: 'Failed to stop recurrence' }); }
});

router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const task = await prisma.task.findUnique({ where: { id: req.params.id as string } });
    if (!task) { res.status(404).json({ error: 'Task not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = task.createdById === req.userId;

    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to delete this task' }); return;
    }

    await prisma.task.delete({ where: { id: req.params.id as string } });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'task_deleted', targetId: task.id, targetName: task.title });
    res.json({ message: 'Task deleted' });
  } catch (err) { res.status(500).json({ error: 'Failed to delete task' }); }
});

export default router;
