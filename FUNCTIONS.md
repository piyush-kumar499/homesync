# HomeSync — Complete Function Reference

> **Stack:** React Native (Expo) + Express + Prisma (SQLite/Turso)
> **Backend:** `backend/` — Express API on port 4000
> **Mobile App:** `mobile-app/` — Expo managed workflow
> **Auth:** JWT (7-day expiry) + bcrypt (password/PIN hashing)

---

## 1. QUICK START

```bash
# Backend
cd backend
npm install
npx prisma db push --accept-data-loss
npx ts-node scripts/seed.ts
npm run dev                    # starts on http://localhost:4000

# Mobile App
cd mobile-app
npm install
npx expo start                 # scan QR with Expo Go
```

**Seed credentials:**
- Owner: `+1-555-1000` / PIN: `1234` / Password: `testpass123`
- All active members: PIN: `1234`
- Invite code: `123456`

---

## 2. ENVIRONMENT VARIABLES (`backend/.env`)

| Variable | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | SQLite DB path (Prisma CLI migrations) | `file:./dev.db` |
| `TURSO_DATABASE_URL` | Turso/libSQL remote DB (runtime, overrides SQLite) | _(optional)_ |
| `TURSO_AUTH_TOKEN` | Turso auth token | _(optional)_ |
| `BREVO_API_KEY` | Brevo transactional email API key | _(optional — mock mode if empty)_ |
| `BREVO_SENDER_NAME` | Sender name for emails | `HomeSync` |
| `BREVO_SENDER_EMAIL` | Sender email for emails | |
| `RATE_LIMIT_MAX` | Max requests per 15 min per IP on public routes | `10` |
| `B2_KEY_ID` | Backblaze B2 key ID | |
| `B2_APPLICATION_KEY` | Backblaze B2 application key | |
| `B2_BUCKET_NAME` | B2 bucket name | `homesync-files` |
| `B2_BUCKET_ID` | B2 bucket ID | |
| `B2_ENDPOINT` | B2 S3 endpoint | `s3.us-east-005.backblazeb2.com` |
| `JWT_SECRET` | JWT signing secret | `change-this-in-production` |
| `PORT` | Backend port | `4000` |

---

## 3. BACKEND — Prisma Schema (`backend/prisma/schema.prisma`)

**Database:** SQLite (local dev) via `DATABASE_URL` or Turso/libSQL (remote) via `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`. Prisma driver adapters preview feature used for Turso.

### Model: `Household`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `name` | String | |
| `inviteCode` | String | **Unique** |
| `createdAt` | DateTime | Auto |
| `updatedAt` | DateTime | Auto |

Relations: users, expenses, bills, tasks, medicines, announcements, events, notifications, activityLogs, ownershipTransferRequests.

### Model: `User`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `email` | String (unique) | Email — used for OTP verification |
| `phone` | String (unique) | Login ID |
| `name` / `fullName` | String? | Display names |
| `relation` | String? | Family relation |
| `ageGroup` | String | `kid` / `adult` / `elder` |
| `avatar` | String? | Profile avatar URL |
| `householdId` | String? | FK → Household |
| `role` | String | `owner` / `coadmin` / `adult_member` / `restricted_member` / `elder_viewer` |
| `status` | String | `pending_verification` / `active` / `pending` / `rejected` |
| `emailVerified` | Boolean | Default false |
| `password` | String? | bcrypt hash, for owner login |
| `pin` | String? | bcrypt hash, for member login |
| `failedPinAttempts` | Int | Lockout counter (default 0) |
| `lockedUntil` | DateTime? | PIN lockout expiry |
| `tokenVersion` | Int | Bumped on "logout all devices" (default 0) |
| `createdById` | String? | Self-relation: who added this member |
| `createdByUser` | Relation | User who created this member |
| `membersAdded` | Relation | Users this user added |
| `pinSetBy` | String? | `"self"` or userId of who set/reset PIN |

**Auth flow:** Owner registers with email/phone/password/PIN and verifies via email OTP. After verification, owner can log in with PIN. Members request to join via invite code, verify email via OTP, and await owner approval. PIN login with 5 failed attempts = 15 min lockout. JWT includes `tokenVersion`; middleware verifies against DB on every request.

### Model: `JoinRequest`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `userId` | String (unique) | FK → User |
| `householdId` | String | FK → Household |
| `requestedRole` | String | `member` / `coadmin` / `elder_viewer` |
| `status` | String | `pending` / `approved` / `rejected` |
| `createdAt` | DateTime | Auto |
| `updatedAt` | DateTime | Auto |

Indexed on `[householdId, status]`.

### Model: `OtpToken`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `identifier` | String | Email address |
| `purpose` | String | `registration` / `pin_reset` |
| `codeHash` | String | bcrypt-hashed OTP, never plaintext |
| `attempts` | Int | Incremented on wrong attempts (default 0, max 5) |
| `expiresAt` | DateTime | 10-minute expiry |
| `createdAt` | DateTime | Auto |
| `consumedAt` | DateTime? | Set when successfully verified |
| `userId` | String? | FK → User (optional) |

Indexed on `[identifier, purpose]`, `[expiresAt]`, `[userId]`. Rate-limited: max 3 OTP sends per identifier+purpose per 15 minutes.

### Model: `OTPRequest`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `phone` | String | |
| `code` | String | 6-digit |
| `expiresAt` | DateTime | 10-minute expiry |
| `used` | Boolean | Default false |
| `createdAt` | DateTime | Auto |

### Model: `Expense`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `amount` | Float | |
| `description` | String | |
| `category` | String | groceries, bills, rent, electricity, insurance, subscriptions, misc |
| `date` | DateTime | Default now |
| `paidById` | String | FK → User |
| `splitType` | String | equal, custom, single |
| `recurrence` | String | Default "none" |
| `nextDueDate` | DateTime? | For recurring |
| `fileKey` | String? | B2 file key for photo |
| `householdId` | String | FK |
| `settled` | Boolean | Default false |
| `createdAt` | DateTime | |

Relations: shares (ExpenseShare[]), paidBy (User).

### Model: `ExpenseShare`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `expenseId` | String | FK → Expense, onDelete Cascade |
| `userId` | String | FK → User |
| `amount` | Float | |
| `paid` | Boolean | Default false |

### Model: `Bill`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `name` | String | |
| `description` | String? | |
| `amount` | Float | |
| `category` | String | electricity, rent, insurance, subscriptions, other |
| `dueDate` | DateTime | |
| `recurrence` | String | monthly, yearly, one-time |
| `nextDueDate` | DateTime? | For recurring |
| `fileKey` | String? | B2 photo key |
| `paid` | Boolean | Default false |
| `paidAt` | DateTime? | |
| `paidById` | String? | FK → User |
| `householdId` | String | FK |
| `createdById` | String | FK → User |
| `createdAt` | DateTime | |

### Model: `Task`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `title` | String | |
| `description` | String? | |
| `dueDate` | DateTime? | |
| `recurrence` | String? | daily, weekly, monthly, yearly |
| `nextDueDate` | DateTime? | |
| `rotation` | String? | JSON: `{enabled, members[], periodWeeks, lastRotated}` |
| `recurrenceParentId` | String? | For tracking clones |
| `completed` | Boolean | Default false |
| `householdId` | String | FK |
| `assigneeId` | String? | FK → User |
| `createdById` | String | FK → User |
| `createdAt` | DateTime | |

Relations: completions (TaskCompletion[]).

### Model: `TaskCompletion`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `taskId` | String | FK → Task, cascade |
| `userId` | String | FK → User |
| `date` | DateTime | Default now |
| `createdAt` | DateTime | |

### Model: `Medicine`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `name` | String | |
| `dosage` | String | |
| `timesPerDay` | Int | |
| `scheduledTimes` | String | JSON array `["08:00","14:00","20:00"]` |
| `fileKey` | String? | B2 photo |
| `recurrenceParentId` | String? | |
| `householdId` | String | FK |
| `patientId` | String | FK → User |
| `createdById` | String | FK → User |
| `active` | Boolean | Default true (soft delete) |
| `createdAt` | DateTime | |

Relations: logs (MedicineLog[]).

### Model: `MedicineLog`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `medicineId` | String | FK → Medicine, cascade |
| `userId` | String | FK → User |
| `takenAt` | DateTime | Default now |
| `scheduledTime` | String | e.g. "08:00" |
| `missed` | Boolean | Default false |

### Model: `Announcement`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `content` | String | |
| `pinned` | Boolean | Default false |
| `householdId` | String | FK |
| `authorId` | String | FK → User |
| `createdAt` | DateTime | |
| `updatedAt` | DateTime | |

Relations: readReceipts (AnnouncementReadReceipt[]).

### Model: `AnnouncementReadReceipt`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `announcementId` | String | FK → Announcement, cascade |
| `userId` | String | FK → User |
| `readAt` | DateTime | Default now |
| Unique | | `@@unique([announcementId, userId])` |

