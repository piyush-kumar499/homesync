import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, TextInput, Animated, KeyboardAvoidingView, Platform, Modal, RefreshControl } from 'react-native';
import { Calendar } from 'react-native-calendars';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { calendarApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { canAddCalendarEvents } from '../services/permissions';
import LoadingButton from '../components/LoadingButton';
import TimePickerField from '../components/TimePickerField';
import SkeletonCalendar from '../components/skeletons/SkeletonCalendar';

export default function CalendarScreen() {
  const [events, setEvents] = useState<any[]>([]);
  const [billEvents, setBillEvents] = useState<any[]>([]);
  const [taskEvents, setTaskEvents] = useState<any[]>([]);
  const [medEvents, setMedEvents] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventTime, setNewEventTime] = useState(new Date());
  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [search, setSearch] = useState('');
  const { user } = useAuthStore();
  const fadeAnim = useState(new Animated.Value(0))[0];

  useEffect(() => {
    if (initialLoading) {
      const timer = setTimeout(() => setShowSlowHint(true), 8000);
      return () => clearTimeout(timer);
    }
    setShowSlowHint(false);
  }, [initialLoading]);

  const fetchEvents = useCallback(async (month?: number, year?: number) => {
    setError(null);
    try {
      const res = await calendarApi.getAll(month, year);
      setEvents(res.data.events || []);
      setBillEvents(res.data.billEvents || []);
      setTaskEvents(res.data.taskEvents || []);
      setMedEvents(res.data.medEvents || []);
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } catch {
      setError('Failed to load events. Pull down to retry.');
    }
  }, []);

  useEffect(() => {
    (async () => {
      const now = new Date();
      await fetchEvents(now.getMonth() + 1, now.getFullYear());
      setInitialLoading(false);
    })();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const now = new Date();
    await fetchEvents(now.getMonth() + 1, now.getFullYear());
    setRefreshing(false);
  }, [fetchEvents]);

  const allEvents = [...events, ...billEvents, ...taskEvents, ...medEvents];

  const markedDates: Record<string, any> = {};
  allEvents.forEach((e: any, index: number) => {
    const dateStr = new Date(e.date).toISOString().split('T')[0];
    if (!markedDates[dateStr]) markedDates[dateStr] = { dots: [], marked: true };
    if (!markedDates[dateStr].dots) markedDates[dateStr].dots = [];
    markedDates[dateStr].dots.push({ key: e.id || `${e.type || 'manual'}-${index}`, color: e.color || colors.primary });
  });

  const selectedEvents = allEvents.filter((e: any) => new Date(e.date).toISOString().split('T')[0] === selectedDate);
  const manualEvents = selectedEvents.filter((e: any) => e.type === 'manual');
  const billEventsSelected = selectedEvents.filter((e: any) => e.type === 'bill');
  const taskEventsSelected = selectedEvents.filter((e: any) => e.type === 'task');
  const medEventsSelected = selectedEvents.filter((e: any) => e.type === 'medicine');

  const handleDeleteEvent = (id: string) => {
    Alert.alert('Delete Event', 'Remove this event?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setEvents(prev => prev.filter(e => e.id !== id));
        try { await calendarApi.delete(id); }
        catch {
          setEvents(prev => [...prev, { id } as any]);
          Alert.alert('Error', "Couldn't delete this event — try again");
        }
      }},
    ]);
  };

  const [savingEvent, setSavingEvent] = useState(false);

  const handleAddEvent = async () => {
    if (!newEventTitle || !selectedDate) { Alert.alert('Error', 'Enter title and select a date'); return; }
    setSavingEvent(true);
    try {
      const dateTime = new Date(selectedDate);
      dateTime.setHours(newEventTime.getHours(), newEventTime.getMinutes());
      await calendarApi.create({ title: newEventTitle, date: dateTime.toISOString(), type: 'manual' });
      setNewEventTitle('');
      setNewEventTime(new Date());
      setShowAddEventModal(false);
      const now = new Date();
      await fetchEvents(now.getMonth() + 1, now.getFullYear());
    } catch { Alert.alert('Error', "Couldn't add this event — check your connection and try again"); }
    finally { setSavingEvent(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      {initialLoading ? (
        <View>
          <SkeletonCalendar />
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
      <>
      <View style={styles.calendarWrapper}>
        <Calendar
          onDayPress={(day: any) => setSelectedDate(day.dateString)}
          onMonthChange={(m: any) => fetchEvents(m.month, m.year)}
          markedDates={{ ...markedDates, [selectedDate]: { ...(markedDates[selectedDate] || {}), selected: true, selectedColor: colors.primary } }}
          markingType="multi-dot"
          theme={{
            todayTextColor: colors.primary,
            selectedDayBackgroundColor: colors.primary,
            todayBackgroundColor: colors.primary + '15',
            textMonthFontSize: 16,
            textDayFontSize: 14,
            textDayHeaderFontSize: 12,
            arrowColor: colors.primary,
            monthTextColor: colors.text,
            textMonthFontWeight: '700',
            textSectionTitleColor: colors.textSecondary,
            todayButtonFontWeight: '600',
          }}
          style={styles.calendar}
        />
      </View>

      {selectedDate && canAddCalendarEvents(user?.role || '') && (
        <TouchableOpacity onPress={() => setShowAddEventModal(true)} style={styles.addEventButton}>
          <Ionicons name="add" size={iconSize.sm} color="#fff" />
          <Text style={styles.addEventButtonText}>Add Event</Text>
        </TouchableOpacity>
      )}

      {selectedDate ? (
        <Animated.View style={[styles.eventsPanel, { opacity: fadeAnim }]}>
          <View style={styles.eventsHeader}>
            <Text style={styles.sectionTitle}>Events</Text>
            <Text style={styles.dateLabel}>{new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
          </View>

          {selectedEvents.length > 0 && <TextInput style={styles.searchBar} value={search} onChangeText={setSearch} placeholder="Search events..." placeholderTextColor={colors.textLight} />}
          {manualEvents.filter(e => e.title?.toLowerCase().includes(search.toLowerCase())).map((e: any) => {
            const canDeleteEvent = user?.role === 'owner' || user?.role === 'coadmin' || e.createdBy?.id === user?.id;
            return (
            <View key={e.id} style={[styles.eventCard, { borderLeftColor: colors.primary }]}>
              <Ionicons name="calendar" size={iconSize.sm} color={colors.primary} />
              <View style={styles.eventInfo}>
                <Text style={styles.eventTitle}>{e.title}</Text>
                {e.description && <Text style={styles.eventDesc}>{e.description}</Text>}
              </View>
              <View style={styles.eventRight}>
                <Text style={styles.eventTime}>{new Date(e.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                {canDeleteEvent && (
                  <TouchableOpacity onPress={() => handleDeleteEvent(e.id)} style={styles.eventDeleteBtn}>
                    <Ionicons name="trash-outline" size={iconSize.sm} color={colors.error} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
            );
          })}

          {billEventsSelected.map((e: any) => (
            <View key={e.id} style={[styles.eventCard, { borderLeftColor: colors.error, backgroundColor: colors.dangerLight }]}>
              <Ionicons name="receipt" size={iconSize.sm} color={colors.error} />
              <View style={styles.eventInfo}>
                <Text style={styles.eventTitle}>{e.title}</Text>
                {e.data?.amount && <Text style={styles.eventDesc}>${e.data.amount.toFixed(2)} {e.data.paid ? '(Paid)' : '(Due)'}</Text>}
              </View>
            </View>
          ))}

          {taskEventsSelected.map((e: any) => (
            <View key={e.id} style={[styles.eventCard, { borderLeftColor: colors.success, backgroundColor: colors.successLight }]}>
              <Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.success} />
              <View style={styles.eventInfo}>
                <Text style={styles.eventTitle}>{e.title}</Text>
                <Text style={styles.eventDesc}>{e.data?.completed ? 'Completed ✓' : 'Pending'}</Text>
              </View>
            </View>
          ))}

          {medEventsSelected.map((e: any) => (
            <View key={e.id} style={[styles.eventCard, { borderLeftColor: '#9B59B6', backgroundColor: '#F3E5F5' }]}>
              <Ionicons name="medkit" size={iconSize.sm} color="#9B59B6" />
              <View style={styles.eventInfo}>
                <Text style={styles.eventTitle}>{e.title}</Text>
                <Text style={styles.eventDesc}>Medicine reminder</Text>
              </View>
              <Text style={styles.eventTime}>{new Date(e.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </View>
          ))}

          {selectedEvents.length === 0 && (
            <View style={styles.emptyState}>
              <View style={{ width: 56, height: 56, borderRadius: borderRadius.lg, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}>
                <Ionicons name="calendar" size={iconSize.md} color={colors.textLight} />
              </View>
              <Text style={styles.emptyText}>Nothing planned for this day — tap 'Add Event' to schedule something</Text>
            </View>
          )}
        </Animated.View>
      ) : (
        <View style={styles.noDateState}>
          <View style={styles.noDateIcon}>
            <Ionicons name="calendar-outline" size={iconSize.sm} color={colors.textLight} />
          </View>
          <Text style={styles.hintText}>Pick a date to see what's happening</Text>
        </View>
      )}

      {/* Add Event Modal */}
      <Modal visible={showAddEventModal} transparent animationType="fade" onRequestClose={() => setShowAddEventModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Event</Text>
            <TextInput style={styles.modalInput} value={newEventTitle} onChangeText={setNewEventTitle} placeholder="Event title" placeholderTextColor={colors.textLight} />
            <TimePickerField label="Time" value={newEventTime} onChange={setNewEventTime} />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.disabled }]} onPress={() => setShowAddEventModal(false)}>
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <LoadingButton onPress={handleAddEvent} loading={savingEvent} title="Add Event" style={styles.modalBtn} />
            </View>
          </View>
        </View>
      </Modal>

      <View style={{ height: 100 }} />
    </>
    )}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  calendarWrapper: { margin: spacing.md, borderRadius: borderRadius.lg, backgroundColor: colors.cardBackground, overflow: 'hidden', ...shadows.md },
  calendar: { borderRadius: borderRadius.lg },
  eventsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sectionTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text },
  dateLabel: { fontSize: typography.small, color: colors.textSecondary },
  eventCard: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: borderRadius.md, borderLeftWidth: 3, gap: spacing.sm, ...shadows.sm },
  eventInfo: { flex: 1 },
  eventTitle: { fontSize: typography.body, fontWeight: '600', color: colors.text },
  eventDesc: { fontSize: typography.caption, color: colors.textSecondary, marginTop: 1 },
  eventTime: { fontSize: typography.caption, fontWeight: '600', color: colors.textSecondary },
  eventRight: { alignItems: 'flex-end', gap: spacing.xs },
  eventDeleteBtn: { padding: spacing.xs },
  emptyState: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  emptyText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
  eventsPanel: { margin: spacing.md, marginTop: 0, padding: spacing.md, borderRadius: borderRadius.lg, backgroundColor: colors.cardBackground, ...shadows.md },
  noDateState: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: spacing.lg, gap: spacing.sm },
  noDateIcon: { width: 32, height: 32, borderRadius: borderRadius.sm, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  hintText: { textAlign: 'center', fontSize: typography.body, color: colors.textSecondary },
  addEventButton: { flexDirection: 'row', marginHorizontal: spacing.md, marginBottom: spacing.sm, backgroundColor: colors.primary, padding: spacing.md, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadows.sm },
  addEventButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  searchBar: { marginBottom: spacing.sm, padding: spacing.sm, paddingLeft: spacing.md, borderRadius: borderRadius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, fontSize: typography.body, color: colors.text },
  loadingHint: { textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, color: colors.textLight },
  errorContainer: { alignItems: 'center', marginTop: spacing.xl, paddingHorizontal: spacing.xl, gap: spacing.md },
  errorText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  retryButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.primary, borderRadius: borderRadius.sm },
  retryButtonText: { color: '#fff', fontWeight: '600', fontSize: typography.body },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#fff', borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: spacing.md },
  modalInput: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, color: colors.text },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: spacing.lg },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  modalBtnText: { fontWeight: '600', fontSize: typography.body, color: colors.text },
});
