/**
 * lib/supabase.ts 错误转译测试（toApiError）
 * 真实模块 + mock 原生依赖
 */
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({})),
}));
jest.mock('react-native-url-polyfill/auto', () => ({}));

import { toApiError } from '../lib/supabase';

describe('toApiError 错误转译', () => {
  it('AbortError → 超时提示', () => {
    const err = toApiError({ name: 'AbortError', message: 'aborted' });
    expect(err.message).toContain('请求超时');
    expect(err.message).toContain('15 秒');
  });

  it('消息含 abort 关键词 → 超时提示', () => {
    const err = toApiError({ message: 'The operation was aborted' });
    expect(err.message).toContain('请求超时');
  });

  it('duplicate key → 唯一约束冲突提示', () => {
    const err = toApiError({ message: 'duplicate key value violates unique constraint' });
    expect(err.message).toContain('唯一约束冲突');
  });

  it('42501 → 权限提示', () => {
    const err = toApiError({ code: '42501', message: 'new row violates policy' });
    expect(err.message).toContain('权限被拒绝');
  });

  it('RN 网络失败文案 → 网络异常提示', () => {
    const err = toApiError({ message: 'TypeError: Network request failed' });
    expect(err.message).toBe('网络异常，请重试');
  });

  it('其他错误原样透传消息', () => {
    const err = toApiError({ message: 'some unknown failure' });
    expect(err.message).toBe('some unknown failure');
  });

  it('非对象错误兜底为字符串', () => {
    const err = toApiError('raw string error');
    expect(err.message).toBe('raw string error');
  });

  it('返回的是 ApiError 类型（name 为 ApiError）', () => {
    const err = toApiError({ message: 'x' });
    expect(err.name).toBe('ApiError');
  });
});
