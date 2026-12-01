import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { User } from '@supabase/supabase-js';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { fetchProfileStats, type ProfileStats } from '@/lib/api/profile';
import { supabase, toApiError } from '@/lib/supabase';

// 四季看板娘横幅图：按当前月份选图（3~5 春 / 6~8 夏 / 9~11 秋 / 12~2 冬）
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MASCOT_SPRING = require('@/assets/images/mascot-spring.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MASCOT_SUMMER = require('@/assets/images/mascot-summer.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MASCOT_AUTUMN = require('@/assets/images/mascot-autumn.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MASCOT_WINTER = require('@/assets/images/mascot-winter.jpg');

function mascotSource(): number {
  const month = new Date().getMonth() + 1;
  if (month >= 3 && month <= 5) return MASCOT_SPRING;
  if (month >= 6 && month <= 8) return MASCOT_SUMMER;
  if (month >= 9 && month <= 11) return MASCOT_AUTUMN;
  return MASCOT_WINTER;
}

// 统计行四列：字段与展示名一一对应
const STAT_ITEMS: { key: keyof ProfileStats; label: string }[] = [
  { key: 'owned', label: '已拥有周边' },
  { key: 'wanted', label: '未拥有周边' },
  { key: 'characters', label: '收录人物' },
  { key: 'projects', label: '收录作品' },
];

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  // 顶部避让状态栏（Tab 头部已隐藏，内容须从安全区下方开始）
  const insets = useSafeAreaInsets();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  // 收藏档案统计：独立加载，失败可单独重试
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      setStats(await fetchProfileStats());
      setStatsError('');
    } catch (raw) {
      setStatsError(toApiError(raw).message);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    loadStats();
  }, [loadStats]);

  const handleLogout = async () => {
    // 防重锁：登出中禁止重复触发；失败时解锁允许重试
    if (signingOut) return;
    setSigningOut(true);
    setError('');
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      router.replace('/login');
    } catch (raw) {
      setError(toApiError(raw).message);
      setSigningOut(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-mist dark:bg-night">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  // 头像：取 auth 元数据里的 avatar_url，无则灰底占位
  const metaAvatar = user?.user_metadata?.avatar_url;
  const avatarUrl = typeof metaAvatar === 'string' && metaAvatar.length > 0 ? metaAvatar : null;

  return (
    <View className="flex-1 bg-mist dark:bg-night">
      <ScrollView
        contentContainerClassName="px-4 pb-6 gap-3"
        contentContainerStyle={{ paddingTop: insets.top + 16 }}
        showsVerticalScrollIndicator={false}>
        {/* 页头：大标题 + 副标题（右上角不放设置按钮，无对应功能） */}
        <Text className="text-[28px] leading-8 font-bold text-ink dark:text-snow">我的收藏</Text>
        <Text className="text-sm leading-5 -mt-1 text-muted dark:text-muteddark">你的收藏档案</Text>

        {/* 档案卡：头像 + 登录邮箱 + 退出登录 */}
        <View className="rounded-2xl p-3.5 bg-white dark:bg-panel">
          <View className="flex-row items-center gap-3">
            {avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={{ width: 64, height: 64, borderRadius: 32 }}
                contentFit="cover"
              />
            ) : (
              <View className="w-16 h-16 rounded-[32px] items-center justify-center bg-lilacdeep dark:bg-panelhi">
                <Ionicons name="person" size={28} color={palette.icon} />
              </View>
            )}
            <View className="flex-1 min-w-0">
              <Text
                numberOfLines={2}
                className="text-[15px] leading-[21px] font-semibold text-ink dark:text-snow">
                {user?.email ?? '未知账号'}
              </Text>
            </View>
            <Pressable
              className={`rounded-lg px-3 py-2 items-center justify-center bg-danger${
                signingOut ? ' opacity-50' : ''
              }`}
              disabled={signingOut}
              onPress={handleLogout}>
              {signingOut ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text className="text-white text-[13px] font-semibold">退出登录</Text>
              )}
            </Pressable>
          </View>
          {error.length > 0 && <Text className="text-danger text-sm leading-5 mt-2">{error}</Text>}
        </View>

        {/* 统计行：已拥有周边 / 未拥有周边 / 收录人物 / 收录作品 */}
        <View className="rounded-2xl p-3.5 bg-white dark:bg-panel">
          {statsLoading ? (
            <ActivityIndicator className="py-3" color={palette.tint} />
          ) : statsError.length > 0 ? (
            <View className="items-center gap-3 py-2">
              <Text className="text-danger text-sm leading-5 mt-2">{statsError}</Text>
              <Pressable
                className="rounded-lg px-5 py-2 bg-grape dark:bg-grapedark"
                onPress={loadStats}>
                <Text className="text-white font-semibold">重试</Text>
              </Pressable>
            </View>
          ) : (
            <View className="flex-row justify-between">
              {STAT_ITEMS.map((s) => (
                <View key={s.key} className="flex-1 items-center gap-1">
                  <Text className="text-[22px] leading-7 font-bold text-grape dark:text-grapedark">
                    {stats?.[s.key] ?? 0}
                  </Text>
                  <Text className="text-[11px] leading-[15px] text-muted dark:text-muteddark">
                    {s.label}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 四季看板娘横幅：左侧文案 + 右侧当季图 */}
        <View className="rounded-2xl p-3 flex-row items-center gap-3 bg-lilac dark:bg-panel">
          <View className="flex-1">
            <Text className="text-base leading-[22px] font-bold text-ink dark:text-snow">
              今天也要快乐收集
            </Text>
          </View>
          <Image
            source={mascotSource()}
            style={{ width: 110, height: 96, borderRadius: 12 }}
            contentFit="cover"
          />
        </View>
      </ScrollView>
    </View>
  );
}
