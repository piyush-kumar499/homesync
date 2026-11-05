import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Image, TouchableOpacity, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { expenseApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { RouteProp } from '@react-navigation/native';
import LoadingButton from '../components/LoadingButton';
import ZoomableImage from '../components/ZoomableImage';
import SkeletonDetailScreen from '../components/skeletons/SkeletonDetailScreen';
import SkeletonImage from '../components/skeletons/SkeletonImage';

type Props = { route: RouteProp<{ params: { expense: any } }> };

export default function ExpenseDetailScreen({ route, navigation }: Props & { navigation: any }) {
  const expenseParam = route.params?.expense || route.params;
  const [expense, setExpense] = useState<any>(expenseParam);
  const [loading, setLoading] = useState(true);
  const [imageLoading, setImageLoading] = useState(true);
  const [settling, setSettling] = useState(false);
  const { user } = useAuthStore();
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);

  const loadFreshData = useCallback(() => {
    if (expense?.id) {
      setLoading(true);
      expenseApi.getById(expense.id).then(res => setExpense(res.data)).catch(() => {}).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [expense?.id]);

  useEffect(() => { loadFreshData(); const u = navigation.addListener('focus', loadFreshData); return u; }, [loadFreshData]);

  const handleSettle = async () => {
    if (settling) return;
    setSettling(true);
    try {
      await expenseApi.settle(expense.id);
      Alert.alert('Settled', 'Expense settled');
      navigation.goBack();
    } catch { Alert.alert('Error', "Couldn't settle this expense — try again"); }
    finally { setSettling(false); }
  };

  if (loading) {
    return (
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <SkeletonDetailScreen hasImage />
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Amount Header */}
      <View style={styles.amountCard}>
        <Text style={styles.amountLabel}>Total Amount</Text>
        <Text style={styles.amount}>${expense.amount?.toFixed(2)}</Text>
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryText}>{expense.category?.toUpperCase()} • {expense.splitType}</Text>
        </View>
      </View>

      {/* Details */}
      <View style={styles.detailCard}>
        <Text style={styles.groupTitle}>Details</Text>
        <DetailRow icon="document-text" label="Description" value={expense.description || 'No description'} />

        <View style={styles.groupDivider} />

        <Text style={styles.groupTitle}>Payer & Date</Text>
        <DetailRow icon="person" label="Paid By" value={expense.paidBy?.name || 'Unknown'} />
        <DetailRow icon="calendar" label="Date" value={new Date(expense.date).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })} />

        <View style={styles.groupDivider} />

        <Text style={styles.groupTitle}>Status</Text>
        <DetailRow icon="repeat" label="Recurrence" value={expense.recurrence && expense.recurrence !== 'none' ? expense.recurrence : 'One-time'} />
        <DetailRow icon="flag" label="Settled" value={expense.settled ? 'Yes' : 'No'} />

        {expense.photoUrl && (
          <View style={styles.groupDivider} />
        )}
        {expense.photoUrl && (
          <View style={styles.photoSection}>
            <Text style={styles.groupTitle}>Photo</Text>
            <TouchableOpacity onPress={() => setFullscreenImage(expense.photoUrl)} activeOpacity={0.8}>
              <View style={styles.photoWrapper}>
                {imageLoading && <SkeletonImage width="100%" height={200} borderRadius={borderRadius.md} />}
                <Image
                  source={{ uri: expense.photoUrl }}
                  style={[styles.photoPreview, imageLoading && styles.photoHidden]}
                  resizeMode="cover"
                  onLoad={() => setImageLoading(false)}
                />
              </View>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.groupDivider} />
        <Text style={styles.groupTitle}>Shares</Text>
        {expense.shares?.map((s: any) => (
          <View key={s.id} style={styles.shareRow}>
            <Text style={styles.shareName}>{s.user?.name || 'Unknown'}</Text>
            <Text style={styles.shareAmount}>${s.amount?.toFixed(2)}</Text>
          </View>
        ))}
      </View>

      <View style={{ height: spacing.md }} />

      <Modal visible={!!fullscreenImage} transparent animationType="fade" onRequestClose={() => setFullscreenImage(null)}>
        <View style={styles.fullscreenOverlay}>
          {fullscreenImage && <ZoomableImage uri={fullscreenImage} onClose={() => setFullscreenImage(null)} />}
        </View>
      </Modal>
    </ScrollView>

      {/* Sticky Actions */}
      <View style={styles.footer}>
        {(user?.role === 'owner' || user?.role === 'coadmin' || expense.paidBy?.id === user?.id) && (
          <LoadingButton onPress={() => navigation.navigate('EditExpense', { expense })} title="Edit" icon={<Ionicons name="pencil" size={iconSize.md} color="#fff" />} style={styles.editButton} />
        )}
        {!expense.settled ? (
          <LoadingButton onPress={handleSettle} loading={settling} title="Mark as Settled" icon={<Ionicons name="checkmark-circle" size={iconSize.md} color="#fff" />} style={styles.settleButton} />
        ) : (
          <View style={styles.settledBadge}>
            <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.success} />
            <Text style={styles.settledText}>Settled</Text>
          </View>
        )}
      </View>
    </View>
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
  amountCard: { margin: spacing.md, padding: spacing.xl, backgroundColor: colors.headerBackground, borderRadius: borderRadius.xl, alignItems: 'center', ...shadows.lg },
  amountLabel: { fontSize: typography.small, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.5 },
  amount: { fontSize: 40, fontWeight: '800', color: '#fff', marginVertical: spacing.xs },
  categoryBadge: { paddingVertical: 4, paddingHorizontal: spacing.md, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: borderRadius.xl },
  categoryText: { fontSize: typography.caption, color: '#fff', fontWeight: '600', letterSpacing: 0.5 },
  detailCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, ...shadows.md },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  detailRowContent: { flex: 1 },
  detailLabel: { fontSize: typography.caption, color: colors.textSecondary, fontWeight: '500' },
  detailValue: { fontSize: typography.body, color: colors.text, fontWeight: '500', marginTop: 2 },
  shareRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  shareName: { fontSize: typography.body, color: colors.text },
  shareAmount: { fontSize: typography.body, fontWeight: '700', color: colors.text },
  groupTitle: { fontSize: typography.small, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  groupDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  photoSection: { marginTop: spacing.xs },
  photoWrapper: { width: '100%', height: 200, marginTop: spacing.sm, borderRadius: borderRadius.md, overflow: 'hidden' },
  photoPreview: { width: '100%', height: 200, borderRadius: borderRadius.md, backgroundColor: colors.border },
  photoHidden: { position: 'absolute', opacity: 0 },
  editButton: { flex: 1 },
  settleButton: { flex: 1 },
  settledBadge: { flex: 1, flexDirection: 'row', padding: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.successLight, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.success },
  settledText: { color: colors.success, fontWeight: '600', fontSize: typography.body },
  footer: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, paddingTop: 0, backgroundColor: colors.background },
  fullscreenOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
});
