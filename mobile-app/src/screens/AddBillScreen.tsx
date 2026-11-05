import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { billApi, uploadPhotoToB2 } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import DatePickerField from '../components/DatePickerField';
import * as ImagePicker from 'expo-image-picker';

const CATEGORIES = ['electricity', 'rent', 'insurance', 'subscriptions', 'other'];
const RECURRENCE = ['monthly', 'yearly', 'one-time'];

const BILL_CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  electricity: 'flash', rent: 'home', insurance: 'shield-checkmark', subscriptions: 'repeat', other: 'add-circle',
};

export default function AddBillScreen({ navigation }: any) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('electricity');
  const [recurrence, setRecurrence] = useState('monthly');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 7 * 86400000));
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) setPhotoUri(result.assets[0].uri);
  };

  const handleCreate = async () => {
    if (!name || !amount) { Alert.alert('Error', 'Please fill in all fields'); return; }
    setLoading(true);
    try {
      let fileKey: string | undefined;
      if (photoUri) {
        fileKey = await uploadPhotoToB2(photoUri, 'bills');
      }
      await billApi.create({ name, description, amount: parseFloat(amount), category, recurrence, dueDate: dueDate.toISOString(), fileKey });
      Alert.alert('Success', 'Bill added!');
      navigation.goBack();
    } catch { Alert.alert('Error', "Couldn't add this bill — check your connection and try again"); }
    finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Basic Info */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Basic Info</Text>
          <Text style={styles.label}>Bill Name</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Electricity Bill" placeholderTextColor={colors.textLight} />
          <Text style={styles.label}>Description (optional)</Text>
          <View style={styles.descriptionWrapper}>
            <TextInput style={styles.descriptionInput} value={description} onChangeText={setDescription} placeholder="Notes about this bill..." placeholderTextColor={colors.textLight} multiline scrollEnabled textAlignVertical="top" />
          </View>
        </View>

        {/* Details */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Details</Text>
          <Text style={styles.label}>Amount ($)</Text>
          <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.textLight} />
          <Text style={styles.label}>Category</Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => (
              <TouchableOpacity key={c} style={[styles.chip, category === c && styles.chipSelected]} onPress={() => setCategory(c)}>
                <Ionicons name={BILL_CATEGORY_ICONS[c] || 'add-circle'} size={iconSize.sm} color={category === c ? colors.primary : colors.textSecondary} />
                <Text style={[styles.chipText, category === c && styles.chipTextSelected]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Schedule */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Schedule</Text>
          <Text style={styles.label}>Recurrence</Text>
          <View style={styles.chipRow}>
            {RECURRENCE.map((r) => (
              <TouchableOpacity key={r} style={[styles.chip, recurrence === r && styles.chipSelected]} onPress={() => setRecurrence(r)}>
                <Text style={[styles.chipText, recurrence === r && styles.chipTextSelected]}>{r.replace('-', ' ')}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <DatePickerField label="Due Date" value={dueDate} onChange={setDueDate} />
        </View>

        {/* Attachment */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Attachment</Text>
          <TouchableOpacity onPress={pickPhoto} style={styles.photoBtn}>
            <Ionicons name={photoUri ? 'image' : 'camera'} size={iconSize.md} color={photoUri ? colors.success : colors.primary} />
            <Text style={[styles.photoBtnText, { color: photoUri ? colors.success : colors.primary }]}>{photoUri ? 'Photo Selected' : 'Attach Photo'}</Text>
            {photoUri && <Ionicons name="close-circle" size={iconSize.sm} color={colors.error} onPress={() => setPhotoUri(null)} />}
          </TouchableOpacity>
          {photoUri && <Image source={{ uri: photoUri }} style={styles.photoPreview} />}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <LoadingButton onPress={handleCreate} loading={loading} title="Add Bill" icon={<Ionicons name="receipt" size={iconSize.sm} color="#fff" />} style={styles.submitButton} />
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
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  chipText: { fontSize: typography.small, color: colors.text },
  chipTextSelected: { color: colors.primary, fontWeight: '600' },
  photoBtn: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: spacing.sm },
  photoBtnText: { fontSize: typography.body, fontWeight: '500' },
  photoPreview: { width: '100%', height: 160, borderRadius: borderRadius.md, marginTop: spacing.sm, backgroundColor: colors.border },
  descriptionWrapper: { maxHeight: 120, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  descriptionInput: { padding: spacing.md, fontSize: typography.body, color: colors.text, minHeight: 80 },
  footer: { padding: spacing.md, paddingTop: 0, backgroundColor: colors.background },
  submitButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md },
});
