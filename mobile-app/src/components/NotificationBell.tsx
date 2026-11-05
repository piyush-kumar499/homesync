import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, ScrollView, Modal, Platform, AppState, AppStateStatus } from 'react-native';
import SkeletonNotifications from './skeletons/SkeletonNotifications';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, typography, shadows, borderRadius, commonStyles, iconSize } from '../theme';
import { notificationApi, authApi } from '../services/api';
import { useAuthStore } from '../store/authStore';

const ACTIVE_OWNERSHIP_TYPES = ['ownership_transfer_vote', 'ownership_transfer_revote', 'ownership_transfer_tied'];
const TERMINAL_OWNERSHIP_TYPES = ['ownership_transferred', 'ownership_transfer_rejected', 'ownership_transfer_cancelled'];

const NOTIFICATION_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  expense_added: 'wallet',
  task_assigned: 'checkmark-circle',
  bill_due: 'receipt',
  announcement: 'megaphone',
  medicine_reminder: 'medkit',
  member_joined: 'person-add',
  ownership_transfer_vote: 'swap-horizontal',
  ownership_transfer_revote: 'swap-horizontal',
  ownership_transfer_tied: 'swap-horizontal',
  ownership_transferred: 'swap-horizontal',
  ownership_transfer_rejected: 'close-circle',
  ownership_transfer_cancelled: 'close-circle',
  default: 'notifications',
};

const NOTIFICATION_SCREENS: Record<string, string> = {
  ownership_transfer_vote: 'TransferOwnership',
  ownership_transfer_revote: 'TransferOwnership',
  ownership_transfer_tied: 'TransferOwnership',
  ownership_transferred: 'TransferOwnership',
  ownership_transfer_rejected: 'TransferOwnership',
  ownership_transfer_cancelled: 'TransferOwnership',
};

// Polling interval in ms — 45 seconds baseline
// For a production release, replace polling with real push notifications (Expo Push / FCM).
// Polling drains battery and data at scale — accepted limitation for local-dev/testing.
const POLL_INTERVAL = 45000;

