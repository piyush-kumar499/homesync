import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canManageMembers, canResetPins, getRoleDescription } from '../services/permissions';
import LoadingButton from '../components/LoadingButton';

const RELATIONS = ['Father', 'Mother', 'Son', 'Daughter', 'Spouse', 'Sibling', 'Grandparent', 'Other'];
const AGE_GROUPS = ['kid', 'adult', 'elder'];
const ROLES = ['adult_member', 'restricted_member', 'elder_viewer', 'coadmin'];

export default function MemberEditScreen({ navigation, route }: any) {
  const { member } = route.params;
  const { user } = useAuthStore();
  const [fullName, setFullName] = useState(member.fullName || member.name || '');
  const [relation, setRelation] = useState(member.relation || '');
  const [relationOther, setRelationOther] = useState('');
  const [ageGroup, setAgeGroup] = useState(member.ageGroup || 'adult');
  const [role, setRole] = useState(member.role || 'adult_member');
  const [showResetPin, setShowResetPin] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [saving, setSaving] = useState(false);

  const isSelf = member.id === user?.id;
  const isOwner = user?.role === 'owner';
  const isOwnerTarget = member.role === 'owner';
  const canEdit = isOwner ? true : (canManageMembers(user?.role || '') && !isOwnerTarget);
  const canReset = canResetPins(user?.role || '');

  const handleSave = async () => {
    if (!fullName.trim()) { Alert.alert('Error', 'Name is required'); return; }
    setSaving(true);
    try {
      await authApi.updateMember(member.id, {
        fullName: fullName.trim(), relation: relation === 'Other' ? relationOther : relation, ageGroup, role,
      });
      Alert.alert('Saved', 'Member updated');
      navigation.goBack();
    } catch (err: any) { Alert.alert('Error', err?.response?.data?.error || "Couldn't save changes — check your connection and try again"); }
    finally { setSaving(false); }
  };

  const handleResetPin = async () => {
    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) { Alert.alert('Error', 'PIN must be 4-6 digits'); return; }
    if (newPin !== confirmNewPin) { Alert.alert('Error', 'PINs do not match'); return; }
    setSaving(true);
    try {
      const res = await authApi.resetPin(member.id, newPin);
      Alert.alert('PIN Reset', res.data.message || `PIN reset for ${fullName}`);
      setShowResetPin(false); setNewPin(''); setConfirmNewPin('');
    } catch (err: any) { Alert.alert('Error', err?.response?.data?.error || "Couldn't reset the PIN — try again"); }
    finally { setSaving(false); }
  };

  const handleDelete = () => {
    Alert.alert('Remove Member', `Remove ${fullName} from the household? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          await authApi.deleteMember(member.id);
          Alert.alert('Removed', `${fullName} left the household`);
          navigation.navigate('Household');
        } catch (err: any) { Alert.alert('Error', err?.response?.data?.error || "Couldn't remove this member — try again"); }
      }},
    ]);
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      {/* Header */}
      <View style={styles.headerSection}>
        <View style={styles.avatarBig}>
          <Text style={styles.avatarBigText}>{(fullName || '?')[0]}</Text>
        </View>
        <Text style={styles.title}>{fullName || 'Edit Member'}</Text>
        <Text style={styles.subtitle}>{member.phone}</Text>
      </View>

      {!isOwner && isOwnerTarget && (
        <View style={styles.ownerLock}>
          <Ionicons name="lock-closed" size={16} color="#E65100" />
          <Text style={styles.ownerLockText}>Owner profile is locked. Only the owner can edit their details.</Text>
        </View>
      )}

      {/* Basic Info */}
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Basic Info</Text>
        <Text style={styles.label}>Full Name</Text>
        <TextInput style={styles.input} value={fullName} onChangeText={setFullName} editable={canEdit} placeholderTextColor={colors.textLight} />
      </View>

      {/* Relationship */}
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Relationship</Text>
        <Text style={styles.label}>Relation</Text>
        <View style={styles.chipRow}>
          {RELATIONS.map((r) => (
            <TouchableOpacity key={r} style={[styles.chip, relation === r && styles.chipSelected]} onPress={() => canEdit && setRelation(r)}>
              <Text style={[styles.chipText, relation === r && styles.chipTextSelected]}>{r}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {relation === 'Other' && <TextInput style={[styles.input, { marginTop: spacing.sm }]} value={relationOther} onChangeText={setRelationOther} editable={canEdit} placeholder="Enter relation" placeholderTextColor={colors.textLight} />}
        <Text style={styles.label}>Age Group</Text>
        <View style={styles.chipRow}>
          {AGE_GROUPS.map((a) => (
            <TouchableOpacity key={a} style={[styles.chip, ageGroup === a && styles.chipSelected]} onPress={() => canEdit && setAgeGroup(a)}>
              <Text style={[styles.chipText, ageGroup === a && styles.chipTextSelected]}>{a.charAt(0).toUpperCase() + a.slice(1)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Permissions */}
      {!isOwnerTarget && (
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Permissions</Text>
        <Text style={styles.label}>Role</Text>
        {ROLES.filter(r => r !== 'owner').map((r) => (
          <TouchableOpacity key={r} style={[styles.roleOption, role === r && styles.roleOptionSelected]} onPress={() => canEdit && r !== 'coadmin' && setRole(r)}>
            <View style={[styles.radio, role === r && styles.radioSelected]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.roleLabel, role === r && styles.roleLabelSelected]}>{r.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}</Text>
              <Text style={[styles.roleDesc, role === r && { color: colors.primary }]}>{getRoleDescription(r)}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
      )}

      {/* Save */}
      {canEdit && (
        <View style={styles.formSection}>
          <LoadingButton onPress={handleSave} loading={saving} title="Save Member" icon={<Ionicons name="checkmark" size={iconSize.sm} color="#fff" />} style={styles.submitButton} />
        </View>
      )}

      {/* Reset PIN */}
      {!isSelf && canReset && (
        <View style={styles.formSection}>
          <LoadingButton onPress={() => setShowResetPin(!showResetPin)} title={showResetPin ? 'Cancel' : 'Reset PIN'} icon={<Ionicons name="key" size={iconSize.sm} color="#fff" />} style={[styles.warningButton, { backgroundColor: colors.warning, borderWidth: 0 }]} />
          {showResetPin && (
            <View style={{ marginTop: spacing.md }}>
              <TextInput style={styles.input} value={newPin} onChangeText={setNewPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="New PIN (4-6 digits)" placeholderTextColor={colors.textLight} />
              <TextInput style={styles.input} value={confirmNewPin} onChangeText={setConfirmNewPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Confirm PIN" placeholderTextColor={colors.textLight} />
              <LoadingButton onPress={handleResetPin} loading={saving} title="Confirm Reset" style={styles.successButton} />
            </View>
          )}
        </View>
      )}

      {/* Delete Member */}
      {!isSelf && !isOwnerTarget && canEdit && (
        <View style={styles.formSection}>
          <LoadingButton onPress={handleDelete} title="Remove Member" icon={<Ionicons name="trash" size={iconSize.sm} color="#fff" />} variant="danger" style={styles.dangerButton} />
        </View>
      )}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingBottom: spacing.md },
  headerSection: { alignItems: 'center', padding: spacing.xl, backgroundColor: colors.headerBackground },
  avatarBig: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  avatarBigText: { fontSize: 32, fontWeight: '700', color: '#fff' },
  title: { fontSize: typography.h2, fontWeight: '700', color: '#fff' },
  subtitle: { fontSize: typography.body, color: 'rgba(255,255,255,0.7)', marginTop: spacing.xs },
  ownerLock: { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.md, padding: spacing.sm, backgroundColor: '#FFF3E0', borderRadius: borderRadius.sm, gap: spacing.sm },
  ownerLockText: { fontSize: typography.small, color: '#E65100', flex: 1 },
  formSection: { marginHorizontal: spacing.md, marginBottom: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  sectionTitle: { fontSize: typography.small, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  label: { fontSize: typography.caption, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs, marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, color: colors.text },
  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  chipText: { fontSize: typography.small, color: colors.text },
  chipTextSelected: { color: colors.primary, fontWeight: '600' },
  roleOption: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, backgroundColor: colors.surface },
  roleOptionSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.border, marginRight: spacing.md },
  radioSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  roleLabel: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  roleLabelSelected: { color: colors.primary },
  roleDesc: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 2 },
  submitButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md },
  warningButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md, backgroundColor: colors.warning },
  successButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md, backgroundColor: colors.success, borderWidth: 0, marginTop: spacing.md },
  dangerButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md },
});
