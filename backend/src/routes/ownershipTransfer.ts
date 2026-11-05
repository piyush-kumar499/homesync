import { Router, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { comparePassword, hashPassword } from '../services/auth';
import { logActivity } from '../services/activityLog';
import { notifyAllHouseholdMembers, createNotification } from '../services/notifications';

const router = Router();

function getEligibleVoterIds(members: any[], initiatedById: string, proposedOwnerId: string): string[] {
  return members
    .filter((m: any) => m.id !== initiatedById && m.id !== proposedOwnerId)
    .map((m: any) => m.id);
}

async function runTally(requestId: string): Promise<void> {
  const request = await prisma.ownershipTransferRequest.findUnique({ where: { id: requestId } });
  if (!request) return;

  const householdMembers = await prisma.user.findMany({ where: { householdId: request.householdId } });
  const eligibleIds = getEligibleVoterIds(householdMembers, request.initiatedById, request.proposedOwnerId);
  const votes: { memberId: string; vote: string; votedAt?: string }[] = JSON.parse(request.votes || '[]');

  // Drop voters no longer in household
  const filteredVotes = votes.filter((v: any) => eligibleIds.includes(v.memberId));
  // Add eligible members not yet in votes array
  eligibleIds.forEach((id: string) => {
    if (!filteredVotes.some((v: any) => v.memberId === id)) {
      filteredVotes.push({ memberId: id, vote: 'pending', votedAt: undefined });
    }
  });

  const allVoted = filteredVotes.every((v: any) => v.vote !== 'pending');
  if (!allVoted) {
    // Just update the votes array in case members were removed
    await prisma.ownershipTransferRequest.update({ where: { id: requestId }, data: { votes: JSON.stringify(filteredVotes) } });
    return;
  }

  const approveCount = filteredVotes.filter((v: any) => v.vote === 'approve').length;
  const rejectCount = filteredVotes.filter((v: any) => v.vote === 'reject').length;

  if (approveCount > rejectCount) {
    // Execute transfer
    const initiator = await prisma.user.findUnique({ where: { id: request.initiatedById } });
    const proposedOwner = await prisma.user.findUnique({ where: { id: request.proposedOwnerId } });

    const updateData: any = { role: 'coadmin' };
    if (request.formerOwnerPin) updateData.pin = request.formerOwnerPin;
    await prisma.user.update({ where: { id: request.initiatedById }, data: updateData });

    const newOwnerData: any = { role: 'owner' };
    if (request.newOwnerPassword) newOwnerData.password = request.newOwnerPassword;
    await prisma.user.update({ where: { id: request.proposedOwnerId }, data: newOwnerData });

    const newOwnerName = proposedOwner?.fullName || proposedOwner?.name || 'New Owner';
    const formerOwnerName = initiator?.fullName || initiator?.name || 'Former Owner';

    // Notify affected users with forceRelogin flag
    createNotification({
      type: 'ownership_transferred', title: 'Ownership Transfer Approved', body: `You are now the Owner. Please log in with your new credentials.`,
      data: { transferRequestId: request.id, forceRelogin: true }, householdId: request.householdId, userId: request.proposedOwnerId, createdById: request.initiatedById,
    });
    createNotification({
      type: 'ownership_transferred', title: 'Ownership Transfer Approved', body: `Your role has changed. Please log in again.`,
      data: { transferRequestId: request.id, forceRelogin: true }, householdId: request.householdId, userId: request.initiatedById, createdById: request.initiatedById,
    });
    // Notify other household members (no forceRelogin)
    prisma.user.findMany({
      where: { householdId: request.householdId, id: { notIn: [request.initiatedById, request.proposedOwnerId] } },
    }).then(otherMembers => {
      otherMembers.forEach((m: any) =>
        createNotification({
          type: 'ownership_transferred', title: 'Ownership Transfer Approved', body: `Ownership transfer approved. ${newOwnerName} is now the Owner.`,
          data: { transferRequestId: request.id, forceRelogin: false }, householdId: request.householdId, userId: m.id, createdById: request.initiatedById,
        })
      );
    });

    logActivity({ householdId: request.householdId, actorId: request.initiatedById, actorName: initiator?.name || 'Owner', actionType: 'ownership_transfer', targetId: request.proposedOwnerId, targetName: newOwnerName });

    await prisma.ownershipTransferRequest.update({ where: { id: requestId }, data: { status: 'completed', votes: JSON.stringify(filteredVotes) } });
  } else if (rejectCount > approveCount) {
    const initiator = await prisma.user.findUnique({ where: { id: request.initiatedById } });
    notifyAllHouseholdMembers(request.householdId, 'ownership_transfer_rejected', 'Ownership Transfer Rejected', `Ownership transfer was rejected by majority vote (${rejectCount}-${approveCount}).`, { transferRequestId: request.id }, undefined);

    logActivity({ householdId: request.householdId, actorId: request.initiatedById, actorName: initiator?.name || 'Owner', actionType: 'ownership_transfer', targetId: request.proposedOwnerId, targetName: '' });

    await prisma.ownershipTransferRequest.update({ where: { id: requestId }, data: { status: 'rejected', votes: JSON.stringify(filteredVotes) } });
  } else {
    // Tie
    if (request.revoteCount >= 1) {
      // Second tie = permanent rejection
      const initiator = await prisma.user.findUnique({ where: { id: request.initiatedById } });
      notifyAllHouseholdMembers(request.householdId, 'ownership_transfer_rejected', 'Ownership Transfer Rejected', 'The revote also resulted in a tie. The ownership transfer has been rejected.', { transferRequestId: request.id }, undefined);

      logActivity({ householdId: request.householdId, actorId: request.initiatedById, actorName: initiator?.name || 'Owner', actionType: 'ownership_transfer', targetId: request.proposedOwnerId, targetName: '' });

      await prisma.ownershipTransferRequest.update({ where: { id: requestId }, data: { status: 'rejected', votes: JSON.stringify(filteredVotes) } });
    } else {
      // First tie → set to tied, notify
      const initiator = await prisma.user.findUnique({ where: { id: request.initiatedById } });
      notifyAllHouseholdMembers(request.householdId, 'ownership_transfer_tied', 'Ownership Transfer Vote Tied', `The ownership transfer vote was tied (${approveCount}-${rejectCount}). The Owner may request a revote.`, { transferRequestId: request.id }, undefined);

      if (initiator) {
        createNotification({ type: 'ownership_transfer_tied', title: 'Vote Tied — Revote Available', body: `The vote was tied (${approveCount}-${rejectCount}). You can offer everyone a chance to revote.`, data: { transferRequestId: request.id }, householdId: request.householdId, userId: request.initiatedById, createdById: request.initiatedById });
      }

      logActivity({ householdId: request.householdId, actorId: request.initiatedById, actorName: initiator?.name || 'Owner', actionType: 'ownership_transfer', targetId: request.proposedOwnerId, targetName: '' });

      await prisma.ownershipTransferRequest.update({ where: { id: requestId }, data: { status: 'tied', votes: JSON.stringify(filteredVotes) } });
    }
  }
}

// Initiate transfer request
router.post('/transfer-ownership/initiate', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const currentOwner = await prisma.user.findUnique({ where: { id: req.userId }, include: { household: true } });
    if (!currentOwner || currentOwner.role !== 'owner') {
      res.status(403).json({ error: 'Only the owner can initiate a transfer' }); return;
    }
    if (!currentOwner.householdId) {
      res.status(400).json({ error: 'Not in a household' }); return;
    }

    // Check no active request already
    const existing = await prisma.ownershipTransferRequest.findFirst({
      where: { householdId: currentOwner.householdId, status: { in: ['pending', 'tied'] } },
    });
    if (existing) {
      res.status(400).json({ error: 'An ownership transfer request is already active for this household' }); return;
    }

    const { targetUserId, password, newPin, newOwnerPassword } = req.body;
    if (!targetUserId) { res.status(400).json({ error: 'Target user required' }); return; }
    if (req.userId === targetUserId) { res.status(400).json({ error: 'Cannot transfer to yourself' }); return; }
    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
      res.status(400).json({ error: 'You must set a 4-6 digit PIN for yourself to use after the transfer' }); return;
    }
    if (!newOwnerPassword || newOwnerPassword.length < 4) {
      res.status(400).json({ error: 'You must set a password (min 4 characters) for the new owner to use after the transfer' }); return;
    }

    if (currentOwner.password) {
      const valid = await comparePassword(password || '', currentOwner.password);
      if (!valid) { res.status(401).json({ error: 'Password is incorrect' }); return; }
    }

    const target = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target || target.householdId !== currentOwner.householdId) {
      res.status(404).json({ error: 'Member not found in your household' }); return;
    }

    // Hash the new credentials
    const hashedPin = await hashPassword(newPin);
    const hashedNewOwnerPassword = await hashPassword(newOwnerPassword);

    // Create request with empty votes array
    const householdMembers = await prisma.user.findMany({ where: { householdId: currentOwner.householdId } });
    const eligibleIds = getEligibleVoterIds(householdMembers, currentOwner.id, targetUserId);
    const votes = eligibleIds.map((id: string) => ({ memberId: id, vote: 'pending', votedAt: null }));

    const request = await prisma.ownershipTransferRequest.create({
      data: {
        householdId: currentOwner.householdId,
        initiatedById: currentOwner.id,
        proposedOwnerId: targetUserId,
        votes: JSON.stringify(votes),
        status: 'pending',
        revoteCount: 0,
        formerOwnerPin: hashedPin,
        newOwnerPassword: hashedNewOwnerPassword,
      },
    });

    // Notify all eligible voters
    const targetName = target.fullName || target.name || target.phone;
    const eligibleMembers = householdMembers.filter((m: any) => eligibleIds.includes(m.id));
    eligibleMembers.forEach((m: any) =>
      createNotification({
        type: 'ownership_transfer_vote',
        title: 'Ownership Transfer Vote Required',
        body: `${currentOwner.fullName || currentOwner.name} has proposed transferring ownership to ${targetName}. Please cast your vote.`,
        data: { transferRequestId: request.id, proposedOwnerId: targetUserId },
        householdId: currentOwner.householdId!,
        userId: m.id,
        createdById: currentOwner.id,
      })
    );

    res.json({ message: 'Transfer request created. Household members can now vote.', request: { id: request.id, status: request.status, votes: JSON.parse(request.votes), revoteCount: request.revoteCount, proposedOwnerId: targetUserId, initiatedById: currentOwner.id } });
  } catch (err) { res.status(500).json({ error: 'Failed to initiate transfer' }); }
});

