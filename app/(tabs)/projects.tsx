import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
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
import { listProjects, type ProjectListItem } from '@/lib/api/project';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

export default function ProjectsScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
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
  // 设计稿配色：白卡片（dark 深紫黑）、关联人数徽标浅紫底
  const cardBg = isDark ? '#1E1B2E' : '#FFFFFF';
  const badgeBg = isDark ? '#2A2540' : '#F0EDFA';

  const renderItem = ({ item }: { item: ProjectListItem }) => {
    const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
    return (
      <Pressable
        style={[styles.cell, cellWidth ? { width: cellWidth } : null]}
        onPress={() => router.push(`/p/${item.id}`)}>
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
            {/* 关联人数徽标：浅紫底 + 紫字 */}
            <View style={[styles.countBadge, { backgroundColor: badgeBg }]}>
              <Text style={[styles.countBadgeText, { color: palette.tint }]}>{item.characterCount} 位关联人物</Text>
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
      <FlatList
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
            <ThemedText>没有匹配的作品</ThemedText>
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
    gap: 12,
    padding: 16,
  },
  listContent: {
    padding: 10,
    paddingTop: 4,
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
