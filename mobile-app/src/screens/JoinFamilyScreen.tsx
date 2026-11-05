import React, { useState, useRef, useCallback, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Modal, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import PinModal from '../components/PinModal';
import AuthHeader from '../components/AuthHeader';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

type Props = { navigation: NativeStackNavigationProp<any>; route: any };

export default function JoinFamilyScreen({ navigation, route }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState(route?.params?.email || '');
  const [phone, setPhone] = useState(route?.params?.phone || '');

  const [inviteCode, setInviteCode] = useState('');
  const [inviteResolved, setInviteResolved] = useState<{ valid: boolean; familyName?: string; reason?: string } | null>(null);
  const [inviteResolving, setInviteResolving] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteConfirmed, setInviteConfirmed] = useState(false);

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSet, setPinSet] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const availTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const inviteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const checkAvailability = useCallback((field: string, value: string) => {
    if (availTimers.current[field]) clearTimeout(availTimers.current[field]);
    if (!value.trim()) return;
    availTimers.current[field] = setTimeout(async () => {
      try {
        await authApi.checkAvailability(
          field === 'phone' ? value : phone,
          field === 'email' ? value : email
        );
      } catch (err: any) {
        const data = err?.response?.data;
        if (field === 'email' && data?.emailAvailable === false) {
          setFieldErrors((prev) => ({ ...prev, email: 'This email is already registered' }));
        } else if (field === 'phone' && data?.phoneAvailable === false) {
          setFieldErrors((prev) => ({ ...prev, phone: 'This phone is already registered' }));
        }
      }
    }, 800);
  }, [phone, email]);

  useEffect(() => {
    return () => {
      Object.values(availTimers.current).forEach(clearTimeout);
      if (inviteTimer.current) clearTimeout(inviteTimer.current);
    };
  }, []);

  const handleInviteInput = (code: string) => {
    setInviteCode(code);
    setInviteResolved(null);
    if (inviteTimer.current) clearTimeout(inviteTimer.current);
    if (code.length < 4) return;
    inviteTimer.current = setTimeout(async () => {
      setInviteResolving(true);
      try {
        const res = await authApi.resolveInviteCode(code.trim());
        setInviteResolved(res.data);
      } catch {
        setInviteResolved({ valid: false, reason: 'Code not found' });
      } finally { setInviteResolving(false); }
    }, 500);
  };

  const handleConfirmInvite = () => {
    if (inviteResolved?.valid) {
      setInviteConfirmed(true);
      setShowInviteModal(false);
    }
  };

  const handleSavePin = () => {
    if (!pin || pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
      setFieldErrors((prev) => ({ ...prev, pin: 'PIN must be 4-6 digits' }));
      return;
    }
    if (pin !== confirmPin) {
      setFieldErrors((prev) => ({ ...prev, pin: 'PINs do not match' }));
      return;
    }
    setPinSet(true);
    setShowPinModal(false);
    setFieldErrors((prev) => {
      const { pin: _, ...rest } = prev;
      return rest;
    });
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = 'Full name is required';
    if (!email.trim()) errors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Invalid email format';
    if (!phone.trim()) errors.phone = 'Phone is required';
    else if (!/^\+?[\d\s\-()]{7,20}$/.test(phone)) errors.phone = 'Invalid phone number format';
    if (!inviteConfirmed) errors.invite = 'Please enter and confirm an invite code';
    if (!pinSet) errors.pin = 'Please set your PIN';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    setError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await authApi.requestJoin({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        pin,
        inviteCode: inviteCode.trim(),
      });
      const { userId } = res.data;
      navigation.replace('OTP', { email: email.trim(), phone: phone.trim(), purpose: 'registration', userId, isJoinFlow: true });
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Request failed';
      setError(msg);
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <AuthHeader icon="people" title="Join a Family" subtitle="Request to join an existing household" />

        <View style={styles.formCard}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput style={styles.input} value={name} onChangeText={(t) => { setName(t); setFieldErrors((p) => ({ ...p, name: '' })); }} placeholder="Your full name" placeholderTextColor={colors.textLight} />
          {fieldErrors.name ? <Text style={styles.fieldError}>{fieldErrors.name}</Text> : null}

          <Text style={styles.label}>Email</Text>
          <TextInput style={styles.input} value={email} onChangeText={(t) => { setEmail(t); setFieldErrors((p) => ({ ...p, email: '' })); }} onBlur={() => checkAvailability('email', email)} placeholder="email@example.com" placeholderTextColor={colors.textLight} keyboardType="email-address" autoCapitalize="none" />
          {fieldErrors.email ? <Text style={styles.fieldError}>{fieldErrors.email}</Text> : null}

          <Text style={styles.label}>Phone</Text>
          <TextInput style={styles.input} value={phone} onChangeText={(t) => { setPhone(t); setFieldErrors((p) => ({ ...p, phone: '' })); }} onBlur={() => checkAvailability('phone', phone)} placeholder="e.g. +919110908423" placeholderTextColor={colors.textLight} keyboardType="phone-pad" />
          {fieldErrors.phone ? <Text style={styles.fieldError}>{fieldErrors.phone}</Text> : null}

          <TouchableOpacity style={styles.collapsibleSection} onPress={() => setShowInviteModal(true)}>
            <View style={styles.collapsibleLeft}>
              <Ionicons name="gift-outline" size={iconSize.md} color={inviteConfirmed ? colors.success : colors.textSecondary} />
              <Text style={[styles.collapsibleText, inviteConfirmed && { color: colors.success }]}>
                {inviteConfirmed ? `Joining: ${inviteResolved?.familyName || 'Family'}` : 'Invite Code (required)'}
              </Text>
            </View>
            {inviteConfirmed ? (
              <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.success} />
            ) : (
              <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textSecondary} />
            )}
          </TouchableOpacity>
          {fieldErrors.invite ? <Text style={styles.fieldError}>{fieldErrors.invite}</Text> : null}

          <TouchableOpacity style={styles.collapsibleSection} onPress={() => { if (!inviteConfirmed) { setFieldErrors((p) => ({ ...p, invite: 'Please confirm invite code first' })); return; } setShowPinModal(true); }}>
            <View style={styles.collapsibleLeft}>
              <Ionicons name="key-outline" size={iconSize.md} color={pinSet ? colors.success : colors.textSecondary} />
              <Text style={[styles.collapsibleText, pinSet && { color: colors.success }]}>
                {pinSet ? 'PIN set' : 'Set PIN (required)'}
              </Text>
            </View>
            {pinSet ? (
              <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.success} />
            ) : (
              <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textSecondary} />
            )}
          </TouchableOpacity>
          {fieldErrors.pin ? <Text style={styles.fieldError}>{fieldErrors.pin}</Text> : null}

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={iconSize.sm} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <LoadingButton onPress={handleSubmit} loading={loading} title="Send Request" icon={<Ionicons name="paper-plane" size={iconSize.sm} color="#fff" />} style={styles.button} />

          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backLink}>Back to Sign In</Text>
          </TouchableOpacity>
        </View>

        {/* Invite Code Modal */}
        <Modal visible={showInviteModal} transparent animationType="fade" onRequestClose={() => setShowInviteModal(false)}>
          <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Enter Invite Code</Text>
              <Text style={styles.modalSubtitle}>Ask the household owner for the invite code</Text>

              <TextInput
                style={styles.inviteInput}
                value={inviteCode}
                onChangeText={handleInviteInput}
                placeholder="6-digit code"
                placeholderTextColor={colors.textLight}
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
              />

              {inviteResolving && <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: spacing.sm }} />}

              {inviteResolved && !inviteResolving && (
                <View style={[styles.inviteResult, inviteResolved.valid ? styles.inviteValid : styles.inviteInvalid]}>
                  {inviteResolved.valid ? (
                    <>
                      <Ionicons name="checkmark-circle" size={iconSize.md} color={colors.success} />
                      <Text style={styles.inviteResultText}>{inviteResolved.familyName}</Text>
                    </>
                  ) : (
                    <>
                      <Ionicons name="close-circle" size={iconSize.md} color={colors.error} />
                      <Text style={[styles.inviteResultText, { color: colors.error }]}>
                        {inviteResolved.reason === 'invalid' ? 'Code not found' : inviteResolved.reason || 'Invalid code'}
                      </Text>
                    </>
                  )}
                </View>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancel} onPress={() => setShowInviteModal(false)}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <LoadingButton
                  onPress={handleConfirmInvite}
                  loading={false}
                  disabled={!inviteResolved?.valid}
                  title="Confirm"
                  style={styles.modalConfirm}
                />
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <PinModal
          visible={showPinModal}
          onClose={() => setShowPinModal(false)}
          pin={pin}
          setPin={setPin}
          confirmPin={confirmPin}
          setConfirmPin={setConfirmPin}
          onSave={handleSavePin}
          error={fieldErrors.pin}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.xl + spacing.sm, flexGrow: 1 },
  formCard: { backgroundColor: colors.cardBackground, borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.lg },
  label: { fontSize: typography.small, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.sm, marginTop: spacing.md, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, color: colors.text },
  fieldError: { color: colors.error, fontSize: typography.caption, marginBottom: spacing.sm, marginLeft: spacing.xs },
  collapsibleSection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border, marginTop: spacing.md, borderStyle: 'dashed' },
  collapsibleLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  collapsibleText: { fontSize: typography.body, color: colors.textSecondary, fontWeight: '500' },
  errorBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.error + '10', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm, marginTop: spacing.sm, gap: spacing.sm },
  errorText: { color: colors.error, fontSize: typography.small, flex: 1 },
  button: { flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.lg, ...shadows.sm },
  backLink: { color: colors.primary, textAlign: 'center', marginTop: spacing.md, fontSize: typography.body, fontWeight: '500' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center' },
  modalSubtitle: { fontSize: typography.caption, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md, marginTop: spacing.xs },
  inviteInput: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.h2, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, color: colors.text, letterSpacing: 8 },
  inviteResult: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm },
  inviteValid: { backgroundColor: colors.successLight },
  inviteInvalid: { backgroundColor: colors.dangerLight },
  inviteResultText: { fontSize: typography.body, fontWeight: '600', color: colors.success },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  modalCancel: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  modalCancelText: { color: colors.textSecondary, fontWeight: '600', fontSize: typography.body },
  modalConfirm: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
});
