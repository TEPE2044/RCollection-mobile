import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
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
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* 顶部搜索条：返回 + 输入框 + 清空 */}
      <View style={styles.topBar}>
        <Pressable hitSlop={10} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={palette.text} />
        </Pressable>
        <View style={[styles.inputWrap, { backgroundColor: '#00000010' }]}>
          <Ionicons name="search-outline" size={15} color={palette.icon} />
          <TextInput
            ref={inputRef}
            style={[styles.input, { color: palette.text }]}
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
        <ThemedView style={styles.center}>
          <ActivityIndicator size="large" color={palette.tint} />
        </ThemedView>
      ) : error.length > 0 ? (
        <ThemedView style={styles.center}>
          <ThemedText style={styles.errorText}>{error}</ThemedText>
        </ThemedView>
      ) : !query ? (
        <ThemedView style={styles.center}>
          <ThemedText style={styles.hintText}>输入关键词，同时搜索周边、人物与作品</ThemedText>
        </ThemedView>
      ) : !hasResults ? (
        <ThemedView style={styles.center}>
          <ThemedText style={styles.hintText}>没有匹配的结果</ThemedText>
        </ThemedView>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          onLayout={(e) => setListW(e.nativeEvent.layout.width)}>
          {goods.length > 0 && (
            <View style={styles.section}>
              <ThemedText style={styles.sectionTitle}>周边 · {goods.length} 件</ThemedText>
              <FlatList
                data={goods}
                keyExtractor={(item) => `g-${item.id}`}
                numColumns={2}
                columnWrapperStyle={styles.column}
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const cover = item.coverPath ? coverUrls[item.coverPath] : undefined;
                  return (
                    <Pressable
                      style={[styles.goodsCell, cellWidth ? { width: cellWidth } : null]}
                      onPress={() => router.push(`/goods/${item.id}`)}>
                      <Image
                        source={cover ? { uri: cover } : require('@/assets/images/placeholder-goods.jpg')}
                        style={styles.goodsCover}
                        contentFit="cover"
                      />
                      <ThemedText numberOfLines={1} style={styles.goodsName}>
                        {item.name}
                      </ThemedText>
                      <ThemedText style={styles.goodsCode}>{item.code}</ThemedText>
                    </Pressable>
                  );
                }}
              />
            </View>
          )}

          {characters.length > 0 && (
            <View style={styles.section}>
              <ThemedText style={styles.sectionTitle}>人物 · {characters.length} 位</ThemedText>
              <FlatList
                data={characters}
                keyExtractor={(item) => `c-${item.id}`}
                numColumns={2}
                columnWrapperStyle={styles.column}
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
                  return (
                    <Pressable
                      style={[styles.portraitCell, cellWidth ? { width: cellWidth } : null]}
                      onPress={() => router.push(`/c/${item.id}`)}>
                      <Image
                        source={avatar ? { uri: avatar } : require('@/assets/images/placeholder-portrait.jpg')}
                        style={styles.portraitCover}
                        contentFit="cover"
                      />
                      <ThemedText numberOfLines={1} style={styles.goodsName}>
                        {item.name}
                      </ThemedText>
                    </Pressable>
                  );
                }}
              />
            </View>
          )}

          {projects.length > 0 && (
            <View style={styles.section}>
              <ThemedText style={styles.sectionTitle}>作品 · {projects.length} 部</ThemedText>
              <FlatList
                data={projects}
                keyExtractor={(item) => `p-${item.id}`}
                numColumns={2}
                columnWrapperStyle={styles.column}
                scrollEnabled={false}
                renderItem={({ item }) => {
                  const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
                  return (
                    <Pressable
                      style={[styles.portraitCell, cellWidth ? { width: cellWidth } : null]}
                      onPress={() => router.push(`/p/${item.id}`)}>
                      <Image
                        source={avatar ? { uri: avatar } : require('@/assets/images/placeholder-portrait.jpg')}
                        style={styles.portraitCover}
                        contentFit="cover"
                      />
                      <ThemedText numberOfLines={1} style={styles.goodsName}>
                        {item.name}
                      </ThemedText>
                    </Pressable>
                  );
                }}
              />
            </View>
          )}
        </ScrollView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingTop: 48,
    paddingBottom: 10,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  hintText: {
    opacity: 0.5,
    textAlign: 'center',
  },
  errorText: {
    color: '#d9534f',
    textAlign: 'center',
  },
  content: {
    padding: 10,
    gap: 20,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    opacity: 0.75,
  },
  column: {
    gap: 10,
  },
  goodsCell: {
    // 不再用 flex:1：宽度由实测值精确给出，末行单元素保持正常格宽
    overflow: 'hidden',
  },
  goodsCover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
  },
  goodsName: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    marginTop: 6,
  },
  goodsCode: {
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.55,
  },
  portraitCell: {
    overflow: 'hidden',
  },
  portraitCover: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 12,
  },
});
