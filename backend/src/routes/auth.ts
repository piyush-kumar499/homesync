import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requestOTP, verifyOTP as oldVerifyOTP, verifyToken, signToken, signTokenWithVersion, hashPassword, comparePassword, generateInviteCode } from '../services/auth';
import { generateAndSendOtp, verifyOtp } from '../services/otpService';

const router = Router();

const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX || '10', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
});

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone: string): boolean {
  return /^\+?[\d\s\-()]{7,20}$/.test(phone);
}

// ─── Public: Check phone/email availability ───
router.post('/check-availability', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { phone, email } = req.body;
    if (!phone && !email) {
      res.status(400).json({ error: 'At least phone or email is required' });
      return;
    }

    let phoneAvailable = true;
    let emailAvailable = true;

    if (phone) {
      const existingPhone = await prisma.user.findUnique({ where: { phone } });
      phoneAvailable = !existingPhone;
    }
    if (email) {
      const existingEmail = await prisma.user.findUnique({ where: { email } });
      emailAvailable = !existingEmail;
    }

    res.json({ phoneAvailable, emailAvailable });
  } catch {
    res.status(500).json({ error: 'Availability check failed' });
  }
});

// ─── Public: Owner registration (email-based OTP) ───
router.post('/register-owner', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { name, familyName, email, phone, password, pin } = req.body;

    // Validate required fields
    if (!name || !familyName || !email || !phone || !password || !pin) {
      res.status(400).json({ error: 'All fields are required: name, familyName, email, phone, password, pin' });
      return;
    }

    // Validate email format
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Invalid email format' });
      return;
    }

    // Validate phone format
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Invalid phone number format' });
      return;
    }

    // Validate password length
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    // Validate PIN
    if (pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      res.status(400).json({ error: 'PIN must be 4-6 digits' });
      return;
    }

    // Re-check uniqueness (race condition safe via Prisma unique constraint)
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const existingPhone = await prisma.user.findUnique({ where: { phone } });
    if (existingPhone) {
      res.status(409).json({ error: 'Phone already registered' });
      return;
    }

    const fullName = `${name} ${familyName}`;
    const hashedPassword = await hashPassword(password);
    const hashedPin = await hashPassword(pin);

    // Create Household + User in a transaction
    const { user } = await prisma.$transaction(async (tx) => {
      const household = await tx.household.create({
        data: {
          name: `${fullName}'s Family`,
          inviteCode: generateInviteCode(),
        },
      });

      const user = await tx.user.create({
        data: {
          email,
          phone,
          name,
          fullName,
          password: hashedPassword,
          pin: hashedPin,
          role: 'owner',
          ageGroup: 'adult',
          status: 'pending_verification',
          emailVerified: false,
          householdId: household.id,
        },
      });

      return { user };
    });

    // Send OTP email
    await generateAndSendOtp(email, 'registration');

    res.json({ userId: user.id, message: 'OTP sent to email' });
  } catch (err: any) {
    console.error('Registration error:', err);
    res.status(500).json({ error: err.message || 'Registration failed' });
  }
});

