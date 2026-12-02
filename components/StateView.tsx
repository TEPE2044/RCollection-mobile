import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

// 整页空态用“暂无数据”插画 mira-empty，格子内占位用 mira-placeholder（components/placeholders），错误态单独用 mira-error
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MIRA_EMPTY = require('@/assets/images/mira-empty.jpg');
// @ts-ignore -- 图片资源由 Metro 打包，TS 无需类型
const MIRA_ERROR = require('@/assets/images/mira-error.jpg');

type Props = {
  text: string;
  /** 展示场景：error 显示红色文案，empty 使用常规文案 */
  tone?: 'error' | 'empty';
  /** 传入则在文案下方展示“重试”按钮 */
  retry?: () => void;
};

/** 错误/空态整页展示：empty 用“整理中”插画，error 用出错插画 + 文案 + 可选重试按钮 */
export function StateView({ text, tone = 'empty', retry }: Props) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background p-4">
      {/* 圆角裁切 + cover：插画自带底色，圆角后读作柔和插画卡，不与页面背景打架 */}
      <Image
        source={tone === 'error' ? MIRA_ERROR : MIRA_EMPTY}
        className="h-[220px] w-[220px] rounded-3xl"
        contentFit="cover"
      />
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
