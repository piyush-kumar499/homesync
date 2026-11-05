import { PrismaClient } from '@prisma/client';
import { createClient } from '@libsql/client';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { config } from 'dotenv';
config();

async function main() {
  const libsql = createClient({
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  const adapter = new PrismaLibSQL(libsql);
  const prisma = new PrismaClient({ adapter } as any);

  const hash = (s: string) => bcrypt.hashSync(s, 10);
  const PIN = '1234';
  const PASS = 'testpass123';
  const hashedPin = hash(PIN);
  const hashedPass = hash(PASS);

  const HID = uuidv4();
  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);
  const daysFromNow = (n: number) => new Date(now.getTime() + n * 86400000);

  console.log('Seeding data...\n');

  // ─── Household ───
  await prisma.household.create({
    data: { id: HID, name: 'Smith Family', inviteCode: '123456' },
  });
  console.log('Household created: Smith Family (invite: 123456)');

  // ─── Users ───
  const users = [
    { id: uuidv4(), phone: '+1-555-1000', name: 'John Smith', fullName: 'John Smith', role: 'owner', status: 'active', emailVerified: true, password: hashedPass, pin: hashedPin },
    { id: uuidv4(), phone: '+1-555-1001', name: 'Sarah Smith', fullName: 'Sarah Smith', role: 'coadmin', status: 'active', emailVerified: true, pin: hashedPin },
    { id: uuidv4(), phone: '+1-555-1002', name: 'Mike Smith', fullName: 'Mike Smith', role: 'adult_member', status: 'active', emailVerified: true, pin: hashedPin },
    { id: uuidv4(), phone: '+1-555-1003', name: 'Emily Smith', fullName: 'Emily Smith', role: 'adult_member', status: 'active', emailVerified: true, pin: hashedPin },
    { id: uuidv4(), phone: '+1-555-1004', name: 'James Smith', fullName: 'James Smith', role: 'adult_member', status: 'active', emailVerified: true, pin: hashedPin },
    { id: uuidv4(), phone: '+1-555-1005', name: 'Lily Smith', fullName: 'Lily Smith', role: 'restricted_member', status: 'active', emailVerified: true, pin: hashedPin, ageGroup: 'kid' },
    { id: uuidv4(), phone: '+1-555-1006', name: 'Grandpa Joe', fullName: 'Grandpa Joe', role: 'elder_viewer', status: 'active', emailVerified: true, pin: hashedPin, ageGroup: 'elder' },
    { id: uuidv4(), phone: '+1-555-1007', name: 'Pending User', fullName: 'Pending User', role: 'adult_member', status: 'pending_verification', emailVerified: false },
    { id: uuidv4(), phone: '+1-555-1008', name: 'Awaiting Member', fullName: 'Awaiting Member', role: 'adult_member', status: 'pending', emailVerified: true, pin: hashedPin },
    { id: uuidv4(), phone: '+1-555-1009', name: 'Rejected User', fullName: 'Rejected User', role: 'adult_member', status: 'rejected', emailVerified: true, pin: hashedPin },
    { id: uuidv4(), phone: '+1-555-1010', name: 'Anna Smith', fullName: 'Anna Smith', role: 'adult_member', status: 'active', emailVerified: true, pin: hashedPin },
  ];

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    await prisma.user.create({
      data: {
        id: u.id,
        email: `${u.name.toLowerCase().replace(/\s+/g, '.')}${i === 0 ? '' : i}@smithfamily.com`,
        phone: u.phone,
        name: u.name,
        fullName: u.fullName,
        role: u.role,
        status: u.status,
        emailVerified: u.emailVerified,
        householdId: u.status === 'active' || u.status === 'pending' || u.status === 'rejected' ? HID : null,
        password: u.password || undefined,
        pin: u.pin || undefined,
        ageGroup: u.ageGroup || 'adult',
        failedPinAttempts: 0,
      },
    });
    console.log(`  User ${i + 1}/${users.length}: ${u.phone} (${u.role}, ${u.status})`);
  }

  // ─── Join Requests (for pending & rejected users) ───
  const pendingUser = users[8]; // +1-555-1008
  const rejectedUser = users[9]; // +1-555-1009

  await prisma.joinRequest.create({
    data: {
      userId: pendingUser.id,
      householdId: HID,
      requestedRole: 'member',
      status: 'pending',
    },
  });
  console.log('  Join Request: pending (Awaiting Member)');

  await prisma.joinRequest.create({
    data: {
      userId: rejectedUser.id,
      householdId: HID,
      requestedRole: 'member',
      status: 'rejected',
    },
  });
  console.log('  Join Request: rejected (Rejected User)');

  // ─── Active Members (for easier reference) ───
  const owner = users[0];
  const coadmin = users[1];
  const members = users.filter(u => u.status === 'active' && u.role !== 'owner' && u.role !== 'coadmin' && u.role !== 'elder_viewer');
  const adultMembers = members.filter(m => m.ageGroup !== 'kid');
  const elderViewer = users[6];

  // ─── Expenses ───
  const expenseCategories = ['groceries', 'bills', 'rent', 'misc'];
  const expenses = [
    { amount: 156.73, description: 'Weekly groceries - Walmart', category: 'groceries', date: daysAgo(2), paidById: owner.id },
    { amount: 89.50, description: 'Electricity bill', category: 'bills', date: daysAgo(5), paidById: coadmin.id },
    { amount: 45.99, description: 'Internet subscription', category: 'bills', date: daysAgo(3), paidById: owner.id },
    { amount: 2200.00, description: 'Monthly rent', category: 'rent', date: daysAgo(1), paidById: owner.id },
    { amount: 32.45, description: 'Pizza delivery', category: 'misc', date: daysAgo(4), paidById: adultMembers[0].id },
    { amount: 67.80, description: 'Gas station', category: 'misc', date: daysAgo(6), paidById: adultMembers[1].id },
    { amount: 120.00, description: 'Water bill', category: 'bills', date: daysAgo(7), paidById: coadmin.id },
    { amount: 210.55, description: 'Costco monthly haul', category: 'groceries', date: daysAgo(8), paidById: owner.id },
    { amount: 15.99, description: 'Netflix subscription', category: 'bills', date: daysAgo(10), paidById: adultMembers[0].id },
    { amount: 85.00, description: 'Phone bill', category: 'bills', date: daysAgo(3), paidById: coadmin.id },
  ];

  for (const e of expenses) {
    const expense = await prisma.expense.create({
      data: {
        amount: e.amount,
        description: e.description,
        category: e.category,
        date: e.date,
        paidById: e.paidById,
        householdId: HID,
        splitType: 'equal',
        recurrence: 'none',
        settled: false,
      },
    });
    // Create equal shares for all active members
    const shareAmount = +(e.amount / (adultMembers.length + 1)).toFixed(2);
    const allPayers = [owner, ...adultMembers];
    for (const p of allPayers) {
      await prisma.expenseShare.create({
        data: {
          expenseId: expense.id,
          userId: p.id,
          amount: p.id === e.paidById ? shareAmount + +(e.amount - shareAmount * allPayers.length).toFixed(2) : shareAmount,
          paid: p.id === e.paidById,
        },
      });
    }
  }
  console.log(`  Expenses: ${expenses.length} created with shares`);

  // ─── Bills ───
  const bills = [
    { name: 'Electricity - June', amount: 95.00, category: 'electricity', dueDate: daysFromNow(5), paid: false },
    { name: 'Rent - July', amount: 2200.00, category: 'rent', dueDate: daysFromNow(28), paid: false },
    { name: 'Internet - Fiber', amount: 49.99, category: 'subscriptions', dueDate: daysAgo(2), paid: true, paidAt: daysAgo(2), paidById: owner.id },
    { name: 'Water Utility', amount: 65.00, category: 'bills', dueDate: daysFromNow(12), paid: false },
    { name: 'Car Insurance', amount: 185.00, category: 'insurance', dueDate: daysFromNow(45), paid: false },
    { name: 'Netflix', amount: 15.99, category: 'subscriptions', dueDate: daysAgo(1), paid: true, paidAt: daysAgo(1), paidById: adultMembers[0].id },
    { name: 'Phone - Family Plan', amount: 85.00, category: 'bills', dueDate: daysFromNow(8), paid: false },
  ];

  for (const b of bills) {
    await prisma.bill.create({
      data: {
        name: b.name,
        amount: b.amount,
        category: b.category,
        dueDate: b.dueDate,
        recurrence: 'monthly',
        paid: b.paid,
        paidAt: b.paidAt || undefined,
        paidById: b.paidById || undefined,
        householdId: HID,
        createdById: owner.id,
      },
    });
  }
  console.log(`  Bills: ${bills.length} created`);

  // ─── Tasks ───
  const tasks = [
    { title: 'Take out trash', description: 'Kitchen and garage', dueDate: daysFromNow(1), assigneeId: adultMembers[0].id, completed: false },
    { title: 'Mow the lawn', description: 'Front and back yard', dueDate: daysFromNow(3), assigneeId: adultMembers[1].id, completed: false },
    { title: 'Clean kitchen', description: 'Deep clean', dueDate: daysAgo(1), assigneeId: adultMembers[2].id, completed: true },
    { title: 'Grocery shopping', description: 'Weekly supplies', dueDate: daysFromNow(2), assigneeId: owner.id, completed: false },
    { title: 'Water plants', dueDate: daysFromNow(0), assigneeId: adultMembers[0].id, completed: false },
    { title: 'Vacuum living room', dueDate: daysAgo(3), assigneeId: adultMembers[1].id, completed: true },
    { title: 'Fix garage door', description: 'Spring mechanism broken', dueDate: daysFromNow(10), assigneeId: null, completed: false },
    { title: 'Take medicine - Grandpa', description: 'Blood pressure pills', dueDate: daysFromNow(0), assigneeId: elderViewer.id, completed: false },
  ];

  for (const t of tasks) {
    const task = await prisma.task.create({
      data: {
        title: t.title,
        description: t.description || undefined,
        dueDate: t.dueDate,
        completed: t.completed,
        householdId: HID,
        assigneeId: t.assigneeId || undefined,
        createdById: owner.id,
      },
    });
    if (t.completed) {
      await prisma.taskCompletion.create({
        data: {
          taskId: task.id,
          userId: t.assigneeId || owner.id,
          date: t.dueDate,
        },
      });
    }
  }
  console.log(`  Tasks: ${tasks.length} created`);

  // ─── Medicines ───
  const medicines = [
    { name: 'Amoxicillin', dosage: '500mg', timesPerDay: 3, scheduledTimes: '["08:00","14:00","20:00"]', patientId: elderViewer.id },
    { name: 'Vitamin D', dosage: '1000 IU', timesPerDay: 1, scheduledTimes: '["09:00"]', patientId: elderViewer.id },
    { name: 'Cetirizine', dosage: '10mg', timesPerDay: 1, scheduledTimes: '["21:00"]', patientId: adultMembers[0].id },
  ];

  for (const m of medicines) {
    const med = await prisma.medicine.create({
      data: {
        name: m.name,
        dosage: m.dosage,
        timesPerDay: m.timesPerDay,
        scheduledTimes: m.scheduledTimes,
        householdId: HID,
        patientId: m.patientId,
        createdById: owner.id,
        active: true,
      },
    });
    // Add some logs for today
    for (let i = 0; i < m.timesPerDay; i++) {
      const hours = [8, 14, 20][i] || 8;
      await prisma.medicineLog.create({
        data: {
          medicineId: med.id,
          userId: m.patientId,
          takenAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, 0, 0),
          scheduledTime: `${hours.toString().padStart(2, '0')}:00`,
        },
      });
    }
  }
  console.log(`  Medicines: ${medicines.length} created with logs`);

  // ─── Announcements ───
  const announcements = [
    { content: 'Welcome to the Smith Family HomeSync! This is your central hub for managing household tasks, expenses, bills, and more.', pinned: true, authorId: owner.id },
    { content: 'Family dinner this Saturday at 7 PM. Please RSVP by Friday.', pinned: false, authorId: coadmin.id },
    { content: 'Reminder: Trash collection is on Monday mornings. Please take bins out on Sunday night.', pinned: false, authorId: owner.id },
  ];

  for (const a of announcements) {
    const announcement = await prisma.announcement.create({
      data: {
        content: a.content,
        pinned: a.pinned,
        householdId: HID,
        authorId: a.authorId,
      },
    });
    // Create read receipts for active members
    for (const u of [owner, coadmin, ...adultMembers, elderViewer]) {
      await prisma.announcementReadReceipt.create({
        data: {
          announcementId: announcement.id,
          userId: u.id,
          readAt: daysAgo(Math.floor(Math.random() * 3)),
        },
      });
    }
  }
  console.log(`  Announcements: ${announcements.length} created`);

  // ─── Calendar Events ───
  const events = [
    { title: 'Family Dinner', description: 'At Olive Garden', date: daysFromNow(3), color: '#3B82F6', type: 'manual' },
    { title: 'Doctor Appointment - Grandpa', description: 'Annual checkup', date: daysFromNow(7), color: '#EF4444', type: 'manual' },
    { title: 'School Parent Meeting', description: 'Lily\'s school', date: daysFromNow(5), color: '#10B981', type: 'manual' },
    { title: 'Trash Collection', date: daysFromNow(1), color: '#F59E0B', type: 'manual' },
    { title: 'Pay Rent', date: daysFromNow(28), color: '#8E44AD', type: 'bill' },
  ];

  for (const e of events) {
    await prisma.calendarEvent.create({
      data: {
        title: e.title,
        description: e.description || undefined,
        date: e.date,
        color: e.color,
        type: e.type,
        householdId: HID,
        createdById: owner.id,
      },
    });
  }
  console.log(`  Calendar Events: ${events.length} created`);

  // ─── Notifications ───
  const notifications = [
    { type: 'expense_added', title: 'New Expense', body: 'John added "Weekly groceries - Walmart" ($156.73)', userId: owner.id },
    { type: 'bill_due', title: 'Bill Due Soon', body: 'Electricity - June is due in 5 days', userId: owner.id },
    { type: 'task_assigned', title: 'New Task', body: 'You were assigned "Take out trash"', userId: adultMembers[0].id },
  ];

  for (const n of notifications) {
    await prisma.notification.create({
      data: {
        type: n.type,
        title: n.title,
        body: n.body,
        householdId: HID,
        userId: n.userId,
        createdById: owner.id,
      },
    });
  }
  console.log(`  Notifications: ${notifications.length} created`);

  // ─── Activity Log ───
  const activities = [
    { actorId: owner.id, actorName: 'John Smith', actionType: 'household_created', targetId: HID, targetName: 'Smith Family' },
    { actorId: owner.id, actorName: 'John Smith', actionType: 'member_added', targetId: coadmin.id, targetName: 'Sarah Smith' },
    { actorId: coadmin.id, actorName: 'Sarah Smith', actionType: 'expense_added', targetName: 'Electricity bill' },
    { actorId: owner.id, actorName: 'John Smith', actionType: 'bill_paid', targetName: 'Internet - Fiber' },
  ];

  for (const a of activities) {
    await prisma.activityLog.create({
      data: {
        householdId: HID,
        actorId: a.actorId,
        actorName: a.actorName,
        actionType: a.actionType,
        targetId: a.targetId || undefined,
        targetName: a.targetName || undefined,
      },
    });
  }
  console.log(`  Activity Logs: ${activities.length} created`);

  // ─── Notification Preferences ───
  const activeUsers = [owner, coadmin, ...adultMembers, elderViewer];
  for (const u of activeUsers) {
    await prisma.notificationPreference.create({
      data: { userId: u.id },
    });
  }
  console.log(`  Notification Preferences: ${activeUsers.length} created`);

  await prisma.$disconnect();
  console.log('\nSeed complete!');
  console.log('\nLogin credentials:');
  console.log('  Owner: +1-555-1000 / PIN: 1234 / Password: testpass123');
  console.log('  All members: PIN: 1234');
  console.log('  Invite code: 123456');
}

main().catch((e) => { console.error(e); process.exit(1); });
