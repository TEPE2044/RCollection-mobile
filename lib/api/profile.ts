import { supabase, toApiError } from '../supabase';

/** 我的页统计四项：已拥有周边 / 未拥有周边 / 收录人物 / 收录作品 */
export type ProfileStats = {
  owned: number;
  wanted: number;
  characters: number;
  projects: number;
};

/** 单表精确计数：head:true 只取 count 不传回行数据 */
async function countRows(table: string, have?: boolean): Promise<number> {
  let query = supabase.from(table).select('id', { count: 'exact', head: true });
  if (have !== undefined) query = query.eq('have', have);
  const { count, error } = await query;
  if (error) throw toApiError(error);
  return count ?? 0;
}

/** 收藏档案统计：四个计数并行查询，任一失败抛错由页面显示错误态与重试 */
export async function fetchProfileStats(): Promise<ProfileStats> {
  const [owned, wanted, characters, projects] = await Promise.all([
    countRows('goods', true),
    countRows('goods', false),
    countRows('character'),
    countRows('project'),
  ]);
  return { owned, wanted, characters, projects };
}
