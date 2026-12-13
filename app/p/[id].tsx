import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoodsGrid } from '@/components/GoodsGrid';
import { HeroHeader } from '@/components/HeroHeader';
import { StateView } from '@/components/StateView';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSession } from '@/hooks/use-session';
import { Colors } from '@/constants/theme';
import { getProject, type ProjectDetail } from '@/lib/api/project';
import { fetchGoodsByProject, type GoodsCard } from '@/lib/api/goods';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const projectId = Number(id);
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [goods, setGoods] = useState<GoodsCard[]>([]);
  const [urlMap, setUrlMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // 游客浏览：编辑入口点击时引导去登录
  const session = useSession();
  const isGuest = !session;

  const load = useCallback(async () => {
    try {
      const detail = await getProject(projectId);
      const collection = await fetchGoodsByProject(projectId);
      // 肖像 + 全部封面一次性批量签名（私有桶，1 小时有效）
      const paths = [
        ...(detail.avatar ? [detail.avatar] : []),
        ...collection.map((g) => g.coverPath).filter((p): p is string => p !== null),
      ];
      setUrlMap(await signedUrls(paths));
      setProject(detail);
      setGoods(collection);
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (Number.isFinite(projectId)) load();
  }, [load, projectId]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background p-4">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0) {
    return (
      <StateView
        text={error}
        tone="error"
        retry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  if (!project) {
    return <StateView text="作品不存在或已被删除" />;
  }

  return (
    <View className="flex-1 bg-background">
      {/* 透明头部会让头图顶进状态栏危险区，保持常规头部使内容从其下方开始 */}
      <Stack.Screen options={{ title: project.name }} />
      <ScrollView contentContainerClassName="gap-3 pb-[5px]">
        {/* 大图头部：肖像满铺 + 名称/关联人物叠加（标签可点，跳对应人物详情） */}
        <HeroHeader
          imageUrl={project.avatar ? urlMap[project.avatar] : undefined}
          title={project.name}
          chips={project.characters.map((c) => ({
            label: c.name,
            onPress: () => router.push(`/c/${c.id}`),
          }))}
        />

        <View className="gap-3 p-3">
          {project.intro ? <Text className="text-[14px] leading-[21px] text-ink">{project.intro}</Text> : null}
          {/* 编辑入口：简介/封面/关联人物统一进编辑页，游客引导去登录 */}
          <View className="rounded-[10px] border border-line px-3.5 py-3">
            <Pressable
              className="flex-row items-center justify-center gap-1.5 rounded-lg bg-chip py-2.5"
              onPress={() => {
                if (isGuest) {
                  router.push('/login');
                  return;
                }
                router.push(`/p/edit?id=${projectId}`);
              }}>
              <Ionicons name="create-outline" size={16} color={palette.tint} />
              <Text className="text-[14px] font-semibold text-tint">编辑作品</Text>
            </Pressable>
          </View>
          <Text className="text-[15px] font-semibold text-ink">周边合集 {goods.length} 件</Text>
          <GoodsGrid goods={goods} urlMap={urlMap} emptyText="还没有该作品的周边" />
        </View>
        {/* 底部安全区：edge-to-edge 下内容尾部不顶进手势条 */}
        <SafeAreaView edges={['bottom']} />
      </ScrollView>
    </View>
  );
}