// Get active transfer request for the household
router.get('/transfer-ownership/active', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user?.householdId) { res.status(400).json({ error: 'Not in a household' }); return; }

    const request = await prisma.ownershipTransferRequest.findFirst({
      where: { householdId: user.householdId, status: { in: ['pending', 'tied'] } },
    });
    if (!request) { res.json({ active: false }); return; }

    // Recalculate eligible voters based on current household
    const householdMembers = await prisma.user.findMany({ where: { householdId: user.householdId } });
    const eligibleIds = getEligibleVoterIds(householdMembers, request.initiatedById, request.proposedOwnerId);
    const votes: any[] = JSON.parse(request.votes || '[]');
    const filteredVotes = votes.filter((v: any) => eligibleIds.includes(v.memberId));
    eligibleIds.forEach((id: string) => {
      if (!filteredVotes.some((v: any) => v.memberId === id)) {
        filteredVotes.push({ memberId: id, vote: 'pending', votedAt: null });
      }
    });

    // Update votes in DB if changed (e.g. member removed)
    if (JSON.stringify(filteredVotes) !== request.votes) {
      await prisma.ownershipTransferRequest.update({ where: { id: request.id }, data: { votes: JSON.stringify(filteredVotes) } });
      request.votes = JSON.stringify(filteredVotes);
    }

    const initiator = await prisma.user.findUnique({ where: { id: request.initiatedById }, select: { id: true, name: true, fullName: true } });
    const proposedOwner = await prisma.user.findUnique({ where: { id: request.proposedOwnerId }, select: { id: true, name: true, fullName: true } });

    const voteTallies = {
      approve: filteredVotes.filter((v: any) => v.vote === 'approve').length,
      reject: filteredVotes.filter((v: any) => v.vote === 'reject').length,
      pending: filteredVotes.filter((v: any) => v.vote === 'pending').length,
    };

    res.json({
      active: true,
      request: {
        id: request.id,
        status: request.status,
        revoteCount: request.revoteCount,
        initiatedById: request.initiatedById,
        proposedOwnerId: request.proposedOwnerId,
        initiator: { id: initiator?.id, name: initiator?.fullName || initiator?.name },
        proposedOwner: { id: proposedOwner?.id, name: proposedOwner?.fullName || proposedOwner?.name },
        votes: filteredVotes,
        voteTallies,
        createdAt: request.createdAt,
      },
    });
  } catch (err) { res.status(500).json({ error: 'Failed to fetch transfer status' }); }
});

