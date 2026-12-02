import { View } from 'react-native';

type Props = {
  /** 占位格数 */
  count?: number;
  /** 格子封面比例：square 周边封面 / portrait 人物作品肖像 */
  variant?: 'square' | 'portrait';
};

/**
 * 列表首载骨架屏：与内容网格同构的占位格子。
 * 格子同样用 w-1/2 + 5px 内距组成 10px 间隙，占位高度按真实卡片结构排布
 */
export function GridSkeleton({ count = 6, variant = 'square' }: Props) {
  const cells = Array.from({ length: count }, (_, i) => i);
  return (
    <View className="flex-row flex-wrap px-[5px]">
      {cells.map((i) => (
        <View key={i} className="w-1/2 p-[5px]">
          <View className="animate-pulse overflow-hidden rounded-2xl bg-surface">
            <View className={variant === 'square' ? 'aspect-square w-full' : 'aspect-[3/4] w-full'} />
            <View className="gap-2 p-2.5">
              <View className="h-4 w-3/4 rounded bg-badge" />
              <View className="h-3.5 w-1/2 rounded bg-badge" />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
