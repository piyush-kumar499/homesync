import React from 'react';
import Skeleton from '../Skeleton';

interface SkeletonImageProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
}

export default function SkeletonImage({ width = '100%', height = 200, borderRadius = 12 }: SkeletonImageProps) {
  return <Skeleton width={width as any} height={height} borderRadius={borderRadius} />;
}