// ─── Public: Verify registration OTP ───
router.post('/verify-registration-otp', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      res.status(400).json({ error: 'Email and code are required' });
      return;
    }

    const result = await verifyOtp(email, 'registration', code);

    if (!result.success) {
      res.status(400).json({ error: result.error });
      return;
    }

    // Activate user
    const user = await prisma.user.update({
      where: { email },
      data: { status: 'active', emailVerified: true },
    });

    res.json({ message: 'Email verified successfully. You can now log in.' });
  } catch (err: any) {
    console.error('OTP verification error:', err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

// ─── Public: Resolve invite code (join family) ───
router.get('/resolve-invite-code/:code', publicLimiter, async (req: Request, res: Response) => {
  try {
    const code = req.params.code as string;
    const household = await prisma.household.findUnique({ where: { inviteCode: code } });

    if (!household) {
      res.json({ valid: false, reason: 'invalid' });
      return;
    }

    res.json({ valid: true, familyName: household.name });
  } catch {
    res.status(500).json({ error: 'Failed to resolve invite code' });
  }
});

// ─── Public: Request to join a family (member) ───
router.post('/request-join', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { name, email, phone, pin, inviteCode } = req.body;

    // Validate required fields
    if (!name || !email || !phone || !pin || !inviteCode) {
      res.status(400).json({ error: 'All fields are required: name, email, phone, pin, inviteCode' });
      return;
    }

    // Validate email format
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Invalid email format' });
      return;
    }

    // Validate phone format
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Invalid phone number format' });
      return;
    }

    // Validate PIN
    if (pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      res.status(400).json({ error: 'PIN must be 4-6 digits' });
      return;
    }

    // Validate invite code and get household
    const household = await prisma.household.findUnique({ where: { inviteCode } });
    if (!household) {
      res.status(400).json({ error: 'Invalid invite code' });
      return;
    }

    // Re-check phone/email uniqueness
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const existingPhone = await prisma.user.findUnique({ where: { phone } });
    if (existingPhone) {
      res.status(409).json({ error: 'Phone already registered' });
      return;
    }

    const hashedPin = await hashPassword(pin);

    // Create User + JoinRequest in a transaction
    const { user } = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          phone,
          name,
          fullName: name,
          pin: hashedPin,
          role: 'adult_member',
          ageGroup: 'adult',
          status: 'pending',
          emailVerified: false,
          householdId: household.id,
        },
      });

      await tx.joinRequest.create({
        data: {
          userId: user.id,
          householdId: household.id,
          requestedRole: 'member',
          status: 'pending',
        },
      });

      return { user };
    });

    // Send OTP email
    await generateAndSendOtp(email, 'registration');

    res.json({ userId: user.id, message: 'OTP sent to email' });
  } catch (err: any) {
    console.error('Join request error:', err);
    res.status(500).json({ error: err.message || 'Join request failed' });
  }
});

