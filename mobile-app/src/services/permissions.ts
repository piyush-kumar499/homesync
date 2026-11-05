// Role-based permission checks
// Roles: owner, coadmin, adult_member, restricted_member, elder_viewer

export function canManageMembers(role: string): boolean {
  return role === 'owner' || role === 'coadmin';
}

export function canResetPins(role: string): boolean {
  return role === 'owner' || role === 'coadmin';
}

export function canDeleteHousehold(role: string): boolean {
  return role === 'owner';
}

export function canAddExpenses(role: string): boolean {
  return role === 'owner' || role === 'coadmin' || role === 'adult_member';
}

export function canEditBills(role: string): boolean {
  return role === 'owner' || role === 'coadmin' || role === 'adult_member';
}

export function canViewFullFinancials(role: string): boolean {
  return role !== 'restricted_member' && role !== 'elder_viewer';
}

export function canOnlyViewAssignedTasks(role: string): boolean {
  return role === 'restricted_member' || role === 'elder_viewer';
}

export function canAddTasks(role: string): boolean {
  return role === 'owner' || role === 'coadmin' || role === 'adult_member';
}

export function canManageMedicines(role: string): boolean {
  return role === 'owner' || role === 'coadmin' || role === 'adult_member';
}

export function canPostAnnouncements(role: string): boolean {
  return role !== 'restricted_member' && role !== 'elder_viewer';
}

export function canAddCalendarEvents(role: string): boolean {
  return role !== 'restricted_member' && role !== 'elder_viewer';
}

export function isElderOrViewer(ageGroup: string, role: string): boolean {
  return ageGroup === 'elder' || role === 'elder_viewer';
}

export function isRestrictedMember(role: string): boolean {
  return role === 'restricted_member';
}

export function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    owner: 'Owner',
    coadmin: 'Co-admin',
    adult_member: 'Adult Member',
    restricted_member: 'Restricted',
    elder_viewer: 'Elder Viewer',
  };
  return labels[role] || role;
}

export function getRoleDescription(role: string): string {
  const descs: Record<string, string> = {
    owner: 'Full access to everything',
    coadmin: 'Can manage members and all features',
    adult_member: 'Full access to expenses, chores, bills, calendar',
    restricted_member: 'Can view and complete assigned tasks only',
    elder_viewer: 'Simplified view, reminders only, has Help button',
  };
  return descs[role] || '';
}

export function canEditMemberRole(actorRole: string, targetRole: string): boolean {
  if (targetRole === 'coadmin' && actorRole !== 'owner') return false;
  if (targetRole === 'owner') return false;
  return true;
}

export function canViewActivityLog(role: string): boolean {
  return role === 'owner' || role === 'coadmin';
}
