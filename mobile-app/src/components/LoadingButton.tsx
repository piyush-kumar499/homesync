import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, ViewStyle } from 'react-native';
import { colors, spacing, typography, borderRadius } from '../theme';

interface Props {
  onPress: () => void;
  title: string;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle | ViewStyle[];
  variant?: 'primary' | 'danger' | 'outline' | 'success' | 'ghost';
  icon?: React.ReactNode;
}

export default function LoadingButton({ onPress, title, loading, disabled, style, variant = 'primary', icon }: Props) {
  const config = {
    primary: { bg: colors.primary, txt: '#fff', border: 'transparent', bw: 0 },
    danger: { bg: colors.danger, txt: '#fff', border: colors.danger, bw: 1.5 },
    success: { bg: colors.success, txt: '#fff', border: 'transparent', bw: 0 },
    outline: { bg: 'transparent', txt: colors.primary, border: colors.primary, bw: 1.5 },
    ghost: { bg: 'transparent', txt: colors.primary, border: 'transparent', bw: 0 },
  };
  const c = config[variant] || config.primary;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.button,
        { backgroundColor: c.bg, borderColor: c.border, borderWidth: c.bw },
        (disabled || loading) && styles.disabled,
        style,
      ]}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator color="#fff" size="small" />
      ) : (
        <>
          {icon}
          <Text style={[styles.text, { color: c.txt }]}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  disabled: { opacity: 0.5 },
  text: { fontWeight: '600', fontSize: typography.body },
});
