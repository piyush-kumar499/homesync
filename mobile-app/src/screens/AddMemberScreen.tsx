import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import { getRoleDescription } from '../services/permissions';
import LoadingButton from '../components/LoadingButton';

const RELATIONS = ['Father', 'Mother', 'Son', 'Daughter', 'Spouse', 'Sibling', 'Grandparent', 'Other'];
const AGE_GROUPS = ['kid', 'adult', 'elder'];
const ROLES = [
  { key: 'adult_member', label: 'Adult Member' },
  { key: 'restricted_member', label: 'Restricted Member' },
  { key: 'elder_viewer', label: 'Elder Viewer' },
  { key: 'coadmin', label: 'Co-admin' },
];

export default function AddMemberScreen({ navigation, route }: any) {
  const currentRole = route?.params?.currentRole || 'owner';
  const [fullName, setFullName] = useState('');
  const [relation, setRelation] = useState('');
  const [relationOther, setRelationOther] = useState('');
  const [ageGroup, setAgeGroup] = useState('adult');
  const [role, setRole] = useState('adult_member');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = 'Full name is required';
    if (!relation) errs.relation = 'Select a relation';
    if (!phone.trim()) errs.phone = 'Phone number is required';
    else if (phone.length < 10) errs.phone = 'Enter a valid phone number';
    if (!pin) errs.pin = 'Set a PIN';
    else if (pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) errs.pin = 'PIN must be 4-6 digits';
    if (pin !== confirmPin) errs.confirmPin = 'PINs do not match';
    if (role === 'coadmin' && currentRole !== 'owner') errs.role = 'Only owner can assign co-admin';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleAdd = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const finalRelation = relation === 'Other' ? relationOther.trim() : relation;
      await authApi.addMember({ fullName, relation: finalRelation, ageGroup, role, phone, pin });
      Alert.alert('Success', `${fullName} added to household!`);
      navigation.goBack();
    } catch (err: any) { Alert.alert('Error', err?.response?.data?.error || "Couldn't add this member — check your connection and try again"); }
    finally { setLoading(false); }
  };

  const renderError = (key: string) => errors[key] ? <Text style={styles.fieldError}>{errors[key]}</Text> : null;

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Add Family Member</Text>

      {/* Basic Info */}
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Basic Info</Text>
        <Text style={styles.label}>Full Name *</Text>
        <TextInput style={[styles.input, errors.fullName && styles.inputError]} value={fullName} onChangeText={setFullName} placeholder="Member's full name" placeholderTextColor={colors.textLight} />
        {renderError('fullName')}
        <Text style={styles.label}>Phone Number *</Text>
        <TextInput style={[styles.input, errors.phone && styles.inputError]} value={phone} onChangeText={setPhone} placeholder="e.g. +919110908424" placeholderTextColor={colors.textLight} keyboardType="phone-pad" />
        {renderError('phone')}
      </View>

      {/* Relationship */}
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Relationship</Text>
        <Text style={styles.label}>Relation *</Text>
        <View style={styles.chipRow}>
          {RELATIONS.map((r) => (
            <TouchableOpacity key={r} style={[styles.chip, relation === r && styles.chipSelected]} onPress={() => setRelation(r)}>
              <Text style={[styles.chipText, relation === r && styles.chipTextSelected]}>{r}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {relation === 'Other' && <TextInput style={[styles.input, { marginTop: spacing.sm }]} value={relationOther} onChangeText={setRelationOther} placeholder="Specify relation" placeholderTextColor={colors.textLight} />}
        {renderError('relation')}
        <Text style={styles.label}>Age Group *</Text>
        <View style={styles.chipRow}>
          {AGE_GROUPS.map((a) => (
            <TouchableOpacity key={a} style={[styles.chip, ageGroup === a && styles.chipSelected]} onPress={() => setAgeGroup(a)}>
              <Text style={[styles.chipText, ageGroup === a && styles.chipTextSelected]}>{a.charAt(0).toUpperCase() + a.slice(1)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Permissions */}
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Permissions</Text>
        <Text style={styles.label}>Role *</Text>
        {ROLES.filter(r => currentRole === 'owner' || r.key !== 'coadmin').map((r) => (
          <TouchableOpacity key={r.key} style={[styles.roleOption, role === r.key && styles.roleOptionSelected]} onPress={() => setRole(r.key)}>
            <View style={[styles.radio, role === r.key && styles.radioSelected]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.roleLabel, role === r.key && styles.roleLabelSelected]}>{r.label}</Text>
              <Text style={[styles.roleDesc, role === r.key && { color: colors.primary }]}>{getRoleDescription(r.key)}</Text>
            </View>
          </TouchableOpacity>
        ))}
        {renderError('role')}
      </View>

      {/* Security */}
      <View style={styles.formSection}>
        <Text style={styles.sectionTitle}>Security</Text>
        <Text style={styles.label}>Set PIN (4-6 digits) *</Text>
        <View style={styles.pinRow}>
          <TextInput style={[styles.input, styles.pinInput, errors.pin && styles.inputError]} value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="PIN" placeholderTextColor={colors.textLight} />
          <TextInput style={[styles.input, styles.pinInput, errors.confirmPin && styles.inputError]} value={confirmPin} onChangeText={setConfirmPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Confirm" placeholderTextColor={colors.textLight} />
        </View>
        {renderError('pin')}
        {renderError('confirmPin')}
      </View>
    </ScrollView>
      <View style={styles.footer}>
        <LoadingButton onPress={handleAdd} loading={loading} title="Add Member" icon={<Ionicons name="person-add" size={iconSize.sm} color="#fff" />} style={styles.submitButton} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.md, paddingBottom: spacing.md },
  title: { fontSize: typography.h2, fontWeight: '700', color: colors.text, marginBottom: spacing.md, textAlign: 'center' },
  formSection: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  sectionTitle: { fontSize: typography.small, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  label: { fontSize: typography.caption, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs, marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, color: colors.text },
  inputError: { borderColor: colors.error },
  fieldError: { color: colors.error, fontSize: typography.caption, marginTop: 2 },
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
  pinRow: { flexDirection: 'row', gap: spacing.sm },
  pinInput: { flex: 1 },
  footer: { padding: spacing.md, paddingTop: 0, backgroundColor: colors.background },
  submitButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md },
});
