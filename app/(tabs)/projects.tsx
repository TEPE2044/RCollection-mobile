import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';

import { PLACEHOLDER_PORTRAIT } from '@/components/placeholders';
import { TopSearchBar } from '@/components/TopSearchBar';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { listProjects, type ProjectListItem } from '@/lib/api/project';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

export default function ProjectsScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  const [items, setItems] = useState<ProjectListItem[]>([]);
  const [avatarUrls, setAvatarUrls] = useState<Record<string, string>>({});
  const [gridW, setGridW] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const rows = await listProjects();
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

  useEffect(() => {
    load();
  }, [load]);

  // 2 列网格：按实测宽度精确切分，末行单元素不拉伸占满
  const cellWidth = gridW > 0 ? (gridW - 20 - 10) / 2 : undefined;

  const renderItem = ({ item }: { item: ProjectListItem }) => {
    const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
    return (
      <Pressable
        style={cellWidth ? { width: cellWidth } : null}
        onPress={() => router.push(`/p/${item.id}`)}>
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
            {/* 关联人数徽标：浅紫底 + 紫字 */}
            <View className="self-start rounded-full px-2 py-[3px] bg-lilac dark:bg-panelhi">
              <Text className="text-[11px] leading-[15px] font-semibold text-grape dark:text-grapedark">
                {item.characterCount} 位关联人物
              </Text>
            </View>
          </View>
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

  if (error.length > 0 && items.length === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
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
      <FlatList
        className="flex-1"
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperClassName="gap-2.5"
        contentContainerClassName="p-2.5 pt-1 gap-2.5"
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
          <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
            <Text className="text-base leading-6 text-ink dark:text-snow">没有匹配的作品</Text>
          </View>
        }
      />
    </View>
  );
}
