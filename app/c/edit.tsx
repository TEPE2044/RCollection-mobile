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
import {
  characterNameTaken,
  getCharacter,
  setCharacterProjects,
  updateCharacter,
} from '@/lib/api/character';
import { listProjects } from '@/lib/api/project';
import { removePics, signedUrls, uploadBytes } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

// 肖像上传预检上限（与管理端同口径：10MB）
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

type PendingAvatar = { uri: string; bytes: Uint8Array; ext: string };
type Option = { id: number; name: string };

/** 编辑人物：名称（改名查重）+ 详情 + 可选更换肖像 + 关联作品，口径与管理端 character/detail 一致 */
export default function EditCharacterScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const editingId = params.id ? Number(params.id) : null;
  const session = useSession();
  const isGuest = !session;

  const [loadingEdit, setLoadingEdit] = useState(true);
  const [originalName, setOriginalName] = useState('');
  const [name, setName] = useState('');
  const [detail, setDetail] = useState('');
  // 肖像：库里当前路径 + 本地待替换新图（保存时才上传，成功后清旧文件）
  const [currentAvatarPath, setCurrentAvatarPath] = useState<string | null>(null);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState('');
  const [pendingAvatar, setPendingAvatar] = useState<PendingAvatar | null>(null);
  const [projectOptions, setProjectOptions] = useState<Option[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<number[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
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

  useEffect(() => {
    if (editingId === null) {
      setLoadingEdit(false);
      return;
    }
    Promise.all([getCharacter(editingId), listProjects()])
      .then(async ([row, projects]) => {
        setOriginalName(row.name);
        setName(row.name);
        setDetail(row.detail ?? '');
        setCurrentAvatarPath(row.avatar);
        setSelectedProjectIds(row.projects.map((p) => p.id));
        setProjectOptions(projects.map((p) => ({ id: p.id, name: p.name })));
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

  const selectedProjectNames = selectedProjectIds
    .map((id) => projectOptions.find((p) => p.id === id)?.name ?? '')
    .filter(Boolean);

  /** 保存：改名查重 → 更新行 → 换肖像时清旧文件 → 同步关联作品（先删后插） */
  const submit = async () => {
    if (editingId === null) return;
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
      // 改名查重（与管理端一致：改成其他人物已占用的名称直接拦截）
      if (trimmedName !== originalName) {
        const taken = await characterNameTaken(trimmedName, editingId);
        if (taken) {
          setError(`「${trimmedName}」已存在，名称不可修改`);
          setSubmitting(false);
          return;
        }
      }
      const patch: { name: string; detail: string | null; avatar?: string } = {
        name: trimmedName,
        detail: detail.trim() || null,
      };
      if (pendingAvatar) {
        patch.avatar = await uploadBytes(pendingAvatar.bytes, pendingAvatar.ext);
      }
      await updateCharacter(editingId, patch);
      // 换肖像成功后清理旧文件（与管理端 uploadAvatar 一致）
      if (pendingAvatar && currentAvatarPath) await removePics([currentAvatarPath]);
      await setCharacterProjects(editingId, selectedProjectIds);
      Alert.alert('已保存', '已保存', [{ text: '好', onPress: () => router.back() }]);
      setSubmitting(false);
    } catch (raw) {
      setError(toApiError(raw).message);
      setSubmitting(false);
    }
  };

  if (editingId === null) {
    return <StateView text="缺少人物参数" />;
  }

  if (loadingEdit) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background">
        <ActivityIndicator size="large" color="#7c5cff" />
        <Text className="text-[13px] opacity-60 text-ink">正在载入人物信息…</Text>
      </View>
    );
  }

  return (
    // 根容器即键盘避让容器：Modal 走独立图层不受 padding 影响
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      className="flex-1 bg-background">
      <Stack.Screen options={{ title: '编辑人物' }} />
      <ScrollView
        ref={scrollRef}
        contentContainerClassName="gap-4 p-4"
        keyboardShouldPersistTaps="handled">
        {/* 肖像：展示当前/待替换预览，虚线格随时可换（保存时才上传并清旧文件） */}
        <View className="gap-2">
          <Text className="text-[13px] font-semibold text-ink">肖像（可选更换）</Text>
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
          <Text className="text-[13px] font-semibold text-ink">名称 *</Text>
          <TextInput
            ref={nameRef}
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
            placeholder="人物名称"
            placeholderTextColor="#9ca3af"
            value={name}
            onChangeText={setName}
            onFocus={() => scrollInputAboveKeyboard(nameRef)}
          />
        </View>

        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">详情</Text>
          <TextInput
            ref={detailRef}
            className="min-h-[72px] rounded-lg border border-line bg-surface px-3 py-2.5 text-[14px] text-ink"
            placeholder="背景、设定、备注…"
            placeholderTextColor="#9ca3af"
            value={detail}
            multiline
            textAlignVertical="top"
            onChangeText={setDetail}
            onFocus={() => scrollInputAboveKeyboard(detailRef)}
          />
        </View>

        {/* 关联作品：多选可增删，与管理端关联编辑同口径（不提供现场新建） */}
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">关联作品</Text>
          <Pressable
            className="flex-row items-center justify-between rounded-lg border border-line bg-surface px-3 py-3"
            onPress={() => setPickerVisible(true)}>
            <Text
              numberOfLines={1}
              className={
                selectedProjectNames.length
                  ? 'flex-1 text-[15px] text-ink'
                  : 'flex-1 text-[15px] opacity-40 text-ink'
              }>
              {selectedProjectNames.length
                ? selectedProjectNames.join('、')
                : '选择该人物所属的作品（可多选）'}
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

      <RelationPickerModal
        visible={pickerVisible}
        title="关联作品"
        options={projectOptions}
        selectedIds={selectedProjectIds}
        onClose={() => setPickerVisible(false)}
        onToggle={(id) =>
          setSelectedProjectIds((list) =>
            list.includes(id) ? list.filter((v) => v !== id) : [...list, id],
          )
        }
      />
    </KeyboardAvoidingView>
  );
}
