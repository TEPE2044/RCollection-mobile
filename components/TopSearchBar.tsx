import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

/** 页面顶部搜索入口（设计稿风：淡紫底、无边框圆角条，位于状态栏正下方）：点击进入 /search 独立页 */
export function TopSearchBar() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();
  // 搜索条底色：light 淡紫 / dark 深紫黑
  const barBg = colorScheme === 'dark' ? '#1E1B2E' : '#F0EDFA';

  return (
    <View style={[styles.wrap, { backgroundColor: palette.background, paddingTop: insets.top + 8 }]}>
      <Pressable style={[styles.bar, { backgroundColor: barBg }]} onPress={() => router.push('/search')}>
        <Ionicons name="search-outline" size={18} color={palette.icon} />
        <Text style={[styles.hint, { color: palette.icon }]} numberOfLines={1}>
          搜索周边 / 人物 / 作品
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  hint: {
    flex: 1,
    fontSize: 15,
  },
});
