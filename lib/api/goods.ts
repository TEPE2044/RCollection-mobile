import { removePics, uploadBytes } from './storage';
import { supabase, run } from '../supabase';

/** 周边卡片展示所需字段（展示为主：不拉 detail/memo 等管理字段） */
export type GoodsCard = {
  id: number;
  code: string;
  name: string;
  have: boolean;
  qty: number;
  coverPath: string | null;
  tagNames: string[];
};

const PAGE_SIZE = 100;

type RawGoodsRow = {
  id: number;
  code: string;
  name: string;
  have: boolean;
  qty: number;
  goods_pic: Array<{ pic: string; sort: number }> | null;
  goods_tag: Array<{ tag: { name: string } }> | null;
};

function mapGoodsRows(rows: RawGoodsRow[] | null): GoodsCard[] {
  return (rows ?? []).map((row) => {
    const pics = row.goods_pic ?? [];
    // 封面取 sort 最小的一张（与 Web 端"第一张图"口径一致）
    const cover =
      pics.length > 0
        ? pics.reduce((a, b) => (b.sort < a.sort ? b : a)).pic
        : null;
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      have: row.have,
      qty: row.qty,
      coverPath: cover,
      tagNames: (row.goods_tag ?? []).map((t) => t.tag.name),
    };
  });
}

const GOODS_SELECT = 'id, code, name, have, qty, goods_pic(pic, sort), goods_tag(tag(name))';

