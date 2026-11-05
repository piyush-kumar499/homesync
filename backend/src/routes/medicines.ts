import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { logActivity } from '../services/activityLog';
import { getDownloadUrl, deleteFile } from '../lib/storage';

const router = Router();

router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const medicines = await prisma.medicine.findMany({
      where: { householdId: user.householdId, active: true },
      include: {
        patient: { select: { id: true, name: true, ageGroup: true } },
        createdBy: { select: { id: true, name: true } },
        logs: { orderBy: { takenAt: 'desc' }, take: 10 },
      },
    });

    const medicinesWithUrls = await Promise.all(medicines.map(async (med) => {
      let photoUrl: string | null = null;
      if (med.fileKey) {
        try { photoUrl = await getDownloadUrl(med.fileKey); } catch {}
      }
      return { ...med, photoUrl };
    }));
    res.json(medicinesWithUrls);
  } catch (err) { res.status(500).json({ error: 'Failed to fetch medicines' }); }
});

// Get single medicine with fresh presigned URL
router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const medicine = await prisma.medicine.findUnique({
      where: { id: req.params.id as string },
      include: {
        patient: { select: { id: true, name: true, ageGroup: true } },
        createdBy: { select: { id: true, name: true } },
        logs: { orderBy: { takenAt: 'desc' }, take: 10 },
      },
    });
    if (!medicine) { res.status(404).json({ error: 'Medicine not found' }); return; }
    let photoUrl: string | null = null;
    if (medicine.fileKey) {
      try { photoUrl = await getDownloadUrl(medicine.fileKey); } catch {}
    }
    res.json({ ...medicine, photoUrl });
  } catch (err) { res.status(500).json({ error: 'Failed to fetch medicine' }); }
});

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    if (user.role === 'restricted_member' || user.role === 'elder_viewer') {
      res.status(403).json({ error: 'Not authorized to add medicines' }); return;
    }

    const { name, dosage, timesPerDay, scheduledTimes, fileKey, patientId } = req.body;
    const medicine = await prisma.medicine.create({
      data: {
        name, dosage, timesPerDay, scheduledTimes: JSON.stringify(scheduledTimes || []),
        fileKey, patientId,
        householdId: user.householdId,
        createdById: req.userId!,
      },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'medicine_added', targetId: medicine.id, targetName: medicine.name });
    res.json(medicine);
  } catch (err) { res.status(500).json({ error: 'Failed to create medicine' }); }
});

// Update a medicine
router.put('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const medicine = await prisma.medicine.findUnique({ where: { id: req.params.id as string } });
    if (!medicine) { res.status(404).json({ error: 'Medicine not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = medicine.createdById === req.userId;
    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to edit this medicine' }); return;
    }

    const { name, dosage, timesPerDay, scheduledTimes, patientId, fileKey } = req.body;
    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (dosage !== undefined) updateData.dosage = dosage;
    if (timesPerDay !== undefined) updateData.timesPerDay = timesPerDay;
    if (scheduledTimes !== undefined) updateData.scheduledTimes = JSON.stringify(scheduledTimes);
    if (patientId !== undefined) updateData.patientId = patientId;
    if (fileKey !== undefined) updateData.fileKey = fileKey;

    const updated = await prisma.medicine.update({ where: { id: req.params.id as string }, data: updateData });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'medicine_updated', targetId: updated.id, targetName: updated.name });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: 'Failed to update medicine' }); }
});

router.post('/:id/log', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const medicine = await prisma.medicine.findUnique({ where: { id: req.params.id as string } });
    if (!medicine) { res.status(404).json({ error: 'Medicine not found' }); return; }
    const { scheduledTime } = req.body;
    const log = await prisma.medicineLog.create({
      data: { medicineId: req.params.id as string, userId: req.userId!, scheduledTime },
    });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'dose_logged', targetId: medicine?.id, targetName: medicine?.name || 'medicine' });
    res.json(log);
  } catch (err) { res.status(500).json({ error: 'Failed to log medicine' }); }
});

router.delete('/log/:logId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const log = await prisma.medicineLog.findUnique({ where: { id: req.params.logId as string } });
    if (!log) { res.status(404).json({ error: 'Log not found' }); return; }
    const medicine = await prisma.medicine.findUnique({ where: { id: log.medicineId } });
    await prisma.medicineLog.delete({ where: { id: req.params.logId as string } });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'dose_reverted', targetId: medicine?.id, targetName: medicine?.name || 'medicine' });
    res.json({ message: 'Dose log reverted' });
  } catch (err) { res.status(500).json({ error: 'Failed to revert dose' }); }
});

router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    const medicine = await prisma.medicine.findUnique({ where: { id: req.params.id as string } });
    if (!medicine) { res.status(404).json({ error: 'Medicine not found' }); return; }
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const isOwnerOrCoadmin = user.role === 'owner' || user.role === 'coadmin';
    const isAuthor = medicine.createdById === req.userId;

    if (!isOwnerOrCoadmin && !isAuthor) {
      res.status(403).json({ error: 'Not authorized to delete this medicine' }); return;
    }

    if (medicine.fileKey) {
      try { await deleteFile(medicine.fileKey); } catch {}
    }

    await prisma.medicine.update({ where: { id: req.params.id as string }, data: { active: false } });
    logActivity({ householdId: user.householdId, actorId: req.userId!, actorName: user.name || 'Someone', actionType: 'medicine_deleted', targetId: medicine.id, targetName: medicine.name });
    res.json({ message: 'Medicine removed' });
  } catch (err) { res.status(500).json({ error: 'Failed to remove medicine' }); }
});

export default router;