export default function NotificationBell() {
  const navigation = useNavigation<any>();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [activeTransferId, setActiveTransferId] = useState<string | null>(null);
  const { user, logout } = useAuthStore();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const intervalRef = useRef<any>(null);
  const pollCountRef = useRef(0);

  const fetchUnread = useCallback(async () => {
    if (!user) return;
    try {
      const res = await notificationApi.getUnreadCount();
      setUnreadCount(res.data.count);
    } catch {}
  }, [user]);

  const checkRoleConsistency = useCallback(async () => {
    if (!user) return;
    try {
      const res = await authApi.getProfile();
      const serverRole = res.data.role;
      if (serverRole !== user.role) {
        logout('Your role has changed. Please log in again with your new credentials.');
      }
    } catch {}
  }, [user, logout]);

  const fetchAll = useCallback(async () => {
    if (!user) return;
    setLoadingNotifs(true);
    try {
      const [notifRes, transferRes] = await Promise.all([
        notificationApi.getAll(),
        authApi.getActiveTransfer().catch(() => ({ data: { active: false } })),
      ]);
      setNotifications(notifRes.data);
      const unread = notifRes.data.filter((n: any) => !n.read).length;
      setUnreadCount(unread);
      setActiveTransferId(transferRes.data.active ? transferRes.data.request.id : null);
    } catch {}
    finally { setLoadingNotifs(false); }
  }, [user]);

  // Poll for notifications every POLL_INTERVAL
  // Also run role consistency check every 3rd poll
  useEffect(() => {
    fetchUnread();
    intervalRef.current = setInterval(() => {
      fetchUnread();
      pollCountRef.current += 1;
      if (pollCountRef.current % 3 === 0) {
        checkRoleConsistency();
      }
    }, POLL_INTERVAL);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [fetchUnread, checkRoleConsistency]);

  // Pause polling when app is backgrounded, resume + immediate fetch on foreground
  useEffect(() => {
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        fetchUnread();
        if (!intervalRef.current) {
          intervalRef.current = setInterval(() => {
            fetchUnread();
            pollCountRef.current += 1;
            if (pollCountRef.current % 3 === 0) {
              checkRoleConsistency();
            }
          }, POLL_INTERVAL);
        }
      } else if (nextState === 'background') {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      }
    };
    const subscription = AppState.addEventListener('change', handleAppState);
    return () => subscription.remove();
  }, [fetchUnread, checkRoleConsistency]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.3, duration: 600, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
      { iterations: unreadCount > 0 ? 3 : 0 },
    ).start();
  }, [unreadCount]);

  const handleToggle = () => {
    if (!showDropdown) fetchAll();
    setShowDropdown(!showDropdown);
  };

  const handleNotificationPress = async (n: any) => {
    setShowDropdown(false);
    try { await notificationApi.markRead(n.id); } catch {}
    setNotifications((prev) => prev.map((notif) => notif.id === n.id ? { ...notif, read: true } : notif));
    setUnreadCount((c) => Math.max(0, c - 1));

    // Check for forceRelogin flag
    let notifData: any = null;
    try { notifData = n.data ? JSON.parse(n.data) : null; } catch {}
    if (notifData?.forceRelogin === true) {
      logout('Your role has changed. Please log in again with your new credentials.');
      return;
    }

    const screen = NOTIFICATION_SCREENS[n.type];
    if (screen) navigation.navigate(screen);
  };

  const handleDismiss = async (n: any) => {
    try { await notificationApi.dismiss(n.id); } catch {}
    setNotifications((prev) => prev.filter((notif) => notif.id !== n.id));
    if (!n.read) setUnreadCount((c) => Math.max(0, c - 1));
  };

  const canDismiss = (n: any) => {
    // Terminal ownership types are always dismissible
    if (TERMINAL_OWNERSHIP_TYPES.includes(n.type)) return true;
    // Active ownership types are NOT dismissible while the transfer is still pending/tied
    if (ACTIVE_OWNERSHIP_TYPES.includes(n.type)) {
      if (!activeTransferId) return true; // no active transfer = resolved
      let notifData: any = null;
      try { notifData = n.data ? JSON.parse(n.data) : null; } catch {}
      // If this notification's transfer request is the active one, block dismiss
      if (notifData?.transferRequestId === activeTransferId) return false;
      return true;
    }
    return true;
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {}
  };

  const formatTime = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  if (!user?.householdId) return null;

  return (
    <>
      <TouchableOpacity onPress={handleToggle} style={styles.bellButton} activeOpacity={0.7}>
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <Ionicons name="notifications" size={iconSize.lg} color="#fff" />
        </Animated.View>
        {unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      <Modal visible={showDropdown} transparent animationType="fade" onRequestClose={() => setShowDropdown(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setShowDropdown(false)}>
          <View style={styles.dropdown}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>Notifications</Text>
              {unreadCount > 0 && (
                <TouchableOpacity onPress={handleMarkAllRead}>
                  <Text style={styles.markAllText}>Mark all read</Text>
                </TouchableOpacity>
              )}
            </View>

            <ScrollView style={styles.notifList} showsVerticalScrollIndicator={false}>
              {loadingNotifs ? (
                <View style={styles.notifLoader}>
                  <SkeletonNotifications count={4} />
                </View>
              ) : notifications.length === 0 ? (
                <View style={styles.emptyState}>
                  <View style={{ width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="notifications-off" size={iconSize.xl} color={colors.textLight} />
                  </View>
                  <Text style={styles.emptyText}>No notifications yet</Text>
                </View>
              ) : (
                notifications.map((n: any) => {
                  const icon = NOTIFICATION_ICONS[n.type] || NOTIFICATION_ICONS.default;
                  return (
                    <TouchableOpacity
                      key={n.id}
                      style={[styles.notifItem, !n.read && styles.notifItemUnread]}
                      onPress={() => handleNotificationPress(n)}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.notifIcon, { backgroundColor: n.read ? colors.background : colors.primary + '15' }]}>
                        <Ionicons name={icon} size={iconSize.sm} color={n.read ? colors.textSecondary : colors.primary} />
                      </View>
                      <View style={styles.notifContent}>
                        <Text style={[styles.notifTitle, !n.read && { fontWeight: '700' }]} numberOfLines={1}>{n.title}</Text>
                        <Text style={styles.notifBody} numberOfLines={2}>{n.body}</Text>
                        <Text style={styles.notifTime}>{formatTime(n.createdAt)}</Text>
                      </View>
                      {!n.read && <View style={styles.unreadDot} />}
                      {canDismiss(n) && (
                        <TouchableOpacity onPress={() => handleDismiss(n)} style={styles.dismissBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <Ionicons name="close" size={iconSize.xs} color={colors.textLight} />
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bellButton: { position: 'relative', padding: spacing.xs, marginRight: spacing.sm },
  badge: { position: 'absolute', top: 0, right: 0, backgroundColor: colors.error, borderRadius: borderRadius.sm, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 2, borderColor: colors.headerBackground },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-start', paddingTop: Platform.OS === 'ios' ? 100 : 70 },
  dropdown: { marginHorizontal: spacing.md, backgroundColor: '#fff', borderRadius: borderRadius.xl, maxHeight: '70%', ...shadows.lg },
  dropdownHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  dropdownTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text },
  markAllText: { fontSize: typography.small, color: colors.primary, fontWeight: '600' },
  notifList: { maxHeight: 400 },
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  notifLoader: { padding: spacing.sm },
  emptyText: { fontSize: typography.body, color: colors.textSecondary },
  notifItem: { flexDirection: 'row', alignItems: 'flex-start', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  notifItemUnread: { backgroundColor: colors.primary + '05' },
  notifIcon: { width: 36, height: 36, borderRadius: borderRadius.sm, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  notifContent: { flex: 1 },
  notifTitle: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  notifBody: { fontSize: typography.small, color: colors.textSecondary, marginTop: 2 },
  notifTime: { fontSize: typography.caption, color: colors.textLight, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 },
  dismissBtn: { padding: 4, marginLeft: spacing.xs, alignSelf: 'flex-start', marginTop: 2 },
});
