import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Alert, Modal, Animated, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canManageMembers, canResetPins, canViewActivityLog, getRoleLabel } from '../services/permissions';
import AnimatedPressable from '../components/AnimatedPressable';
import LoadingButton from '../components/LoadingButton';
import SkeletonMemberList from '../components/skeletons/SkeletonMemberList';

export default function HouseholdScreen({ navigation }: any) {
  const { user, updateUser } = useAuthStore();
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetTarget, setResetTarget] = useState<any>(null);
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [resettingPin, setResettingPin] = useState(false);
  const [leavingHousehold, setLeavingHousehold] = useState(false);
  const fadeAnim = useState(new Animated.Value(0))[0];

  const isAdmin = canManageMembers(user?.role || '');

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const loadMembers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authApi.getMembers();
      setMembers(res.data);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch { setError('Failed to load members. Pull down to retry.'); }
    finally { setLoading(false); setInitialLoading(false); }
  };

  useEffect(() => { loadMembers(); }, []);

  const openResetPin = (member: any) => { setResetTarget(member); setNewPin(''); setConfirmNewPin(''); setResetModalVisible(true); };

  const performResetPin = async () => {
    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) { Alert.alert('Error', 'PIN must be 4-6 digits'); return; }
    if (newPin !== confirmNewPin) { Alert.alert('Error', 'PINs do not match'); return; }
    setResettingPin(true);
    try {
      const res = await authApi.resetPin(resetTarget.id, newPin);
      Alert.alert('PIN Reset', res.data.message || `PIN reset for ${resetTarget.fullName || resetTarget.name}`);
      setResetModalVisible(false);
    } catch (err: any) { Alert.alert('Error', err?.response?.data?.error || "Couldn't reset the PIN — try again"); }
    finally { setResettingPin(false); }
  };

  const handleLeave = () => {
    Alert.alert('Leave Household', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: async () => {
        setLeavingHousehold(true);
        try { await authApi.leaveHousehold(); updateUser({ householdId: undefined, household: undefined, role: 'adult_member' }); } catch { Alert.alert('Error', "Couldn't leave the household — try again"); }
        finally { setLeavingHousehold(false); }
      }},
    ]);
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={loadMembers} tintColor={colors.primary} />}>
      {/* Header */}
      <View style={styles.headerCard}>
        <Ionicons name="people" size={iconSize.xl} color="rgba(255,255,255,0.5)" />
        <Text style={styles.householdName}>{user?.household?.name || 'My Household'}</Text>
        <Text style={styles.memberCount}>{members.length} member{members.length !== 1 ? 's' : ''}</Text>
        {user?.household?.inviteCode && (
          <TouchableOpacity onPress={() => setShowInvite(!showInvite)} style={styles.inviteChip}>
            <Ionicons name={showInvite ? 'eye-off' : 'eye'} size={iconSize.sm} color="#fff" />
            <Text style={styles.inviteText}>{showInvite ? user.household.inviteCode : 'Show Invite Code'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {isAdmin && (
        <View style={styles.actionsSection}>
          <Text style={styles.actionsSectionTitle}>Actions</Text>
          <View style={styles.actionsGrid}>
            <TouchableOpacity onPress={() => navigation.navigate('AddMember', { currentRole: user?.role })} style={styles.actionsGridItem}>
              <View style={[styles.actionsGridIcon, { backgroundColor: colors.primary + '15' }]}>
                <Ionicons name="person-add" size={iconSize.sm} color={colors.primary} />
              </View>
              <Text style={styles.actionsGridText}>Add Member</Text>
            </TouchableOpacity>
            {user?.role === 'owner' && (
              <TouchableOpacity onPress={() => navigation.navigate('TransferOwnership')} style={styles.actionsGridItem}>
                <View style={[styles.actionsGridIcon, { backgroundColor: colors.warning + '20' }]}>
                  <Ionicons name="swap-horizontal" size={iconSize.sm} color={colors.warning} />
                </View>
                <Text style={styles.actionsGridText}>Transfer Ownership</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => {
              Alert.alert('Regenerate Invite Code', 'Anyone with the old code will no longer be able to join. Continue?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Regenerate', style: 'destructive', onPress: async () => {
                  try {
                    const res = await authApi.regenerateInvite();
                    const profileRes = await authApi.getProfile();
                    updateUser({ household: profileRes.data.household });
                    loadMembers();
                    Alert.alert('New Code', res.data.inviteCode);
                  } catch { Alert.alert('Error', "Couldn't regenerate the code — try again"); }
                }},
              ]);
            }} style={styles.actionsGridItem}>
              <View style={[styles.actionsGridIcon, { backgroundColor: colors.primary + '15' }]}>
                <Ionicons name="refresh" size={iconSize.sm} color={colors.primary} />
              </View>
              <Text style={styles.actionsGridText}>Regenerate Code</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate('ActivityLog')} style={styles.actionsGridItem}>
              <View style={[styles.actionsGridIcon, { backgroundColor: colors.surface }]}>
                <Ionicons name="list" size={iconSize.sm} color={colors.textSecondary} />
              </View>
              <Text style={styles.actionsGridText}>Activity Log</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Text style={styles.sectionTitle}>Members</Text>

      {initialLoading ? (
        <View>
          <SkeletonMemberList count={6} />
          {showSlowHint && <Text style={styles.loadingHint}>Still loading, please wait...</Text>}
        </View>
      ) : error ? (
        <View style={styles.errorContainer}>
          <Ionicons name="cloud-offline" size={iconSize.xxl} color={colors.textLight} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={loadMembers} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
      <Animated.View style={{ opacity: fadeAnim }}>
        {members.map((member: any) => {
          const roleColor = member.role === 'owner' ? colors.primary : member.role === 'coadmin' ? colors.warning : colors.border;
          return (
            <TouchableOpacity
              key={member.id}
              style={[styles.memberCard, { borderLeftColor: roleColor }]}
              onPress={() => isAdmin && navigation.navigate('MemberEdit', { member })}
              activeOpacity={isAdmin ? 0.7 : 1}
            >
              <View style={[styles.avatar, { backgroundColor: member.role === 'owner' ? colors.chipSelectedBg : member.role === 'coadmin' ? '#FFF8E1' : '#F0F0F0' }]}>
                <Text style={[styles.avatarText, { color: member.role === 'owner' ? colors.primary : member.role === 'coadmin' ? colors.warning : colors.textSecondary }]}>
                  {(member.fullName || member.name || '?')[0]}
                </Text>
              </View>
              <View style={styles.memberInfo}>
                <Text style={styles.memberName} numberOfLines={1} ellipsizeMode="tail">{member.fullName || member.name || member.phone}</Text>
                <View style={styles.memberMeta}>
                  {member.relation ? <Text style={styles.metaText} numberOfLines={1}>{member.relation} · </Text> : null}
                  <View style={[styles.roleBadge, { backgroundColor: roleColor + '15' }]}>
                    <Text style={[styles.roleText, { color: roleColor }]}>{getRoleLabel(member.role)}</Text>
                  </View>
                  <Text style={styles.metaText}> · {member.ageGroup}</Text>
                </View>
              </View>
              {canResetPins(user?.role || '') && member.id !== user?.id && (
                <View style={styles.memberActions}>
                  <TouchableOpacity style={styles.resetBtn} onPress={() => openResetPin(member)}>
                    <Ionicons name="key" size={iconSize.md} color={colors.primary} />
                  </TouchableOpacity>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </Animated.View>
      )}

      {!initialLoading && user?.role !== 'owner' && (
        <AnimatedPressable onPress={handleLeave} style={styles.leaveButton} disabled={leavingHousehold}>
          {leavingHousehold ? <ActivityIndicator size="small" color="#fff" /> : <><Ionicons name="exit" size={iconSize.sm} color="#fff" /><Text style={styles.leaveButtonText}>Leave Household</Text></>}
        </AnimatedPressable>
      )}

      <View style={{ height: spacing.xxl }} />

      {/* Reset PIN Modal */}
      <Modal visible={resetModalVisible} transparent animationType="fade" onRequestClose={() => setResetModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Reset PIN</Text>
            <Text style={styles.modalSubtitle}>for {resetTarget?.fullName || resetTarget?.name || ''}</Text>
            <TextInput style={styles.modalInput} value={newPin} onChangeText={setNewPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="New PIN (4-6 digits)" placeholderTextColor={colors.textLight} />
            <TextInput style={styles.modalInput} value={confirmNewPin} onChangeText={setConfirmNewPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Confirm PIN" placeholderTextColor={colors.textLight} />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.disabled }]} onPress={() => setResetModalVisible(false)}>
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <LoadingButton onPress={performResetPin} loading={resettingPin} title="Reset PIN" style={[styles.modalBtn, { backgroundColor: colors.success }]} />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.headerBackground, borderRadius: borderRadius.xl, alignItems: 'center', gap: spacing.xs, ...shadows.lg },
  householdName: { fontSize: typography.h2, fontWeight: '700', color: '#fff', marginTop: spacing.xs },
  memberCount: { fontSize: typography.body, color: 'rgba(255,255,255,0.7)' },
  inviteChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: borderRadius.sm },
  inviteText: { color: '#fff', fontSize: typography.body, fontWeight: '500' },
  sectionTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, paddingHorizontal: spacing.md, marginBottom: spacing.sm },
  actionsSection: { marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  actionsSectionTitle: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.sm },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actionsGridItem: { width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, minWidth: 140 },
  actionsGridIcon: { width: 32, height: 32, borderRadius: borderRadius.sm, alignItems: 'center', justifyContent: 'center' },
  actionsGridText: { fontSize: typography.small, fontWeight: '600', color: colors.text, flexShrink: 1 },
  memberCard: { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, borderLeftWidth: 3, ...shadows.sm },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  avatarText: { fontSize: typography.h3, fontWeight: '700' },
  memberInfo: { flex: 1, overflow: 'hidden' },
  memberName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  memberMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 2, flexWrap: 'nowrap' },
  metaText: { fontSize: typography.small, color: colors.textSecondary, flexShrink: 1 },
  roleBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 },
  roleText: { fontSize: typography.caption, fontWeight: '600' },
  memberActions: { flexDirection: 'row', gap: spacing.xs },
  resetBtn: { padding: spacing.sm },
  leaveButton: { flexDirection: 'row', margin: spacing.md, padding: spacing.md, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.error, ...shadows.sm },
  leaveButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center' },
  modalSubtitle: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md },
  modalInput: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, color: colors.text },
  modalButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  modalBtn: { flex: 1, padding: spacing.md, borderRadius: borderRadius.md, alignItems: 'center' },
  modalBtnText: { fontWeight: '600', fontSize: typography.body, color: colors.text },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
});
