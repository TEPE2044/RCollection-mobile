import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import type { ComponentType } from 'react';

type Props = {
  imageUrl?: string;
  fallbackIcon: keyof typeof Ionicons.glyphMap;
  title: string;
  chips: string[];
};

/** 详情页大图头部（网易云歌手页结构）：肖像满铺 + 底部压暗渐变 + 名称与关联标签叠加 */
export function HeroHeader({ imageUrl, fallbackIcon, title, chips }: Props) {
  const IoniconsComp = Ionicons as unknown as ComponentType<{
    name: keyof typeof Ionicons.glyphMap;
    size: number;
    color: string;
  }>;
  return (
    <View style={styles.hero}>
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.heroEmpty]}>
          <IoniconsComp name={fallbackIcon} size={56} color="#ffffff59" />
        </View>
      )}
      <LinearGradient
        colors={['rgba(0,0,0,0.12)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.9)']}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.heroBottom}>
        <Text numberOfLines={2} style={styles.heroTitle}>
          {title}
        </Text>
        {chips.length > 0 && (
          <View style={styles.chipRow}>
            {chips.map((chip) => (
              <View key={chip} style={styles.chip}>
                <Text style={styles.chipText}>{chip}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: 280,
    backgroundColor: '#1c1c20',
  },
  heroEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBottom: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    gap: 8,
  },
  heroTitle: {
    color: '#fff',
    fontSize: 26,
    lineHeight: 34,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipText: {
    color: '#fff',
    fontSize: 12,
    lineHeight: 17,
  },
});
