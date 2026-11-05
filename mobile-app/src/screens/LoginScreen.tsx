import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi, setToken } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import LoadingButton from '../components/LoadingButton';
import AuthHeader from '../components/AuthHeader';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function LoginScreen({ navigation }: Props) {
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState('');
  const [resolved, setResolved] = useState<{
    exists: boolean;
    status?: string;
    familyName?: string;
    maskedEmail?: string;
  } | null>(null);
  const [lockedUntil, setLockedUntil] = useState<Date | null>(null);
  const { setAuth, forceLogoutMessage, clearForceLogoutMessage } = useAuthStore();
  const lockTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [lockCountdown, setLockCountdown] = useState('');

  useEffect(() => {
    return () => { if (lockTimer.current) clearInterval(lockTimer.current); };
  }, []);

  const startLockCountdown = (until: Date) => {
    setLockedUntil(until);
    if (lockTimer.current) clearInterval(lockTimer.current);
    lockTimer.current = setInterval(() => {
      const now = Date.now();
      const diff = until.getTime() - now;
      if (diff <= 0) {
        setLockedUntil(null);
        setLockCountdown('');
        if (lockTimer.current) clearInterval(lockTimer.current!);
        return;
      }
      const mins = Math.ceil(diff / 60000);
      setLockCountdown(`Too many attempts. Try again in ${mins} minute(s).`);
    }, 1000);
  };

  const handleResolvePhone = useCallback(async () => {
    const cleaned = phone.trim();
    if (cleaned.length < 5) { setError('Enter a valid phone number'); return; }
    setResolving(true); setError(''); setResolved(null); setPin('');
    try {
      const res = await authApi.resolvePhone(cleaned);
      const data = res.data;
      if (data.exists === false) {
        setResolved({ exists: false });
      } else {
        setResolved({
          exists: true,
          status: data.status,
          familyName: data.familyName,
          maskedEmail: data.maskedEmail,
        });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error;
      if (msg) setError(msg);
      else if (err?.message?.includes('Network') || err?.code === 'ERR_NETWORK')
        setError('Cannot reach server. Make sure the backend is running.');
      else setError('Check phone number');
    } finally { setResolving(false); }
  }, [phone]);

  const handleLogin = async () => {
    if (!pin || pin.length < 4) { setError('Enter your PIN (4-6 digits)'); return; }
    if (lockedUntil && lockedUntil > new Date()) return;
    setLoading(true); setError('');
    try {
      const res = await authApi.login(phone.trim(), pin);
      const { token } = res.data;
      setToken(token);
      const profileRes = await authApi.getProfile();
      setAuth(token, profileRes.data);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.locked && data?.lockedUntil) {
        startLockCountdown(new Date(data.lockedUntil));
        setError(data.error || 'Account locked');
      } else {
        setError(data?.error || 'Login failed');
      }
    } finally { setLoading(false); }
  };

  const handleChangePhone = () => {
    setResolved(null); setError(''); setPin(''); setLockedUntil(null);
    if (lockTimer.current) clearInterval(lockTimer.current);
    setLockCountdown('');
  };

  const isLocked = !!(lockedUntil && lockedUntil > new Date());

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <AuthHeader icon="home" title="HomeSync" subtitle="Your family coordination hub" />

        {forceLogoutMessage && (
          <TouchableOpacity onPress={clearForceLogoutMessage} style={styles.infoBanner}>
            <Ionicons name="information-circle" size={iconSize.sm} color={colors.primary} />
            <Text style={styles.infoText}>{forceLogoutMessage}</Text>
          </TouchableOpacity>
        )}

        {resolved?.exists === false && (
          <View style={styles.warningBanner}>
            <Ionicons name="search" size={iconSize.md} color={colors.warning} />
            <Text style={styles.warningText}>
              No account found with this number.{'\n'}
              <Text style={styles.warningLink} onPress={() => navigation.navigate('OwnerRegister', { phone: phone.trim() })}>
                Register a new family
              </Text>
              {' or '}
              <Text style={styles.warningLink} onPress={() => navigation.navigate('JoinFamily', { phone: phone.trim() })}>
                join an existing one
              </Text>.
            </Text>
          </View>
        )}

        {resolved?.status === 'pending' && (
          <View style={styles.pendingBanner}>
            <Ionicons name="time" size={iconSize.md} color={colors.primary} />
            <Text style={styles.pendingText}>
              Your request to join <Text style={styles.bold}>{resolved.familyName || 'your family'}</Text> is awaiting approval from the family owner.
            </Text>
          </View>
        )}

        {resolved?.status === 'rejected' && (
          <View style={styles.rejectedBanner}>
            <Ionicons name="close-circle" size={iconSize.md} color={colors.danger} />
            <Text style={styles.rejectedText}>
              Your request to join <Text style={styles.bold}>{resolved.familyName || 'your family'}</Text> was declined.
            </Text>
            <TouchableOpacity
              style={styles.tryDifferentBtn}
              onPress={() => navigation.navigate('JoinFamily', { phone: phone.trim() })}
            >
              <Text style={styles.tryDifferentBtnText}>Try a different family</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.formCard}>
          <Text style={styles.inputLabel}>Phone Number</Text>
          <View style={styles.phoneRow}>
            <TextInput
              style={[styles.input, styles.phoneInput]}
              placeholder="e.g. +919110908423"
              placeholderTextColor={colors.textLight}
              value={phone}
              onChangeText={(t) => { setPhone(t); if (resolved) handleChangePhone(); }}
              keyboardType="phone-pad"
              autoCapitalize="none"
              editable={!resolved}
            />
            {resolved && (
              <TouchableOpacity onPress={handleChangePhone} style={styles.changeBtn}>
                <Text style={styles.changeBtnText}>Change</Text>
              </TouchableOpacity>
            )}
          </View>

          {resolved?.exists === true && resolved?.status === 'active' && (
            <>
              <Text style={styles.pinMidLabel}>PIN</Text>
              <TextInput
                style={[styles.input, styles.pinInput]}
                value={pin}
                onChangeText={setPin}
                keyboardType="number-pad"
                maxLength={6}
                secureTextEntry
                placeholder="4-6 digit PIN"
                placeholderTextColor={colors.textLight}
                editable={!isLocked}
              />
            </>
          )}

          {lockCountdown ? (
            <View style={styles.lockoutBanner}>
              <Ionicons name="lock-closed" size={iconSize.sm} color={colors.danger} />
              <Text style={styles.lockoutText}>{lockCountdown}</Text>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={iconSize.sm} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {resolved?.exists === true && resolved?.status === 'active' && (
            <>
              <LoadingButton
                onPress={handleLogin}
                loading={loading}
                disabled={isLocked}
                title="Login"
                icon={<Ionicons name="log-in" size={iconSize.sm} color="#fff" />}
                style={styles.primaryButton}
              />
              <TouchableOpacity onPress={() => navigation.navigate('ForgotPin', { phone: phone.trim() })}>
                <Text style={styles.link}>Forgot PIN?</Text>
              </TouchableOpacity>
            </>
          )}

          {resolving && (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: spacing.md }} />
          )}

          {!resolved && !resolving && (
            <LoadingButton
              onPress={handleResolvePhone}
              loading={false}
              title="Continue"
              icon={<Ionicons name="arrow-forward" size={iconSize.sm} color="#fff" />}
              style={styles.primaryButton}
            />
          )}

          {!resolved && (
            <View style={styles.newHereSection}>
              <Text style={styles.newHereLabel}>New here?</Text>
              <View style={styles.newHereRow}>
                <TouchableOpacity
                  style={styles.newHereBtn}
                  onPress={() => navigation.navigate('OwnerRegister', { phone: phone.trim() })}
                >
                  <Ionicons name="add-circle-outline" size={iconSize.md} color={colors.primary} />
                  <Text style={styles.newHereBtnText}>Register New{'\n'}Family</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.newHereBtn}
                  onPress={() => navigation.navigate('JoinFamily', { phone: phone.trim() })}
                >
                  <Ionicons name="people-outline" size={iconSize.md} color={colors.primary} />
                  <Text style={styles.newHereBtnText}>Join a{'\n'}Family</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, padding: spacing.lg, paddingTop: spacing.xl + spacing.sm },
  formCard: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.lg },
  inputLabel: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md, color: colors.text, minHeight: 50 },
  phoneInput: { flex: 1 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  pinMidLabel: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, marginTop: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  changeBtn: { minHeight: 50, paddingHorizontal: spacing.md, backgroundColor: colors.primary + '10', borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  changeBtnText: { color: colors.primary, fontWeight: '600', fontSize: typography.small },
  pinInput: { fontSize: 24, letterSpacing: 8 },
  primaryButton: { flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xs, ...shadows.sm },
  link: { color: colors.primary, textAlign: 'center', marginTop: spacing.md, fontSize: typography.small, fontWeight: '500' },
  errorBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.error + '10', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm, gap: spacing.sm },
  errorText: { color: colors.error, fontSize: typography.small, flex: 1 },
  infoBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary + '10', padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.md, gap: spacing.sm, borderLeftWidth: 3, borderLeftColor: colors.primary },
  infoText: { color: colors.text, fontSize: typography.small, flex: 1, lineHeight: 18 },
  warningBanner: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.warningLight, padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.md, gap: spacing.sm, borderLeftWidth: 3, borderLeftColor: colors.warning },
  warningText: { color: colors.text, fontSize: typography.small, flex: 1, lineHeight: 20 },
  warningLink: { color: colors.primary, fontWeight: '600', textDecorationLine: 'underline' },
  pendingBanner: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.primary + '10', padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.md, gap: spacing.sm, borderLeftWidth: 3, borderLeftColor: colors.primary },
  pendingText: { color: colors.text, fontSize: typography.small, flex: 1, lineHeight: 20 },
  bold: { fontWeight: '700' },
  rejectedBanner: { alignItems: 'flex-start', backgroundColor: colors.dangerLight, padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.md, gap: spacing.sm, borderLeftWidth: 3, borderLeftColor: colors.danger },
  rejectedText: { color: colors.text, fontSize: typography.small, lineHeight: 20, marginBottom: spacing.sm },
  tryDifferentBtn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.primary, borderRadius: borderRadius.md },
  tryDifferentBtnText: { color: '#fff', fontWeight: '600', fontSize: typography.small },
  lockoutBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.dangerLight, padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm, gap: spacing.sm },
  lockoutText: { color: colors.danger, fontSize: typography.small, flex: 1 },
  newHereSection: { marginTop: spacing.lg, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.borderLight, paddingTop: spacing.md },
  newHereLabel: { fontSize: typography.small, color: colors.textSecondary, marginBottom: spacing.sm, fontWeight: '500' },
  newHereRow: { flexDirection: 'row', gap: spacing.md },
  newHereBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.md, backgroundColor: colors.primary + '08', borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.primary + '20', gap: spacing.xs },
  newHereBtnText: { color: colors.primary, fontSize: typography.caption, fontWeight: '600', textAlign: 'center' },
});
