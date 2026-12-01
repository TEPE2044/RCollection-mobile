/**
 * lib/api/profile.ts 数据层测试
 * 验证四项计数（goods have=true / have=false / character / project）并行聚合
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../lib/supabase', () => {
  const state = { queue: [] };

  const makeBuilder = () => {
    const b: any = {};
    for (const m of ['select', 'order', 'range', 'ilike', 'eq', 'single', 'update', 'insert', 'limit']) {
      b[m] = jest.fn(() => b);
    }
    // builder 是 thenable：await 时按队列吐出预设结果（含 count 字段供 head 查询用）
    b.then = (resolve: any, reject: any) =>
      Promise.resolve(state.queue.length > 0 ? state.queue.shift() : { data: null, count: 0, error: null }).then(
        resolve,
        reject,
      );
    return b;
  };
  const builder = makeBuilder();

  return {
    __state: state,
    __builder: builder,
    supabase: { from: jest.fn(() => builder) },
    toApiError: (raw: any) => new Error(raw?.message ?? String(raw)),
  };
});

import { fetchProfileStats } from '../lib/api/profile';

const mod = require('../lib/supabase') as any;
const state = mod.__state;
const builder = mod.__builder;

beforeEach(() => {
  state.queue = [];
  jest.clearAllMocks();
});

describe('fetchProfileStats', () => {
  it('四项计数并行聚合为 owned/wanted/characters/projects', async () => {
    state.queue = [
      { data: null, count: 3, error: null }, // goods have=true
      { data: null, count: 5, error: null }, // goods have=false
      { data: null, count: 7, error: null }, // character
      { data: null, count: 9, error: null }, // project
    ];
    const stats = await fetchProfileStats();
    expect(stats).toEqual({ owned: 3, wanted: 5, characters: 7, projects: 9 });
    // 两笔 goods 计数按 have 过滤
    expect(builder.eq).toHaveBeenCalledWith('have', true);
    expect(builder.eq).toHaveBeenCalledWith('have', false);
    // head 模式：不传回行数据
    expect(builder.select).toHaveBeenCalledWith('id', { count: 'exact', head: true });
  });

  it('count 为 null 时按 0 处理', async () => {
    state.queue = [
      { data: null, count: null, error: null },
      { data: null, count: null, error: null },
      { data: null, count: null, error: null },
      { data: null, count: null, error: null },
    ];
    const stats = await fetchProfileStats();
    expect(stats).toEqual({ owned: 0, wanted: 0, characters: 0, projects: 0 });
  });

  it('任一查询失败即整体抛错', async () => {
    state.queue = [
      { data: null, count: 1, error: null },
      { data: null, count: 2, error: { message: 'boom', code: '42P01' } },
    ];
    await expect(fetchProfileStats()).rejects.toThrow('boom');
  });
});
