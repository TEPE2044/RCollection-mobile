import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { User } from '@supabase/supabase-js';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { fetchProfileStats, type ProfileStats } from '@/lib/api/profile';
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
  const isDark = colorScheme === 'dark';
  const palette = Colors[colorScheme ?? 'light'];
  // 顶部避让状态栏（Tab 头部已隐藏，内容须从安全区下方开始）
  const insets = useSafeAreaInsets();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  // 看板娘横幅：进页面时选定一张，重渲染不换图
  const [mascotImage] = useState(() => mascotSource());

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
      <ThemedView style={styles.center}>
        <ActivityIndicator size="large" color={palette.tint} />
      </ThemedView>
    );
  }

  // 设计稿配色：白卡片（dark 深紫黑）、看板娘横幅浅紫底
  const cardBg = isDark ? '#1E1B2E' : '#FFFFFF';
  const bannerBg = isDark ? '#1E1B2E' : '#F0EDFA';
  const avatarPlaceholderBg = isDark ? '#2A2540' : '#E4E1F0';
  // 头像：取 auth 元数据里的 avatar_url，无则灰底占位
  const metaAvatar = user?.user_metadata?.avatar_url;
  const avatarUrl = typeof metaAvatar === 'string' && metaAvatar.length > 0 ? metaAvatar : null;

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
        showsVerticalScrollIndicator={false}>
        {/* 页头：大标题 + 副标题（右上角不放设置按钮，无对应功能） */}
        <ThemedText type="title" style={styles.pageTitle}>
          我的收藏
        </ThemedText>
        <ThemedText style={[styles.pageSub, { color: palette.icon }]}>你的收藏档案</ThemedText>

        {/* 档案卡：头像 + 登录邮箱 + 退出登录 */}
        <View style={[styles.card, { backgroundColor: cardBg }]}>
          <View style={styles.profileRow}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatar} contentFit="cover" />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder, { backgroundColor: avatarPlaceholderBg }]}>
                <Ionicons name="person" size={28} color={palette.icon} />
              </View>
            )}
            <View style={styles.profileInfo}>
              <ThemedText numberOfLines={2} style={styles.email}>
                {user?.email ?? '未知账号'}
              </ThemedText>
            </View>
            <Pressable
              style={[styles.logoutButton, signingOut && styles.buttonDisabled]}
              disabled={signingOut}
              onPress={handleLogout}>
              {signingOut ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.logoutText}>退出登录</Text>
              )}
            </Pressable>
          </View>
          {error.length > 0 && <ThemedText style={styles.errorText}>{error}</ThemedText>}
        </View>

        {/* 统计行：已拥有周边 / 未拥有周边 / 收录人物 / 收录作品 */}
        <View style={[styles.card, { backgroundColor: cardBg }]}>
          {statsLoading ? (
            <ActivityIndicator style={styles.statsSpinner} color={palette.tint} />
          ) : statsError.length > 0 ? (
            <View style={styles.statsErrorWrap}>
              <ThemedText style={styles.errorText}>{statsError}</ThemedText>
              <Pressable
                style={[styles.retryButton, { backgroundColor: palette.tint }]}
                onPress={loadStats}>
                <Text style={styles.retryText}>重试</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.statsRow}>
              {STAT_ITEMS.map((s) => (
                <View key={s.key} style={styles.statItem}>
                  <Text style={[styles.statNum, { color: palette.tint }]}>{stats?.[s.key] ?? 0}</Text>
                  <Text style={[styles.statLabel, { color: palette.icon }]}>{s.label}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 四季看板娘横幅：左侧文案 + 右侧当季图 */}
        <View style={[styles.banner, { backgroundColor: bannerBg }]}>
          <View style={styles.bannerTextWrap}>
            <ThemedText style={styles.bannerTitle}>今天也要快乐收集</ThemedText>
          </View>
          <Image source={mascotImage} style={styles.mascot} contentFit="cover" contentPosition="top" />
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 12,
  },
  pageTitle: {
    fontSize: 28,
  },
  pageSub: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: -4,
  },
  card: {
    borderRadius: 16,
    padding: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
  },
  email: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
  },
  logoutButton: {
    backgroundColor: '#d9534f',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  logoutText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  statsSpinner: {
    paddingVertical: 12,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statNum: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 11,
    lineHeight: 15,
  },
  statsErrorWrap: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  banner: {
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  mascot: {
    width: 110,
    height: 96,
    borderRadius: 12,
  },
  errorText: {
    color: '#d9534f',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  retryButton: {
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
});
