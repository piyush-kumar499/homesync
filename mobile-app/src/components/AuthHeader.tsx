import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, iconSize } from '../theme';

interface AuthHeaderProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title?: string;
  subtitle?: string;
}

export default function AuthHeader({
  icon = 'home',
  title = 'HomeSync',
  subtitle = 'Your family coordination hub',
}: AuthHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.logoCircle}>
        <Ionicons name={icon} size={iconSize.xxl} color={colors.primary} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', marginBottom: spacing.lg },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primary + '15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: { fontSize: typography.h1, fontWeight: '800', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs },
});