/** 按页拉取周边（updated_at 倒序）。page 从 0 开始，返回不足一页即已到末页；keyword 按名称模糊匹配；have 有值时按拥有状态过滤 */
export async function fetchGoodsPage(page: number, keyword = '', have?: boolean): Promise<GoodsCard[]> {
  const from = page * PAGE_SIZE;
  let query = supabase
    .from('goods')
    .select(GOODS_SELECT)
    .order('updated_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (keyword) query = query.ilike('name', `%${keyword}%`);
  if (have !== undefined) query = query.eq('have', have);
  const data = await run(query);
  return mapGoodsRows(data as unknown as RawGoodsRow[]);
}

/**
 * 某人物下的周边合集：全量循环分页拉取（与 Web 端详情页口径一致，避免截断）。
 * 用 goods_character!inner 过滤在服务端完成，比拉全库客户端过滤省流量。
 */
export async function fetchGoodsByCharacter(crtId: number): Promise<GoodsCard[]> {
  const all: GoodsCard[] = [];
  let from = 0;
  while (true) {
    const data = await run(
      supabase
        .from('goods')
        .select(`${GOODS_SELECT}, goods_character!inner(crt_id)`)
        .eq('goods_character.crt_id', crtId)
        .order('updated_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1),
    );
    const rows = data as unknown as RawGoodsRow[];
    all.push(...mapGoodsRows(rows));
    if ((rows ?? []).length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

/** 某作品下的周边合集：全量循环分页拉取，口径同上 */
export async function fetchGoodsByProject(pid: number): Promise<GoodsCard[]> {
  const all: GoodsCard[] = [];
  let from = 0;
  while (true) {
    const data = await run(
      supabase
        .from('goods')
        .select(GOODS_SELECT)
        .eq('pid', pid)
        .order('updated_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1),
    );
    const rows = data as unknown as RawGoodsRow[];
    all.push(...mapGoodsRows(rows));
    if ((rows ?? []).length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

/** 周边详情：全部图片按 sort 升序（展示为主，含 memo 与标签） */
export type GoodsDetail = {
  id: number;
  code: string;
  name: string;
  memo: string | null;
  have: boolean;
  qty: number;
  pics: Array<{ pic: string; sort: number }>;
  tagNames: string[];
};

export async function fetchGoodsDetail(id: number): Promise<GoodsDetail> {
  const data = await run(
    supabase
      .from('goods')
      .select('id, code, name, memo, have, qty, goods_pic(pic, sort), goods_tag(tag(name))')
      .eq('id', id)
      .single(),
  );
  const row = data as unknown as {
    id: number;
    code: string;
    name: string;
    memo: string | null;
    have: boolean;
    qty: number;
    goods_pic: Array<{ pic: string; sort: number }> | null;
    goods_tag: Array<{ tag: { name: string } }> | null;
  };
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    memo: row.memo,
    have: row.have,
    qty: row.qty,
    pics: [...(row.goods_pic ?? [])].sort((a, b) => a.sort - b.sort),
    tagNames: (row.goods_tag ?? []).map((t) => t.tag.name),
  };
}

/** 编辑页数据：在详情字段之上补 pid、图片行 id 与关联人物 id（镜像管理端 getGoods 所需字段） */
export type GoodsForEdit = {
  id: number;
  code: string;
  name: string;
  memo: string | null;
  have: boolean;
  qty: number;
  pid: number | null;
  pics: Array<{ id: number; pic: string; sort: number }>;
  characterIds: number[];
  tagNames: string[];
};

export async function fetchGoodsForEdit(id: number): Promise<GoodsForEdit> {
  const data = await run(
    supabase
      .from('goods')
      .select(
        'id, code, name, memo, have, qty, pid, goods_pic(id, pic, sort), goods_character(character(id, name)), goods_tag(tag(id, name))',
      )
      .eq('id', id)
      .single(),
  );
  const row = data as unknown as {
    id: number;
    code: string;
    name: string;
    memo: string | null;
    have: boolean;
    qty: number;
    pid: number | null;
    goods_pic: Array<{ id: number; pic: string; sort: number }> | null;
    goods_character: Array<{ character: { id: number; name: string } }> | null;
    goods_tag: Array<{ tag: { name: string } }> | null;
  };
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    memo: row.memo,
    have: row.have,
    qty: row.qty,
    pid: row.pid,
    pics: [...(row.goods_pic ?? [])].sort((a, b) => a.sort - b.sort),
    characterIds: (row.goods_character ?? []).map((g) => g.character.id),
    tagNames: (row.goods_tag ?? []).map((g) => g.tag.name),
  };
}

/** 轻管理：切换拥有状态（updated_at 同步刷新，与管理端"统一更新出口"口径一致） */
export async function setGoodsHave(id: number, have: boolean): Promise<void> {
  await run(
    supabase.from('goods').update({ have, updated_at: new Date().toISOString() }).eq('id', id),
  );
}

/** 轻管理：修改数量（下限 1，updated_at 同步刷新） */
export async function setGoodsQty(id: number, qty: number): Promise<void> {
  await run(
    supabase
      .from('goods')
      .update({ qty: Math.max(1, qty), updated_at: new Date().toISOString() })
      .eq('id', id),
  );
}

/** 统一更新出口：updated_at 写死在函数内部（与管理端 updateGoods 一致） */
export async function updateGoods(
  id: number,
  patch: { name?: string; memo?: string | null; have?: boolean; pid?: number | null; qty?: number },
): Promise<void> {
  await run(
    supabase
      .from('goods')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id),
  );
}

/** 轻管理：补图。上传图片文件并追加为 sort 最大的一张 */
export async function addGoodsPic(gid: number, data: Uint8Array, ext: string): Promise<string> {
  const path = await uploadBytes(data, ext);
  const existing = await run(supabase.from('goods_pic').select('sort').eq('gid', gid));
  const rows = existing as unknown as Array<{ sort: number }>;
  const maxSort = (rows ?? []).reduce((m, r) => Math.max(m, r.sort), 0);
  await run(supabase.from('goods_pic').insert({ gid, pic: path, sort: maxSort + 1 }));
  return path;
}

/** 轻管理：删除单张图片（按行 id）。删除关联行后连桶内文件一并清掉，不留孤儿文件 */
export async function removeGoodsPic(picId: number): Promise<void> {
  const data = await run(supabase.from('goods_pic').select('pic').eq('id', picId).single());
  const path = (data as unknown as { pic: string }).pic;
  await run(supabase.from('goods_pic').delete().eq('id', picId));
  await removePics([path]);
}

/** 轻管理：删除周边整条。goods_pic/goods_character/goods_tag 行由外键级联清理，桶内图片文件一并删除 */
export async function deleteGoods(id: number): Promise<void> {
  const data = await run(supabase.from('goods_pic').select('pic').eq('gid', id));
  const paths = ((data as unknown as Array<{ pic: string }> | null) ?? []).map((r) => r.pic);
  await run(supabase.from('goods').delete().eq('id', id));
  await removePics(paths);
}

/** 编号客户端生成：maxId+1 四位补零（与管理端 nextCode 一致），撞唯一约束重试 3 次 */
async function nextCode(): Promise<string> {
  const data = await run(
    supabase.from('goods').select('id').order('id', { ascending: false }).limit(1),
  );
  const maxId = ((data as unknown as Array<{ id: number }> | null) ?? [])[0]?.id ?? 0;
  return String(maxId + 1).padStart(4, '0');
}

export interface GoodsInsert {
  name: string;
  memo: string | null;
  have: boolean;
  pid: number | null;
  qty: number;
}

/** 轻管理：新建周边。编号自动生成，返回完整行（含 id 与 code）；人物/作品/标签由调用方按名 ensure 后再关联 */
export async function createGoods(input: GoodsInsert): Promise<{ id: number; code: string }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = await nextCode();
    const created = await run(
      supabase
        .from('goods')
        .insert({ ...input, code, qty: Math.max(1, input.qty) })
        .select('id, code')
        .single(),
    );
    if (created) return created as unknown as { id: number; code: string };
  }
  throw new Error('编号连续冲突，请重试');
}

/** 关联同步：先删后插（与管理端 setGoodsCharacters 一致） */
export async function setGoodsCharacters(gid: number, crtIds: number[]): Promise<void> {
  await run(supabase.from('goods_character').delete().eq('gid', gid));
  if (crtIds.length) {
    await run(
      supabase.from('goods_character').insert(crtIds.map((crt_id) => ({ gid, crt_id }))),
    );
  }
}

/** 关联同步：先删后插（与管理端 setGoodsTags 一致） */
export async function setGoodsTags(gid: number, tids: number[]): Promise<void> {
  await run(supabase.from('goods_tag').delete().eq('gid', gid));
  if (tids.length) {
    await run(supabase.from('goods_tag').insert(tids.map((tid) => ({ gid, tid }))));
  }
}

/** 已上传路径批量入库：sort 从现有最大值往后排（与管理端 addGoodsPics 一致） */
export async function addGoodsPics(gid: number, paths: string[]): Promise<void> {
  if (!paths.length) return;
  const existing = await run(supabase.from('goods_pic').select('sort').eq('gid', gid));
  const rows = (existing as unknown as Array<{ sort: number }> | null) ?? [];
  let next = rows.reduce((m, r) => Math.max(m, r.sort), -1) + 1;
  await run(supabase.from('goods_pic').insert(paths.map((pic) => ({ gid, pic, sort: next++ }))));
}
