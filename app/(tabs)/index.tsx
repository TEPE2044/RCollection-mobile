import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { GridSkeleton } from '@/components/GridSkeleton';
import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { StateView } from '@/components/StateView';
import { TopSearchBar } from '@/components/TopSearchBar';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSession } from '@/hooks/use-session';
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
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [haveFilter, setHaveFilter] = useState<HaveFilter>(undefined);
  // 登录态决定「新建周边」入口是否显示
  const session = useSession();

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

  // 首次加载、切筛选、以及每次回到本页（新建/删除/补图后返回）都从第 0 页重拉
  useFocusEffect(
    useCallback(() => {
      load(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [haveFilter]),
  );

  // 2 列网格：格子 w-1/2 + 5px 内距组成 10px 间隙，末行单元素天然保持半宽不拉伸
  const renderItem = ({ item }: { item: GoodsCard }) => {
    const cover = item.coverPath ? coverUrls[item.coverPath] : undefined;
    return (
      <View className="w-1/2 p-[5px]">
        <Pressable
          className="overflow-hidden rounded-2xl bg-surface"
          onPress={() => router.push(`/goods/${item.id}`)}>
          <View>
            <Image
              source={cover ? { uri: cover } : PLACEHOLDER_GOODS}
              className="aspect-square w-full"
              contentFit="cover"
              contentPosition="top"
            />
            {/* 封面左上角拥有状态 chip：紫底白字 / 灰底白字 */}
            <View
              className={
                item.have
                  ? 'absolute left-1.5 top-1.5 rounded-lg bg-owned px-1.5 py-0.5'
                  : 'absolute left-1.5 top-1.5 rounded-lg bg-unowned px-1.5 py-0.5'
              }>
              <Text className="text-[11px] font-semibold leading-[15px] text-white">
                {item.have ? '已拥有' : '未拥有'}
              </Text>
            </View>
          </View>
          <View className="gap-[3px] p-2.5">
            <Text numberOfLines={1} className="text-[14px] leading-5 font-bold text-ink">
              {item.name}
            </Text>
            <Text numberOfLines={1} className="text-[12px] leading-[17px] text-code">
              {item.code}
              {item.qty > 1 ? ` · ×${item.qty}` : ''}
            </Text>
            {item.tagNames.length > 0 && (
              <Text numberOfLines={1} className="text-[11px] leading-4 text-muted">
                {item.tagNames.join(' / ')}
              </Text>
            )}
          </View>
        </Pressable>
      </View>
    );
  };

  if (loading) {
    // 首载骨架屏：与内容网格同构，观感优于全屏转圈
    return (
      <View className="flex-1 bg-background">
        <TopSearchBar />
        <GridSkeleton variant="square" />
      </View>
    );
  }

  if (error.length > 0 && cards.length === 0) {
    return <StateView text={error} tone="error" retry={() => load(true)} />;
  }

  return (
    <View className="flex-1 bg-background">
      <TopSearchBar />
      {/* 拥有状态筛选 chips：全部 / 已拥有 / 未拥有；登录用户右侧有新建入口 */}
      <View className="flex-row items-center gap-2 px-3 pb-2">
        {HAVE_FILTERS.map((f) => {
          const selected = haveFilter === f.value;
          return (
            <Pressable
              key={f.key}
              className={selected ? 'rounded-full bg-tint px-3.5 py-1.5' : 'rounded-full bg-chip px-3.5 py-1.5'}
              onPress={() => setHaveFilter(f.value)}>
              <Text
                className={
                  selected
                    ? 'text-[13px] leading-[18px] font-medium text-white'
                    : 'text-[13px] leading-[18px] font-medium text-ink'
                }>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
        {session && (
          <Pressable
            className="ml-auto flex-row items-center gap-1 rounded-full bg-tint px-3 py-1.5"
            onPress={() => router.push('/goods/edit')}>
            <Text className="text-[15px] leading-[18px] font-medium text-white">＋</Text>
            <Text className="text-[13px] leading-[18px] font-medium text-white">新建</Text>
          </Pressable>
        )}
      </View>
      <FlatList
        className="flex-1"
        data={cards}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        numColumns={2}
        contentContainerClassName="px-[5px] pb-[5px]"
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
        ListEmptyComponent={<StateView text="暂无周边数据" />}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator className="py-3" color={palette.tint} />
          ) : !hasMore && cards.length > 0 ? (
            <Text className="py-3 text-center text-base leading-6 text-ink">已加载全部</Text>
          ) : null
        }
      />
      {/* 局部刷新失败但已有数据时不打断浏览，仅条状提示 */}
      {error.length > 0 && cards.length > 0 && (
        <View className="absolute inset-x-3 bottom-3 rounded-lg bg-danger-bar p-2.5">
          <Text className="text-center text-[13px] leading-[18px] text-white">{error}</Text>
        </View>
      )}
    </View>
  );
}
