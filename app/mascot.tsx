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
import { fetchMascotGallery, type MascotPicView } from '@/lib/api/mascot';
import { toApiError } from '@/lib/supabase';

// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MIRA_PLACEHOLDER = require('@/assets/images/mira-placeholder.jpeg');

export default function MascotGalleryScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  const [items, setItems] = useState<MascotPicView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  // 大图查看：选中的画廊项，点遮罩或关闭按钮退出
  const [viewer, setViewer] = useState<MascotPicView | null>(null);
  // 网格实测宽度：2 列精确切分（末行单元素不拉伸占满整行）
  const [gridW, setGridW] = useState(0);
  const cellWidth = gridW > 0 ? (gridW - 24 - 10) / 2 : undefined;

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

  const renderItem = ({ item }: { item: MascotPicView }) => (
    <Pressable
      className="overflow-hidden rounded-2xl border border-line bg-surface"
      style={cellWidth ? { width: cellWidth } : undefined}
      onPress={() => setViewer(item)}>
      {item.url ? (
        <Image source={{ uri: item.url }} className="aspect-[3/4] w-full" contentFit="cover" />
      ) : (
        <View className="aspect-[3/4] w-full items-center justify-center bg-chip">
          <Ionicons name="image-outline" size={28} color={palette.icon} />
        </View>
      )}
      <View className="gap-0.5 px-2.5 py-2">
        <Text numberOfLines={1} className="text-[13px] leading-[17px] font-medium text-ink">
          {item.title ?? '无题'}
        </Text>
        {item.pic_date ? <Text className="text-[11px] text-code">{item.pic_date}</Text> : null}
      </View>
    </Pressable>
  );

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
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperClassName="gap-2.5"
        contentContainerClassName="p-3 gap-2.5"
        onLayout={(e) => setGridW(e.nativeEvent.layout.width)}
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
          {(viewer.title || viewer.pic_date) && (
            <View className="absolute bottom-8 left-4 right-4 items-center">
              {viewer.title ? (
                <Text className="text-[15px] font-semibold text-white">{viewer.title}</Text>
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
