import 'dotenv/config';
import prisma from './lib/prisma';
import bcrypt from 'bcryptjs';

async function main() {
  console.log('🌱 Seeding HomeSync database...');

  // Clean existing data
  await prisma.$executeRawUnsafe(`PRAGMA foreign_keys = OFF`);
  for (const model of ['ownershipTransferRequest', 'notification', 'medicineLog', 'medicine',
    'taskCompletion', 'task', 'expenseShare', 'expense', 'bill', 'announcement',
    'calendarEvent', 'oTPRequest', 'otpToken', 'notificationPreference', 'activityLog',
    'recurrenceException', 'joinRequest', 'announcementReadReceipt']) {
    await (prisma as any)[model].deleteMany();
  }
  await prisma.user.deleteMany();
  await prisma.household.deleteMany();
  await prisma.$executeRawUnsafe(`PRAGMA foreign_keys = ON`);

  const hashedPin = await bcrypt.hash('1234', 10);
  const hashedPassword = await bcrypt.hash('password', 10);

  // Create household
  const household = await prisma.household.create({
    data: { name: 'The Johnson Family', inviteCode: '123456' },
  });
  console.log(`  ✓ Household created: ${household.name} (code: ${household.inviteCode})`);

  const mkEmail = (phone: string) => `${phone.replace(/[^0-9]/g, '')}@home.placeholder`;

  const active = { status: 'active', emailVerified: true };

  // Owner: Alex Johnson (login: +1-555-0100 / password)
  const owner = await prisma.user.create({
    data: {
      email: 'alex.johnson@example.com', phone: '+1-555-0100', fullName: 'Alex Johnson', name: 'Alex Johnson', relation: 'Father',
      ageGroup: 'adult', role: 'owner', password: hashedPassword, pin: hashedPin, pinSetBy: 'self',
      householdId: household.id, ...active,
    },
  });

  // Adult member: Priya (login: +919110908424 / PIN 1234)
  const adultMember = await prisma.user.create({
    data: {
      email: mkEmail('+919110908424'), phone: '+919110908424', fullName: 'Priya Sharma', name: 'Priya Sharma', relation: 'Mother',
      ageGroup: 'adult', role: 'adult_member', pin: hashedPin, pinSetBy: 'self',
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  // Co-admin: Ravi (login: +919110908423 / PIN 1234)
  const coadmin = await prisma.user.create({
    data: {
      email: mkEmail('+919110908423'), phone: '+919110908423', fullName: 'Ravi Kumar', name: 'Ravi Kumar', relation: 'Spouse',
      ageGroup: 'adult', role: 'coadmin', pin: hashedPin, pinSetBy: owner.id,
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  // Kid: Ananya (login: +919110908425 / PIN 1234)
  const kid = await prisma.user.create({
    data: {
      email: mkEmail('+919110908425'), phone: '+919110908425', fullName: 'Ananya Gupta', name: 'Ananya Gupta', relation: 'Daughter',
      ageGroup: 'kid', role: 'adult_member', pin: hashedPin, pinSetBy: 'self',
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  // Elder 1: Grandpa Singh (login: +919110908426 / PIN 1234)
  const elder1 = await prisma.user.create({
    data: {
      email: mkEmail('+919110908426'), phone: '+919110908426', fullName: 'Grandpa Singh', name: 'Grandpa Singh', relation: 'Grandparent',
      ageGroup: 'elder', role: 'elder_viewer', pin: hashedPin, pinSetBy: owner.id,
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  // Elder 2: Grandma Devi (login: +919110908427 / PIN 1234)
  const elder2 = await prisma.user.create({
    data: {
      email: mkEmail('+919110908427'), phone: '+919110908427', fullName: 'Grandma Devi', name: 'Grandma Devi', relation: 'Grandparent',
      ageGroup: 'elder', role: 'elder_viewer', pin: hashedPin, pinSetBy: owner.id,
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  // Kid: Sam (login: +1-555-0101 / PIN 1234)
  const kid2 = await prisma.user.create({
    data: {
      email: mkEmail('+1-555-0101'), phone: '+1-555-0101', fullName: 'Sam Johnson', name: 'Sam Johnson', relation: 'Son',
      ageGroup: 'kid', role: 'adult_member', pin: hashedPin, pinSetBy: 'self',
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  // Elder viewer: Elder Johnson (login: +1-555-0102 / PIN 1234)
  const elderViewer = await prisma.user.create({
    data: {
      email: mkEmail('+1-555-0102'), phone: '+1-555-0102', fullName: 'Elder Johnson', name: 'Elder Johnson', relation: 'Grandparent',
      ageGroup: 'elder', role: 'elder_viewer', pin: hashedPin, pinSetBy: owner.id,
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  // Restricted member
  const restricted = await prisma.user.create({
    data: {
      email: mkEmail('+919110908428'), phone: '+919110908428', fullName: 'Guest Member', name: 'Guest Member', relation: 'Other',
      ageGroup: 'adult', role: 'restricted_member', pin: hashedPin, pinSetBy: owner.id,
      householdId: household.id, createdById: owner.id, ...active,
    },
  });

  console.log(`  ✓ 9 users created with roles: owner, coadmin, adult_member(2), kid(2), elder_viewer(2), restricted_member`);

  // Create sample expenses
  const expenses = await Promise.all([
    prisma.expense.create({
      data: { amount: 120.50, description: 'Weekly groceries at Walmart', category: 'groceries', paidById: owner.id, splitType: 'equal', householdId: household.id, shares: { create: [{ userId: adultMember.id, amount: 40.17 }, { userId: elder1.id, amount: 40.17 }] } },
    }),
    prisma.expense.create({
      data: { amount: 850.00, description: 'Monthly rent', category: 'rent', paidById: owner.id, splitType: 'equal', householdId: household.id, shares: { create: [{ userId: adultMember.id, amount: 283.33 }, { userId: elder1.id, amount: 283.33 }] } },
    }),
    prisma.expense.create({
      data: { amount: 45.00, description: 'Internet bill', category: 'bills', paidById: owner.id, splitType: 'equal', householdId: household.id },
    }),
  ]);
  console.log(`  ✓ ${expenses.length} sample expenses created`);

  // Create sample bills
  const bills = await Promise.all([
    prisma.bill.create({ data: { name: 'Electricity Bill', amount: 95.00, category: 'electricity', dueDate: new Date(2026, 6, 15), recurrence: 'monthly', householdId: household.id, createdById: owner.id } }),
    prisma.bill.create({ data: { name: 'Rent Payment', amount: 2550.00, category: 'rent', dueDate: new Date(2026, 6, 1), recurrence: 'monthly', householdId: household.id, createdById: owner.id } }),
    prisma.bill.create({ data: { name: 'Netflix Subscription', amount: 15.99, category: 'subscriptions', dueDate: new Date(2026, 6, 20), recurrence: 'monthly', householdId: household.id, createdById: owner.id } }),
    prisma.bill.create({ data: { name: 'Car Insurance', amount: 180.00, category: 'insurance', dueDate: new Date(2026, 7, 5), recurrence: 'yearly', householdId: household.id, createdById: owner.id } }),
  ]);
  // Create default notification preferences for all users
  const allUsers = [owner, adultMember, coadmin, kid, elder1, elder2, kid2, elderViewer, restricted];
  await Promise.all(allUsers.map(u =>
    prisma.notificationPreference.create({
      data: { userId: u.id, billReminders: true, taskReminders: true, medicineReminders: true, announcements: true, calendarEvents: true, quietHoursEnabled: false, quietHoursStart: null, quietHoursEnd: null },
    })
  ));
  console.log('  ✓ Notification preferences created for all users');

  console.log(`  ✓ ${bills.length} sample bills created`);

  // Create sample tasks
  const tasks = await Promise.all([
    prisma.task.create({ data: { title: 'Take out trash', description: 'Kitchen and bathroom trash bins', recurrence: 'weekly', assigneeId: kid.id, householdId: household.id, createdById: owner.id } }),
    prisma.task.create({ data: { title: 'Vacuum living room', recurrence: 'weekly', assigneeId: adultMember.id, householdId: household.id, createdById: owner.id } }),
    prisma.task.create({ data: { title: 'Water plants', recurrence: 'daily', assigneeId: elder1.id, householdId: household.id, createdById: owner.id } }),
  ]);
  console.log(`  ✓ ${tasks.length} sample tasks created`);

  // Create sample medicines
  const medicines = await Promise.all([
    prisma.medicine.create({ data: { name: 'Blood Pressure Meds', dosage: '1 tablet (5mg)', timesPerDay: 2, scheduledTimes: JSON.stringify(['08:00', '20:00']), patientId: elder1.id, householdId: household.id, createdById: owner.id } }),
    prisma.medicine.create({ data: { name: 'Vitamin D', dosage: '1 capsule (1000 IU)', timesPerDay: 1, scheduledTimes: JSON.stringify(['09:00']), patientId: elder2.id, householdId: household.id, createdById: owner.id } }),
  ]);
  console.log(`  ✓ ${medicines.length} sample medicines created`);

  // Create sample announcements
  await Promise.all([
    prisma.announcement.create({ data: { content: '🍽️ Dinner at 7pm tonight! Taking requests...', pinned: true, householdId: household.id, authorId: owner.id } }),
    prisma.announcement.create({ data: { content: 'We need: milk, bread, eggs, and dish soap', householdId: household.id, authorId: adultMember.id } }),
  ]);
  console.log('  ✓ 2 sample announcements created');

  // Create sample calendar events
  await Promise.all([
    prisma.calendarEvent.create({ data: { title: 'Sam\'s Soccer Game', description: 'Bring water and snacks!', date: new Date(2026, 6, 22, 15, 0), color: '#F39C12', type: 'manual', householdId: household.id, createdById: owner.id } }),
    prisma.calendarEvent.create({ data: { title: 'Family Dinner at Grandmas', date: new Date(2026, 6, 25, 18, 30), color: '#E74C3C', type: 'manual', householdId: household.id, createdById: owner.id } }),
  ]);
  console.log('  ✓ 2 sample calendar events created');

  console.log('\n✅ Seed complete!');
  console.log('📱 Login credentials (all PINs are 1234):');
  console.log('   +1-555-0100   (Alex Johnson - Owner)     → password: "password"');
  console.log('   +919110908423 (Ravi Kumar - Co-admin)    → PIN: 1234');
  console.log('   +919110908424 (Priya Sharma - Adult)     → PIN: 1234');
  console.log('   +919110908425 (Ananya Gupta - Kid)       → PIN: 1234');
  console.log('   +919110908426 (Grandpa Singh - Elder)    → PIN: 1234');
  console.log('   +919110908427 (Grandma Devi - Elder)     → PIN: 1234');
  console.log('   +1-555-0101   (Sam Johnson - Kid)        → PIN: 1234');
  console.log('   +1-555-0102   (Elder Johnson - Elder)    → PIN: 1234');
  console.log('   +919110908428 (Guest Member - Restricted) → PIN: 1234');
  // Create sample ownership transfer request (tied state for testing)
  const allMembers = [coadmin, adultMember, kid, elder1, elder2, kid2, elderViewer, restricted];
  const eligibleVoters = allMembers.filter(m => m.id !== owner.id && m.id !== coadmin.id);
  const tiedVotes = eligibleVoters.map((m, i) => ({
    memberId: m.id,
    vote: i < Math.floor(eligibleVoters.length / 2) ? 'approve' : 'reject',
    votedAt: new Date().toISOString(),
  }));
  // Make it exactly tied (half approve, half reject)
  // For odd count, set last one to reject to make it not tied (so we adjust)
  // Let's make even count by dropping one if odd
  while (tiedVotes.length % 2 !== 0) tiedVotes.pop();
  // Half approve, half reject
  for (let i = 0; i < tiedVotes.length; i++) {
    tiedVotes[i].vote = i < tiedVotes.length / 2 ? 'approve' : 'reject';
  }
  await prisma.ownershipTransferRequest.create({
    data: {
      householdId: household.id,
      initiatedById: owner.id,
      proposedOwnerId: coadmin.id,
      status: 'tied',
      revoteCount: 0,
      votes: JSON.stringify(tiedVotes),
    },
  });
  console.log('  ✓ Sample tied ownership transfer request created (for testing revote UI)');

  // Create a sample RecurrenceException for the first recurring bill
  if (bills.length > 0 && bills[0].recurrence !== 'one-time') {
    const skipDate = new Date(bills[0].dueDate);
    skipDate.setDate(skipDate.getDate() + 7); // skip one week from the due date
    await prisma.recurrenceException.create({
      data: { parentType: 'bill', parentId: bills[0].id, skippedDate: skipDate },
    });
    console.log('  ✓ Sample RecurrenceException created for first recurring bill');
  }

  console.log('🏠 Household invite code: 123456');
  console.log('ℹ️  Owner logs in with phone + password; members log in with phone + PIN');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
