import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Alert, Animated, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { taskApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canAddTasks } from '../services/permissions';
import AnimatedPressable from '../components/AnimatedPressable';
import LoadingButton from '../components/LoadingButton';
import SkeletonListScreen from '../components/skeletons/SkeletonListScreen';
import CardActionsMenu from '../components/CardActionsMenu';

export default function TasksScreen({ navigation }: any) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [search, setSearch] = useState('');
  const buttonRefs = useRef<Map<string, View>>(new Map());
  const [kebabTask, setKebabTask] = useState<any>(null);
  const [kebabRect, setKebabRect] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'completed'>('all');
  const [submittingTasks, setSubmittingTasks] = useState<Record<string, string>>({});
  const { user } = useAuthStore();
  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const fetchTasks = useCallback(async () => {
    setError(null);
    try {
      const res = await taskApi.getAll();
      setTasks(res.data);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch {
      setError('Failed to load tasks. Pull down to retry.');
    }
  }, []);

  useEffect(() => {
    (async () => {
      await fetchTasks();
      setInitialLoading(false);
    })();
  }, []);

  useEffect(() => {
    const u = navigation.addListener('focus', fetchTasks);
    return u;
  }, [fetchTasks]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchTasks();
    setRefreshing(false);
  }, [fetchTasks]);

  const handleComplete = async (id: string) => {
    Alert.alert('Complete Task', 'Mark this task as done?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Done', onPress: async () => {
        setSubmittingTasks(prev => ({ ...prev, [id]: 'complete' }));
        setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: true } : t));
        try { await taskApi.complete(id); Alert.alert('Task Done!', 'Great work!'); }
        catch {
          setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: false } : t));
          Alert.alert('Error', "Couldn't mark this task done — try again");
        }
        finally { setSubmittingTasks(prev => { const n = { ...prev }; delete n[id]; return n; }); }
      }},
    ]);
  };

  const handleUncomplete = async (id: string) => {
    Alert.alert('Revert Task', 'Mark this task as not done?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Revert', style: 'destructive', onPress: async () => {
        setSubmittingTasks(prev => ({ ...prev, [id]: 'uncomplete' }));
        setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: false } : t));
        try { await taskApi.uncomplete(id); }
        catch {
          setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: true } : t));
          Alert.alert('Error', "Couldn't revert this task — try again");
        }
        finally { setSubmittingTasks(prev => { const n = { ...prev }; delete n[id]; return n; }); }
      }},
    ]);
  };

  const handleDeleteTask = (task: any) => {
    const canDelete = user?.role === 'owner' || user?.role === 'coadmin' || task.createdBy?.id === user?.id;
    if (!canDelete) { Alert.alert('Not allowed', 'Only the creator or owner/coadmin can delete'); return; }
    Alert.alert('Delete Task', 'Remove this task permanently?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setSubmittingTasks(prev => ({ ...prev, [task.id]: 'delete' }));
        setTasks(prev => prev.filter(t => t.id !== task.id));
        try { await taskApi.delete(task.id); }
        catch {
          setTasks(prev => [...prev, task]);
          Alert.alert('Error', "Couldn't delete this task — try again");
        }
        finally { setSubmittingTasks(prev => { const n = { ...prev }; delete n[task.id]; return n; }); }
      }},
    ]);
  };

  const handleSkip = async (task: any) => {
    setSubmittingTasks(prev => ({ ...prev, ['skip']: 'skip' }));
    const prevRecurrence = task.recurrence;
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, recurrence: 'none' } : t));
    try {
      await taskApi.skipOccurrence(task.id);
      Alert.alert('Skipped', 'This occurrence will be skipped');
    } catch {
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, recurrence: prevRecurrence } : t));
      Alert.alert('Error', 'Failed to skip. Check your connection.');
    }
    finally { setSubmittingTasks(prev => { const n = { ...prev }; delete n['skip']; return n; }); }
  };

  const handleStopRecurrence = async (task: any) => {
    setSubmittingTasks(prev => ({ ...prev, ['stop']: 'stop' }));
    const prevRecurrence = task.recurrence;
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, recurrence: 'none' } : t));
    try {
      await taskApi.stopRecurrence(task.id);
      Alert.alert('Stopped', 'Future occurrences will not be created');
    } catch {
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, recurrence: prevRecurrence } : t));
      Alert.alert('Error', 'Failed to stop recurrence. Check your connection.');
    }
    finally { setSubmittingTasks(prev => { const n = { ...prev }; delete n['stop']; return n; }); }
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      {canAddTasks(user?.role || '') && (
        <AnimatedPressable onPress={() => navigation.navigate('AddTask')} style={styles.addButton}>
          <Ionicons name="add" size={iconSize.md} color="#fff" />
          <Text style={styles.addButtonText}>Add Task</Text>
        </AnimatedPressable>
      )}

      <TextInput style={styles.searchBar} value={search} onChangeText={setSearch} placeholder="Search tasks..." placeholderTextColor={colors.textLight} />
      <View style={styles.filterRow}>
        {(['all', 'active', 'completed'] as const).map(status => (
          <TouchableOpacity key={status} onPress={() => setFilterStatus(status)} style={[styles.filterChip, filterStatus === status && styles.filterChipActive]}>
            <Text style={{ color: filterStatus === status ? colors.primary : colors.textSecondary, fontWeight: '600', fontSize: typography.small, textTransform: 'capitalize' }}>{status}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {initialLoading ? (
        <View>
          <SkeletonListScreen count={5} />
          {showSlowHint && <Text style={styles.loadingHint}>Still loading, please wait...</Text>}
        </View>
      ) : error ? (
        <View style={styles.errorContainer}>
          <Ionicons name="cloud-offline" size={iconSize.xxl} color={colors.textLight} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={onRefresh} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
      <Animated.View style={{ opacity: fadeAnim }}>
        {tasks.filter(t => t.title?.toLowerCase().includes(search.toLowerCase())).filter(t => filterStatus === 'all' || (filterStatus === 'active' ? !t.completed : t.completed)).map((task: any) => (
          <View key={task.id} style={[styles.taskCard, task.completed && styles.taskCardCompleted]}>
            {/* Identity Zone */}
              <View style={styles.taskRow}>
                <AnimatedPressable onPress={() => {
                  if (task.completed) handleUncomplete(task.id);
                  else handleComplete(task.id);
                }} style={[styles.checkbox, task.completed && styles.checkboxDone]} disabled={!!submittingTasks[task.id]}>
                  {submittingTasks[task.id] ? <ActivityIndicator size="small" color="#fff" /> : task.completed ? <Ionicons name="checkmark" size={iconSize.sm} color="#fff" /> : null}
                </AnimatedPressable>
                <TouchableOpacity onPress={() => navigation.navigate('TaskDetail', { task })} style={styles.taskInfo} activeOpacity={0.7}>
                <Text style={[styles.taskTitle, task.completed && styles.taskTitleDone]}>{task.title}</Text>
                {task.description && <Text style={styles.taskDesc} numberOfLines={1}>{task.description}</Text>}
                <View style={styles.taskMeta}>
                  {task.assignee && <Text style={styles.metaTag}><Ionicons name="person" size={iconSize.xs} /> {task.assignee.name}</Text>}
                  {task.recurrence && <Text style={styles.metaTag}><Ionicons name="repeat" size={iconSize.xs} /> {task.recurrence}</Text>}
                  {task.dueDate && <Text style={styles.metaTag}><Ionicons name="calendar" size={iconSize.xs} /> {new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text>}
                </View>
              </TouchableOpacity>
            </View>

              {/* Divider */}
              <View style={styles.cardDivider} />

              {/* Action Zone */}
            <View style={styles.taskActions}>
              {!task.completed && (
                <LoadingButton onPress={() => handleComplete(task.id)} loading={submittingTasks[task.id] === 'complete'} title="Mark Done" icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color="#fff" />} style={styles.doneButton} />
              )}
              {task.completed && (
                <LoadingButton onPress={() => handleUncomplete(task.id)} loading={submittingTasks[task.id] === 'uncomplete'} title="Reopen" variant="outline" icon={<Ionicons name="refresh" size={iconSize.sm} color={colors.warning} />} style={styles.uncompleteButton} />
              )}
              <TouchableOpacity
                ref={(el) => {
                  if (el) buttonRefs.current.set(task.id, el);
                  else buttonRefs.current.delete(task.id);
                }}
                onPress={() => {
                  const ref = buttonRefs.current.get(task.id);
                  if (ref) {
                    ref.measureInWindow((x: number, y: number, width: number, height: number) => {
                      setKebabRect({ x, y, width, height });
                      setKebabTask(task);
                    });
                  }
                }}
                style={styles.kebabBtn}
              >
                <Ionicons name="ellipsis-vertical" size={iconSize.sm} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </Animated.View>
      )}

      {!initialLoading && !error && tasks.length === 0 && (
        <View style={styles.emptyState}>
          <View style={{ width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}>
            <Ionicons name="checkmark-circle" size={iconSize.xl} color={colors.textLight} />
          </View>
          <Text style={styles.emptyText}>No tasks here yet — create one to get started</Text>
        </View>
      )}
      <CardActionsMenu
        visible={!!kebabTask}
        onClose={() => setKebabTask(null)}
        anchorRect={kebabRect}
        actions={(() => {
          const task = kebabTask;
          if (!task) return [];
          const actions: any[] = [];
          const canEdit = user?.role === 'owner' || user?.role === 'coadmin' || task.createdBy?.id === user?.id;
          if (canEdit) {
            actions.push({ label: 'Edit', icon: 'pencil' as const, onPress: () => navigation.navigate('EditTask', { task }) });
          }
          if (task.recurrence && task.recurrence !== 'none') {
            actions.push({ label: 'Skip this one', icon: 'arrow-forward' as const, onPress: () => handleSkip(task) });
            actions.push({ label: 'Stop recurrence', icon: 'close-circle' as const, color: colors.error, onPress: () => handleStopRecurrence(task) });
          }
          if (canEdit) {
            actions.push({ label: 'Delete', icon: 'trash-outline' as const, color: colors.error, onPress: () => handleDeleteTask(task) });
          }
          return actions;
        })()}
      />
      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  addButton: { flexDirection: 'row', backgroundColor: colors.primary, margin: spacing.md, padding: spacing.md, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadows.sm },
  addButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  taskCard: { marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  taskCardCompleted: { opacity: 0.6 },
  taskRow: { flexDirection: 'row', alignItems: 'flex-start' },
  checkbox: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md, marginTop: 2 },
  checkboxDone: { backgroundColor: colors.success, borderColor: colors.success },
  taskInfo: { flex: 1 },
  taskTitle: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  taskTitleDone: { textDecorationLine: 'line-through', color: colors.textSecondary },
  taskDesc: { fontSize: typography.small, color: colors.textSecondary, marginTop: 2 },
  taskMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  metaTag: { fontSize: typography.caption, color: colors.textSecondary, alignItems: 'center' },
  taskActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cardDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  kebabBtn: { padding: spacing.sm, borderRadius: borderRadius.sm, marginLeft: spacing.xs },
  doneButton: { flex: 1, paddingVertical: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.success },
  uncompleteButton: { flex: 1, paddingVertical: spacing.sm, borderRadius: borderRadius.md },
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  searchBar: { marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.sm, paddingLeft: spacing.md, borderRadius: borderRadius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, fontSize: typography.body, color: colors.text },
  filterRow: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.md, marginBottom: spacing.sm },
  filterChip: { paddingVertical: spacing.xs, paddingHorizontal: spacing.md, borderRadius: borderRadius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterChipActive: { backgroundColor: colors.primary + '20', borderColor: colors.primary },
});
