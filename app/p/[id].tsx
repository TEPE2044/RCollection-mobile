import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { GoodsGrid } from '@/components/GoodsGrid';
import { HeroHeader } from '@/components/HeroHeader';
import { useColorScheme } from '@/hooks/use-color-scheme';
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
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <Text className="text-base leading-6 text-danger text-center">{error}</Text>
        <Pressable
          className="rounded-lg px-6 py-2.5 bg-grape dark:bg-grapedark"
          onPress={() => {
            setLoading(true);
            load();
          }}>
          <Text className="text-white font-semibold">重试</Text>
        </Pressable>
      </View>
    );
  }

  if (!project) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <Text className="text-base leading-6 text-ink dark:text-snow">作品不存在或已被删除</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-mist dark:bg-night">
      <Stack.Screen options={{ title: project.name, headerTransparent: true }} />
      <ScrollView contentContainerClassName="gap-3">
        {/* 大图头部：肖像满铺 + 名称/关联人物叠加 */}
        <HeroHeader
          imageUrl={project.avatar ? urlMap[project.avatar] : undefined}
          title={project.name}
          chips={project.characterNames}
        />

        <View className="p-3 gap-3">
          {project.intro ? (
            <Text className="text-sm leading-[21px] text-ink dark:text-snow">{project.intro}</Text>
          ) : null}
          <Text className="text-[15px] leading-6 font-semibold text-ink dark:text-snow">
            周边合集 {goods.length} 件
          </Text>
          <GoodsGrid goods={goods} urlMap={urlMap} emptyText="还没有该作品的周边" />
        </View>
      </ScrollView>
    </View>
  );
}
