import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import AuthHeader from '../components/AuthHeader';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

type Props = { navigation: NativeStackNavigationProp<any>; route: any };

export default function SetNewPinScreen({ navigation, route }: Props) {
  const { resetToken } = route.params;
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    setError('');
    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
      setError('PIN must be 4-6 digits');
      return;
    }
    if (newPin !== confirmPin) {
      setError('PINs do not match');
      return;
    }
    setLoading(true);
    try {
      await authApi.resetPin(resetToken, newPin);
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.error?.includes('expired') || data?.error?.includes('invalid')) {
        setError('Reset link expired. Please restart the process.');
      } else {
        setError(data?.error || 'Failed to reset PIN');
      }
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <AuthHeader icon="key-outline" title="Set New PIN" subtitle="Choose a new 4-6 digit PIN for quick login" />

        <View style={styles.formCard}>
          <Text style={styles.label}>New PIN</Text>
          <TextInput
            style={styles.input}
            value={newPin}
            onChangeText={setNewPin}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            placeholder="4-6 digits"
            placeholderTextColor={colors.textLight}
          />

          <Text style={styles.label}>Confirm PIN</Text>
          <TextInput
            style={styles.input}
            value={confirmPin}
            onChangeText={setConfirmPin}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            placeholder="Re-enter PIN"
            placeholderTextColor={colors.textLight}
          />

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={iconSize.sm} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <LoadingButton
            onPress={handleSave}
            loading={loading}
            title="Save PIN"
            icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color="#fff" />}
            style={styles.button}
          />

          {error?.includes('expired') && (
            <LoadingButton
              onPress={() => navigation.navigate('ForgotPin')}
              loading={false}
              title="Restart Reset Process"
              variant="outline"
              style={{ marginTop: spacing.md }}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.xl + spacing.sm, flexGrow: 1 },
  formCard: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.lg },
  label: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md, color: colors.text, letterSpacing: 4 },
  errorBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.error + '10', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm, gap: spacing.sm },
  errorText: { color: colors.error, fontSize: typography.small, flex: 1 },
  button: { flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm, ...shadows.sm },
});
