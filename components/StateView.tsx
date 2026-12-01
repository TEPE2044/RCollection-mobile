import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MIRA_404 = require('@/assets/images/mira-404.jpg');

type Props = {
  text: string;
  /** 展示场景：error 显示红色文案，empty 使用常规文案 */
  tone?: 'error' | 'empty';
  /** 传入则在文案下方展示“重试”按钮 */
  retry?: () => void;
};

/** 错误/空态整页展示：Mira 404 插画 + 文案 + 可选重试按钮 */
export function StateView({ text, tone = 'empty', retry }: Props) {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  return (
    <ThemedView style={styles.wrap}>
      <Image source={MIRA_404} style={styles.image} contentFit="contain" />
      <ThemedText style={tone === 'error' ? styles.errorText : undefined}>{text}</ThemedText>
      {retry ? (
        <Pressable style={[styles.retryButton, { backgroundColor: palette.tint }]} onPress={retry}>
          <Text style={styles.retryText}>重试</Text>
        </Pressable>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
  },
  image: {
    width: 220,
    height: 220,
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