// ─── Public: Verify join OTP ───
router.post('/verify-join-otp', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      res.status(400).json({ error: 'Email and code are required' });
      return;
    }

    const result = await verifyOtp(email, 'registration', code);

    if (!result.success) {
      res.status(400).json({ error: result.error });
      return;
    }

    // Set emailVerified only — status stays 'pending' until owner approves
    await prisma.user.update({
      where: { email },
      data: { emailVerified: true },
    });

    res.json({ message: 'Email verified. Your request has been sent to the family for approval.' });
  } catch (err: any) {
    console.error('Join OTP verification error:', err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

// ─── Public: Forgot PIN (self-service) ───
router.post('/forgot-pin', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      res.status(400).json({ error: 'Phone is required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { phone }, select: { email: true } });

    if (!user || !user.email) {
      res.json({ message: 'If this phone is registered, a code was sent.' });
      return;
    }

    await generateAndSendOtp(user.email, 'pin_reset');

    const [local, domain] = user.email.split('@');
    const maskedEmail = local.charAt(0) + '***@' + domain;

    res.json({ maskedEmail });
  } catch (err: any) {
    console.error('Forgot PIN error:', err);
    res.status(500).json({ error: 'Failed to send reset code' });
  }
});

// ─── Public: Verify PIN reset OTP → get reset token ───
router.post('/verify-pin-reset-otp', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { phone, code } = req.body;
    if (!phone || !code) {
      res.status(400).json({ error: 'Phone and code are required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { phone }, select: { id: true, email: true } });
    if (!user || !user.email) {
      res.status(400).json({ error: 'Code expired or not found, please request a new one' });
      return;
    }

    const result = await verifyOtp(user.email, 'pin_reset', code);

    if (!result.success) {
      res.status(400).json({ error: result.error });
      return;
    }

    const JWT_SECRET = process.env.JWT_SECRET || 'homesync-dev-secret-change-in-production';
    const resetToken = jwt.sign(
      { purpose: 'pin_reset', userId: user.id },
      JWT_SECRET,
      { expiresIn: '10m' }
    );

    res.json({ resetToken });
  } catch (err: any) {
    console.error('Verify PIN reset OTP error:', err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

// ─── Public: Reset PIN using reset token ───
router.post('/reset-pin', publicLimiter, async (req: Request, res: Response) => {
  try {
    const { resetToken, newPin } = req.body;
    if (!resetToken || !newPin) {
      res.status(400).json({ error: 'Reset token and new PIN are required' });
      return;
    }

    if (newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
      res.status(400).json({ error: 'PIN must be 4-6 digits' });
      return;
    }

    const JWT_SECRET = process.env.JWT_SECRET || 'homesync-dev-secret-change-in-production';
    let decoded: any;
    try {
      decoded = jwt.verify(resetToken, JWT_SECRET);
    } catch {
      res.status(401).json({ error: 'Reset token expired or invalid' });
      return;
    }

    if (decoded.purpose !== 'pin_reset' || !decoded.userId) {
      res.status(401).json({ error: 'Invalid reset token' });
      return;
    }

    const hashedPin = await hashPassword(newPin);
    await prisma.user.update({
      where: { id: decoded.userId },
      data: {
        pin: hashedPin,
        pinSetBy: 'self',
        failedPinAttempts: 0,
        lockedUntil: null,
      },
    });

    res.json({ message: 'PIN reset successfully. You can now log in with your new PIN.' });
  } catch (err: any) {
    console.error('Reset PIN error:', err);
    res.status(500).json({ error: 'Failed to reset PIN' });
  }
});

// ─── Existing routes below (unchanged: me, household, members, etc.) ───
// Resolve phone: check user existence + status (everyone uses PIN now)
router.post('/resolve-phone', async (req: Request, res: Response) => {
  try {
    const { phone } = req.body;
    if (!phone) { res.status(400).json({ error: 'Phone required' }); return; }
    const user = await prisma.user.findUnique({
      where: { phone },
      include: { household: { select: { name: true } } },
    });
    if (!user) { res.json({ exists: false }); return; }
    res.json({
      exists: true,
      status: user.status,
      familyName: user.household?.name || null,
      requiresPin: user.status === 'active',
    });
  } catch { res.status(500).json({ error: 'Failed to resolve phone' }); }
});

// Login (PIN) — single login for all roles
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { phone, pin } = req.body;
    if (!phone || !pin) { res.status(400).json({ error: 'Phone and PIN required' }); return; }
    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user || !user.pin) { res.status(401).json({ error: 'Invalid credentials' }); return; }

    // Reject if account is not active
    if (user.status !== 'active') {
      const messages: Record<string, string> = {
        pending_verification: 'Please verify your email first.',
        pending: 'Your request is awaiting approval from the family.',
        rejected: 'Your request was declined.',
      };
      res.status(403).json({ error: messages[user.status] || 'Account is not active.' });
      return;
    }

    // Check PIN lockout
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minsLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      const owner = await prisma.user.findFirst({ where: { householdId: user.householdId, role: 'owner' } });
      res.status(429).json({ error: `Too many incorrect attempts. Try again in ${minsLeft} minute(s), or ask ${owner?.fullName || 'the owner'} to reset your PIN.`, locked: true, lockedUntil: user.lockedUntil });
      return;
    }

    const valid = await comparePassword(pin, user.pin);
    if (!valid) {
      const newAttempts = (user.failedPinAttempts || 0) + 1;
      const updateData: any = { failedPinAttempts: newAttempts };
      if (newAttempts >= 5) {
        updateData.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
      }
      await prisma.user.update({ where: { id: user.id }, data: updateData });
      const remaining = 5 - newAttempts;
      const owner = await prisma.user.findFirst({ where: { householdId: user.householdId, role: 'owner' } });
      if (newAttempts >= 5) {
        res.status(429).json({ error: `Too many incorrect attempts. Account locked for 15 minutes. Ask ${owner?.fullName || 'the owner'} to reset your PIN.`, locked: true });
      } else {
        res.status(401).json({ error: `Invalid PIN. ${remaining} attempt(s) remaining.` });
      }
      return;
    }

    // Reset failed attempts on success
    await prisma.user.update({ where: { id: user.id }, data: { failedPinAttempts: 0, lockedUntil: null } });
    const token = signTokenWithVersion(user.id, user.tokenVersion);
    res.json({ token, userId: user.id });
  } catch { res.status(500).json({ error: 'Login failed' }); }
});

// Add member (Owner/Co-admin only)
router.post('/add-member', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const adder = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!adder || (adder.role !== 'owner' && adder.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can add members' }); return;
    }
    if (!adder.householdId) { res.status(400).json({ error: 'No household' }); return; }
    const { fullName, relation, ageGroup, role, phone, email, pin, profilePhoto } = req.body;
    if (!fullName || !relation || !ageGroup || !role || !phone || !pin) {
      res.status(400).json({ error: 'All required fields must be filled' }); return;
    }
    if (pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      res.status(400).json({ error: 'PIN must be 4-6 digits' }); return;
    }
    if (role === 'owner') { res.status(400).json({ error: 'Cannot set role to owner' }); return; }
    if (role === 'coadmin' && adder.role !== 'owner') { res.status(403).json({ error: 'Only owner can assign co-admin' }); return; }
    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) { res.status(400).json({ error: 'Phone already registered in another household' }); return; }
    if (email) {
      const existingEmail = await prisma.user.findUnique({ where: { email } });
      if (existingEmail) { res.status(400).json({ error: 'Email already registered' }); return; }
    }
    const hashedPin = await hashPassword(pin);
    const user = await prisma.user.create({
      data: { email: email || `${phone}@placeholder.homesync`, phone, fullName, name: fullName, relation, ageGroup, role, pin: hashedPin, pinSetBy: req.userId!, createdById: req.userId!, householdId: adder.householdId, avatar: profilePhoto || null },
    });
    res.json({ id: user.id, fullName: user.fullName, role: user.role, phone: user.phone });
  } catch (err) { res.status(500).json({ error: 'Failed to add member' }); }
});

