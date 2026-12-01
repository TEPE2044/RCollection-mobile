import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

/** 页面顶部搜索入口（设计稿风：淡紫底、无边框圆角条，位于状态栏正下方）：点击进入 /search 独立页 */
export function TopSearchBar() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();

  return (
    <View className="px-3 pb-2 bg-mist dark:bg-night" style={{ paddingTop: insets.top + 8 }}>
      <Pressable
        className="flex-row items-center gap-2.5 h-11 rounded-xl px-3 bg-lilac dark:bg-panel"
        onPress={() => router.push('/search')}>
        <Ionicons name="search-outline" size={18} color={palette.icon} />
        <Text className="flex-1 text-[15px] text-muted dark:text-muteddark" numberOfLines={1}>
          搜索周边 / 人物 / 作品
        </Text>
      </Pressable>
    </View>
  );
}
