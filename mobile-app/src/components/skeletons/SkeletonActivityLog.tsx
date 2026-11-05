import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, spacing, shadows } from '../../theme';

interface SkeletonActivityLogProps {
  count?: number;
}

export default function SkeletonActivityLog({ count = 5 }: SkeletonActivityLogProps) {
  return (
    <>
      <View style={{ paddingHorizontal: spacing.md, marginTop: spacing.md, marginBottom: spacing.sm }}>
        <Skeleton width={80} height={14} borderRadius={6} />
      </View>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: 12, gap: 12, height: 64, ...shadows.sm }}>
          <Skeleton width={36} height={36} borderRadius={18} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="60%" height={14} borderRadius={6} />
            <Skeleton width="25%" height={10} borderRadius={6} />
          </View>
        </View>
      ))}
    </>
  );
}
