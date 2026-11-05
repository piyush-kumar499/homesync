import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, spacing, shadows } from '../../theme';

interface SkeletonNotificationsProps {
  count?: number;
}

export default function SkeletonNotifications({ count = 5 }: SkeletonNotificationsProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8 }}>
          <Skeleton width={36} height={36} borderRadius={10} />
          <View style={{ flex: 1, gap: 4 }}>
            <Skeleton width="65%" height={14} borderRadius={6} />
            <Skeleton width="90%" height={12} borderRadius={6} />
            <Skeleton width="20%" height={10} borderRadius={6} />
          </View>
        </View>
      ))}
    </>
  );
}
