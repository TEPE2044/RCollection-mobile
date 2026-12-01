import * as ImagePicker from 'expo-image-picker';
import { Stack, useLocalSearchParams } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import * as FileSystem from 'expo-file-system';

import { PLACEHOLDER_GOODS } from '@/components/placeholders';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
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
      <ThemedView style={styles.center}>
        <ActivityIndicator size="large" color={palette.tint} />
      </ThemedView>
    );
  }

  if (error.length > 0 && !detail) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText style={styles.errorText}>{error}</ThemedText>
        <Pressable
          style={[styles.retryButton, { backgroundColor: palette.tint }]}
          onPress={() => {
            setLoading(true);
            load();
          }}>
          <Text style={styles.retryText}>重试</Text>
        </Pressable>
      </ThemedView>
    );
  }

  if (!detail) {
    return (
      <ThemedView style={styles.center}>
        <ThemedText>周边不存在或已被删除</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: detail.code, headerTransparent: true }} />
      <ScrollView contentContainerStyle={styles.content}>
        {/* 图片画廊：横滑翻页 + 页码点 */}
        <View style={styles.gallery}>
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
                  style={[styles.galleryImage, { width }]}
                  contentFit="cover"
                />
              ))
            ) : (
              <Image source={PLACEHOLDER_GOODS} style={[styles.galleryImage, { width }]} contentFit="cover" />
            )}
          </ScrollView>
          {detail.pics.length > 1 && (
            <View style={styles.dots}>
              {detail.pics.map((p, i) => (
                <View
                  key={p.pic}
                  style={[styles.dot, i === page ? styles.dotActive : null]}
                />
              ))}
            </View>
          )}
        </View>

        <View style={styles.body}>
          <ThemedText type="title">{detail.name}</ThemedText>
          <ThemedText style={styles.code}>{detail.code}</ThemedText>
          {detail.tagNames.length > 0 && (
            <View style={styles.tagRow}>
              {detail.tagNames.map((name) => (
                <View key={name} style={[styles.tag, { borderColor: palette.tint }]}>
                  <ThemedText style={styles.tagText}>{name}</ThemedText>
                </View>
              ))}
            </View>
          )}
          {detail.memo ? <ThemedText style={styles.memo}>{detail.memo}</ThemedText> : null}

          {/* 轻管理区：拥有状态 / 数量 / 补图 */}
          <View style={[styles.manageCard, { borderColor: '#8884' }]}>
            <View style={styles.manageRow}>
              <ThemedText>拥有状态</ThemedText>
              <View style={styles.haveRow}>
                <Text style={[styles.haveLabel, { color: detail.have ? OWNED_COLOR : '#7a7a7a' }]}>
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
            <View style={[styles.manageRow, styles.manageRowBorder, { borderColor: '#8884' }]}>
              <ThemedText>数量</ThemedText>
              <View style={styles.stepper}>
                <Pressable
                  style={[styles.stepButton, { backgroundColor: palette.tint }, (!detail.have || qtyLock) && styles.stepDisabled]}
                  disabled={!detail.have || qtyLock}
                  onPress={() => handleQtyChange(-1)}>
                  <Text style={styles.stepText}>−</Text>
                </Pressable>
                <ThemedText style={styles.qtyText}>{detail.qty}</ThemedText>
                <Pressable
                  style={[styles.stepButton, { backgroundColor: palette.tint }, (!detail.have || qtyLock) && styles.stepDisabled]}
                  disabled={!detail.have || qtyLock}
                  onPress={() => handleQtyChange(1)}>
                  <Text style={styles.stepText}>＋</Text>
                </Pressable>
              </View>
            </View>
            <View style={[styles.manageRow, styles.manageRowBorder, { borderColor: '#8884' }]}>
              <ThemedText>补充图片</ThemedText>
              <View style={styles.uploadRow}>
                <Pressable
                  style={[styles.uploadButton, { backgroundColor: palette.tint }, uploading && styles.stepDisabled]}
                  disabled={uploading}
                  onPress={handlePickImage}>
                  {uploading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.uploadText}>从相册选取</Text>
                  )}
                </Pressable>
                <Pressable
                  style={[styles.uploadButton, { backgroundColor: palette.tint }, uploading && styles.stepDisabled]}
                  disabled={uploading}
                  onPress={handleTakePhoto}>
                  <Text style={styles.uploadText}>拍照上传</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {error.length > 0 && <ThemedText style={styles.errorText}>{error}</ThemedText>}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
  },
  content: {
    gap: 12,
  },
  gallery: {
    position: 'relative',
  },
  galleryImage: {
    aspectRatio: 1,
  },
  dots: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ffffff66',
  },
  dotActive: {
    backgroundColor: '#fff',
  },
  body: {
    padding: 12,
    gap: 8,
  },
  code: {
    fontSize: 13,
    lineHeight: 19,
    opacity: 0.6,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 12,
    lineHeight: 17,
  },
  memo: {
    fontSize: 14,
    lineHeight: 21,
  },
  manageCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
    paddingHorizontal: 14,
  },
  manageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 12,
  },
  manageRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  haveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  haveLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  stepButton: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: {
    opacity: 0.5,
  },
  stepText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  qtyText: {
    fontSize: 17,
    fontWeight: '600',
    minWidth: 28,
    textAlign: 'center',
  },
  uploadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  uploadButton: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  uploadText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    color: '#d9534f',
    fontSize: 14,
    lineHeight: 20,
  },
  retryButton: {
    borderRadius: 8,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  retryText: {
    color: '#fff',
    fontWeight: '600',
  },
});
