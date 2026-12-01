import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { ThemedText } from '@/components/themed-text';
import type { GoodsCard } from '@/lib/api/goods';

type Props = {
  goods: GoodsCard[];
  urlMap: Record<string, string>;
  emptyText: string;
};

/** 周边合集网格：详情页通用（3 列，封面 1:1，说明为 编号+名称，与 Web 端合集区口径一致） */
export function GoodsGrid({ goods, urlMap, emptyText }: Props) {
  const [gridW, setGridW] = useState(0);
  // 3 列网格：按实测宽度精确切分，末行单元素不拉伸占满
  const cellWidth = gridW > 0 ? (gridW - 20) / 3 : undefined;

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
      onLayout={(e) => setGridW(e.nativeEvent.layout.width)}
      scrollEnabled={false}
      renderItem={({ item }) => {
        const cover = item.coverPath ? urlMap[item.coverPath] : undefined;
        return (
          <Pressable
            style={[styles.item, cellWidth ? { width: cellWidth } : null]}
            onPress={() => router.push(`/goods/${item.id}`)}>
            <Image
              source={cover ? { uri: cover } : PLACEHOLDER_GOODS}
              style={styles.cover}
              contentFit="cover"
            />
            <ThemedText numberOfLines={1} style={styles.caption}>
              {item.code} {item.name}
            </ThemedText>
          </Pressable>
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
    // 宽度由 onLayout 实测后精确指定，避免末行单元素被拉伸
  },
  cover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 4,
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
