import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, RefreshControl, Alert, Animated, KeyboardAvoidingView, Platform, ActivityIndicator, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { announcementApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canPostAnnouncements } from '../services/permissions';
import LoadingButton from '../components/LoadingButton';
import SkeletonAnnouncements from '../components/skeletons/SkeletonAnnouncements';
import CardActionsMenu from '../components/CardActionsMenu';

export default function AnnouncementsScreen({ navigation }: any) {
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [newContent, setNewContent] = useState('');
  const [posting, setPosting] = useState(false);
  const [kebabItem, setKebabItem] = useState<any>(null);
  const [kebabRect, setKebabRect] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const buttonRefs = useRef<Map<string, View>>(new Map());
  const [editItem, setEditItem] = useState<any>(null);
  const [editContent, setEditContent] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const { user } = useAuthStore();
  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const fetchAnnouncements = useCallback(async () => {
    setError(null);
    try {
      const res = await announcementApi.getAll();
      setAnnouncements(res.data);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch {
      setError('Failed to load announcements. Pull down to retry.');
    }
  }, []);

  useEffect(() => {
    (async () => {
      await fetchAnnouncements();
      setInitialLoading(false);
    })();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchAnnouncements();
    setRefreshing(false);
  }, [fetchAnnouncements]);

  const handlePost = async () => {
    if (!newContent.trim()) return;
    setPosting(true);
    try {
      const res = await announcementApi.create({ content: newContent.trim() });
      setNewContent('');
      setAnnouncements(prev => [{ ...res.data, author: user }, ...prev]);
    } catch { Alert.alert('Error', "Couldn't post — check your connection and try again"); }
    finally { setPosting(false); }
  };

  const handleDelete = async (id: string) => {
    Alert.alert('Delete', 'Remove this announcement?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const item = announcements.find(a => a.id === id);
        setAnnouncements(prev => prev.filter(a => a.id !== id));
        try { await announcementApi.delete(id); }
        catch {
          if (item) setAnnouncements(prev => [...prev, item]);
          Alert.alert('Error', "Couldn't delete this — try again");
        }
      }},
    ]);
  };

  const canPost = canPostAnnouncements(user?.role || '');
  const canPin = user?.role === 'owner' || user?.role === 'coadmin';

  const handleCardTap = useCallback(async (id: string) => {
    try {
      await announcementApi.markRead(id);
      setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, hasCurrentUserRead: true, readReceiptCount: a.hasCurrentUserRead ? a.readReceiptCount : (a.readReceiptCount || 0) + 1 } : a));
    } catch { /* silently fail — navigation proceeds regardless */ }
    navigation.navigate('AnnouncementDetail', { id });
  }, [navigation]);

  const handlePin = useCallback(async (id: string) => {
    try {
      await announcementApi.pin(id);
      setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, pinned: !a.pinned } : a));
    } catch { Alert.alert('Error', "Couldn't update this announcement — try again"); }
  }, []);

  const handleEdit = useCallback((item: any) => {
    setEditContent(item.content || '');
    setEditItem(item);
  }, []);

  const handleEditSave = async () => {
    if (!editContent.trim() || !editItem) return;
    setEditSaving(true);
    try {
      const res = await announcementApi.update(editItem.id, { content: editContent.trim() });
      setAnnouncements(prev => prev.map(a => a.id === editItem.id ? { ...a, content: res.data.content } : a));
      setEditItem(null);
    } catch { Alert.alert('Error', "Couldn't save changes — try again"); }
    finally { setEditSaving(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      {/* Post Input */}
      {canPost && (
        <View style={styles.composerCard}>
          <View style={styles.composerInputWrapper}>
            <TextInput
              style={styles.composerInput}
              value={newContent}
              onChangeText={setNewContent}
              placeholder="Write something for the family board..."
              placeholderTextColor={colors.textLight}
              multiline
              scrollEnabled
              textAlignVertical="top"
            />
          </View>
          <LoadingButton onPress={handlePost} loading={posting} title="Post to Board" icon={<Ionicons name="send" size={iconSize.sm} color="#fff" />} style={styles.postButton} />
        </View>
      )}

      {/* Announcements */}
      {initialLoading ? (
        <View>
          <SkeletonAnnouncements count={4} />
          {showSlowHint && <Text style={styles.loadingHint}>Still loading, please wait...</Text>}
        </View>
      ) : error ? (
        <View style={styles.errorContainer}>
          <Ionicons name="cloud-offline" size={iconSize.xxl} color={colors.textLight} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={onRefresh} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
      <Animated.View style={{ opacity: fadeAnim }}>
        {announcements.map((a: any) => {
          const canEdit = canPin || a.author?.id === user?.id;
          const isUnread = !a.hasCurrentUserRead;
          return (
          <TouchableOpacity key={a.id} onPress={() => handleCardTap(a.id)} style={[styles.announcementCard, a.pinned && styles.announcementCardPinned]} activeOpacity={0.7}>
            <View style={styles.announcementHeader}>
              <View style={styles.authorInfo}>
                <View style={styles.avatar}>
                  {isUnread && <View style={styles.unreadDot} />}
                  <Text style={styles.avatarText}>{(a.author?.name || '?')[0]}</Text>
                </View>
                <View>
                  <Text style={[styles.authorName, isUnread && styles.unreadText]}>{a.author?.name || 'Unknown'}</Text>
                  <Text style={styles.date}>
                    {new Date(a.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
              </View>
              <View style={styles.headerRight}>
                {a.pinned && <Ionicons name="pin" size={iconSize.sm} color={colors.warning} />}
                {canEdit && (
                  <TouchableOpacity
                    ref={(el) => {
                      if (el) buttonRefs.current.set(a.id, el);
                      else buttonRefs.current.delete(a.id);
                    }}
                    onPress={(e) => { e.stopPropagation(); const ref = buttonRefs.current.get(a.id); if (ref) { ref.measureInWindow((x: number, y: number, width: number, height: number) => { setKebabRect({ x, y, width, height }); setKebabItem(a); }); } }}
                    style={styles.kebabBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="ellipsis-vertical" size={iconSize.sm} color={colors.textSecondary} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
            <Text style={[styles.content, isUnread && styles.unreadText]}>{a.content}</Text>
            {isUnread && <View style={styles.unreadBadge}><Text style={styles.unreadBadgeText}>New</Text></View>}
            {user?.role === 'owner' || user?.role === 'coadmin' ? (
              a.totalMemberCount ? (
                <View style={styles.readReceiptsRow}>
                  <Text style={styles.readReceipts}>
                    Read by {a.readReceiptCount || 0}/{a.totalMemberCount || '?'}
                  </Text>
                </View>
              ) : null
            ) : null}
          </TouchableOpacity>
          );
        })}
      </Animated.View>
      )}

      {!initialLoading && !error && announcements.length === 0 && (
        <View style={styles.emptyState}>
          <View style={{ width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}>
            <Ionicons name="megaphone" size={iconSize.xl} color={colors.textLight} />
          </View>
          <Text style={styles.emptyText}>The family board is quiet — post the first announcement!</Text>
        </View>
      )}
      <CardActionsMenu
        visible={!!kebabItem}
        onClose={() => setKebabItem(null)}
        anchorRect={kebabRect}
        actions={(() => {
          const a = kebabItem;
          if (!a) return [];
          const items: any[] = [];
          if (canPin || a.author?.id === user?.id) {
            items.push({ label: 'Edit', icon: 'create-outline' as const, onPress: () => handleEdit(a) });
          }
          if (canPin) {
            items.push({ label: a.pinned ? 'Unpin' : 'Pin', icon: 'pin' as const, onPress: () => handlePin(a.id) });
          }
          if (canPin || a.author?.id === user?.id) {
            items.push({ label: 'Delete', icon: 'trash-outline' as const, color: colors.error, onPress: () => handleDelete(a.id) });
          }
          return items;
        })()}
      />
      <View style={{ height: spacing.xxl }} />
    </ScrollView>

    {/* Edit Modal */}
    <Modal visible={!!editItem} transparent animationType="fade" onRequestClose={() => setEditItem(null)}>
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
            <LoadingButton onPress={() => setEditItem(null)} title="Cancel" icon={<Ionicons name="close" size={iconSize.sm} color="#fff" />} variant="primary" style={styles.modalCancelBtn} />
            <LoadingButton onPress={handleEditSave} loading={editSaving} title="Save" icon={<Ionicons name="checkmark" size={iconSize.sm} color="#fff" />} disabled={!editContent.trim()} style={styles.modalSaveBtn} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
    composerCard: { margin: spacing.md, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  input: { borderRadius: borderRadius.md, padding: spacing.md, minHeight: 80, textAlignVertical: 'top', backgroundColor: colors.background, fontSize: typography.body, color: colors.text, borderWidth: 1, borderColor: colors.border },
  composerInputWrapper: { maxHeight: 120, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  composerInput: { padding: spacing.md, fontSize: typography.body, color: colors.text, minHeight: 80 },
  postButton: { marginTop: spacing.sm },
  announcementCard: { marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  unreadText: { fontWeight: '700' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, position: 'absolute', top: -2, right: -2, zIndex: 1 },
  unreadBadge: { alignSelf: 'flex-start', marginTop: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 2, backgroundColor: colors.primary + '20', borderRadius: borderRadius.sm },
  unreadBadgeText: { fontSize: typography.small, fontWeight: '600', color: colors.primary },
  announcementCardPinned: { borderLeftWidth: 3, borderLeftColor: colors.warning },
  announcementHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  kebabBtn: { padding: spacing.xs },
  authorInfo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: typography.body, fontWeight: '700', color: colors.primary },
  authorName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  date: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 1 },
  content: { fontSize: typography.body, color: colors.text, marginTop: spacing.sm, lineHeight: 22 },
  readReceiptsRow: { alignItems: 'flex-end', marginTop: spacing.xs },
  readReceipts: { fontSize: typography.caption, color: colors.textSecondary, fontStyle: 'italic' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.lg },
  modalContent: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, padding: spacing.lg, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  modalInputWrapper: { maxHeight: 150, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, marginBottom: spacing.md },
  modalInput: { padding: spacing.md, fontSize: typography.body, color: colors.text, minHeight: 100 },
  modalActions: { flexDirection: 'row', gap: spacing.sm },
  modalCancelBtn: { flex: 1, backgroundColor: colors.textSecondary },
  modalSaveBtn: { flex: 1 },
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
});
