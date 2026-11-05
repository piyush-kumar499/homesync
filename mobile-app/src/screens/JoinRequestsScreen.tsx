import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuthStore } from '../store/authStore';
import { authApi } from '../services/api';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import LoadingButton from '../components/LoadingButton';

interface JoinRequestItem {
  id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  requestedRole: string;
  createdAt: string;
}

export default function JoinRequestsScreen() {
  const navigation = useNavigation();
  const { user } = useAuthStore();
  const [requests, setRequests] = useState<JoinRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [approveModal, setApproveModal] = useState<{ visible: boolean; request: JoinRequestItem | null }>({ visible: false, request: null });
  const [selectedRole, setSelectedRole] = useState('member');
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const householdId = user?.householdId || '';

  const fetchRequests = useCallback(async (silent = false) => {
    if (!householdId) return;
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await authApi.getJoinRequests(householdId);
      setRequests(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to load');
    } finally { if (!silent) setLoading(false); setRefreshing(false); }
  }, [householdId]);

  useFocusEffect(useCallback(() => { fetchRequests(); }, [fetchRequests]));

  const handleRefresh = () => { setRefreshing(true); fetchRequests(true); };

  const handleApprove = async () => {
    if (!approveModal.request) return;
    setApproving(true); setActionError('');
    try {
      await authApi.approveJoinRequest(approveModal.request.id, selectedRole);
      setRequests((prev) => prev.filter((r) => r.id !== approveModal.request!.id));
      setApproveModal({ visible: false, request: null });
    } catch (err: any) {
      const code = err?.response?.status;
      const msg = err?.response?.data?.error || 'Failed to approve';
      if (code === 409) {
        setActionError('This request was already handled');
        setRequests((prev) => prev.filter((r) => r.id !== approveModal.request!.id));
        setTimeout(() => setApproveModal({ visible: false, request: null }), 1500);
      } else {
        setActionError(msg);
      }
    } finally { setApproving(false); }
  };

  const handleReject = (req: JoinRequestItem) => {
    Alert.alert(
      'Reject Request',
      `Reject this request from ${req.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            setRejecting(req.id); setActionError('');
            try {
              await authApi.rejectJoinRequest(req.id);
              setRequests((prev) => prev.filter((r) => r.id !== req.id));
            } catch (err: any) {
              const code = err?.response?.status;
              const msg = err?.response?.data?.error || 'Failed to reject';
              if (code === 409) {
                setActionError('This request was already handled');
                setRequests((prev) => prev.filter((r) => r.id !== req.id));
              } else {
                setActionError(msg);
              }
            } finally { setRejecting(null); }
          },
        },
      ]
    );
  };

  const getRelativeTime = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error && requests.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={iconSize.xxl} color={colors.textLight} />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity onPress={() => fetchRequests()} style={styles.retryBtn}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
      >
        {actionError ? (
          <View style={styles.actionErrorBanner}>
            <Ionicons name="alert-circle" size={iconSize.sm} color={colors.error} />
            <Text style={styles.actionErrorText}>{actionError}</Text>
          </View>
        ) : null}

        {requests.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={iconSize.xxl * 1.5} color={colors.textLight} />
            <Text style={styles.emptyTitle}>No pending join requests</Text>
            <Text style={styles.emptySubtitle}>When someone requests to join your family, it will appear here.</Text>
          </View>
        ) : (
          requests.map((req) => (
            <View key={req.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardAvatar}>
                  <Text style={styles.cardAvatarText}>{(req.name || '?')[0].toUpperCase()}</Text>
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName}>{req.name}</Text>
                  <Text style={styles.cardDetail}>{req.phone} · {req.email}</Text>
                </View>
              </View>
              <Text style={styles.requestedTime}>Requested {getRelativeTime(req.createdAt)}</Text>
              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.rejectBtn]}
                  onPress={() => handleReject(req)}
                  disabled={rejecting === req.id}
                >
                  {rejecting === req.id ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <>
                      <Ionicons name="close" size={iconSize.sm} color={colors.danger} />
                      <Text style={styles.rejectBtnText}>Reject</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.approveBtn]}
                  onPress={() => { setSelectedRole('member'); setApproveModal({ visible: true, request: req }); }}
                >
                  <Ionicons name="checkmark" size={iconSize.sm} color={colors.success} />
                  <Text style={styles.approveBtnText}>Approve</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Approve Modal */}
      <Modal visible={approveModal.visible} transparent animationType="fade" onRequestClose={() => setApproveModal({ visible: false, request: null })}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setApproveModal({ visible: false, request: null })}>
          <TouchableOpacity style={styles.modalContent} activeOpacity={1}>
            <Text style={styles.modalTitle}>Approve Request</Text>
            <Text style={styles.modalSubtitle}>Assign a role to {approveModal.request?.name}</Text>

            <View style={styles.roleOptions}>
              {['member', 'coadmin', 'elder_viewer'].map((role) => (
                <TouchableOpacity
                  key={role}
                  style={[styles.roleOption, selectedRole === role && styles.roleOptionSelected]}
                  onPress={() => setSelectedRole(role)}
                >
                  <Ionicons
                    name={selectedRole === role ? 'radio-button-on' : 'radio-button-off'}
                    size={iconSize.md}
                    color={selectedRole === role ? colors.primary : colors.textSecondary}
                  />
                  <View>
                    <Text style={[styles.roleLabel, selectedRole === role && { color: colors.primary }]}>
                      {role === 'member' ? 'Member' : role === 'coadmin' ? 'Co-admin' : 'Elder Viewer'}
                    </Text>
                    <Text style={styles.roleDesc}>
                      {role === 'member' ? 'Can create and edit items' :
                       role === 'coadmin' ? 'Full managing permissions' :
                       'View-only access'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            {actionError ? (
              <Text style={styles.modalError}>{actionError}</Text>
            ) : null}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setApproveModal({ visible: false, request: null })}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <LoadingButton
                onPress={handleApprove}
                loading={approving}
                title="Confirm Approval"
                style={styles.modalConfirm}
              />
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.md, paddingBottom: spacing.xl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background, gap: spacing.md, padding: spacing.xl },
  errorText: { color: colors.textSecondary, fontSize: typography.body, textAlign: 'center' },
  retryBtn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.md },
  retryBtnText: { color: '#fff', fontWeight: '600' },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl * 2, gap: spacing.md },
  emptyTitle: { fontSize: typography.h3, fontWeight: '600', color: colors.text },
  emptySubtitle: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center', paddingHorizontal: spacing.xl, lineHeight: 22 },
  card: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md, ...shadows.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  cardAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center' },
  cardAvatarText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  cardInfo: { flex: 1 },
  cardName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  cardDetail: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 2 },
  requestedTime: { fontSize: typography.caption, color: colors.textLight, marginBottom: spacing.md, marginLeft: 52 },
  cardActions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end', borderTopWidth: 1, borderTopColor: colors.borderLight, paddingTop: spacing.sm },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: borderRadius.md, minWidth: 90, justifyContent: 'center' },
  rejectBtn: { backgroundColor: colors.dangerLight },
  rejectBtnText: { color: colors.danger, fontWeight: '600', fontSize: typography.small },
  approveBtn: { backgroundColor: colors.successLight },
  approveBtnText: { color: colors.success, fontWeight: '600', fontSize: typography.small },
  actionErrorBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.error + '10', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.md, gap: spacing.sm },
  actionErrorText: { color: colors.error, fontSize: typography.small, flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center' },
  modalSubtitle: { fontSize: typography.small, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.lg, marginTop: spacing.xs },
  roleOptions: { gap: spacing.sm, marginBottom: spacing.lg },
  roleOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border },
  roleOptionSelected: { borderColor: colors.primary, backgroundColor: colors.primary + '08' },
  roleLabel: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  roleDesc: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 2 },
  modalError: { color: colors.error, fontSize: typography.small, textAlign: 'center', marginBottom: spacing.sm },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  modalCancel: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  modalCancelText: { color: colors.textSecondary, fontWeight: '600', fontSize: typography.body },
  modalConfirm: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
});