### Model: `CalendarEvent`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `title` | String | |
| `description` | String? | |
| `date` | DateTime | |
| `color` | String | Default "#4A90D9" |
| `type` | String | Default "manual" (also: bill, task, medicine) |
| `referenceId` | String? | Links to bill/task/medicine |
| `recurrence` | String | Default "none" |
| `recurrenceParentId` | String? | |
| `exceptionDates` | String? | JSON array of skipped/modified dates |
| `householdId` | String | FK |
| `createdById` | String | FK → User |
| `createdAt` | DateTime | |

### Model: `Notification`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `type` | String | expense_added, bill_due, task_assigned, announcement, ownership_transfer_vote, etc. |
| `title` | String | |
| `body` | String | |
| `data` | String? | JSON payload (e.g. `{"transferRequestId":"...", "forceRelogin": true}`) |
| `read` | Boolean | Default false |
| `dismissed` | Boolean | Default false |
| `householdId` | String | FK |
| `userId` | String | FK → User (target) |
| `createdById` | String? | FK → User (sender) |
| `createdAt` | DateTime | |

### Model: `NotificationPreference`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `userId` | String | **Unique**, FK → User, cascade |
| `billReminders` | Boolean | Default true |
| `taskReminders` | Boolean | Default true |
| `medicineReminders` | Boolean | Default true |
| `announcements` | Boolean | Default true |
| `calendarEvents` | Boolean | Default true |
| `quietHoursEnabled` | Boolean | Default false |
| `quietHoursStart` | String? | e.g. "22:00" |
| `quietHoursEnd` | String? | e.g. "07:00" |

### Model: `RecurrenceException`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `parentType` | String | "bill", "task", "expense", "calendar" |
| `parentId` | String | FK to originating recurring item |
| `skippedDate` | DateTime | |
| `createdAt` | DateTime | |

### Model: `OwnershipTransferRequest`
| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `householdId` | String | Scope |
| `initiatedById` | String | Current owner (initiator) |
| `proposedOwnerId` | String | Target user |
| `status` | String | `pending` / `tied` / `completed` / `rejected` / `cancelled` |
| `revoteCount` | Int | 0 = first round, 1 = one revote allowed |
| `votes` | String (JSON) | `[{memberId, vote:"approve"|"reject"|"pending", votedAt}]` |
| `formerOwnerPin` | String? | bcrypt hash — set during init, applied on completion |
| `newOwnerPassword` | String? | bcrypt hash — set during init, applied on completion |

**Voting rules:**
- Eligible voters = all household members EXCEPT initiator (current owner) and proposed new owner
- Vote tally runs automatically when last eligible voter votes
- Approve > Reject → roles swap (initiator → `coadmin`, target → `owner`) + credentials applied
- Reject > Approve → request rejected
- Tie (revoteCount=0) → status=`tied`, Owner can offer one revote
- Tie (revoteCount=1) → permanent rejection

### Model: `ActivityLog`
| Field | Type | Purpose |
|---|---|---|
| `id` | String (UUID) | PK |
| `householdId` | String | FK scope |
| `actorId` | String | Who did it |
| `actorName` | String | Display name |
| `actionType` | String | `ownership_transfer`, `bill_paid`, `task_completed`, `dose_logged`, `expense_added`, `announcement_added`, etc. |
| `targetId` | String? | Optional referenced entity |
| `targetName` | String? | Display name of target |
| `createdAt` | DateTime | Auto-set |

---

## 4. BACKEND — API Routes

### 4.1 Auth (`/api/auth`)

All public routes (except `/login`) are rate-limited by IP: **10 requests per 15 minutes** (configurable via `RATE_LIMIT_MAX` env var).

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| POST | `/check-availability` | `{phone, email}` | None | Checks if phone/email are available; returns `{phoneAvailable, emailAvailable}` |
| POST | `/resolve-phone` | `{phone}` | None | Returns `{exists, status?, familyName?}` based on phone lookup |
| POST | `/register-owner` | `{name, familyName, email, phone, password, pin}` | None | Creates household + owner user (status=`pending_verification`), sends OTP to email |
| POST | `/verify-registration-otp` | `{email, code}` | None | Verifies OTP, activates owner (status=`active`, `emailVerified=true`) |
| GET | `/resolve-invite-code/:code` | — | None | Validates invite code, returns `{valid, familyName?}` |
| POST | `/request-join` | `{name, email, phone, pin, inviteCode}` | None | Creates member user (status=`pending`) + JoinRequest + sends OTP |
| POST | `/verify-join-otp` | `{email, code}` | None | Verifies OTP, sets `emailVerified=true` (status stays `pending`) |
| POST | `/login` | `{phone, pin}` | None | Unified PIN login for owners + members, returns JWT. Handles lockout (5 fails → 15 min). |
| POST | `/forgot-pin` | `{phone}` | None | Sends PIN reset OTP to email, returns `{maskedEmail}` (no info leak on unknown phone) |
| POST | `/verify-pin-reset-otp` | `{phone, code}` | None | Verifies OTP, returns `{resetToken}` (JWT, 10 min expiry) |
| POST | `/reset-pin` | `{resetToken, newPin}` | None | Resets PIN using valid reset token, clears lockout |
| GET | `/me` | — | auth | Returns current user profile with household |
| PUT | `/me` | `{fullName?, relation?, ageGroup?}` | auth | Updates own profile (cannot change own role) |
| POST | `/change-pin` | `{currentPin, newPin}` | auth | Changes own PIN (current PIN required) |
| GET | `/household/members` | — | auth | Lists all household members |
| PUT | `/members/:id` | `{fullName?, relation?, ageGroup?, role?}` | auth + owner/coadmin | Updates a member's info |
| POST | `/household/leave` | — | auth | Leaves household (owner cannot leave) |
| DELETE | `/members/:id` | — | auth + owner/coadmin | Removes member + cleans up their data |
| POST | `/household/regenerate-invite` | — | auth + owner/coadmin | Generates new invite code |
| POST | `/refresh-token` | — | auth | Returns fresh JWT |
| POST | `/logout-all-devices` | — | auth | Increments `tokenVersion`, invalidating all existing JWTs |
| POST | `/unlock-member/:id` | — | auth + owner/coadmin | Clears `lockedUntil` and `failedPinAttempts` |
| GET | `/activity-log` | — | auth + owner/coadmin | Returns last 200 activity log entries for household |

**Auth flow states returned by `resolve-phone`:**

| `exists` | `status` | What the UI should show |
|---|---|---|
| `false` | — | "No account found" → Register New Family / Join a Family |
| `true` | `active` | Show PIN input + Login button |
| `true` | `pending` | Non-dismissible banner: "Awaiting owner approval" |
| `true` | `rejected` | Banner: "Request was declined" + "Try a different family" |

### 4.2 Join Requests (`/api/households/:householdId/join-requests` and `/api/join-requests/:id`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/households/:householdId/join-requests` | — | auth + owner/coadmin | Lists pending join requests with masked emails |
| POST | `/join-requests/:id/approve` | `{role}` (member/coadmin/elder_viewer) | auth + owner/coadmin | Approves request — activates user with given role |
| POST | `/join-requests/:id/reject` | — | auth + owner/coadmin | Rejects request — sets user status to `rejected` |

**Approve/reject** use atomic `updateMany` with `{status: 'pending'}` guard to prevent race conditions (returns 409 if already handled). Interactive transactions are NOT used (Turso/libSQL 5s limit).

### 4.3 Expenses (`/api/expenses`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | `?month=&year=` | auth | Lists expenses for household (optional month filter) |
| GET | `/:id` | — | auth | Get single expense with shares |
| POST | `/` | `{amount, description, category, splitType, shares?, recurrence?, fileKey?}` | auth + not restricted/elder | Creates expense; sets nextDueDate for recurring |
| PUT | `/:id` | `{amount?, description?, category?, splitType?, shares?, recurrence?, fileKey?}` | auth + owner/coadmin or paidBy | Updates expense |
| DELETE | `/:id` | — | auth + owner/coadmin or paidBy | Deletes expense + its shares |
| POST | `/:id/settle` | — | auth | Marks expense as settled |
| POST | `/:id/skip-occurrence` | — | auth | Skips next recurring occurrence (creates RecurrenceException) |
| POST | `/:id/stop-recurrence` | — | auth | Sets recurrence=none, clears nextDueDate |
| GET | `/settlements` | — | auth | Debt settlement algorithm (minimizes transactions) |
| GET | `/summary` | `?month=&year=` | auth | Monthly total + by-category breakdown |

