import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Animated, ActivityIndicator, Modal, FlatList } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AnimatedPressable from '../components/AnimatedPressable';
import { colors, spacing, typography, shadows, commonStyles, borderRadius, iconSize } from '../theme';
import { useAuthStore } from '../store/authStore';
import { useHouseholdStore } from '../store/householdStore';
import { expenseApi, billApi, taskApi, announcementApi, medicineApi, authApi } from '../services/api';
import { canViewFullFinancials, canAddExpenses, canAddTasks, canEditBills, isRestrictedMember, isElderOrViewer, canViewActivityLog } from '../services/permissions';
import LoadingButton from '../components/LoadingButton';
import SkeletonDashboardStats from '../components/skeletons/SkeletonDashboardStats';
import SkeletonListScreen from '../components/skeletons/SkeletonListScreen';

interface StatCardProps {
  title: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  valueColor?: string;
  badge?: string;
  onPress?: () => void;
}

function StatCard({ title, value, icon, color, valueColor, badge, onPress }: StatCardProps) {
  return (
    <TouchableOpacity onPress={onPress} disabled={!onPress} activeOpacity={onPress ? 0.7 : 1} style={[homeStyles.statCard, { borderLeftColor: color }]}>
      <View style={[homeStyles.statIcon, { backgroundColor: color + '15' }]}>
        <Ionicons name={icon} size={iconSize.md} color={color} />
      </View>
      <Text style={homeStyles.statTitle}>{title}</Text>
      <Text style={[homeStyles.statValue, { color: valueColor || color }]}>{value}</Text>
      {badge && (
        <View style={[homeStyles.statBadge, { backgroundColor: color + '18' }]}>
          <Text style={[homeStyles.statBadgeText, { color }]}>{badge}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { user } = useAuthStore();
  const { members, fetchMembers } = useHouseholdStore();
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [summary, setSummary] = useState<any>({});
  const [bills, setBills] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [activeTransfer, setActiveTransfer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const restricted = isRestrictedMember(user?.role || '');
  const canFinancials = canViewFullFinancials(user?.role || '');
  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await fetchMembers();
      const [expRes, billRes, taskRes, annoRes, medRes, transferRes] = await Promise.all([
        expenseApi.getSummary().catch(() => ({ data: { total: 0, byCategory: {} } })),
        billApi.getAll().catch(() => ({ data: [] })),
        taskApi.getAll().catch(() => ({ data: [] })),
        announcementApi.getAll().catch(() => ({ data: [] })),
        medicineApi.getAll().catch(() => ({ data: [] })),
        authApi.getActiveTransfer().catch(() => ({ data: { active: false } })),
      ]);
      setSummary(expRes.data);
      setBills(billRes.data);
      setTasks(taskRes.data);
      setAnnouncements(annoRes.data);
      setMedicines(medRes.data);
      setActiveTransfer(transferRes.data.active ? transferRes.data.request : null);
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    } catch {
      setError('Failed to load dashboard. Pull down to retry.');
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadData(); }, []));

  const unpaidBills = bills.filter((b: any) => !b.paid).length;
  const openTasks = tasks.filter((t: any) => !t.completed).length;

  return (
    <View style={{ flex: 1 }}>
    <ScrollView style={homeStyles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} tintColor={colors.primary} />}>
      {/* Welcome Section */}
      <View style={homeStyles.welcomeSection}>
        <View style={homeStyles.welcomeRow}>
          <View>
            <Text style={homeStyles.greeting}>Welcome back,</Text>
            <Text style={homeStyles.userName}>{user?.name || 'Family Member'}</Text>
            <Text style={homeStyles.householdName}>{user?.household?.name || ''}</Text>
          </View>
        </View>
      </View>

      {/* Stats Grid */}
      {initialLoading ? (
        <View>
          <SkeletonDashboardStats />
          {showSlowHint && <Text style={homeStyles.loadingHint}>Still loading, please wait...</Text>}
        </View>
      ) : error ? (
        <View style={homeStyles.errorContainer}>
          <Ionicons name="cloud-offline" size={iconSize.xxl} color={colors.textLight} />
          <Text style={homeStyles.errorText}>{error}</Text>
          <TouchableOpacity onPress={loadData} style={homeStyles.retryButton}>
            <Text style={homeStyles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
      <Animated.View style={{ opacity: fadeAnim, paddingHorizontal: spacing.md, marginBottom: spacing.md }}>
        <Text style={homeStyles.sectionLabel}>Overview</Text>
        <View style={homeStyles.statsGrid}>
          <StatCard title="Month Spend" value={canFinancials ? `$${summary.total?.toFixed(0) || '0'}` : '---'} icon="wallet" color={colors.primary} />
          <StatCard title="Members" value={`${members.length}`} icon="people" color={colors.secondary} onPress={() => setShowMembersModal(true)} />
          <StatCard title="Open Tasks" value={`${openTasks}`} icon="checkmark-circle" color={openTasks > 0 ? colors.warning : colors.success} valueColor={openTasks > 0 ? colors.warning : colors.success} onPress={() => navigation.navigate('Tasks')} />
          <StatCard title="Due Bills" value={`${unpaidBills}`} icon="receipt" color={unpaidBills > 0 ? colors.error : colors.success} badge={unpaidBills > 0 ? 'Needs action' : undefined} onPress={() => navigation.navigate('Bills', { filter: 'unpaid' })} />
        </View>
      </Animated.View>
      )}

      {/* Quick Actions */}
      <View style={homeStyles.sectionCard}>
        <Text style={[homeStyles.sectionLabel, { marginTop: 0 }]}>Quick Actions</Text>
        <View style={homeStyles.actionsCard}>
        {!restricted && canAddExpenses(user?.role || '') && (
          <AnimatedPressable onPress={() => navigation.navigate('AddExpense')} style={homeStyles.actionChip}>
            <Ionicons name="add-circle" size={iconSize.sm} color={colors.primary} />
            <Text style={homeStyles.actionChipText}>Expense</Text>
          </AnimatedPressable>
        )}
        {canAddTasks(user?.role || '') && (
          <AnimatedPressable onPress={() => navigation.navigate('AddTask')} style={homeStyles.actionChip}>
            <Ionicons name="add-circle" size={iconSize.sm} color={colors.success} />
            <Text style={homeStyles.actionChipText}>Task</Text>
          </AnimatedPressable>
        )}
        {!restricted && canEditBills(user?.role || '') && (
          <AnimatedPressable onPress={() => navigation.navigate('AddBill')} style={homeStyles.actionChip}>
            <Ionicons name="add-circle" size={iconSize.sm} color={colors.warning} />
            <Text style={homeStyles.actionChipText}>Bill</Text>
          </AnimatedPressable>
        )}
        {!restricted && canFinancials && (
          <AnimatedPressable onPress={() => navigation.navigate('Settlements')} style={[homeStyles.actionChip, { backgroundColor: colors.primary + '12' }]}>
            <Ionicons name="swap-horizontal" size={iconSize.sm} color={colors.primary} />
            <Text style={[homeStyles.actionChipText, { color: colors.primary }]}>Settle</Text>
          </AnimatedPressable>
        )}
      </View>
      </View>

      {/* Needs Your Attention */}
      {(activeTransfer || announcements.filter((a: any) => !a.hasCurrentUserRead).length > 0) && (
        <>
        <Text style={homeStyles.sectionLabel}>Needs Your Attention</Text>
        {activeTransfer && (
        <AnimatedPressable onPress={() => navigation.navigate('TransferOwnership')} style={homeStyles.transferBanner}>
          <View style={homeStyles.transferBannerLeft}>
            <Ionicons name="swap-horizontal" size={iconSize.sm} color="#fff" />
            <View style={homeStyles.transferBannerText}>
              <Text style={homeStyles.transferBannerTitle}>Ownership Transfer Vote</Text>
              <Text style={homeStyles.transferBannerSub}>{activeTransfer.proposedOwner?.name || 'Unknown'} proposed as new Owner · {activeTransfer.voteTallies?.pending || 0} votes remaining</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={iconSize.sm} color="rgba(255,255,255,0.7)" />
        </AnimatedPressable>
        )}
        {announcements.filter((a: any) => !a.hasCurrentUserRead).length > 0 && (
        <AnimatedPressable onPress={() => navigation.navigate('Board')} style={homeStyles.unreadCard}>
          <Ionicons name="megaphone" size={iconSize.sm} color={colors.primary} />
          <Text style={homeStyles.unreadText}>
            {announcements.filter((a: any) => !a.hasCurrentUserRead).length} unread announcement(s)
          </Text>
          <Ionicons name="chevron-forward" size={iconSize.xs} color={colors.textSecondary} />
        </AnimatedPressable>
        )}
        </>
      )}

      {/* Pending Medicines (adult_member only) */}
      {user?.role === 'adult_member' && medicines.filter((m: any) => {
        const today = new Date().toISOString().split('T')[0];
        const logs = m.doseLogs || [];
        const takenToday = logs.some((l: any) => l.takenAt?.startsWith(today));
        return !takenToday && m.memberId === user?.id;
      }).length > 0 && (
        <View style={homeStyles.medSection}>
          <View style={homeStyles.medHeader}>
            <Text style={homeStyles.medTitle}>Today's Medicines</Text>
            <LoadingButton onPress={async () => {
              if (markingAll) return;
              setMarkingAll(true);
              const pending = medicines.filter((m: any) => {
                const today = new Date().toISOString().split('T')[0];
                const logs = m.doseLogs || [];
                return !logs.some((l: any) => l.takenAt?.startsWith(today)) && m.memberId === user?.id;
              });
              for (const m of pending) {
                try { await medicineApi.log(m.id, new Date().toISOString()); } catch {}
              }
              setMarkingAll(false);
              loadData();
            }} loading={markingAll} title="Mark all taken" style={homeStyles.markAllBtn} />
          </View>
          {medicines.filter((m: any) => {
            const today = new Date().toISOString().split('T')[0];
            const logs = m.doseLogs || [];
            const takenToday = logs.some((l: any) => l.takenAt?.startsWith(today));
            return !takenToday && m.memberId === user?.id;
          }).slice(0, 3).map((m: any) => (
            <View key={m.id} style={homeStyles.medRow}>
              <Ionicons name="medkit" size={iconSize.xs} color={colors.textSecondary} />
              <Text style={homeStyles.medName}>{m.name} - {m.dosage}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Pinned Announcements */}
      {announcements.filter((a: any) => a.pinned).slice(0, 2).map((a: any) => (
        <View key={a.id} style={homeStyles.pinnedCard}>
          <Ionicons name="megaphone" size={iconSize.sm} color={colors.warning} />
          <Text style={homeStyles.pinnedText} numberOfLines={2}>{a.content}</Text>
        </View>
      ))}

      <View style={{ height: spacing.xxl }} />
    </ScrollView>

    {/* Members Modal */}
    <Modal visible={showMembersModal} transparent animationType="fade" onRequestClose={() => setShowMembersModal(false)}>
      <TouchableOpacity style={homeStyles.modalOverlay} activeOpacity={1} onPress={() => setShowMembersModal(false)}>
        <View style={homeStyles.membersModal}>
          <View style={homeStyles.membersModalHeader}>
            <Text style={homeStyles.membersModalTitle}>Members ({members.length})</Text>
            <TouchableOpacity onPress={() => setShowMembersModal(false)}>
              <Ionicons name="close" size={iconSize.md} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <FlatList
            data={members}
            keyExtractor={(m) => m.id}
            renderItem={({ item }) => (
              <View style={homeStyles.memberRow}>
                <View style={homeStyles.memberAvatar}>
                  <Text style={homeStyles.memberAvatarText}>{(item.name || '?')[0]}</Text>
                </View>
                <View style={homeStyles.memberInfo}>
                  <Text style={homeStyles.memberName}>{item.name}</Text>
                  <Text style={homeStyles.memberPhone}>{item.phone || 'No phone'}</Text>
                </View>
                <View style={[homeStyles.memberRoleBadge, { backgroundColor: item.role === 'owner' ? colors.warning + '20' : item.role === 'coadmin' ? colors.primary + '20' : colors.border }]}>
                  <Text style={[homeStyles.memberRoleText, { color: item.role === 'owner' ? colors.warning : item.role === 'coadmin' ? colors.primary : colors.textSecondary }]}>{item.role}</Text>
                </View>
              </View>
            )}
            style={homeStyles.membersList}
          />
        </View>
      </TouchableOpacity>
    </Modal>
    </View>
  );
}

const homeStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  welcomeSection: { padding: spacing.xl, paddingVertical: spacing.lg, backgroundColor: colors.headerBackground, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  welcomeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: typography.small, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.5 },
  userName: { fontSize: typography.h2, fontWeight: '700', color: '#fff', marginTop: 1 },
  householdName: { fontSize: typography.small, color: 'rgba(255,255,255,0.6)', marginTop: 1 },
  avatarCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: typography.h3, fontWeight: '700', color: '#fff' },
  sectionLabel: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, letterSpacing: 1, textTransform: 'uppercase', marginTop: spacing.md, marginBottom: spacing.sm, paddingHorizontal: spacing.md },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statCard: { width: '48%', backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, padding: spacing.md, borderLeftWidth: 3, ...shadows.sm, marginBottom: 0 },
  statIcon: { width: 36, height: 36, borderRadius: borderRadius.sm, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  statTitle: { fontSize: typography.caption, color: colors.textSecondary, fontWeight: '500' },
  statValue: { fontSize: typography.h3, fontWeight: '700', marginTop: 2 },
  statBadge: { marginTop: spacing.xs, paddingVertical: 2, paddingHorizontal: spacing.sm, borderRadius: borderRadius.sm, alignSelf: 'flex-start' },
  statBadgeText: { fontSize: typography.caption, fontWeight: '600' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.md, gap: spacing.sm, marginBottom: spacing.sm },
  actionsCard: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actionChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, gap: spacing.xs, ...shadows.sm },
  actionChipText: { fontSize: typography.small, fontWeight: '600', color: colors.text },
  transferBanner: { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.warning, gap: spacing.sm, ...shadows.sm },
  transferBannerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  transferBannerText: { flex: 1 },
  transferBannerTitle: { fontSize: typography.body, fontWeight: '700', color: '#fff' },
  transferBannerSub: { fontSize: typography.caption, color: 'rgba(255,255,255,0.8)', marginTop: 1 },
  unreadCard: { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.chipSelectedBg, borderLeftWidth: 3, borderLeftColor: colors.primary, gap: spacing.sm },
  unreadText: { flex: 1, fontSize: typography.small, color: colors.primary, fontWeight: '500' },
  sectionCard: { marginHorizontal: spacing.md, marginBottom: spacing.sm, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, ...shadows.sm },
  medSection: { marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  medHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  medTitle: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  markAllBtn: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, backgroundColor: colors.primary + '15', borderRadius: borderRadius.sm },
  medRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  medName: { fontSize: typography.small, color: colors.textSecondary },
  pinnedCard: { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.warningLight, borderLeftWidth: 3, borderLeftColor: colors.warning, gap: spacing.sm },
  pinnedText: { flex: 1, fontSize: typography.small, color: colors.warning, fontWeight: '500' },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.lg },
  membersModal: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, maxHeight: '70%', ...shadows.lg, overflow: 'hidden' },
  membersModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  membersModalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text },
  membersList: { paddingHorizontal: spacing.md },
  memberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  memberAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center' },
  memberAvatarText: { fontSize: typography.body, fontWeight: '700', color: colors.primary },
  memberInfo: { flex: 1, marginLeft: spacing.sm },
  memberName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  memberPhone: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 1 },
  memberRoleBadge: { paddingVertical: 2, paddingHorizontal: spacing.sm, borderRadius: borderRadius.sm },
  memberRoleText: { fontSize: typography.caption, fontWeight: '600' },
});
