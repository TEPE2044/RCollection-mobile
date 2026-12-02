import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { Session } from '@supabase/supabase-js';

import { HapticTab } from '@/components/haptic-tab';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { supabase } from '@/lib/supabase';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  // 登录态门卫：未登录一律退回登录页
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
  }, []);

  if (checking) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/login" />;
  }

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
