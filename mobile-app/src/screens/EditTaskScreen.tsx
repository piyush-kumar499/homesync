import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Switch, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { taskApi, authApi } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import DatePickerField from '../components/DatePickerField';

const RECURRENCE = ['none', 'daily', 'weekly', 'monthly', 'yearly'];

export default function EditTaskScreen({ route, navigation }: any) {
  const task = route.params.task;
  const [title, setTitle] = useState(task.title || '');
  const [description, setDescription] = useState(task.description || '');
  const [recurrence, setRecurrence] = useState(task.recurrence || 'none');
  const [assigneeId, setAssigneeId] = useState(task.assigneeId || '');
  const [dueDate, setDueDate] = useState(task.dueDate ? new Date(task.dueDate) : new Date(Date.now() + 7 * 86400000));
  const [useDueDate, setUseDueDate] = useState(!!task.dueDate);
  const [enableRotation, setEnableRotation] = useState(!!task.rotation);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    authApi.getMembers().then((res) => setMembers(res.data)).catch(() => {});
  }, []);

  const handleUpdate = async () => {
    if (!title) { Alert.alert('Error', 'Task title is required'); return; }
    setLoading(true);
    try {
      await taskApi.update(task.id, {
        title, description,
        recurrence: recurrence === 'none' ? null : recurrence,
        assigneeId: assigneeId || null,
        dueDate: useDueDate ? dueDate.toISOString() : null,
        rotation: enableRotation ? { enabled: true, members: members.map((m: any) => m.id), periodWeeks: 1 } : null,
      });
      Alert.alert('Success', 'Task updated!');
      navigation.goBack();
    } catch { Alert.alert('Error', "Couldn't update this task — check your connection and try again"); }
    finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Basic Info */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Basic Info</Text>
          <Text style={styles.label}>Task Title</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="e.g. Take out trash" placeholderTextColor={colors.textLight} />
          <Text style={styles.label}>Description (optional)</Text>
          <View style={styles.descriptionWrapper}>
            <TextInput style={styles.descriptionInput} value={description} onChangeText={setDescription} placeholder="Details..." placeholderTextColor={colors.textLight} multiline scrollEnabled textAlignVertical="top" />
          </View>
        </View>

        {/* Schedule */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Schedule</Text>
          <Text style={styles.label}>Recurrence</Text>
          <View style={styles.chipRow}>
            {RECURRENCE.map((r) => (
              <TouchableOpacity key={r} style={[styles.chip, recurrence === r && styles.chipSelected]} onPress={() => setRecurrence(r)}>
                <Text style={[styles.chipText, recurrence === r && styles.chipTextSelected]}>{r === 'none' ? 'One-time' : r}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Set due date</Text>
            <Switch value={useDueDate} onValueChange={setUseDueDate} trackColor={{ false: colors.border, true: colors.primary + '50' }} thumbColor={useDueDate ? colors.primary : '#f4f3f4'} />
          </View>
          {useDueDate && <DatePickerField label="Due Date" value={dueDate} onChange={setDueDate} />}
        </View>

        {/* Assignment */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Assignment</Text>
          <Text style={styles.label}>Assign To</Text>
          <View style={styles.chipRow}>
            <TouchableOpacity style={[styles.chip, !assigneeId && styles.chipSelected]} onPress={() => setAssigneeId('')}>
              <Text style={[styles.chipText, !assigneeId && styles.chipTextSelected]}>Anyone</Text>
            </TouchableOpacity>
            {members.map((m: any) => (
              <TouchableOpacity key={m.id} style={[styles.chip, assigneeId === m.id && styles.chipSelected]} onPress={() => setAssigneeId(m.id)}>
                <Text style={[styles.chipText, assigneeId === m.id && styles.chipTextSelected]}>{m.name || m.phone}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {recurrence !== 'none' && (
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Weekly rotation</Text>
              <Switch value={enableRotation} onValueChange={setEnableRotation} trackColor={{ false: colors.border, true: colors.primary + '50' }} thumbColor={enableRotation ? colors.primary : '#f4f3f4'} />
            </View>
          )}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <LoadingButton onPress={handleUpdate} loading={loading} title="Update Task" icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color="#fff" />} style={styles.submitButton} />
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
  descriptionWrapper: { maxHeight: 120, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  descriptionInput: { padding: spacing.md, fontSize: typography.body, color: colors.text, minHeight: 80 },
  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  chipText: { fontSize: typography.small, color: colors.text },
  chipTextSelected: { color: colors.primary, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, paddingVertical: spacing.sm },
  switchLabel: { fontSize: typography.body, color: colors.text },
  footer: { padding: spacing.md, paddingTop: 0, backgroundColor: colors.background },
  submitButton: { borderRadius: borderRadius.md, paddingVertical: spacing.md },
});
