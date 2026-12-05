import { Ionicons } from '@expo/vector-icons';
import ImageViewer from 'react-native-image-zoom-viewer';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type PhotoViewerItem = {
  url: string;
  title?: string;
  subtitle?: string;
  date?: string;
};

type PhotoViewerProps = {
  visible: boolean;
  /** 打开时定位的页码；index prop 变化会重置库组件，滑动期间不能动它 */
  index: number;
  pics: PhotoViewerItem[];
  onClose: () => void;
};

/** 全屏相册查看器：捏合/双击缩放、横滑翻页、下滑退出、Android 返回键关闭；
 * 单击只切换信息栏（页码/关闭/图片说明）显隐。更衣室与详情页画廊共用 */
export function PhotoViewer({ visible, index, pics, onClose }: PhotoViewerProps) {
  const insets = useSafeAreaInsets();
  const [chromeVisible, setChromeVisible] = useState(true);

  useEffect(() => {
    if (visible) setChromeVisible(true);
  }, [visible]);

  return (
    // 库根节点是 flex:1 的普通 View（非绝对定位覆盖层），官方要求包在 Modal 里使用——
    // 同时获得全屏覆盖（含原生标题栏）与 Android 返回键关闭
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      {visible && pics.length > 0 ? (
        <ImageViewer
          imageUrls={pics.map((p) => ({ url: p.url }))}
          index={index}
          show
          backgroundColor="#000000"
          enableSwipeDown
          swipeDownThreshold={80}
          saveToLocalByLongPress={false}
          useNativeDriver
          onCancel={onClose}
          onClick={() => setChromeVisible((v) => !v)}
          renderIndicator={() => (
            // 库默认页码常驻且不受信息栏显隐控制，覆盖为空；计数在自绘头部里
            <View />
          )}
          renderHeader={(currentIndex) =>
            chromeVisible ? (
              // 库把头部当流式子元素渲染，必须绝对定位悬浮，否则会把图片区往下顶
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  zIndex: 10,
                  paddingTop: insets.top + 8,
                }}
                className="flex-row items-center justify-between px-4">
                <View className="rounded-full bg-black/50 px-3 py-1">
                  <Text className="text-[12px] font-medium text-white">
                    {(currentIndex ?? 0) + 1} / {pics.length}
                  </Text>
                </View>
                <Pressable
                  className="h-9 w-9 items-center justify-center rounded-full bg-black/50"
                  onPress={onClose}>
                  <Ionicons name="close" size={22} color="#ffffff" />
                </Pressable>
              </View>
            ) : (
              <View />
            )
          }
          renderFooter={(currentIndex) => {
            const pic = pics[currentIndex ?? 0];
            if (!chromeVisible || !pic || (!pic.title && !pic.subtitle && !pic.date)) {
              return <View />;
            }
            return (
              // 底部是 3 键导航栏覆盖区，insets 在 Modal 窗口里可能拿不到，兜底抬高
              <View
                style={{ paddingBottom: Math.max(insets.bottom, 24) + 24 }}
                className="items-center px-4">
                {pic.title ? (
                  <Text className="text-[15px] font-semibold text-white">{pic.title}</Text>
                ) : null}
                {pic.subtitle ? (
                  <Text className="mt-1 text-[12px] text-white/70">{pic.subtitle}</Text>
                ) : null}
                {pic.date ? (
                  <Text className="mt-1 text-[12px] text-white/70">{pic.date}</Text>
                ) : null}
              </View>
            );
          }}
        />
      ) : null}
    </Modal>
  );
}
