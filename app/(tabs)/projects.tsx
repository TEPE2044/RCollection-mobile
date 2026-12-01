import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

// 作品展示：列表功能待实现，当前仅占位
export default function ProjectsScreen() {
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="subtitle">作品</ThemedText>
      <ThemedText>暂无数据：作品展示功能尚未实现</ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
});