### 4.3 Bills (`/api/bills`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | — | auth | Lists all bills |
| GET | `/:id` | — | auth | Get single bill |
| POST | `/` | `{name, amount, category, dueDate, recurrence?, fileKey?}` | auth + not restricted/elder | Creates bill (supports photo) |
| PUT | `/:id` | `{name?, amount?, category?, dueDate?, recurrence?, fileKey?}` | auth + owner/coadmin or author | Updates bill |
| PUT | `/:id/pay` | — | auth | Marks paid + advances nextDueDate for recurring |
| PUT | `/:id/unpay` | — | auth | Reverts payment status |
| POST | `/:id/skip-occurrence` | — | auth | Skips next recurring occurrence |
| POST | `/:id/stop-recurrence` | — | auth | Sets recurrence=one-time, clears nextDueDate |
| DELETE | `/:id` | — | auth + owner/coadmin or author | Deletes bill |

### 4.4 Tasks (`/api/tasks`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | — | auth | Lists all tasks with completions + assignee |
| GET | `/:id` | — | auth | Get single task with completions |
| POST | `/` | `{title, description?, dueDate?, recurrence?, assigneeId?, rotation?}` | auth + not restricted/elder | Creates task; notifies assignee; sets nextDueDate |
| PUT | `/:id` | `{title?, description?, dueDate?, recurrence?, assigneeId?, rotation?}` | auth + owner/coadmin or author | Updates task |
| POST | `/:id/complete` | — | auth | Creates completion record; advances nextDueDate for recurring |
| POST | `/:id/uncomplete` | — | auth | Removes latest completion; reverts done status |
| POST | `/:id/skip-occurrence` | — | auth | Skips next recurring occurrence |
| POST | `/:id/stop-recurrence` | — | auth | Sets recurrence=none, clears nextDueDate |
| DELETE | `/:id` | — | auth + owner/coadmin or author | Deletes task |

### 4.5 Medicines (`/api/medicines`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | — | auth | Lists active medicines with recent dose logs |
| GET | `/:id` | — | auth | Get single medicine with dose logs |
| POST | `/` | `{name, dosage, timesPerDay, scheduledTimes, patientId, fileKey?}` | auth + not restricted/elder | Creates medicine |
| PUT | `/:id` | `{name?, dosage?, timesPerDay?, scheduledTimes?, patientId?, fileKey?}` | auth + owner/coadmin or author | Updates medicine |
| POST | `/:id/log` | `{scheduledTime}` | auth | Logs a dose taken |
| DELETE | `/log/:logId` | — | auth | Reverts a dose log |
| DELETE | `/:id` | — | auth + owner/coadmin or author | Soft-deletes (sets `active=false`) |

### 4.6 Announcements (`/api/announcements`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | — | auth | Lists announcements (pinned first) |
| GET | `/:id` | — | auth | Get single announcement with read receipts |
| POST | `/` | `{content, pinned?}` | auth + not restricted/elder | Posts announcement; notifies all members |
| PUT | `/:id` | `{content?}` | auth + owner/coadmin or author | Edit announcement content |
| PUT | `/:id/pin` | — | auth | Pins/unpins announcement |
| POST | `/:id/viewed` | — | auth | Marks announcement as viewed by current user (legacy) |
| POST | `/:id/read` | — | auth | Create read receipt (upsert, never overwrites readAt) |
| GET | `/:id/read-receipts` | — | auth | Get read receipts list + counts |
| DELETE | `/:id` | — | auth + owner/coadmin or author | Deletes announcement |

### 4.7 Calendar (`/api/calendar`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | `?month=&year=` | auth | Returns calendar events + bills/tasks/medicines as typed events |
| POST | `/` | `{title, description?, date, color?, type?}` | auth + not restricted/elder | Creates manual calendar event |
| DELETE | `/:id` | — | auth + owner/coadmin or author | Deletes event |

### 4.8 Notifications (`/api/notifications`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | — | auth | Last 50 undismissed notifications for current user |
| GET | `/unread-count` | — | auth | Count of unread + undismissed notifications |
| PUT | `/:id/read` | — | auth | Marks single notification as read (does NOT dismiss) |
| PUT | `/read-all` | — | auth | Marks all as read |
| PUT | `/:id/dismiss` | — | auth | Sets `dismissed=true`, hides from list |

### 4.9 Notification Preferences (`/api/notification-preferences`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| GET | `/` | — | auth | Returns current user's NotificationPreference (creates default if none) |
| PUT | `/` | `{billReminders?, taskReminders?, medicineReminders?, announcements?, calendarEvents?, quietHoursEnabled?, quietHoursStart?, quietHoursEnd?}` | auth | Updates notification preferences |

### 4.10 Ownership Transfer (`/api/transfer-ownership/*`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| POST | `/initiate` | `{targetUserId, password, newPin, newOwnerPassword}` | auth + owner | Creates transfer request; notifies eligible voters |
| GET | `/active` | — | auth | Returns active request with vote tallies; auto-drops removed members |
| POST | `/:id/vote` | `{vote}` ("approve" or "reject") | auth | Casts vote; auto-runs tally when last voter votes |
| POST | `/:id/revote` | — | auth + owner | Resets all votes to pending (only when tied, once per request) |
| POST | `/:id/cancel` | — | auth + owner | Cancels the request |

**Voting flow:**
1. Owner calls `POST /initiate` with target, their password, new PIN (for themselves), new password (for target)
2. Eligible voters get notifications, visit TransferOwnership screen, vote approve/reject
3. When last voter votes, `runTally()` auto-executes:
   - **Approve wins** → old owner gets `pin=formerOwnerPin` + role=coadmin; new owner gets `password=newOwnerPassword` + role=owner
   - **Reject wins** → status=rejected
   - **Tie (first)** → status=tied; owner notified; "Offer Revote" button appears
   - **Tie (second)** → status=rejected permanently

### 4.11 Uploads (`/api/uploads`)

| Method | Path | Params | Auth | What it does |
|---|---|---|---|---|
| POST | `/presign` | `{fileType, context?}` | auth | Generates presigned B2 upload URL. Returns `{uploadUrl, fileKey}`. Context is folder prefix (e.g. expenses/, medicines/). |

### 4.12 Health (`/api/health`)
- `GET /api/health` → `{ status: 'ok', timestamp }`

---

## 5. BACKEND — Services

### `src/services/auth.ts`
| Function | Params | Returns | What it does |
|---|---|---|---|
| `generateOTP()` | — | `string` | 6-digit random code |
| `generateInviteCode()` | — | `string` | 6-digit random code |
| `signToken(userId)` | `string` | `string` (JWT) | Signs JWT `{userId, tokenVersion}`, 7d expiry |
| `signTokenWithVersion(userId, tv)` | `string, number` | `string` (JWT) | Signs JWT with given `tokenVersion` |
| `verifyToken(token)` | `string` | `{userId, tokenVersion} \| null` | Decodes/verifies JWT |
| `hashPassword(password)` | `string` | `Promise<string>` | bcrypt with salt rounds 10 |
| `comparePassword(pw, hash)` | `string, string` | `Promise<boolean>` | bcrypt compare |
| `checkAvailability(phone, email)` | `string, string` | `{phoneAvailable, emailAvailable}` | Checks uniqueness of phone and email |
| `resolvePhone(phone)` | `string` | `{exists, status?, familyName?}` | Looks up user by phone, returns login flow info |
| `registerOwner(data)` | `{name, familyName, email, phone, password, pin}` | `{userId}` | Creates household + User(role=owner, status=pending_verification), sends OTP |
| `verifyRegistrationOtp(email, code)` | `string, string` | `void` | Verifies OTP → sets emailVerified=true, status=active |
| `verifyJoinOtp(email, code)` | `string, string` | `void` | Verifies OTP → sets emailVerified=true (keeps status=pending) |
| `requestJoin(data)` | `{name, email, phone, pin, inviteCode}` | `{userId}` | Creates User(status=pending) + JoinRequest, sends OTP |
| `login(phone, pin)` | `string, string` | `{token, user}` | Unified PIN login for owners + members. Handles lockout/status checks. |
| `forgotPin(phone)` | `string` | `{maskedEmail}` | Sends OTP to user's email for PIN reset |
| `verifyPinResetOtp(phone, code)` | `string, string` | `{resetToken}` | Verifies OTP, returns short-lived JWT (reset token) |
| `resetPin(resetToken, newPin)` | `string, string` | `void` | Validates reset token, sets new PIN, clears lockout, bumps tokenVersion |
| `getJoinRequests(householdId)` | `string` | `JoinRequest[]` | Lists pending join requests with user info |
| `approveJoinRequest(requestId, role)` | `string, string` | `void` | Atomic updateMany(status=pending → approved), activates user |
| `rejectJoinRequest(requestId)` | `string` | `void` | Atomic updateMany(status=pending → rejected), deactivates user |

### `src/services/activityLog.ts`
| Function | Params | What it does |
|---|---|---|
| `logActivity(params)` | `{householdId, actorId, actorName, actionType, targetId?, targetName?}` | Creates ActivityLog record; silently returns if householdId is null; silently catches and logs errors |

