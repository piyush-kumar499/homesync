import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import SkeletonActivityLog from '../components/skeletons/SkeletonActivityLog';
import { formatActivityDescription } from '../utils/activityLogFormatter';

function groupByDate(logs: any[]) {
  const groups: Record<string, any[]> = {};
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  const weekAgo = new Date(today); weekAgo.setDate(weekAgo.getDate() - 7);

  logs.forEach(log => {
    const d = new Date(log.createdAt);
    let key: string;
    if (d.toDateString() === today.toDateString()) key = 'Today';
    else if (d.toDateString() === yesterday.toDateString()) key = 'Yesterday';
    else if (d > weekAgo) key = 'This week';
    else key = 'Older';
    if (!groups[key]) groups[key] = [];
    groups[key].push(log);
  });
  return groups;
}

const ACTION_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  pin_reset: 'key', role_change: 'swap-horizontal', member_edit: 'create', member_removed: 'person-remove',
  ownership_transfer: 'swap-horizontal', invite_regenerate: 'refresh', delete_bill: 'receipt',
  delete_task: 'checkmark-circle', delete_medicine: 'medkit', delete_event: 'calendar',
  delete_announcement: 'megaphone', expense_settled: 'wallet',
};

export default function ActivityLogScreen() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const loadData = () => {
    setLoading(true);
    setError(null);
    authApi.getActivityLog().then(res => setLogs(res.data)).catch(() => setError('Failed to load activity log.')).finally(() => { setLoading(false); setInitialLoading(false); });
  };

  useEffect(() => { loadData(); }, []);

  const grouped = groupByDate(logs);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {initialLoading ? (
        <View>
          <SkeletonActivityLog count={6} />
          {showSlowHint && <Text style={styles.loadingHint}>Still loading, please wait...</Text>}
        </View>
      ) : error ? (
        <View style={styles.errorContainer}>
          <Ionicons name="cloud-offline" size={iconSize.xxl} color={colors.textLight} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={loadData} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {!initialLoading && logs.length === 0 && <Text style={styles.emptyText}>No activity logged yet — it'll show up as things happen</Text>}
      {Object.entries(grouped).map(([section, items]) => (
        <View key={section}>
          <Text style={styles.sectionTitle}>{section}</Text>
          {items.map((log: any) => (
            <View key={log.id} style={styles.logCard}>
              <View style={styles.logIcon}>
                <Ionicons name={ACTION_ICONS[log.actionType] || 'ellipse'} size={iconSize.sm} color={colors.primary} />
              </View>
              <View style={styles.logInfo}>
                <Text style={styles.logDesc}>{formatActivityDescription(log)}</Text>
                <Text style={styles.logTime}>{new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
            </View>
          ))}
        </View>
      ))}
      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  sectionTitle: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, paddingHorizontal: spacing.md, marginTop: spacing.md, marginBottom: spacing.sm },
  logCard: { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.md, ...shadows.sm, gap: spacing.md },
  logIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary + '15', alignItems: 'center', justifyContent: 'center' },
  logInfo: { flex: 1 },
  logDesc: { fontSize: typography.body, color: colors.text, fontWeight: '500' },
  logTime: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 2 },
  loadingText: { textAlign: 'center', marginTop: spacing.xl, fontSize: typography.body, color: colors.textSecondary },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  emptyText: { textAlign: 'center', marginTop: spacing.xl, fontSize: typography.body, color: colors.textSecondary },
});