// Cast vote
router.post('/transfer-ownership/:id/vote', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const request = await prisma.ownershipTransferRequest.findUnique({ where: { id: req.params.id as string } });
    if (!request) { res.status(404).json({ error: 'Transfer request not found' }); return; }
    if (request.status !== 'pending') { res.status(400).json({ error: 'Voting is not open for this request' }); return; }
    if (user.householdId !== request.householdId) { res.status(403).json({ error: 'Not in this household' }); return; }

    const { vote } = req.body;
    if (!vote || !['approve', 'reject'].includes(vote)) { res.status(400).json({ error: 'Vote must be "approve" or "reject"' }); return; }

    const votes: any[] = JSON.parse(request.votes || '[]');
    const voterEntry = votes.find((v: any) => v.memberId === req.userId);
    if (!voterEntry) { res.status(403).json({ error: 'You are not eligible to vote on this transfer' }); return; }
    if (voterEntry.vote !== 'pending') { res.status(400).json({ error: 'You have already voted' }); return; }

    voterEntry.vote = vote;
    voterEntry.votedAt = new Date().toISOString();

    await prisma.ownershipTransferRequest.update({ where: { id: request.id }, data: { votes: JSON.stringify(votes) } });

    // Check tally
    await runTally(request.id);

    // Fetch updated request for response
    const updated = await prisma.ownershipTransferRequest.findUnique({ where: { id: request.id } });
    const parsedVotes = JSON.parse(updated?.votes || '[]');
    const tallies = {
      approve: parsedVotes.filter((v: any) => v.vote === 'approve').length,
      reject: parsedVotes.filter((v: any) => v.vote === 'reject').length,
      pending: parsedVotes.filter((v: any) => v.vote === 'pending').length,
    };

    res.json({ message: 'Vote recorded', status: updated?.status, votes: parsedVotes, voteTallies: tallies });
  } catch (err) { res.status(500).json({ error: 'Failed to cast vote' }); }
});