### `src/services/notifications.ts`
| Function | Params | What it does |
|---|---|---|
| `createNotification(params)` | `{type, title, body, data?, householdId, userId, createdById?}` | Creates single notification record (stringifies `data` to JSON) |
| `notifyAllHouseholdMembers(householdId, type, title, body, data?, excludeUserId?)` | Various | Fetches all household members (minus excludeUserId), creates a notification for each |

### `src/services/recurrence.ts` (Recurrence Engine)
| Function | Params | Returns | What it does |
|---|---|---|---|
| `computeNextDate(currentDate, recurrence)` | `Date, string` | `Date \| null` | Calculates next occurrence: daily (+1d), weekly (+7d), monthly (+1mo), yearly (+1yr). Returns null for none/one-time. |
| `processRecurringItems()` | none | `Promise<void>` | Finds expenses/bills/tasks whose nextDueDate has passed; creates clone with recurrence='none'; respects skip exceptions; advances nextDueDate; resets task completed to false |
| `initializeNextDueDates()` | none | `Promise<void>` | Startup init — finds all recurring items missing nextDueDate and computes one |
| `hasException(parentType, parentId, date)` | `string, string, Date` | `Promise<boolean>` | Internal — checks RecurrenceException table for given parent+date |

**Lifecycle:** On server start → `initializeNextDueDates()` → `processRecurringItems()`. Then every 60 minutes via `setInterval` → `processRecurringItems()`. Errors are caught and logged as non-fatal.

### `src/lib/storage.ts` (Backblaze B2)
| Function | Params | Returns | What it does |
|---|---|---|---|
| `getUploadUrl(key, contentType)` | `string, string` | `Promise<string>` | Generates presigned S3 upload URL (15 min expiry) |
| `getDownloadUrl(key)` | `string` | `Promise<string>` | Generates presigned download URL (2 hour expiry) |
| `deleteFile(key)` | `string` | `Promise<void>` | Deletes a file from the B2 bucket |

### `src/lib/prisma.ts`
Creates PrismaClient with dual backend support: if `TURSO_DATABASE_URL` is set, uses `@libsql/client` + `PrismaLibSQL` adapter; otherwise uses standard local SQLite. Singleton via `getPrisma()`.

### `src/middleware/auth.ts`
| Export | What it does |
|---|---|
| `AuthRequest` | Extended `Request` with `userId?: string` |
| `authenticate` | Middleware: extracts Bearer token → `verifyToken()` → checks `tokenVersion` against DB → sets `req.userId` → calls `next()` |
| `verifyTokenVersion(userId, tokenVersionInJwt)` | Verifies JWT's tokenVersion against DB User.tokenVersion |

### `backend/src/index.ts` (Server Entry)
| Feature | Detail |
|---|---|
| CORS | Enabled for all origins |
| JSON limit | `10mb` |
| Express middleware | cors, express.json, route mounting |
| On startup | `initializeNextDueDates()` → `processRecurringItems()` |
| Background interval | `processRecurringItems()` every 60 minutes |
| Unhandled rejection handler | Logged as non-fatal |
| Port | Configurable via `PORT` env var (default 4000) |

---

## 6. SEED DATA (`backend/scripts/seed.ts`)

Run with: `cd backend && npx ts-node scripts/seed.ts`

### Users

| Phone | Name | Role | Status | Email | PIN |
|---|---|---|---|---|---|
| +1-555-1000 | John Smith | **owner** | active | john.smith@smithfamily.com | `1234` |
| +1-555-1001 | Sarah Smith | **coadmin** | active | sarah.smith1@smithfamily.com | `1234` |
| +1-555-1002 | Mike Smith | adult_member | active | mike.smith2@smithfamily.com | `1234` |
| +1-555-1003 | Emily Smith | adult_member | active | emily.smith3@smithfamily.com | `1234` |
| +1-555-1004 | James Smith | adult_member | active | james.smith4@smithfamily.com | `1234` |
| +1-555-1005 | Lily Smith | restricted_member | active | lily.smith5@smithfamily.com | `1234` |
| +1-555-1006 | Grandpa Joe | elder_viewer | active | grandpa.joe6@smithfamily.com | `1234` |
| +1-555-1007 | Pending User | adult_member | pending_verification | pending.user7@smithfamily.com | n/a |
| +1-555-1008 | Awaiting Member | adult_member | pending | awaiting.member8@smithfamily.com | `1234` |
| +1-555-1009 | Rejected User | adult_member | rejected | rejected.user9@smithfamily.com | `1234` |
| +1-555-1010 | Anna Smith | adult_member | active | anna.smith10@smithfamily.com | `1234` |

**Household:** Smith Family (invite code: `123456`)
**Owner password:** `testpass123`

### Sample Data Created

| Entity | Count | Details |
|---|---|---|
| Expenses | 10 | groceries, bills, rent, misc (with equal shares) |
| Bills | 7 | electricity, rent, internet, water, insurance, subscriptions |
| Tasks | 8 | household chores (some completed) |
| Medicines | 3 | with medication logs |
| Announcements | 3 | with read receipts |
| Calendar Events | 5 | dinners, appointments, trash, bills |
| Notifications | 3 | expense, bill due, task assigned |
| Activity Logs | 4 | household created, member added, expense added, bill paid |
| Notification Preferences | 7 | one per active user |
| Join Requests | 2 | one pending (+1-555-1008), one rejected (+1-555-1009) |

---

## 7. BACKEND — TEST SUITE (`backend/scripts/test-auth.ts`)

Run with: `npx ts-node scripts/test-auth.ts`

The test suite covers 42 scenarios across 5 test groups:

### Test 1: Registration (Owner) — 9 tests
- `check-availability`, `register-owner`, duplicate rejection, wrong OTP, user status check, correct OTP (seeded), activation, login, invite code

### Test 2: Join Family — 6 tests
- Resolve valid/invalid invite code, `request-join`, status check, OTP verify, login blocked for pending user

### Test 3: Owner/Co-admin approval — 6 tests
- List requests, approve (with role assignment and notification/activity verification), login as approved member, reject (with notification), race condition double-approve 409

### Test 4: PIN reset self-service — 7 tests
- `forgot-pin` (existing/non-existing phone), OTP verify, `reset-pin`, re-login with new PIN, old PIN fails, `forgot-pin` for member

### Test 5: Cross-cutting — 5 tests
- Rate limiting (120 requests to trigger 429), OTP resend cooldown, OTP per-identifier rate limit, `check-availability` duplicate detection, removed routes return 404

**Verification:** Check that all tests pass, no 408/409 timeouts, no 401/403 unexpected errors.

---

## 8. FRONTEND — Screens (`mobile-app/src/screens/`)

### 8.1 `LoginScreen.tsx`
- **Purpose:** Phone → resolve-phone → PIN → login
- **Flow:**
  1. Phone input → debounced call to `resolvePhone()` on text change (500ms)
  2. Based on response:
     - `exists: false` → inline "No account found" with Register/Join links
     - `status: active` → reveal PIN input + Login button + Forgot PIN link
     - `status: pending` → non-dismissible banner: "awaiting approval from {familyName}"
     - `status: rejected` → banner with "Try a different family" button
  3. Login handles lockout: shows countdown timer + disables PIN input until `lockedUntil`
- **Sections:** "New here?" → Register New Family / Join a Family buttons
- **Calls:** `authApi.resolvePhone()`, `authApi.login()`

### 8.2 `OwnerRegisterScreen.tsx`
- **Purpose:** Register new household owner
- **Fields:** Full Name, Family Name, Email, Phone, Password, Confirm Password
- **PIN section:** Collapsed "Set PIN" → opens PinModal (PIN + Confirm + Save)
- **Validation:** Debounced `checkAvailability` on Email/Phone blur (800ms)
- **Submit:** Calls `register-owner` → navigates to OTP with `purpose: 'registration'`
- **Error handling:** Inline field errors + dismissible banner for API errors
- **Calls:** `authApi.checkAvailability()`, `authApi.registerOwner()`

### 8.3 `JoinFamilyScreen.tsx`
- **Purpose:** Request to join an existing household
- **Fields:** Full Name, Email, Phone
- **Invite Code section:** Collapsed → opens modal with single input → debounced `resolve-invite-code/:code` (500ms) → green checkmark (valid) or red X (invalid)
- **PIN section:** Collapsed "Set PIN" → PinModal
- **Confirm button** in invite modal only enabled when code resolves as valid
- **Submit:** Calls `request-join` → navigates to OTP with `isJoinFlow: true`
- **Calls:** `authApi.resolveInviteCode()`, `authApi.requestJoin()`

