import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Alert, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { medicineApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canManageMedicines } from '../services/permissions';
import AnimatedPressable from '../components/AnimatedPressable';
import SkeletonListScreen from '../components/skeletons/SkeletonListScreen';
import CardActionsMenu from '../components/CardActionsMenu';

export default function MedicinesScreen({ navigation }: any) {
  const [medicines, setMedicines] = useState<any[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const buttonRefs = useRef<Map<string, View>>(new Map());
  const [kebabMed, setKebabMed] = useState<any>(null);
  const [kebabRect, setKebabRect] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [submittingMedicines, setSubmittingMedicines] = useState<Record<string, string>>({});
  const { user } = useAuthStore();
  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const fetchMedicines = useCallback(async () => {
    setError(null);
    try {
      const res = await medicineApi.getAll();
      setMedicines(res.data);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch {
      setError('Failed to load medicines. Pull down to retry.');
    }
  }, []);

  useEffect(() => {
    (async () => {
      await fetchMedicines();
      setInitialLoading(false);
    })();
  }, []);

  useEffect(() => {
    const u = navigation.addListener('focus', fetchMedicines);
    return u;
  }, [fetchMedicines]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchMedicines();
    setRefreshing(false);
  }, [fetchMedicines]);

  const handleLog = async (id: string, time: string) => {
    Alert.alert('Log Dose', 'Mark this dose as taken?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log', onPress: async () => {
        try { await medicineApi.log(id, time); Alert.alert('Logged!', 'Dose recorded'); }
        catch { Alert.alert('Error', "Couldn't log this dose — try again"); }
      }},
    ]);
  };

  const handleRevertLog = async (logId: string) => {
    try { await medicineApi.revertLog(logId); }
    catch { Alert.alert('Error', "Couldn't revert this dose — try again"); }
  };

  const handleDeleteMedicine = (med: any) => {
    const canDelete = user?.role === 'owner' || user?.role === 'coadmin' || med.createdBy?.id === user?.id;
    if (!canDelete) { Alert.alert('Not allowed', 'Only the creator or owner/coadmin can delete'); return; }
    Alert.alert('Remove Medicine', 'Remove this medicine permanently?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        setSubmittingMedicines(prev => ({ ...prev, [med.id]: 'delete' }));
        setMedicines(prev => prev.filter(m => m.id !== med.id));
        try { await medicineApi.delete(med.id); }
        catch {
          setMedicines(prev => [...prev, med]);
          Alert.alert('Error', "Couldn't remove this medicine — try again");
        }
        finally { setSubmittingMedicines(prev => { const n = { ...prev }; delete n[med.id]; return n; }); }
      }},
    ]);
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      {canManageMedicines(user?.role || '') && (
        <AnimatedPressable onPress={() => navigation.navigate('AddMedicine')} style={styles.addButton}>
          <Ionicons name="add" size={iconSize.md} color="#fff" />
          <Text style={styles.addButtonText}>Add Medicine</Text>
        </AnimatedPressable>
      )}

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
        {medicines.map((med: any) => {
          const times: string[] = JSON.parse(med.scheduledTimes || '[]');
          const ageGroup = med.patient?.ageGroup;
          const badgeColor = ageGroup === 'elder' ? colors.dangerLight : ageGroup === 'kid' ? '#DBEAFE' : colors.successLight;
          const badgeTextColor = ageGroup === 'elder' ? '#991B1B' : ageGroup === 'kid' ? '#1E40AF' : '#065F46';

          return (
            <View key={med.id} style={styles.medCard}>
              {/* Identity Zone */}
              <View style={styles.medHeader}>
                <TouchableOpacity onPress={() => navigation.navigate('MedicineDetail', { medicine: med })} style={styles.medInfo} activeOpacity={0.7}>
                  <Text style={styles.medName}>{med.name}</Text>
                  <Text style={styles.medDosage}>{med.dosage} • {med.timesPerDay}x/day</Text>
                </TouchableOpacity>
                <View style={styles.medHeaderRight}>
                  <View style={[styles.patientBadge, { backgroundColor: badgeColor }]}>
                    <Text style={[styles.patientBadgeText, { color: badgeTextColor }]}>{med.patient?.name}</Text>
                  </View>
                  <TouchableOpacity
                    ref={(el) => {
                      if (el) buttonRefs.current.set(med.id, el);
                      else buttonRefs.current.delete(med.id);
                    }}
                    onPress={() => {
                      const ref = buttonRefs.current.get(med.id);
                      if (ref) {
                        ref.measureInWindow((x: number, y: number, width: number, height: number) => {
                          setKebabRect({ x, y, width, height });
                          setKebabMed(med);
                        });
                      }
                    }}
                    style={styles.medIconBtn}>
                    <Ionicons name="ellipsis-vertical" size={iconSize.sm} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Divider */}
              <View style={styles.cardDivider} />

              {/* Scheduled Section */}
              <Text style={styles.medScheduledLabel}>Scheduled</Text>
              <View style={styles.timesRow}>
                {times.map((time: string) => {
                  const log = med.logs?.find((l: any) => l.scheduledTime === time && new Date(l.takenAt).toDateString() === new Date().toDateString());
                  return (
                    <AnimatedPressable
                      key={time}
                      onPress={() => {
                        if (log) handleRevertLog(log.id);
                        else handleLog(med.id, time);
                      }}
                      style={[styles.timeChip, log ? styles.timeChipDone : styles.timeChipPending]}
                    >
                      <Ionicons name={log ? 'checkmark-circle' : 'time'} size={iconSize.xs} color={log ? '#fff' : colors.textSecondary} />
                      <Text style={[styles.timeText, log && styles.timeTextDone]}>{log ? 'Revert' : time}</Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
            </View>
          );
        })}
      </Animated.View>
      )}

      {!initialLoading && !error && medicines.length === 0 && (
        <View style={styles.emptyState}>
          <View style={{ width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}>
            <Ionicons name="medkit" size={iconSize.xl} color={colors.textLight} />
          </View>
          <Text style={styles.emptyText}>No medicines listed yet — add one whenever you need</Text>
        </View>
      )}
      <CardActionsMenu
        visible={!!kebabMed}
        onClose={() => setKebabMed(null)}
        anchorRect={kebabRect}
        actions={(() => {
          const med = kebabMed;
          if (!med) return [];
          const actions: any[] = [];
          const canEdit = user?.role === 'owner' || user?.role === 'coadmin' || med.createdBy?.id === user?.id;
          if (canEdit) {
            actions.push({ label: 'Edit', icon: 'pencil' as const, onPress: () => navigation.navigate('EditMedicine', { medicine: med }) });
            actions.push({ label: 'Delete', icon: 'trash-outline' as const, color: colors.error, onPress: () => handleDeleteMedicine(med) });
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
  medCard: { marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  medHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  medInfo: { flex: 1 },
  medName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  medDosage: { fontSize: typography.small, color: colors.textSecondary, marginTop: 2 },
  medHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  patientBadge: { paddingVertical: 4, paddingHorizontal: spacing.sm, borderRadius: borderRadius.sm },
  patientBadgeText: { fontSize: typography.caption, fontWeight: '600' },
  medIconBtn: { padding: spacing.sm, borderRadius: borderRadius.sm, alignItems: 'center', justifyContent: 'center' },
  cardDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  medScheduledLabel: { fontSize: typography.caption, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm },
  timesRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  timeChip: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, gap: spacing.xs },
  timeChipPending: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  timeChipDone: { backgroundColor: colors.success, borderWidth: 1, borderColor: colors.success },
  timeText: { fontSize: typography.caption, fontWeight: '600', color: colors.text },
  timeTextDone: { color: '#fff' },
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
});
