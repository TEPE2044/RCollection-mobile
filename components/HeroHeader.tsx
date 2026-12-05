import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, View } from 'react-native';

import { PLACEHOLDER_PORTRAIT } from '@/components/placeholders';

type Props = {
  imageUrl?: string;
  title: string;
  chips: string[];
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
              <View key={chip} className="rounded-md border border-white/30 bg-white/20 px-2 py-[3px]">
                <Text className="text-[12px] leading-[17px] text-white">{chip}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
