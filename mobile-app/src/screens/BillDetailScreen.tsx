import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { billApi } from '../services/api';
import ZoomableImage from '../components/ZoomableImage';
import SkeletonDetailScreen from '../components/skeletons/SkeletonDetailScreen';
import SkeletonImage from '../components/skeletons/SkeletonImage';

export default function BillDetailScreen({ route, navigation }: any) {
  const billParam = route.params?.bill || route.params;
  const [bill, setBill] = useState<any>(billParam);
  const [loading, setLoading] = useState(true);
  const [imageLoading, setImageLoading] = useState(true);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);

  const loadFreshData = useCallback(() => {
    if (bill?.id) {
      setLoading(true);
      billApi.getById(bill.id).then(res => setBill(res.data)).catch(() => {}).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [bill?.id]);

  useEffect(() => { loadFreshData(); const u = navigation.addListener('focus', loadFreshData); return u; }, [loadFreshData]);

  const daysUntilDue = (d: string) => Math.ceil((new Date(d).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const daysLeft = daysUntilDue(bill.dueDate);
  const isOverdue = daysLeft < 0;
  const isDueSoon = daysLeft >= 0 && daysLeft <= 7;
  const statusColor = bill.paid ? colors.success : isOverdue ? colors.error : isDueSoon ? colors.warning : colors.textSecondary;
  const statusText = bill.paid ? 'Paid' : isOverdue ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`;

  if (loading) {
    return (
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <SkeletonDetailScreen hasImage />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.amountCard}>
        <Text style={styles.amountLabel}>Amount Due</Text>
        <Text style={styles.amount}>${bill.amount?.toFixed(2)}</Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
          <Ionicons name={bill.paid ? 'checkmark-circle' : isOverdue ? 'alert-circle' : 'time'} size={iconSize.sm} color={statusColor} />
          <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
        </View>
      </View>

      <View style={styles.detailCard}>
        <Text style={styles.groupTitle}>Basic Info</Text>
        <DetailRow icon="receipt" label="Name" value={bill.name} />
        {bill.description ? <DetailRow icon="document-text" label="Description" value={bill.description} /> : null}
        <DetailRow icon="pricetag" label="Category" value={bill.category} />

        <View style={styles.groupDivider} />

        <Text style={styles.groupTitle}>Schedule</Text>
        <DetailRow icon="calendar" label="Due Date" value={bill.dueDate ? new Date(bill.dueDate).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }) : '-'} />
        <DetailRow icon="repeat" label="Recurrence" value={bill.recurrence === 'one-time' ? 'One-time' : bill.recurrence} />

        <View style={styles.groupDivider} />

        <Text style={styles.groupTitle}>Audit</Text>
        <DetailRow icon="person" label="Created By" value={bill.createdBy?.name || 'Unknown'} />
        {bill.paidBy?.name && <DetailRow icon="cash" label="Paid By" value={bill.paidBy.name} />}
        {bill.paidAt && <DetailRow icon="time" label="Paid At" value={new Date(bill.paidAt).toLocaleString()} />}

        {bill.photoUrl && (
          <View style={styles.groupDivider} />
        )}
        {bill.photoUrl && (
          <View>
            <Text style={styles.groupTitle}>Photo</Text>
            <TouchableOpacity onPress={() => setFullscreenImage(bill.photoUrl)} activeOpacity={0.8}>
              <View style={styles.photoWrapper}>
                {imageLoading && <SkeletonImage width="100%" height={200} borderRadius={borderRadius.md} />}
                <Image
                  source={{ uri: bill.photoUrl }}
                  style={[styles.photoPreview, imageLoading && styles.photoHidden]}
                  resizeMode="cover"
                  onLoad={() => setImageLoading(false)}
                />
              </View>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <Modal visible={!!fullscreenImage} transparent animationType="fade" onRequestClose={() => setFullscreenImage(null)}>
        <View style={styles.fullscreenOverlay}>
          {fullscreenImage && <ZoomableImage uri={fullscreenImage} onClose={() => setFullscreenImage(null)} />}
        </View>
      </Modal>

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
  amountCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.headerBackground, borderRadius: borderRadius.xl, alignItems: 'center', ...shadows.lg },
  amountLabel: { fontSize: typography.small, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.5 },
  amount: { fontSize: 34, fontWeight: '800', color: '#fff', marginVertical: spacing.xs },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.xl, gap: spacing.xs },
  statusText: { fontSize: typography.h3, fontWeight: '700' },
  detailCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, ...shadows.md },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  detailRowContent: { flex: 1 },
  detailLabel: { fontSize: typography.caption, color: colors.textSecondary, fontWeight: '500' },
  detailValue: { fontSize: typography.body, color: colors.text, fontWeight: '500', marginTop: 2 },
  groupTitle: { fontSize: typography.small, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  groupDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  photoSection: { marginTop: spacing.sm },
  photoWrapper: { width: '100%', height: 200, marginTop: spacing.sm, borderRadius: borderRadius.md, overflow: 'hidden' },
  photoPreview: { width: '100%', height: 200, borderRadius: borderRadius.md, backgroundColor: colors.border },
  photoHidden: { position: 'absolute', opacity: 0 },
  fullscreenOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
});
