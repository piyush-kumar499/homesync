import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { colors, spacing, typography, shadows, borderRadius } from '../theme';
import LoadingButton from './LoadingButton';

interface PinModalProps {
  visible: boolean;
  onClose: () => void;
  pin: string;
  setPin: (v: string) => void;
  confirmPin: string;
  setConfirmPin: (v: string) => void;
  onSave: () => void;
  error?: string;
}

export default function PinModal({ visible, onClose, pin, setPin, confirmPin, setConfirmPin, onSave, error }: PinModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.content}>
          <Text style={styles.title}>Set Your PIN</Text>
          <Text style={styles.subtitle}>Used for quick login (4-6 digits)</Text>

          <Text style={styles.label}>PIN</Text>
          <TextInput style={styles.input} value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="4-6 digits" placeholderTextColor={colors.textLight} />

          <Text style={styles.label}>Confirm PIN</Text>
          <TextInput style={styles.input} value={confirmPin} onChangeText={setConfirmPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Re-enter PIN" placeholderTextColor={colors.textLight} />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <LoadingButton onPress={onSave} loading={false} title="Save" style={styles.saveBtn} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  content: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  title: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: typography.caption, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md, marginTop: spacing.xs },
  label: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, color: colors.text, letterSpacing: 4 },
  error: { color: colors.error, fontSize: typography.caption, textAlign: 'center', marginBottom: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  cancelBtn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  cancelText: { color: colors.textSecondary, fontWeight: '600', fontSize: typography.body },
  saveBtn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
});
