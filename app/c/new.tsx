import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import { useRef, useState, type RefObject } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  findNodeHandle,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';

import { useSession } from '@/hooks/use-session';
import { createCharacter } from '@/lib/api/character';
import { uploadBytes } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

// 头像上传预检上限（与管理端同口径：10MB）
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

type PendingAvatar = { uri: string; bytes: Uint8Array; ext: string };

/** 新建人物：名称必填（同名会被唯一约束拦截），简介与配图可选 */
export default function NewCharacterScreen() {
  const session = useSession();
  const isGuest = !session;
  const [avatar, setAvatar] = useState<PendingAvatar | null>(null);
  const [name, setName] = useState('');
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 键盘避让：边到边模式下 Android 窗口不随键盘 resize，需显式 padding；聚焦时手动滚到键盘上方
  const headerHeight = useHeaderHeight();
  const scrollRef = useRef<ScrollView>(null);
  const nameRef = useRef<TextInput>(null);
  const detailRef = useRef<TextInput>(null);

  /** 键盘弹出后把目标输入框滚动到键盘上方（延迟等键盘动画与避让 padding 生效后再按最终布局计算） */
  const scrollInputAboveKeyboard = (input: RefObject<TextInput | null>) => {
    const node = findNodeHandle(input.current);
    if (node == null) return;
    setTimeout(() => {
      scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(node, 16, true);
    }, 300);
  };

  const stageAvatar = async (asset: ImagePicker.ImagePickerAsset) => {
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
    if (bytes.length === 0) {
      setError('图片读取失败');
      return;
    }
    setAvatar({ uri: asset.uri, bytes, ext });
    setError('');
  };

  const handlePickAvatar = async () => {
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
    await stageAvatar(result.assets[0]);
  };

  const handleTakeAvatar = async () => {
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
    await stageAvatar(result.assets[0]);
  };

  const submit = async () => {
    if (isGuest) {
      router.push('/login');
      return;
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('名称必填');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      // 配图可选：选了就在建档前上传，路径随行入库（与管理端 createCharacter 对齐）
      const avatarPath = avatar ? await uploadBytes(avatar.bytes, avatar.ext) : null;
      const row = await createCharacter(trimmedName, detail.trim() || null, avatarPath);
      Alert.alert('已创建', `人物「${row.name}」已录入。`, [
        { text: '好', onPress: () => router.back() },
      ]);
    } catch (raw) {
      setError(toApiError(raw).message);
      setSubmitting(false);
    }
  };

  return (
    // 根容器即键盘避让容器：Modal 走独立图层不受 padding 影响
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      className="flex-1 bg-background">
      <Stack.Screen options={{ title: '新建人物' }} />
      <ScrollView
        ref={scrollRef}
        contentContainerClassName="gap-4 p-4"
        keyboardShouldPersistTaps="handled">
        {/* 配图可选：相册/拍照二选一格 */}
        <View className="gap-2">
          <Text className="text-[13px] font-semibold text-ink">头像（可选）</Text>
          <View className="flex-row flex-wrap gap-2">
            {avatar ? (
              <View className="relative">
                <Image
                  source={{ uri: avatar.uri }}
                  className="h-24 w-24 rounded-md border border-line"
                  contentFit="cover"
                  contentPosition="top"
                />
                <Pressable
                  className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-black/60"
                  onPress={() => setAvatar(null)}>
                  <Ionicons name="close" size={13} color="#ffffff" />
                </Pressable>
              </View>
            ) : (
              <>
                <Pressable
                  className="h-24 w-24 items-center justify-center rounded-md border border-dashed border-line bg-surface"
                  onPress={() => void handlePickAvatar()}>
                  <Ionicons name="image-outline" size={24} color="#9ca3af" />
                </Pressable>
                <Pressable
                  className="h-24 w-24 items-center justify-center rounded-md border border-dashed border-line bg-surface"
                  onPress={() => void handleTakeAvatar()}>
                  <Ionicons name="camera-outline" size={24} color="#9ca3af" />
                </Pressable>
              </>
            )}
          </View>
        </View>

        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">名称 *</Text>
          <TextInput
            ref={nameRef}
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
            placeholder="人物名称（同名会被拒绝，避免重复建档）"
            placeholderTextColor="#9ca3af"
            value={name}
            onChangeText={setName}
            onFocus={() => scrollInputAboveKeyboard(nameRef)}
          />
        </View>
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">简介</Text>
          <TextInput
            ref={detailRef}
            className="min-h-[72px] rounded-lg border border-line bg-surface px-3 py-2.5 text-[14px] text-ink"
            placeholder="可选"
            placeholderTextColor="#9ca3af"
            value={detail}
            multiline
            textAlignVertical="top"
            onChangeText={setDetail}
            onFocus={() => scrollInputAboveKeyboard(detailRef)}
          />
        </View>
        {isGuest && (
          <Text className="text-[13px] leading-[18px] text-muted">登录后可新建人物</Text>
        )}
        {error.length > 0 && <Text className="text-[14px] leading-5 text-danger">{error}</Text>}
        <View className="flex-row gap-2.5">
          <Pressable
            className={
              submitting || !name.trim()
                ? 'flex-1 items-center rounded-lg bg-tint py-3 opacity-50'
                : 'flex-1 items-center rounded-lg bg-tint py-3'
            }
            disabled={submitting || !name.trim()}
            onPress={() => void submit()}>
            {submitting ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text className="text-[15px] font-semibold text-white">保存</Text>
            )}
          </Pressable>
          <Pressable
            className="items-center rounded-lg bg-chip px-6 py-3"
            disabled={submitting}
            onPress={() => router.back()}>
            <Text className="text-[15px] font-semibold text-ink">取消</Text>
          </Pressable>
        </View>
        <SafeAreaView edges={['bottom']} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
