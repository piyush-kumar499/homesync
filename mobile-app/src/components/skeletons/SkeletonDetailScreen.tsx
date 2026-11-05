import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { colors, spacing, shadows } from '../../theme';

interface SkeletonDetailScreenProps {
  hasImage?: boolean;
}

export default function SkeletonDetailScreen({ hasImage }: SkeletonDetailScreenProps) {
  return (
    <View style={{ margin: spacing.md, gap: spacing.md }}>
      <View style={{ padding: spacing.xl, backgroundColor: colors.headerBackground, borderRadius: 20, alignItems: 'center', gap: 8, ...shadows.lg }}>
        <Skeleton width={100} height={12} borderRadius={6} />
        <Skeleton width="40%" height={40} borderRadius={10} />
        <Skeleton width={120} height={28} borderRadius={14} />
      </View>

      <View style={{ padding: spacing.lg, backgroundColor: colors.cardBackground, borderRadius: 20, gap: 16, ...shadows.md }}>
        {[1, 2, 3, 4, 5].map(i => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingBottom: 12, borderBottomWidth: i < 5 ? 1 : 0, borderBottomColor: colors.border }}>
            <Skeleton width={16} height={16} borderRadius={4} />
            <View style={{ flex: 1, gap: 4 }}>
              <Skeleton width="30%" height={12} borderRadius={6} />
              <Skeleton width="55%" height={16} borderRadius={6} />
            </View>
          </View>
        ))}

        {hasImage && (
          <>
            <Skeleton width={80} height={12} borderRadius={6} marginTop={8} />
            <Skeleton width="100%" height={200} borderRadius={12} />
          </>
        )}
      </View>
    </View>
  );
}
