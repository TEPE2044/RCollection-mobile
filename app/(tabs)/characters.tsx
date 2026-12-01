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

import { PLACEHOLDER_PORTRAIT } from '@/components/placeholders';
import { TopSearchBar } from '@/components/TopSearchBar';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { listCharacters, type CharacterListItem } from '@/lib/api/character';
import { listProjectOptions, type ProjectOption } from '@/lib/api/project';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

export default function CharactersScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  const [items, setItems] = useState<CharacterListItem[]>([]);
  const [avatarUrls, setAvatarUrls] = useState<Record<string, string>>({});
  const [gridW, setGridW] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // 作品筛选：选项来自 listProjectOptions；selectedProject 为 undefined 表示全部作品
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [optionsReady, setOptionsReady] = useState(false);
  const [selectedProject, setSelectedProject] = useState<number | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const rows = await listCharacters('', selectedProject);
      const paths = rows
        .map((r) => r.avatar)
        .filter((p): p is string => p !== null);
      setAvatarUrls(await signedUrls(paths));
      setItems(rows);
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedProject]);

  useEffect(() => {
    load();
  }, [load]);

  // 作品筛选选项：拉取失败时静默降级（不渲染 chips 行），人物列表照常
  useEffect(() => {
    listProjectOptions()
      .then((rows) => {
        setProjectOptions(rows);
        setOptionsReady(true);
      })
      .catch(() => setOptionsReady(false));
  }, []);

  // 2 列网格：按实测宽度精确切分，末行单元素不拉伸占满
  const cellWidth = gridW > 0 ? (gridW - 20 - 10) / 2 : undefined;

  const renderItem = ({ item }: { item: CharacterListItem }) => {
    const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
    return (
      <Pressable
        style={cellWidth ? { width: cellWidth } : null}
        onPress={() => router.push(`/c/${item.id}`)}>
        <View className="rounded-2xl overflow-hidden bg-white dark:bg-panel">
          <Image
            source={avatar ? { uri: avatar } : PLACEHOLDER_PORTRAIT}
            style={{ width: '100%', aspectRatio: 3 / 4 }}
            contentFit="cover"
          />
          <View className="p-2.5 gap-1.5">
            <Text numberOfLines={1} className="text-sm leading-5 font-bold text-ink dark:text-snow">
              {item.name}
            </Text>
            {/* 件数徽标：浅紫底 + 紫字 */}
            <View className="self-start rounded-full px-2 py-[3px] bg-lilac dark:bg-panelhi">
              <Text className="text-[11px] leading-[15px] font-semibold text-grape dark:text-grapedark">
                {item.goodsCount} 件周边
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-[14px] p-4 bg-mist dark:bg-night">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0 && items.length === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-[14px] p-4 bg-mist dark:bg-night">
        <Text className="text-base leading-6 text-danger text-center">{error}</Text>
        <Pressable className="rounded-lg px-6 py-2.5 bg-grape dark:bg-grapedark" onPress={load}>
          <Text className="text-white font-semibold">重试</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-mist dark:bg-night">
      <TopSearchBar />
      {/* 作品筛选 chips：单行横滑展示局部（作品多时不撑爆版面），选项拉取失败时不渲染；
          点击已选中的 chip 可取消筛选，全部作品 chip 等价于清空筛选 */}
      {/* 横向滚动条必须自我收缩（grow-0）：默认会拉伸占满父容器剩余高度，chips 被拉成竖长条 */}
      {/* 注意：contentContainer 不能加 items-start——会让横滑容器纵向按内容收缩、
          裁掉 chip 胶囊下缘，视觉上文字贴死下方列表（纵向拉伸由 grow-0 兜住） */}
      {optionsReady && projectOptions.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="grow-0"
          contentContainerClassName="px-3 pt-0.5 pb-2.5 gap-2">
          <Pressable
            className={`rounded-full px-3.5 py-1.5 ${
              selectedProject === undefined ? 'bg-grape dark:bg-grapedark' : 'bg-lilac dark:bg-panel'
            }`}
            onPress={() => setSelectedProject(undefined)}>
            <Text
              className={`text-[13px] leading-[18px] font-medium ${
                selectedProject === undefined ? 'text-white' : 'text-ink dark:text-snow'
              }`}>
              全部作品
            </Text>
          </Pressable>
          {projectOptions.map((p) => {
            const selected = selectedProject === p.id;
            return (
              <Pressable
                key={p.id}
                className={`rounded-full px-3.5 py-1.5 ${
                  selected ? 'bg-grape dark:bg-grapedark' : 'bg-lilac dark:bg-panel'
                }`}
                onPress={() => setSelectedProject((prev) => (prev === p.id ? undefined : p.id))}>
                <Text
                  className={`text-[13px] leading-[18px] font-medium ${
                    selected ? 'text-white' : 'text-ink dark:text-snow'
                  }`}>
                  {p.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <FlatList
        className="flex-1"
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperClassName="gap-2.5"
        contentContainerClassName="p-2.5 pt-1.5 gap-2.5"
        onLayout={(e) => setGridW(e.nativeEvent.layout.width)}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={load}
            tintColor={palette.tint}
            colors={[palette.tint]}
          />
        }
        ListEmptyComponent={
          <View className="flex-1 items-center justify-center gap-[14px] p-4 bg-mist dark:bg-night">
            <Text className="text-base leading-6 text-ink dark:text-snow">没有匹配的人物</Text>
          </View>
        }
      />
    </View>
  );
}
