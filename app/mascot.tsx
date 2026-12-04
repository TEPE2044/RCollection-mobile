import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { vars } from 'nativewind';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import {
  fetchMascotGallery,
  groupMascotBySeries,
  type MascotPicView,
  type MascotSeriesGroup,
} from '@/lib/api/mascot';
import { toApiError } from '@/lib/supabase';

// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MIRA_PLACEHOLDER = require('@/assets/images/mira-placeholder.jpeg');

// 列表项模型：合集标题行 / 一行两张格子（末行单张天然占半宽不拉伸）
type GalleryItem =
  | { kind: 'header'; key: string; name: string | null; count: number }
  | { kind: 'pair'; key: string; cells: { pic: MascotPicView; cover: boolean }[] };

function buildGalleryItems(groups: MascotSeriesGroup[]): GalleryItem[] {
  const items: GalleryItem[] = [];
  for (const g of groups) {
    items.push({
      kind: 'header',
      key: `header-${g.name ?? 'loose'}`,
      name: g.name,
      count: g.pics.length,
    });
    g.pics.forEach((pic, i) => {
      if (i % 2 !== 0) return;
      const cells = [{ pic, cover: g.name !== null && i === 0 }];
      const next = g.pics[i + 1];
      if (next) cells.push({ pic: next, cover: false });
      items.push({ kind: 'pair', key: `pair-${pic.id}`, cells });
    });
  }
  return items;
}

export default function MascotGalleryScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  const { width } = useWindowDimensions();

  const [items, setItems] = useState<MascotPicView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  // 相册查看：viewerOpen 控制显隐；openIndex 记打开时定位页（不随滑动变），
  // pageIndex 跟随滑动实时更新。两者分离，避免滑动途中 effect scrollTo 打断手势
  const [viewerOpen, setViewerOpen] = useState(false);
  const [openIndex, setOpenIndex] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const pagerRef = useRef<ScrollView>(null);

  // 展示顺序：groupMascotBySeries 的组序即相册页序
  const ordered = useMemo(() => groupMascotBySeries(items).flatMap((g) => g.pics), [items]);
  const current = ordered[pageIndex];

  // 打开/旋屏时定位到目标页
  useEffect(() => {
    if (viewerOpen) {
      pagerRef.current?.scrollTo({ x: openIndex * width, animated: false });
    }
  }, [viewerOpen, openIndex, width]);

  const openViewer = (index: number) => {
    setOpenIndex(index);
    setPageIndex(index);
    setViewerOpen(true);
  };

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      setItems(await fetchMascotGallery());
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const renderItem = ({ item }: { item: GalleryItem }) => {
    if (item.kind === 'header') {
      return (
        <View className="flex-row items-baseline gap-2 px-[5px] pb-0.5 pt-2.5">
          <Text className="text-[15px] font-bold text-ink">{item.name ?? '未分组'}</Text>
          <Text className="text-[12px] text-muted">{item.count} 张</Text>
        </View>
      );
    }
    return (
      <View className="w-full flex-row flex-wrap">
        {item.cells.map(({ pic, cover }) => (
          <View key={pic.id} className="w-1/2 p-[5px]">
            <Pressable
              className="overflow-hidden rounded-2xl border border-line bg-surface"
              onPress={() => openViewer(ordered.findIndex((p) => p.id === pic.id))}>
              <View>
                {pic.url ? (
                  <Image source={{ uri: pic.url }} className="aspect-[3/4] w-full" contentFit="cover" />
                ) : (
                  <View className="aspect-[3/4] w-full items-center justify-center bg-chip">
                    <Ionicons name="image-outline" size={28} color={palette.icon} />
                  </View>
                )}
                {/* 合集第一张自动为封面（与管理端口径一致） */}
                {cover ? (
                  <View className="absolute left-1.5 top-1.5 rounded-full bg-black/50 px-2 py-0.5">
                    <Text className="text-[10px] leading-[14px] text-white">封面</Text>
                  </View>
                ) : null}
              </View>
              <View className="gap-0.5 px-2.5 py-2">
                <Text numberOfLines={1} className="text-[13px] leading-[17px] font-medium text-ink">
                  {pic.title ?? '无题'}
                </Text>
                {pic.pic_date ? <Text className="text-[11px] text-code">{pic.pic_date}</Text> : null}
              </View>
            </Pressable>
          </View>
        ))}
      </View>
    );
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0 && items.length === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-[14px] bg-background p-4">
        <Text className="text-center text-[14px] leading-5 text-danger">{error}</Text>
        <Pressable className="rounded-lg bg-tint px-5 py-2" onPress={() => load()}>
          <Text className="font-semibold text-white">重试</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <FlatList
        className="flex-1"
        data={buildGalleryItems(groupMascotBySeries(items))}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        contentContainerClassName="px-1 pb-3 pt-0.5"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={palette.tint}
            colors={[palette.tint]}
          />
        }
        ListEmptyComponent={
          <View className="items-center gap-3 py-16">
            <Image source={MIRA_PLACEHOLDER} className="h-44 w-36" contentFit="contain" />
            <Text className="text-[14px] leading-5 text-muted">更衣室还空着，先去后台给星遥传几张新装吧</Text>
          </View>
        }
      />
      {viewerOpen && current?.url ? (
        <View className="absolute inset-0 bg-black">
          {/* 相册翻页：horizontal ScrollView + pagingEnabled，页宽走 vars 注入（同 goods 详情画廊）。
              关闭点按下沉到每页内部：外层 Pressable 包 ScrollView 会在真机把拖拽吞成点按，一滑就关 */}
          <ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            className="h-full"
            onScroll={(e) => {
              const page = Math.round(e.nativeEvent.contentOffset.x / width);
              if (page !== pageIndex) setPageIndex(page);
            }}
            scrollEventThrottle={16}>
            <View style={vars({ '--page-w': `${width}px` })} className="h-full flex-row">
              {ordered.map((p) => (
                <Pressable
                  key={p.id}
                  className="h-full w-[var(--page-w)] items-center justify-center"
                  onPress={() => setViewerOpen(false)}>
                  {p.url ? (
                    <Image source={{ uri: p.url }} className="h-full w-full" contentFit="contain" />
                  ) : (
                    <View className="h-full w-full items-center justify-center">
                      <Ionicons name="image-outline" size={40} color="#666666" />
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
          </ScrollView>
          {/* 页码计数 + 关闭按钮 */}
          <View className="absolute left-4 top-4 rounded-full bg-black/50 px-3 py-1">
            <Text className="text-[12px] font-medium text-white">
              {pageIndex + 1} / {ordered.length}
            </Text>
          </View>
          <Pressable
            className="absolute right-4 top-4 h-9 w-9 items-center justify-center rounded-full bg-black/50"
            onPress={() => setViewerOpen(false)}>
            <Ionicons name="close" size={22} color="#ffffff" />
          </Pressable>
          {/* 当前图信息：标题 / 合集 / 日期 */}
          {(current.title || current.series || current.pic_date) && (
            <View className="absolute bottom-10 left-4 right-4 items-center">
              {current.title ? (
                <Text className="text-[15px] font-semibold text-white">{current.title}</Text>
              ) : null}
              {current.series ? (
                <Text className="mt-1 text-[12px] text-white/70">合集 · {current.series}</Text>
              ) : null}
              {current.pic_date ? (
                <Text className="mt-1 text-[12px] text-white/70">{current.pic_date}</Text>
              ) : null}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}
