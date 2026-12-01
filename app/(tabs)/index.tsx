import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { TopSearchBar } from '@/components/TopSearchBar';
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

  const renderItem = ({ item }: { item: GoodsCard }) => {
    const cover = item.coverPath ? coverUrls[item.coverPath] : undefined;
    return (
      <Pressable
        className="rounded-2xl overflow-hidden bg-white dark:bg-panel"
        style={cellWidth ? { width: cellWidth } : null}
        onPress={() => router.push(`/goods/${item.id}`)}>
        <View className="relative">
          <Image
            source={cover ? { uri: cover } : PLACEHOLDER_GOODS}
            style={{ width: '100%', aspectRatio: 1 }}
            contentFit="cover"
          />
          {/* 封面左上角拥有状态 chip：紫底白字 / 灰底白字 */}
          <View
            className={`absolute top-1.5 left-1.5 rounded-lg px-1.5 py-0.5 ${
              item.have ? 'bg-grape dark:bg-grapedark' : 'bg-[#7a7a7a]'
            }`}>
            <Text className="text-white text-[11px] font-semibold">{item.have ? '已拥有' : '未拥有'}</Text>
          </View>
        </View>
        <View className="p-2.5 gap-[3px]">
          <Text numberOfLines={1} className="text-sm leading-5 font-bold text-ink dark:text-snow">
            {item.name}
          </Text>
          <Text numberOfLines={1} className="text-xs leading-[17px] text-ghost dark:text-muteddark">
            {item.code}
            {item.qty > 1 ? ` · ×${item.qty}` : ''}
          </Text>
          {item.tagNames.length > 0 && (
            <Text numberOfLines={1} className="text-[11px] leading-4 text-muted dark:text-ghostdark">
              {item.tagNames.join(' / ')}
            </Text>
          )}
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0 && cards.length === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <Text className="text-base leading-6 text-danger text-center">{error}</Text>
        <Pressable
          className="rounded-lg px-6 py-2.5 bg-grape dark:bg-grapedark"
          onPress={() => load(true)}>
          <Text className="text-white font-semibold">重试</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-mist dark:bg-night">
      <TopSearchBar />
      {/* 拥有状态筛选 chips：全部 / 已拥有 / 未拥有 */}
      {/* 横向滚动条必须自我收缩（grow-0）：默认会拉伸占满父容器剩余高度，chips 被拉成竖长条 */}
      {/* 注意：contentContainer 不能加 items-start——会让横滑容器纵向按内容收缩、
          裁掉 chip 胶囊下缘，视觉上文字贴死下方列表（纵向拉伸由 grow-0 兜住） */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="grow-0"
        contentContainerClassName="px-3 pt-0.5 pb-2.5 gap-2">
        {HAVE_FILTERS.map((f) => {
          const selected = haveFilter === f.value;
          return (
            <Pressable
              key={f.key}
              className={`rounded-full px-3.5 py-1.5 ${
                selected ? 'bg-grape dark:bg-grapedark' : 'bg-lilac dark:bg-panel'
              }`}
              onPress={() => setHaveFilter(f.value)}>
              <Text
                className={`text-[13px] leading-[18px] font-medium ${
                  selected ? 'text-white' : 'text-ink dark:text-snow'
                }`}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <FlatList
        className="flex-1"
        data={cards}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperClassName="gap-2.5"
        contentContainerClassName="p-2.5 pt-1 gap-2.5"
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
          <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
            <Text className="text-base leading-6 text-ink dark:text-snow">暂无周边数据</Text>
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator className="py-3" color={palette.tint} />
          ) : !hasMore && cards.length > 0 ? (
            <Text className="py-3 text-center text-base leading-6 text-ink dark:text-snow">已加载全部</Text>
          ) : null
        }
      />
      {/* 局部刷新失败但已有数据时不打断浏览，仅条状提示 */}
      {error.length > 0 && cards.length > 0 && (
        <View className="absolute bottom-3 left-3 right-3 bg-[#d9534fE6] rounded-lg p-2.5">
          <Text className="text-white text-[13px] leading-6 text-center">{error}</Text>
        </View>
      )}
    </View>
  );
}
