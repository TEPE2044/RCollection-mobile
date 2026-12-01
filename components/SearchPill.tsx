import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

/** Tab 顶部搜索入口胶囊：仅作跳转，真正的搜索在 /search 独立页 */
export function SearchPill({ hint }: { hint: string }) {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  return (
    <Pressable style={[styles.pill, { backgroundColor: '#00000010' }]} onPress={() => router.push('/search')}>
      <Ionicons name="search-outline" size={16} color={palette.icon} />
      <Text style={[styles.hint, { color: palette.icon }]} numberOfLines={1}>
        {hint}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 10,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 22,
  },
  hint: {
    flex: 1,
    fontSize: 15,
  },
});
