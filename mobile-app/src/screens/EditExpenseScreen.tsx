import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { expenseApi, authApi, uploadPhotoToB2 } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import * as ImagePicker from 'expo-image-picker';

const CATEGORIES = ['groceries', 'bills', 'rent', 'misc'];
const SPLIT_TYPES = ['equal', 'custom', 'single'];

const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  groceries: 'cart', bills: 'flash', rent: 'home', misc: 'ellipsis-horizontal',
};

export default function EditExpenseScreen({ route, navigation }: any) {
  const expense = route.params.expense;
  const [amount, setAmount] = useState(String(expense.amount || ''));
  const [description, setDescription] = useState(expense.description || '');
  const [category, setCategory] = useState(expense.category || 'groceries');
  const [splitType, setSplitType] = useState(expense.splitType || 'equal');
  const [members, setMembers] = useState<any[]>([]);
  const [customShares, setCustomShares] = useState<Record<string, string>>(() => {
    if (expense.shares && expense.shares.length > 0) {
      const shares: Record<string, string> = {};
      expense.shares.forEach((s: any) => { shares[s.userId] = String(s.amount); });
      return shares;
    }
    return {};
  });
  const [recurrence, setRecurrence] = useState(expense.recurrence || 'none');
  const [photoUri, setPhotoUri] = useState<string | null>(expense.photoUrl || null);
  const [loading, setLoading] = useState(false);

  const RECURRENCE_OPTIONS = ['none', 'weekly', 'monthly', 'yearly'];

  useEffect(() => {
    authApi.getMembers().then((res) => setMembers(res.data)).catch(() => {});
  }, []);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) setPhotoUri(result.assets[0].uri);
  };

  const handleUpdate = async () => {
    if (!amount || parseFloat(amount) <= 0) { Alert.alert('Error', 'Enter a valid amount'); return; }
    setLoading(true);
    try {
      let fileKey: string | undefined;
      if (photoUri && !photoUri.startsWith('http')) {
        fileKey = await uploadPhotoToB2(photoUri, 'expenses');
      }
      const shares = splitType === 'custom' ? members.map((m) => ({
        userId: m.id, amount: parseFloat(customShares[m.id] || '0'),
      })).filter((s) => s.amount > 0) : [];
      await expenseApi.update(expense.id, { amount: parseFloat(amount), description, category, splitType, shares, recurrence, fileKey });
      Alert.alert('Success', 'Expense updated!');
      navigation.goBack();
    } catch { Alert.alert('Error', "Couldn't update this expense — check your connection and try again"); }
    finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Basic Info */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Basic Info</Text>
          <Text style={styles.label}>Amount ($)</Text>
          <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.textLight} />
          <Text style={styles.label}>Description</Text>
          <TextInput style={styles.input} value={description} onChangeText={setDescription} placeholder="What is this for?" placeholderTextColor={colors.textLight} />
        </View>

        {/* Details */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Details</Text>
          <Text style={styles.label}>Category</Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => (
              <TouchableOpacity key={c} style={[styles.chip, category === c && styles.chipSelected]} onPress={() => setCategory(c)}>
                <Ionicons name={CATEGORY_ICONS[c]} size={iconSize.sm} color={category === c ? colors.primary : colors.textSecondary} />
                <Text style={[styles.chipText, category === c && styles.chipTextSelected]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Split Type</Text>
          <View style={styles.chipRow}>
            {SPLIT_TYPES.map((s) => (
              <TouchableOpacity key={s} style={[styles.chip, splitType === s && styles.chipSelected]} onPress={() => setSplitType(s)}>
                <Text style={[styles.chipText, splitType === s && styles.chipTextSelected]}>{s.charAt(0).toUpperCase() + s.slice(1)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {splitType === 'custom' && members.map((m) => (
            <View key={m.id} style={styles.customRow}>
              <Text style={styles.customLabel}>{m.name || m.phone}</Text>
              <TextInput style={styles.customInput} value={customShares[m.id] || ''} onChangeText={(v) => setCustomShares((s) => ({ ...s, [m.id]: v }))} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.textLight} />
            </View>
          ))}
        </View>

        {/* Schedule */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Schedule</Text>
          <Text style={styles.label}>Recurrence</Text>
          <View style={styles.chipRow}>
            {RECURRENCE_OPTIONS.map((r) => (
              <TouchableOpacity key={r} style={[styles.chip, recurrence === r && styles.chipSelected]} onPress={() => setRecurrence(r)}>
                <Text style={[styles.chipText, recurrence === r && styles.chipTextSelected]}>{r.charAt(0).toUpperCase() + r.slice(1)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Attachment */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Attachment</Text>
          <TouchableOpacity onPress={pickPhoto} style={styles.photoBtn}>
            <Ionicons name={photoUri ? 'image' : 'camera'} size={iconSize.md} color={photoUri ? colors.success : colors.primary} />
            <Text style={[styles.photoBtnText, { color: photoUri ? colors.success : colors.primary }]}>{photoUri ? 'Change Photo' : 'Attach Photo'}</Text>
            {photoUri && <Ionicons name="close-circle" size={iconSize.sm} color={colors.error} onPress={() => setPhotoUri(null)} />}
          </TouchableOpacity>
          {photoUri && <Image source={{ uri: photoUri }} style={styles.photoPreview} />}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <LoadingButton onPress={handleUpdate} loading={loading} title="Update Expense" icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color="#fff" />} style={styles.submitButton} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.md, paddingBottom: spacing.md },
  formSection: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  sectionTitle: { fontSize: typography.small, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  label: { fontSize: typography.caption, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs, marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, color: colors.text },
  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: spacing.xs },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  chipText: { fontSize: typography.small, color: colors.text },
  chipTextSelected: { color: colors.primary, fontWeight: '600' },
  customRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, gap: spacing.sm },
  customLabel: { flex: 1, fontSize: typography.body, color: colors.text },
  customInput: { width: 100, backgroundColor: colors.background, borderRadius: borderRadius.sm, padding: spacing.sm, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, color: colors.text },
  photoBtn: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: spacing.sm },
  photoBtnText: { fontSize: typography.body, fontWeight: '500' },
  photoPreview: { width: '100%', height: 160, borderRadius: borderRadius.md, marginTop: spacing.sm, backgroundColor: colors.border },
  footer: { padding: spacing.md, paddingTop: 0, backgroundColor: colors.background },
  submitButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md },
});
