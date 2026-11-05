import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { medicineApi } from '../services/api';
import ZoomableImage from '../components/ZoomableImage';
import SkeletonDetailScreen from '../components/skeletons/SkeletonDetailScreen';
import SkeletonImage from '../components/skeletons/SkeletonImage';

export default function MedicineDetailScreen({ route, navigation }: any) {
  const medParam = route.params?.medicine || route.params;
  const [medicine, setMedicine] = useState<any>(medParam);
  const [loading, setLoading] = useState(true);
  const [imageLoading, setImageLoading] = useState(true);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);

  const loadFreshData = useCallback(() => {
    if (medicine?.id) {
      setLoading(true);
      medicineApi.getById(medicine.id).then(res => setMedicine(res.data)).catch(() => {}).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [medicine?.id]);

  useEffect(() => { loadFreshData(); const u = navigation.addListener('focus', loadFreshData); return u; }, [loadFreshData]);

  const times: string[] = (() => {
    if (!medicine) return [];
    if (Array.isArray(medicine.scheduledTimes)) return medicine.scheduledTimes;
    try { return JSON.parse(medicine.scheduledTimes); } catch { return []; }
  })();

  const todayLogs = (medicine?.logs || []).filter((l: any) =>
    new Date(l.takenAt).toDateString() === new Date().toDateString()
  );
  const takenToday = todayLogs.length;
  const totalToday = medicine?.timesPerDay || 0;

  if (loading) {
    return (
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <SkeletonDetailScreen hasImage />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.headerCard}>
        <View style={styles.iconCircle}>
          <Ionicons name="medkit" size={iconSize.lg} color={colors.primary} />
        </View>
        <Text style={styles.medName}>{medicine.name}</Text>
        <Text style={styles.medDosage}>{medicine.dosage}</Text>
        <View style={styles.progressRow}>
          <Text style={styles.progressText}>{takenToday}/{totalToday} doses taken today</Text>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(takenToday / Math.max(totalToday, 1)) * 100}%` }]} />
          </View>
        </View>
      </View>

      <View style={styles.detailCard}>
        <Text style={styles.groupTitle}>Patient Info</Text>
        <DetailRow icon="person" label="Patient" value={medicine.patient?.name || 'Unknown'} />

        <View style={styles.groupDivider} />

        <Text style={styles.groupTitle}>Schedule</Text>
        <DetailRow icon="calendar" label="Times Per Day" value={`${medicine.timesPerDay}x`} />
        <DetailRow icon="time" label="Scheduled Times" value={times.join(', ')} />

        <View style={styles.groupDivider} />

        <Text style={styles.groupTitle}>Status</Text>
        <DetailRow icon="flag" label="Status" value={medicine.active ? 'Active' : 'Inactive'} />
        <DetailRow icon="person" label="Created By" value={medicine.createdBy?.name || 'Unknown'} />

        <View style={styles.groupDivider} />

        {medicine.photoUrl && (
          <View>
            <Text style={styles.groupTitle}>Photo</Text>
            <TouchableOpacity onPress={() => setFullscreenImage(medicine.photoUrl)} activeOpacity={0.8}>
              <View style={styles.photoWrapper}>
                {imageLoading && <SkeletonImage width="100%" height={200} borderRadius={borderRadius.md} />}
                <Image
                  source={{ uri: medicine.photoUrl }}
                  style={[styles.photoPreview, imageLoading && styles.photoHidden] as any}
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

      {medicine.logs?.length > 0 && (
        <View style={styles.detailCard}>
          <Text style={styles.groupTitle}>Dose Log</Text>
          {medicine.logs.slice(0, 20).map((l: any) => (
            <View key={l.id} style={styles.logRow}>
              <Ionicons name={l.missed ? 'close-circle' : 'checkmark-circle'} size={iconSize.xs} color={l.missed ? colors.error : colors.success} />
              <Text style={styles.logText}>
                {l.missed ? 'Missed' : 'Taken'} — {l.scheduledTime} — {new Date(l.takenAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                {!l.missed && ` at ${new Date(l.takenAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`}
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
  iconCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  medName: { fontSize: typography.h2, fontWeight: '700', color: colors.text },
  medDosage: { fontSize: typography.body, color: colors.textSecondary, marginTop: spacing.xs },
  progressRow: { width: '100%', marginTop: spacing.sm },
  progressText: { fontSize: typography.small, color: colors.textSecondary, fontWeight: '500', marginBottom: spacing.xs },
  progressBar: { height: 8, backgroundColor: colors.border, borderRadius: borderRadius.sm, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.success, borderRadius: borderRadius.sm },
  detailCard: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, ...shadows.md },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  detailRowContent: { flex: 1 },
  detailLabel: { fontSize: typography.caption, color: colors.textSecondary, fontWeight: '500' },
  detailValue: { fontSize: typography.body, color: colors.text, fontWeight: '500', marginTop: 2 },
  groupTitle: { fontSize: typography.small, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  groupDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  photoWrapper: { width: '100%', height: 200, marginTop: spacing.sm, borderRadius: borderRadius.md, overflow: 'hidden' },
  photoPreview: { width: '100%', height: 200, borderRadius: borderRadius.md, backgroundColor: colors.border },
  photoHidden: { position: 'absolute', opacity: 0 },
  fullscreenOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  logText: { fontSize: typography.small, color: colors.textSecondary, flex: 1 },
});
