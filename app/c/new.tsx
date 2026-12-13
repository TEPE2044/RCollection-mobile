import { router, Stack } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSession } from '@/hooks/use-session';
import { createCharacter } from '@/lib/api/character';
import { toApiError } from '@/lib/supabase';

/** 新建人物：名称必填（同名会被唯一约束拦截），简介可选；头像仍走管理端上传 */
export default function NewCharacterScreen() {
  const session = useSession();
  const isGuest = !session;
  const [name, setName] = useState('');
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
      const row = await createCharacter(trimmedName, detail.trim() || null);
      Alert.alert('已创建', `人物「${row.name}」已录入。`, [
        { text: '好', onPress: () => router.back() },
      ]);
    } catch (raw) {
      setError(toApiError(raw).message);
      setSubmitting(false);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: '新建人物' }} />
      <ScrollView contentContainerClassName="gap-4 p-4" keyboardShouldPersistTaps="handled">
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">名称 *</Text>
          <TextInput
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink"
            placeholder="人物名称（同名会被拒绝，避免重复建档）"
            placeholderTextColor="#9ca3af"
            value={name}
            onChangeText={setName}
          />
        </View>
        <View className="gap-1.5">
          <Text className="text-[13px] font-semibold text-ink">简介</Text>
          <TextInput
            className="min-h-[72px] rounded-lg border border-line bg-surface px-3 py-2.5 text-[14px] text-ink"
            placeholder="可选"
            placeholderTextColor="#9ca3af"
            value={detail}
            multiline
            textAlignVertical="top"
            onChangeText={setDetail}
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
    </View>
  );
}
