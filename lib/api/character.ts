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

/** 编辑人物：name/detail/avatar 局部更新（与管理端 updateCharacter 同口径；旧肖像文件由调用方在换新成功后清理） */
export async function updateCharacter(
  id: number,
  patch: { name?: string; detail?: string | null; avatar?: string | null },
): Promise<void> {
  await run(supabase.from('character').update(patch).eq('id', id));
}

/** 人物-作品关联同步：先删后插（与管理端 setCharacterProjects 一致） */
export async function setCharacterProjects(crtId: number, pids: number[]): Promise<void> {
  await run(supabase.from('character_project').delete().eq('crt_id', crtId));
  if (pids.length) {
    await run(
      supabase.from('character_project').insert(pids.map((pid) => ({ crt_id: crtId, pid }))),
    );
  }
}

/** 改名查重：同名人物已存在（排除本人）返回 true（与管理端一致，禁止改成已占用名称） */
export async function characterNameTaken(name: string, excludeId: number): Promise<boolean> {
  const rows = await run(
    supabase.from('character').select('id').eq('name', name).neq('id', excludeId).limit(1),
  );
  return ((rows as unknown as Array<{ id: number }>) ?? []).length > 0;
}
