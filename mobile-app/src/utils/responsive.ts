import { Dimensions, PixelRatio, Platform } from 'react-native';

const { width, height } = Dimensions.get('window');
const guidelineBaseWidth = 375;
const guidelineBaseHeight = 812;

export function scale(size: number): number {
  const scaled = (width / guidelineBaseWidth) * size;
  return PixelRatio.roundToNearestPixel(scaled);
}

export function verticalScale(size: number): number {
  const scaled = (height / guidelineBaseHeight) * size;
  return PixelRatio.roundToNearestPixel(scaled);
}

export function moderateScale(size: number, factor = 0.5): number {
  const scaled = size + (scale(size) - size) * factor;
  return PixelRatio.roundToNearestPixel(scaled);
}

export function fontScale(size: number): number {
  if (Platform.OS === 'web') return size;
  return moderateScale(size, 0.3);
}
