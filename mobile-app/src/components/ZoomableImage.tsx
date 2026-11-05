import React, { useRef } from 'react';
import { Animated, PanResponder, Dimensions, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { iconSize } from '../theme';

interface ZoomableImageProps {
  uri: string;
  onClose: () => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

export default function ZoomableImage({ uri, onClose }: ZoomableImageProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;

  const state = useRef({ scale: 1, tx: 0, ty: 0, initialDist: 0, lastPan: { x: 0, y: 0 } });

  const getDistance = (touches: any[]) => {
    const dx = touches[0].pageX - touches[1].pageX;
    const dy = touches[0].pageY - touches[1].pageY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        state.current.lastPan = { x: state.current.tx, y: state.current.ty };
      },
      onPanResponderMove: (evt, gestureState) => {
        const touches = (evt.nativeEvent as any).touches;
        if (touches?.length >= 2) {
          const dist = getDistance(touches);
          if (state.current.initialDist === 0) {
            state.current.initialDist = dist;
            return;
          }
          const newScale = Math.max(0.5, Math.min(5, state.current.scale * (dist / state.current.initialDist)));
          scale.setValue(newScale);
        } else if (touches?.length === 1 && state.current.scale > 1) {
          const tx = state.current.lastPan.x + gestureState.dx / state.current.scale;
          const ty = state.current.lastPan.y + gestureState.dy / state.current.scale;
          translateX.setValue(tx);
          translateY.setValue(ty);
        }
      },
      onPanResponderRelease: () => {
        const currentScale = (scale as any).__getValue();
        state.current.scale = currentScale;
        state.current.tx = (translateX as any).__getValue();
        state.current.ty = (translateY as any).__getValue();
        state.current.initialDist = 0;
        state.current.lastPan = { x: state.current.tx, y: state.current.ty };
      },
    }),
  ).current;

  const handleDoubleTap = () => {
    const newScale = state.current.scale > 1.5 ? 1 : 3;
    Animated.spring(scale, { toValue: newScale, useNativeDriver: true }).start(() => {
      state.current.scale = newScale;
      if (newScale <= 1) {
        translateX.setValue(0);
        translateY.setValue(0);
        state.current.tx = 0;
        state.current.ty = 0;
      }
      state.current.lastPan = { x: state.current.tx, y: state.current.ty };
    });
  };

  return (
    <Animated.View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }} {...panResponder.panHandlers}>
      <TouchableOpacity onPress={handleDoubleTap} activeOpacity={1} style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Animated.Image
          source={{ uri }}
          style={{
            width: SCREEN_W,
            height: SCREEN_H * 0.8,
            transform: [{ translateX }, { translateY }, { scale }],
          }}
          resizeMode="contain"
        />
      </TouchableOpacity>
      <TouchableOpacity onPress={onClose} style={{ position: 'absolute', top: 50, right: 20 }}>
        <Ionicons name="close-circle" size={iconSize.xl} color="#fff" />
      </TouchableOpacity>
    </Animated.View>
  );
}
