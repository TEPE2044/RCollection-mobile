import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

// 周边清单：列表功能待实现，当前仅占位
export default function GoodsScreen() {
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="subtitle">周边清单</ThemedText>
      <ThemedText>暂无数据：列表功能尚未实现</ThemedText>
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
