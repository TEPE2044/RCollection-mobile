import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { SearchBar } from '@/components/SearchBar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { fetchGoodsPage, type GoodsCard } from '@/lib/api/goods';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

const PAGE_SIZE = 100;
// 已拥有徽标色：与 Web 端 naive-ui 成功色一致
const OWNED_COLOR = '#18a058';

export default function GoodsScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [cards, setCards] = useState<GoodsCard[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [gridW, setGridW] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // 400ms 防抖后触发服务端搜索
  useEffect(() => {
    const t = setTimeout(() => setQuery(keyword.trim()), 400);
    return () => clearTimeout(t);
  }, [keyword]);

  const load = useCallback(
    async (reset: boolean) => {
      const target = reset ? 0 : page;
      if (reset) {
        setRefreshing(true);
        if (cards.length === 0) setLoading(true);
      } else {
        setLoadingMore(true);
      }
      try {
        const rows = await fetchGoodsPage(target, query);
        const paths = rows
          .map((r) => r.coverPath)
          .filter((p): p is string => p !== null);
        const urls = await signedUrls(paths);
        setCoverUrls((prev) => (reset ? urls : { ...prev, ...urls }));
        setCards((prev) => {
          if (reset) return rows;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...rows.filter((r) => !seen.has(r.id))];
        });
        setHasMore(rows.length === PAGE_SIZE);
        setPage(target);
        setError('');
      } catch (raw) {
        setError(toApiError(raw).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [page, query, cards.length],
  );

  useEffect(() => {
    load(true);
    // 仅在搜索词变化时重新加载（输入防抖已在上面处理）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // 2 列网格：按实测宽度精确切分，末行单元素不拉伸占满
  const cellWidth = gridW > 0 ? (gridW - 20 - 10) / 2 : undefined;

  const renderItem = ({ item }: { item: GoodsCard }) => {
    const cover = item.coverPath ? coverUrls[item.coverPath] : undefined;
    return (
      <Pressable
        style={[styles.card, cellWidth ? { width: cellWidth } : null, { backgroundColor: palette.background }]}
        onPress={() => router.push(`/goods/${item.id}`)}>
        <View style={styles.coverWrap}>
          <Image
            source={cover ? { uri: cover } : PLACEHOLDER_GOODS}
            style={styles.cover}
            contentFit="cover"
          />
          <View style={[styles.ownBadge, { backgroundColor: item.have ? OWNED_COLOR : '#7a7a7a' }]}>
            <Text style={styles.ownBadgeText}>{item.have ? '已拥有' : '未拥有'}</Text>
          </View>
        </View>
        <View style={styles.info}>
          <ThemedText numberOfLines={1} style={styles.name}>
            {item.name}
          </ThemedText>
          <ThemedText style={styles.code}>
            {item.code}
            {item.qty > 1 ? ` · ×${item.qty}` : ''}
          </ThemedText>
          {item.tagNames.length > 0 && (
            <ThemedText numberOfLines={1} style={styles.tags}>
              {item.tagNames.join(' / ')}
            </ThemedText>
          )}
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator size="large" color={palette.tint} />
      </ThemedView>
    );
  }

  if (error.length > 0 && cards.length === 0) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText style={styles.errorText}>{error}</ThemedText>
        <Pressable style={[styles.retryButton, { backgroundColor: palette.tint }]} onPress={() => load(true)}>
          <Text style={styles.retryText}>重试</Text>
        </Pressable>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SearchBar value={keyword} onChangeText={setKeyword} placeholder="搜索周边名称" />
      <FlatList
        data={cards}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={styles.column}
        contentContainerStyle={styles.listContent}
        onLayout={(e) => setGridW(e.nativeEvent.layout.width)}
        onEndReached={() => {
          if (hasMore && !loadingMore && !refreshing) load(false);
        }}
        onEndReachedThreshold={0.3}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={palette.tint}
            colors={[palette.tint]}
          />
        }
        ListEmptyComponent={
          <ThemedView style={styles.center}>
            <ThemedText>没有匹配的周边</ThemedText>
          </ThemedView>
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.footer} color={palette.tint} />
          ) : !hasMore && cards.length > 0 ? (
            <ThemedText style={styles.footer}>已加载全部</ThemedText>
          ) : null
        }
      />
      {/* 局部刷新失败但已有数据时不打断浏览，仅条状提示 */}
      {error.length > 0 && cards.length > 0 && (
        <View style={styles.errorBar}>
          <Text style={styles.errorBarText}>{error}</Text>
        </View>
      )}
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
  listContent: {
    padding: 10,
    paddingTop: 8,
    gap: 8,
  },
  column: {
    gap: 10,
  },
  card: {
    borderRadius: 10,
    overflow: 'hidden',
    elevation: 1,
  },
  coverWrap: {
    position: 'relative',
  },
  cover: {
    width: '100%',
    aspectRatio: 1,
  },
  ownBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ownBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  info: {
    padding: 8,
    gap: 2,
  },
  name: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  code: {
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.6,
  },
  tags: {
    fontSize: 11,
    lineHeight: 16,
    opacity: 0.5,
  },
  footer: {
    paddingVertical: 12,
    textAlign: 'center',
  },
  errorText: {
    color: '#d9534f',
    textAlign: 'center',
  },
  errorBar: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: '#d9534fE6',
    borderRadius: 8,
    padding: 10,
  },
  errorBarText: {
    color: '#fff',
    fontSize: 13,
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
