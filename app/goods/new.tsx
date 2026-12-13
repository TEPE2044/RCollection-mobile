import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { createGoods } from '@/lib/api/goods';
import { listProjects, type ProjectListItem } from '@/lib/api/project';
import { toApiError } from '@/lib/supabase';

export default function NewGoodsScreen() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [memo, setMemo] = useState('');
  const [pid, setPid] = useState<number | null>(null);
  const [projectName, setProjectName] = useState('');
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [have, setHave] = useState(false);
  const [qty, setQty] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    listProjects()
      .then((rows) => {
        setProjects(rows);
        setLoadingProjects(false);
      })
      .catch((raw) => {
        setError(toApiError(raw).message);
        setLoadingProjects(false);
      });
  }, []);

  const submit = useCallback(() => {
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    if (!trimmedCode || !trimmedName) {
      setError('编号和名称都是必填项');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    createGoods({
      code: trimmedCode,
      name: trimmedName,
      memo: memo.trim() || null,
      pid,
      have,
      qty,
    })
      .then(() => {
        Alert.alert('已创建', `「${trimmedName}」已录入，可在详情页补充图片与关联信息。`, [
          { text: '好', onPress: () => router.back() },
        ]);
      })
      .catch((raw) => {
        setError(toApiError(raw).message);
        setSubmitting(false);
      });
  }, [code, name, memo, pid, have, qty, submitting]);

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: '新建周边' }} />
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">编号 *</Text>
          <TextInput
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
            placeholder="如 0001（全局唯一）"
            placeholderTextColor="#9ca3af"
            value={code}
            autoCapitalize="none"
            onChangeText={setCode}
          />
        </View>
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">名称 *</Text>
          <TextInput
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
            placeholder="周边名称"
            placeholderTextColor="#9ca3af"
            value={name}
            onChangeText={setName}
          />
        </View>
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">作品</Text>
          <Pressable
            className="flex-row items-center justify-between rounded-lg border border-line bg-surface px-3 py-3"
            onPress={() => setPickerVisible(true)}>
            <Text className={projectName ? 'text-[15px] text-ink' : 'text-[15px] opacity-40 text-ink'}>
              {projectName || '未选择'}
            </Text>
            <Text className="text-[13px] opacity-40 text-ink">选择</Text>
          </Pressable>
        </View>
        <View className="flex-row items-center justify-between rounded-lg border border-line bg-surface px-3.5 py-3">
          <Text className="text-base leading-6 text-ink">拥有状态</Text>
          <View className="flex-row items-center gap-2.5">
            <Text className="text-[14px] text-ink">{have ? '已拥有' : '未拥有'}</Text>
            <Switch value={have} onValueChange={setHave} trackColor={{ true: '#7c5cff', false: '#d1d5db' }} />
          </View>
        </View>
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
              className="h-[34px] w-[34px] items-center justify-center rounded-lg bg-tint"
              onPress={() => setQty((v) => v + 1)}>
              <Text className="text-[18px] font-semibold text-white">＋</Text>
            </Pressable>
          </View>
        </View>
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">备注</Text>
          <TextInput
            className="min-h-[72px] rounded-lg border border-line bg-surface px-3 py-2.5 text-[14px] text-ink"
            placeholder="可选"
            placeholderTextColor="#9ca3af"
            value={memo}
            multiline
            textAlignVertical="top"
            onChangeText={setMemo}
          />
        </View>

        {error.length > 0 && <Text className="text-[14px] leading-5 text-danger">{error}</Text>}

        <Pressable
          className={
            submitting || !code.trim() || !name.trim()
              ? 'items-center rounded-lg bg-tint py-3 opacity-50'
              : 'items-center rounded-lg bg-tint py-3'
          }
          disabled={submitting || !code.trim() || !name.trim()}
          onPress={submit}>
          {submitting ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text className="text-[15px] font-semibold text-white">创建周边</Text>
          )}
        </Pressable>
        <SafeAreaView edges={['bottom']} />
      </ScrollView>

      {/* 作品选择器：底部弹出列表 */}
      <Modal visible={pickerVisible} transparent animationType="slide" onRequestClose={() => setPickerVisible(false)}>
        <Pressable className="flex-1 justify-end bg-black/40" onPress={() => setPickerVisible(false)}>
          <Pressable className="max-h-[60%] rounded-t-2xl bg-background pb-4" onPress={(e) => e.stopPropagation()}>
            <View className="items-center py-3">
              <Text className="text-[15px] font-semibold text-ink">选择作品</Text>
            </View>
            {loadingProjects ? (
              <ActivityIndicator className="py-8" color="#7c5cff" />
            ) : (
              <ScrollView>
                <Pressable
                  className="flex-row items-center justify-between px-4 py-3"
                  onPress={() => {
                    setPid(null);
                    setProjectName('');
                    setPickerVisible(false);
                  }}>
                  <Text className="text-[15px] text-ink">不归属任何作品</Text>
                  {pid === null && <Text className="text-[14px] font-semibold text-tint">✓</Text>}
                </Pressable>
                {projects.map((p) => (
                  <Pressable
                    key={p.id}
                    className="flex-row items-center justify-between px-4 py-3"
                    onPress={() => {
                      setPid(p.id);
                      setProjectName(p.name);
                      setPickerVisible(false);
                    }}>
                    <Text className="text-[15px] text-ink">{p.name}</Text>
                    {pid === p.id && <Text className="text-[14px] font-semibold text-tint">✓</Text>}
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
