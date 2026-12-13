import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { GridSkeleton } from '@/components/GridSkeleton';
import { PLACEHOLDER_PORTRAIT } from '@/components/placeholders';
import { StateView } from '@/components/StateView';
import { TopSearchBar } from '@/components/TopSearchBar';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSession } from '@/hooks/use-session';
import { Colors } from '@/constants/theme';
import { listCharacters, type CharacterListItem } from '@/lib/api/character';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

export default function CharactersScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  // 登录态决定「新建人物」入口是否显示
  const session = useSession();

  const [items, setItems] = useState<CharacterListItem[]>([]);
  const [avatarUrls, setAvatarUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const rows = await listCharacters('');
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
  }, []);

  // 每次回到本页（新建/删除后返回）都重拉
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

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
              contentPosition="top"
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
    // 首载骨架屏：与内容网格同构，观感优于全屏转圈
    return (
      <View className="flex-1 bg-background">
        <TopSearchBar />
        <GridSkeleton variant="portrait" />
      </View>
    );
  }

  if (error.length > 0 && items.length === 0) {
    return <StateView text={error} tone="error" retry={load} />;
  }

  return (
    <View className="flex-1 bg-background">
      <TopSearchBar />
      {session && (
        <View className="flex-row justify-end px-3 pb-2">
          <Pressable
            className="flex-row items-center gap-1 rounded-full bg-tint px-3 py-1.5"
            onPress={() => router.push('/c/new')}>
            <Text className="text-[15px] leading-[18px] font-medium text-white">＋</Text>
            <Text className="text-[13px] leading-[18px] font-medium text-white">新建人物</Text>
          </Pressable>
        </View>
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
