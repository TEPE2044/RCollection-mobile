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
  // 结果区实测宽度：用于 2 列网格精确切分（末行单元素不拉伸占满整行）
  const [listW, setListW] = useState(0);
  const cellWidth = listW > 0 ? (listW - 20 - 10) / 2 : undefined;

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
    <View className="flex-1 bg-mist dark:bg-night">
      <Stack.Screen options={{ headerShown: false }} />
      {/* 顶部搜索条：返回 + 输入框 + 清空 */}
      <View className="flex-row items-center gap-1.5 px-2 pt-12 pb-2.5">
        <Pressable hitSlop={10} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={palette.text} />
        </Pressable>
        <View className="flex-1 flex-row items-center gap-2 px-3 py-2.5 rounded-[20px] bg-[#00000010]">
          <Ionicons name="search-outline" size={15} color={palette.icon} />
          <TextInput
            ref={inputRef}
            className="flex-1 text-[15px] py-0 text-ink dark:text-snow"
            placeholder="搜索周边 / 人物 / 作品"
            placeholderTextColor={palette.icon}
            value={keyword}
            onChangeText={setKeyword}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {keyword.length > 0 && (
            <Pressable onPress={() => setKeyword('')} hitSlop={8}>
              <Ionicons name="close-circle" size={15} color={palette.icon} />
            </Pressable>
          )}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center p-6 bg-mist dark:bg-night">
          <ActivityIndicator size="large" color={palette.tint} />
        </View>
      ) : error.length > 0 ? (
        <View className="flex-1 items-center justify-center p-6 bg-mist dark:bg-night">
          <Text className="text-base leading-6 text-danger text-center">{error}</Text>
        </View>
      ) : !query ? (
        <View className="flex-1 items-center justify-center p-6 bg-mist dark:bg-night">
          <Text className="text-base leading-6 opacity-50 text-center text-ink dark:text-snow">
            输入关键词，同时搜索周边、人物与作品
          </Text>
        </View>
      ) : !hasResults ? (
        <View className="flex-1 items-center justify-center p-6 bg-mist dark:bg-night">
          <Text className="text-base leading-6 opacity-50 text-center text-ink dark:text-snow">
            没有匹配的结果
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerClassName="p-2.5 gap-5"
          onLayout={(e) => setListW(e.nativeEvent.layout.width)}>
          {goods.length > 0 && (
            <View className="gap-2">
              <Text className="text-[15px] leading-6 font-semibold opacity-75 text-ink dark:text-snow">
                周边 · {goods.length} 件
              </Text>
              <FlatList
                data={goods}
                keyExtractor={(item) => `g-${item.id}`}
                numColumns={2}
                columnWrapperClassName="gap-2.5"
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const cover = item.coverPath ? coverUrls[item.coverPath] : undefined;
                  return (
                    <Pressable
                      className="overflow-hidden"
                      style={cellWidth ? { width: cellWidth } : null}
                      onPress={() => router.push(`/goods/${item.id}`)}>
                      <Image
                        source={cover ? { uri: cover } : require('@/assets/images/placeholder-goods.jpg')}
                        style={{ width: '100%', aspectRatio: 1, borderRadius: 10 }}
                        contentFit="cover"
                      />
                      <Text
                        numberOfLines={1}
                        className="text-sm leading-5 font-semibold mt-1.5 text-ink dark:text-snow">
                        {item.name}
                      </Text>
                      <Text className="text-xs leading-[17px] opacity-55 text-ink dark:text-snow">
                        {item.code}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          )}

          {characters.length > 0 && (
            <View className="gap-2">
              <Text className="text-[15px] leading-6 font-semibold opacity-75 text-ink dark:text-snow">
                人物 · {characters.length} 位
              </Text>
              <FlatList
                data={characters}
                keyExtractor={(item) => `c-${item.id}`}
                numColumns={2}
                columnWrapperClassName="gap-2.5"
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
                  return (
                    <Pressable
                      className="overflow-hidden"
                      style={cellWidth ? { width: cellWidth } : null}
                      onPress={() => router.push(`/c/${item.id}`)}>
                      <Image
                        source={avatar ? { uri: avatar } : require('@/assets/images/placeholder-portrait.jpg')}
                        style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 12 }}
                        contentFit="cover"
                      />
                      <Text
                        numberOfLines={1}
                        className="text-sm leading-5 font-semibold mt-1.5 text-ink dark:text-snow">
                        {item.name}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          )}

          {projects.length > 0 && (
            <View className="gap-2">
              <Text className="text-[15px] leading-6 font-semibold opacity-75 text-ink dark:text-snow">
                作品 · {projects.length} 部
              </Text>
              <FlatList
                data={projects}
                keyExtractor={(item) => `p-${item.id}`}
                numColumns={2}
                columnWrapperClassName="gap-2.5"
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
                  return (
                    <Pressable
                      className="overflow-hidden"
                      style={cellWidth ? { width: cellWidth } : null}
                      onPress={() => router.push(`/p/${item.id}`)}>
                      <Image
                        source={avatar ? { uri: avatar } : require('@/assets/images/placeholder-portrait.jpg')}
                        style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 12 }}
                        contentFit="cover"
                      />
                      <Text
                        numberOfLines={1}
                        className="text-sm leading-5 font-semibold mt-1.5 text-ink dark:text-snow">
                        {item.name}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}
