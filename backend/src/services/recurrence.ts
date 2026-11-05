import prisma from '../lib/prisma';

async function hasException(parentType: string, parentId: string, date: Date): Promise<boolean> {
  const dateStr = date.toISOString().split('T')[0];
  const exception = await prisma.recurrenceException.findFirst({
    where: {
      parentType,
      parentId,
      skippedDate: {
        gte: new Date(dateStr + 'T00:00:00.000Z'),
        lt: new Date(dateStr + 'T23:59:59.999Z'),
      },
    },
  });
  return !!exception;
}

export function computeNextDate(currentDate: Date, recurrence: string): Date | null {
  if (!recurrence || recurrence === 'none' || recurrence === 'one-time') return null;
  const next = new Date(currentDate);
  if (recurrence === 'daily') next.setDate(next.getDate() + 1);
  else if (recurrence === 'weekly') next.setDate(next.getDate() + 7);
  else if (recurrence === 'monthly') next.setMonth(next.getMonth() + 1);
  else if (recurrence === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else return null;
  return next;
}

export async function processRecurringItems() {
  const now = new Date();

  // --- Expenses ---
  try {
    const expenses = await prisma.expense.findMany({
      where: { recurrence: { not: 'none' }, nextDueDate: { not: null } },
      include: { shares: true },
    });
    for (const expense of expenses) {
      try {
        if (!expense.nextDueDate || expense.nextDueDate > now) continue;
        const expSkipped = await hasException('expense', expense.id, expense.nextDueDate);
        if (!expSkipped) {
          await prisma.expense.create({
            data: {
              amount: expense.amount, description: expense.description,
              category: expense.category, splitType: expense.splitType,
              date: expense.nextDueDate, recurrence: 'none',
              paidById: expense.paidById, householdId: expense.householdId,
              shares: expense.shares.length > 0
                ? { create: expense.shares.map((s: any) => ({ userId: s.userId, amount: s.amount })) }
                : undefined,
            },
          });
        }
        const nextDate = computeNextDate(expense.nextDueDate, expense.recurrence);
        await prisma.expense.update({ where: { id: expense.id }, data: { nextDueDate: nextDate } });
      } catch (e: any) {
        console.error(`Recurrence expense ${expense.id} failed:`, e.message);
      }
    }
  } catch (e: any) {
    console.error('Recurrence expenses query failed:', e.message);
  }

  // --- Bills ---
  try {
    const bills = await prisma.bill.findMany({
      where: { recurrence: { not: 'one-time' }, nextDueDate: { not: null } },
    });
    for (const bill of bills) {
      try {
        if (!bill.nextDueDate || bill.nextDueDate > now) continue;
        const billSkipped = await hasException('bill', bill.id, bill.nextDueDate);
        if (!billSkipped) {
          await prisma.bill.create({
            data: {
              name: bill.name, amount: bill.amount, category: bill.category,
              dueDate: bill.nextDueDate, recurrence: 'one-time',
              householdId: bill.householdId, createdById: bill.createdById,
            },
          });
        }
        const nextDate = computeNextDate(bill.nextDueDate, bill.recurrence);
        await prisma.bill.update({ where: { id: bill.id }, data: { nextDueDate: nextDate } });
      } catch (e: any) {
        console.error(`Recurrence bill ${bill.id} failed:`, e.message);
      }
    }
  } catch (e: any) {
    console.error('Recurrence bills query failed:', e.message);
  }

  // --- Tasks ---
  try {
    const tasks = await prisma.task.findMany({
      where: { recurrence: { not: null }, NOT: { recurrence: 'none' }, nextDueDate: { not: null }, completed: true },
    });
    for (const task of tasks) {
      try {
        if (!task.nextDueDate || task.nextDueDate > now) continue;
        const taskSkipped = await hasException('task', task.id, task.nextDueDate);
        if (!taskSkipped) {
          await prisma.task.create({
            data: {
              title: task.title, description: task.description,
              dueDate: task.nextDueDate, recurrence: 'none',
              householdId: task.householdId, assigneeId: task.assigneeId,
              rotation: task.rotation, createdById: task.createdById,
            },
          });
        }
        const nextDate = computeNextDate(task.nextDueDate!, task.recurrence!);
        await prisma.task.update({ where: { id: task.id }, data: { nextDueDate: nextDate, completed: false } });
      } catch (e: any) {
        console.error(`Recurrence task ${task.id} failed:`, e.message);
      }
    }
  } catch (e: any) {
    console.error('Recurrence tasks query failed:', e.message);
  }
}

export async function initializeNextDueDates() {
  const now = new Date();

  const expensesWithoutNext = await prisma.expense.findMany({
    where: { recurrence: { not: 'none' }, nextDueDate: null },
  });
  for (const e of expensesWithoutNext) {
    const nextDate = computeNextDate(new Date(e.date), e.recurrence) || new Date(e.date);
    await prisma.expense.update({ where: { id: e.id }, data: { nextDueDate: nextDate } });
  }

  const billsWithoutNext = await prisma.bill.findMany({
    where: { recurrence: { not: 'one-time' }, nextDueDate: null },
  });
  for (const b of billsWithoutNext) {
    const nextDate = computeNextDate(new Date(b.dueDate), b.recurrence) || new Date(b.dueDate);
    await prisma.bill.update({ where: { id: b.id }, data: { nextDueDate: nextDate } });
  }

  const tasksWithoutNext = await prisma.task.findMany({
    where: { recurrence: { not: null }, NOT: { recurrence: 'none' }, nextDueDate: null },
  });
  for (const t of tasksWithoutNext) {
    const base = t.dueDate || t.createdAt;
    const nextDate = computeNextDate(new Date(base), t.recurrence || 'none') || new Date(base);
    await prisma.task.update({ where: { id: t.id }, data: { nextDueDate: nextDate } });
  }
}
