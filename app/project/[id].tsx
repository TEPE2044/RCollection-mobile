import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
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
      <ThemedView style={styles.center}>
        <ActivityIndicator size="large" color={palette.tint} />
      </ThemedView>
    );
  }

  if (error.length > 0) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText style={styles.errorText}>{error}</ThemedText>
        <Pressable
          style={[styles.retryButton, { backgroundColor: palette.tint }]}
          onPress={() => {
            setLoading(true);
            load();
          }}>
          <Text style={styles.retryText}>重试</Text>
        </Pressable>
      </ThemedView>
    );
  }

  if (!project) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText>作品不存在或已被删除</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: project.name, headerTransparent: true }} />
      <ScrollView contentContainerStyle={styles.content}>
        {/* 大图头部：肖像满铺 + 名称/关联人物叠加 */}
        <HeroHeader
          imageUrl={project.avatar ? urlMap[project.avatar] : undefined}
          fallbackIcon="videocam-outline"
          title={project.name}
          chips={project.characterNames}
        />

        <View style={styles.body}>
          {project.intro && <ThemedText style={styles.detailText}>{project.intro}</ThemedText>}
          <ThemedText style={styles.sectionTitle}>周边合集 {goods.length} 件</ThemedText>
          <GoodsGrid goods={goods} urlMap={urlMap} emptyText="还没有该作品的周边" />
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
  },
  content: {
    gap: 12,
  },
  body: {
    padding: 12,
    gap: 12,
  },
  detailText: {
    fontSize: 14,
    lineHeight: 21,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  errorText: {
    color: '#d9534f',
    textAlign: 'center',
  },
  retryButton: {
    borderRadius: 8,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
});
