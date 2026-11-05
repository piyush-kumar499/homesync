import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, iconSize } from '../theme';

interface Props {
  value: Date;
  onChange: (date: Date) => void;
  label?: string;
}

export default function DatePickerField({ value, onChange, label }: Props) {
  const [show, setShow] = useState(false);

  const handleChange = (_: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShow(false);
    if (selected) onChange(selected);
  };

  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TouchableOpacity style={styles.pickerButton} onPress={() => setShow(true)}>
        <Ionicons name="calendar" size={iconSize.md} color={colors.primary} />
        <Text style={styles.dateText}>{value.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
      {show && (
        <DateTimePicker value={value} mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'} onChange={handleChange} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.sm },
  label: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  pickerButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: 12, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: spacing.sm },
  dateText: { flex: 1, fontSize: typography.body, color: colors.text },
});