### 8.4 `OTPScreen.tsx`
- **Purpose:** Email OTP verification (shared across registration, join, PIN reset)
- **Features:** 6-box OTP input with auto-advance, 10-minute expiry countdown, 60-second resend cooldown
- **Purpose-based routing after verification:**
  - `purpose: 'registration'` (owner) → `verify-registration-otp` → navigate to Login
  - `isJoinFlow: true` (member) → `verify-join-otp` → navigate to JoinConfirmation
  - `purpose: 'pin_reset'` → `verify-pin-reset-otp` → navigate to SetNewPin with resetToken
- **Calls:** `authApi.verifyRegistrationOtp()`, `authApi.verifyJoinOtp()`, `authApi.verifyPinResetOtp()`

### 8.5 `ForgotPinScreen.tsx`
- **Purpose:** Request PIN reset code
- **Fields:** Phone (pre-filled from Login screen), "Send Reset Code" button
- **Flow:** Calls `forgot-pin` → shows masked email → navigates to OTP with `purpose: 'pin_reset'`
- **Calls:** `authApi.forgotPin()`

### 8.6 `SetNewPinScreen.tsx`
- **Purpose:** Set new PIN after OTP verification
- **Fields:** New PIN + Confirm PIN + "Save PIN" button
- **Submit:** Calls `reset-pin {resetToken, newPin}`
- **Error handling:** Expired token → show error + "Restart Reset Process" button
- **Calls:** `authApi.resetPin()`

### 8.7 `JoinConfirmationScreen.tsx`
- **Purpose:** Post-join success screen
- **Content:** "Your request has been sent to the family." + single "Back to Login" button
- No API calls

### 8.8 `JoinRequestsScreen.tsx`
- **Purpose:** Approve/reject join requests (owner/co-admin only)
- **Features:**
  - Lists pending requests: Name, Phone, Masked Email, "X min ago"
  - **Approve** → role picker modal (Member / Co-admin / Elder Viewer radio buttons) + "Confirm Approval"
  - **Reject** → confirmation dialog
  - Optimistic removal from local list on success
  - Handles 409 (already handled) — refreshes list + shows message
- **Empty state:** Icon + "No pending requests"
- **Calls:** `authApi.getJoinRequests()`, `authApi.approveJoinRequest()`, `authApi.rejectJoinRequest()`

### 8.9 `HomeScreen.tsx`
- **Purpose:** Dashboard showing summary stats, quick actions, active transfer banner, unread announcements, pending medicines
- **Sections:** Welcome greeting (user name + household), summary cards (total spending, bills due, active tasks, medicines), quick action buttons (Add Expense/Bill/Task), announcements preview, active ownership transfer banner
- **Data loading:** Silent fetch on mount + focus listener (no full-page loader). Fetches from all 6 APIs simultaneously via `Promise.all` with per-call `.catch()` fallbacks.
- **Navigation:** `AddExpense`, `AddTask`, `AddBill`, `Settlements`, `TransferOwnership`, `Board`
- **Permission-gated:** Some data hidden for restricted_member; elder-friendly theme

### 8.10 `ProfileScreen.tsx`
- **Purpose:** Onboarding step — set name and age group after first login
- **Fields:** Name input, ageGroup chips (kid/adult/elder with icons)
- **Calls:** `authApi.updateProfile()` → navigates to `Household`

### 8.11 `HouseholdScreen.tsx`
- **Purpose:** View/manage household members
- **Sections:** Header card (household name, invite code with copy), admin actions (transfer ownership, regenerate invite code, activity log), member list with avatars + roles, PIN reset (admin only), leave household (non-owner)
- **Calls:** `authApi.getMembers()`, `authApi.resetPin()`, `authApi.leaveHousehold()`, `authApi.regenerateInvite()`

### 8.12 `AddMemberScreen.tsx`
- **Purpose:** Add new member (owner/coadmin only)
- **Fields:** fullName, relation (chips), ageGroup (chips), role (radio with descriptions), phone, PIN + confirm
- **Validation:** All required; PIN 4-6 digits; phone unique
- **Calls:** `authApi.addMember()`

### 8.13 `MemberEditScreen.tsx`
- **Purpose:** Edit existing member info
- **Sections:** Header with avatar, form (name, relation chips, ageGroup chips, role radio), save button, PIN reset section, remove member button (with cascading data cleanup warning)
- **Calls:** `authApi.updateMember()`, `authApi.resetPin()`, `authApi.deleteMember()`

### 8.14 `EditProfileScreen.tsx`
- **Purpose:** Edit own name, relation, age group
- **Fields:** Avatar circle with initial, name input, relation chips (+ custom "Other" text input), ageGroup chips
- **Calls:** `authApi.updateProfile()`

### 8.15 `ExpensesScreen.tsx`
- **Purpose:** View monthly expenses with summary
- **Sections:** Summary card (total spending + category breakdown with icons), action buttons (Add Expense + Settlements), search bar, expense list with category icons, paid-by, date, amount; kebab menu per-item
- **Data loading:** Skeleton on initial mount only. Silent background refresh on focus (no full-page spinner). Pull-to-refresh with small spinner. Optimistic delete/skip/stop updates (instant UI, rollback on failure).
- **Kebab menu actions:** Edit (owner/coadmin/payer), Skip this one (recurring), Stop recurrence (recurring), Delete
- **Calls:** `expenseApi.getAll()`, `expenseApi.getSummary()`, `expenseApi.delete()`, `expenseApi.skipOccurrence()`, `expenseApi.stopRecurrence()`

### 8.16 `AddExpenseScreen.tsx`
- **Purpose:** Create new expense
- **Fields:** amount, description, category (chips with icons), split type (equal/custom/single), custom shares per member (if custom), recurrence (chips), photo attachment (ImagePicker + uploadPhotoToB2)
- **Calls:** `expenseApi.create()`, `authApi.getMembers()`

### 8.17 `EditExpenseScreen.tsx`
- **Purpose:** Edit existing expense
- **Fields:** Same as AddExpense but pre-filled with existing expense data (including custom shares)
- **Calls:** `expenseApi.update()`, `authApi.getMembers()`

### 8.18 `ExpenseDetailScreen.tsx`
- **Purpose:** View expense details with settle action + receipt photo
- **Sections:** Amount header with category badge, detail rows (description, paidBy, date, recurrence, settled status), shares list with per-person amounts, receipt photo with tap-to-zoom (ZoomableImage), Edit button, Mark as Settled button or settled badge
- **Data loading:** Silent refresh on focus (no full-page spinner)
- **Zoomable:** Photo opens fullscreen modal with pinch-to-zoom, double-tap, pan
- **Calls:** `expenseApi.getById()`, `expenseApi.settle()`

### 8.19 `BillsScreen.tsx`
- **Purpose:** View/manage bills
- **Features:** Search bar, bill cards with color-coded left border + status badge (green=paid, red=overdue, yellow=due-soon), Pay Now / Mark Unpaid buttons, kebab menu per-item
- **Data loading:** Skeleton on initial mount only. Silent refresh on focus. Pull-to-refresh. Optimistic pay/unpay/delete/skip/stop.
- **Kebab menu actions:** Edit (owner/coadmin/author), Skip this one (recurring), Stop recurrence (recurring), Delete
- **Calls:** `billApi.getAll()`, `billApi.pay()`, `billApi.unpay()`, `billApi.skipOccurrence()`, `billApi.stopRecurrence()`, `billApi.delete()`

### 8.20 `AddBillScreen.tsx`
- **Purpose:** Create new bill
- **Fields:** name, amount, category (chips with icons), recurrence (chips: monthly/yearly/one-time), due date (DatePickerField), photo attachment (ImagePicker + uploadPhotoToB2)
- **Calls:** `billApi.create()`

### 8.21 `EditBillScreen.tsx`
- **Purpose:** Edit existing bill
- **Fields:** Same as AddBill but pre-filled with existing bill data
- **Calls:** `billApi.update()`

### 8.22 `BillDetailScreen.tsx`
- **Purpose:** View bill details with receipt photo
- **Sections:** Amount header with status badge (paid/overdue/due-soon), detail rows (name, category, due date, recurrence, creator, payer, paid-at), photo with tap-to-zoom (ZoomableImage)
- **Data loading:** Silent refresh on focus
- **Calls:** `billApi.getById()`

### 8.23 `TasksScreen.tsx`
- **Purpose:** View/manage household tasks
- **Features:** Search bar, filter chips (All/Active/Completed), task cards with completion checkbox, task info (title, description, assignee, recurrence, due date), action buttons (Mark Done / Reopen), kebab menu per-item
- **Data loading:** Skeleton on initial mount only. Silent refresh on focus. Pull-to-refresh. Optimistic complete/uncomplete/delete/skip/stop.
- **Kebab menu actions:** Edit, Skip this one (recurring), Stop recurrence (recurring), Delete
- **Calls:** `taskApi.getAll()`, `taskApi.complete()`, `taskApi.uncomplete()`, `taskApi.skipOccurrence()`, `taskApi.stopRecurrence()`, `taskApi.delete()`

