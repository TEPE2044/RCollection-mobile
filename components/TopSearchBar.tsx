import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

/** 页面顶部搜索入口（长方形，位于状态栏正下方）：点击进入 /search 独立页 */
export function TopSearchBar() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { backgroundColor: palette.background, paddingTop: insets.top + 8 }]}>
      <Pressable
        style={[styles.bar, { backgroundColor: '#00000008', borderColor: '#00000015' }]}
        onPress={() => router.push('/search')}>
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
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  hint: {
    flex: 1,
    fontSize: 15,
  },
});
