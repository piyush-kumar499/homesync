import React from 'react';
import Skeleton from '../Skeleton';

export default function SkeletonCard() {
  return (
    <Skeleton width="100%" height={96} borderRadius={16} marginBottom={8} padding={16} flexDirection="row" alignItems="center">
      <Skeleton width={44} height={44} borderRadius={12} marginRight={16} />
      <Skeleton width="60%" height={16} borderRadius={6} />
    </Skeleton>
  );
}
