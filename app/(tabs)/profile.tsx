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
import { SafeAreaView } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSession } from '@/hooks/use-session';
import { Colors } from '@/constants/theme';
import { fetchProfileStats, type ProfileStats } from '@/lib/api/profile';
import { fetchMascotGallery } from '@/lib/api/mascot';
import { supabase, toApiError } from '@/lib/supabase';

// 看板娘图库：每季一个图池，进页面时从当季池里随机选一张（3~5 春 / 6~8 夏 / 9~11 秋 / 12~2 冬）
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MASCOT_SPRING = require('@/assets/images/mascot-spring.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MASCOT_AUTUMN = require('@/assets/images/mascot-autumn.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MASCOT_WINTER = require('@/assets/images/mascot-winter.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MIRA_SUMMER_1 = require('@/assets/images/mira-summer-swimsuit1.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MIRA_SUMMER_2 = require('@/assets/images/mira-summer-swimsuit2.jpg');

// 有新的看板娘图直接往对应季度的池子里加即可
const MASCOT_POOLS: Record<'spring' | 'summer' | 'autumn' | 'winter', number[]> = {
  spring: [MASCOT_SPRING],
  summer: [MIRA_SUMMER_1, MIRA_SUMMER_2],
  autumn: [MASCOT_AUTUMN],
  winter: [MASCOT_WINTER],
};

function mascotSource(): number {
  const month = new Date().getMonth() + 1;
  const season =
    month >= 3 && month <= 5 ? 'spring' :
    month >= 6 && month <= 8 ? 'summer' :
    month >= 9 && month <= 11 ? 'autumn' : 'winter';
  const pool = MASCOT_POOLS[season];
  return pool[Math.floor(Math.random() * pool.length)];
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

  // 登录态来自全局订阅；游客浏览时本页展示登录引导卡
  const session = useSession();
  const user = session?.user ?? null;
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  // 看板娘横幅：优先远端更衣室随机一张，失败/为空时降级到本地四季图池
  const [mascotImage] = useState(() => mascotSource());
  const [remoteBanner, setRemoteBanner] = useState<string | null>(null);
  const [galleryCount, setGalleryCount] = useState<number | null>(null);
  const [seriesCount, setSeriesCount] = useState(0);

  // 更衣室远端图：横幅是装饰位，失败静默降级，不弹错误
  const loadMascot = useCallback(async () => {
    try {
      const list = await fetchMascotGallery();
      setGalleryCount(list.length);
      setSeriesCount(new Set(list.map((r) => r.series).filter(Boolean)).size);
      const withUrl = list.filter((r) => r.url);
      if (withUrl.length) {
        const pick = withUrl[Math.floor(Math.random() * withUrl.length)];
        setRemoteBanner(pick.url);
      }
    } catch {
      // 静默：保留本地图池
    }
  }, []);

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
    loadStats();
    loadMascot();
  }, [loadStats, loadMascot]);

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

  // 头像：取 auth 元数据里的 avatar_url，无则灰底占位
  const metaAvatar = user?.user_metadata?.avatar_url;
  const avatarUrl = typeof metaAvatar === 'string' && metaAvatar.length > 0 ? metaAvatar : null;

  return (
    <View className="flex-1 bg-background">
      {/* Tab 头部已隐藏，SafeAreaView 负责顶部避让状态栏 */}
      <SafeAreaView edges={['top']} className="flex-1">
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-3 px-4 pb-6 pt-4"
          showsVerticalScrollIndicator={false}>
          {/* 页头：大标题 + 副标题（右上角不放设置按钮，无对应功能） */}
          <Text className="text-[28px] leading-9 font-bold text-ink">我的收藏</Text>
          <Text className="-mt-1 text-[14px] leading-5 text-muted">你的收藏档案</Text>

          {user ? (
            <>
              {/* 档案卡：头像 + 登录邮箱 + 退出登录 */}
              <View className="rounded-2xl bg-surface p-3.5">
                <View className="flex-row items-center gap-3">
                  {avatarUrl ? (
                    <Image source={{ uri: avatarUrl }} className="h-16 w-16 rounded-full" contentFit="cover" />
                  ) : (
                    <View className="h-16 w-16 items-center justify-center rounded-full bg-badge-strong">
                      <Ionicons name="person" size={28} color={palette.icon} />
                    </View>
                  )}
                  <View className="min-w-0 flex-1">
                    <Text numberOfLines={2} className="text-[15px] leading-[21px] font-semibold text-ink">
                      {user.email ?? '未知账号'}
                    </Text>
                  </View>
                  <Pressable
                    className={
                      signingOut
                        ? 'items-center justify-center rounded-lg bg-danger px-3 py-2 opacity-50'
                        : 'items-center justify-center rounded-lg bg-danger px-3 py-2'
                    }
                    disabled={signingOut}
                    onPress={handleLogout}>
                    {signingOut ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text className="text-[13px] font-semibold text-white">退出登录</Text>
                    )}
                  </Pressable>
                </View>
                {error.length > 0 && <Text className="mt-2 text-[14px] leading-5 text-danger">{error}</Text>}
              </View>

              {/* 统计行：已拥有周边 / 未拥有周边 / 收录人物 / 收录作品 */}
              <View className="rounded-2xl bg-surface p-3.5">
                {statsLoading ? (
                  <ActivityIndicator className="py-3" color={palette.tint} />
                ) : statsError.length > 0 ? (
                  <View className="items-center gap-3 py-2">
                    <Text className="text-[14px] leading-5 text-danger">{statsError}</Text>
                    <Pressable className="rounded-lg bg-tint px-5 py-2" onPress={loadStats}>
                      <Text className="font-semibold text-white">重试</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View className="flex-row justify-between">
                    {STAT_ITEMS.map((s) => (
                      <View key={s.key} className="flex-1 items-center gap-1">
                        <Text className="text-[22px] leading-7 font-bold text-tint">{stats?.[s.key] ?? 0}</Text>
                        <Text className="text-[11px] leading-[15px] text-muted">{s.label}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </>
          ) : (
            /* 游客浏览：登录引导卡（统计卡同步隐藏，列表页可直接看到总量） */
            <View className="rounded-2xl bg-surface p-3.5">
              <View className="flex-row items-center gap-3">
                <View className="h-16 w-16 items-center justify-center rounded-full bg-badge-strong">
                  <Ionicons name="person" size={28} color={palette.icon} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="text-[15px] leading-[21px] font-semibold text-ink">游客浏览中</Text>
                  <Text className="text-[13px] leading-[18px] text-muted">登录后可管理收藏档案</Text>
                </View>
                <Pressable
                  className="items-center justify-center rounded-lg bg-tint px-3 py-2"
                  onPress={() => router.push('/login')}>
                  <Text className="text-[13px] font-semibold text-white">去登录</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* 四季看板娘横幅：左侧文案 + 右侧当季图（远端更衣室优先，本地池兜底） */}
          <View className="flex-row items-center gap-3 rounded-2xl bg-chip p-3">
            <View className="flex-1">
              <Text className="text-base leading-[22px] font-bold text-ink">今天也要快乐收集</Text>
            </View>
            <Image
              source={remoteBanner ? { uri: remoteBanner } : mascotImage}
              className="h-24 w-[110px] rounded-xl"
              contentFit="cover"
              contentPosition="top"
            />
          </View>

          {/* 星遥的更衣室入口：画廊页（远端 mascot_pic 只读同步） */}
          <Pressable
            className="flex-row items-center gap-3 rounded-2xl bg-surface p-3.5"
            onPress={() => router.push('/mascot')}>
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-badge-strong">
              <Ionicons name="images" size={22} color={palette.tint} />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="text-[15px] leading-[21px] font-semibold text-ink">星遥的更衣室</Text>
              <Text className="text-[12px] leading-4 text-muted">
                {galleryCount === null
                  ? '去看看星遥的新装'
                  : seriesCount > 0
                    ? `星遥有 ${galleryCount} 套装扮 · ${seriesCount} 个合集`
                    : `星遥有 ${galleryCount} 套装扮`}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.icon} />
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
