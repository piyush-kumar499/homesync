import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet, ActivityIndicator, RefreshControl, Alert, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { announcementApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import LoadingButton from '../components/LoadingButton';

export default function AnnouncementDetailScreen({ route }: any) {
  const { id, announcement: initial } = route.params;
  const [announcement, setAnnouncement] = useState(initial || { id });
  const [readReceipts, setReadReceipts] = useState<any[]>([]);
  const [readCount, setReadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pinning, setPinning] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [saving, setSaving] = useState(false);
  const { user } = useAuthStore();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [detailRes, receiptsRes] = await Promise.all([
        announcementApi.getById(id || announcement.id),
        announcementApi.getReadReceipts(id || announcement.id),
      ]);
      setAnnouncement(detailRes.data);
      announcementApi.markRead(id || announcement.id).catch(() => {});
      setReadReceipts(receiptsRes.data.readReceipts || []);
      setReadCount(receiptsRes.data.readCount || 0);
      setTotalCount(receiptsRes.data.totalMemberCount || 0);
    } catch {}
    setLoading(false);
  };

  const handlePin = async () => {
    setPinning(true);
    try {
      await announcementApi.pin(announcement.id);
      loadData();
    } catch { Alert.alert('Error', "Couldn't update this announcement — try again"); }
    finally { setPinning(false); }
  };

  const openEdit = () => {
    setEditContent(announcement.content || '');
    setEditModal(true);
  };

  const handleSave = async () => {
    if (!editContent.trim()) return;
    setSaving(true);
    try {
      const res = await announcementApi.update(announcement.id, { content: editContent.trim() });
      setAnnouncement(res.data);
      setEditModal(false);
    } catch { Alert.alert('Error', "Couldn't save changes — try again"); }
    finally { setSaving(false); }
  };

  const canPin = user?.role === 'owner' || user?.role === 'coadmin';
  const canEdit = canPin || announcement.author?.id === user?.id;

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} tintColor={colors.primary} />}>
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.authorRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(announcement.author?.name || '?')[0]}</Text>
            </View>
            <View style={styles.authorInfo}>
              <Text style={styles.authorName}>{announcement.author?.name || 'Unknown'}</Text>
              <Text style={styles.date}>
                {new Date(announcement.createdAt).toLocaleDateString('en-US', {
                  month: 'long', day: 'numeric', year: 'numeric',
                  hour: '2-digit', minute: '2-digit',
                })}
              </Text>
            </View>
            {announcement.pinned && (
              <View style={styles.pinnedBadge}>
                <Ionicons name="pin" size={iconSize.xs} color={colors.warning} />
                <Text style={styles.pinnedBadgeText}>Pinned</Text>
              </View>
            )}
          </View>
        </View>
        <Text style={styles.content}>{announcement.content}</Text>

        {canEdit && (
          <View style={styles.actions}>
            {canPin && (
              <LoadingButton onPress={handlePin} loading={pinning} title={announcement.pinned ? 'Unpin' : 'Pin'} icon={<Ionicons name={announcement.pinned ? 'pin' : 'pin-outline'} size={iconSize.sm} color="#fff" />} variant="primary" style={[styles.actionBtn, announcement.pinned && styles.unpinBtn]} />
            )}
            <LoadingButton onPress={openEdit} title="Edit" icon={<Ionicons name="create-outline" size={iconSize.sm} color="#fff" />} variant="primary" style={styles.actionBtn} />
          </View>
        )}
      </View>

      {/* Read Receipts */}
      <View style={styles.receiptsCard}>
        <View style={styles.receiptsHeader}>
          <Text style={styles.receiptsTitle}>
            Read by {readCount}/{totalCount}
          </Text>
          {readCount > 0 && readCount === totalCount && (
            <View style={styles.allReadBadge}>
              <Ionicons name="checkmark-done" size={iconSize.xs} color={colors.success} />
              <Text style={styles.allReadText}>All read</Text>
            </View>
          )}
        </View>
        {loading ? (
          <ActivityIndicator color={colors.primary} size="small" style={{ marginTop: spacing.sm }} />
        ) : readReceipts.length === 0 ? (
          <Text style={styles.emptyReceipts}>No one has read this yet — it'll show up once they do</Text>
        ) : (
          readReceipts.map((r: any) => (
            <View key={r.userId} style={styles.receiptRow}>
              <View style={styles.receiptAvatar}>
                <Text style={styles.receiptAvatarText}>{(r.name || '?')[0]}</Text>
              </View>
              <View style={styles.receiptInfo}>
                <Text style={styles.receiptName}>{r.name}</Text>
                <Text style={styles.receiptTime}>
                  {new Date(r.readAt).toLocaleDateString('en-US', {
                    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                  })}
                </Text>
              </View>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            </View>
          ))
        )}
      </View>

      <View style={{ height: spacing.xxl }} />
    </ScrollView>

    {/* Edit Modal */}
    <Modal visible={editModal} transparent animationType="fade" onRequestClose={() => setEditModal(false)}>
      <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>Edit Announcement</Text>
          <View style={styles.modalInputWrapper}>
            <TextInput
              style={styles.modalInput}
              value={editContent}
              onChangeText={setEditContent}
              placeholder="Write your announcement..."
              placeholderTextColor={colors.textLight}
              multiline
              scrollEnabled
              textAlignVertical="top"
              autoFocus
            />
          </View>
          <View style={styles.modalActions}>
            <LoadingButton onPress={() => setEditModal(false)} title="Cancel" icon={<Ionicons name="close" size={iconSize.sm} color="#fff" />} variant="primary" style={styles.modalCancelBtn} />
            <LoadingButton onPress={handleSave} loading={saving} title="Save" icon={<Ionicons name="checkmark" size={iconSize.sm} color="#fff" />} disabled={!editContent.trim()} style={styles.modalSaveBtn} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  card: { margin: spacing.md, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  header: { marginBottom: spacing.sm },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  authorInfo: { flex: 1 },
  avatar: { width: 40, height: 40, borderRadius: borderRadius.xl, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: typography.body, fontWeight: '700', color: colors.primary },
  authorName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  date: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 2 },
  pinnedBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.warning + '20', paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.sm },
  pinnedBadgeText: { fontSize: typography.small, fontWeight: '600', color: colors.warning },
  content: { fontSize: typography.body, color: colors.text, lineHeight: 24, marginTop: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  actionBtn: { flex: 1 },
  unpinBtn: { backgroundColor: colors.textSecondary },
  receiptsCard: { margin: spacing.md, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  receiptsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  receiptsTitle: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  allReadBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.success + '15', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: borderRadius.sm },
  allReadText: { fontSize: typography.small, fontWeight: '600', color: colors.success },
  emptyReceipts: { fontSize: typography.small, color: colors.textSecondary, fontStyle: 'italic' },
  receiptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  receiptAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary + '15', alignItems: 'center', justifyContent: 'center' },
  receiptAvatarText: { fontSize: typography.caption, fontWeight: '600', color: colors.primary },
  receiptInfo: { flex: 1 },
  receiptName: { fontSize: typography.small, fontWeight: '500', color: colors.text },
  receiptTime: { fontSize: typography.caption, color: colors.textSecondary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.lg },
  modalContent: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, padding: spacing.lg, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  modalInputWrapper: { maxHeight: 150, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, marginBottom: spacing.md },
  modalInput: { padding: spacing.md, fontSize: typography.body, color: colors.text, minHeight: 100 },
  modalActions: { flexDirection: 'row', gap: spacing.sm },
  modalCancelBtn: { flex: 1, backgroundColor: colors.textSecondary },
  modalSaveBtn: { flex: 1 },
});
