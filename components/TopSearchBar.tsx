import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

/** 页面顶部搜索入口（淡紫底、无边框圆角条，位于状态栏正下方）：点击进入 /search 独立页 */
export function TopSearchBar() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  return (
    <SafeAreaView edges={['top']} className="bg-background px-3 pb-2 pt-2">
      <Pressable
        className="h-11 flex-row items-center gap-2.5 rounded-xl bg-chip px-3"
        onPress={() => router.push('/search')}>
        <Ionicons name="search-outline" size={18} color={palette.icon} />
        <Text numberOfLines={1} className="flex-1 text-[15px] text-muted">
          搜索周边 / 人物 / 作品
        </Text>
      </Pressable>
    </SafeAreaView>
  );
}
