import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { TopSearchBar } from '@/components/TopSearchBar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { fetchGoodsPage, type GoodsCard } from '@/lib/api/goods';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

const PAGE_SIZE = 100;

/** 拥有状态筛选：对应 have=undefined/true/false */
type HaveFilter = boolean | undefined;
const HAVE_FILTERS: { key: string; label: string; value: HaveFilter }[] = [
  { key: 'all', label: '全部', value: undefined },
  { key: 'owned', label: '已拥有', value: true },
  { key: 'wanted', label: '未拥有', value: false },
];

export default function GoodsScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const palette = Colors[colorScheme ?? 'light'];

  const [cards, setCards] = useState<GoodsCard[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [gridW, setGridW] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [haveFilter, setHaveFilter] = useState<HaveFilter>(undefined);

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
        const rows = await fetchGoodsPage(target, '', haveFilter);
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
    [page, cards.length, haveFilter],
  );

  // 首次加载与切换拥有状态筛选都从第 0 页重新拉取
  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [haveFilter]);

  // 2 列网格：按实测宽度精确切分，末行单元素不拉伸占满
  const cellWidth = gridW > 0 ? (gridW - 20 - 10) / 2 : undefined;
  // 设计稿配色：白卡片（dark 深紫黑）、筛选 chip 浅紫底
  const cardBg = isDark ? '#1E1B2E' : '#FFFFFF';
  const chipBg = isDark ? '#1E1B2E' : '#F0EDFA';
  const codeColor = isDark ? '#9BA1A6' : '#8A85A0';
  const tagColor = isDark ? '#8F8AA8' : '#9A94B8';

  const renderItem = ({ item }: { item: GoodsCard }) => {
    const cover = item.coverPath ? coverUrls[item.coverPath] : undefined;
    return (
      <Pressable
        style={[styles.card, cellWidth ? { width: cellWidth } : null, { backgroundColor: cardBg }]}
        onPress={() => router.push(`/goods/${item.id}`)}>
        <View style={styles.coverWrap}>
          <Image
            source={cover ? { uri: cover } : PLACEHOLDER_GOODS}
            style={styles.cover}
            contentFit="cover"
          />
          {/* 封面左上角拥有状态 chip：紫底白字 / 灰底白字 */}
          <View style={[styles.ownBadge, { backgroundColor: item.have ? palette.tint : '#7a7a7a' }]}>
            <Text style={styles.ownBadgeText}>{item.have ? '已拥有' : '未拥有'}</Text>
          </View>
        </View>
        <View style={styles.info}>
          <ThemedText numberOfLines={1} style={styles.name}>
            {item.name}
          </ThemedText>
          <ThemedText numberOfLines={1} style={[styles.code, { color: codeColor }]}>
            {item.code}
            {item.qty > 1 ? ` · ×${item.qty}` : ''}
          </ThemedText>
          {item.tagNames.length > 0 && (
            <ThemedText numberOfLines={1} style={[styles.tags, { color: tagColor }]}>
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
      <TopSearchBar />
      {/* 拥有状态筛选 chips：全部 / 已拥有 / 未拥有 */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsRow}>
        {HAVE_FILTERS.map((f) => {
          const selected = haveFilter === f.value;
          return (
            <Pressable
              key={f.key}
              style={[styles.chip, { backgroundColor: selected ? palette.tint : chipBg }]}
              onPress={() => setHaveFilter(f.value)}>
              <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : palette.text }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <FlatList
        style={styles.flex}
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
            <ThemedText>暂无周边数据</ThemedText>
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
  chipsScroll: {
    // 横向滚动条必须自我收缩：默认会拉伸占满父容器剩余高度，chips 被拉成竖长条
    flexGrow: 0,
  },
  chipsRow: {
    // 注意：这里不能加 alignItems: 'flex-start'——会让横滑容器纵向按内容收缩、
    // 裁掉 chip 胶囊下缘，视觉上文字贴死下方列表（纵向拉伸由 flexGrow: 0 兜住）
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 10,
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  listContent: {
    padding: 10,
    paddingTop: 4,
    gap: 10,
  },
  column: {
    gap: 10,
  },
  card: {
    borderRadius: 16,
    overflow: 'hidden',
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
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ownBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  info: {
    padding: 10,
    gap: 3,
  },
  name: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  code: {
    fontSize: 12,
    lineHeight: 17,
  },
  tags: {
    fontSize: 11,
    lineHeight: 16,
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
