/**
 * NativeWind 组件适配：把 className 桥接到 babel 转换覆盖不到的地方。
 * RN 核心组件（View/Text/Pressable/TextInput 等）由 jsxImportSource 转换自动支持；
 * 这里只登记第三方组件与 FlatList / ScrollView 的内部容器 prop。
 */
import { FlatList, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { cssInterop } from 'nativewind';

// FlatList / ScrollView 的内容容器与列容器是内部 ScrollView 的 style，
// className 不会自动映射到它们，需要手动登记 className 变体
cssInterop(FlatList, {
  contentContainerClassName: 'contentContainerStyle',
  columnWrapperClassName: 'columnWrapperStyle',
});
cssInterop(ScrollView, {
  contentContainerClassName: 'contentContainerStyle',
});

// 第三方视觉组件：className → style
cssInterop(Image, { className: 'style' });
cssInterop(LinearGradient, { className: 'style' });
cssInterop(SafeAreaView, { className: 'style' });
cssInterop(GestureHandlerRootView, { className: 'style' });

// TS 类型补全：第三方组件的 className / 内部容器 className
declare module 'react-native' {
  interface FlatListProps<ItemT> {
    contentContainerClassName?: string;
    columnWrapperClassName?: string;
  }
  interface ScrollViewProps {
    contentContainerClassName?: string;
  }
}
declare module 'expo-image' {
  interface ImageProps {
    className?: string;
  }
}
declare module 'react-native-gesture-handler' {
  interface GestureHandlerRootViewProps {
    className?: string;
  }
}
// LinearGradient / SafeAreaView 的 props 继承自 react-native ViewProps，
// className 类型随核心 ViewProps 增强自动可用，无需在此声明
