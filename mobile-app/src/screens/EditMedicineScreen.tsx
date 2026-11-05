import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { medicineApi, authApi, uploadPhotoToB2 } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import * as ImagePicker from 'expo-image-picker';

export default function EditMedicineScreen({ route, navigation }: any) {
  const medicine = route.params.medicine;
  const [name, setName] = useState(medicine.name || '');
  const [dosage, setDosage] = useState(medicine.dosage || '');
  const [timesPerDay, setTimesPerDay] = useState(String(medicine.timesPerDay || '2'));
  const [scheduledTimes, setScheduledTimes] = useState<string>(
    Array.isArray(medicine.scheduledTimes) ? medicine.scheduledTimes.join(',') :
    typeof medicine.scheduledTimes === 'string' ? (() => { try { return JSON.parse(medicine.scheduledTimes).join(','); } catch { return medicine.scheduledTimes; } })() : '08:00,20:00'
  );
  const [patientId, setPatientId] = useState(medicine.patientId || '');
  const [members, setMembers] = useState<any[]>([]);
  const [photoUri, setPhotoUri] = useState<string | null>(medicine.photoUrl || null);
  const [loading, setLoading] = useState(false);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) setPhotoUri(result.assets[0].uri);
  };

  useEffect(() => {
    authApi.getMembers().then((res) => setMembers(res.data)).catch(() => {});
  }, []);

  const handleUpdate = async () => {
    if (!name || !dosage || !patientId) { Alert.alert('Error', 'Please fill in required fields'); return; }
    setLoading(true);
    try {
      let fileKey: string | undefined;
      if (photoUri && !photoUri.startsWith('http')) {
        fileKey = await uploadPhotoToB2(photoUri, 'medicines');
      }
      const times = scheduledTimes.split(',').map((t) => t.trim()).filter(Boolean);
      await medicineApi.update(medicine.id, { name, dosage, timesPerDay: parseInt(timesPerDay), scheduledTimes: times, patientId, fileKey });
      Alert.alert('Success', 'Medicine updated!');
      navigation.goBack();
    } catch (_) { Alert.alert('Error', "Couldn't update this medicine — check your connection and try again"); }
    finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Basic Info */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Basic Info</Text>
          <Text style={styles.label}>Medicine Name</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Amoxicillin" placeholderTextColor={colors.textLight} />
          <Text style={styles.label}>Dosage</Text>
          <TextInput style={styles.input} value={dosage} onChangeText={setDosage} placeholder="e.g. 1 tablet (500mg)" placeholderTextColor={colors.textLight} />
        </View>

        {/* Schedule */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Schedule</Text>
          <Text style={styles.label}>Times Per Day</Text>
          <TextInput style={styles.input} value={timesPerDay} onChangeText={setTimesPerDay} keyboardType="number-pad" placeholder="2" placeholderTextColor={colors.textLight} />
          <Text style={styles.label}>Scheduled Times</Text>
          <TextInput style={styles.input} value={scheduledTimes} onChangeText={setScheduledTimes} placeholder="08:00,14:00,20:00" placeholderTextColor={colors.textLight} />
        </View>

        {/* Assignment */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Assignment</Text>
          <Text style={styles.label}>Patient</Text>
          <View style={styles.chipRow}>
            {members.map((m: any) => (
              <TouchableOpacity key={m.id} style={[styles.chip, patientId === m.id && styles.chipSelected]} onPress={() => setPatientId(m.id)}>
                <Text style={[styles.chipText, patientId === m.id && styles.chipTextSelected]}>{m.name || m.phone} ({m.ageGroup})</Text>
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
        <LoadingButton onPress={handleUpdate} loading={loading} title="Update Medicine" icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color="#fff" />} style={styles.submitButton} />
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
  footer: { padding: spacing.md, paddingTop: 0, backgroundColor: colors.background },
  submitButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md },
});
