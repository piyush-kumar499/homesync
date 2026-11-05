import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Alert, Animated, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { billApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canEditBills } from '../services/permissions';
import AnimatedPressable from '../components/AnimatedPressable';
import LoadingButton from '../components/LoadingButton';
import SkeletonListScreen from '../components/skeletons/SkeletonListScreen';
import CardActionsMenu from '../components/CardActionsMenu';

export default function BillsScreen({ navigation, route }: any) {
  const [bills, setBills] = useState<any[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>(route?.params?.filter === 'unpaid' ? 'unpaid' : 'all');
  const buttonRefs = useRef<Map<string, View>>(new Map());
  const [kebabBill, setKebabBill] = useState<any>(null);
  const [kebabRect, setKebabRect] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [submittingBills, setSubmittingBills] = useState<Record<string, string>>({});
  const { user } = useAuthStore();
  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const fetchBills = useCallback(async () => {
    setError(null);
    try {
      const res = await billApi.getAll();
      setBills(res.data);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch {
      setError('Failed to load bills. Pull down to retry.');
    }
  }, []);

  useEffect(() => {
    (async () => {
      await fetchBills();
      setInitialLoading(false);
    })();
  }, []);

  useEffect(() => {
    const u = navigation.addListener('focus', fetchBills);
    return u;
  }, [fetchBills]);

  useEffect(() => {
    if (route?.params?.filter === 'unpaid') setFilterStatus('unpaid');
  }, [route?.params?.filter]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchBills();
    setRefreshing(false);
  }, [fetchBills]);

  const handlePay = (id: string) => {
    Alert.alert('Pay Bill', 'Mark this bill as paid?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Pay', onPress: async () => {
        setSubmittingBills(prev => ({ ...prev, [id]: 'pay' }));
        setBills(prev => prev.map(b => b.id === id ? { ...b, paid: true, paidAt: new Date().toISOString() } : b));
        try { await billApi.pay(id); Alert.alert('Paid!', 'Bill paid'); }
        catch {
          setBills(prev => prev.map(b => b.id === id ? { ...b, paid: false, paidAt: null } : b));
          Alert.alert('Error', "Couldn't process this payment — try again");
        }
        finally { setSubmittingBills(prev => { const n = { ...prev }; delete n[id]; return n; }); }
      }},
    ]);
  };

  const handleUnpay = (id: string) => {
    Alert.alert('Revert Payment', 'Mark this bill as unpaid?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Revert', style: 'destructive', onPress: async () => {
        setSubmittingBills(prev => ({ ...prev, [id]: 'unpay' }));
        setBills(prev => prev.map(b => b.id === id ? { ...b, paid: false, paidAt: null } : b));
        try { await billApi.unpay(id); }
        catch {
          setBills(prev => prev.map(b => b.id === id ? { ...b, paid: true, paidAt: new Date().toISOString() } : b));
          Alert.alert('Error', "Couldn't revert the payment — try again");
        }
        finally { setSubmittingBills(prev => { const n = { ...prev }; delete n[id]; return n; }); }
      }},
    ]);
  };

  const handleDeleteBill = (bill: any) => {
    const canDelete = user?.role === 'owner' || user?.role === 'coadmin' || bill.createdBy?.id === user?.id;
    if (!canDelete) { Alert.alert('Not allowed', 'Only the creator or owner/coadmin can delete'); return; }
    Alert.alert('Delete Bill', 'Remove this bill permanently?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setSubmittingBills(prev => ({ ...prev, [bill.id]: 'delete' }));
        setBills(prev => prev.filter(b => b.id !== bill.id));
        try { await billApi.delete(bill.id); }
        catch {
          setBills(prev => [...prev, bill]);
          Alert.alert('Error', "Couldn't delete this bill — try again");
        }
        finally { setSubmittingBills(prev => { const n = { ...prev }; delete n[bill.id]; return n; }); }
      }},
    ]);
  };

  const handleSkip = async (bill: any) => {
    setSubmittingBills(prev => ({ ...prev, ['skip']: 'skip' }));
    const prevRecurrence = bill.recurrence;
    setBills(prev => prev.map(b => b.id === bill.id ? { ...b, recurrence: 'one-time' } : b));
    try {
      await billApi.skipOccurrence(bill.id);
      Alert.alert('Skipped', 'This occurrence will be skipped');
    } catch {
      setBills(prev => prev.map(b => b.id === bill.id ? { ...b, recurrence: prevRecurrence } : b));
      Alert.alert('Error', 'Failed to skip. Check your connection.');
    }
    finally { setSubmittingBills(prev => { const n = { ...prev }; delete n['skip']; return n; }); }
  };

  const handleStopRecurrence = async (bill: any) => {
    setSubmittingBills(prev => ({ ...prev, ['stop']: 'stop' }));
    const prevRecurrence = bill.recurrence;
    setBills(prev => prev.map(b => b.id === bill.id ? { ...b, recurrence: 'one-time' } : b));
    try {
      await billApi.stopRecurrence(bill.id);
      Alert.alert('Stopped', 'Future occurrences will not be created');
    } catch {
      setBills(prev => prev.map(b => b.id === bill.id ? { ...b, recurrence: prevRecurrence } : b));
      Alert.alert('Error', 'Failed to stop recurrence. Check your connection.');
    }
    finally { setSubmittingBills(prev => { const n = { ...prev }; delete n['stop']; return n; }); }
  };

  const daysUntilDue = (d: string) => Math.ceil((new Date(d).getTime() - Date.now()) / (1000 * 60 * 60 * 24));

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      {canEditBills(user?.role || '') && (
        <AnimatedPressable onPress={() => navigation.navigate('AddBill')} style={styles.addButton}>
          <Ionicons name="add" size={iconSize.md} color="#fff" />
          <Text style={styles.addButtonText}>Add Bill</Text>
        </AnimatedPressable>
      )}

      <View style={styles.filterRow}>
        <TextInput style={[styles.searchBar, { flex: 1 }]} value={search} onChangeText={setSearch} placeholder="Search bills..." placeholderTextColor={colors.textLight} />
        {(['all', 'unpaid'] as const).map(s => (
          <TouchableOpacity key={s} onPress={() => setFilterStatus(s)} style={[styles.filterChip, filterStatus === s && styles.filterChipActive]}>
            <Text style={[styles.filterChipText, filterStatus === s && styles.filterChipTextActive]}>{s === 'all' ? 'All' : 'Unpaid'}</Text>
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
        {bills.filter(b => b.name?.toLowerCase().includes(search.toLowerCase())).filter(b => filterStatus === 'all' || !b.paid).map((bill: any) => {
          const daysLeft = daysUntilDue(bill.dueDate);
          const isOverdue = daysLeft < 0;
          const isDueSoon = daysLeft >= 0 && daysLeft <= 7;
          const statusColor = bill.paid ? colors.success : isOverdue ? colors.error : isDueSoon ? colors.warning : colors.textSecondary;

          return (
            <View key={bill.id} style={[styles.billCard, { borderLeftColor: bill.paid ? colors.success : isOverdue ? colors.error : isDueSoon ? colors.warning : colors.border }]}>
              {/* Identity Zone */}
              <TouchableOpacity onPress={() => navigation.navigate('BillDetail', { bill })} activeOpacity={0.7}>
              <View style={styles.billHeader}>
                <View style={styles.billInfo}>
                  <Text style={styles.billName}>{bill.name}</Text>
                  <Text style={styles.billCategory}>{bill.category}</Text>
                </View>
                <Text style={[styles.billAmount, { color: bill.paid ? colors.success : colors.text }]}>${bill.amount.toFixed(2)}</Text>
              </View>

              <View style={styles.billMeta}>
                <View style={[styles.statusBadge, { backgroundColor: statusColor + '15' }]}>
                  <Ionicons name={bill.paid ? 'checkmark-circle' : isOverdue ? 'alert-circle' : 'time'} size={iconSize.xs} color={statusColor} />
                  <Text style={[styles.statusText, { color: statusColor }]}>
                    {bill.paid ? 'Paid' : isOverdue ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}
                  </Text>
                </View>
                <Text style={styles.billRecurrence}>
                  {bill.recurrence === 'monthly' ? 'Monthly' : bill.recurrence === 'yearly' ? 'Yearly' : 'One-time'}
                </Text>
              </View>
              {bill.paid && bill.paidAt && (
                <Text style={styles.paidDate}>Paid {new Date(bill.paidAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text>
              )}
              </TouchableOpacity>

              {/* Divider */}
              <View style={styles.cardDivider} />

              {/* Action Zone */}
              <View style={styles.billActions}>
                {!bill.paid && (
                  <LoadingButton onPress={() => handlePay(bill.id)} loading={submittingBills[bill.id] === 'pay'} title="Mark Paid" icon={<Ionicons name="cash" size={iconSize.sm} color="#fff" />} style={styles.payButton} />
                )}
                {bill.paid && (
                  <LoadingButton onPress={() => handleUnpay(bill.id)} loading={submittingBills[bill.id] === 'unpay'} title="Mark Unpaid" variant="outline" icon={<Ionicons name="refresh" size={iconSize.sm} color={colors.warning} />} style={styles.unpayButton} />
                )}
                <TouchableOpacity
                  ref={(el) => {
                    if (el) buttonRefs.current.set(bill.id, el);
                    else buttonRefs.current.delete(bill.id);
                  }}
                  onPress={() => {
                    const ref = buttonRefs.current.get(bill.id);
                    if (ref) {
                      ref.measureInWindow((x: number, y: number, width: number, height: number) => {
                        setKebabRect({ x, y, width, height });
                        setKebabBill(bill);
                      });
                    }
                  }}
                  style={styles.kebabBtn}
                >
                  <Ionicons name="ellipsis-vertical" size={iconSize.sm} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </Animated.View>
      )}

      {!initialLoading && !error && bills.length === 0 && (
        <View style={styles.emptyState}>
          <View style={{ width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}>
            <Ionicons name="receipt" size={iconSize.xl} color={colors.textLight} />
          </View>
          <Text style={styles.emptyText}>No bills to show — add one to keep track of what's due</Text>
        </View>
      )}
      <CardActionsMenu
        visible={!!kebabBill}
        onClose={() => setKebabBill(null)}
        anchorRect={kebabRect}
        actions={(() => {
          const bill = kebabBill;
          if (!bill) return [];
          const actions: any[] = [];
          const canEdit = user?.role === 'owner' || user?.role === 'coadmin' || bill.createdBy?.id === user?.id;
          if (canEdit) {
            actions.push({ label: 'Edit', icon: 'pencil' as const, onPress: () => navigation.navigate('EditBill', { bill }) });
          }
          if (bill.recurrence && bill.recurrence !== 'one-time') {
            actions.push({ label: 'Skip this one', icon: 'arrow-forward' as const, onPress: () => handleSkip(bill) });
            actions.push({ label: 'Stop recurrence', icon: 'close-circle' as const, color: colors.error, onPress: () => handleStopRecurrence(bill) });
          }
          if (canEdit) {
            actions.push({ label: 'Delete', icon: 'trash-outline' as const, color: colors.error, onPress: () => handleDeleteBill(bill) });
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
  billCard: { marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, borderLeftWidth: 4, ...shadows.sm },
  billHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  billInfo: { flex: 1 },
  billName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  billCategory: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 2, textTransform: 'capitalize' },
  billAmount: { fontSize: typography.h3, fontWeight: '700' },
  billMeta: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, gap: spacing.sm },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingHorizontal: spacing.sm, borderRadius: borderRadius.sm, gap: 4 },
  statusText: { fontSize: typography.caption, fontWeight: '600' },
  billRecurrence: { fontSize: typography.caption, color: colors.textLight },
  billActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  payButton: { flex: 1, paddingVertical: spacing.sm, borderRadius: borderRadius.md, backgroundColor: colors.success },
  cardDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  kebabBtn: { padding: spacing.sm, borderRadius: borderRadius.sm, marginLeft: spacing.xs },
  unpayButton: { flex: 1, paddingVertical: spacing.sm, borderRadius: borderRadius.md },
  paidDate: { fontSize: typography.caption, color: colors.success, fontWeight: '500', marginTop: spacing.xs },
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl * 2, gap: spacing.sm },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  filterRow: { flexDirection: 'row', marginHorizontal: spacing.md, marginBottom: spacing.sm, gap: spacing.xs, alignItems: 'center' },
  searchBar: { flex: 1, padding: spacing.sm, paddingLeft: spacing.md, borderRadius: borderRadius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, fontSize: typography.body, color: colors.text },
  filterChip: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm + 2, borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  filterChipActive: { borderColor: colors.primary, backgroundColor: colors.chipSelectedBg },
  filterChipText: { fontSize: typography.caption, fontWeight: '500', color: colors.textSecondary },
  filterChipTextActive: { color: colors.primary, fontWeight: '600' },
});
