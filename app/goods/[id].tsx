import * as ImagePicker from 'expo-image-picker';
import { Stack, useLocalSearchParams } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import * as FileSystem from 'expo-file-system';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import {
  addGoodsPic,
  fetchGoodsDetail,
  setGoodsHave,
  setGoodsQty,
  type GoodsDetail,
} from '@/lib/api/goods';
import { signedUrls } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

// 图片上传预检上限（与 Web 端口径一致：10MB 直接拦截）
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
// 已拥有徽标色：与 Web 端 naive-ui 成功色一致
const OWNED_COLOR = '#18a058';

export default function GoodsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goodsId = Number(id);
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];
  const { width } = useWindowDimensions();

  const [detail, setDetail] = useState<GoodsDetail | null>(null);
  const [picUrls, setPicUrls] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // 轻管理操作各自的防重锁
  const [haveLock, setHaveLock] = useState(false);
  const [qtyLock, setQtyLock] = useState(false);
  const [uploading, setUploading] = useState(false);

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
    // 开关类操作：请求期间锁定，完成后解锁允许再次切换（与一次性提交按钮的永久锁死语义不同）
    runAction(() => setGoodsHave(goodsId, value), setHaveLock);
  };

  const handleQtyChange = (delta: number) => {
    if (qtyLock || !detail) return;
    const next = detail.qty + delta;
    if (next < 1) return;
    setQtyLock(true);
    runAction(() => setGoodsQty(goodsId, next), setQtyLock);
  };

  /** 补图统一入口：预检大小后上传（相册选取与拍照共用） */
  const uploadFromAsset = async (asset: ImagePicker.ImagePickerAsset) => {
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
    runAction(() => addGoodsPic(goodsId, bytes, ext), setUploading);
  };

  const handlePickImage = async () => {
    if (uploading) return;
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
    await uploadFromAsset(result.assets[0]);
  };

  const handleTakePhoto = async () => {
    if (uploading) return;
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
    await uploadFromAsset(result.assets[0]);
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  if (error.length > 0 && !detail) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <Text className="text-danger text-sm leading-5">{error}</Text>
        <Pressable
          className="rounded-lg px-6 py-2.5 bg-grape dark:bg-grapedark"
          onPress={() => {
            setLoading(true);
            load();
          }}>
          <Text className="text-white font-semibold">重试</Text>
        </Pressable>
      </View>
    );
  }

  if (!detail) {
    return (
      <View className="flex-1 items-center justify-center gap-3 p-4 bg-mist dark:bg-night">
        <Text className="text-base leading-6 text-ink dark:text-snow">周边不存在或已被删除</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-mist dark:bg-night">
      <Stack.Screen options={{ title: detail.code, headerTransparent: true }} />
      <ScrollView contentContainerClassName="gap-3">
        {/* 图片画廊：横滑翻页 + 页码点 */}
        <View className="relative">
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) =>
              setPage(Math.round(e.nativeEvent.contentOffset.x / width))
            }>
            {detail.pics.length > 0 ? (
              detail.pics.map((p) => (
                <Image
                  key={p.pic}
                  source={{ uri: picUrls[p.pic] }}
                  style={{ aspectRatio: 1, width }}
                  contentFit="cover"
                />
              ))
            ) : (
              <Image source={PLACEHOLDER_GOODS} style={{ aspectRatio: 1, width }} contentFit="cover" />
            )}
          </ScrollView>
          {detail.pics.length > 1 && (
            <View className="absolute bottom-2.5 left-0 right-0 flex-row justify-center gap-[5px]">
              {detail.pics.map((p, i) => (
                <View
                  key={p.pic}
                  className={`h-1.5 w-1.5 rounded-[3px] ${i === page ? 'bg-white' : 'bg-[#ffffff66]'}`}
                />
              ))}
            </View>
          )}
        </View>

        <View className="p-3 gap-2">
          <Text className="text-[32px] font-bold leading-8 text-ink dark:text-snow">{detail.name}</Text>
          <Text className="text-[13px] leading-[19px] opacity-60 text-ink dark:text-snow">{detail.code}</Text>
          {detail.tagNames.length > 0 && (
            <View className="flex-row flex-wrap gap-1.5">
              {detail.tagNames.map((name) => (
                <View key={name} className="rounded-md border-hairline border-grape dark:border-grapedark px-2 py-[3px]">
                  <Text className="text-xs leading-[17px] text-ink dark:text-snow">{name}</Text>
                </View>
              ))}
            </View>
          )}
          {detail.memo ? <Text className="text-sm leading-[21px] text-ink dark:text-snow">{detail.memo}</Text> : null}

          {/* 轻管理区：拥有状态 / 数量 / 补图 */}
          <View className="rounded-[10px] border-hairline border-[#8884] mt-2 px-3.5">
            <View className="flex-row items-center justify-between py-3 gap-3">
              <Text className="text-base leading-6 text-ink dark:text-snow">拥有状态</Text>
              <View className="flex-row items-center gap-2.5">
                <Text
                  className={`text-sm font-semibold ${detail.have ? 'text-own' : 'text-[#7a7a7a]'}`}>
                  {detail.have ? '已拥有' : '未拥有'}
                </Text>
                <Switch
                  value={detail.have}
                  onValueChange={handleHaveToggle}
                  disabled={haveLock}
                  trackColor={{ true: OWNED_COLOR, false: '#88888855' }}
                />
              </View>
            </View>
            <View className="flex-row items-center justify-between py-3 gap-3 border-t-hairline border-[#8884]">
              <Text className="text-base leading-6 text-ink dark:text-snow">数量</Text>
              <View className="flex-row items-center gap-3.5">
                <Pressable
                  className={`w-[34px] h-[34px] rounded-lg items-center justify-center bg-grape dark:bg-grapedark${
                    !detail.have || qtyLock ? ' opacity-50' : ''
                  }`}
                  disabled={!detail.have || qtyLock}
                  onPress={() => handleQtyChange(-1)}>
                  <Text className="text-white text-lg font-semibold">−</Text>
                </Pressable>
                <Text className="text-[17px] leading-6 font-semibold min-w-[28px] text-center text-ink dark:text-snow">
                  {detail.qty}
                </Text>
                <Pressable
                  className={`w-[34px] h-[34px] rounded-lg items-center justify-center bg-grape dark:bg-grapedark${
                    !detail.have || qtyLock ? ' opacity-50' : ''
                  }`}
                  disabled={!detail.have || qtyLock}
                  onPress={() => handleQtyChange(1)}>
                  <Text className="text-white text-lg font-semibold">＋</Text>
                </Pressable>
              </View>
            </View>
            <View className="flex-row items-center justify-between py-3 gap-3 border-t-hairline border-[#8884]">
              <Text className="text-base leading-6 text-ink dark:text-snow">补充图片</Text>
              <View className="flex-row gap-2">
                <Pressable
                  className={`rounded-lg px-4 py-[9px] bg-grape dark:bg-grapedark${
                    uploading ? ' opacity-50' : ''
                  }`}
                  disabled={uploading}
                  onPress={handlePickImage}>
                  {uploading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text className="text-white text-sm font-semibold">从相册选取</Text>
                  )}
                </Pressable>
                <Pressable
                  className={`rounded-lg px-4 py-[9px] bg-grape dark:bg-grapedark${
                    uploading ? ' opacity-50' : ''
                  }`}
                  disabled={uploading}
                  onPress={handleTakePhoto}>
                  <Text className="text-white text-sm font-semibold">拍照上传</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {error.length > 0 && <Text className="text-danger text-sm leading-5">{error}</Text>}
        </View>
      </ScrollView>
    </View>
  );
}
