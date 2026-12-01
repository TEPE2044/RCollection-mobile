import { Ionicons } from '@expo/vector-icons';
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

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { listCharacters, type CharacterListItem } from '@/lib/api/character';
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

  const load = useCallback(async () => {
    try {
      const rows = await listCharacters();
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

  const renderItem = ({ item }: { item: CharacterListItem }) => {
    const avatar = item.avatar ? avatarUrls[item.avatar] : undefined;
    return (
      <Pressable
        style={[styles.row, { backgroundColor: palette.background }]}
        onPress={() => router.push(`/character/${item.id}`)}>
        {avatar ? (
          <Image source={{ uri: avatar }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={[styles.avatar, styles.avatarEmpty]}>
            <Ionicons name="person-outline" size={24} color={palette.icon} />
          </View>
        )}
        <View style={styles.rowInfo}>
          <ThemedText numberOfLines={1} style={styles.name}>
            {item.name}
          </ThemedText>
          <ThemedText numberOfLines={1} style={styles.sub}>
            {item.projectNames.length > 0 ? item.projectNames.join(' / ') : '未关联作品'}
          </ThemedText>
        </View>
        <View style={[styles.countBadge, { backgroundColor: palette.tint }]}>
          <Text style={styles.countText}>{item.goodsCount} 件</Text>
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
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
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
            <ThemedText>暂无人物数据</ThemedText>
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
    padding: 8,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: 10,
    gap: 10,
    elevation: 1,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 8,
  },
  avatarEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00000010',
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
  },
  sub: {
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.6,
  },
  countBadge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  countText: {
    color: '#fff',
    fontSize: 12,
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
