import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Modal, RefreshControl, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import LoadingButton from '../components/LoadingButton';

export default function TransferOwnershipScreen({ navigation }: any) {
  const { user } = useAuthStore();
  const [activeRequest, setActiveRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Initiation state
  const [members, setMembers] = useState<any[]>([]);
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [confirmText, setConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newOwnerPassword, setNewOwnerPassword] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [initLoading, setInitLoading] = useState(false);
  const [votingAction, setVotingAction] = useState<string | null>(null);

  const fetchActiveRequest = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await authApi.getActiveTransfer();
      if (res.data.active) {
        setActiveRequest(res.data.request);
      } else {
        setActiveRequest(null);
      }
    } catch { setActiveRequest(null); }
    finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => {
    fetchActiveRequest();
    authApi.getMembers().then(res => {
      setMembers(res.data.filter((m: any) => m.id !== user?.id));
    }).catch(() => {});
  }, []);

  const handleInitiate = async () => {
    if (!selectedMember) return;
    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
      Alert.alert('Error', 'You must set a 4-6 digit PIN for yourself to use after the transfer'); return;
    }
    if (!newOwnerPassword || newOwnerPassword.length < 4) {
      Alert.alert('Error', 'You must set a password (min 4 characters) for the new owner to use after the transfer'); return;
    }
    setInitLoading(true);
    try {
      const res = await authApi.initiateTransfer(selectedMember.id, password, newPin, newOwnerPassword);
      Alert.alert('Request Created', 'Household members can now vote on the transfer.');
      setShowConfirm(false);
      setConfirmText('');
      setPassword('');
      setNewPin('');
      setNewOwnerPassword('');
      fetchActiveRequest();
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Failed to initiate transfer');
    } finally { setInitLoading(false); }
  };

  const handleVote = async (vote: string) => {
    setVotingAction(vote);
    try {
      const res = await authApi.voteTransfer(activeRequest.id, vote);
      setActiveRequest((prev: any) => ({ ...prev, status: res.data.status, votes: res.data.votes, voteTallies: res.data.voteTallies }));
      if (res.data.status === 'completed') {
        Alert.alert('Transfer Completed', 'Ownership transferred. Logging you out.');
        setTimeout(() => navigation.goBack(), 2000);
      } else if (res.data.status === 'rejected') {
        Alert.alert('Transfer Rejected', 'The ownership transfer was voted down.');
        fetchActiveRequest();
      } else if (res.data.status === 'tied') {
        Alert.alert('Vote Tied', 'The vote was tied. The Owner may request a revote.');
        fetchActiveRequest();
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Failed to cast vote');
    } finally { setVotingAction(null); }
  };

  const handleRevote = async () => {
    Alert.alert('Offer Revote', 'This will reset all votes and ask everyone to vote again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Offer Revote', onPress: async () => {
        try {
          await authApi.revoteTransfer(activeRequest.id);
          Alert.alert('Revote Started', 'All votes have been reset — members can vote again.');
          fetchActiveRequest();
        } catch (err: any) {
          Alert.alert('Error', err?.response?.data?.error || 'Failed to initiate revote');
        }
      }},
    ]);
  };

  const handleCancel = async () => {
    Alert.alert('Cancel Transfer', 'Are you sure? This will cancel the transfer request.', [
      { text: 'No', style: 'cancel' },
      { text: 'Cancel Request', style: 'destructive', onPress: async () => {
        try {
          await authApi.cancelTransfer(activeRequest.id);
          Alert.alert('Cancelled', 'Transfer cancelled');
          setActiveRequest(null);
        } catch (err: any) {
          Alert.alert('Error', err?.response?.data?.error || 'Failed to cancel');
        }
      }},
    ]);
  };

  const isOwner = user?.role === 'owner';
  const canVote = activeRequest?.votes?.some((v: any) => v.memberId === user?.id && v.vote === 'pending');

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  // Show active transfer status
  if (activeRequest) {
    const { voteTallies, votes, status, revoteCount, initiatedById, proposedOwner, initiator } = activeRequest;
    const isRevote = revoteCount > 0;
    const canOfferRevote = isOwner && status === 'tied' && revoteCount === 0;

    return (
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchActiveRequest(true); }} />}>
        {/* Header */}
        <View style={styles.card}>
          <Text style={styles.title}>Ownership Transfer</Text>
          {isRevote && <View style={styles.revoteBadge}><Ionicons name="refresh" size={iconSize.xs} color={colors.primary} /><Text style={styles.revoteBadgeText}>Revote in progress</Text></View>}
          {status === 'tied' && <View style={styles.tieBanner}><Ionicons name="alert-circle" size={iconSize.sm} color={colors.warning} /><Text style={styles.tieBannerText}>Vote tied — waiting for Owner to decide</Text></View>}

          <View style={styles.proposalRow}>
            <Text style={styles.proposalText}>
              <Text style={styles.boldText}>{initiator?.name || 'Owner'}</Text> proposed transferring ownership to <Text style={styles.boldText}>{proposedOwner?.name || 'Proposed Owner'}</Text>
            </Text>
          </View>
        </View>

        {/* Vote Tally */}
        <View style={styles.tallyCard}>
          <View style={styles.tallyStatBar}>
            <View style={styles.tallyStatItem}>
              <Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.success} />
              <Text style={[styles.tallyStatValue, { color: colors.success }]}>{voteTallies?.approve || 0}</Text>
              <Text style={styles.tallyStatLabel}>Approve</Text>
            </View>
            <View style={styles.tallyStatDivider} />
            <View style={styles.tallyStatItem}>
              <Ionicons name="close-circle" size={iconSize.sm} color={colors.error} />
              <Text style={[styles.tallyStatValue, { color: colors.error }]}>{voteTallies?.reject || 0}</Text>
              <Text style={styles.tallyStatLabel}>Reject</Text>
            </View>
            <View style={styles.tallyStatDivider} />
            <View style={styles.tallyStatItem}>
              <Ionicons name="time" size={iconSize.sm} color={colors.textSecondary} />
              <Text style={[styles.tallyStatValue, { color: colors.textSecondary }]}>{voteTallies?.pending || 0}</Text>
              <Text style={styles.tallyStatLabel}>Pending</Text>
            </View>
          </View>
        </View>

        {/* Voter List */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Votes</Text>
          {votes?.map((v: any) => {
            const isCurrentUser = v.memberId === user?.id;
            const voterName = v.memberName || v.memberId.substring(0, 8);
            let icon: string, iconColor: string, label: string;
            if (v.vote === 'approve') { icon = 'checkmark-circle'; iconColor = colors.success; label = 'Approved'; }
            else if (v.vote === 'reject') { icon = 'close-circle'; iconColor = colors.error; label = 'Rejected'; }
            else { icon = 'time'; iconColor = colors.textSecondary; label = 'Pending'; }
            return (
              <View key={v.memberId} style={[styles.voterRow, isCurrentUser && styles.voterRowCurrent]}>
                <View style={styles.voterLeft}>
                  <Ionicons name={icon as any} size={iconSize.md} color={iconColor} />
                  <Text style={[styles.voterName, isCurrentUser && { fontWeight: '700' }]}>{voterName}</Text>
                  {isCurrentUser && <Text style={styles.youBadge}>(you)</Text>}
                </View>
                <Text style={[styles.voteLabel, { color: iconColor }]}>{label}</Text>
              </View>
            );
          })}
        </View>

        {/* Actions */}
        <View style={styles.actionsCard}>
          {canVote && (
            <View style={styles.voteActions}>
              <Text style={styles.votePrompt}>Cast your vote:</Text>
              <View style={styles.voteButtons}>
                <LoadingButton onPress={() => handleVote('approve')} loading={votingAction === 'approve'} title="Approve" icon={<Ionicons name="checkmark" size={iconSize.sm} color="#fff" />} style={[styles.voteBtn, { backgroundColor: colors.success }]} />
                <LoadingButton onPress={() => handleVote('reject')} loading={votingAction === 'reject'} title="Reject" icon={<Ionicons name="close" size={iconSize.sm} color="#fff" />} style={[styles.voteBtn, { backgroundColor: colors.error }]} />
              </View>
            </View>
          )}

          {canOfferRevote && (
            <LoadingButton onPress={handleRevote} title="Offer Revote" icon={<Ionicons name="refresh" size={iconSize.sm} color="#fff" />} style={styles.revoteButton} />
          )}

          {isOwner && (
            <LoadingButton onPress={handleCancel} title="Cancel Transfer Request" icon={<Ionicons name="close-circle" size={iconSize.sm} color="#fff" />} variant="danger" style={styles.cancelButton} />
          )}
        </View>

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    );
  }

  // No active request → show initiation form
  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.card}>
        <Text style={styles.title}>Transfer Ownership</Text>
        <Text style={styles.subtitle}>Select a Co-admin to propose as the new Owner. All eligible household members will vote.</Text>

        {members.length === 0 && (
          <Text style={styles.emptyText}>No co-admins available. Promote a member to co-admin first.</Text>
        )}

        {members.map((m: any) => (
          <TouchableOpacity key={m.id} style={[styles.memberRow, selectedMember?.id === m.id && styles.memberRowSelected]} onPress={() => setSelectedMember(m)}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(m.fullName || m.name || '?')[0]}</Text>
            </View>
            <View style={styles.memberInfo}>
              <Text style={styles.memberName}>{m.fullName || m.name}</Text>
              <Text style={styles.memberRole}>{m.role}</Text>
            </View>
            {selectedMember?.id === m.id && <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.primary} />}
          </TouchableOpacity>
        ))}

        {selectedMember && (
          <LoadingButton onPress={() => setShowConfirm(true)} title="Initiate Transfer Vote" icon={<Ionicons name="swap-horizontal" size={iconSize.sm} color="#fff" />} style={styles.transferButton} />
        )}
      </View>

      <Modal visible={showConfirm} transparent animationType="fade" onRequestClose={() => setShowConfirm(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Initiate Ownership Transfer</Text>
            <Text style={styles.modalWarning}>
              You will propose {selectedMember?.fullName || selectedMember?.name} as the new Owner. All eligible household members will vote on this change.
            </Text>
            <Text style={styles.modalLabel}>Your Current Password</Text>
            <TextInput style={styles.modalInput} value={password} onChangeText={setPassword} secureTextEntry placeholder="Current password" placeholderTextColor={colors.textLight} />
            <Text style={styles.modalLabel}>New PIN for You (after transfer)</Text>
            <TextInput style={styles.modalInput} value={newPin} onChangeText={setNewPin} secureTextEntry keyboardType="number-pad" maxLength={6} placeholder="4-6 digit PIN" placeholderTextColor={colors.textLight} />
            <Text style={styles.modalLabel}>New Password for {selectedMember?.fullName || selectedMember?.name || 'New Owner'}</Text>
            <TextInput style={styles.modalInput} value={newOwnerPassword} onChangeText={setNewOwnerPassword} secureTextEntry placeholder="Min 4 characters" placeholderTextColor={colors.textLight} />
            <Text style={styles.modalLabel}>Type "TRANSFER" to confirm</Text>
            <TextInput style={styles.modalInput} value={confirmText} onChangeText={setConfirmText} placeholder="TRANSFER" placeholderTextColor={colors.textLight} autoCapitalize="characters" />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.disabled }]} onPress={() => setShowConfirm(false)}>
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <LoadingButton onPress={handleInitiate} loading={initLoading} title="Initiate Transfer Vote" disabled={confirmText !== 'TRANSFER' || !password || !newPin || !newOwnerPassword} style={[styles.modalBtn, { backgroundColor: colors.error }]} />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loadingText: { textAlign: 'center', marginTop: 40, fontSize: typography.body, color: colors.textSecondary },
  card: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, ...shadows.lg },
  title: { fontSize: typography.h2, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  subtitle: { fontSize: typography.body, color: colors.textSecondary, marginBottom: spacing.lg },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary, marginTop: spacing.xl },
  memberRow: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border },
  memberRowSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  avatarText: { fontSize: typography.body, fontWeight: '700', color: colors.primary },
  memberInfo: { flex: 1 },
  memberName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  memberRole: { fontSize: typography.caption, color: colors.textSecondary, textTransform: 'capitalize' },
  transferButton: { backgroundColor: colors.error, marginTop: spacing.lg },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: spacing.sm },
  modalWarning: { fontSize: typography.small, color: colors.error, textAlign: 'center', marginBottom: spacing.md, lineHeight: 20 },
  modalLabel: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, marginTop: spacing.sm },
  modalInput: { borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, color: colors.text, marginBottom: spacing.sm },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: spacing.lg },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  modalBtnText: { fontWeight: '600', fontSize: typography.body, color: colors.text },
  revoteBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm, marginBottom: spacing.xs },
  revoteBadgeText: { fontSize: typography.small, fontWeight: '600', color: colors.primary, marginLeft: 4 },
  tieBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.sm, backgroundColor: colors.warningLight, marginTop: spacing.sm },
  tieBannerText: { fontSize: typography.small, fontWeight: '500', color: colors.warning, flex: 1 },
  proposalRow: { marginTop: spacing.md, padding: spacing.md, backgroundColor: colors.background, borderRadius: borderRadius.md },
  proposalText: { fontSize: typography.body, color: colors.text, lineHeight: 22 },
  boldText: { fontWeight: '700' },
  tallyCard: { marginHorizontal: spacing.md, marginBottom: spacing.sm, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm, overflow: 'hidden' },
  tallyStatBar: { flexDirection: 'row' },
  tallyStatItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.md, gap: 2 },
  tallyStatValue: { fontSize: typography.h2, fontWeight: '800' },
  tallyStatLabel: { fontSize: typography.caption, fontWeight: '500', color: colors.textSecondary },
  tallyStatDivider: { width: 1, backgroundColor: colors.borderLight, marginVertical: spacing.sm },
  sectionTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  voterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  voterRowCurrent: { backgroundColor: colors.chipSelectedBg, marginHorizontal: -spacing.md, paddingHorizontal: spacing.md, borderRadius: borderRadius.sm },
  voterLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  voterName: { fontSize: typography.body, color: colors.text, fontWeight: '500' },
  youBadge: { fontSize: typography.caption, color: colors.primary, fontWeight: '600' },
  voteLabel: { fontSize: typography.small, fontWeight: '600' },
  actionsCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, ...shadows.lg },
  voteActions: { marginBottom: spacing.md },
  votePrompt: { fontSize: typography.body, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  voteButtons: { flexDirection: 'row', gap: spacing.sm },
  voteBtn: { flex: 1, flexDirection: 'row', padding: spacing.md, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadows.sm },
  voteBtnText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  revoteButton: { flexDirection: 'row', padding: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginBottom: spacing.sm, ...shadows.sm },
  revoteButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  cancelButton: { flexDirection: 'row', padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.error, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  cancelButtonText: { color: colors.error, fontWeight: '600', fontSize: typography.body },
});
