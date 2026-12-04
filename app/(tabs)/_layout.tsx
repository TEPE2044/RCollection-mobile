import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { HapticTab } from '@/components/haptic-tab';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  // 游客浏览模式：不再做登录门卫，未登录也能进 Tab 浏览；
  // 管理动作由各页面按登录态拦截（见 hooks/use-session.ts）
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: palette.tint,
        headerShown: false,
        tabBarButton: HapticTab,
        // Tab 栏为 React Navigation 原生 prop，无法走 className：白底（dark 深紫黑），无顶部阴影线
        tabBarStyle: {
          backgroundColor: palette.tabBarBg,
          borderTopColor: 'transparent',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: '周边',
          tabBarIcon: ({ color }) => <Ionicons size={26} name="grid-outline" color={color} />,
        }}
      />
      <Tabs.Screen
        name="characters"
        options={{
          title: '人物',
          tabBarIcon: ({ color }) => <Ionicons size={26} name="people-outline" color={color} />,
        }}
      />
      <Tabs.Screen
        name="projects"
        options={{
          title: '作品',
          tabBarIcon: ({ color }) => <Ionicons size={26} name="film-outline" color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: '我的',
          tabBarIcon: ({ color }) => (
            <Ionicons size={26} name="person-circle-outline" color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
