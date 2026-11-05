import React from 'react';
import { View } from 'react-native';
import Skeleton from '../Skeleton';
import { spacing } from '../../theme';

export default function SkeletonBox({ width, height, borderRadius = 8, marginBottom, marginTop, marginHorizontal }: {
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  marginBottom?: number;
  marginTop?: number;
  marginHorizontal?: number;
}) {
  return (
    <Skeleton width={width} height={height} borderRadius={borderRadius} marginBottom={marginBottom} marginTop={marginTop} marginHorizontal={marginHorizontal} />
  );
}
