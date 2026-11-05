import prisma from '../lib/prisma';

export async function logActivity(params: {
  householdId: string | null;
  actorId: string;
  actorName: string;
  actionType: string;
  targetId?: string | null;
  targetName?: string | null;
}) {
  try {
    if (!params.householdId) return;
    await prisma.activityLog.create({
      data: {
        householdId: params.householdId,
        actorId: params.actorId,
        actorName: params.actorName,
        actionType: params.actionType,
        targetId: params.targetId || null,
        targetName: params.targetName || null,
      },
    });
  } catch (err) {
    console.error('Failed to log activity:', err);
  }
}
