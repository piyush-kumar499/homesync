export function formatActivityDescription(log: {
  actionType: string;
  actorName: string;
  targetName: string | null;
}): string {
  const actor = log.actorName || 'Someone';
  const target = log.targetName || '';

  const formatters: Record<string, () => string> = {
    announcement_added: () => `${actor} added an announcement`,
    announcement_pinned: () => `${actor} pinned an announcement`,
    announcement_unpinned: () => `${actor} unpinned an announcement`,
    announcement_edited: () => `${actor} edited an announcement`,
    announcement_viewed: () => `${actor} viewed an announcement`,
    announcement_deleted: () => `${actor} deleted an announcement`,
    bill_added: () => `${actor} added bill "${target}"`,
    bill_updated: () => `${actor} updated bill "${target}"`,
    bill_paid: () => `${actor} marked bill "${target}" as paid`,
    bill_unpaid: () => `${actor} marked bill "${target}" as unpaid`,
    bill_deleted: () => `${actor} deleted bill "${target}"`,
    event_added: () => `${actor} added event "${target}"`,
    event_deleted: () => `${actor} deleted event "${target}"`,
    expense_added: () => `${actor} added expense "${target}"`,
    expense_updated: () => `${actor} updated expense "${target}"`,
    expense_deleted: () => `${actor} deleted expense "${target}"`,
    medicine_added: () => `${actor} added medicine "${target}"`,
    medicine_updated: () => `${actor} updated medicine "${target}"`,
    medicine_deleted: () => `${actor} removed medicine "${target}"`,
    dose_logged: () => `${actor} logged a dose of "${target}"`,
    dose_reverted: () => `${actor} reverted a dose of "${target}"`,
    task_added: () => `${actor} added task "${target}"`,
    task_completed: () => `${actor} completed task "${target}"`,
    task_uncompleted: () => `${actor} reopened task "${target}"`,
    task_updated: () => `${actor} updated task "${target}"`,
    task_deleted: () => `${actor} deleted task "${target}"`,
    ownership_transfer: () => {
      if (target) return `${actor} transferred ownership to ${target}`;
      return `${actor} initiated an ownership transfer`;
    },
    expense_settled: () => `${actor} settled an expense`,
    pin_reset: () => `${actor} reset their PIN`,
    role_change: () => `${actor} changed a member's role`,
    member_edit: () => `${actor} edited a member's profile`,
    member_removed: () => `${actor} removed a member`,
    invite_regenerate: () => `${actor} regenerated an invite code`,
  };

  const fn = formatters[log.actionType];
  if (fn) return fn();
  return `${actor} ${log.actionType.replace(/_/g, ' ')}`;
}
