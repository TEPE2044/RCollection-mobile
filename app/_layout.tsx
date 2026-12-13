import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import '@/lib/nativewind-setup';
import '../global.css';

export const unstable_settings = {
  anchor: '(tabs)',
};

/** release 排障：全局 JS 错误可视化（吞掉异常停在页面便于截图，定位闪退原因后移除） */
function useCrashReporter() {
  useEffect(() => {
    const errorUtils = (
      globalThis as {
        ErrorUtils?: {
          getGlobalHandler: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
          setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
        };
      }
    ).ErrorUtils;
    if (!errorUtils) return;
    errorUtils.setGlobalHandler((error) => {
      const text =
        error instanceof Error
          ? `${error.name}: ${error.message}\n${(error.stack ?? '').slice(0, 500)}`
          : String(error);
      Alert.alert('已捕获错误', text.slice(0, 800), [{ text: '知道了' }]);
      // 故意不继续抛出：避免进程崩溃导致提示框一闪而过
    });
  }, []);
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  useCrashReporter();

  return (
    <GestureHandlerRootView className="flex-1">
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="mascot" options={{ title: '星遥的更衣室' }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
