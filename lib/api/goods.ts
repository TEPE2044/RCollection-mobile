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

/** 按页拉取周边（updated_at 倒序）。page 从 0 开始，返回不足一页即已到末页 */
export async function fetchGoodsPage(page: number): Promise<GoodsCard[]> {
  const from = page * PAGE_SIZE;
  const data = await run(
    supabase
      .from('goods')
      .select(GOODS_SELECT)
      .order('updated_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1),
  );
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
