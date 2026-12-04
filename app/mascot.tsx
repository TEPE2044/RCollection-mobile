import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import ImageViewer from 'react-native-image-zoom-viewer';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  // 相册查看（react-native-image-zoom-viewer）：viewerOpen 控制挂载；openIndex 只在
  // 打开时传入（index prop 变化会重置组件，滑动期间不能动）；chromeVisible 由单击切换，
  // 控制页码/关闭/图片信息三块 UI 显隐，缩放/翻页/下滑全部交给库内手势
  const [viewerOpen, setViewerOpen] = useState(false);
  const [openIndex, setOpenIndex] = useState(0);
  const [chromeVisible, setChromeVisible] = useState(true);
  const insets = useSafeAreaInsets();

  // 展示顺序：groupMascotBySeries 的组序即相册页序；签发失败的图进不了相册
  const ordered = useMemo(() => groupMascotBySeries(items).flatMap((g) => g.pics), [items]);
  const viewerPics = useMemo(() => ordered.filter((p) => p.url), [ordered]);

  const openViewer = (index: number) => {
    if (index < 0) return;
    setOpenIndex(index);
    setChromeVisible(true);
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
              onPress={() => openViewer(viewerPics.findIndex((p) => p.id === pic.id))}>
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
      {/* 相册查看器：库根节点是 flex:1 的普通 View（非绝对定位覆盖层），官方要求包在
          Modal 里使用——同时获得全屏覆盖（含原生标题栏）与 Android 返回键关闭。
          缩放/翻页/下滑由库内手势处理；单击只切换信息栏显隐 */}
      <Modal
        visible={viewerOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setViewerOpen(false)}>
        {viewerOpen && viewerPics.length > 0 ? (
        <ImageViewer
          imageUrls={viewerPics.map((p) => ({ url: p.url as string }))}
          index={openIndex}
          show
          backgroundColor="#000000"
          enableSwipeDown
          swipeDownThreshold={80}
          saveToLocalByLongPress={false}
          useNativeDriver
          onCancel={() => setViewerOpen(false)}
          onClick={() => setChromeVisible((v) => !v)}
          renderIndicator={() => (
            // 库默认页码常驻且不受信息栏显隐控制，覆盖为空；计数在自绘头部里
            <View />
          )}
          renderHeader={(currentIndex) =>
            chromeVisible ? (
              // 库把头部当流式子元素渲染，必须绝对定位悬浮，否则会把图片区往下顶
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  zIndex: 10,
                  paddingTop: insets.top + 8,
                }}
                className="flex-row items-center justify-between px-4">
                <View className="rounded-full bg-black/50 px-3 py-1">
                  <Text className="text-[12px] font-medium text-white">
                    {(currentIndex ?? 0) + 1} / {viewerPics.length}
                  </Text>
                </View>
                <Pressable
                  className="h-9 w-9 items-center justify-center rounded-full bg-black/50"
                  onPress={() => setViewerOpen(false)}>
                  <Ionicons name="close" size={22} color="#ffffff" />
                </Pressable>
              </View>
            ) : (
              <View />
            )
          }
          renderFooter={(currentIndex) => {
            const pic = viewerPics[currentIndex ?? 0];
            if (
              !chromeVisible ||
              !pic ||
              (!pic.title && !pic.series && !pic.pic_date)
            ) {
              return <View />;
            }
            return (
              // 底部是 3 键导航栏覆盖区，insets 在 Modal 窗口里可能拿不到，兜底抬高
              <View
                style={{ paddingBottom: Math.max(insets.bottom, 24) + 24 }}
                className="items-center px-4">
                {pic.title ? (
                  <Text className="text-[15px] font-semibold text-white">{pic.title}</Text>
                ) : null}
                {pic.series ? (
                  <Text className="mt-1 text-[12px] text-white/70">合集 · {pic.series}</Text>
                ) : null}
                {pic.pic_date ? (
                  <Text className="mt-1 text-[12px] text-white/70">{pic.pic_date}</Text>
                ) : null}
              </View>
            );
          }}
        />
        ) : null}
      </Modal>
    </View>
  );
}
