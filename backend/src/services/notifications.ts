import prisma from '../lib/prisma';

interface CreateNotificationParams {
  type: string;
  title: string;
  body: string;
  data?: Record<string, any>;
  householdId: string;
  userId: string;
  createdById?: string | null;
  userRole?: string;
  userAgeGroup?: string;
}

// Notification types that are security-critical and bypass all preferences/quiet hours
const SECURITY_NOTIFICATION_TYPES = [
  'ownership_transfer_vote',
  'ownership_transfer_revote',
  'ownership_transfer_tied',
  'ownership_transferred',
  'ownership_transfer_rejected',
  'ownership_transfer_cancelled',
  'pin_reset',
  'role_change',
];

// Map notification type to preference category
function getCategoryForType(type: string): string | null {
  if (type.startsWith('bill') || type === 'bill_due') return 'billReminders';
  if (type.startsWith('task') || type === 'task_assigned') return 'taskReminders';
  if (type.startsWith('medicine') || type === 'medicine_reminder') return 'medicineReminders';
  if (type.startsWith('announcement')) return 'announcements';
  if (type.startsWith('calendar') || type === 'calendar_event') return 'calendarEvents';
  return null;
}

function isInQuietHours(quietHoursStart: string | null, quietHoursEnd: string | null): boolean {
  if (!quietHoursStart || !quietHoursEnd) return false;
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [startH, startM] = quietHoursStart.split(':').map(Number);
  const [endH, endM] = quietHoursEnd.split(':').map(Number);
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  } else {
    // Wraps around midnight (e.g. 22:00 - 07:00)
    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }
}

async function shouldSuppressNotification(
  userId: string,
  type: string,
  userRole?: string,
  userAgeGroup?: string,
): Promise<boolean> {
  if (SECURITY_NOTIFICATION_TYPES.includes(type)) return false;

  const user = userRole
    ? { role: userRole, ageGroup: userAgeGroup || 'adult' }
    : await prisma.user.findUnique({ where: { id: userId }, select: { role: true, ageGroup: true } });

  if (!user) return true;

  const prefs = await prisma.notificationPreference.findUnique({ where: { userId } });
  if (!prefs) return false; // no preferences set → always send

  const category = getCategoryForType(type);

  // Check category preference
  if (category && prefs[category as keyof typeof prefs] === false) {
    return true; // suppressed by preference
  }

  // Check quiet hours
  // SAFETY: medicine reminders for elder users must never be suppressed by
  // quiet hours or notification preferences — do not change this check.
  if (prefs.quietHoursEnabled && isInQuietHours(prefs.quietHoursStart, prefs.quietHoursEnd)) {
    const isElder = user.ageGroup === 'elder' || user.role === 'elder_viewer';
    if (type === 'medicine_reminder' && isElder) {
      return false; // always send to elders regardless of quiet hours
    }
    return true; // suppressed by quiet hours
  }

  return false;
}

export async function createNotification(params: CreateNotificationParams) {
  const suppressed = await shouldSuppressNotification(params.userId, params.type, params.userRole, params.userAgeGroup);
  if (suppressed) return null;

  return prisma.notification.create({
    data: {
      type: params.type,
      title: params.title,
      body: params.body,
      data: params.data ? JSON.stringify(params.data) : null,
      householdId: params.householdId,
      userId: params.userId,
      createdById: params.createdById || null,
    },
  });
}

export async function notifyAllHouseholdMembers(
  householdId: string,
  type: string,
  title: string,
  body: string,
  data?: Record<string, any>,
  excludeUserId?: string,
) {
  const members = await prisma.user.findMany({
    where: { householdId, id: excludeUserId ? { not: excludeUserId } : undefined },
  });

  const results = await Promise.all(
    members.map((m: { id: string; role: string; ageGroup: string }) =>
      createNotification({ type, title, body, data, householdId, userId: m.id, createdById: excludeUserId, userRole: m.role, userAgeGroup: m.ageGroup })
    )
  );

  return results.filter(Boolean);
}
