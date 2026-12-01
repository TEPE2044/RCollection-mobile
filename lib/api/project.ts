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
  characterNames: string[];
};

/** 作品列表：按名称排序，带关联人物数（与 Web 端列表口径一致），keyword 按名称模糊匹配 */
export async function listProjects(keyword = ''): Promise<ProjectListItem[]> {
  let query = supabase
    .from('project')
    .select('id, name, avatar, intro, character_project(crt_id)')
    .order('name');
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

/** 轻量作品选项（人物页筛选 chips 用）：仅 id + name，按名称排序 */
export type ProjectOption = { id: number; name: string };

export async function listProjectOptions(): Promise<ProjectOption[]> {
  const data = await run(supabase.from('project').select('id, name').order('name'));
  return (data as unknown as ProjectOption[]) ?? [];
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
      .select('character(name)')
      .eq('pid', id)
      .order('id'),
  );
  const relRows = relData as unknown as Array<{ character: { name: string } }>;
  return {
    ...row,
    characterNames: (relRows ?? []).map((r) => r.character.name),
  };
}
