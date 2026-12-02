import { supabase, run } from '../supabase';
import { signedUrls } from './storage';

/** mascot_pic 行契约（星遥的更衣室，移动端只读） */
export interface MascotPic {
  id: number;
  path: string;
  title: string | null;
  pic_date: string | null;
  created_at: string;
  updated_at: string;
}

/** 画廊视图：行数据 + 私有桶签名 URL（1 小时，进页/下拉刷新时签发） */
export interface MascotPicView extends MascotPic {
  url: string | null;
}

/** 更衣室列表：created_at 倒序 + 批量签名。移动端只读，不做孤儿文件自愈（管理端职责） */
export async function fetchMascotGallery(): Promise<MascotPicView[]> {
  const rows = (await run(
    supabase
      .from('mascot_pic')
      .select('id, path, title, pic_date, created_at, updated_at')
      .order('created_at', { ascending: false }),
  )) as unknown as MascotPic[];
  if (!rows.length) return [];
  const urlMap = await signedUrls(rows.map((r) => r.path));
  return rows.map((r) => ({ ...r, url: urlMap[r.path] ?? null }));
}
