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

/** 轻管理：切换拥有状态 */
export async function setGoodsHave(id: number, have: boolean): Promise<void> {
  await run(supabase.from('goods').update({ have }).eq('id', id));
}

/** 轻管理：修改数量（下限 1） */
export async function setGoodsQty(id: number, qty: number): Promise<void> {
  await run(supabase.from('goods').update({ qty: Math.max(1, qty) }).eq('id', id));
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

/** 轻管理：删除单张图片。删除关联行后连桶内文件一并清掉，不留孤儿文件 */
export async function deleteGoodsPic(gid: number, pic: string): Promise<void> {
  await run(supabase.from('goods_pic').delete().eq('gid', gid).eq('pic', pic));
  await removePics([pic]);
}

/** 轻管理：删除周边整条。goods_pic/goods_character/goods_tag 行由外键级联清理，桶内图片文件一并删除 */
export async function deleteGoods(id: number): Promise<void> {
  const data = await run(supabase.from('goods_pic').select('pic').eq('gid', id));
  const paths = ((data as unknown as Array<{ pic: string }> | null) ?? []).map((r) => r.pic);
  await run(supabase.from('goods').delete().eq('id', id));
  await removePics(paths);
}

/** 轻管理：新建周边。编号全局唯一（撞号会由唯一约束拒绝）；pid 可空；关联人物仍走管理端 */
export async function createGoods(input: {
  code: string;
  name: string;
  memo: string | null;
  pid: number | null;
  have: boolean;
  qty: number;
}): Promise<number> {
  const data = await run(
    supabase
      .from('goods')
      .insert({
        code: input.code,
        name: input.name,
        memo: input.memo,
        pid: input.pid,
        have: input.have,
        qty: Math.max(1, input.qty),
      })
      .select('id')
      .single(),
  );
  return (data as unknown as { id: number }).id;
}
