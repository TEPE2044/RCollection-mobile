import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import * as FileSystem from 'expo-file-system';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { vars } from 'nativewind';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { PhotoViewer } from '@/components/PhotoViewer';
import { StateView } from '@/components/StateView';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSession } from '@/hooks/use-session';
import { Colors } from '@/constants/theme';
import {
  addGoodsPic,
  deleteGoods,
  deleteGoodsPic,
  fetchGoodsDetail,
  setGoodsHave,
  setGoodsQty,
  type GoodsDetail,
} from '@/lib/api/goods';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

// 图片上传预检上限（与 Web 端口径一致：10MB 直接拦截）
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// 待上传队列项：uri 仅供本地预览展示，bytes 是已解码的原始数据
type PendingPic = {
  key: string;
  uri: string;
  bytes: Uint8Array;
  ext: string;
};

export default function GoodsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goodsId = Number(id);
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // 游客浏览：只读展示，管理动作一律引导去登录
  const session = useSession();
  const isGuest = !session;

  const [detail, setDetail] = useState<GoodsDetail | null>(null);
  const [picUrls, setPicUrls] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // 轻管理操作各自的防重锁
  const [haveLock, setHaveLock] = useState(false);
  const [qtyLock, setQtyLock] = useState(false);
  const [uploading, setUploading] = useState(false);
  // 头图全屏查看：null 关闭，否则为打开时定位的画廊页码
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  // 补图两段式：选图先弹预览（完整不裁剪），确认后进待上传队列（可删除），
  // 点「保存更改」才真正上传；bytes/ext 在选图时就解析好，保存时直接用
  const [preview, setPreview] = useState<PendingPic | null>(null);
  const [pendingPics, setPendingPics] = useState<PendingPic[]>([]);
  // 删除操作（单图/整条）进行中的防重锁
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchGoodsDetail(goodsId);
      const paths = data.pics.map((p) => p.pic);
      setPicUrls(paths.length ? await signedUrls(paths) : {});
      setDetail(data);
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      setLoading(false);
    }
  }, [goodsId]);

  useEffect(() => {
    if (Number.isFinite(goodsId)) load();
  }, [load, goodsId]);

  /** 轻管理通用执行器：防重锁 → 请求 → 成功刷新数据 / 失败解锁并报错 */
  const runAction = async (action: () => Promise<unknown>, lockSetter: (v: boolean) => void) => {
    lockSetter(true);
    try {
      await action();
      await load();
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      lockSetter(false);
    }
  };

  const handleHaveToggle = (value: boolean) => {
    if (haveLock) return;
    if (isGuest) {
      router.push('/login');
      return;
    }
    // 开关类操作：请求期间锁定，完成后解锁允许再次切换（与一次性提交按钮的永久锁死语义不同）
    runAction(() => setGoodsHave(goodsId, value), setHaveLock);
  };

  const handleQtyChange = (delta: number) => {
    if (qtyLock || !detail) return;
    if (isGuest) {
      router.push('/login');
      return;
    }
    const next = detail.qty + delta;
    if (next < 1) return;
    setQtyLock(true);
    runAction(() => setGoodsQty(goodsId, next), setQtyLock);
  };

  /** 补图统一入口：预检大小后弹预览确认（相册选取与拍照共用），不直接上传 */
  const stageFromAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    // 预检大小：超出 10MB 直接拦截（fileSize 缺失时经 FileSystem 补查）
    let size = asset.fileSize ?? 0;
    if (!size) {
      const info = await FileSystem.getInfoAsync(asset.uri);
      size = 'size' in info ? info.size : 0;
    }
    if (size > MAX_UPLOAD_BYTES) {
      setError('图片超过 10MB 上限，请压缩后再选');
      return;
    }
    const ext = asset.mimeType?.includes('png') ? 'png' : 'jpg';
    const bytes = new Uint8Array(decode(asset.base64 ?? ''));
    if (bytes.length === 0) return;
    setPreview({ key: `${Date.now()}`, uri: asset.uri, bytes, ext });
  };

  const handlePickImage = async () => {
    if (uploading) return;
    if (isGuest) {
      router.push('/login');
      return;
    }
    // Android 需显式申请相册权限（iOS 会自动弹窗，这里统一先请求）
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('未获得相册访问权限，请在系统设置中开启');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    await stageFromAsset(result.assets[0]);
  };

  const handleTakePhoto = async () => {
    if (uploading) return;
    if (isGuest) {
      router.push('/login');
      return;
    }
    // 拍照需显式申请相机权限
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError('未获得相机权限，请在系统设置中开启');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    await stageFromAsset(result.assets[0]);
  };

  /** 预览确认：进待上传队列 */
  const confirmPreview = () => {
    if (!preview) return;
    setPendingPics((list) => [...list, preview]);
    setPreview(null);
  };

  const removePending = (key: string) => {
    if (uploading) return;
    setPendingPics((list) => list.filter((p) => p.key !== key));
  };

  /** 保存更改：逐张上传队列，全部成功后清空并刷新；中途失败保留队列可重试 */
  const handleSavePending = async () => {
    if (uploading || pendingPics.length === 0 || isGuest) return;
    setUploading(true);
    try {
      for (const p of pendingPics) {
        await addGoodsPic(goodsId, p.bytes, p.ext);
      }
      setPendingPics([]);
      await load();
      setError('');
    } catch (raw) {
      setError(toApiError(raw).message);
    } finally {
      setUploading(false);
    }
  };

  /** 删除单张图片：二次确认后删行并清桶内文件 */
  const handleDeletePic = (pic: string) => {
    if (deleting) return;
    if (isGuest) {
      router.push('/login');
      return;
    }
    Alert.alert('删除这张图', '删除后无法恢复，图片文件也会一并清除。', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          setDeleting(true);
          deleteGoodsPic(goodsId, pic)
            .then(() => load())
            .catch((raw) => setError(toApiError(raw).message))
            .finally(() => setDeleting(false));
        },
      },
    ]);
  };

  /** 删除整条周边：二次确认，行级联清理 + 桶内文件清理，完成后返回列表 */
  const handleDeleteGoods = () => {
    if (deleting || !detail) return;
    if (isGuest) {
      router.push('/login');
      return;
    }
    Alert.alert(
      '删除周边',
      `将删除「${detail.name}（${detail.code}）」及其全部图片与关联，无法恢复。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            deleteGoods(goodsId)
              .then(() => router.back())
              .catch((raw) => setError(toApiError(raw).message))
              .finally(() => setDeleting(false));
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background p-4">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0 && !detail) {
    return (
      <StateView
        text={error}
        tone="error"
        retry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  if (!detail) {
    return <StateView text="周边不存在或已被删除" />;
  }

  return (
    <View className="flex-1 bg-background">
      {/* 透明头部会让头图顶进状态栏危险区，保持常规头部使内容从其下方开始 */}
      <Stack.Screen options={{ title: detail.code }} />
      <ScrollView contentContainerClassName="gap-3 pb-[5px]">
        {/* 图片画廊：横滑翻页 + 页码点（页宽为动态窗口宽度，走 NativeWind vars 注入 CSS 变量） */}
        <View className="relative">
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) =>
              setPage(Math.round(e.nativeEvent.contentOffset.x / width))
            }>
            <View
              style={vars({ '--page-w': `${width}px` })}
              className="flex-row">
              {detail.pics.length > 0 ? (
                detail.pics.map((p, i) => (
                  // 裁切锚定顶部（人物头脸在上半部），点按进入全屏相册
                  <Pressable
                    key={p.pic}
                    className="w-[var(--page-w)]"
                    onPress={() => setViewerIndex(i)}
                    onLongPress={() => handleDeletePic(p.pic)}>
                    <Image
                      source={{ uri: picUrls[p.pic] }}
                      className="aspect-square w-full"
                      contentFit="cover"
                      contentPosition="top"
                    />
                  </Pressable>
                ))
              ) : (
                <Image
                  source={PLACEHOLDER_GOODS}
                  className="aspect-square w-[var(--page-w)]"
                  contentFit="cover"
                />
              )}
            </View>
          </ScrollView>
          {detail.pics.length > 1 && (
            <View className="absolute inset-x-0 bottom-2.5 flex-row justify-center gap-[5px]">
              {detail.pics.map((p, i) => (
                <View
                  key={p.pic}
                  className={i === page ? 'h-1.5 w-1.5 rounded-full bg-white' : 'h-1.5 w-1.5 rounded-full bg-white/40'}
                />
              ))}
            </View>
          )}
        </View>
        {!isGuest && detail.pics.length > 0 && (
          <Text className="-mt-1.5 text-center text-[11px] opacity-40 text-ink">
            长按图片可删除该图
          </Text>
        )}

        <View className="gap-2 p-3">
          <Text className="text-[32px] leading-8 font-bold text-ink">{detail.name}</Text>
          <Text className="text-[13px] leading-[19px] opacity-60 text-ink">{detail.code}</Text>
          {detail.tagNames.length > 0 && (
            <View className="flex-row flex-wrap gap-1.5">
              {detail.tagNames.map((name) => (
                <View key={name} className="rounded-md border border-tint px-2 py-[3px]">
                  <Text className="text-[12px] leading-[17px] text-ink">{name}</Text>
                </View>
              ))}
            </View>
          )}
          {detail.memo ? <Text className="text-[14px] leading-[21px] text-ink">{detail.memo}</Text> : null}

          {/* 游客提示：管理区按钮点击会引导去登录 */}
          {isGuest && (
            <Text className="text-[13px] leading-[18px] text-muted">登录后可管理拥有状态、数量与图片</Text>
          )}

          {/* 轻管理区：拥有状态 / 数量 / 补图 */}
          <View className="mt-2 rounded-[10px] border border-line px-3.5">
            <View className="flex-row items-center justify-between gap-3 py-3">
              <Text className="text-base leading-6 text-ink">拥有状态</Text>
              <View className="flex-row items-center gap-2.5">
                <Text
                  className={
                    detail.have
                      ? 'text-[14px] font-semibold text-owned'
                      : 'text-[14px] font-semibold text-unowned'
                  }>
                  {detail.have ? '已拥有' : '未拥有'}
                </Text>
                {/* Switch trackColor 为原生 prop，色值取 constants/theme.ts */}
                <Switch
                  value={detail.have}
                  onValueChange={handleHaveToggle}
                  disabled={haveLock}
                  trackColor={{ true: palette.owned, false: palette.trackOff }}
                />
              </View>
            </View>
            <View className="flex-row items-center justify-between gap-3 border-t border-line py-3">
              <Text className="text-base leading-6 text-ink">数量</Text>
              <View className="flex-row items-center gap-3.5">
                <Pressable
                  className={
                    !detail.have || qtyLock
                      ? 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint opacity-50'
                      : 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint'
                  }
                  disabled={!detail.have || qtyLock}
                  onPress={() => handleQtyChange(-1)}>
                  <Text className="text-[18px] font-semibold text-white">−</Text>
                </Pressable>
                <Text className="min-w-[28px] text-center text-[17px] font-semibold text-ink">
                  {detail.qty}
                </Text>
                <Pressable
                  className={
                    !detail.have || qtyLock
                      ? 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint opacity-50'
                      : 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint'
                  }
                  disabled={!detail.have || qtyLock}
                  onPress={() => handleQtyChange(1)}>
                  <Text className="text-[18px] font-semibold text-white">＋</Text>
                </Pressable>
              </View>
            </View>
            <View className="flex-row items-center justify-between gap-3 border-t border-line py-3">
              <Text className="text-base leading-6 text-ink">补充图片</Text>
              <View className="flex-row gap-2">
                <Pressable
                  className={
                    uploading
                      ? 'rounded-lg bg-tint px-4 py-[9px] opacity-50'
                      : 'rounded-lg bg-tint px-4 py-[9px]'
                  }
                  disabled={uploading}
                  onPress={handlePickImage}>
                  <Text className="text-[14px] font-semibold text-white">从相册选取</Text>
                </Pressable>
                <Pressable
                  className={
                    uploading
                      ? 'rounded-lg bg-tint px-4 py-[9px] opacity-50'
                      : 'rounded-lg bg-tint px-4 py-[9px]'
                  }
                  disabled={uploading}
                  onPress={handleTakePhoto}>
                  <Text className="text-[14px] font-semibold text-white">拍照上传</Text>
                </Pressable>
              </View>
            </View>
            {/* 待上传区：确认后的图先进队列，可单独删除；保存更改才真正上传 */}
            {pendingPics.length > 0 && (
              <View className="border-t border-line py-3">
                <View className="flex-row items-center justify-between">
                  <Text className="text-base leading-6 text-ink">
                    待上传 {pendingPics.length} 张
                  </Text>
                  <Pressable
                    className={
                      uploading
                        ? 'flex-row items-center gap-1.5 rounded-lg bg-tint px-3.5 py-2 opacity-60'
                        : 'flex-row items-center gap-1.5 rounded-lg bg-tint px-3.5 py-2'
                    }
                    disabled={uploading}
                    onPress={handleSavePending}>
                    {uploading ? <ActivityIndicator color="#fff" size="small" /> : null}
                    <Text className="text-[13px] font-semibold text-white">保存更改</Text>
                  </Pressable>
                </View>
                <View className="mt-2.5 flex-row flex-wrap gap-3">
                  {pendingPics.map((p) => (
                    <View key={p.key} className="relative">
                      <Image
                        source={{ uri: p.uri }}
                        className="h-16 w-16 rounded-lg"
                        contentFit="cover"
                        contentPosition="top"
                      />
                      <Pressable
                        className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-black/60"
                        disabled={uploading}
                        onPress={() => removePending(p.key)}>
                        <Ionicons name="close" size={13} color="#ffffff" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            )}
            {/* 删除整条周边：登录后可用，二次确认；游客点击引导去登录 */}
            <View className="border-t border-line py-3">
              <Pressable
                className={deleting ? 'items-center py-1.5 opacity-50' : 'items-center py-1.5'}
                disabled={deleting}
                onPress={handleDeleteGoods}>
                {deleting ? (
                  <ActivityIndicator color={palette.danger} size="small" />
                ) : (
                  <Text className="text-[14px] font-semibold text-danger">删除周边</Text>
                )}
              </Pressable>
            </View>
          </View>

          {error.length > 0 && <Text className="text-[14px] leading-5 text-danger">{error}</Text>}
        </View>
        {/* 底部安全区：edge-to-edge 下内容尾部不顶进手势条 */}
        <SafeAreaView edges={['bottom']} />
      </ScrollView>
      {/* 头图全屏相册：缩放/翻页/下滑退出与更衣室同款 */}
      <PhotoViewer
        visible={viewerIndex !== null}
        index={viewerIndex ?? 0}
        pics={detail.pics
          .map((p) => ({ url: picUrls[p.pic] }))
          .filter((p) => Boolean(p.url))}
        onClose={() => setViewerIndex(null)}
      />
      {/* 选图预览确认：完整展示不裁剪，确认后才进待上传队列 */}
      <Modal
        visible={preview !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPreview(null)}>
        {preview ? (
          <View className="flex-1 bg-black/95">
            <Image source={{ uri: preview.uri }} className="flex-1" contentFit="contain" />
            <View
              style={{ paddingBottom: Math.max(insets.bottom, 24) + 16 }}
              className="flex-row justify-center gap-3 px-4">
              <Pressable
                className="rounded-lg border border-white/30 px-5 py-2.5"
                onPress={() => setPreview(null)}>
                <Text className="text-[14px] font-semibold text-white">取消</Text>
              </Pressable>
              <Pressable className="rounded-lg bg-tint px-5 py-2.5" onPress={confirmPreview}>
                <Text className="text-[14px] font-semibold text-white">确认</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}
