import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, shadows } from '../../theme';

interface SkeletonMemberListProps {
  count?: number;
}

export default function SkeletonMemberList({ count = 6 }: SkeletonMemberListProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 8, padding: 16, backgroundColor: colors.cardBackground, borderRadius: 16, borderLeftWidth: 3, borderLeftColor: colors.border, height: 76, ...shadows.sm }}>
          <Skeleton width={44} height={44} borderRadius={22} marginRight={16} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="45%" height={16} borderRadius={6} />
            <Skeleton width="30%" height={12} borderRadius={6} />
          </View>
        </View>
      ))}
    </>
  );
}
