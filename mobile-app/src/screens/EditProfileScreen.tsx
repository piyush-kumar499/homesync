import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import LoadingButton from '../components/LoadingButton';

const RELATIONS = ['Father', 'Mother', 'Son', 'Daughter', 'Spouse', 'Sibling', 'Grandparent', 'Other'];
const AGE_GROUPS = ['kid', 'adult', 'elder'];

export default function EditProfileScreen({ navigation }: any) {
  const { user, updateUser } = useAuthStore();
  const [fullName, setFullName] = useState(user?.fullName || user?.name || '');
  const [relation, setRelation] = useState(user?.relation || '');
  const [relationOther, setRelationOther] = useState('');
  const [ageGroup, setAgeGroup] = useState(user?.ageGroup || 'adult');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!fullName.trim()) { Alert.alert('Error', 'Name is required'); return; }
    setSaving(true);
    try {
      const finalRelation = relation === 'Other' ? relationOther.trim() : relation;
      const res = await authApi.updateProfile({ fullName: fullName.trim(), relation: finalRelation, ageGroup });
      updateUser(res.data);
      Alert.alert('Saved', 'Profile saved');
      navigation.goBack();
    } catch (err: any) { Alert.alert('Error', err?.response?.data?.error || "Couldn't save your profile — check your connection and try again"); }
    finally { setSaving(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.logoSection}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>{(fullName || '?')[0]}</Text>
        </View>
        <Text style={styles.title}>Edit Profile</Text>
      </View>

      <View style={styles.formCard}>
        {/* Section: Personal Info */}
        <Text style={styles.sectionTitle}>PERSONAL INFO</Text>
        <View style={styles.formSection}>
          <Text style={styles.fieldLabel}>Full Name</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Your name" placeholderTextColor={colors.textLight} />
        </View>

        {/* Section: Family Details */}
        <Text style={styles.sectionTitle}>FAMILY DETAILS</Text>
        <View style={styles.formSection}>
          <Text style={styles.fieldLabel}>Relation</Text>
          <View style={styles.chipRow}>
            {RELATIONS.map((r) => (
              <TouchableOpacity key={r} style={[styles.chip, relation === r && styles.chipSelected]} onPress={() => setRelation(r)}>
                <Text style={[styles.chipText, relation === r && styles.chipTextSelected]}>{r}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {relation === 'Other' && <TextInput style={[styles.input, { marginTop: spacing.sm }]} value={relationOther} onChangeText={setRelationOther} placeholder="Specify relation" placeholderTextColor={colors.textLight} />}
        </View>
        <View style={styles.formSection}>
          <Text style={styles.fieldLabel}>Age Group</Text>
          <View style={styles.chipRow}>
            {AGE_GROUPS.map((a) => (
              <TouchableOpacity key={a} style={[styles.chip, ageGroup === a && styles.chipSelected]} onPress={() => setAgeGroup(a)}>
                <Text style={[styles.chipText, ageGroup === a && styles.chipTextSelected]}>{a.charAt(0).toUpperCase() + a.slice(1)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <LoadingButton onPress={handleSave} loading={saving} title="Save Profile" icon={<Ionicons name="checkmark" size={iconSize.sm} color="#fff" />} style={styles.button} />
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  logoSection: { alignItems: 'center', paddingTop: spacing.xl, marginBottom: spacing.lg },
  avatarCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  avatarText: { fontSize: 28, fontWeight: '700', color: colors.primary },
  title: { fontSize: typography.h2, fontWeight: '700', color: colors.text },
  formCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, ...shadows.lg },
  sectionTitle: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.sm, marginTop: spacing.md },
  formSection: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.borderLight },
  fieldLabel: { fontSize: typography.body, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  input: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, color: colors.text },
  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  chipText: { fontSize: typography.small, color: colors.text },
  chipTextSelected: { color: colors.primary, fontWeight: '600' },
  button: { marginTop: spacing.lg, flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, ...shadows.sm },
});
