import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, Text, View } from 'react-native';

import { PLACEHOLDER_PORTRAIT } from '@/components/placeholders';

type Chip = {
  label: string;
  /** 点击跳转目标，由调用方决定（作品页→人物详情 / 人物页→作品详情） */
  onPress: () => void;
};

type Props = {
  imageUrl?: string;
  title: string;
  chips: Chip[];
};

/** 详情页大图头部（网易云歌手页结构）：肖像满铺 + 底部压暗渐变 + 名称与关联标签叠加 */
export function HeroHeader({ imageUrl, title, chips }: Props) {
  return (
    <View className="h-[280px] bg-[#1c1c20]">
      <Image
        source={imageUrl ? { uri: imageUrl } : PLACEHOLDER_PORTRAIT}
        className="absolute inset-0"
        contentFit="cover"
        contentPosition="top"
      />
      <LinearGradient
        colors={['rgba(0,0,0,0.12)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.9)']}
        className="absolute inset-0"
      />
      <View className="absolute inset-x-4 bottom-4 gap-2">
        <Text
          numberOfLines={2}
          className="text-[26px] leading-[34px] font-bold text-white [text-shadow-color:rgba(0,0,0,0.5)] [text-shadow-radius:4px]">
          {title}
        </Text>
        {chips.length > 0 && (
          <View className="flex-row flex-wrap gap-1.5">
            {chips.map((chip) => (
              <Pressable
                key={chip.label}
                className="rounded-md border border-white/30 bg-white/20 px-2 py-[3px]"
                onPress={chip.onPress}>
                <Text className="text-[12px] leading-[17px] text-white">{chip.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
