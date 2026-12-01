import { supabase, run } from '../supabase';

export type CharacterListItem = {
  id: number;
  name: string;
  avatar: string | null;
  projectNames: string[];
  goodsCount: number;
};

export type CharacterDetail = {
  id: number;
  name: string;
  avatar: string | null;
  detail: string | null;
  projectNames: string[];
};

/** 人物列表：按名称排序，带关联作品与周边件数（与 Web 端列表口径一致），keyword 按名称模糊匹配；projectId 有值时按关联作品过滤 */
export async function listCharacters(keyword = '', projectId?: number): Promise<CharacterListItem[]> {
  // 关键：按作品过滤时必须用 !inner 嵌入，否则 PostgREST 的嵌套过滤只作用于嵌套对象、
  // 不过滤父行，表现为选中作品后人物列表毫无反应（见 supabase 嵌套资源过滤文档）
  const select =
    projectId !== undefined
      ? 'id, name, avatar, character_project!inner(pid, project(id, name)), goods_character(gid)'
      : 'id, name, avatar, character_project(project(id, name)), goods_character(gid)';
  let query = supabase.from('character').select(select).order('name');
  if (keyword) query = query.ilike('name', `%${keyword}%`);
  // 嵌套过滤：character_project 表的项目外键列名为 pid（见 supabase/schema.sql）
  if (projectId !== undefined) query = query.eq('character_project.pid', projectId);
  const data = await run(query);
  const rows = data as unknown as Array<{
    id: number;
    name: string;
    avatar: string | null;
    character_project: Array<{ project: { id: number; name: string } }> | null;
    goods_character: Array<{ gid: number }> | null;
  }>;
  return (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    avatar: row.avatar,
    projectNames: (row.character_project ?? []).map((p) => p.project.name),
    goodsCount: (row.goods_character ?? []).length,
  }));
}

/** 人物详情：档案卡字段（肖像、名称、详情、关联作品） */
export async function getCharacter(id: number): Promise<CharacterDetail> {
  const data = await run(
    supabase
      .from('character')
      .select('id, name, avatar, detail, character_project(project(id, name))')
      .eq('id', id)
      .single(),
  );
  const row = data as unknown as {
    id: number;
    name: string;
    avatar: string | null;
    detail: string | null;
    character_project: Array<{ project: { id: number; name: string } }> | null;
  };
  return {
    id: row.id,
    name: row.name,
    avatar: row.avatar,
    detail: row.detail,
    projectNames: (row.character_project ?? []).map((p) => p.project.name),
  };
}
