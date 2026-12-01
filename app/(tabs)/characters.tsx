import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { PLACEHOLDER_PORTRAIT } from '@/components/placeholders';
import { TopSearchBar } from '@/components/TopSearchBar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { listCharacters, type CharacterListItem } from '@/lib/api/character';
import { listProjectOptions, type ProjectOption } from '@/lib/api/project';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

export default function CharactersScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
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
  // 设计稿配色：白卡片（dark 深紫黑）、筛选 chip 浅紫底、件数徽标浅紫底
  const cardBg = isDark ? '#1E1B2E' : '#FFFFFF';
  const chipBg = isDark ? '#1E1B2E' : '#F0EDFA';
  const badgeBg = isDark ? '#2A2540' : '#F0EDFA';

  const renderItem = ({ item }: { item: CharacterListItem }) => {
    const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
    return (
      <Pressable
        style={[styles.cell, cellWidth ? { width: cellWidth } : null]}
        onPress={() => router.push(`/c/${item.id}`)}>
        <View style={[styles.card, { backgroundColor: cardBg }]}>
          <Image
            source={avatar ? { uri: avatar } : PLACEHOLDER_PORTRAIT}
            style={styles.portrait}
            contentFit="cover"
          />
          <View style={styles.cardInfo}>
            <ThemedText numberOfLines={1} style={styles.name}>
              {item.name}
            </ThemedText>
            {/* 件数徽标：浅紫底 + 紫字 */}
            <View style={[styles.countBadge, { backgroundColor: badgeBg }]}>
              <Text style={[styles.countBadgeText, { color: palette.tint }]}>{item.goodsCount} 件周边</Text>
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator size="large" color={palette.tint} />
      </ThemedView>
    );
  }

  if (error.length > 0 && items.length === 0) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText style={styles.errorText}>{error}</ThemedText>
        <Pressable style={[styles.retryButton, { backgroundColor: palette.tint }]} onPress={load}>
          <Text style={styles.retryText}>重试</Text>
        </Pressable>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <TopSearchBar />
      {/* 作品筛选 chips：单行横滑展示局部（作品多时不撑爆版面），选项拉取失败时不渲染；
          点击已选中的 chip 可取消筛选，全部作品 chip 等价于清空筛选 */}
      {optionsReady && projectOptions.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chipsRow}>
          <Pressable
            style={[styles.chip, { backgroundColor: selectedProject === undefined ? palette.tint : chipBg }]}
            onPress={() => setSelectedProject(undefined)}>
            <Text
              style={[
                styles.chipText,
                { color: selectedProject === undefined ? '#FFFFFF' : palette.text },
              ]}>
              全部作品
            </Text>
          </Pressable>
          {projectOptions.map((p) => {
            const selected = selectedProject === p.id;
            return (
              <Pressable
                key={p.id}
                style={[styles.chip, { backgroundColor: selected ? palette.tint : chipBg }]}
                onPress={() => setSelectedProject((prev) => (prev === p.id ? undefined : p.id))}>
                <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : palette.text }]}>{p.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <FlatList
        style={styles.flex}
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={styles.column}
        contentContainerStyle={styles.listContent}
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
          <ThemedView style={styles.center}>
            <ThemedText>没有匹配的人物</ThemedText>
          </ThemedView>
        }
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 16,
  },
  chipsScroll: {
    // 单行横滑：自我收缩避免占满剩余高度
    flexGrow: 0,
  },
  chipsRow: {
    // 注意：这里不能加 alignItems: 'flex-start'——会让横滑容器纵向按内容收缩、
    // 裁掉 chip 胶囊下缘，视觉上文字贴死下方列表（纵向拉伸由 flexGrow: 0 兜住）
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 10,
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  listContent: {
    padding: 10,
    paddingTop: 6,
    gap: 10,
  },
  column: {
    gap: 10,
  },
  cell: {
    // 宽度由 onLayout 实测后精确指定，避免末行单元素被拉伸
  },
  card: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  portrait: {
    width: '100%',
    aspectRatio: 3 / 4,
  },
  cardInfo: {
    padding: 10,
    gap: 6,
  },
  name: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  countBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  countBadgeText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
  },
  errorText: {
    color: '#d9534f',
    textAlign: 'center',
  },
  retryButton: {
    borderRadius: 8,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
});
