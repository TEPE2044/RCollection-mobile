import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import type { Database } from './database.types';

// 兼容两种密钥命名：新版 Supabase 控制台给的是 Publishable Key（sb_publishable_...），
// 旧项目给的是 Anon Key（JWT）。两者都是"可公开"的客户端密钥，安全性由 RLS 兜底。
const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// 全局 15 秒超时：与 Web 端 supabase.ts 口径一致。写请求被网络层挂起时
// 统一变成明确的超时错误提示，绝不哑巴卡死。
const TIMEOUT_MS = 15_000;
const fetchWithTimeout: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};

// Auth 会话持久化按平台分流：
// - 原生（Android）：SecureStore 加密存储，登录态重启不丢。单条上限约 2KB，单账号 session JSON 在限额内
// - Web（浏览器预览用）：SecureStore 原生方法不存在（getValueWithKeyAsync is not a function），
//   会整页崩白，改走 localStorage
const SecureStoreAdapter = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

const LocalStorageAdapter = {
  getItem: (key: string) => Promise.resolve(window.localStorage.getItem(key)),
  setItem: (key: string, value: string) => {
    window.localStorage.setItem(key, value);
    return Promise.resolve();
  },
  removeItem: (key: string) => {
    window.localStorage.removeItem(key);
    return Promise.resolve();
  },
};

export const supabase = createClient<Database>(
  process.env.EXPO_PUBLIC_SUPABASE_URL as string,
  SUPABASE_KEY as string,
  {
    global: { fetch: fetchWithTimeout },
    auth: { storage: Platform.OS === 'web' ? LocalStorageAdapter : SecureStoreAdapter },
  },
);

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export function toApiError(raw: unknown): ApiError {
  const anyRaw = raw as { message?: string; code?: string; name?: string };
  const msg = anyRaw?.message ?? String(raw);
  if (anyRaw?.name === 'AbortError' || /abort/i.test(msg)) {
    return new ApiError(`请求超时（${TIMEOUT_MS / 1000} 秒无响应）：请检查网络后重试`);
  }
  if (/duplicate key/i.test(msg)) return new ApiError('该记录已存在（唯一约束冲突）');
  if (anyRaw?.code === '42501' || /permission denied/i.test(msg)) {
    return new ApiError('权限被拒绝：请确认已登录且 RLS 策略正确');
  }
  // RN 的 fetch 网络失败文案与浏览器不同，单独识别
  if (/network request failed/i.test(msg)) return new ApiError('网络异常，请重试');
  return new ApiError(msg);
}

type SupabaseResult<T> = PromiseLike<{ data: T | null; error: { message?: string; code?: string } | null }>;

/** 统一出口：一切查询经此解包，错误一律转 ApiError */
export async function run<T>(query: SupabaseResult<T>): Promise<T> {
  const { data, error } = await query;
  if (error) throw toApiError(error);
  return data as T;
}