### 8.24 `AddTaskScreen.tsx`
- **Purpose:** Create new task
- **Fields:** title, description, recurrence (chips), assignee (member chips), optional due date (DatePickerField), weekly rotation toggle
- **Calls:** `taskApi.create()`, `authApi.getMembers()`

### 8.25 `EditTaskScreen.tsx`
- **Purpose:** Edit existing task
- **Fields:** Same as AddTask but pre-filled with existing task data
- **Calls:** `taskApi.update()`, `authApi.getMembers()`

### 8.26 `TaskDetailScreen.tsx`
- **Purpose:** View task details with completion history
- **Sections:** Header with status circle (active/completed), detail rows (description, createdBy, assignee, recurrence, due date, last completed, rotation JSON), completion history list
- **Data loading:** Silent refresh on focus
- **Calls:** `taskApi.getById()`

### 8.27 `MedicinesScreen.tsx`
- **Purpose:** View/manage medicines with dose logging
- **Features:** Medicine cards (name, dosage, patient badge with age color), scheduled time chips (pending/grey or taken/green), tap time chip to log/revert dose, kebab menu per-item
- **Data loading:** Skeleton on initial mount only. Silent refresh on focus. Pull-to-refresh. Optimistic delete.
- **Kebab menu actions:** Edit, Delete
- **Calls:** `medicineApi.getAll()`, `medicineApi.log()`, `medicineApi.revertLog()`, `medicineApi.delete()`

### 8.28 `AddMedicineScreen.tsx`
- **Purpose:** Create new medicine
- **Fields:** name, dosage, timesPerDay, scheduledTimes (comma-separated times), patient (member chips), photo attachment (ImagePicker + uploadPhotoToB2)
- **Calls:** `medicineApi.create()`, `authApi.getMembers()`

### 8.29 `EditMedicineScreen.tsx`
- **Purpose:** Edit existing medicine
- **Fields:** Same as AddMedicine but pre-filled with existing data
- **Calls:** `medicineApi.update()`, `authApi.getMembers()`

### 8.30 `MedicineDetailScreen.tsx`
- **Purpose:** View medicine details with dose progress
- **Sections:** Header with icon, name, dosage; progress bar (doses taken today / total); detail rows (patient, timesPerDay, scheduled times, status, createdBy); dose log history with taken/missed indicators; photo with tap-to-zoom (ZoomableImage)
- **Data loading:** Silent refresh on focus
- **Calls:** `medicineApi.getById()`

### 8.31 `AnnouncementsScreen.tsx` (Board tab)
- **Purpose:** View and post announcements
- **Features:** Composer card (text input + "Post to Board" button, permission-gated), announcement cards with author avatar+name+date, pinned badge, content, read receipt count, unread "New" badge, delete button
- **Data loading:** Skeleton on initial mount only. Pull-to-refresh. Optimistic post (prepend saved item to list) + optimistic delete.
- **Calls:** `announcementApi.getAll()`, `announcementApi.create()`, `announcementApi.delete()`

### 8.32 `AnnouncementDetailScreen.tsx`
- **Purpose:** View full announcement with read receipts
- **Sections:** Author + date + pinned badge, full content, pin/unpin button (owner/coadmin), edit button → modal with text input, read receipts list with timestamps + "All read" badge
- **Calls:** `announcementApi.getById()`, `announcementApi.getReadReceipts()`, `announcementApi.pin()`, `announcementApi.update()`, `announcementApi.markRead()`

### 8.33 `CalendarScreen.tsx`
- **Purpose:** View calendar with events from all sources
- **Features:** `react-native-calendars` with multi-dot marking (blue=manual, red=bill, green=task), event list for selected date, add event modal (title + TimePickerField), search bar for events, delete manual events
- **Data loading:** Skeleton on initial mount only. Pull-to-refresh. Optimistic delete. Silent refetch after add.
- **Calls:** `calendarApi.getAll()`, `calendarApi.create()`, `calendarApi.delete()`

### 8.34 `SettingsScreen.tsx`
- **Purpose:** Account and app settings
- **Sections:** Profile info (name, phone, role, age group, relation), Household info (name, invite code), Security (Change PIN modal with 3 fields + 4-6 digit validation), Preferences (links to NotificationPreferences, ExportData), Account (Leave Household for non-owner, Log Out), Elder help section ("Call a Family Member" button)
- **Calls:** `authApi.changePin()`, `authApi.leaveHousehold()`, `authApi.logoutAllDevices()`

### 8.35 `NotificationPreferencesScreen.tsx`
- **Purpose:** Toggle notification categories and quiet hours
- **Categories:** billReminders, taskReminders, medicineReminders, announcements, calendarEvents (with icons)
- **Quiet hours:** Enable toggle, start time + end time text inputs (HH:MM format)
- **Calls:** `notificationApi.getPreferences()`, `notificationApi.updatePreferences()`

### 8.36 `ActivityLogScreen.tsx`
- **Purpose:** View activity log for household
- **Features:** Groups logs by date (Today / Yesterday / This week / Older), human-readable descriptions via `formatActivityDescription()`, icon per action type, loading skeleton
- **Calls:** `authApi.getActivityLog()`

### 8.37 `ExportDataScreen.tsx`
- **Purpose:** Export all household data as JSON file
- **Flow:** Fetches all data simultaneously → writes to `expo-file-system` → shares via `expo-sharing`
- **Calls:** All 7 API getAll methods

### 8.38 `SettlementsScreen.tsx`
- **Purpose:** View debt balances and settlement transactions
- **Sections:** Balance list (member + positive/negative amount), transaction list (arrow flow: from → to → amount), "All settled" state
- **Calls:** `expenseApi.getSettlements()`, `authApi.getMembers()`

### 8.39 `TransferOwnershipScreen.tsx`
- **Purpose:** Initiate ownership transfer vote OR view/participate in active vote
- **Initiation mode (no active request):** Select target member from list → confirmation modal with 4 fields: current password, new PIN for self, new password for target, "TRANSFER" text confirmation
- **Voting mode (active request):** Vote tally cards (Approve/Reject/Pending), voter list with current user highlighted, Approve/Reject buttons (if eligible), "Offer Revote" button (owner only, when tied), "Cancel Transfer Request" button (owner only), tie banner, revote badge
- **Calls:** `authApi.getActiveTransfer()`, `authApi.initiateTransfer()`, `authApi.voteTransfer()`, `authApi.revoteTransfer()`, `authApi.cancelTransfer()`, `authApi.getMembers()`

---

## 9. FRONTEND — Components (`mobile-app/src/components/`)

### `PinModal.tsx`
- **Props:** `visible`, `onClose`, `onSave(pin)`, `title?` (default "Set PIN")
- **Fields:** PIN (4–6 digits, SecureTextEntry) + Confirm PIN + Save button
- **Validation:** PIN length 4–6, PIN === Confirm PIN
- **Used by:** `OwnerRegisterScreen`, `JoinFamilyScreen`

### `AnimatedPressable.tsx`
- **Props:** `onPress`, `style?`, `children`, `disabled?`
- **Behavior:** Animated spring scale to 0.96 on press-in, back to 1.0 on press-out
- **Used by:** Nearly every interactive element

### `LoadingButton.tsx`
- **Props:** `onPress`, `title`, `loading` (shows ActivityIndicator), `disabled`, `style`, `variant` (primary/danger/outline/success/ghost), `icon` (optional ReactNode)
- **Used by:** Nearly every screen with form submissions

### `CardActionsMenu.tsx`
- **Props:** `visible`, `onClose`, `actions[]` (label, icon, onPress, color?), `anchorRect?` (position near anchor)
- **Behavior:** Absolute positioned modal near anchor. Auto-positions below or above based on screen space.
- **Used by:** All list screens (Expenses, Bills, Tasks, Medicines) for edit/delete/skip menus

### `DatePickerField.tsx`
- **Props:** `value: Date`, `onChange: (Date) => void`, `label?: string`
- **Renders:** Label + formatted date + calendar icon → opens `DateTimePicker` (mode="date")
- **Platform:** Shows picker inline on Android, modal on iOS

### `TimePickerField.tsx`
- **Props:** `value: Date`, `onChange: (Date) => void`, `label?: string`
- **Renders:** Label + formatted time + clock icon → opens `DateTimePicker` (mode="time")

### `NotificationBell.tsx`
- **Props:** None (uses `useNavigation` + `useAuthStore`)
- **Behavior:** Polls `notificationApi.getUnreadCount()` every 45 seconds; AppState listener pauses/resumes on background/foreground; periodic role consistency check every 3rd poll via `/api/auth/me`
- **Tap handler:** Marks read + navigates based on `NOTIFICATION_SCREENS` map; checks `data.forceRelogin` → logs out if true
- **Dismiss:** Each notification has an ✕ button; active ownership types hide ✕ while transfer is pending; terminal types always show ✕
- **Renders:** Bell icon with animated pulse + badge → modal dropdown with notification list

