import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, spacing, shadows } from '../../theme';

export default function SkeletonDashboardStats() {
  return (
    <View style={{ paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[0, 1, 2, 3].map(i => (
          <View key={i} style={{ width: '48%', padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: 16, borderLeftWidth: 3, borderLeftColor: colors.border, ...shadows.sm, gap: 6 }}>
            <Skeleton width={36} height={36} borderRadius={10} />
            <Skeleton width="60%" height={12} borderRadius={6} />
            <Skeleton width="70%" height={24} borderRadius={8} />
          </View>
        ))}
      </View>
    </View>
  );
}
