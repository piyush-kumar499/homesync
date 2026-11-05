import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

async function getOrCreateDefaults(userId: string) {
  let prefs = await prisma.notificationPreference.findUnique({ where: { userId } });
  if (!prefs) {
    prefs = await prisma.notificationPreference.create({
      data: { userId, billReminders: true, taskReminders: true, medicineReminders: true, announcements: true, calendarEvents: true, quietHoursEnabled: false, quietHoursStart: null, quietHoursEnd: null },
    });
  }
  return prefs;
}

router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prefs = await getOrCreateDefaults(req.userId!);
    res.json(prefs);
  } catch { res.status(500).json({ error: 'Failed to fetch preferences' }); }
});

router.put('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await getOrCreateDefaults(req.userId!);
    const { billReminders, taskReminders, medicineReminders, announcements, calendarEvents, quietHoursEnabled, quietHoursStart, quietHoursEnd } = req.body;
    const data: any = {};
    if (billReminders !== undefined) data.billReminders = billReminders;
    if (taskReminders !== undefined) data.taskReminders = taskReminders;
    if (medicineReminders !== undefined) data.medicineReminders = medicineReminders;
    if (announcements !== undefined) data.announcements = announcements;
    if (calendarEvents !== undefined) data.calendarEvents = calendarEvents;
    if (quietHoursEnabled !== undefined) data.quietHoursEnabled = quietHoursEnabled;
    if (quietHoursStart !== undefined) data.quietHoursStart = quietHoursStart;
    if (quietHoursEnd !== undefined) data.quietHoursEnd = quietHoursEnd;
    const prefs = await prisma.notificationPreference.update({ where: { userId: req.userId! }, data });
    res.json(prefs);
  } catch { res.status(500).json({ error: 'Failed to update preferences' }); }
});

export default router;
