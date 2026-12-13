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
  projects: { id: number; name: string }[];
};

/** 人物列表：按最近更新倒序（新增/编辑/挂新周边自动上浮，见 migration-20261205），keyword 按名称模糊匹配 */
export async function listCharacters(keyword = ''): Promise<CharacterListItem[]> {
  let query = supabase
    .from('character')
    .select('id, name, avatar, character_project(project(id, name)), goods_character(gid)')
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false });
  if (keyword) query = query.ilike('name', `%${keyword}%`);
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

/** 轻管理：新建人物。avatar 为已上传的桶内路径（可选），与管理端 createCharacter 对齐 */
export async function createCharacter(
  name: string,
  detail: string | null,
  avatar: string | null,
): Promise<{ id: number; name: string }> {
  const created = await run(
    supabase.from('character').insert({ name, detail, avatar }).select('id, name').single(),
  );
  return created as unknown as { id: number; name: string };
}

/** 按名取或建：同名已存在直接复用（去重的最终口径，与管理端 ensureCharacter 一致），不存在才建 */
export async function ensureCharacter(name: string): Promise<{ id: number; name: string }> {
  const existed = await run(supabase.from('character').select('id, name').eq('name', name).limit(1));
  const rows = existed as unknown as Array<{ id: number; name: string }>;
  if (rows.length) return rows[0];
  const created = await run(
    supabase.from('character').insert({ name }).select('id, name').single(),
  );
  return created as unknown as { id: number; name: string };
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
    projects: (row.character_project ?? []).map((p) => ({
      id: p.project.id,
      name: p.project.name,
    })),
  };
}
