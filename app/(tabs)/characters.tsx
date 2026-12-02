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
import { StateView } from '@/components/StateView';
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

  // 人物卡片：3:4 肖像，格子 w-1/2 + 5px 内距组成 10px 间隙，末行单元素天然保持半宽
  const renderItem = ({ item }: { item: CharacterListItem }) => {
    const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
    return (
      <View className="w-1/2 p-[5px]">
        <Pressable onPress={() => router.push(`/c/${item.id}`)}>
          <View className="overflow-hidden rounded-2xl bg-surface">
            <Image
              source={avatar ? { uri: avatar } : PLACEHOLDER_PORTRAIT}
              className="aspect-[3/4] w-full"
              contentFit="cover"
            />
            <View className="gap-1.5 p-2.5">
              <Text numberOfLines={1} className="text-[14px] leading-5 font-bold text-ink">
                {item.name}
              </Text>
              {/* 件数徽标：浅紫底 + 紫字 */}
              <View className="self-start rounded-full bg-badge px-2 py-[3px]">
                <Text className="text-[11px] leading-[15px] font-semibold text-tint">
                  {item.goodsCount} 件周边
                </Text>
              </View>
            </View>
          </View>
        </Pressable>
      </View>
    );
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background p-4">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0 && items.length === 0) {
    return <StateView text={error} tone="error" retry={load} />;
  }

  return (
    <View className="flex-1 bg-background">
      <TopSearchBar />
      {/* 作品筛选 chips：单行横滑展示局部（作品多时不撑爆版面），选项拉取失败时不渲染；
          点击已选中的 chip 可取消筛选，全部作品 chip 等价于清空筛选 */}
      {optionsReady && projectOptions.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="flex-grow-0"
          contentContainerClassName="items-start gap-2 px-3 pb-2">
          <Pressable
            className={
              selectedProject === undefined
                ? 'rounded-full bg-tint px-3.5 py-1.5'
                : 'rounded-full bg-chip px-3.5 py-1.5'
            }
            onPress={() => setSelectedProject(undefined)}>
            <Text
              className={
                selectedProject === undefined
                  ? 'text-[13px] leading-[18px] font-medium text-white'
                  : 'text-[13px] leading-[18px] font-medium text-ink'
              }>
              全部作品
            </Text>
          </Pressable>
          {projectOptions.map((p) => {
            const selected = selectedProject === p.id;
            return (
              <Pressable
                key={p.id}
                className={selected ? 'rounded-full bg-tint px-3.5 py-1.5' : 'rounded-full bg-chip px-3.5 py-1.5'}
                onPress={() => setSelectedProject((prev) => (prev === p.id ? undefined : p.id))}>
                <Text
                  className={
                    selected
                      ? 'text-[13px] leading-[18px] font-medium text-white'
                      : 'text-[13px] leading-[18px] font-medium text-ink'
                  }>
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
        contentContainerClassName="px-[5px] pb-[5px]"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={load}
            tintColor={palette.tint}
            colors={[palette.tint]}
          />
        }
        ListEmptyComponent={<StateView text="没有匹配的人物" />}
      />
    </View>
  );
}
