import React, { useState, useRef, useCallback, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';
import { authApi } from '../services/api';
import LoadingButton from '../components/LoadingButton';
import AuthHeader from '../components/AuthHeader';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

type Props = { navigation: NativeStackNavigationProp<any>; route: any };

export default function OwnerRegisterScreen({ navigation, route }: Props) {
  const [name, setName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [email, setEmail] = useState(route?.params?.email || '');
  const [phone, setPhone] = useState(route?.params?.phone || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSet, setPinSet] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const availTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = 'Full name is required';
    if (!familyName.trim()) errors.familyName = 'Family name is required';
    if (!email.trim()) errors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Invalid email format';
    if (!phone.trim()) errors.phone = 'Phone is required';
    else if (!/^\+?[\d\s\-()]{7,20}$/.test(phone)) errors.phone = 'Invalid phone number format';
    if (!password) errors.password = 'Password is required';
    else if (password.length < 4) errors.password = 'Password must be at least 4 characters';
    if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match';
    if (!pinSet) errors.pin = 'Please set your PIN';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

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
    return () => { Object.values(availTimers.current).forEach(clearTimeout); };
  }, []);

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

  const handleRegister = async () => {
    setError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await authApi.registerOwner({
        name: name.trim(),
        familyName: familyName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        pin,
      });
      const { userId } = res.data;
      navigation.replace('OTP', { email: email.trim(), phone: phone.trim(), purpose: 'registration', userId });
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Registration failed';
      setError(msg);
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <AuthHeader icon="home" title="Create Your Family" subtitle="Register as the household owner" />

        <View style={styles.formCard}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput style={styles.input} value={name} onChangeText={(t) => { setName(t); setFieldErrors((p) => ({ ...p, name: '' })); }} placeholder="Your full name" placeholderTextColor={colors.textLight} />
          {fieldErrors.name ? <Text style={styles.fieldError}>{fieldErrors.name}</Text> : null}

          <Text style={styles.label}>Family Name</Text>
          <TextInput style={styles.input} value={familyName} onChangeText={(t) => { setFamilyName(t); setFieldErrors((p) => ({ ...p, familyName: '' })); }} placeholder="e.g. Smith Family" placeholderTextColor={colors.textLight} />
          {fieldErrors.familyName ? <Text style={styles.fieldError}>{fieldErrors.familyName}</Text> : null}

          <Text style={styles.label}>Email</Text>
          <TextInput style={styles.input} value={email} onChangeText={(t) => { setEmail(t); setFieldErrors((p) => ({ ...p, email: '' })); }} onBlur={() => checkAvailability('email', email)} placeholder="email@example.com" placeholderTextColor={colors.textLight} keyboardType="email-address" autoCapitalize="none" />
          {fieldErrors.email ? <Text style={styles.fieldError}>{fieldErrors.email}</Text> : null}

          <Text style={styles.label}>Phone</Text>
          <TextInput style={styles.input} value={phone} onChangeText={(t) => { setPhone(t); setFieldErrors((p) => ({ ...p, phone: '' })); }} onBlur={() => checkAvailability('phone', phone)} placeholder="e.g. +919110908423" placeholderTextColor={colors.textLight} keyboardType="phone-pad" />
          {fieldErrors.phone ? <Text style={styles.fieldError}>{fieldErrors.phone}</Text> : null}

          <Text style={styles.label}>Password</Text>
          <View style={styles.pwWrapper}>
            <TextInput style={[styles.input, styles.pwInput]} value={password} onChangeText={setPassword} placeholder="At least 4 characters" placeholderTextColor={colors.textLight} secureTextEntry={!showPassword} />
            <TouchableOpacity style={styles.pwToggle} onPress={() => setShowPassword(!showPassword)}>
              <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={iconSize.md} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          {fieldErrors.password ? <Text style={styles.fieldError}>{fieldErrors.password}</Text> : null}

          <Text style={styles.label}>Confirm Password</Text>
          <View style={styles.pwWrapper}>
            <TextInput style={[styles.input, styles.pwInput]} value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Re-enter password" placeholderTextColor={colors.textLight} secureTextEntry={!showConfirmPassword} />
            <TouchableOpacity style={styles.pwToggle} onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
              <Ionicons name={showConfirmPassword ? 'eye-off' : 'eye'} size={iconSize.md} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          {fieldErrors.confirmPassword ? <Text style={styles.fieldError}>{fieldErrors.confirmPassword}</Text> : null}

          <TouchableOpacity style={styles.pinSection} onPress={() => { setShowPinModal(true); setFieldErrors((p) => ({ ...p, pin: '' })); }}>
            <View style={styles.pinSectionLeft}>
              <Ionicons name="key-outline" size={iconSize.md} color={pinSet ? colors.success : colors.textSecondary} />
              <Text style={[styles.pinSectionText, pinSet && { color: colors.success }]}>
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

          <LoadingButton onPress={handleRegister} loading={loading} title="Register" icon={<Ionicons name="checkmark-circle" size={iconSize.sm} color="#fff" />} style={styles.button} />

          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backLink}>Already have an account? Sign In</Text>
          </TouchableOpacity>
        </View>

        <Modal visible={showPinModal} transparent animationType="fade" onRequestClose={() => setShowPinModal(false)}>
          <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Set Your PIN</Text>
              <Text style={styles.modalSubtitle}>This is used for quick login (4-6 digits)</Text>

              <Text style={styles.label}>PIN</Text>
              <TextInput style={styles.modalInput} value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="4-6 digits" placeholderTextColor={colors.textLight} />

              <Text style={styles.label}>Confirm PIN</Text>
              <TextInput style={styles.modalInput} value={confirmPin} onChangeText={setConfirmPin} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Re-enter PIN" placeholderTextColor={colors.textLight} />

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancel} onPress={() => setShowPinModal(false)}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <LoadingButton onPress={handleSavePin} loading={false} title="Save" style={styles.modalSave} />
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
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
  pwWrapper: { position: 'relative' },
  pwInput: { paddingRight: spacing.xxl + spacing.xs, marginBottom: spacing.sm },
  pwToggle: { position: 'absolute', right: spacing.sm, top: 0, bottom: spacing.sm, justifyContent: 'center', paddingHorizontal: spacing.xs, zIndex: 1 },
  fieldError: { color: colors.error, fontSize: typography.caption, marginBottom: spacing.sm, marginLeft: spacing.xs },
  pinSection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border, marginTop: spacing.md, borderStyle: 'dashed' },
  pinSectionLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pinSectionText: { fontSize: typography.body, color: colors.textSecondary, fontWeight: '500' },
  errorBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.error + '10', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm, marginTop: spacing.sm, gap: spacing.sm },
  errorText: { color: colors.error, fontSize: typography.small, flex: 1 },
  button: { flexDirection: 'row', backgroundColor: colors.primary, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.lg, ...shadows.sm },
  backLink: { color: colors.primary, textAlign: 'center', marginTop: spacing.md, fontSize: typography.body, fontWeight: '500' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.lg, width: '85%', maxWidth: 400, ...shadows.lg },
  modalTitle: { fontSize: typography.h3, fontWeight: '700', color: colors.text, textAlign: 'center' },
  modalSubtitle: { fontSize: typography.caption, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md, marginTop: spacing.xs },
  modalInput: { backgroundColor: colors.background, borderRadius: borderRadius.md, padding: spacing.md, fontSize: typography.body, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, color: colors.text, letterSpacing: 4 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  modalCancel: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  modalCancelText: { color: colors.textSecondary, fontWeight: '600', fontSize: typography.body },
  modalSave: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
});
