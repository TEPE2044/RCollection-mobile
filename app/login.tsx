import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import { supabase, toApiError } from '@/lib/supabase';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

export default function LoginScreen() {
  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme ?? 'light'];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 进入登录页时先查已有会话：已登录则直接进主界面，不重复登录
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.replace('/(tabs)');
      } else {
        setChecking(false);
      }
    });
  }, []);

  const handleLogin = async () => {
    // 防重锁：提交中禁止重复触发；失败时解锁允许重试
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      // 成功：跳转主界面，不再解锁
      router.replace('/(tabs)');
    } catch (raw) {
      setError(toApiError(raw).message);
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  const canSubmit = !submitting && email.trim().length > 0 && password.length > 0;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'android' ? undefined : 'padding'}>
      <View className="flex-1 justify-center gap-3 px-8">
        <View className="flex-row items-center gap-3">
          <Ionicons name="cube-outline" size={40} color={palette.tint} />
          <Text className="text-[32px] leading-8 font-bold text-ink">RCollection</Text>
        </View>
        <Text className="mb-6 text-base leading-6 text-ink">周边收藏管理</Text>

        <TextInput
          className="rounded-lg border border-muted px-3.5 py-2.5 text-base text-ink"
          placeholder="邮箱"
          placeholderTextColor={palette.icon}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          className="rounded-lg border border-muted px-3.5 py-2.5 text-base text-ink"
          placeholder="密码"
          placeholderTextColor={palette.icon}
          secureTextEntry
          autoComplete="password"
          value={password}
          onChangeText={setPassword}
        />

        {error.length > 0 && <Text className="text-[14px] leading-5 text-danger">{error}</Text>}

        <Pressable
          className={
            canSubmit
              ? 'mt-2 items-center justify-center rounded-lg bg-tint py-3.5'
              : 'mt-2 items-center justify-center rounded-lg bg-tint py-3.5 opacity-50'
          }
          disabled={!canSubmit}
          onPress={handleLogin}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-base font-semibold text-white">登录</Text>
          )}
        </Pressable>

        {/* 游客浏览：不登录也能逛，管理动作在各页面按登录态拦截 */}
        <Pressable
          className="items-center justify-center rounded-lg border border-muted py-3.5"
          onPress={() => router.replace('/(tabs)')}>
          <Text className="text-base font-semibold text-ink">先逛逛</Text>
          <Text className="mt-0.5 text-[12px] leading-[16px] text-muted">游客浏览，仅查看不可管理</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
