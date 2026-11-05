import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, spacing, shadows } from '../../theme';

export default function SkeletonCalendar() {
  return (
    <View>
      <View style={{ margin: spacing.md, borderRadius: 16, backgroundColor: colors.cardBackground, overflow: 'hidden', ...shadows.md }}>
        <Skeleton width="100%" height={320} borderRadius={0} />
      </View>
      <View style={{ paddingHorizontal: spacing.md, marginBottom: spacing.sm }}>
        <Skeleton width="40%" height={20} borderRadius={8} />
      </View>
      {[1, 2, 3].map(i => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: 12, borderLeftWidth: 3, borderLeftColor: colors.border, gap: 8, height: 64, ...shadows.sm }}>
          <Skeleton width={18} height={18} borderRadius={4} />
          <View style={{ flex: 1, gap: 4 }}>
            <Skeleton width="50%" height={14} borderRadius={6} />
            <Skeleton width="30%" height={10} borderRadius={6} />
          </View>
        </View>
      ))}
    </View>
  );
}
