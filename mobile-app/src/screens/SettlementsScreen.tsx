import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { expenseApi, authApi } from '../services/api';
import { useAuthStore } from '../store/authStore';

export default function SettlementsScreen() {
  const [data, setData] = useState<{ balances: Record<string, number>; transactions: any[] }>({ balances: {}, transactions: [] });
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuthStore();
  const fadeAnim = useState(new Animated.Value(0))[0];

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [setRes, memRes] = await Promise.all([
        expenseApi.getSettlements(),
        authApi.getMembers(),
      ]);
      setData(setRes.data);
      setMembers(memRes.data);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, []);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} tintColor={colors.primary} />}>
      {/* Balances */}
      <Text style={styles.sectionTitle}>Balances</Text>
      <Animated.View style={[styles.card, { opacity: fadeAnim }]}>
        {Object.entries(data.balances).length === 0 && <Text style={styles.emptyText}>Loading...</Text>}
          {Object.entries(data.balances).map(([id, bal]) => {
          const member = members.find((m: any) => m.id === id);
          const isPositive = bal >= 0;
          return (
            <View key={id} style={[styles.balanceRow, { borderLeftWidth: 3, borderLeftColor: isPositive ? colors.success : colors.error, paddingLeft: spacing.sm }]}>
              <View style={styles.memberInfo}>
                <View style={[styles.balanceAvatar, { backgroundColor: isPositive ? colors.successLight : colors.dangerLight }]}>
                  <Text style={styles.avatarLetter}>{(member?.name || '?')[0]}</Text>
                </View>
                <Text style={styles.memberName}>{member?.name || 'Unknown'}</Text>
              </View>
              <Text style={[styles.balanceAmount, { color: isPositive ? colors.success : colors.error }]}>
                {isPositive ? '+' : '-'}${Math.abs(bal).toFixed(2)}
              </Text>
            </View>
          );
        })}
      </Animated.View>

      {/* Section break */}
      <View style={styles.sectionBreak} />

      {/* Transactions */}
      <Text style={styles.sectionTitle}>Settlements</Text>
      <Animated.View style={[styles.settlementCard, { opacity: fadeAnim }]}>
        {data.transactions.map((trx: any, i: number) => (
          <View key={i} style={styles.txRow}>
            <View style={styles.txPayer}>
              <Text style={styles.txName}>{trx.fromName}</Text>
            </View>
            <View style={styles.txArrowCol}>
              <Ionicons name="arrow-forward" size={iconSize.sm} color={colors.primary} />
            </View>
            <View style={styles.txPayee}>
              <Text style={styles.txName}>{trx.toName}</Text>
            </View>
            <View style={styles.txAmountCol}>
              <Text style={styles.txAmount}>${trx.amount.toFixed(2)}</Text>
            </View>
          </View>
        ))}
        {data.transactions.length === 0 && (
          <View style={styles.allSettled}>
            <View style={{ width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.successLight, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="happy" size={iconSize.xl} color={colors.success} />
            </View>
            <Text style={styles.allSettledText}>All settled up — nothing owed!</Text>
          </View>
        )}
      </Animated.View>

      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  sectionTitle: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: spacing.md, marginBottom: spacing.sm, marginTop: spacing.md },
  card: { marginHorizontal: spacing.md, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, ...shadows.sm },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  memberInfo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  balanceAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: typography.small, fontWeight: '700', color: colors.text },
  memberName: { fontSize: typography.body, fontWeight: '500', color: colors.text },
  balanceAmount: { fontSize: typography.h3, fontWeight: '700' },
  sectionBreak: { height: spacing.lg },
  settlementCard: { marginHorizontal: spacing.md, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.lg, borderLeftWidth: 3, borderLeftColor: colors.primary, ...shadows.sm },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  txPayer: { flex: 1, alignItems: 'flex-end', paddingRight: spacing.sm },
  txArrowCol: { width: 28, alignItems: 'center' },
  txPayee: { flex: 1, paddingLeft: spacing.sm },
  txName: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  txAmountCol: { minWidth: 80, alignItems: 'flex-end' },
  txAmount: { fontSize: typography.body, fontWeight: '700', color: colors.text },
  allSettled: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  allSettledText: { fontSize: typography.body, color: colors.success, fontWeight: '600' },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
});
