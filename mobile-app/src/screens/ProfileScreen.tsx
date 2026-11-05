import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import LoadingButton from '../components/LoadingButton';

const AGE_GROUPS = ['kid', 'adult', 'elder'];

export default function ProfileScreen({ navigation }: any) {
  const { user, updateUser } = useAuthStore();
  const [name, setName] = useState(user?.name || '');
  const [ageGroup, setAgeGroup] = useState(user?.ageGroup || 'adult');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await authApi.updateProfile({ name, ageGroup });
      updateUser(res.data);
      navigation.navigate('Household');
    } catch {
    } finally { setSaving(false); }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.logoSection}>
        <View style={styles.logoCircle}>
          <Ionicons name="person-add" size={32} color={colors.primary} />
        </View>
        <Text style={styles.title}>Set Up Your Profile</Text>
        <Text style={styles.subtitle}>Tell us about yourself</Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.label}>Your Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Enter your name" placeholderTextColor={colors.textLight} />

        <Text style={styles.label}>Age Group</Text>
        <View style={styles.chipRow}>
          {AGE_GROUPS.map((g) => (
            <TouchableOpacity key={g} style={[styles.chip, ageGroup === g && styles.chipSelected]} onPress={() => setAgeGroup(g)}>
              <Ionicons name={g === 'kid' ? 'happy' : g === 'elder' ? 'heart' : 'people'} size={16} color={ageGroup === g ? colors.primary : colors.textSecondary} />
              <Text style={[styles.chipText, ageGroup === g && styles.chipTextSelected]}>{g.charAt(0).toUpperCase() + g.slice(1)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <LoadingButton onPress={handleSave} loading={saving} title="Save & Continue" icon={<Ionicons name="arrow-forward" size={iconSize.sm} color="#fff" />} style={styles.button} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, justifyContent: 'center', flex: 1 },
  logoSection: { alignItems: 'center', marginBottom: spacing.xl },
  logoCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  title: { fontSize: typography.h2, fontWeight: '700', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs },
  formCard: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.lg },
  label: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, color: colors.text, marginBottom: spacing.sm },
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  chip: { flex: 1, flexDirection: 'row', padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.background },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  chipText: { fontSize: typography.body, color: colors.text },
  chipTextSelected: { color: colors.primary, fontWeight: '600' },
  button: { flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xl, ...shadows.sm },
  buttonText: { color: '#fff', fontSize: typography.body, fontWeight: '600' },
});
