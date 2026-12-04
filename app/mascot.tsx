import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';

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

  const [items, setItems] = useState<MascotPicView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  // 大图查看：选中的画廊项，点遮罩或关闭按钮退出
  const [viewer, setViewer] = useState<MascotPicView | null>(null);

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
              onPress={() => setViewer(pic)}>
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
      {viewer?.url ? (
        <Pressable className="absolute inset-0 bg-black/90" onPress={() => setViewer(null)}>
          <Image source={{ uri: viewer.url }} className="h-full w-full" contentFit="contain" />
          <View className="absolute right-4 top-4 h-9 w-9 items-center justify-center rounded-full bg-black/50">
            <Ionicons name="close" size={22} color="#ffffff" />
          </View>
          {(viewer.title || viewer.pic_date || viewer.series) && (
            <View className="absolute bottom-8 left-4 right-4 items-center">
              {viewer.title ? (
                <Text className="text-[15px] font-semibold text-white">{viewer.title}</Text>
              ) : null}
              {viewer.series ? (
                <Text className="mt-1 text-[12px] text-white/70">合集 · {viewer.series}</Text>
              ) : null}
              {viewer.pic_date ? (
                <Text className="mt-1 text-[12px] text-white/70">{viewer.pic_date}</Text>
              ) : null}
            </View>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}