// Owner triggers revote (only when status=tied and revoteCount===0)
router.post('/transfer-ownership/:id/revote', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user || user.role !== 'owner') { res.status(403).json({ error: 'Only the owner can request a revote' }); return; }

    const request = await prisma.ownershipTransferRequest.findUnique({ where: { id: req.params.id as string } });
    if (!request) { res.status(404).json({ error: 'Transfer request not found' }); return; }
    if (request.status !== 'tied') { res.status(400).json({ error: 'Revote is only available when the vote is tied' }); return; }
    if (request.revoteCount >= 1) { res.status(400).json({ error: 'A revote has already been held. No further revotes are allowed.' }); return; }

    // Reset all votes to pending
    const votes: any[] = JSON.parse(request.votes || '[]');
    votes.forEach((v: any) => { v.vote = 'pending'; v.votedAt = null; });

    const householdMembers = await prisma.user.findMany({ where: { householdId: request.householdId } });
    const eligibleIds = getEligibleVoterIds(householdMembers, request.initiatedById, request.proposedOwnerId);

    await prisma.ownershipTransferRequest.update({
      where: { id: request.id },
      data: {
        status: 'pending',
        votes: JSON.stringify(votes),
        revoteCount: request.revoteCount + 1,
      },
    });

    // Notify eligible voters (fire-and-forget)
    const eligibleMembers = householdMembers.filter((m: any) => eligibleIds.includes(m.id));
    eligibleMembers.forEach((m: any) =>
      createNotification({
        type: 'ownership_transfer_revote',
        title: 'Revote on Ownership Transfer',
        body: `${user.fullName || user.name} has requested a revote on the ownership transfer. Please vote again.`,
        data: { transferRequestId: request.id },
        householdId: request.householdId,
        userId: m.id,
        createdById: user.id,
      })
    );

    logActivity({ householdId: request.householdId, actorId: user.id, actorName: user.fullName || user.name || 'Owner', actionType: 'ownership_transfer', targetId: request.proposedOwnerId, targetName: '' });

    res.json({ message: 'Revote initiated. All votes have been reset.', status: 'pending', revoteCount: request.revoteCount + 1 });
  } catch (err) { res.status(500).json({ error: 'Failed to initiate revote' }); }
});

// Cancel transfer request (Owner only)
router.post('/transfer-ownership/:id/cancel', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!user || user.role !== 'owner') { res.status(403).json({ error: 'Only the owner can cancel a transfer request' }); return; }

    const request = await prisma.ownershipTransferRequest.findUnique({ where: { id: req.params.id as string } });
    if (!request) { res.status(404).json({ error: 'Transfer request not found' }); return; }
    if (request.status === 'completed' || request.status === 'rejected') {
      res.status(400).json({ error: 'This request has already been resolved' }); return;
    }

    await prisma.ownershipTransferRequest.update({ where: { id: request.id }, data: { status: 'cancelled' } });

    notifyAllHouseholdMembers(request.householdId, 'ownership_transfer_cancelled', 'Ownership Transfer Cancelled', `${user.fullName || user.name} has cancelled the ownership transfer request.`, { transferRequestId: request.id }, request.initiatedById);

    logActivity({ householdId: request.householdId, actorId: user.id, actorName: user.fullName || user.name || 'Owner', actionType: 'ownership_transfer', targetId: request.proposedOwnerId, targetName: '' });

    res.json({ message: 'Transfer request cancelled' });
  } catch (err) { res.status(500).json({ error: 'Failed to cancel transfer request' }); }
});

export default router;