// Change own PIN
router.post('/change-pin', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { currentPin, newPin } = req.body;
    if (!currentPin || !newPin) { res.status(400).json({ error: 'Current PIN and new PIN required' }); return; }
    if (newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
      res.status(400).json({ error: 'New PIN must be 4-6 digits' }); return; }
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user || !user.pin) { res.status(400).json({ error: 'No PIN set for this account' }); return; }
    const valid = await comparePassword(currentPin, user.pin);
    if (!valid) { res.status(401).json({ error: 'Current PIN is incorrect' }); return; }
    const hashedPin = await hashPassword(newPin);
    await prisma.user.update({ where: { id: req.userId }, data: { pin: hashedPin, pinSetBy: 'self' } });
    res.json({ message: 'PIN changed successfully' });
  } catch { res.status(500).json({ error: 'Failed to change PIN' }); }
});

// Reset member PIN (Owner/Co-admin only)
router.post('/reset-pin/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!admin || (admin.role !== 'owner' && admin.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can reset PINs' }); return; }
    const { newPin } = req.body;
    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
      res.status(400).json({ error: 'New PIN must be 4-6 digits' }); return; }
    const target = await prisma.user.findUnique({ where: { id: req.params.id as string } });
    if (!target) { res.status(404).json({ error: 'Member not found' }); return; }
    if (target.role === 'owner' && req.userId !== target.id) {
      res.status(403).json({ error: 'Cannot reset owner PIN' }); return; }
    const hashedPin = await hashPassword(newPin);
    await prisma.user.update({ where: { id: req.params.id as string }, data: { pin: hashedPin, pinSetBy: req.userId! } });
    res.json({ message: `PIN reset for ${target.fullName || target.name || target.phone}` });
  } catch { res.status(500).json({ error: 'Failed to reset PIN' }); }
});

// Get current user profile
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      include: { household: true, createdByUser: { select: { id: true, fullName: true, phone: true } } },
    });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    const { id, phone, name, fullName, relation, avatar, ageGroup, role, householdId, household, createdByUser, pinSetBy } = user;
    res.json({ id, phone, name, fullName, relation, avatar, ageGroup, role, householdId, household, createdByUser, pinSetBy });
  } catch { res.status(500).json({ error: 'Failed to get profile' }); }
});

// Update profile
router.put('/me', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!currentUser) { res.status(404).json({ error: 'User not found' }); return; }
    const { fullName, relation, avatar, ageGroup, role } = req.body;
    if (role !== undefined && role !== currentUser.role) {
      res.status(403).json({ error: 'Cannot change your own role' }); return;
    }
    const data: any = {};
    if (fullName !== undefined) { data.fullName = fullName; data.name = fullName; }
    if (relation !== undefined) data.relation = relation;
    if (avatar !== undefined) data.avatar = avatar;
    if (ageGroup !== undefined) data.ageGroup = ageGroup;
    const user = await prisma.user.update({ where: { id: req.userId }, data });
    res.json(user);
  } catch { res.status(500).json({ error: 'Failed to update profile' }); }
});

