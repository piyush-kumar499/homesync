import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, spacing, shadows } from '../../theme';

interface SkeletonAnnouncementsProps {
  count?: number;
}

export default function SkeletonAnnouncements({ count = 4 }: SkeletonAnnouncementsProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ marginHorizontal: spacing.md, marginBottom: spacing.sm, padding: spacing.md, backgroundColor: colors.cardBackground, borderRadius: 16, gap: 12, ...shadows.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Skeleton width={36} height={36} borderRadius={18} />
            <View style={{ flex: 1, gap: 4 }}>
              <Skeleton width="35%" height={14} borderRadius={6} />
              <Skeleton width="25%" height={10} borderRadius={6} />
            </View>
          </View>
          <Skeleton width="100%" height={14} borderRadius={6} />
          <Skeleton width="85%" height={14} borderRadius={6} />
        </View>
      ))}
    </>
  );
}