### `ProfileDropdown.tsx`
- **Props:** None (uses `useAuthStore`, `useNavigation`)
- **Renders:** Avatar initial button → modal dropdown with: profile header, menu items (Add Member, Manage Members, **Join Requests** with pending badge count, Settings), Logout (red)
- **Badge count:** Fetches join request count from getJoinRequests on focus (owner/coadmin only)

### `ZoomableImage.tsx`
- **Props:** `uri: string`, `onClose: () => void`
- **Behavior:** Fullscreen image viewer with pinch-to-zoom (0.5x–5x), pan when zoomed, double-tap to toggle 1x/3x zoom, close button top-right
- **Implementation:** Uses React Native `PanResponder` with multi-touch distance tracking + `Animated.Value` transforms
- **Used by:** ExpenseDetailScreen, BillDetailScreen, MedicineDetailScreen

### Skeleton Components (`components/skeletons/`)
All share a base `Skeleton.tsx` with pulsing opacity animation (0.3 → 0.7 → 0.3 loop, ~1.8s cycle). Variants:

| Component | Props | Purpose |
|---|---|---|
| `SkeletonBox` | `width, height, borderRadius, margin*` | Simple placeholder |
| `SkeletonCard` | none | Card with icon + text line |
| `SkeletonImage` | `width?, height?, borderRadius?` | Image placeholder |
| `SkeletonDashboardStats` | none | 2x2 grid of stat cards (HomeScreen) |
| `SkeletonExpenseSummary` | none | Summary header + category rows |
| `SkeletonListScreen` | `count?` (default 6) | Generic list items |
| `SkeletonNotifications` | `count?` (default 5) | Notification items |
| `SkeletonMemberList` | `count?` (default 6) | Member list with avatars |
| `SkeletonDetailScreen` | `hasImage?` | Detail screen header + rows |
| `SkeletonActivityLog` | `count?` (default 5) | Activity log items |
| `SkeletonAnnouncements` | `count?` (default 4) | Announcement cards |
| `SkeletonCalendar` | none | Calendar + event skeletons |

---

## 10. FRONTEND — Navigation (`AppNavigator.tsx`)

### Auth Stack (unauthenticated)
| Route Name | Screen |
|---|---|
| `Login` | `LoginScreen` |
| `OwnerRegister` | `OwnerRegisterScreen` |
| `JoinFamily` | `JoinFamilyScreen` |
| `OTP` | `OTPScreen` |
| `ForgotPin` | `ForgotPinScreen` |
| `SetNewPin` | `SetNewPinScreen` |
| `JoinConfirmation` | `JoinConfirmationScreen` |

### Onboarding / Member Stack (authenticated, no household — or owner/co-admin only screens)
| Route Name | Screen |
|---|---|
| `Profile` | `ProfileScreen` |
| `Household` | `HouseholdScreen` |
| `JoinRequests` | `JoinRequestsScreen` |

### Main Stack (authenticated, with household)
| Tab Name | Screen | Icon | Restricted |
|---|---|---|---|
| `Home` | `HomeScreen` | `home` | — |
| `Expenses` | `ExpensesScreen` | `wallet` | Hidden for restricted_member |
| `Bills` | `BillsScreen` | `receipt` | Hidden for restricted_member |
| `Tasks` | `TasksScreen` | `checkmark-circle` | — |
| `Health` | `MedicinesScreen` | `medkit` | — |
| `Board` | `AnnouncementsScreen` | `megaphone` | — |
| `Calendar` | `CalendarScreen` | `calendar` | — |

### Stack Screens (navigated from tabs)
| Route Name | Screen | Header Title |
|---|---|---|
| `ExpenseDetail` | ExpenseDetailScreen | Expense Details |
| `AddExpense` | AddExpenseScreen | Add Expense |
| `EditExpense` | EditExpenseScreen | Edit Expense |
| `Settlements` | SettlementsScreen | Settle Up |
| `BillDetail` | BillDetailScreen | Bill Details |
| `AddBill` | AddBillScreen | Add Bill |
| `EditBill` | EditBillScreen | Edit Bill |
| `TaskDetail` | TaskDetailScreen | Task Details |
| `AddTask` | AddTaskScreen | Add Task |
| `EditTask` | EditTaskScreen | Edit Task |
| `MedicineDetail` | MedicineDetailScreen | Health Details |
| `AddMedicine` | AddMedicineScreen | Add Medicine |
| `EditMedicine` | EditMedicineScreen | Edit Medicine |
| `AnnouncementDetail` | AnnouncementDetailScreen | Announcement |
| `Settings` | SettingsScreen | Settings |
| `EditProfile` | EditProfileScreen | Edit Profile |
| `AddMember` | AddMemberScreen | Add Member |
| `MemberEdit` | MemberEditScreen | Edit Member |
| `Household` | HouseholdScreen | Household |
| `TransferOwnership` | TransferOwnershipScreen | Transfer Ownership |
| `ActivityLog` | ActivityLogScreen | Activity Log |
| `NotificationPreferences` | NotificationPreferencesScreen | Notification Settings |
| `ExportData` | ExportDataScreen | Export Data |

### Navigation Implementation Details
- **TabIcon:** Circular background icon that fills on focus (animated)
- **TabLabel:** Animated indicator dot + text with spring opacity
- **HeaderRight:** `NotificationBell` + `ProfileDropdown` rendered in header
- **Tab bar:** Rounded top corners (20px), custom shadow, no `position: absolute`
- **BackHandler:** Exits app when hardware back pressed on root screen (no back stack). For non-root screens, lets React Navigation handle it normally.

---

## 11. FRONTEND — API Client (`services/api.ts`)

Axios instance with auto-detected backend IP (from Expo `hostUri`). Base URL: `http://<host>:4000/api`. Timeout: 10 seconds.

**Token management:** `setToken(token)` sets the `Authorization: Bearer <token>` header. On logout, `setToken(null)` clears it.

### API method groups
| Object | Methods |
|---|---|
| `authApi` | checkAvailability, resolvePhone, registerOwner, verifyRegistrationOtp, resolveInviteCode, requestJoin, verifyJoinOtp, login, forgotPin, verifyPinResetOtp, resetPin, changePin, getProfile, updateProfile, updateMember, deleteMember, getMembers, leaveHousehold, regenerateInvite, refreshToken, logoutAllDevices, unlockMember, getActivityLog, getJoinRequests, approveJoinRequest, rejectJoinRequest |
| `expenseApi` | getAll, getById, create, update, delete, settle, getSettlements, getSummary, skipOccurrence, stopRecurrence |
| `billApi` | getAll, getById, create, update, pay, unpay, delete, skipOccurrence, stopRecurrence |
| `taskApi` | getAll, getById, create, update, complete, uncomplete, delete, skipOccurrence, stopRecurrence |
| `medicineApi` | getAll, getById, create, update, log, revertLog, delete |
| `announcementApi` | getAll, getById, create, update, pin, delete, markViewed, markRead, getReadReceipts |
| `calendarApi` | getAll, create, delete |
| `notificationApi` | getAll, getUnreadCount, markRead, markAllRead, dismiss, getPreferences, updatePreferences |
| `uploadApi` | getPresignedUploadUrl |

### `uploadPhotoToB2(localUri, context)`
Helper: gets presigned URL → fetches local file → PUTs blob to B2. Returns `fileKey`. Used by Add/Edit screens for Expense, Bill, Medicine photo attachments.

---

## 12. FRONTEND — Permissions (`services/permissions.ts`)

| Function | Returns true for | Purpose |
|---|---|---|
| `canManageMembers(role)` | owner, coadmin | Adding/editing members |
| `canResetPins(role)` | owner, coadmin | Resetting member PINs |
| `canDeleteHousehold(role)` | owner | Deleting household |
| `canAddExpenses(role)` | owner, coadmin, adult_member | Adding expenses |
| `canEditBills(role)` | owner, coadmin, adult_member | Adding/editing bills |
| `canViewFullFinancials(role)` | All except restricted_member, elder_viewer | Seeing expense amounts |
| `canOnlyViewAssignedTasks(role)` | restricted_member, elder_viewer | Only seeing assigned tasks |
| `canAddTasks(role)` | owner, coadmin, adult_member | Creating tasks |
| `canManageMedicines(role)` | owner, coadmin, adult_member | Adding medicines |
| `canPostAnnouncements(role)` | All except restricted_member, elder_viewer | Posting to board |
| `canAddCalendarEvents(role)` | All except restricted_member, elder_viewer | Adding calendar events |
| `isElderOrViewer(ageGroup, role)` | elder age or elder_viewer role | Elder-specific features |
| `isRestrictedMember(role)` | restricted_member | Limited access checks |
| `canEditMemberRole(actorRole, targetRole)` | Owner for all except owner target | Role editing guard |
| `canViewActivityLog(role)` | owner, coadmin | Activity log access |
| `getRoleLabel(role)` | Returns display label for each role | UI labels |
| `getRoleDescription(role)` | Returns description for each role | UI descriptions |

