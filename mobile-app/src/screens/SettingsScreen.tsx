import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { useAuthStore } from '../store/authStore';
import { authApi } from '../services/api';
import AnimatedPressable from '../components/AnimatedPressable';
import LoadingButton from '../components/LoadingButton';

export default function SettingsScreen({ navigation }: any) {
  const { user, logout, updateUser } = useAuthStore();
  const [showChangePin, setShowChangePin] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [changing, setChanging] = useState(false);

  const handleChangePin = async () => {
    if (!currentPin || !newPin) { Alert.alert('Error', 'Fill all fields'); return; }
    if (newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) { Alert.alert('Error', 'PIN must be 4-6 digits'); return; }
    if (newPin !== confirmNewPin) { Alert.alert('Error', 'PINs do not match'); return; }
    setChanging(true);
    try {
      await authApi.changePin(currentPin, newPin);
      Alert.alert('Success', 'PIN changed');
      setShowChangePin(false);
      setCurrentPin(''); setNewPin(''); setConfirmNewPin('');
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || "Couldn't change your PIN — check your current PIN and try again");
    } finally { setChanging(false); }
  };

  const handleLeaveHousehold = async () => {
    Alert.alert('Leave Household', 'Are you sure? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: async () => {
        try { await authApi.leaveHousehold(); updateUser({ householdId: undefined, household: undefined, role: 'adult_member' }); }
        catch { Alert.alert('Error', "Couldn't leave the household — try again"); }
      }},
    ]);
  };

  const InfoRow = ({ label, value, bold }: { label: string; value: string; bold?: boolean }) => (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, bold && { fontWeight: '700' }]}>{value}</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {/* Profile Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Profile</Text>
        <InfoRow label="Name" value={user?.fullName || user?.name || 'Not set'} />
        <InfoRow label="Phone" value={user?.phone || ''} />
        <InfoRow label="Role" value={user?.role?.replace('_', ' ') || ''} />
        <InfoRow label="Age Group" value={user?.ageGroup || ''} />
        {user?.relation && <InfoRow label="Relation" value={user.relation} />}
      </View>

      {/* Household Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Household</Text>
        <InfoRow label="Name" value={user?.household?.name || 'Not in a household'} />
        {user?.household?.inviteCode && (
          <InfoRow label="Invite Code" value={user.household.inviteCode} bold />
        )}
      </View>

      {/* Elder Help */}
      {(user?.ageGroup === 'elder' || user?.role === 'elder_viewer') && (
        <View style={[styles.section, { backgroundColor: colors.warningLight, borderWidth: 0 }]}>
          <Text style={styles.sectionTitle}>Need Help?</Text>
          <TouchableOpacity style={styles.helpButton} onPress={() => Alert.alert('Call Family Member', 'Simulating call to household admin...', [{ text: 'Call Admin' }, { text: 'Cancel', style: 'cancel' }])}>
            <Ionicons name="call" size={iconSize.md} color="#fff" />
            <Text style={styles.helpButtonText}>Call a Family Member</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Security Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Security</Text>
        {user?.role !== 'owner' && (
          <>
            <TouchableOpacity style={styles.settingsRow} onPress={() => setShowChangePin(true)}>
              <View style={styles.settingsRowLeft}>
                <Ionicons name="key" size={iconSize.sm} color={colors.primary} />
                <Text style={styles.settingsRowText}>Change PIN</Text>
              </View>
              <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textLight} />
            </TouchableOpacity>
            <View style={styles.groupDivider} />
          </>
        )}
        <TouchableOpacity style={styles.settingsRow} onPress={() => {
          Alert.alert('Logout All Devices', 'This will log you out on all other devices. Continue?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Logout', style: 'destructive', onPress: async () => {
              try { await authApi.logoutAllDevices(); Alert.alert('Done', 'Logged out everywhere else'); } catch { Alert.alert('Error', "Something went wrong — try again"); }
            }},
          ]);
        }}>
          <View style={styles.settingsRowLeft}>
            <Ionicons name="shield-checkmark" size={iconSize.sm} color={colors.warning} />
            <Text style={styles.settingsRowText}>Logout All Devices</Text>
          </View>
          <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textLight} />
        </TouchableOpacity>
      </View>

      {/* Preferences Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Preferences</Text>
        <TouchableOpacity style={styles.settingsRow} onPress={() => navigation.navigate('NotificationPreferences')}>
          <View style={styles.settingsRowLeft}>
            <Ionicons name="notifications" size={iconSize.sm} color={colors.primary} />
            <Text style={styles.settingsRowText}>Notification Settings</Text>
          </View>
          <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textLight} />
        </TouchableOpacity>
        <View style={styles.groupDivider} />
        <TouchableOpacity style={styles.settingsRow} onPress={() => navigation.navigate('ExportData')}>
          <View style={styles.settingsRowLeft}>
            <Ionicons name="cloud-download" size={iconSize.sm} color={colors.primary} />
            <Text style={styles.settingsRowText}>Export Data</Text>
          </View>
          <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textLight} />
        </TouchableOpacity>
      </View>

      {/* Account Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        {user?.role !== 'owner' && (
          <>
            <TouchableOpacity style={styles.settingsRow} onPress={handleLeaveHousehold}>
              <View style={styles.settingsRowLeft}>
                <Ionicons name="exit" size={iconSize.sm} color={colors.error} />
                <Text style={[styles.settingsRowText, { color: colors.error }]}>Leave Household</Text>
              </View>
              <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textLight} />
            </TouchableOpacity>
            <View style={styles.groupDivider} />
          </>
        )}
        <TouchableOpacity style={styles.settingsRow} onPress={() => logout()}>
          <View style={styles.settingsRowLeft}>
            <Ionicons name="log-out" size={iconSize.sm} color={colors.error} />
            <Text style={[styles.settingsRowText, { color: colors.error }]}>Log Out</Text>
          </View>
          <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textLight} />
        </TouchableOpacity>
      </View>

      {/* Change PIN Modal */}
      <Modal visible={showChangePin} transparent animationType="fade" onRequestClose={() => setShowChangePin(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Change PIN</Text>
            <TextInput style={styles.modalInput} value={currentPin} onChangeText={setCurrentPin} secureTextEntry keyboardType="number-pad" maxLength={6} placeholder="Current PIN" placeholderTextColor={colors.textLight} />
            <TextInput style={styles.modalInput} value={newPin} onChangeText={setNewPin} secureTextEntry keyboardType="number-pad" maxLength={6} placeholder="New PIN (4-6 digits)" placeholderTextColor={colors.textLight} />
            <TextInput style={styles.modalInput} value={confirmNewPin} onChangeText={setConfirmNewPin} secureTextEntry keyboardType="number-pad" maxLength={6} placeholder="Confirm new PIN" placeholderTextColor={colors.textLight} />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.disabled }]} onPress={() => setShowChangePin(false)}>
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <LoadingButton onPress={handleChangePin} loading={changing} title="Change PIN" style={[styles.modalBtn, { backgroundColor: colors.success }]} />
            </View>
          </View>
        </View>
      </Modal>

      <View style={{ height: 100 }} />
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  section: { margin: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  sectionTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  infoLabel: { fontSize: typography.body, color: colors.textSecondary },
  infoValue: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  settingsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md },
  settingsRowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  settingsRowText: { fontSize: typography.body, color: colors.text, fontWeight: '500' },
  groupDivider: { height: 1, backgroundColor: colors.borderLight },
  helpButton: { flexDirection: 'row', backgroundColor: '#F59E0B', padding: spacing.md, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  helpButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: spacing.md },
  modalInput: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, color: colors.text },
  modalButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  modalBtn: { flex: 1, padding: spacing.md, borderRadius: borderRadius.md, alignItems: 'center' },
  modalBtnText: { fontWeight: '600', fontSize: typography.body, color: colors.text },
});
