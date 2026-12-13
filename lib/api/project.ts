import { supabase, run } from '../supabase';

export type ProjectListItem = {
  id: number;
  name: string;
  avatar: string | null;
  intro: string | null;
  characterCount: number;
};

export type ProjectDetail = {
  id: number;
  name: string;
  avatar: string | null;
  intro: string | null;
  characters: { id: number; name: string }[];
};

/** 作品列表：按最近更新倒序（新增/编辑/新关联人物自动上浮，见 migration-20261205），keyword 按名称模糊匹配 */
export async function listProjects(keyword = ''): Promise<ProjectListItem[]> {
  let query = supabase
    .from('project')
    .select('id, name, avatar, intro, character_project(crt_id)')
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false });
  if (keyword) query = query.ilike('name', `%${keyword}%`);
  const data = await run(query);
  const rows = data as unknown as Array<{
    id: number;
    name: string;
    avatar: string | null;
    intro: string | null;
    character_project: Array<{ crt_id: number }> | null;
  }>;
  return (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    avatar: row.avatar,
    intro: row.intro,
    characterCount: (row.character_project ?? []).length,
  }));
}

/** 轻管理：新建作品。avatar 为已上传的桶内路径（可选），与管理端 createProject 对齐 */
export async function createProject(
  name: string,
  intro: string | null,
  avatar: string | null,
): Promise<{ id: number; name: string }> {
  const created = await run(
    supabase.from('project').insert({ name, intro, avatar }).select('id, name').single(),
  );
  return created as unknown as { id: number; name: string };
}

/** 按名取或建：同名已存在直接复用（与管理端 ensureProject 一致），不存在才建 */
export async function ensureProject(name: string): Promise<{ id: number; name: string }> {
  const existed = await run(supabase.from('project').select('id, name').eq('name', name).limit(1));
  const rows = existed as unknown as Array<{ id: number; name: string }>;
  if (rows.length) return rows[0];
  const created = await run(
    supabase.from('project').insert({ name }).select('id, name').single(),
  );
  return created as unknown as { id: number; name: string };
}

/** 作品详情：档案卡字段（肖像、名称、简介、关联人物） */
export async function getProject(id: number): Promise<ProjectDetail> {
  const detail = await run(
    supabase.from('project').select('id, name, avatar, intro').eq('id', id).single(),
  );
  const row = detail as unknown as {
    id: number;
    name: string;
    avatar: string | null;
    intro: string | null;
  };

  const relData = await run(
    supabase
      .from('character_project')
      .select('character(id, name)')
      .eq('pid', id)
      .order('id'),
  );
  const relRows = relData as unknown as Array<{ character: { id: number; name: string } }>;
  return {
    ...row,
    characters: (relRows ?? []).map((r) => ({ id: r.character.id, name: r.character.name })),
  };
}

/** 编辑作品：intro/avatar 局部更新（管理端不开放作品改名，保持一致不传 name；旧封面文件由调用方在换新成功后清理） */
export async function updateProject(
  id: number,
  patch: { intro?: string | null; avatar?: string | null },
): Promise<void> {
  await run(supabase.from('project').update(patch).eq('id', id));
}

/** 作品-人物关联同步：先删后插（与管理端 setProjectCharacters 一致） */
export async function setProjectCharacters(pid: number, crtIds: number[]): Promise<void> {
  await run(supabase.from('character_project').delete().eq('pid', pid));
  if (crtIds.length) {
    await run(
      supabase.from('character_project').insert(crtIds.map((crt_id) => ({ crt_id, pid }))),
    );
  }
}
