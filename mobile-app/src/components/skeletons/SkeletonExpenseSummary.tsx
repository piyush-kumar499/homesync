import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, spacing, shadows } from '../../theme';

export default function SkeletonExpenseSummary() {
  return (
    <View style={{ margin: spacing.md, padding: spacing.lg, backgroundColor: colors.headerBackground, borderRadius: 20, gap: 8, ...shadows.lg }}>
      <Skeleton width={120} height={12} borderRadius={6} />
      <Skeleton width="40%" height={36} borderRadius={10} />
      <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.15)', marginVertical: 8 }} />
      {[1, 2, 3].map(i => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Skeleton width={28} height={28} borderRadius={8} />
          <Skeleton width="35%" height={12} borderRadius={6} />
        </View>
      ))}
    </View>
  );
}
