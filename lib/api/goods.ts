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

/** 按页拉取周边（updated_at 倒序）。page 从 0 开始，返回不足一页即已到末页 */
export async function fetchGoodsPage(page: number): Promise<GoodsCard[]> {
  const from = page * PAGE_SIZE;
  const data = await run(
    supabase
      .from('goods')
      .select(
        'id, code, name, have, qty, goods_pic(pic, sort), goods_tag(tag(name))',
      )
      .order('updated_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1),
  );

  const rows = data as unknown as Array<{
    id: number;
    code: string;
    name: string;
    have: boolean;
    qty: number;
    goods_pic: Array<{ pic: string; sort: number }> | null;
    goods_tag: Array<{ tag: { name: string } }> | null;
  }>;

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