// Create household (Owner)
router.post('/household', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user || user.role !== 'owner') { res.status(403).json({ error: 'Only owner can create household' }); return; }
    const { name } = req.body;
    if (!name) { res.status(400).json({ error: 'Household name required' }); return; }
    const inviteCode = generateInviteCode();
    const household = await prisma.household.create({ data: { name, inviteCode } });
    await prisma.user.update({ where: { id: req.userId }, data: { householdId: household.id } });
    res.json(household);
  } catch { res.status(500).json({ error: 'Failed to create household' }); }
});

// Join household via invite code
router.post('/household/join', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { inviteCode } = req.body;
    if (!inviteCode) { res.status(400).json({ error: 'Invite code required' }); return; }
    const household = await prisma.household.findUnique({ where: { inviteCode } });
    if (!household) { res.status(404).json({ error: 'Invalid invite code' }); return; }
    await prisma.user.update({ where: { id: req.userId }, data: { householdId: household.id, role: 'adult_member' } });
    res.json(household);
  } catch { res.status(500).json({ error: 'Failed to join household' }); }
});

// Get household members
router.get('/household/members', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    const members = await prisma.user.findMany({
      where: { householdId: user.householdId },
      select: { id: true, fullName: true, name: true, phone: true, avatar: true, ageGroup: true, role: true, relation: true, pinSetBy: true },
    });
    res.json(members);
  } catch { res.status(500).json({ error: 'Failed to get members' }); }
});

// Update member (Owner/Co-admin)
router.put('/members/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!admin || (admin.role !== 'owner' && admin.role !== 'coadmin')) { res.status(403).json({ error: 'Not authorized' }); return; }
    const target = await prisma.user.findUnique({ where: { id: req.params.id as string } });
    if (!target) { res.status(404).json({ error: 'Member not found' }); return; }
    if (target.role === 'owner' && admin.role !== 'owner') {
      res.status(403).json({ error: 'Cannot edit owner profile' }); return;
    }
    const { fullName, relation, ageGroup, role } = req.body;
    if (target.role === 'owner' && role !== undefined && role !== 'owner') {
      res.status(403).json({ error: 'Cannot change owner role' }); return;
    }
    if (role === 'owner') { res.status(400).json({ error: 'Cannot set role to owner' }); return; }
    if (role === 'coadmin' && admin.role !== 'owner') { res.status(403).json({ error: 'Only owner can assign co-admin' }); return; }
    const data: any = {};
    if (fullName !== undefined) { data.fullName = fullName; data.name = fullName; }
    if (relation !== undefined) data.relation = relation;
    if (ageGroup !== undefined) data.ageGroup = ageGroup;
    if (role !== undefined) data.role = role;
    await prisma.user.update({ where: { id: req.params.id as string }, data });
    res.json({ message: 'Member updated' });
  } catch { res.status(500).json({ error: 'Failed to update member' }); }
});

// Leave household
router.post('/household/leave', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    if (user.role === 'owner') { res.status(403).json({ error: 'Owner cannot leave household. Transfer ownership first or delete the household.' }); return; }
    await prisma.user.update({ where: { id: req.userId }, data: { householdId: null, role: 'adult_member' } });
    res.json({ message: 'Left household' });
  } catch { res.status(500).json({ error: 'Failed to leave household' }); }
});

// Delete member (Owner/Co-admin)
router.delete('/members/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!admin || (admin.role !== 'owner' && admin.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can delete members' }); return;
    }
    const target = await prisma.user.findUnique({ where: { id: req.params.id as string } });
    if (!target) { res.status(404).json({ error: 'Member not found' }); return; }
    if (target.role === 'owner') { res.status(403).json({ error: 'Cannot delete the owner' }); return; }
    if (target.id === admin.id) { res.status(403).json({ error: 'Cannot delete yourself' }); return; }
    if (target.role === 'coadmin' && admin.role !== 'owner') {
      res.status(403).json({ error: 'Only owner can delete a co-admin' }); return;
    }
    await prisma.taskCompletion.deleteMany({ where: { userId: target.id } });
    await prisma.medicineLog.deleteMany({ where: { userId: target.id } });
    await prisma.expenseShare.deleteMany({ where: { userId: target.id } });
    await prisma.task.updateMany({ where: { assigneeId: target.id }, data: { assigneeId: null } });
    await prisma.user.delete({ where: { id: target.id } });
    res.json({ message: `${target.fullName || target.name || target.phone} removed from household` });
  } catch { res.status(500).json({ error: 'Failed to delete member' }); }
});

