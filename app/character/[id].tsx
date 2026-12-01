import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { GoodsGrid } from '@/components/GoodsGrid';
import { HeroHeader } from '@/components/HeroHeader';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { getCharacter, type CharacterDetail } from '@/lib/api/character';
import { fetchGoodsByCharacter, type GoodsCard } from '@/lib/api/goods';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

export default function CharacterDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const charId = Number(id);
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  const [char, setChar] = useState<CharacterDetail | null>(null);
  const [goods, setGoods] = useState<GoodsCard[]>([]);
  const [urlMap, setUrlMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const detail = await getCharacter(charId);
      const collection = await fetchGoodsByCharacter(charId);
      // 肖像 + 全部封面一次性批量签名（私有桶，1 小时有效）
      const paths = [
        ...(detail.avatar ? [detail.avatar] : []),
        ...collection.map((g) => g.coverPath).filter((p): p is string => p !== null),
      ];
      setUrlMap(await signedUrls(paths));
      setChar(detail);
      setGoods(collection);
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      setLoading(false);
    }
  }, [charId]);

  useEffect(() => {
    if (Number.isFinite(charId)) load();
  }, [load, charId]);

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

  if (!char) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText>人物不存在或已被删除</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: char.name, headerTransparent: true }} />
      <ScrollView contentContainerStyle={styles.content}>
        {/* 大图头部：肖像满铺 + 名称/关联作品叠加 */}
        <HeroHeader
          imageUrl={char.avatar ? urlMap[char.avatar] : undefined}
          fallbackIcon="person-outline"
          title={char.name}
          chips={char.projectNames}
        />

        <View style={styles.body}>
          {char.detail && <ThemedText style={styles.detailText}>{char.detail}</ThemedText>}
          <ThemedText style={styles.sectionTitle}>周边合集 {goods.length} 件</ThemedText>
          <GoodsGrid goods={goods} urlMap={urlMap} emptyText="还没有该人物的周边" />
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
