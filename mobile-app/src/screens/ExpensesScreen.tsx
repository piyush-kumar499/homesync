import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Animated, TextInput, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { expenseApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canAddExpenses, canViewFullFinancials, isRestrictedMember } from '../services/permissions';
import AnimatedPressable from '../components/AnimatedPressable';
import SkeletonListScreen from '../components/skeletons/SkeletonListScreen';
import SkeletonExpenseSummary from '../components/skeletons/SkeletonExpenseSummary';
import CardActionsMenu from '../components/CardActionsMenu';

const CATEGORY_CONFIG: Record<string, { color: string; icon: keyof typeof Ionicons.glyphMap }> = {
  groceries: { color: '#27AE60', icon: 'cart' },
  bills: { color: '#EF4444', icon: 'receipt' },
  rent: { color: '#8E44AD', icon: 'home' },
  electricity: { color: '#F1C40F', icon: 'flash' },
  insurance: { color: '#3498DB', icon: 'shield-checkmark' },
  subscriptions: { color: '#1ABC9C', icon: 'repeat' },
  misc: { color: '#6B7280', icon: 'ellipsis-horizontal-circle' },
};

export default function ExpensesScreen({ navigation }: any) {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const buttonRefs = useRef<Map<string, View>>(new Map());
  const [kebabExp, setKebabExp] = useState<any>(null);
  const [kebabRect, setKebabRect] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [submittingExpenses, setSubmittingExpenses] = useState<Record<string, string>>({});
  const { user } = useAuthStore();
  const restricted = isRestrictedMember(user?.role || '');
  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const fetchExpenses = useCallback(async () => {
    setError(null);
    try {
      const now = new Date();
      const [expRes, sumRes] = await Promise.all([
        expenseApi.getAll(now.getMonth() + 1, now.getFullYear()),
        expenseApi.getSummary(now.getMonth() + 1, now.getFullYear()),
      ]);
      setExpenses(expRes.data);
      setSummary(sumRes.data);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch {
      setError('Failed to load expenses. Pull down to retry.');
    }
  }, []);

  // Initial load (shows skeleton)
  useEffect(() => {
    (async () => {
      await fetchExpenses();
      setInitialLoading(false);
    })();
  }, []);

  // Silent refresh on focus (no skeleton, no spinner)
  useEffect(() => {
    const u = navigation.addListener('focus', fetchExpenses);
    return u;
  }, [fetchExpenses]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchExpenses();
    setRefreshing(false);
  }, [fetchExpenses]);

  const handleSkip = async (exp: any) => {
    setSubmittingExpenses(prev => ({ ...prev, ['skip']: 'skip' }));
    const prevRecurrence = exp.recurrence;
    setExpenses(prev => prev.map(e => e.id === exp.id ? { ...e, recurrence: 'none' } : e));
    try {
      await expenseApi.skipOccurrence(exp.id);
      Alert.alert('Skipped', 'This occurrence will be skipped');
    } catch {
      setExpenses(prev => prev.map(e => e.id === exp.id ? { ...e, recurrence: prevRecurrence } : e));
      Alert.alert('Error', 'Failed to skip. Check your connection.');
    }
    finally { setSubmittingExpenses(prev => { const n = { ...prev }; delete n['skip']; return n; }); }
  };

  const handleStopRecurrence = async (exp: any) => {
    setSubmittingExpenses(prev => ({ ...prev, ['stop']: 'stop' }));
    const prevRecurrence = exp.recurrence;
    setExpenses(prev => prev.map(e => e.id === exp.id ? { ...e, recurrence: 'none' } : e));
    try {
      await expenseApi.stopRecurrence(exp.id);
      Alert.alert('Stopped', 'Future occurrences will not be created');
    } catch {
      setExpenses(prev => prev.map(e => e.id === exp.id ? { ...e, recurrence: prevRecurrence } : e));
      Alert.alert('Error', 'Failed to stop recurrence. Check your connection.');
    }
    finally { setSubmittingExpenses(prev => { const n = { ...prev }; delete n['stop']; return n; }); }
  };

  const handleDeleteExpense = (exp: any) => {
    const canDelete = user?.role === 'owner' || user?.role === 'coadmin' || exp.paidBy?.id === user?.id;
    if (!canDelete) { Alert.alert('Not allowed', 'Only the payer or owner/coadmin can delete'); return; }
    Alert.alert('Delete Expense', 'Remove this expense permanently?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setSubmittingExpenses(prev => ({ ...prev, [exp.id]: 'delete' }));
        setExpenses(prev => prev.filter(e => e.id !== exp.id));
        try { await expenseApi.delete(exp.id); }
        catch {
          setExpenses(prev => [...prev, exp]);
          Alert.alert('Error', "Couldn't delete this expense — try again");
        }
        finally { setSubmittingExpenses(prev => { const n = { ...prev }; delete n[exp.id]; return n; }); }
      }},
    ]);
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      {initialLoading ? (
        <SkeletonExpenseSummary />
      ) : (
      <Animated.View style={[styles.summaryCard, { opacity: fadeAnim }]}>
        <Text style={styles.summaryLabel}>Total Spending • {new Date().toLocaleString('default', { month: 'long' })}</Text>
        <Text style={styles.summaryAmount}>${summary.total?.toFixed(2) || '0.00'}</Text>
        {summary.byCategory && Object.entries(summary.byCategory).length > 0 && (
          <View style={styles.categoryList}>
            {Object.entries(summary.byCategory).map(([cat, amt]: any) => {
              const config = CATEGORY_CONFIG[cat] || CATEGORY_CONFIG.misc;
              return (
                <View key={cat} style={styles.categoryRow}>
                  <View style={[styles.categoryDot, { backgroundColor: config.color + '20' }]}>
                    <Ionicons name={config.icon} size={iconSize.xs} color={config.color} />
                  </View>
                  <Text style={styles.categoryName}>{cat}</Text>
                  <Text style={styles.categoryAmount}>${(amt as number).toFixed(2)}</Text>
                </View>
              );
            })}
          </View>
        )}
        {(!restricted && canAddExpenses(user?.role || '')) || canViewFullFinancials(user?.role || '') ? (
          <>
            <View style={styles.summaryDivider} />
            <View style={styles.actionsRow}>
              {!restricted && canAddExpenses(user?.role || '') && (
                <AnimatedPressable onPress={() => navigation.navigate('AddExpense')} style={styles.primaryButton}>
                  <Ionicons name="add" size={iconSize.md} color="#fff" />
                  <Text style={styles.primaryButtonText}>Add Expense</Text>
                </AnimatedPressable>
              )}
              {canViewFullFinancials(user?.role || '') && (
                <AnimatedPressable onPress={() => navigation.navigate('Settlements')} style={styles.outlineButton}>
                  <Ionicons name="swap-horizontal" size={iconSize.sm} color={colors.primary} />
                  <Text style={styles.outlineButtonText}>Settlements</Text>
                </AnimatedPressable>
              )}
            </View>
          </>
        ) : null}
      </Animated.View>
      )}

      {/* Expense List */}
      <View style={styles.listSection}>
        <TextInput style={styles.searchBar} value={search} onChangeText={setSearch} placeholder="Search expenses..." placeholderTextColor={colors.textLight} />
        <View style={styles.filterRow}>
          {['all', 'groceries', 'bills', 'rent', 'electricity', 'insurance', 'subscriptions', 'misc'].map(cat => (
            <TouchableOpacity key={cat} onPress={() => setFilterCategory(cat)} style={[styles.filterChip, filterCategory === cat && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, filterCategory === cat && styles.filterChipTextActive]}>{cat === 'all' ? 'All' : cat}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.sectionTitle}>Recent Expenses</Text>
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
      {expenses.filter(e => e.description?.toLowerCase().includes(search.toLowerCase())).filter(e => filterCategory === 'all' || e.category === filterCategory).map((exp: any) => {
        const config = CATEGORY_CONFIG[exp.category] || CATEGORY_CONFIG.misc;
        return (
          <View key={exp.id} style={styles.expenseCard}>
            <TouchableOpacity onPress={() => navigation.navigate('ExpenseDetail', { expense: exp })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.expenseIcon, { backgroundColor: config.color + '15' }]}>
                <Ionicons name={config.icon} size={iconSize.md} color={config.color} />
              </View>
              <View style={styles.expenseInfo}>
                <Text style={styles.expenseDesc}>{exp.description || exp.category}</Text>
                <Text style={styles.expenseMeta}>Paid by {exp.paidBy?.name} • {new Date(exp.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text>
              </View>
              <Text style={styles.expenseAmount}>-${exp.amount.toFixed(2)}</Text>
            </TouchableOpacity>
            {(user?.role === 'owner' || user?.role === 'coadmin' || exp.paidBy?.id === user?.id || (exp.recurrence && exp.recurrence !== 'none')) && (
              <TouchableOpacity
                ref={(el) => {
                  if (el) buttonRefs.current.set(exp.id, el);
                  else buttonRefs.current.delete(exp.id);
                }}
                onPress={() => {
                  const ref = buttonRefs.current.get(exp.id);
                  if (ref) {
                    ref.measureInWindow((x: number, y: number, width: number, height: number) => {
                      setKebabRect({ x, y, width, height });
                      setKebabExp(exp);
                    });
                  }
                }}
                style={styles.kebabBtn}>
                <Ionicons name="ellipsis-vertical" size={iconSize.sm} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        );
      })}
      </Animated.View>
      )}

      {!initialLoading && !error && expenses.length === 0 && (
        <View style={styles.emptyState}>
          <View style={{ width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}>
            <Ionicons name="wallet" size={iconSize.xl} color={colors.textLight} />
          </View>
          <Text style={styles.emptyText}>Nothing recorded yet — add your first expense when you're ready</Text>
        </View>
      )}

      <CardActionsMenu
        visible={!!kebabExp}
        onClose={() => setKebabExp(null)}
        anchorRect={kebabRect}
        actions={(() => {
          const exp = kebabExp;
          if (!exp) return [];
          const actions: any[] = [];
          if (user?.role === 'owner' || user?.role === 'coadmin' || exp.paidBy?.id === user?.id) {
            actions.push({ label: 'Edit', icon: 'pencil' as const, onPress: () => navigation.navigate('EditExpense', { expense: exp }) });
          }
          if (exp.recurrence && exp.recurrence !== 'none') {
            actions.push({ label: 'Skip this one', icon: 'arrow-forward' as const, onPress: () => handleSkip(exp) });
            actions.push({ label: 'Stop recurrence', icon: 'close-circle' as const, color: colors.error, onPress: () => handleStopRecurrence(exp) });
          }
          if (user?.role === 'owner' || user?.role === 'coadmin' || exp.paidBy?.id === user?.id) {
            actions.push({ label: 'Delete', icon: 'trash-outline' as const, color: colors.error, onPress: () => handleDeleteExpense(exp) });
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
  summaryCard: { margin: spacing.md, padding: spacing.md, backgroundColor: colors.headerBackground, borderRadius: borderRadius.xl, ...shadows.lg },
  summaryLabel: { fontSize: typography.small, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.5 },
  summaryAmount: { fontSize: 32, fontWeight: '800', color: '#fff', marginVertical: spacing.xs },
  categoryList: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)' },
  categoryRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs },
  categoryDot: { width: 24, height: 24, borderRadius: borderRadius.sm, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  categoryName: { flex: 1, fontSize: typography.small, color: 'rgba(255,255,255,0.8)', textTransform: 'capitalize' },
  categoryAmount: { fontSize: typography.small, fontWeight: '600', color: '#fff' },
  summaryDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.15)', marginVertical: spacing.sm },
  actionsRow: { flexDirection: 'row', gap: spacing.xs },
  primaryButton: { flex: 1, flexDirection: 'row', backgroundColor: colors.success, borderRadius: borderRadius.md, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadows.sm },
  primaryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  outlineButton: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderWidth: 1, borderColor: colors.primary, ...shadows.sm },
  outlineButtonText: { color: colors.primary, fontWeight: '600', fontSize: typography.body },
  sectionTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, letterSpacing: 1, textTransform: 'uppercase', marginBottom: spacing.sm },
  listSection: { marginHorizontal: spacing.md, marginTop: spacing.md, marginBottom: spacing.sm, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, ...shadows.sm },
  expenseCard: { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  expenseIcon: { width: 44, height: 44, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  expenseInfo: { flex: 1 },
  expenseDesc: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  expenseMeta: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 2 },
  expenseAmount: { fontSize: typography.h3, fontWeight: '700', color: colors.error, minWidth: 70, textAlign: 'right' },
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  searchBar: { marginBottom: spacing.sm, padding: spacing.sm, paddingLeft: spacing.md, borderRadius: borderRadius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, fontSize: typography.body, color: colors.text },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.sm, gap: spacing.xs },
  filterChip: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm + 2, borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  filterChipActive: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  filterChipText: { fontSize: typography.caption, fontWeight: '500', color: colors.textSecondary },
  filterChipTextActive: { color: colors.primary, fontWeight: '600' },
  kebabBtn: { padding: spacing.sm, borderRadius: borderRadius.sm, marginLeft: spacing.xs }
});
