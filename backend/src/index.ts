import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth';
import expenseRoutes from './routes/expenses';
import billRoutes from './routes/bills';
import taskRoutes from './routes/tasks';
import medicineRoutes from './routes/medicines';
import announcementRoutes from './routes/announcements';
import calendarRoutes from './routes/calendar';
import notificationRoutes from './routes/notifications';
import notificationPreferenceRoutes from './routes/notificationPreferences';
import ownershipTransferRoutes from './routes/ownershipTransfer';
import joinRequestRoutes from './routes/joinRequests';
import uploadRoutes from './routes/uploads';
import { processRecurringItems, initializeNextDueDates } from './services/recurrence';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/medicines', medicineRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/notification-preferences', notificationPreferenceRoutes);
app.use('/api', ownershipTransferRoutes);
app.use('/api', joinRequestRoutes);
app.use('/api/uploads', uploadRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection (non-fatal):', reason instanceof Error ? reason.message : reason);
});

// Start server first, then init DB and recurrence
app.listen(PORT, () => {
  console.log(`🏠 HomeSync API running on http://localhost:${PORT}`);

  // Initialize recurring items
  initializeNextDueDates()
    .then(() => processRecurringItems().catch((err: any) => {
      console.error('Recurrence engine run failed (non-fatal):', err.message);
    }))
    .then(() => console.log('Recurrence engine initialized'))
    .catch((err) => {
      console.error('Recurrence engine init failed (non-fatal):', err.message);
    });

  // Run recurrence engine every 60 minutes
  setInterval(() => {
    processRecurringItems().catch((err: any) => {
      console.error('Recurrence engine run failed (non-fatal):', err.message);
    });
  }, 60 * 60 * 1000);
});
