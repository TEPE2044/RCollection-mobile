import { supabase, run } from '../supabase';

/** 标签自动补全来源：全部标签名（按名排序） */
export async function allTagNames(): Promise<string[]> {
  const data = await run(supabase.from('tag').select('name').order('name'));
  return ((data as unknown as Array<{ name: string }> | null) ?? []).map((t) => t.name);
}

/** 按名取或建：唯一冲突时回读（与管理端 ensureTag 一致） */
export async function ensureTag(name: string): Promise<{ id: number; name: string }> {
  const existed = await run(supabase.from('tag').select('id, name').eq('name', name).maybeSingle());
  if (existed) return existed as unknown as { id: number; name: string };
  const created = await run(supabase.from('tag').insert({ name }).select('id, name').single());
  if (created) return created as unknown as { id: number; name: string };
  const reread = await run(supabase.from('tag').select('id, name').eq('name', name).single());
  return reread as unknown as { id: number; name: string };
}
