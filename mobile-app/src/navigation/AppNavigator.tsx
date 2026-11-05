import React, { useEffect, useState } from 'react';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, Text, TouchableOpacity, StyleSheet, BackHandler } from 'react-native';
import Animated, { useSharedValue, useAnimatedProps, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/authStore';
import { colors, spacing } from '../theme';
import ProfileDropdown from '../components/ProfileDropdown';
import NotificationBell from '../components/NotificationBell';
import LoginScreen from '../screens/LoginScreen';
import OTPScreen from '../screens/OTPScreen';
import OwnerRegisterScreen from '../screens/OwnerRegisterScreen';
import JoinFamilyScreen from '../screens/JoinFamilyScreen';
import ForgotPinScreen from '../screens/ForgotPinScreen';
import SetNewPinScreen from '../screens/SetNewPinScreen';
import JoinConfirmationScreen from '../screens/JoinConfirmationScreen';
import JoinRequestsScreen from '../screens/JoinRequestsScreen';
import ProfileScreen from '../screens/ProfileScreen';
import HouseholdScreen from '../screens/HouseholdScreen';
import HomeScreen from '../screens/HomeScreen';
import ExpensesScreen from '../screens/ExpensesScreen';
import ExpenseDetailScreen from '../screens/ExpenseDetailScreen';
import AddExpenseScreen from '../screens/AddExpenseScreen';
import SettlementsScreen from '../screens/SettlementsScreen';
import BillsScreen from '../screens/BillsScreen';
import AddBillScreen from '../screens/AddBillScreen';
import TasksScreen from '../screens/TasksScreen';
import AddTaskScreen from '../screens/AddTaskScreen';
import MedicinesScreen from '../screens/MedicinesScreen';
import AddMedicineScreen from '../screens/AddMedicineScreen';
import MedicineDetailScreen from '../screens/MedicineDetailScreen';
import TaskDetailScreen from '../screens/TaskDetailScreen';
import BillDetailScreen from '../screens/BillDetailScreen';
import EditBillScreen from '../screens/EditBillScreen';
import EditTaskScreen from '../screens/EditTaskScreen';
import EditExpenseScreen from '../screens/EditExpenseScreen';
import EditMedicineScreen from '../screens/EditMedicineScreen';
import AnnouncementsScreen from '../screens/AnnouncementsScreen';
import AnnouncementDetailScreen from '../screens/AnnouncementDetailScreen';
import CalendarScreen from '../screens/CalendarScreen';
import SettingsScreen from '../screens/SettingsScreen';
import AddMemberScreen from '../screens/AddMemberScreen';
import MemberEditScreen from '../screens/MemberEditScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import TransferOwnershipScreen from '../screens/TransferOwnershipScreen';
import ActivityLogScreen from '../screens/ActivityLogScreen';
import NotificationPreferencesScreen from '../screens/NotificationPreferencesScreen';
import ExportDataScreen from '../screens/ExportDataScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_LABELS: Record<string, string> = {
  Home: 'Home',
  Expenses: 'Expenses',
  Bills: 'Bills',
  Tasks: 'Tasks',
  Health: 'Health',
  Board: 'Board',
  Calendar: 'Calendar',
};

const TAB_ICONS_FILLED: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: 'home',
  Expenses: 'wallet',
  Bills: 'receipt',
  Tasks: 'checkmark-circle',
  Health: 'medkit',
  Board: 'megaphone',
  Calendar: 'calendar',
};

const TAB_ICONS_OUTLINE: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: 'home-outline',
  Expenses: 'wallet-outline',
  Bills: 'receipt-outline',
  Tasks: 'checkmark-circle-outline',
  Health: 'medkit-outline',
  Board: 'megaphone-outline',
  Calendar: 'calendar-outline',
};

/* ─── SVG Dome Path Builder ─── */
const BAR_H = 52;
const DOME_R = 22;

