import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/hooks/use-session';
import {
  addGoodsPics,
  createGoods,
  setGoodsCharacters,
  setGoodsTags,
} from '@/lib/api/goods';
import { listCharacters, ensureCharacter } from '@/lib/api/character';
import { listProjects, ensureProject } from '@/lib/api/project';
import { ensureTag } from '@/lib/api/tag';
import { uploadBytes } from '@/lib/api/storage';
import { toApiError } from '@/lib/supabase';

// 图片上传预检上限（与管理端 validateImageFile 同口径：10MB）
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// 待上传图：uri 供预览，bytes 为已解码数据，保存时逐张上传
type PendingPic = { key: string; uri: string; bytes: Uint8Array; ext: string };

type Option = { id: number; name: string; isNew?: boolean };
type TempRef = { kind: 'crt' | 'proj'; name: string };

export default function NewGoodsScreen() {
  const session = useSession();
  const isGuest = !session;

  // 图片区（管理端第一项）：多选/拍照，待上传队列，× 移除
  const [pics, setPics] = useState<PendingPic[]>([]);
  const [name, setName] = useState('');
  // 人物（多选）：id < 0 为「现场输入待新建」的临时项，保存时按名 ensure
  const [characters, setCharacters] = useState<Option[]>([]);
  const [selectedCharIds, setSelectedCharIds] = useState<number[]>([]);
  // 作品（单选，可清空）
  const [projects, setProjects] = useState<Option[]>([]);
  const [pid, setPid] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [memo, setMemo] = useState('');
  const [have, setHave] = useState(true);
  const [qty, setQty] = useState(1);

  const [charPickerVisible, setCharPickerVisible] = useState(false);
  const [projPickerVisible, setProjPickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 临时新建项登记表：tempId -> 名称（与管理端 tempNames 同构）
  const [tempRefs, setTempRefs] = useState<Record<number, TempRef>>({});
  let tempSeq = useMemo(() => ({ n: 0 }), []);

  useEffect(() => {
    // 选项数据 anon 也可读；登录校验只在提交时做（session 异步恢复，挂载时判 isGuest 会误伤已登录用户）
    listCharacters()
      .then((rows) => setCharacters(rows.map((r) => ({ id: r.id, name: r.name }))))
      .catch((raw) => setError(toApiError(raw).message));
    listProjects()
      .then((rows) => setProjects(rows.map((r) => ({ id: r.id, name: r.name }))))
      .catch((raw) => setError(toApiError(raw).message));
  }, []);

  /** 选图统一入口：预检大小后进待上传队列（相册多选与拍照共用） */
  const stageAssets = async (assets: ImagePicker.ImagePickerAsset[]) => {
    let rejected = 0;
    let rejectMsg = '';
    const staged: PendingPic[] = [];
    for (const asset of assets) {
      let size = asset.fileSize ?? 0;
      if (!size) {
        const info = await FileSystem.getInfoAsync(asset.uri);
        size = 'size' in info ? info.size : 0;
      }
      if (size > MAX_UPLOAD_BYTES) {
        rejected++;
        rejectMsg = '图片超过 10MB 上限，请压缩后再选';
        continue;
      }
      const ext = asset.mimeType?.includes('png') ? 'png' : 'jpg';
      const bytes = new Uint8Array(decode(asset.base64 ?? ''));
      if (bytes.length === 0) {
        rejected++;
        rejectMsg = '图片读取失败';
        continue;
      }
      staged.push({ key: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, uri: asset.uri, bytes, ext });
    }
    if (staged.length) setPics((list) => [...list, ...staged]);
    if (rejected) setError(rejected > 1 ? `${rejected} 张图片被跳过：${rejectMsg}` : rejectMsg);
    else setError('');
  };

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('未获得相册访问权限，请在系统设置中开启');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      base64: true,
      allowsMultipleSelection: true,
      selectionLimit: 9,
    });
    if (result.canceled) return;
    await stageAssets(result.assets);
  };

  const handleTakePhoto = async () => {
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
    await stageAssets(result.assets);
  };

  /** 保存前：只处理实际选中的临时项——按名查重落库（同名必复用），临时 id 换真实 id */
  const resolvePendingCreates = async (): Promise<{ charIds: number[]; pid: number | null }> => {
    let resolvedChars = [...selectedCharIds];
    let resolvedPid = pid;
    for (const id of [...resolvedChars, ...(pid !== null && pid < 0 ? [pid] : [])]) {
      if (id >= 0) continue;
      const ref = tempRefs[id];
      if (!ref) continue;
      const row = ref.kind === 'crt' ? await ensureCharacter(ref.name) : await ensureProject(ref.name);
      if (ref.kind === 'crt') {
        resolvedChars = resolvedChars.map((v) => (v === id ? row.id : v));
        setCharacters((list) =>
          list.some((o) => o.id === row.id) ? list : [...list, { id: row.id, name: row.name }],
        );
      } else {
        resolvedPid = row.id;
        setProjects((list) =>
          list.some((o) => o.id === row.id) ? list : [...list, { id: row.id, name: row.name }],
        );
      }
      setTempRefs((refs) => {
        const next = { ...refs };
        delete next[id];
        return next;
      });
    }
    return { charIds: [...new Set(resolvedChars)], pid: resolvedPid };
  };

  /** 保存：镜像管理端顺序——resolve 临时项 → ensure 标签 → 建周边（编号自动生成）→ 同步关联 → 传图 */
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
      const { charIds, pid: resolvedPid } = await resolvePendingCreates();

      const tagIds: number[] = [];
      for (const t of tags) tagIds.push((await ensureTag(t)).id);

      const row = await createGoods({
        name: trimmedName,
        memo: memo.trim() || null,
        have,
        pid: resolvedPid,
        qty,
      });

      await setGoodsCharacters(row.id, charIds);
      await setGoodsTags(row.id, tagIds);

      const paths: string[] = [];
      for (const p of pics) {
        const path = await uploadBytes(p.bytes, p.ext);
        paths.push(path);
      }
      await addGoodsPics(row.id, paths);

      Alert.alert('已创建', `已创建，编号 ${row.code}`, [{ text: '好', onPress: () => router.back() }]);
    } catch (raw) {
      setError(toApiError(raw).message);
      setSubmitting(false);
    }
  };

  const selectedCharNames = selectedCharIds.map(
    (id) => characters.find((c) => c.id === id)?.name ?? tempRefs[id]?.name ?? '',
  );
  const selectedProjectName =
    pid === null ? '' : projects.find((p) => p.id === pid)?.name ?? tempRefs[pid]?.name ?? '';

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: '录入周边' }} />
      <ScrollView contentContainerClassName="gap-4 p-4" keyboardShouldPersistTaps="handled">
        {/* 图片区：缩略图网格 + ＋ 添加（多选/拍照），与管理端字段顺序一致 */}
        <View className="gap-2">
          <Text className="text-[13px] font-semibold text-ink">图片</Text>
          <View className="flex-row flex-wrap gap-2">
            {pics.map((p) => (
              <View key={p.key} className="relative">
                <Image key={p.key} source={{ uri: p.uri }} className="h-24 w-24 rounded-md border border-line" contentFit="cover" />
                <Pressable
                  className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-black/60"
                  onPress={() => setPics((list) => list.filter((x) => x.key !== p.key))}>
                  <Ionicons name="close" size={13} color="#ffffff" />
                </Pressable>
              </View>
            ))}
            <Pressable
              className="h-24 w-24 items-center justify-center rounded-md border border-dashed border-line bg-surface"
              onPress={() => void handlePickImage()}>
              <Ionicons name="add" size={28} color="#9ca3af" />
            </Pressable>
            <Pressable
              className="h-24 w-24 items-center justify-center rounded-md border border-dashed border-line bg-surface"
              onPress={() => void handleTakePhoto()}>
              <Ionicons name="camera-outline" size={24} color="#9ca3af" />
            </Pressable>
          </View>
        </View>

        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">名称 *</Text>
          <TextInput
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
            placeholder="如：时崎狂三 亚克力立牌"
            placeholderTextColor="#9ca3af"
            value={name}
            onChangeText={setName}
          />
        </View>

        {/* 人物：多选，展示为可移除 chips；找不到可在选择器里现场输入新建 */}
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">人物</Text>
          <Pressable
            className="flex-row items-center justify-between rounded-lg border border-line bg-surface px-3 py-3"
            onPress={() => setCharPickerVisible(true)}>
            <Text
              numberOfLines={1}
              className={
                selectedCharNames.length
                  ? 'flex-1 text-[15px] text-ink'
                  : 'flex-1 text-[15px] opacity-40 text-ink'
              }>
              {selectedCharNames.length ? selectedCharNames.join('、') : '搜索人物，找不到可直接输入新建'}
            </Text>
            <Ionicons name="chevron-down" size={16} color="#9ca3af" />
          </Pressable>
        </View>

        {/* 作品：单选可清空 */}
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">作品</Text>
          <Pressable
            className="flex-row items-center justify-between rounded-lg border border-line bg-surface px-3 py-3"
            onPress={() => setProjPickerVisible(true)}>
            <Text numberOfLines={1} className={selectedProjectName ? 'flex-1 text-[15px] text-ink' : 'flex-1 text-[15px] opacity-40 text-ink'}>
              {selectedProjectName || '搜索作品，回车新建'}
            </Text>
            <Ionicons name="chevron-down" size={16} color="#9ca3af" />
          </Pressable>
        </View>

        {/* 标签：输入回车添加 chips + 既有标签建议 */}
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">标签</Text>
          <TextInput
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
            placeholder="输入标签回车"
            placeholderTextColor="#9ca3af"
            value={tagInput}
            onChangeText={setTagInput}
            onSubmitEditing={() => {
              const t = tagInput.trim();
              if (t && !tags.includes(t)) setTags((list) => [...list, t]);
              setTagInput('');
            }}
          />
          {(tags.length > 0) && (
            <View className="flex-row flex-wrap gap-1.5">
              {tags.map((t) => (
                <Pressable
                  key={t}
                  className="flex-row items-center gap-1 rounded-full bg-tint px-2.5 py-1"
                  onPress={() => setTags((list) => list.filter((x) => x !== t))}>
                  <Text className="text-[12px] text-white">{t}</Text>
                  <Ionicons name="close" size={11} color="#ffffff" />
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">详情</Text>
          <TextInput
            className="min-h-[72px] rounded-lg border border-line bg-surface px-3 py-2.5 text-[14px] text-ink"
            placeholder="购入渠道、价格、备注…"
            placeholderTextColor="#9ca3af"
            value={memo}
            multiline
            textAlignVertical="top"
            onChangeText={setMemo}
          />
        </View>

        {/* 状态：已入手 / 心愿单 */}
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">状态</Text>
          <View className="flex-row">
            <Pressable
              className={have ? 'flex-1 items-center rounded-l-lg bg-tint py-2.5' : 'flex-1 items-center rounded-l-lg bg-chip py-2.5'}
              onPress={() => setHave(true)}>
              <Text className={have ? 'text-[14px] font-semibold text-white' : 'text-[14px] font-medium text-ink'}>
                已入手
              </Text>
            </Pressable>
            <Pressable
              className={!have ? 'flex-1 items-center rounded-r-lg bg-tint py-2.5' : 'flex-1 items-center rounded-r-lg bg-chip py-2.5'}
              onPress={() => setHave(false)}>
              <Text className={!have ? 'text-[14px] font-semibold text-white' : 'text-[14px] font-medium text-ink'}>
                心愿单
              </Text>
            </Pressable>
          </View>
        </View>

        {/* 数量：1..999 步进 */}
        <View className="flex-row items-center justify-between rounded-lg border border-line bg-surface px-3.5 py-2">
          <Text className="text-base leading-6 text-ink">数量</Text>
          <View className="flex-row items-center gap-3.5">
            <Pressable
              className={qty <= 1 ? 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint opacity-50' : 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint'}
              disabled={qty <= 1}
              onPress={() => setQty((v) => Math.max(1, v - 1))}>
              <Text className="text-[18px] font-semibold text-white">−</Text>
            </Pressable>
            <Text className="min-w-[28px] text-center text-[17px] font-semibold text-ink">{qty}</Text>
            <Pressable
              className={qty >= 999 ? 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint opacity-50' : 'h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint'}
              disabled={qty >= 999}
              onPress={() => setQty((v) => Math.min(999, v + 1))}>
              <Text className="text-[18px] font-semibold text-white">＋</Text>
            </Pressable>
          </View>
        </View>

        {isGuest && (
          <Text className="text-[13px] leading-[18px] text-muted">登录后可录入周边，填写内容游客仅本地展示</Text>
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

      {/* 人物选择器：搜索 + 点选（多选）+ 现场输入新建 */}
      <OptionPickerModal
        visible={charPickerVisible}
        title="选择人物"
        multiple
        options={characters}
        selectedIds={selectedCharIds}
        tempRefs={tempRefs}
        onClose={() => setCharPickerVisible(false)}
        onToggle={(id) => {
          setSelectedCharIds((list) =>
            list.includes(id) ? list.filter((v) => v !== id) : [...list, id],
          );
        }}
        onCreateNew={(query) => {
          tempSeq.n += 1;
          const tempId = -tempSeq.n;
          setTempRefs((refs) => ({ ...refs, [tempId]: { kind: 'crt', name: query } }));
          // 新建项直接进选项列表：立即可见、可再点取消勾选（对齐管理端 n-select tag 行为）
          setCharacters((list) => (list.some((o) => o.id === tempId) ? list : [...list, { id: tempId, name: query, isNew: true }]));
          setSelectedCharIds((list) => [...list, tempId]);
        }}
      />

      {/* 作品选择器：搜索 + 单选 + 现场输入新建 + 可清空 */}
      <OptionPickerModal
        visible={projPickerVisible}
        title="选择作品"
        multiple={false}
        options={projects}
        selectedIds={pid === null ? [] : [pid]}
        tempRefs={tempRefs}
        onClose={() => setProjPickerVisible(false)}
        onToggle={(id) => {
          setPid(id);
          setProjPickerVisible(false);
        }}
        onCreateNew={(query) => {
          tempSeq.n += 1;
          const tempId = -tempSeq.n;
          setTempRefs((refs) => ({ ...refs, [tempId]: { kind: 'proj', name: query } }));
          setProjects((list) => (list.some((o) => o.id === tempId) ? list : [...list, { id: tempId, name: query, isNew: true }]));
          setPid(tempId);
          setProjPickerVisible(false);
        }}
        onClear={() => {
          setPid(null);
          setProjPickerVisible(false);
        }}
      />
    </View>
  );
}

type PickerProps = {
  visible: boolean;
  title: string;
  multiple: boolean;
  options: Option[];
  selectedIds: number[];
  tempRefs: Record<number, TempRef>;
  onClose: () => void;
  onToggle: (id: number) => void;
  onCreateNew: (name: string) => void;
  onClear?: () => void;
};

/** 选项选择器：客户端搜索过滤 + 找不到同名时提供「新建」入口（临时项，保存时才落库） */
function OptionPickerModal({
  visible,
  title,
  multiple,
  options,
  selectedIds,
  tempRefs,
  onClose,
  onToggle,
  onCreateNew,
  onClear,
}: PickerProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const kw = query.trim().toLowerCase();
  const filtered = kw ? options.filter((o) => o.name.toLowerCase().includes(kw)) : options;
  const exactExisted =
    query.trim() && options.some((o) => o.name.toLowerCase() === kw);
  const tempMatch = Object.entries(tempRefs).find(
    ([, ref]) => ref.name.toLowerCase() === kw,
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/40" onPress={onClose}>
        <Pressable className="max-h-[75%] rounded-t-2xl bg-background pb-4" onPress={(e) => e.stopPropagation()}>
          <View className="items-center py-3">
            <Text className="text-[15px] font-semibold text-ink">{title}</Text>
          </View>
          <View className="px-4 pb-2">
            <TextInput
              className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
              placeholder="搜索，找不到可直接输入新建"
              placeholderTextColor="#9ca3af"
              value={query}
              onChangeText={setQuery}
            />
          </View>
          <ScrollView className="max-h-[420px]">
            {onClear && (
              <Pressable className="flex-row items-center justify-between px-4 py-3" onPress={onClear}>
                <Text className="text-[15px] opacity-60 text-ink">不归属任何作品</Text>
              </Pressable>
            )}
            {filtered.map((o) => {
              const selected = selectedIds.includes(o.id);
              return (
                <Pressable
                  key={o.id}
                  className="flex-row items-center justify-between px-4 py-3"
                  onPress={() => onToggle(o.id)}>
                  <View className="min-w-0 flex-1 flex-row items-center gap-2">
                    <Text numberOfLines={1} className="text-[15px] text-ink">{o.name}</Text>
                    {tempRefs[o.id] && (
                      <View className="rounded-full bg-chip px-1.5 py-0.5">
                        <Text className="text-[10px] leading-[14px] text-muted">新建</Text>
                      </View>
                    )}
                  </View>
                  {selected && <Ionicons name="checkmark" size={18} color="#7c5cff" />}
                </Pressable>
              );
            })}
            {query.trim() && !exactExisted && !tempMatch && (
              <Pressable
                className="flex-row items-center gap-2 px-4 py-3"
                onPress={() => {
                  onCreateNew(query.trim());
                  setQuery('');
                  if (multiple) return;
                  onClose();
                }}>
                <Ionicons name="add-circle-outline" size={18} color="#7c5cff" />
                <Text className="text-[15px] text-tint">新建「{query.trim()}」</Text>
              </Pressable>
            )}
            {!filtered.length && !query.trim() && (
              <Text className="px-4 py-6 text-center text-[13px] opacity-50 text-ink">暂无可选项</Text>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
