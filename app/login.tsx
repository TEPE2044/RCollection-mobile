import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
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
      <View style={[styles.container, styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.tint} />
      </View>
    );
  }

  const canSubmit = !submitting && email.trim().length > 0 && password.length > 0;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'android' ? undefined : 'padding'}>
      <View style={styles.form}>
        <View style={styles.logoRow}>
          <Ionicons name="cube-outline" size={40} color={palette.tint} />
          <ThemedText type="title">RCollection</ThemedText>
        </View>
        <ThemedText style={styles.subtitle}>周边收藏管理</ThemedText>

        <TextInput
          style={[styles.input, { borderColor: palette.icon, color: palette.text }]}
          placeholder="邮箱"
          placeholderTextColor={palette.icon}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={[styles.input, { borderColor: palette.icon, color: palette.text }]}
          placeholder="密码"
          placeholderTextColor={palette.icon}
          secureTextEntry
          autoComplete="password"
          value={password}
          onChangeText={setPassword}
        />

        {error.length > 0 && <Text style={styles.errorText}>{error}</Text>}

        <Pressable
          style={[styles.button, { backgroundColor: palette.tint }, !canSubmit && styles.buttonDisabled]}
          disabled={!canSubmit}
          onPress={handleLogin}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>登录</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  subtitle: {
    marginBottom: 24,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  errorText: {
    color: '#d9534f',
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
