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
      <View className="flex-1 items-center justify-center bg-mist dark:bg-night">
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  const canSubmit = !submitting && email.trim().length > 0 && password.length > 0;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-mist dark:bg-night"
      behavior={Platform.OS === 'android' ? undefined : 'padding'}>
      <View className="flex-1 justify-center px-8 gap-3">
        <View className="flex-row items-center gap-3">
          <Ionicons name="cube-outline" size={40} color={palette.tint} />
          <Text className="text-[32px] font-bold leading-8 text-ink dark:text-snow">RCollection</Text>
        </View>
        <Text className="text-base leading-6 mb-6 text-ink dark:text-snow">周边收藏管理</Text>

        <TextInput
          className="rounded-lg border border-muted dark:border-muteddark px-3.5 py-2.5 text-base text-ink dark:text-snow"
          placeholder="邮箱"
          placeholderTextColor={palette.icon}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          className="rounded-lg border border-muted dark:border-muteddark px-3.5 py-2.5 text-base text-ink dark:text-snow"
          placeholder="密码"
          placeholderTextColor={palette.icon}
          secureTextEntry
          autoComplete="password"
          value={password}
          onChangeText={setPassword}
        />

        {error.length > 0 && <Text className="text-danger text-sm leading-5">{error}</Text>}

        <Pressable
          className={`rounded-lg py-3.5 items-center justify-center mt-2 bg-grape dark:bg-grapedark${
            !canSubmit ? ' opacity-50' : ''
          }`}
          disabled={!canSubmit}
          onPress={handleLogin}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-white text-base font-semibold">登录</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
