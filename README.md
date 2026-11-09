# HomeSync 🏠

**One app to run your household — shared expenses, bills, chores, medicines, announcements, and a family calendar.**

HomeSync is a full-stack household coordination app. It combines a React Native (Expo) mobile client with a Node.js + Express + Prisma API so a family can manage money, responsibilities, health reminders, and communication from one shared space.

<p>
  <img alt="React Native" src="https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react&logoColor=white" />
  <img alt="Expo" src="https://img.shields.io/badge/Expo-54-000020?logo=expo&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white" />
  <img alt="Express" src="https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white" />
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white" />
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-Turso%20ready-003B57?logo=sqlite&logoColor=white" />
</p>

---

## Table of Contents

- [Why HomeSync](#why-homesync)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Repository Structure](#repository-structure)
- [Getting Started](#getting-started)
- [Demo Accounts](#demo-accounts)
- [Environment Variables](#environment-variables)
- [Roles & Permissions](#roles--permissions)
- [API Overview](#api-overview)
- [Security Highlights](#security-highlights)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Documentation](#documentation)
- [License](#license)

---

## Why HomeSync

Families juggle too many apps: one for splitting rent, one for bill reminders, one for chores, and a group chat for everything else. HomeSync puts it all behind a single login and a shared household.

- **Built for real households** — parents, kids, and grandparents each get a role that matches what they should see and do.
- **Works offline-first for families** — SQLite locally, Turso/libSQL in the cloud, so it is easy to run or self-host.
- **Accessible by design** — large-text "elder mode", high-contrast colors, and short navigation paths.
- **Private by default** — every query is scoped to the user's household; nothing leaks across families.

---

## Features

### 👨‍👩‍👧‍👦 Household & Onboarding
- Create a household and become its **owner** with a 6-digit invite code.
- Members request to join with the invite code and are **approved or rejected** by an owner/co-admin.
- Owner, co-admin, adult member, restricted member, and elder-viewer roles.
- Email OTP verification for registration and PIN recovery.
- Optional profile details: relation, age group, avatar.

### 🔐 Authentication
- Unified **PIN login** for every member (owner included).
- **Password + PIN** for the owner account.
- bcrypt hashing for passwords, PINs, and OTP codes — no plaintext secrets stored.
- Account lockout after 5 failed PIN attempts (15 minutes).
- JWT sessions with a server-side `tokenVersion` so "log out all devices" actually revokes tokens.
- Self-service PIN reset via email OTP.

### 💸 Shared Expenses
- Log expenses with amount, category, payer, notes, and receipt photo.
- Split **equally**, by **custom amounts**, or assign to **one person**.
- Monthly totals with category breakdown.
- **Debt-settlement algorithm** that minimizes the number of transfers ("who pays whom").
- Recurring expenses with skip/stop controls and per-occurrence exceptions.
- Mark expenses settled when money changes hands.

### 🧾 Bills & Reminders
- Track bills with due dates and monthly/yearly/one-time recurrence.
- Status badges for **paid**, **overdue**, and **due soon**.
- Mark paid/unpaid; recurring bills automatically roll to the next due date.
- Attach a photo of the bill or receipt.
- Local push notifications via `expo-notifications`.

### ✅ Chores & Tasks
- Create tasks, assign members, and set due dates.
- Daily/weekly/monthly/yearly recurrence.
- **Auto-rotation** so chores move to the next person each period.
- Completion history and reopen support.
- Search and filter by active/completed.

### 💊 Medicines & Health
- Add medicines with dosage and multiple daily times.
- Tap a scheduled dose to log or revert it.
- Progress view of doses taken today.
- Dose history with taken/missed indicators.
- Patient assignment for children and elders.

### 📣 Family Board
- Shared announcement board for the whole household.
- Pin important posts.
- Read receipts show who has seen each announcement.
- Edit/delete with role-aware permissions.

### 📅 Shared Calendar
- Combined view of manual events, bills, tasks, and medicines.
- Month view with color-coded dots per event type.
- Add birthdays, appointments, and one-off events.

### 🔔 Notifications
- In-app notification center with unread counts.
- Per-category preferences: bills, tasks, medicines, announcements, calendar.
- Quiet hours.
- Push notification support through Expo.

### 🛡️ Governance & Transparency
- **Ownership transfer by family vote** with tie handling and one allowed revote.
- **Activity log** of important household actions (bills paid, tasks completed, members changed, etc.).
- **Regenerate invite code** at any time.
- **Export household data** as JSON.

### ♿ Accessibility
- Elder mode with larger typography and higher contrast.
- Large touch targets and simplified navigation.
- "Call a family member" helper screen.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Mobile UI | React Native 0.81, Expo SDK 54, TypeScript |
| Navigation | React Navigation 7 (native stack + bottom tabs) |
| State | Zustand |
| Networking | Axios |
| Charts & calendar | `react-native-svg`, `react-native-calendars` |
| Notifications | `expo-notifications` |
| File picking & sharing | `expo-image-picker`, `expo-sharing`, `expo-file-system` |
| Backend | Node.js, Express 4, TypeScript |
| ORM | Prisma 5 |
| Database | SQLite (local) or Turso/libSQL (remote) |
| Auth | JWT + bcryptjs |
| Email OTP | Brevo transactional email API |
| File storage | Backblaze B2 (S3-compatible, presigned URLs) |
| Rate limiting | `express-rate-limit` |

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["Expo app · iOS / Android / Web"]
    UI["Screens<br/>& navigation"]
    Store["Zustand<br/>stores"]
    Client["Axios API client"]
    UI --> Store --> Client
  end

  subgraph Server["Express API · :4000"]
    Auth["JWT auth<br/>+ rate limiting"]
    Routes["REST routes"]
    Worker["Recurrence<br/>worker"]
    Auth --> Routes
  end

  DB[("SQLite /<br/>Turso libSQL")]
  B2[("Backblaze B2<br/>file storage")]
  Email["Brevo<br/>email OTP"]

  Client -->|"JSON over HTTP"| Auth
  Routes --> DB
  Worker --> DB
  Routes -->|"presigned URLs"| B2
  Routes --> Email
```

The API is stateless apart from the database. A recurring-item worker runs at startup and every 60 minutes to advance due dates and create the next occurrence of recurring bills, expenses, and tasks.

---

## Repository Structure

```
HomeSync/
├── backend/                     # Express + Prisma API
│   ├── prisma/
│   │   ├── schema.prisma        # Data model
│   │   └── migrations/          # SQL migrations
│   ├── scripts/                 # Seed / test / maintenance scripts
│   ├── src/
│   │   ├── index.ts             # Server entry point
│   │   ├── routes/              # REST endpoints
│   │   ├── middleware/          # JWT authentication
│   │   ├── services/            # Auth, notifications, recurrence, activity log
│   │   ├── lib/                 # Prisma client, B2 storage helpers
│   │   └── seed.ts              # Default seed data
│   ├── .env.example
│   └── package.json
│
├── mobile-app/                  # Expo React Native client
│   ├── src/
│   │   ├── screens/             # 39 screens
│   │   ├── components/          # Shared UI components
│   │   ├── navigation/          # Stack + tab navigators
│   │   ├── services/            # Axios client & upload helpers
│   │   ├── store/               # Zustand auth/household stores
│   │   ├── theme/               # Design tokens & elder mode
│   │   └── utils/               # Formatters, responsive helpers
│   ├── assets/
│   ├── App.tsx
│   └── app.json
│
├── FUNCTIONS.md                 # Deep reference: models, routes, screens
└── README.md
```

---

## Getting Started

### Prerequisites

- **Node.js 18+** and npm
- **Expo Go** on a physical device (or an Android/iOS emulator) for mobile testing
- No external database is required for local development — SQLite is used by default

### 1. Clone the repository

```bash
git clone https://github.com/piyush-kumar499/homesync.git
cd homesync
```

### 2. Set up the backend

```bash
cd backend
npm install

# Create your local environment file
cp .env.example .env        # Windows: copy .env.example .env

# Generate the Prisma client and create the database
npx prisma generate
npx prisma migrate dev

# Optional: load demo data
npm run seed

# Start the API
npm run dev
```

The API runs at **http://localhost:4000** (override with `PORT`). Verify it with:

```bash
curl http://localhost:4000/api/health
```

### 3. Set up the mobile app

In a second terminal:

```bash
cd mobile-app
npm install
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS). The API client automatically detects your computer's LAN IP from Expo's dev-server host, so the phone can reach the backend without manual configuration.

> **Note:** The phone and computer must be on the same network. If the app cannot reach the API, check your firewall for port `4000`.

### 4. Create your household

1. Open the app → **Register New Family**.
2. Fill in your details and set a PIN.
3. Enter the OTP sent to your email (in development, the code is printed in the backend console if Brevo is not configured).
4. Share the household **invite code** so other members can join.

---

## Demo Accounts

Running `npm run seed` creates the **Johnson Family** household (invite code `123456`).

| Phone | Member | Role | Login |
|---|---|---|---|
| `+1-555-0100` | Alex Johnson | Owner | PIN `1234` |
| `+919110908424` | Priya Sharma | Adult member | PIN `1234` |
| `+919110908423` | Ravi Kumar | Co-admin | PIN `1234` |
| `+919110908425` | Ananya Gupta | Adult member (kid) | PIN `1234` |
| `+919110908426` | Grandpa Singh | Elder viewer | PIN `1234` |
| `+919110908427` | Grandma Devi | Elder viewer | PIN `1234` |
| `+1-555-0101` | Sam Johnson | Adult member (kid) | PIN `1234` |
| `+1-555-0102` | Elder Johnson | Elder viewer | PIN `1234` |

The owner's password is `password` (used for owner-only actions such as starting an ownership transfer).

> Demo data also includes expenses, bills, tasks, medicines, announcements, calendar events, and notifications.

### Alternative: larger test fixture

`backend/scripts/seed.ts` creates a richer **Smith Family** dataset with 11 users, including pending, rejected, restricted, and elder accounts. Run it directly:

```bash
cd backend
npx ts-node scripts/seed.ts
```

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env`. Only the values you need must be filled in — missing integrations fall back to safe development behavior.

| Variable | Purpose | Default / Notes |
|---|---|---|
| `DATABASE_URL` | SQLite path for Prisma migrations | `file:./dev.db` |
| `TURSO_DATABASE_URL` | Remote Turso/libSQL database | Optional — overrides SQLite at runtime |
| `TURSO_AUTH_TOKEN` | Turso auth token | Required with `TURSO_DATABASE_URL` |
| `JWT_SECRET` | Secret used to sign JWTs | **Change in production** |
| `PORT` | API port | `4000` |
| `RATE_LIMIT_MAX` | Requests per 15 min on public auth routes | `10` |
| `BREVO_API_KEY` | Brevo email API key for OTP delivery | Optional — OTP is logged in dev mode |
| `BREVO_SENDER_NAME` | Sender display name | `HomeSync` |
| `BREVO_SENDER_EMAIL` | Verified sender email | Required for real email |
| `B2_KEY_ID` | Backblaze B2 key ID | Required for photo uploads |
| `B2_APPLICATION_KEY` | Backblaze B2 application key | Required for photo uploads |
| `B2_BUCKET_NAME` | B2 bucket name | `homesync-files` |
| `B2_BUCKET_ID` | B2 bucket ID | |
| `B2_ENDPOINT` | B2 S3 endpoint | `s3.us-east-005.backblazeb2.com` |

> 🔒 **Never commit `backend/.env`.** It is already listed in `.gitignore`.

---

## Roles & Permissions

| Capability | Owner | Co-admin | Adult member | Restricted member | Elder viewer |
|---|:---:|:---:|:---:|:---:|:---:|
| View household data | ✅ | ✅ | ✅ | ✅ | ✅ |
| Create expenses / bills / tasks / medicines / posts / events | ✅ | ✅ | ✅ | ❌ | ❌ |
| Edit or delete own items | ✅ | ✅ | ✅ | — | — |
| Edit or delete anyone's items | ✅ | ✅ | ❌ | ❌ | ❌ |
| Approve / reject join requests | ✅ | ✅ | ❌ | ❌ | ❌ |
| Manage members, reset PINs, regenerate invite code | ✅ | ✅ | ❌ | ❌ | ❌ |
| View activity log | ✅ | ✅ | ❌ | ❌ | ❌ |
| Transfer ownership (initiate / revote / cancel) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Leave household | ❌* | ✅ | ✅ | ✅ | ✅ |

\* The owner must transfer ownership before leaving.

---

## API Overview

Base URL: `http://localhost:4000/api`

| Area | Prefix | Examples |
|---|---|---|
| Auth & members | `/auth` | `POST /login`, `GET /me`, `POST /register-owner`, `POST /forgot-pin` |
| Join requests | `/households/:id/join-requests` | `GET`, `POST /join-requests/:id/approve` |
| Expenses | `/expenses` | `GET /`, `POST /`, `GET /settlements`, `GET /summary` |
| Bills | `/bills` | `GET /`, `POST /`, `PUT /:id/pay` |
| Tasks | `/tasks` | `GET /`, `POST /`, `POST /:id/complete` |
| Medicines | `/medicines` | `GET /`, `POST /:id/log` |
| Announcements | `/announcements` | `GET /`, `POST /:id/read` |
| Calendar | `/calendar` | `GET /?month=&year=` |
| Notifications | `/notifications` | `GET /unread-count`, `PUT /read-all` |
| Notification preferences | `/notification-preferences` | `GET /`, `PUT /` |
| Ownership transfer | `/transfer-ownership` | `POST /initiate`, `POST /:id/vote` |
| Uploads | `/uploads` | `POST /presign` |
| Health | `/health` | `GET /health` |

Every endpoint except registration/login/OTP flows requires an `Authorization: Bearer <JWT>` header. For full request/response details, see **[FUNCTIONS.md](FUNCTIONS.md)**.

---

## Security Highlights

- **Hashed secrets** — passwords, PINs, and OTPs are stored with bcrypt; OTPs are never persisted in plaintext.
- **Server-side token revocation** — JWTs carry a `tokenVersion`, checked against the database on every request.
- **Brute-force protection** — PIN lockout after 5 failures, plus IP-based rate limiting on public auth routes.
- **Household scoping** — every read/write is filtered by the caller's `householdId`.
- **Role checks** — write and admin endpoints verify role before mutating data.
- **Race-safe approvals** — join requests use atomic conditional updates instead of long transactions.
- **Short-lived signed URLs** — B2 upload links expire after 15 minutes; downloads after 2 hours.
- **Secrets stay local** — `.env` files, databases, and build output are ignored by Git.

---

## Testing

A scripted integration suite covers registration, joining, approvals, PIN reset, rate limiting, and validation edge cases:

```bash
cd backend
npx ts-node scripts/test-auth.ts
```

It exercises **42 scenarios across 5 groups** against a running API. Start the backend first and make sure the database is seeded.

---

## Roadmap

Ideas that are not implemented yet:

- Real-time sync (WebSockets) for instant updates between devices
- Grocery and shopping lists
- Receipt OCR to auto-fill expense amounts
- Multi-household support per account
- Web dashboard for desktop use
- Localization (Hindi, and more)
- Dark mode
- Automated CI (lint, type-check, integration tests) and EAS builds

---

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes and keep the existing code style.
4. Run the backend test script and verify the app builds.
5. Commit: `git commit -m "Add my feature"`
6. Push and open a pull request.

Please do not commit `.env` files, API keys, or local databases.

---

## Documentation

| Document | Contents |
|---|---|
| [`README.md`](README.md) | Project overview, setup, and usage |
| [`FUNCTIONS.md`](FUNCTIONS.md) | Complete reference for every Prisma model, API route, service, screen, and component |

---

## License

This project does not currently include a root `LICENSE` file. The `mobile-app/LICENSE` file belongs to the Expo template it was scaffolded from. If you plan to publish or share the project, add a license that matches how you want others to use it.

---

<p align="center">Built with ❤️ for families who want one place to stay in sync.</p>
