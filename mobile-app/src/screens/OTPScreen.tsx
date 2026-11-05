import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, borderRadius, iconSize, shadows } from '../theme';
import { authApi } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<{ params: { email: string; phone?: string; purpose: 'registration' | 'pin_reset'; userId?: string; isJoinFlow?: boolean } }>;
};

const OTP_LENGTH = 6;
const EXPIRY_SECONDS = 600;
const RESEND_COOLDOWN = 60;

export default function OTPScreen({ navigation, route }: Props) {
  const { email, phone, purpose, isJoinFlow } = route.params;
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expiry, setExpiry] = useState(EXPIRY_SECONDS);
  const [resendCooldown, setResendCooldown] = useState(0);
  const inputRefs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    const expTimer = setInterval(() => {
      setExpiry((prev) => { if (prev <= 1) { clearInterval(expTimer); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(expTimer);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const rt = setInterval(() => {
      setResendCooldown((prev) => { if (prev <= 1) { clearInterval(rt); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(rt);
  }, [resendCooldown]);

  const handleOtpChange = (text: string, index: number) => {
    const digit = text.replace(/[^0-9]/g, '').slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);
    setError('');

    if (digit && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyBack = (index: number) => {
    if (index > 0) {
      const newOtp = [...otp];
      newOtp[index] = '';
      setOtp(newOtp);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const getCode = () => otp.join('');

  const handleResend = async () => {
    setResendCooldown(RESEND_COOLDOWN);
    try {
      if (purpose === 'pin_reset' && phone) {
        await authApi.forgotPin(phone);
      } else {
        // Re-registration sends OTP via register-owner / request-join
        // For resend during registration, we could re-trigger send
        // The backend generates+send OTP on the initial register call
      }
    } catch {
      // Silently handle — the cooldown blocks rapid resends
    }
  };

  const handleVerify = async () => {
    const code = getCode();
    if (code.length !== OTP_LENGTH) { setError('Enter the full 6-digit code'); return; }
    setLoading(true); setError('');

    try {
      if (purpose === 'pin_reset') {
        if (!phone) { setError('Phone number missing'); return; }
        const res = await authApi.verifyPinResetOtp(phone, code);
        navigation.replace('SetNewPin', { resetToken: res.data.resetToken });
      } else if (isJoinFlow) {
        await authApi.verifyJoinOtp(email, code);
        navigation.replace('JoinConfirmation');
      } else {
        await authApi.verifyRegistrationOtp(email, code);
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error;
      if (msg) {
        setError(msg);
      } else if (err?.message?.includes('Network') || err?.code === 'ERR_NETWORK') {
        setError('Cannot reach server. Check your connection.');
      } else {
        setError('Verification failed. Try again.');
      }
    } finally { setLoading(false); }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.content}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="lock-closed" size={iconSize.xl} color={colors.primary} />
          </View>
          <Text style={styles.title}>Verify your email</Text>
          <Text style={styles.subtitle}>
            We sent a 6-digit code to{'\n'}
            <Text style={styles.email}>{email}</Text>
          </Text>

          <View style={styles.otpRow}>
            {otp.map((digit, i) => (
              <TextInput
                key={i}
                ref={(ref) => { inputRefs.current[i] = ref; }}
                style={[styles.otpBox, digit ? styles.otpBoxFilled : null]}
                value={digit}
                onChangeText={(t) => handleOtpChange(t, i)}
                onKeyPress={({ nativeEvent }) => {
                  if (nativeEvent.key === 'Backspace') handleKeyBack(i);
                }}
                keyboardType="number-pad"
                maxLength={1}
                selectTextOnFocus
              />
            ))}
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={iconSize.sm} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {expiry > 0 ? (
            <Text style={styles.timer}>Code expires in {formatTime(expiry)}</Text>
          ) : (
            <Text style={styles.timerExpired}>Code expired. Request a new one.</Text>
          )}

          <TouchableOpacity
            onPress={handleResend}
            disabled={resendCooldown > 0 || expiry <= 0}
            style={styles.resendBtn}
          >
            <Text style={[styles.resendText, (resendCooldown > 0 || expiry <= 0) && styles.resendDisabled]}>
              {resendCooldown > 0
                ? `Resend code in ${resendCooldown}s`
                : 'Resend code'}
            </Text>
          </TouchableOpacity>

          <LoadingButton
            onPress={handleVerify}
            loading={loading}
            title="Verify"
            icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color="#fff" />}
            style={styles.button}
          />

          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backLink}>Change email or go back</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  card: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, padding: spacing.lg, alignItems: 'center' },
  iconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  title: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.lg, marginTop: spacing.sm, lineHeight: 22 },
  email: { fontWeight: '600', color: colors.text },
  otpRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg, justifyContent: 'center' },
  otpBox: { width: 44, height: 52, borderRadius: borderRadius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.background, textAlign: 'center', fontSize: typography.h2, fontWeight: '700', color: colors.text },
  otpBoxFilled: { borderColor: colors.primary, backgroundColor: colors.primary + '08' },
  errorBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.error + '10', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.md, gap: spacing.sm, width: '100%' },
  errorText: { color: colors.error, fontSize: typography.small, flex: 1 },
  timer: { fontSize: typography.caption, color: colors.textSecondary, marginBottom: spacing.sm },
  timerExpired: { fontSize: typography.caption, color: colors.error, marginBottom: spacing.sm },
  resendBtn: { marginBottom: spacing.lg },
  resendText: { color: colors.primary, fontSize: typography.small, fontWeight: '500' },
  resendDisabled: { color: colors.disabled },
  button: { width: '100%', flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, ...shadows.sm },
  backLink: { color: colors.primary, textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, fontWeight: '500' },
});
