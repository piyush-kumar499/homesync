import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { taskApi } from '../services/api';
import SkeletonDetailScreen from '../components/skeletons/SkeletonDetailScreen';

export default function TaskDetailScreen({ route, navigation }: any) {
  const taskParam = route.params?.task || route.params;
  const [task, setTask] = useState<any>(taskParam);
  const [loading, setLoading] = useState(true);

  const loadFreshData = useCallback(() => {
    if (task?.id) {
      setLoading(true);
      taskApi.getById(task.id).then(res => setTask(res.data)).catch(() => {}).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [task?.id]);

  useEffect(() => { loadFreshData(); const u = navigation.addListener('focus', loadFreshData); return u; }, [loadFreshData]);

  let rotation: any = null;
  try { rotation = task?.rotation ? JSON.parse(task.rotation) : null; } catch {}

  if (loading) {
    return (
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <SkeletonDetailScreen />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={[styles.headerCard, task.completed && styles.headerCardDone]}>
        <View style={[styles.statusCircle, task.completed && styles.statusCircleDone]}>
          <Ionicons name={task.completed ? 'checkmark' : 'ellipse'} size={task.completed ? 20 : 16} color={task.completed ? '#fff' : colors.textSecondary} />
        </View>
        <Text style={styles.taskTitle}>{task.title}</Text>
        <View style={styles.statusLabel}>
          <Text style={[styles.statusLabelText, { color: task.completed ? colors.success : colors.warning }]}>
            {task.completed ? 'Completed' : 'Active'}
          </Text>
        </View>
      </View>

      <View style={styles.detailCard}>
        {task.description ? (
          <>
          <Text style={styles.groupTitle}>Details</Text>
          <DetailRow icon="document-text" label="Description" value={task.description} />
          <View style={styles.groupDivider} />
          </>
        ) : null}

        <Text style={styles.groupTitle}>People</Text>
        <DetailRow icon="person" label="Created By" value={task.createdBy?.name || 'Unknown'} />
        {task.assignee?.name && <DetailRow icon="person-add" label="Assignee" value={task.assignee.name} />}

        <View style={styles.groupDivider} />

        <Text style={styles.groupTitle}>Schedule</Text>
        <DetailRow icon="repeat" label="Recurrence" value={task.recurrence || 'None'} />
        {task.dueDate && <DetailRow icon="calendar" label="Due Date" value={new Date(task.dueDate).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })} />}

        {task.completions?.length > 0 && (
          <>
          <View style={styles.groupDivider} />
          <Text style={styles.groupTitle}>History</Text>
          <DetailRow icon="checkmark-done" label="Last Completed" value={new Date(task.completions[0].date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} />
          </>
        )}
        {rotation?.enabled && (
          <DetailRow icon="refresh" label="Rotation" value={`Every ${rotation.periodWeeks || 1} week(s) · ${rotation.members?.length || 0} members`} />
        )}
      </View>

      {task.completions?.length > 0 && (
        <View style={styles.detailCard}>
          <Text style={styles.groupTitle}>Completion History</Text>
          {task.completions.map((c: any) => (
            <View key={c.id} style={styles.historyRow}>
              <Ionicons name="checkmark-circle" size={iconSize.xs} color={colors.success} />
              <Text style={styles.historyText}>
                {c.user?.name || 'Someone'} — {new Date(c.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          ))}
        </View>
      )}

      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}

function DetailRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={iconSize.sm} color={colors.textSecondary} />
      <View style={styles.detailRowContent}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, alignItems: 'center', ...shadows.lg },
  headerCardDone: { opacity: 0.7 },
  statusCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.border, marginBottom: spacing.sm },
  statusCircleDone: { backgroundColor: colors.success, borderColor: colors.success },
  taskTitle: { fontSize: typography.h2, fontWeight: '700', color: colors.text, textAlign: 'center' },
  statusLabel: { marginTop: spacing.sm, paddingVertical: 4, paddingHorizontal: spacing.md, backgroundColor: colors.surface, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border },
  statusLabelText: { fontSize: typography.small, fontWeight: '600' },
  detailCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, ...shadows.md },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  detailRowContent: { flex: 1 },
  detailLabel: { fontSize: typography.caption, color: colors.textSecondary, fontWeight: '500' },
  detailValue: { fontSize: typography.body, color: colors.text, fontWeight: '500', marginTop: 2 },
  groupTitle: { fontSize: typography.small, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  groupDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  historyText: { fontSize: typography.small, color: colors.textSecondary, flex: 1 },
});
