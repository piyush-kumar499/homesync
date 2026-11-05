# HomeSync 🏠

A cross-platform family/household coordination hub built with React Native (Expo) and Node.js + Express + SQLite (Prisma).

## Features

### ✅ Auth & Family Groups
- Phone-number based signup with mock OTP (logged to server console)
- Create or join a "Household" via 6-digit invite code
- Member roles: Admin (creator), Member
- Profile: name, age group (kid/adult/elder)

### ✅ Shared Expense Tracker
- Add expenses with amount, category, paid-by, split type (equal/custom/single)
- Simplified debt settlement algorithm (minimize transactions)
- Monthly summary with category breakdown
- "Settle up" to mark debts as paid

### ✅ Bill & Document Reminders
- Add bills with due date and recurrence (monthly/yearly/one-time)
- Local push notifications (expo-notifications)
- Mark as paid → auto-creates next recurrence
- Visual indicators for overdue/upcoming bills

### ✅ Chore & Task Assignment
- Create tasks, assign to members, set due date/recurrence
- Rotation feature: auto-assigns next person
- Checklist view with completion tracking
- Points/streak system (gamification)

### ✅ Medicine & Health Reminders
- Add medicine with name, dosage, times per day
- Push notifications at scheduled times
- "Mark as taken" logging
- Elder alert: missed dose escalation to admin (simulated)

### ✅ Family Announcement Board
- Shared notice board with short text posts
- Pin important items
- Visible to all household members

### ✅ Simple Family Calendar
- Shared calendar view (react-native-calendars)
- Color-coded: bills (red), tasks (green), medicines (purple), events (blue)
- Add manual events (birthdays, appointments)

### ✅ Elder Mode UI
- 25% larger fonts
- High-contrast colors
- Max 2 taps to any feature
- "Help" button simulating call to family member
- Simplified navigation with large buttons

## Project Structure

```
/backend          — Node.js + Express + Prisma + SQLite
  /src
    /routes       — REST API endpoints
    /middleware   — JWT auth middleware
    /services     — Auth (OTP, JWT) services
    seed.ts       — Database seeder
  /prisma
    schema.prisma — Database schema
  package.json
  tsconfig.json

/mobile-app       — React Native + Expo + TypeScript
  /src
    /screens      — All app screens
    /components   — Shared components
    /services     — API client (axios)
    /store        — Zustand state management
    /navigation   — React Navigation setup
    /theme        — Colors, typography, elder mode
  App.tsx
  app.json
```

## Local Setup

### Prerequisites
- Node.js >= 18
- npm
- Expo Go app on your phone (iOS/Android) for mobile testing

### Backend

```bash
cd backend
npm install
npx prisma migrate dev
npx prisma generate
npm run seed
npm run dev
```

Starts the Express API on **http://localhost:4000** with SQLite database.

### Mobile App

```bash
cd mobile-app
npm install
npx expo start
```

Shows a QR code — scan with the **Expo Go** app on your phone to see live progress with hot reload.

## Environment Variables

Copy `.env.example` to `.env` in the backend directory:

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | SQLite database path | `file:./dev.db` |
| `JWT_SECRET` | Secret for JWT tokens | `homesync-dev-secret-change-in-production` |
| `PORT` | Server port | `4000` |

## Seed Data

Run `npm run seed` in the backend to create:

- **Household**: "The Johnson Family" (invite code: `123456`)
- **Members**: Alex (admin, adult), Sam (kid), Elder Johnson (elder)
- **3 expenses**, **4 bills**, **3 tasks**, **2 medicines**, **2 announcements**, **2 calendar events**

Demo phone numbers (use these to log in):
- `+1-555-0100` — Alex (admin)
- `+1-555-0101` — Sam (kid)
- `+1-555-0102` — Elder Johnson (elder)

The OTP code is logged to the server console. Any 6-digit code also works for convenience.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/request-otp` | Request OTP |
| POST | `/api/auth/verify-otp` | Verify OTP & get JWT |
| GET | `/api/auth/me` | Get current user |
| PUT | `/api/auth/me` | Update profile |
| POST | `/api/auth/household` | Create household |
| POST | `/api/auth/household/join` | Join household |
| GET | `/api/auth/household/members` | List members |
| GET/POST | `/api/expenses` | List/create expenses |
| GET | `/api/expenses/summary` | Monthly summary |
| GET | `/api/expenses/settlements` | Calculate debts |
| POST | `/api/expenses/:id/settle` | Mark expense settled |
| GET/POST | `/api/bills` | List/create bills |
| PUT | `/api/bills/:id/pay` | Mark bill paid |
| GET/POST | `/api/tasks` | List/create tasks |
| POST | `/api/tasks/:id/complete` | Mark task complete |
| GET/POST | `/api/medicines` | List/create medicines |
| POST | `/api/medicines/:id/log` | Log medicine taken |
| GET/POST | `/api/announcements` | List/create posts |
| PUT | `/api/announcements/:id/pin` | Pin announcement |
| GET/POST | `/api/calendar` | List/create events |
| GET | `/api/health` | Health check |

## Tech Stack

- **Frontend**: React Native, Expo, TypeScript, React Navigation, Zustand
- **Backend**: Node.js, Express, TypeScript, Prisma ORM
- **Database**: SQLite (dev) / PostgreSQL-ready (swap provider in schema)
- **Auth**: JWT-based with mock OTP
- **Charts**: react-native-svg (pie chart support)
- **Calendar**: react-native-calendars
- **Notifications**: expo-notifications (local)