---

## 13. FRONTEND — Stores (Zustand)

### `authStore.ts`
| State | Type | Default | Notes |
|---|---|---|---|
| `token` | `string \| null` | `null` | JWT |
| `user` | `User \| null` | `null` | Includes name, fullName, relation, avatar, pinSetBy, createdByUser, household |
| `isAuthenticated` | `boolean` | `false` | |
| `forceLogoutMessage` | `string \| null` | `null` | Message shown on force logout |

| Action | Effect |
|---|---|
| `setAuth(token, user)` | Sets token + user + `isAuthenticated: true`; calls `setToken(token)` |
| `updateUser(updates)` | Merges `Partial<User>` into current user |
| `logout(message?)` | Clears everything; optionally sets forceLogoutMessage |
| `clearForceLogoutMessage()` | Clears forceLogoutMessage |

### `householdStore.ts`
| State | Type | Default |
|---|---|---|
| `members` | `Member[]` | `[]` |
| `loading` | `boolean` | `false` |

| Action | Effect |
|---|---|
| `fetchMembers()` | Calls `authApi.getMembers()`, sets `members` |

---

## 14. FRONTEND — Utilities

### `utils/activityLogFormatter.ts`
`formatActivityDescription(log)` — Maps 25+ action types to human-readable strings:

| Action Type | Output |
|---|---|
| `announcement_added` | "{actor} posted an announcement" |
| `announcement_pinned` | "{actor} pinned an announcement" |
| `announcement_unpinned` | "{actor} unpinned an announcement" |
| `announcement_edited` | "{actor} edited an announcement" |
| `announcement_viewed` | "{actor} viewed an announcement" |
| `announcement_deleted` | "{actor} deleted an announcement" |
| `bill_added` | "{actor} added bill {name}" |
| `bill_updated` | "{actor} updated bill {name}" |
| `bill_paid` | "{actor} marked bill {name} as paid" |
| `bill_unpaid` | "{actor} marked bill {name} as unpaid" |
| `bill_deleted` | "{actor} deleted bill {name}" |
| `event_added` | "{actor} added event {name}" |
| `event_deleted` | "{actor} deleted event {name}" |
| `expense_added` | "{actor} added expense {name}" |
| `expense_updated` | "{actor} updated expense {name}" |
| `expense_deleted` | "{actor} deleted expense {name}" |
| `expense_settled` | "{actor} settled an expense" |
| `medicine_added` | "{actor} added medicine {name}" |
| `medicine_updated` | "{actor} updated medicine {name}" |
| `medicine_deleted` | "{actor} deleted medicine {name}" |
| `dose_logged` | "{actor} logged a dose of {name}" |
| `dose_reverted` | "{actor} reverted a dose of {name}" |
| `task_added` | "{actor} added task {name}" |
| `task_completed` | "{actor} completed task {name}" |
| `task_uncompleted` | "{actor} reopened task {name}" |
| `task_updated` | "{actor} updated task {name}" |
| `task_deleted` | "{actor} deleted task {name}" |
| `ownership_transfer` | "{actor} initiated ownership transfer" |
| `pin_reset` | "{actor} reset {targetName}'s PIN" |
| `role_change` | "{actor} changed {targetName}'s role" |
| `member_edit` | "{actor} edited {targetName}'s info" |
| `member_removed` | "{actor} removed {targetName}" |
| `invite_regenerate` | "{actor} regenerated invite code" |

### `utils/responsive.ts`
| Function | Description |
|---|---|
| `scale(size)` | Horizontal scaling (baseline: 375px width) |
| `verticalScale(size)` | Vertical scaling (baseline: 812px height) |
| `moderateScale(size, factor?)` | Moderate scaling with custom factor (default 0.5) |
| `fontScale(size)` | Font scaling (no scaling on web, moderate 0.3 on native) |

---

## 15. THEME (`theme/index.ts`)

### Colors
| Token | Hex | Usage |
|---|---|---|
| `primary` | `#4A90D9` | Buttons, links, active states |
| `primaryDark` | `#3A7BC8` | Pressed states |
| `primaryLight` | `#E8F0FE` | Light backgrounds |
| `background` | `#F0F2F5` | Screen backgrounds |
| `surface` | `#FFFFFF` | Cards, form fields |
| `cardBackground` | `#FFFFFF` | Card backgrounds |
| `text` | `#1A1A2E` | Primary text |
| `textSecondary` | `#6B7280` | Secondary text |
| `textLight` | `#9CA3AF` | Placeholder, hints |
| `error` | `#EF4444` | Delete, danger, overdue |
| `success` | `#10B981` | Paid, completed, approve |
| `successLight` | `#D1FAE5` | Light success bg |
| `warning` | `#F59E0B` | Pinned, pending, due soon |
| `warningLight` | `#FEF3C7` | Light warning bg |
| `dangerLight` | `#FEE2E2` | Light danger bg |
| `border` | `#E5E7EB` | Dividers, card borders |
| `headerBackground` | `#4A90D9` | Header bar |
| `disabled` | `#E5E7EB` | Disabled buttons |
| `overlay` | `rgba(0,0,0,0.5)` | Modal overlays |

### Category Colors
`groceries:#27AE60`, `bills:#EF4444`, `rent:#8E44AD`, `misc:#6B7280`, `electricity:#F1C40F`, `insurance:#3B82F6`, `subscriptions:#1ABC9C`

### Spacing
`xs:4` `sm:8` `md:16` `lg:24` `xl:32` `xxl:48`

### Typography (base 16)
`h1:32` `h2:24` `h3:20` `body:16` `small:14` `caption:12`

### Icon Sizes
`xs:14` `sm:16` `md:20` `lg:22` `xl:28` `xxl:36`

### Border Radius
`sm:8` `md:12` `lg:16` `xl:20` `full:9999`

### Shadows
`sm` / `md` / `lg` — increasing elevation (1/3/5) and opacity (0.05/0.08/0.12)

### Elder Theme
`getElderTheme()` multiplies all font sizes by 1.25, applies higher contrast colors (deeper text: `#000000`, stronger primary: `#0066CC`, etc.)

### Common Styles (`commonStyles`)
20+ reusable styles: card, cardElevated, button variants, input, sectionTitle, emptyState, chip variants, avatar, iconButton, badge, modal, errorContainer, retryButton

---

## 16. KEY DESIGN DECISIONS

| Decision | Rationale |
|---|---|
| **SQLite + Turso dual backend** | SQLite for local dev, Turso/libSQL for remote production — same Prisma schema, zero code changes |
| **Zustand** for state | Lightweight, no boilerplate, works with React hooks |
| **JWT with tokenVersion** | "Logout all devices" without maintaining a blocklist |
| **PIN lockout (5 fails / 15 min)** | Simple brute-force protection without email/SMS verification |
| **Mock OTP** | OTP code printed to console instead of SMS (dev mode) |
| **Notification polling (45s)** | Reduced from 15s to 45s + AppState backoff to save battery; production should use push notifications |
| **Ownership transfer via voting** | Democratic handover with tie-breaking and revote safeguard |
| **Credential swap on transfer** | Former owner gets PIN (member login); new owner gets password (owner login) |
| **Silent background refresh** | All list screens use silent fetch on focus (no full-screen spinner). Skeleton only on initial mount. Optimistic updates for mutations. Pull-to-refresh uses small spinner. |
| **Backblaze B2 for file storage** | S3-compatible, presigned URLs for secure upload/download, no backend file handling |
| **Recurrence engine** | Server-side cron (60 min interval) clones recurring items, respects skip exceptions |
| **Activity log** | Tracks all household actions silently (fire-and-forget, never blocks the response) |
| **OTP via email (not SMS)** | Owner provides email at registration, members provide email at join. OTP is sent via Brevo transactional API. Falls back to console.log in dev (no API key). |
| **Unified PIN-only login** | Both owners and members log in with PIN. No separate password-based login flow. Owner's password is used only for ownership transfer. |
| **`resolve-phone` state machine** | Single endpoint drives the entire auth UX: returns exists + status + familyName. Frontend renders appropriate UI per state (active/pending/rejected/new). |
| **Join request with verification** | Members must verify email (OTP) BEFORE the join request is visible to owner. Prevents spam and ensures contact validity. |
| **Atomic updateMany for join approval** | `updateMany({ where: { id, status: 'pending' } })` prevents race conditions without interactive transactions (which fail on Turso's 5s limit). |
| **`position: absolute` removed from tab bar** | Prevents content from hiding behind bottom tabs |
| **`exp install` warnings** | "Unable to fetch compatibility data" is safe to ignore |
