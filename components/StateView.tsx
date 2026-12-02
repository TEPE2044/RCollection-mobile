import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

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
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background p-4">
      <Image source={MIRA_404} className="h-[220px] w-[220px]" contentFit="contain" />
      <Text
        className={
          tone === 'error'
            ? 'text-center text-base leading-6 text-danger'
            : 'text-center text-base leading-6 text-ink'
        }>
        {text}
      </Text>
      {retry ? (
        <Pressable className="rounded-lg bg-tint px-6 py-2.5" onPress={retry}>
          <Text className="font-semibold text-white">重试</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
