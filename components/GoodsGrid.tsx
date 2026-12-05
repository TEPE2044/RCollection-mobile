import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import type { GoodsCard } from '@/lib/api/goods';

type Props = {
  goods: GoodsCard[];
  urlMap: Record<string, string>;
  emptyText: string;
};

/**
 * 周边合集网格：详情页通用（3 列，封面 1:1，说明为 编号+名称，与 Web 端合集区口径一致）。
 * 格子用 w-1/3 + 5px 内距组成 10px 网格间隙，末行单元素天然保持 1/3 格宽不拉伸
 */
export function GoodsGrid({ goods, urlMap, emptyText }: Props) {
  if (goods.length === 0) {
    return <Text className="py-6 text-center text-base leading-6 opacity-50 text-ink">{emptyText}</Text>;
  }
  return (
    <FlatList
      data={goods}
      keyExtractor={(item) => String(item.id)}
      numColumns={3}
      scrollEnabled={false}
      contentContainerClassName="px-[5px]"
      renderItem={({ item }) => {
        const cover = item.coverPath ? urlMap[item.coverPath] : undefined;
        return (
          <View className="w-1/3 p-[5px]">
            <Pressable onPress={() => router.push(`/goods/${item.id}`)}>
              <Image
                source={cover ? { uri: cover } : PLACEHOLDER_GOODS}
                className="aspect-square w-full rounded"
                contentFit="cover"
                contentPosition="top"
              />
              <Text numberOfLines={1} className="mt-1 text-[12px] leading-[17px] opacity-70 text-ink">
                {item.code} {item.name}
              </Text>
            </Pressable>
          </View>
        );
      }}
    />
  );
}
