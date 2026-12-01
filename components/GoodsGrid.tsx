import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import type { GoodsCard } from '@/lib/api/goods';

type Props = {
  goods: GoodsCard[];
  urlMap: Record<string, string>;
  emptyText: string;
};

/** 周边合集网格：详情页通用（3 列，封面 1:1，说明为 编号+名称，与 Web 端合集区口径一致） */
export function GoodsGrid({ goods, urlMap, emptyText }: Props) {
  if (goods.length === 0) {
    return <ThemedText style={styles.empty}>{emptyText}</ThemedText>;
  }
  return (
    <FlatList
      data={goods}
      keyExtractor={(item) => String(item.id)}
      numColumns={3}
      columnWrapperStyle={styles.column}
      contentContainerStyle={styles.listContent}
      scrollEnabled={false}
      renderItem={({ item }) => {
        const cover = item.coverPath ? urlMap[item.coverPath] : undefined;
        return (
          <View style={styles.item}>
            {cover ? (
              <Image source={{ uri: cover }} style={styles.cover} contentFit="cover" />
            ) : (
              <View style={[styles.cover, styles.coverEmpty]}>
                <ThemedText style={styles.emptyIcon}>无图</ThemedText>
              </View>
            )}
            <ThemedText numberOfLines={1} style={styles.caption}>
              {item.code} {item.name}
            </ThemedText>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  listContent: {
    gap: 10,
  },
  column: {
    gap: 10,
  },
  item: {
    flex: 1,
  },
  cover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 4,
    backgroundColor: '#00000010',
  },
  coverEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    fontSize: 12,
    opacity: 0.4,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.7,
    marginTop: 4,
  },
  empty: {
    textAlign: 'center',
    opacity: 0.5,
    paddingVertical: 24,
  },
});