function buildDomePath(cx: number, W: number): string {
  'worklet';
  const r = DOME_R;
  let d = `M0 0 Q8 0 8 4 L${cx - r - 10} 4`;
  d += ` C ${cx - r} 4 ${cx - r} 18 ${cx} 18`;
  d += ` C ${cx + r} 18 ${cx + r} 4 ${cx + r + 10} 4`;
  d += ` L${W - 8} 4 Q${W - 8} 0 ${W} 0 L${W} ${BAR_H} L0 ${BAR_H} Z`;
  return d;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/* ─── Custom Tab Bar (SVG dome + icons) ─── */
function CustomTabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();
  const [barW, setBarW] = useState(0);
  const sharedW = useSharedValue(0);
  const total = state.routes.length;
  const activeIdx = state.index;
  const animCx = useSharedValue(0);

  useEffect(() => {
    if (barW > 0) {
      const slot = barW / total;
      animCx.value = withTiming(slot * activeIdx + slot / 2, { duration: 200 });
    }
  }, [barW, activeIdx]);

  const pathProps = useAnimatedProps(() => ({
    d: buildDomePath(animCx.value, sharedW.value),
  }));

  return (
    <View style={[tabDomeStyles.wrapper, { paddingBottom: insets.bottom }]}>
      <View style={tabDomeStyles.container}>
        <View
          style={tabDomeStyles.barArea}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            sharedW.value = w;
            setBarW(w);
            const newSlot = w / total;
            animCx.value = newSlot * activeIdx + newSlot / 2;
          }}
        >
          {barW > 0 && (
            <Svg width={barW} height={BAR_H} style={tabDomeStyles.svg}>
              <AnimatedPath animatedProps={pathProps} fill="#fff" stroke={colors.border} strokeWidth={1} />
            </Svg>
          )}
          <View style={tabDomeStyles.tabsRow}>
            {state.routes.map((route: any, index: number) => {
              const isFocused = state.index === index;
              const label = TAB_LABELS[route.name] || route.name;
              const iconName = isFocused
                ? (TAB_ICONS_FILLED[route.name] || 'ellipse')
                : (TAB_ICONS_OUTLINE[route.name] || 'ellipse-outline');

              const onPress = () => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!isFocused && !event.defaultPrevented) {
                  navigation.navigate(route.name, route.params);
                }
              };

              const onLongPress = () => {
                navigation.emit({ type: 'tabLongPress', target: route.key });
              };

              return (
                <TouchableOpacity
                  key={route.key}
                  accessibilityRole="button"
                  accessibilityState={isFocused ? { selected: true } : {}}
                  onPress={onPress}
                  onLongPress={onLongPress}
                  style={tabDomeStyles.tabItem}
                  activeOpacity={0.7}
                >
                  {isFocused ? (
                    <>
                      <Text style={tabDomeStyles.activeLabel}>{label}</Text>
                      <View style={tabDomeStyles.activeCircle}>
                        <Ionicons name={iconName} size={20} color="#fff" />
                      </View>
                    </>
                  ) : (
                    <Ionicons name={iconName} size={24} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

function HeaderRight() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: spacing.sm }}>
      <NotificationBell />
      <ProfileDropdown />
    </View>
  );
}

function MainTabs() {
  const user = useAuthStore((s) => s.user);
  const restricted = user?.role === 'restricted_member';

  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={({ route }) => ({
        tabBarHideOnKeyboard: true,
        tabBarStyle: { backgroundColor: 'transparent', borderTopWidth: 0, elevation: 0, shadowOpacity: 0 },
        headerStyle: { backgroundColor: colors.headerBackground, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 4 },
        headerTintColor: '#fff',
        headerTitleStyle: { fontSize: 18, fontWeight: '600' as const },
        headerTitleAlign: 'center' as const,
        headerRight: () => <HeaderRight />,
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'HomeSync' }} />
      {!restricted && <Tab.Screen name="Expenses" component={ExpensesScreen} options={{ title: 'Expenses' }} />}
      {!restricted && <Tab.Screen name="Bills" component={BillsScreen} options={{ title: 'Bills' }} />}
      <Tab.Screen name="Tasks" component={TasksScreen} options={{ title: 'Tasks' }} />
      <Tab.Screen name="Health" component={MedicinesScreen} options={{ title: 'Health' }} />
      <Tab.Screen name="Board" component={AnnouncementsScreen} options={{ title: 'Board' }} />
      <Tab.Screen name="Calendar" component={CalendarScreen} options={{ title: 'Calendar' }} />
    </Tab.Navigator>
  );
}

const tabDomeStyles = StyleSheet.create({
  wrapper: {
    backgroundColor: 'transparent',
  },
  container: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  barArea: {
    height: BAR_H,
    position: 'relative',
  },
  svg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  tabsRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: BAR_H,
    flexDirection: 'row',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 6,
    height: BAR_H,
  },
  activeLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.primary,
    marginBottom: 1,
    lineHeight: 10,
  },
  activeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const defaultScreenOptions = {
  headerStyle: { backgroundColor: colors.headerBackground, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 4 },
  headerTintColor: '#fff',
  headerTitleStyle: { fontSize: 18, fontWeight: '600' as const },
  headerTitleAlign: 'center' as const,
  headerRight: () => <HeaderRight />,
};

