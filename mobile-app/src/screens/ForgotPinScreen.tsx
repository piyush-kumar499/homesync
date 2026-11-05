import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import AuthHeader from '../components/AuthHeader';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

type Props = { navigation: NativeStackNavigationProp<any>; route: any };

export default function ForgotPinScreen({ navigation, route }: Props) {
  const [phone, setPhone] = useState(route?.params?.phone || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');

  const handleSendCode = async () => {
    if (!phone.trim()) { setError('Enter your phone number'); return; }
    setLoading(true); setError(''); setMaskedEmail('');
    try {
      const res = await authApi.forgotPin(phone.trim());
      const data = res.data;
      if (data.maskedEmail) {
        setMaskedEmail(data.maskedEmail);
      }
      navigation.navigate('OTP', { email: '', phone: phone.trim(), purpose: 'pin_reset' });
    } catch (err: any) {
      const msg = err?.response?.data?.error;
      if (msg) setError(msg);
      else setError('Failed to send reset code. Try again.');
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <AuthHeader icon="key-outline" title="Reset Your PIN" subtitle="We'll send a code to your registered email" />

        {maskedEmail ? (
          <View style={styles.successBanner}>
            <Ionicons name="mail-outline" size={iconSize.md} color={colors.success} />
            <Text style={styles.successText}>We sent a code to {maskedEmail}</Text>
          </View>
        ) : null}

        <View style={styles.formCard}>
          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={(t) => { setPhone(t); setError(''); }}
            placeholder="e.g. +919110908423"
            placeholderTextColor={colors.textLight}
            keyboardType="phone-pad"
            autoCapitalize="none"
          />

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={iconSize.sm} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <LoadingButton
            onPress={handleSendCode}
            loading={loading}
            title="Send Reset Code"
            icon={<Ionicons name="mail" size={iconSize.sm} color="#fff" />}
            style={styles.button}
          />

          <Text style={styles.hint}>
            If this phone is registered, you'll receive a reset code at your email.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.xl + spacing.sm, flexGrow: 1 },
  successBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.successLight, padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.md, gap: spacing.sm },
  successText: { color: colors.success, fontSize: typography.small, fontWeight: '500', flex: 1 },
  formCard: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.lg },
  label: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md, color: colors.text },
  errorBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.error + '10', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm, gap: spacing.sm },
  errorText: { color: colors.error, fontSize: typography.small, flex: 1 },
  button: { flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xs, ...shadows.sm },
  hint: { fontSize: typography.caption, color: colors.textLight, textAlign: 'center', marginTop: spacing.md, lineHeight: 18 },
});
