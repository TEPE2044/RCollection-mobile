/**
 * lib/api/character.ts / project.ts / storage.ts 数据层测试
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('../lib/supabase', () => {
  const state = { queue: [] };

  const makeBuilder = () => {
    const b: any = {};
    for (const m of ['select', 'order', 'range', 'ilike', 'eq', 'single', 'update', 'insert', 'limit']) {
      b[m] = jest.fn(() => b);
    }
    b.then = (resolve: any, reject: any) =>
      Promise.resolve(state.queue.length > 0 ? state.queue.shift() : { data: [], error: null }).then(resolve, reject);
    return b;
  };
  const builder = makeBuilder();
  const storageBuilder = makeBuilder();
  // 存储方法 jest.fn 必须稳定（from() 每次返回同一组函数），否则断言拿不到调用记录
  const createSignedUrls = jest.fn(() => storageBuilder);
  const remove = jest.fn(() => storageBuilder);

  return {
    __state: state,
    supabase: {
      from: jest.fn(() => builder),
      storage: {
        from: jest.fn(() => ({
          createSignedUrls,
          remove,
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

import { getCharacter, listCharacters } from '../lib/api/character';
import { getProject, listProjectOptions, listProjects } from '../lib/api/project';
import { removePics, signedUrls } from '../lib/api/storage';

const mod = require('../lib/supabase') as any;
const state = mod.__state;

beforeEach(() => {
  state.queue = [];
  jest.clearAllMocks();
});

describe('listCharacters', () => {
  it('映射关联作品名与周边件数', async () => {
    state.queue = [
      {
        data: [
          {
            id: 1,
            name: '初音未来',
            avatar: 'a.png',
            character_project: [{ project: { id: 1, name: '某作品' } }],
            goods_character: [{ gid: 1 }, { gid: 2 }],
          },
        ],
        error: null,
      },
    ];
    const rows = await listCharacters();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      id: 1,
      name: '初音未来',
      avatar: 'a.png',
      projectNames: ['某作品'],
      goodsCount: 2,
    });
  });

  it('带关键词时按名称模糊匹配', async () => {
    state.queue = [{ data: [], error: null }];
    await listCharacters('初音');
    expect(mod.supabase.from().ilike).toHaveBeenCalledWith('name', '%初音%');
    expect(mod.supabase.from().order).toHaveBeenCalledWith('name');
  });

  it('按作品过滤时必须用 !inner 嵌入，否则父行不会被过滤（选了没反应的回归）', async () => {
    state.queue = [{ data: [], error: null }];
    await listCharacters('', 5);
    expect(mod.supabase.from().select).toHaveBeenCalledWith(expect.stringContaining('character_project!inner'));
  });

  it('未按作品过滤时不使用 !inner（避免误排无关联人物）', async () => {
    state.queue = [{ data: [], error: null }];
    await listCharacters();
    expect(mod.supabase.from().select).not.toHaveBeenCalledWith(expect.stringContaining('!inner'));
  });

  it('不传 projectId 时不加嵌套过滤', async () => {
    state.queue = [{ data: [], error: null }];
    await listCharacters();
    expect(mod.supabase.from().eq).not.toHaveBeenCalled();
  });

  it('带 projectId 时按嵌套作品过滤（character_project.pid）', async () => {
    state.queue = [{ data: [], error: null }];
    await listCharacters('', 5);
    expect(mod.supabase.from().eq).toHaveBeenCalledWith('character_project.pid', 5);
  });
});

describe('getCharacter', () => {
  it('单条详情映射', async () => {
    state.queue = [
      {
        data: {
          id: 3,
          name: '某人',
          avatar: null,
          detail: '简介文本',
          character_project: [{ project: { id: 1, name: '作品一' } }],
        },
        error: null,
      },
    ];
    const row = await getCharacter(3);
    expect(row).toEqual({
      id: 3,
      name: '某人',
      avatar: null,
      detail: '简介文本',
      projectNames: ['作品一'],
    });
  });
});

describe('listProjects', () => {
  it('映射关联人物数', async () => {
    state.queue = [
      {
        data: [
          {
            id: 2,
            name: '某作品',
            avatar: 'p.png',
            intro: '介绍',
            character_project: [{ crt_id: 1 }, { crt_id: 2 }, { crt_id: 3 }],
          },
        ],
        error: null,
      },
    ];
    const rows = await listProjects();
    expect(rows[0]).toEqual({
      id: 2,
      name: '某作品',
      avatar: 'p.png',
      intro: '介绍',
      characterCount: 3,
    });
  });
});

describe('listProjectOptions', () => {
  it('返回 id + name 轻量选项并按名称排序', async () => {
    state.queue = [{ data: [{ id: 1, name: '作品A' }, { id: 2, name: '作品B' }], error: null }];
    const rows = await listProjectOptions();
    expect(rows).toEqual([
      { id: 1, name: '作品A' },
      { id: 2, name: '作品B' },
    ]);
    expect(mod.supabase.from().order).toHaveBeenCalledWith('name');
  });

  it('data 为 null 时返回空数组不崩溃', async () => {
    state.queue = [{ data: null, error: null }];
    const rows = await listProjectOptions();
    expect(rows).toEqual([]);
  });
});

describe('getProject', () => {
  it('详情 + 关联人物名列表', async () => {
    state.queue = [
      { data: { id: 2, name: '某作品', avatar: null, intro: null }, error: null },
      { data: [{ character: { name: '甲' } }, { character: { name: '乙' } }], error: null },
    ];
    const row = await getProject(2);
    expect(row).toEqual({
      id: 2,
      name: '某作品',
      avatar: null,
      intro: null,
      characterNames: ['甲', '乙'],
    });
  });
});

describe('signedUrls', () => {
  it('空数组直接返回空映射，不发起请求', async () => {
    const map = await signedUrls([]);
    expect(map).toEqual({});
  });

  it('按 path 建立签名 URL 映射', async () => {
    state.queue = [
      {
        data: [
          { path: 'a.jpg', signedUrl: 'https://signed/a' },
          { path: 'b.jpg', signedUrl: 'https://signed/b' },
          { path: 'c.jpg', signedUrl: null },
        ],
        error: null,
      },
    ];
    const map = await signedUrls(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(map).toEqual({ 'a.jpg': 'https://signed/a', 'b.jpg': 'https://signed/b' });
  });
});

describe('removePics', () => {
  it('空数组不调用删除', async () => {
    await removePics([]);
    expect(mod.supabase.storage.from('pics').remove).not.toHaveBeenCalled();
  });

  it('非空数组走批量删除', async () => {
    state.queue = [{ data: null, error: null }];
    await removePics(['a.jpg']);
    expect(mod.supabase.storage.from('pics').remove).toHaveBeenCalledWith(['a.jpg']);
  });
});