export default function AppNavigator() {
  const { isAuthenticated, user } = useAuthStore();
  const navigationRef = useNavigationContainerRef();

  useEffect(() => {
    const onBackPress = () => {
      if (navigationRef.canGoBack()) return false;
      BackHandler.exitApp();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [navigationRef]);

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={defaultScreenOptions}>
        {!isAuthenticated ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen as any} options={{ title: 'HomeSync' }} />
            <Stack.Screen name="OwnerRegister" component={OwnerRegisterScreen as any} options={{ title: 'Register' }} />
            <Stack.Screen name="JoinFamily" component={JoinFamilyScreen as any} options={{ title: 'Join a Family' }} />
            <Stack.Screen name="OTP" component={OTPScreen as any} options={{ title: 'Verify Email' }} />
            <Stack.Screen name="ForgotPin" component={ForgotPinScreen as any} options={{ title: 'Reset PIN' }} />
            <Stack.Screen name="SetNewPin" component={SetNewPinScreen as any} options={{ title: 'New PIN' }} />
            <Stack.Screen name="JoinConfirmation" component={JoinConfirmationScreen as any} options={{ title: 'Request Sent', headerLeft: () => null }} />
          </>
        ) : !user?.householdId ? (
          <>
            <Stack.Screen name="Profile" component={ProfileScreen as any} options={{ title: 'Your Profile' }} />
            <Stack.Screen name="Household" component={HouseholdScreen as any} options={{ title: 'Household' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs as any} options={{ headerShown: false }} />
            <Stack.Screen name="ExpenseDetail" component={ExpenseDetailScreen as any} options={{ title: 'Expense Details' }} />
            <Stack.Screen name="AddExpense" component={AddExpenseScreen as any} options={{ title: 'Add Expense' }} />
            <Stack.Screen name="Settlements" component={SettlementsScreen as any} options={{ title: 'Settle Up' }} />
            <Stack.Screen name="AddBill" component={AddBillScreen as any} options={{ title: 'Add Bill' }} />
            <Stack.Screen name="AddTask" component={AddTaskScreen as any} options={{ title: 'Add Task' }} />
            <Stack.Screen name="AddMedicine" component={AddMedicineScreen as any} options={{ title: 'Add Medicine' }} />
            <Stack.Screen name="EditBill" component={EditBillScreen as any} options={{ title: 'Edit Bill' }} />
            <Stack.Screen name="EditTask" component={EditTaskScreen as any} options={{ title: 'Edit Task' }} />
            <Stack.Screen name="EditExpense" component={EditExpenseScreen as any} options={{ title: 'Edit Expense' }} />
            <Stack.Screen name="EditMedicine" component={EditMedicineScreen as any} options={{ title: 'Edit Medicine' }} />
            <Stack.Screen name="BillDetail" component={BillDetailScreen as any} options={{ title: 'Bill Details' }} />
            <Stack.Screen name="TaskDetail" component={TaskDetailScreen as any} options={{ title: 'Task Details' }} />
            <Stack.Screen name="MedicineDetail" component={MedicineDetailScreen as any} options={{ title: 'Health Details' }} />
            <Stack.Screen name="AnnouncementDetail" component={AnnouncementDetailScreen as any} options={{ title: 'Announcement' }} />
            <Stack.Screen name="Settings" component={SettingsScreen as any} options={{ title: 'Settings' }} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen as any} options={{ title: 'Edit Profile' }} />
            <Stack.Screen name="AddMember" component={AddMemberScreen as any} options={{ title: 'Add Member' }} />
            <Stack.Screen name="MemberEdit" component={MemberEditScreen as any} options={{ title: 'Edit Member' }} />
            <Stack.Screen name="Household" component={HouseholdScreen as any} options={{ title: 'Household' }} />
            <Stack.Screen name="JoinRequests" component={JoinRequestsScreen as any} options={{ title: 'Join Requests' }} />
            <Stack.Screen name="TransferOwnership" component={TransferOwnershipScreen as any} options={{ title: 'Transfer Ownership' }} />
            <Stack.Screen name="ActivityLog" component={ActivityLogScreen as any} options={{ title: 'Activity Log' }} />
            <Stack.Screen name="NotificationPreferences" component={NotificationPreferencesScreen as any} options={{ title: 'Notification Settings' }} />
            <Stack.Screen name="ExportData" component={ExportDataScreen as any} options={{ title: 'Export Data' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
