import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PLACEHOLDER_GOODS, PLACEHOLDER_PORTRAIT } from '@/components/placeholders';
import { StateView } from '@/components/StateView';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { listCharacters, type CharacterListItem } from '@/lib/api/character';
import { fetchGoodsPage, type GoodsCard } from '@/lib/api/goods';
import { listProjects, type ProjectListItem } from '@/lib/api/project';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

// 每个分组最多展示的数量（避免单组过长）
const SECTION_LIMIT = 20;

/** 全局搜索页：一次同时搜索周边 / 人物 / 作品，分组展示 */
export default function SearchScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  const inputRef = useRef<TextInput>(null);

  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [goods, setGoods] = useState<GoodsCard[]>([]);
  const [characters, setCharacters] = useState<CharacterListItem[]>([]);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [avatarUrls, setAvatarUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // 400ms 防抖
  useEffect(() => {
    const t = setTimeout(() => setQuery(keyword.trim()), 400);
    return () => clearTimeout(t);
  }, [keyword]);

  const search = useCallback(async (kw: string) => {
    if (!kw) {
      setGoods([]);
      setCharacters([]);
      setProjects([]);
      setCoverUrls({});
      setAvatarUrls({});
      setError('');
      return;
    }
    setLoading(true);
    try {
      // 三路并行搜索（服务端 ilike）
      const [g, c, p] = await Promise.all([
        fetchGoodsPage(0, kw),
        listCharacters(kw),
        listProjects(kw),
      ]);
      const coverPaths = g
        .slice(0, SECTION_LIMIT)
        .map((r) => r.coverPath)
        .filter((p): p is string => p !== null);
      const avatarPaths = [...c, ...p]
        .map((r) => r.avatar)
        .filter((p): p is string => p !== null);
      const [coverMap, avatarMap] = await Promise.all([signedUrls(coverPaths), signedUrls(avatarPaths)]);
      setCoverUrls(coverMap);
      setAvatarUrls(avatarMap);
      setGoods(g.slice(0, SECTION_LIMIT));
      setCharacters(c);
      setProjects(p);
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    search(query);
  }, [query, search]);

  // 进入页面自动聚焦键盘
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, []);

  const hasResults = goods.length > 0 || characters.length > 0 || projects.length > 0;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: false }} />
      {/* 顶部搜索条：返回 + 输入框 + 清空 */}
      <SafeAreaView edges={['top']} className="flex-row items-center gap-1.5 px-2 pb-2.5">
        <Pressable hitSlop={10} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={palette.text} />
        </Pressable>
        <View className="flex-1 flex-row items-center gap-2 rounded-[20px] bg-black/5 px-3 py-2.5">
          <Ionicons name="search-outline" size={15} color={palette.icon} />
          <TextInput
            ref={inputRef}
            className="flex-1 py-0 text-[15px] text-ink"
            placeholder="搜索周边 / 人物 / 作品"
            placeholderTextColor={palette.icon}
            value={keyword}
            onChangeText={setKeyword}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {keyword.length > 0 && (
            <Pressable hitSlop={8} onPress={() => setKeyword('')}>
              <Ionicons name="close-circle" size={15} color={palette.icon} />
            </Pressable>
          )}
        </View>
      </SafeAreaView>

      {loading ? (
        <View className="flex-1 items-center justify-center gap-3 bg-background p-6">
          <ActivityIndicator size="large" color={palette.tint} />
        </View>
      ) : error.length > 0 ? (
        <StateView text={error} tone="error" />
      ) : !query ? (
        <View className="flex-1 items-center justify-center bg-background p-6">
          <Text className="text-center text-base leading-6 opacity-50 text-ink">
            输入关键词，同时搜索周边、人物与作品
          </Text>
        </View>
      ) : !hasResults ? (
        <StateView text="没有匹配的结果" />
      ) : (
        <ScrollView className="flex-1" contentContainerClassName="gap-5 p-[5px]">
          {goods.length > 0 && (
            <View className="gap-2">
              <Text className="text-[15px] font-semibold opacity-75 text-ink">周边 · {goods.length} 件</Text>
              <FlatList
                data={goods}
                keyExtractor={(item) => `g-${item.id}`}
                numColumns={2}
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const cover = item.coverPath ? coverUrls[item.coverPath] : undefined;
                  return (
                    <View className="w-1/2 p-[5px]">
                      <Pressable className="overflow-hidden" onPress={() => router.push(`/goods/${item.id}`)}>
                        <Image
                          source={cover ? { uri: cover } : PLACEHOLDER_GOODS}
                          className="aspect-square w-full rounded-[10px]"
                          contentFit="cover"
                          contentPosition="top"
                        />
                        <Text numberOfLines={1} className="mt-1.5 text-[14px] leading-5 font-semibold text-ink">
                          {item.name}
                        </Text>
                        <Text className="text-[12px] leading-[17px] opacity-[0.55] text-ink">{item.code}</Text>
                      </Pressable>
                    </View>
                  );
                }}
              />
            </View>
          )}

          {characters.length > 0 && (
            <View className="gap-2">
              <Text className="text-[15px] font-semibold opacity-75 text-ink">人物 · {characters.length} 位</Text>
              <FlatList
                data={characters}
                keyExtractor={(item) => `c-${item.id}`}
                numColumns={2}
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
                  return (
                    <View className="w-1/2 p-[5px]">
                      <Pressable className="overflow-hidden" onPress={() => router.push(`/c/${item.id}`)}>
                        <Image
                          source={avatar ? { uri: avatar } : PLACEHOLDER_PORTRAIT}
                          className="aspect-[3/4] w-full rounded-xl"
                          contentFit="cover"
                          contentPosition="top"
                        />
                        <Text numberOfLines={1} className="mt-1.5 text-[14px] leading-5 font-semibold text-ink">
                          {item.name}
                        </Text>
                      </Pressable>
                    </View>
                  );
                }}
              />
            </View>
          )}

          {projects.length > 0 && (
            <View className="gap-2">
              <Text className="text-[15px] font-semibold opacity-75 text-ink">作品 · {projects.length} 部</Text>
              <FlatList
                data={projects}
                keyExtractor={(item) => `p-${item.id}`}
                numColumns={2}
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
                  return (
                    <View className="w-1/2 p-[5px]">
                      <Pressable className="overflow-hidden" onPress={() => router.push(`/p/${item.id}`)}>
                        <Image
                          source={avatar ? { uri: avatar } : PLACEHOLDER_PORTRAIT}
                          className="aspect-[3/4] w-full rounded-xl"
                          contentFit="cover"
                          contentPosition="top"
                        />
                        <Text numberOfLines={1} className="mt-1.5 text-[14px] leading-5 font-semibold text-ink">
                          {item.name}
                        </Text>
                      </Pressable>
                    </View>
                  );
                }}
              />
            </View>
          )}
          {/* 底部安全区：edge-to-edge 下内容尾部不顶进手势条 */}
          <SafeAreaView edges={['bottom']} />
        </ScrollView>
      )}
    </View>
  );
}
