/**
 * lib/api/goods.ts 数据层测试
 * 通过 mock 的 supabase builder 验证：分页口径、封面选取、映射规则、轻管理边界
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../lib/supabase', () => {
  const state = { queue: [] };

  const makeBuilder = () => {
    const b: any = {};
    for (const m of ['select', 'order', 'range', 'ilike', 'eq', 'single', 'update', 'insert', 'limit']) {
      b[m] = jest.fn(() => b);
    }
    // builder 是 thenable：await 时按队列吐出预设结果
    b.then = (resolve: any, reject: any) =>
      Promise.resolve(state.queue.length > 0 ? state.queue.shift() : { data: [], error: null }).then(resolve, reject);
    return b;
  };
  const builder = makeBuilder();
  const storageBuilder = makeBuilder();

  return {
    __state: state,
    __builder: builder,
    supabase: {
      from: jest.fn(() => builder),
      storage: {
        from: jest.fn(() => ({
          upload: jest.fn(() => storageBuilder),
          createSignedUrls: jest.fn(() => storageBuilder),
          remove: jest.fn(() => storageBuilder),
        })),
      },
    },
    run: async (q: any) => {
      const { data, error } = await q;
      if (error) {
        const err: any = new Error(error.message ?? 'error');
        err.code = error.code;
        throw err;
      }
      return data;
    },
    toApiError: (raw: any) => new Error(String(raw)),
  };
});

jest.mock('../lib/api/storage', () => ({
  uploadBytes: jest.fn(async () => 'uploads/new_pic.jpg'),
}));

import { uploadBytes } from '../lib/api/storage';
import {
  addGoodsPic,
  fetchGoodsByCharacter,
  fetchGoodsByProject,
  fetchGoodsDetail,
  fetchGoodsPage,
  setGoodsQty,
} from '../lib/api/goods';

const mod = require('../lib/supabase') as any;
const state = mod.__state;
const builder = mod.__builder;

// 构造一条 goods 原始行
function rawRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    code: 'G-001',
    name: '手办A',
    have: true,
    qty: 1,
    goods_pic: [
      { pic: 'b.jpg', sort: 2 },
      { pic: 'a.jpg', sort: 1 },
    ],
    goods_tag: [{ tag: { name: '初音' } }],
    ...overrides,
  };
}

beforeEach(() => {
  state.queue = [];
  jest.clearAllMocks();
});

describe('fetchGoodsPage', () => {
  it('第一页 range 为 0-99，且按 updated_at 倒序', async () => {
    state.queue = [{ data: [rawRow()], error: null }];
    const rows = await fetchGoodsPage(0);
    expect(builder.order).toHaveBeenCalledWith('updated_at', { ascending: false });
    expect(builder.range).toHaveBeenCalledWith(0, 99);
    expect(rows).toHaveLength(1);
  });

  it('第 2 页 range 为 100-199', async () => {
    state.queue = [{ data: [], error: null }];
    await fetchGoodsPage(1);
    expect(builder.range).toHaveBeenCalledWith(100, 199);
  });

  it('带关键词时按名称 ilike 模糊匹配', async () => {
    state.queue = [{ data: [], error: null }];
    await fetchGoodsPage(0, '初音');
    expect(builder.ilike).toHaveBeenCalledWith('name', '%初音%');
  });

  it('不传 have 时不加 eq 过滤（行为不变）', async () => {
    state.queue = [{ data: [], error: null }];
    await fetchGoodsPage(0);
    expect(builder.eq).not.toHaveBeenCalled();
  });

  it('have 有值时按拥有状态 eq 过滤', async () => {
    state.queue = [{ data: [], error: null }];
    await fetchGoodsPage(0, '', true);
    expect(builder.eq).toHaveBeenCalledWith('have', true);
    await fetchGoodsPage(0, '', false);
    expect(builder.eq).toHaveBeenCalledWith('have', false);
  });

  it('封面取 sort 最小的图片', async () => {
    state.queue = [{ data: [rawRow()], error: null }];
    const [row] = await fetchGoodsPage(0);
    expect(row.coverPath).toBe('a.jpg');
  });

  it('无图片/无标签时映射为 null 与空数组', async () => {
    state.queue = [{ data: [rawRow({ goods_pic: null, goods_tag: null })], error: null }];
    const [row] = await fetchGoodsPage(0);
    expect(row.coverPath).toBeNull();
    expect(row.tagNames).toEqual([]);
  });

  it('data 为 null 时返回空数组不崩溃', async () => {
    state.queue = [{ data: null, error: null }];
    const rows = await fetchGoodsPage(0);
    expect(rows).toEqual([]);
  });

  it('查询错误经 run 抛出', async () => {
    state.queue = [{ data: null, error: { message: 'boom', code: '42P01' } }];
    await expect(fetchGoodsPage(0)).rejects.toThrow('boom');
  });
});

describe('fetchGoodsByCharacter', () => {
  it('150 条数据循环两页拉全量', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => rawRow({ id: i }));
    const page2 = Array.from({ length: 50 }, (_, i) => rawRow({ id: 100 + i }));
    state.queue = [{ data: page1, error: null }, { data: page2, error: null }];
    const rows = await fetchGoodsByCharacter(7);
    expect(rows).toHaveLength(150);
    // 服务端过滤条件：goods_character.crt_id
    expect(builder.eq).toHaveBeenCalledWith('goods_character.crt_id', 7);
    // 第二页 range 起点
    expect(builder.range).toHaveBeenLastCalledWith(100, 199);
  });

  it('正好 100 条时会再拉一页（空）确认到末页', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => rawRow({ id: i }));
    state.queue = [{ data: page1, error: null }, { data: [], error: null }];
    const rows = await fetchGoodsByCharacter(7);
    expect(rows).toHaveLength(100);
    expect(builder.range).toHaveBeenLastCalledWith(100, 199);
  });
});

describe('fetchGoodsByProject', () => {
  it('按 pid 过滤并循环分页', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => rawRow({ id: i }));
    state.queue = [{ data: page1, error: null }, { data: [], error: null }];
    const rows = await fetchGoodsByProject(3);
    expect(rows).toHaveLength(100);
    expect(builder.eq).toHaveBeenCalledWith('pid', 3);
    expect(builder.eq).not.toHaveBeenCalledWith('goods_character.crt_id', expect.anything());
  });
});

describe('fetchGoodsDetail', () => {
  it('图片按 sort 升序排列', async () => {
    state.queue = [
      {
        data: rawRow({
          memo: '备注',
          goods_pic: [
            { pic: 'c.jpg', sort: 3 },
            { pic: 'a.jpg', sort: 1 },
            { pic: 'b.jpg', sort: 2 },
          ],
        }),
        error: null,
      },
    ];
    const detail = await fetchGoodsDetail(5);
    expect(builder.eq).toHaveBeenCalledWith('id', 5);
    expect(detail.pics.map((p: { pic: string }) => p.pic)).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(detail.memo).toBe('备注');
    expect(detail.tagNames).toEqual(['初音']);
  });
});

describe('setGoodsQty', () => {
  it('数量下限钳制为 1', async () => {
    state.queue = [{ data: null, error: null }];
    await setGoodsQty(9, 0);
    expect(builder.update).toHaveBeenCalledWith({ qty: 1 });
    expect(builder.eq).toHaveBeenCalledWith('id', 9);
  });

  it('正常数量原样写入', async () => {
    state.queue = [{ data: null, error: null }];
    await setGoodsQty(9, 3);
    expect(builder.update).toHaveBeenCalledWith({ qty: 3 });
  });
});

describe('addGoodsPic', () => {
  it('追加为 sort 最大值 + 1', async () => {
    // uploadBytes 已被 mock（不消费队列），队列只含：查 sort、insert
    state.queue = [
      { data: [{ sort: 1 }, { sort: 4 }], error: null },
      { data: null, error: null },
    ];
    const path = await addGoodsPic(2, new Uint8Array([1, 2, 3]), 'jpg');
    expect(uploadBytes).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]), 'jpg');
    expect(path).toBe('uploads/new_pic.jpg');
    expect(builder.insert).toHaveBeenCalledWith({ gid: 2, pic: 'uploads/new_pic.jpg', sort: 5 });
    expect(builder.eq).toHaveBeenCalledWith('gid', 2);
  });

  it('无历史图片时 sort 从 1 开始', async () => {
    state.queue = [
      { data: [], error: null },
      { data: null, error: null },
    ];
    await addGoodsPic(2, new Uint8Array([1]), 'png');
    expect(builder.insert).toHaveBeenCalledWith({ gid: 2, pic: 'uploads/new_pic.jpg', sort: 1 });
  });
});
