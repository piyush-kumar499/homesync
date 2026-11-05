import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuthStore } from '../store/authStore';
import { canManageMembers } from '../services/permissions';
import { authApi } from '../services/api';
import { colors, spacing, shadows, typography, borderRadius, iconSize } from '../theme';

export default function ProfileDropdown() {
  const navigation = useNavigation();
  const { user, logout } = useAuthStore();
  const [visible, setVisible] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const isAdmin = canManageMembers(user?.role || '');
  const initial = (user?.fullName || user?.name || 'U')[0].toUpperCase();

  useEffect(() => {
    if (visible && isAdmin && user?.householdId) {
      authApi.getJoinRequests(user.householdId).then((res) => {
        setPendingCount(Array.isArray(res.data) ? res.data.length : 0);
      }).catch(() => {});
    }
  }, [visible, isAdmin, user?.householdId]);

  const handleAction = (route: string, params?: any) => {
    setVisible(false);
    if (route === 'Logout') { logout(); }
    else if (route === 'navigation') { (navigation as any).navigate(params?.screen, params?.params); }
    else { (navigation as any).navigate(route, params); }
  };

  if (!user) return null;

  return (
    <>
      <TouchableOpacity style={styles.avatarButton} onPress={() => setVisible(true)} activeOpacity={0.7}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setVisible(false)}>
          <View style={styles.dropdown}>
            <View style={styles.profileHeader}>
              <View style={styles.profileAvatar}>
                <Text style={styles.profileAvatarText}>{initial}</Text>
              </View>
              <View>
                <Text style={styles.userName}>{user?.fullName || user?.name || 'User'}</Text>
                <Text style={styles.userPhone}>{user?.phone}</Text>
              </View>
            </View>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.menuItem} onPress={() => handleAction('EditProfile')}>
              <Ionicons name="person-outline" size={iconSize.sm} color={colors.text} />
              <Text style={styles.menuText}>Edit Profile</Text>
            </TouchableOpacity>
            {isAdmin && (
              <>
                <TouchableOpacity style={styles.menuItem} onPress={() => handleAction('AddMember', { currentRole: user?.role })}>
                  <Ionicons name="person-add-outline" size={iconSize.sm} color={colors.text} />
                  <Text style={styles.menuText}>Add Member</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.menuItem} onPress={() => handleAction('Household')}>
                  <Ionicons name="people-outline" size={iconSize.sm} color={colors.text} />
                  <Text style={styles.menuText}>Manage Members</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.menuItem} onPress={() => handleAction('JoinRequests')}>
                  <Ionicons name="person-add-outline" size={iconSize.sm} color={colors.text} />
                  <Text style={styles.menuText}>Join Requests</Text>
                  {pendingCount > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{pendingCount}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={styles.menuItem} onPress={() => handleAction('Settings')}>
              <Ionicons name="settings-outline" size={iconSize.sm} color={colors.text} />
              <Text style={styles.menuText}>Settings</Text>
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.menuItem} onPress={() => handleAction('Logout')}>
              <Ionicons name="log-out-outline" size={iconSize.sm} color={colors.error} />
              <Text style={[styles.menuText, { color: colors.error }]}>Logout</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  avatarButton: { marginRight: spacing.xs },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-start', alignItems: 'flex-end' },
  dropdown: { backgroundColor: '#fff', borderRadius: borderRadius.lg, marginTop: 60, marginRight: 16, paddingVertical: spacing.sm, minWidth: 220, ...shadows.lg },
  profileHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  profileAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center' },
  profileAvatarText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  userName: { fontSize: typography.body, fontWeight: '700', color: colors.text },
  userPhone: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 1 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs, marginHorizontal: spacing.md },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, gap: spacing.sm },
  menuText: { fontSize: typography.body, color: colors.text, flex: 1 },
  badge: { backgroundColor: colors.danger, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
