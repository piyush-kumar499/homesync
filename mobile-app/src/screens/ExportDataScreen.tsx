import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi, expenseApi, billApi, taskApi, medicineApi, announcementApi, calendarApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import LoadingButton from '../components/LoadingButton';
import { documentDirectory, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export default function ExportDataScreen({ navigation }: any) {
  const { user } = useAuthStore();
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (!user?.household?.name) { Alert.alert('Error', 'Nothing to export — no household data found'); return; }
    setExporting(true);
    try {
      const [members, expenses, bills, tasks, medicines, announcements, events] = await Promise.all([
        authApi.getMembers().then(r => r.data),
        expenseApi.getAll().then(r => r.data),
        billApi.getAll().then(r => r.data),
        taskApi.getAll().then(r => r.data),
        medicineApi.getAll().then(r => r.data),
        announcementApi.getAll().then(r => r.data),
        calendarApi.getAll().then(r => r.data),
      ]);

      const exportData = {
        exportedAt: new Date().toISOString(),
        household: { name: user.household.name, id: user.householdId },
        members,
        expenses,
        bills,
        tasks,
        medicines,
        announcements,
        calendar: events,
      };

      const json = JSON.stringify(exportData, null, 2);
      const householdName = user.household.name.replace(/\s+/g, '_');
      const dateStr = new Date().toISOString().split('T')[0];
      const filename = `HomeSync_${householdName}_${dateStr}.json`;
      const filePath = `${documentDirectory}${filename}`;
      await writeAsStringAsync(filePath, json);

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(filePath, { mimeType: 'application/json', dialogTitle: 'Export Household Data' });
      } else {
        Alert.alert('Exported', `Data saved to ${filePath}`);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || "Couldn't export your data — try again");
    } finally { setExporting(false); }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconRow}>
          <Ionicons name="cloud-download" size={48} color={colors.primary} />
        </View>
        <Text style={styles.title}>Export Household Data</Text>
        <Text style={styles.subtitle}>
          Export all your household data as a single JSON file. Includes members, expenses, bills, tasks, medicines, announcements, and calendar events.
        </Text>
        <LoadingButton onPress={handleExport} loading={exporting} title="Export Data" icon={<Ionicons name="download" size={iconSize.md} color="#fff" />} style={styles.exportButton} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'center' },
  card: { margin: spacing.md, padding: spacing.xl, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, alignItems: 'center', ...shadows.lg },
  iconRow: { marginBottom: spacing.md },
  title: { fontSize: typography.h2, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: spacing.sm },
  subtitle: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.xl, lineHeight: 22 },
  exportButton: { flexDirection: 'row', backgroundColor: colors.primary, paddingVertical: spacing.md, paddingHorizontal: spacing.xl, borderRadius: borderRadius.md, alignItems: 'center', gap: spacing.sm, ...shadows.sm },
  exportButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
});
