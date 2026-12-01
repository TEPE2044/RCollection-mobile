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
  const absoluteFillStyle = { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 };

  return (
    <View className="h-[280px] bg-[#1c1c20]">
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={absoluteFillStyle} contentFit="cover" />
      ) : (
        <Image source={PLACEHOLDER_PORTRAIT} style={absoluteFillStyle} contentFit="cover" />
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0.12)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.9)']}
        style={absoluteFillStyle}
      />
      <View className="absolute left-4 right-4 bottom-4 gap-2">
        <Text
          numberOfLines={2}
          className="text-white text-[26px] leading-[34px] font-bold"
          style={{ textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4 }}>
          {title}
        </Text>
        {chips.length > 0 && (
          <View className="flex-row flex-wrap gap-1.5">
            {chips.map((chip) => (
              <View
                key={chip}
                className="rounded-md bg-white/[0.18] border-hairline border-white/[0.35] px-2 py-[3px]">
                <Text className="text-white text-xs leading-[17px]">{chip}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
