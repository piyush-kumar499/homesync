export const colors = {
  // Brand
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  primaryLight: '#60A5FA',

  // Semantic
  success: '#10B981',
  successLight: '#D1FAE5',
  danger: '#EF4444',
  dangerLight: '#FEE2E2',
  warning: '#F59E0B',
  warningLight: '#FEF3C7',

  // Neutrals
  background: '#F8FAFC',
  surface: '#FFFFFF',
  cardSurface: '#FFFFFF',
  border: '#E5E7EB',
  borderLight: '#F3F4F6',
  text: '#111827',
  textSecondary: '#6B7280',
  textLight: '#9CA3AF',
  textInverse: '#FFFFFF',
  disabled: '#D1D5DB',
  disabledBg: '#F3F4F6',

  // Misc
  cardShadow: '#000',
  overlay: 'rgba(0,0,0,0.5)',
  categories: {
    groceries: '#27AE60',
    bills: '#EF4444',
    rent: '#8E44AD',
    misc: '#6B7280',
    electricity: '#F1C40F',
    insurance: '#3B82F6',
    subscriptions: '#1ABC9C',
  },

  // Legacy aliases (for compatibility)
  error: '#EF4444',
  secondary: '#F5A623',
  cardBackground: '#FFFFFF',
  headerBackground: '#3B82F6',
  headerText: '#FFFFFF',
  tabBarActive: '#3B82F6',
  tabBarInactive: '#9CA3AF',

  // Accent helpers
  chipSelectedBg: '#E8F0FE',
  unreadBadge: '#E8F0FE',
  bannerInfo: '#E8F0FE',
  bannerWarning: '#FEF3C7',
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const iconSize = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 22,
  xl: 28,
  xxl: 36,
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
};

const baseFontSize = 16;

export const typography = {
  // Display
  h1: baseFontSize * 2,      // 32
  h2: baseFontSize * 1.5,    // 24
  h3: baseFontSize * 1.25,   // 20
  // Body
  body: baseFontSize,         // 16
  small: baseFontSize * 0.875, // 14
  caption: baseFontSize * 0.75, // 12
};

export const typographyStyles = {
  screenTitle: {
    fontSize: 18,
    fontWeight: '600' as const,
    letterSpacing: 0.3,
  },
  sectionHeading: {
    fontSize: typography.small,
    fontWeight: '600' as const,
    color: colors.textSecondary,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  cardTitle: {
    fontSize: typography.body,
    fontWeight: '600' as const,
    color: colors.text,
  },
  bodyText: {
    fontSize: typography.body,
    fontWeight: '400' as const,
    color: colors.text,
  },
  captionText: {
    fontSize: typography.caption,
    fontWeight: '500' as const,
    color: colors.textSecondary,
  },
  amountDisplay: {
    fontSize: 36,
    fontWeight: '800' as const,
    letterSpacing: -0.5,
  },
  amountSmall: {
    fontSize: typography.h3,
    fontWeight: '700' as const,
  },
  statValue: {
    fontSize: typography.h3,
    fontWeight: '700' as const,
  },
  label: {
    fontSize: typography.small,
    fontWeight: '600' as const,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
};

export function getElderTheme(base: typeof typography) {
  return {
    h1: base.h1 * 1.25,
    h2: base.h2 * 1.25,
    h3: base.h3 * 1.25,
    body: base.body * 1.25,
    small: base.small * 1.25,
    caption: base.caption * 1.25,
  };
}

export const elderColors = {
  ...colors,
  text: '#000000',
  textSecondary: '#2C3E50',
  primary: '#0066CC',
  primaryDark: '#004C99',
  background: '#FFFFFF',
  surface: '#F0F0F0',
  error: '#CC0000',
  success: '#008800',
};

export const shadows = {
  sm: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 1 },
  md: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6, elevation: 3 },
  lg: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 5 },
};

export const commonStyles = {
  card: {
    backgroundColor: colors.cardBackground,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  cardElevated: {
    backgroundColor: colors.cardBackground,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    ...shadows.md,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    ...shadows.sm,
  },
  buttonText: {
    color: colors.textInverse,
    fontSize: typography.body,
    fontWeight: '600' as const,
    letterSpacing: 0.3,
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexDirection: 'row' as const,
    gap: spacing.xs,
    ...shadows.sm,
  },
  buttonSuccess: {
    backgroundColor: colors.success,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexDirection: 'row' as const,
    gap: spacing.xs,
    ...shadows.sm,
  },
  buttonDanger: {
    backgroundColor: colors.danger,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexDirection: 'row' as const,
    gap: spacing.xs,
    ...shadows.sm,
  },
  buttonOutline: {
    backgroundColor: 'transparent',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexDirection: 'row' as const,
    gap: spacing.xs,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexDirection: 'row' as const,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    fontSize: typography.body,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
  },
  sectionTitle: {
    fontSize: typography.h3,
    fontWeight: '700' as const,
    color: colors.text,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  emptyText: {
    fontSize: typography.body,
    color: colors.textSecondary,
    textAlign: 'center' as const,
    marginTop: spacing.xl,
  },
  emptyState: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingVertical: spacing.xl * 2,
    gap: spacing.md,
  },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.xs,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.chipSelectedBg,
  },
  chipText: {
    fontSize: typography.small,
    color: colors.text,
  },
  chipTextSelected: {
    color: colors.primary,
    fontWeight: '600' as const,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary + '20',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  avatarText: {
    fontSize: typography.body,
    fontWeight: '700' as const,
    color: colors.primary,
  },
  iconButton: {
    padding: spacing.sm,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  badge: {
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    alignSelf: 'flex-start' as const,
  },
  modal: {
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center' as const,
      alignItems: 'center' as const,
    },
    content: {
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      padding: spacing.lg,
      width: '85%',
      maxWidth: 400,
      ...shadows.lg,
    },
  },
  errorContainer: {
    alignItems: 'center' as const,
    marginTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  retryButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
  },
  retryButtonText: {
    color: colors.textInverse,
    fontWeight: '600' as const,
    fontSize: typography.body,
  },
};
