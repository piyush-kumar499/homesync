import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet, Switch, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, borderRadius, iconSize } from '../theme';
import { notificationApi } from '../services/api';

const NOTIF_CATEGORIES = [
  { key: 'billReminders', label: 'Bill Reminders', icon: 'receipt' as const },
  { key: 'taskReminders', label: 'Task Reminders', icon: 'checkmark-circle' as const },
  { key: 'medicineReminders', label: 'Medicine Reminders', icon: 'medkit' as const },
  { key: 'announcements', label: 'Announcements', icon: 'megaphone' as const },
  { key: 'calendarEvents', label: 'Calendar Events', icon: 'calendar' as const },
];

export default function NotificationPreferencesScreen() {
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [quietEnabled, setQuietEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await notificationApi.getPreferences();
        const p = res.data;
        setPrefs({
          billReminders: p.billReminders,
          taskReminders: p.taskReminders,
          medicineReminders: p.medicineReminders,
          announcements: p.announcements,
          calendarEvents: p.calendarEvents,
        });
        setQuietEnabled(p.quietHoursEnabled);
        setQuietStart(p.quietHoursStart || '22:00');
        setQuietEnd(p.quietHoursEnd || '07:00');
      } catch { setPrefs(Object.fromEntries(NOTIF_CATEGORIES.map(c => [c.key, true]))); }
      finally { setLoading(false); }
    })();
  }, []);

  const toggle = async (key: string) => {
    const newPrefs = { ...prefs, [key]: !prefs[key] };
    setPrefs(newPrefs);
    setSaving(true);
    try {
      await notificationApi.updatePreferences(newPrefs);
    } catch { Alert.alert('Error', "Couldn't save this preference — try again"); }
    finally { setSaving(false); }
  };

  const toggleQuietHours = async (val: boolean) => {
    setQuietEnabled(val);
    setSaving(true);
    try {
      await notificationApi.updatePreferences({ quietHoursEnabled: val, quietHoursStart: quietStart, quietHoursEnd: quietEnd });
    } catch { Alert.alert('Error', "Couldn't save quiet hours — try again"); }
    finally { setSaving(false); }
  };

  const updateQuietTime = async (field: string, value: string) => {
    if (field === 'start') setQuietStart(value);
    else setQuietEnd(value);
    setSaving(true);
    try {
      await notificationApi.updatePreferences({ quietHoursEnabled: quietEnabled, quietHoursStart: field === 'start' ? value : quietStart, quietHoursEnd: field === 'end' ? value : quietEnd });
    } catch { Alert.alert('Error', "Couldn't save quiet hours — try again"); }
    finally { setSaving(false); }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.card}>
        <Text style={styles.title}>Notification Preferences</Text>
        {saving && <Text style={styles.savingText}>Saving…</Text>}
        {NOTIF_CATEGORIES.map(cat => (
          <View key={cat.key} style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name={cat.icon} size={iconSize.md} color={colors.primary} />
              <Text style={styles.rowLabel}>{cat.label}</Text>
            </View>
            <Switch value={prefs[cat.key]} onValueChange={() => toggle(cat.key)} trackColor={{ false: colors.border, true: colors.primary + '50' }} thumbColor={prefs[cat.key] ? colors.primary : '#f4f3f4'} />
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Quiet Hours</Text>
        <Text style={styles.subtitle}>Non-urgent notifications will be silenced. Medicine reminders for elders are always sent.</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Enable Quiet Hours</Text>
          <Switch value={quietEnabled} onValueChange={toggleQuietHours} trackColor={{ false: colors.border, true: colors.primary + '50' }} thumbColor={quietEnabled ? colors.primary : '#f4f3f4'} />
        </View>
        {quietEnabled && (
          <>
            <View style={styles.quietRow}>
              <View style={styles.quietField}>
                <Text style={styles.quietLabel}>Start Time</Text>
                <TextInput style={styles.timeInput} value={quietStart} onChangeText={(v) => updateQuietTime('start', v)} placeholder="22:00" placeholderTextColor={colors.textLight} maxLength={5} />
              </View>
              <View style={styles.quietField}>
                <Text style={styles.quietLabel}>End Time</Text>
                <TextInput style={styles.timeInput} value={quietEnd} onChangeText={(v) => updateQuietTime('end', v)} placeholder="07:00" placeholderTextColor={colors.textLight} maxLength={5} />
              </View>
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  card: { margin: spacing.md, padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl },
  title: { fontSize: typography.h3, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  subtitle: { fontSize: typography.small, color: colors.textSecondary, marginBottom: spacing.md },
  savingText: { fontSize: typography.caption, color: colors.primary, marginBottom: spacing.sm, textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowLabel: { fontSize: typography.body, color: colors.text, fontWeight: '500' },
  quietRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  quietField: { flex: 1 },
  quietLabel: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs },
  timeInput: { borderRadius: borderRadius.md, padding: spacing.sm, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, color: colors.text, textAlign: 'center' },
});
