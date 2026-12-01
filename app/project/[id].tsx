import { Stack, useLocalSearchParams } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { GoodsGrid } from '@/components/GoodsGrid';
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
      <Stack.Screen options={{ title: project.name }} />
      <ScrollView contentContainerStyle={styles.content}>
        {/* 档案卡（Web 端 3:7 分栏左栏的单列化） */}
        <View style={[styles.profileCard, { borderColor: '#8884' }]}>
          <View style={styles.profileHead}>
            {project.avatar && urlMap[project.avatar] ? (
              <ExpoImage
                source={{ uri: urlMap[project.avatar] }}
                style={styles.avatar}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.avatar, styles.avatarEmpty]}>
                <ThemedText style={styles.avatarEmptyText}>无肖像</ThemedText>
              </View>
            )}
            <ThemedText type="title" style={styles.projectName}>
              {project.name}
            </ThemedText>
          </View>
          {project.characterNames.length > 0 && (
            <View style={styles.tagRow}>
              {project.characterNames.map((name) => (
                <View key={name} style={[styles.tag, { borderColor: palette.tint }]}>
                  <ThemedText style={styles.tagText}>{name}</ThemedText>
                </View>
              ))}
            </View>
          )}
          {project.intro ? (
            <ThemedText style={styles.detailText}>{project.intro}</ThemedText>
          ) : (
            <ThemedText style={styles.detailEmpty}>还没有作品简介</ThemedText>
          )}
        </View>

        {/* 周边合集 */}
        <ThemedText style={styles.sectionTitle}>周边合集 {goods.length} 件</ThemedText>
        <GoodsGrid goods={goods} urlMap={urlMap} emptyText="还没有该作品的周边" />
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
    padding: 12,
    gap: 12,
  },
  profileCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  profileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 8,
  },
  avatarEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00000010',
  },
  avatarEmptyText: {
    fontSize: 12,
    opacity: 0.4,
  },
  projectName: {
    flex: 1,
    flexWrap: 'wrap',
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 12,
    lineHeight: 17,
  },
  detailText: {
    fontSize: 14,
    lineHeight: 21,
  },
  detailEmpty: {
    fontSize: 14,
    lineHeight: 21,
    opacity: 0.4,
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