// Transfer ownership (Owner only)
router.post('/transfer-ownership', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const currentOwner = await prisma.user.findUnique({ where: { id: req.userId }, include: { household: true } });
    if (!currentOwner || currentOwner.role !== 'owner') {
      res.status(403).json({ error: 'Only the owner can transfer ownership' }); return;
    }
    const { targetUserId, password, newPin, newOwnerPassword } = req.body;
    if (!targetUserId) { res.status(400).json({ error: 'Target user required' }); return; }
    if (req.userId === targetUserId) { res.status(400).json({ error: 'Cannot transfer to yourself' }); return; }
    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
      res.status(400).json({ error: 'You must set a 4-6 digit PIN for yourself to use after the transfer' }); return;
    }
    if (!newOwnerPassword || newOwnerPassword.length < 4) {
      res.status(400).json({ error: 'You must set a password (min 4 characters) for the new owner' }); return;
    }

    if (currentOwner.password) {
      const valid = await comparePassword(password || '', currentOwner.password);
      if (!valid) { res.status(401).json({ error: 'Password is incorrect' }); return; }
    }

    const target = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target || target.householdId !== currentOwner.householdId) {
      res.status(404).json({ error: 'Member not found in your household' }); return;
    }

    const hashedPin = await hashPassword(newPin);
    const hashedNewOwnerPassword = await hashPassword(newOwnerPassword);

    await prisma.user.update({ where: { id: currentOwner.id }, data: { role: 'coadmin', pin: hashedPin } });
    await prisma.user.update({ where: { id: target.id }, data: { role: 'owner', password: hashedNewOwnerPassword } });

    res.json({ message: `Ownership transferred to ${target.fullName || target.name}. Use your new PIN to login.` });
  } catch (err) { res.status(500).json({ error: 'Failed to transfer ownership' }); }
});

// Regenerate invite code (Owner/Co-admin only)
router.post('/household/regenerate-invite', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user || (user.role !== 'owner' && user.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can regenerate invite code' }); return;
    }
    if (!user.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    const newCode = generateInviteCode();
    await prisma.household.update({ where: { id: user.householdId }, data: { inviteCode: newCode } });
    res.json({ inviteCode: newCode });
  } catch (err) { res.status(500).json({ error: 'Failed to regenerate invite code' }); }
});

// Refresh token
router.post('/refresh-token', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { tokenVersion: true } });
    const newToken = signTokenWithVersion(req.userId!, user?.tokenVersion || 0);
    res.json({ token: newToken });
  } catch (err) { res.status(500).json({ error: 'Failed to refresh token' }); }
});

// Logout all devices (bump token version)
router.post('/logout-all-devices', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.user.update({ where: { id: req.userId }, data: { tokenVersion: { increment: 1 } } });
    res.json({ message: 'Logged out from all devices' });
  } catch (err) { res.status(500).json({ error: 'Failed to logout from all devices' }); }
});

// Unlock member account (Owner/Co-admin)
router.post('/unlock-member/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!admin || (admin.role !== 'owner' && admin.role !== 'coadmin')) {
      res.status(403).json({ error: 'Not authorized' }); return;
    }
    await prisma.user.update({ where: { id: req.params.id as string }, data: { failedPinAttempts: 0, lockedUntil: null } });
    res.json({ message: 'Member unlocked' });
  } catch (err) { res.status(500).json({ error: 'Failed to unlock member' }); }
});

// Get activity log (Owner/Co-admin)
router.get('/activity-log', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user || (user.role !== 'owner' && user.role !== 'coadmin')) {
      res.status(403).json({ error: 'Only owner or co-admin can view activity log' }); return;
    }
    if (!user.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }
    const logs = await prisma.activityLog.findMany({
      where: { householdId: user.householdId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json(logs);
  } catch (err) { res.status(500).json({ error: 'Failed to get activity log' }); }
});

export default router;
