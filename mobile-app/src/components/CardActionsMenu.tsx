import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, shadows, borderRadius, iconSize } from '../theme';

interface ActionItem {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
}

interface CardActionsMenuProps {
  visible: boolean;
  onClose: () => void;
  actions: ActionItem[];
  anchorRect?: { x: number; y: number; width: number; height: number };
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const MENU_WIDTH = 180;

export default function CardActionsMenu({ visible, onClose, actions, anchorRect }: CardActionsMenuProps) {
  const menuStyle = anchorRect ? (() => {
    const MENU_HEIGHT = actions.length * 48 + 16;
    const spaceBelow = SCREEN_HEIGHT - (anchorRect.y + anchorRect.height);
    const openAbove = spaceBelow < MENU_HEIGHT + 16;
    const top = openAbove
      ? Math.max(8, anchorRect.y - MENU_HEIGHT - 2)
      : anchorRect.y + anchorRect.height + 2;
    return {
      position: 'absolute' as const,
      top,
      left: Math.max(8, Math.min(anchorRect.x + anchorRect.width - MENU_WIDTH, SCREEN_WIDTH - MENU_WIDTH - 8)),
    };
  })() : {};

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={[styles.menu, menuStyle]}>
          {actions.map((action, index) => (
            <TouchableOpacity
              key={index}
              style={[styles.menuItem, index < actions.length - 1 && styles.menuItemBorder]}
              onPress={() => { onClose(); setTimeout(() => action.onPress(), 200); }}
            >
              <Ionicons name={action.icon} size={iconSize.sm} color={action.color || colors.primary} />
              <Text style={[styles.menuItemText, { color: action.color || colors.text }]}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'transparent' },
  menu: { backgroundColor: '#fff', borderRadius: borderRadius.lg, paddingVertical: spacing.xs, width: MENU_WIDTH, ...(shadows as any).lg },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm },
  menuItemBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  menuItemText: { fontSize: typography.body, fontWeight: '500' },
});
