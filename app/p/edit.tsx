import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import { useEffect, useRef, useState, type RefObject } from 'react';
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

import { RelationPickerModal } from '@/components/RelationPickerModal';
import { StateView } from '@/components/StateView';
import { useSession } from '@/hooks/use-session';
import { listCharacters } from '@/lib/api/character';
import { getProject, setProjectCharacters, updateProject } from '@/lib/api/project';
import { removePics, signedUrls, uploadBytes } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

// 封面上传预检上限（与管理端同口径：10MB）
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

type PendingAvatar = { uri: string; bytes: Uint8Array; ext: string };
type Option = { id: number; name: string };

/** 编辑作品：简介 + 可选更换封面 + 关联人物，口径与管理端 project/detail 一致（不开放作品改名） */
export default function EditProjectScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = params.id ? Number(params.id) : null;
  const session = useSession();
  const isGuest = !session;

  const [loadingEdit, setLoadingEdit] = useState(true);
  const [intro, setIntro] = useState('');
  // 封面：库里当前路径 + 本地待替换新图（保存时才上传，成功后清旧文件）
  const [currentAvatarPath, setCurrentAvatarPath] = useState<string | null>(null);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState('');
  const [pendingAvatar, setPendingAvatar] = useState<PendingAvatar | null>(null);
  const [characterOptions, setCharacterOptions] = useState<Option[]>([]);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<number[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 键盘避让：边到边模式下 Android 窗口不随键盘 resize，需显式 padding；聚焦时手动滚到键盘上方
  const headerHeight = useHeaderHeight();
  const scrollRef = useRef<ScrollView>(null);
  const introRef = useRef<TextInput>(null);

  /** 键盘弹出后把目标输入框滚动到键盘上方（延迟等键盘动画与避让 padding 生效后再按最终布局计算） */
  const scrollInputAboveKeyboard = (input: RefObject<TextInput | null>) => {
    const node = findNodeHandle(input.current);
    if (node == null) return;
    setTimeout(() => {
      scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(node, 16, true);
    }, 300);
  };

  useEffect(() => {
    if (editingId === null) {
      setLoadingEdit(false);
      return;
    }
    Promise.all([getProject(editingId), listCharacters()])
      .then(async ([row, characters]) => {
        setIntro(row.intro ?? '');
        setCurrentAvatarPath(row.avatar);
        setSelectedCharacterIds(row.characters.map((c) => c.id));
        setCharacterOptions(characters.map((c) => ({ id: c.id, name: c.name })));
        if (row.avatar) {
          const urls = await signedUrls([row.avatar]);
          setCurrentAvatarUrl(urls[row.avatar] ?? '');
        }
        setLoadingEdit(false);
      })
      .catch((raw) => {
        setError(toApiError(raw).message);
        setLoadingEdit(false);
      });
  }, [editingId]);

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
    setPendingAvatar({ uri: asset.uri, bytes, ext });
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

  const selectedCharacterNames = selectedCharacterIds
    .map((id) => characterOptions.find((c) => c.id === id)?.name ?? '')
    .filter(Boolean);

  /** 保存：更新行 → 换封面时清旧文件 → 同步关联人物（先删后插） */
  const submit = async () => {
    if (editingId === null) return;
    if (isGuest) {
      router.push('/login');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const patch: { intro: string | null; avatar?: string } = {
        intro: intro.trim() || null,
      };
      if (pendingAvatar) {
        patch.avatar = await uploadBytes(pendingAvatar.bytes, pendingAvatar.ext);
      }
      await updateProject(editingId, patch);
      // 换封面成功后清理旧文件（与管理端 uploadAvatar 一致）
      if (pendingAvatar && currentAvatarPath) await removePics([currentAvatarPath]);
      await setProjectCharacters(editingId, selectedCharacterIds);
      Alert.alert('已保存', '已保存', [{ text: '好', onPress: () => router.back() }]);
      setSubmitting(false);
    } catch (raw) {
      setError(toApiError(raw).message);
      setSubmitting(false);
    }
  };

  if (editingId === null) {
    return <StateView text="缺少作品参数" />;
  }

  if (loadingEdit) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background">
        <ActivityIndicator size="large" color="#7c5cff" />
        <Text className="text-[13px] opacity-60 text-ink">正在载入作品信息…</Text>
      </View>
    );
  }

  return (
    // 根容器即键盘避让容器：Modal 走独立图层不受 padding 影响
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      className="flex-1 bg-background">
      <Stack.Screen options={{ title: '编辑作品' }} />
      <ScrollView
        ref={scrollRef}
        contentContainerClassName="gap-4 p-4"
        keyboardShouldPersistTaps="handled">
        {/* 封面：展示当前/待替换预览，虚线格随时可换（保存时才上传并清旧文件） */}
        <View className="gap-2">
          <Text className="text-[13px] font-semibold text-ink">封面（可选更换）</Text>
          <View className="flex-row flex-wrap gap-2">
            {(pendingAvatar || currentAvatarPath) && (
              <View className="relative">
                <Image
                  source={{ uri: pendingAvatar ? pendingAvatar.uri : currentAvatarUrl }}
                  className="h-24 w-24 rounded-md border border-line"
                  contentFit="cover"
                  contentPosition="top"
                />
                {pendingAvatar && (
                  <Pressable
                    className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-black/60"
                    onPress={() => setPendingAvatar(null)}>
                    <Ionicons name="close" size={13} color="#ffffff" />
                  </Pressable>
                )}
              </View>
            )}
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
          </View>
        </View>

        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">简介</Text>
          <TextInput
            ref={introRef}
            className="min-h-[72px] rounded-lg border border-line bg-surface px-3 py-2.5 text-[14px] text-ink"
            placeholder="一句话介绍、剧情梗概、发售信息…"
            placeholderTextColor="#9ca3af"
            value={intro}
            multiline
            textAlignVertical="top"
            onChangeText={setIntro}
            onFocus={() => scrollInputAboveKeyboard(introRef)}
          />
        </View>

        {/* 关联人物：多选可增删，与管理端关联编辑同口径（不提供现场新建） */}
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">关联人物</Text>
          <Pressable
            className="flex-row items-center justify-between rounded-lg border border-line bg-surface px-3 py-3"
            onPress={() => setPickerVisible(true)}>
            <Text
              numberOfLines={1}
              className={
                selectedCharacterNames.length
                  ? 'flex-1 text-[15px] text-ink'
                  : 'flex-1 text-[15px] opacity-40 text-ink'
              }>
              {selectedCharacterNames.length
                ? selectedCharacterNames.join('、')
                : '选择该作品的登场人物（可多选）'}
            </Text>
            <Ionicons name="chevron-down" size={16} color="#9ca3af" />
          </Pressable>
        </View>

        {isGuest && (
          <Text className="text-[13px] leading-[18px] text-muted">登录后可保存修改</Text>
        )}
        {error.length > 0 && <Text className="text-[14px] leading-5 text-danger">{error}</Text>}

        <View className="flex-row gap-2.5">
          <Pressable
            className={
              submitting
                ? 'flex-1 items-center rounded-lg bg-tint py-3 opacity-50'
                : 'flex-1 items-center rounded-lg bg-tint py-3'
            }
            disabled={submitting}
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

      <RelationPickerModal
        visible={pickerVisible}
        title="关联人物"
        options={characterOptions}
        selectedIds={selectedCharacterIds}
        onClose={() => setPickerVisible(false)}
        onToggle={(id) =>
          setSelectedCharacterIds((list) =>
            list.includes(id) ? list.filter((v) => v !== id) : [...list, id],
          )
        }
      />
    </KeyboardAvoidingView>
  );
}
