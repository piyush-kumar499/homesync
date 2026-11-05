import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, shadows, spacing } from '../../theme';

interface SkeletonListScreenProps {
  count?: number;
}

export default function SkeletonListScreen({ count = 6 }: SkeletonListScreenProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 8, padding: 16, backgroundColor: colors.cardBackground, borderRadius: 16, height: 88, ...shadows.sm }}>
          <Skeleton width={44} height={44} borderRadius={12} marginRight={16} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="65%" height={16} borderRadius={6} />
            <Skeleton width="40%" height={12} borderRadius={6} />
          </View>
        </View>
      ))}
    </>
  );
}
