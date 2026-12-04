import { supabase, run } from '../supabase';
import { signedUrls } from './storage';

/** mascot_pic 行契约（星遥的更衣室，移动端只读） */
export interface MascotPic {
  id: number;
  path: string;
  title: string | null;
  pic_date: string | null;
  series: string | null;
  created_at: string;
  updated_at: string;
}

/** 合集分组：name 为 null 表示未分组 */
export interface MascotSeriesGroup {
  name: string | null;
  pics: MascotPicView[];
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
      .select('id, path, title, pic_date, series, created_at, updated_at')
      .order('created_at', { ascending: false }),
  )) as unknown as MascotPic[];
  if (!rows.length) return [];
  const urlMap = await signedUrls(rows.map((r) => r.path));
  return rows.map((r) => ({ ...r, url: urlMap[r.path] ?? null }));
}

/**
 * 合集分组（与管理端口径一致）：有系列的按组内最早上传时间排前，组内按 created_at
 * 升序（第一张自动为封面）；未分组殿后，保持传入的最新在前顺序。
 */
export function groupMascotBySeries(rows: MascotPicView[]): MascotSeriesGroup[] {
  const named = new Map<string, MascotPicView[]>();
  const loose: MascotPicView[] = [];
  for (const r of rows) {
    if (r.series) {
      const arr = named.get(r.series) ?? [];
      arr.push(r);
      named.set(r.series, arr);
    } else {
      loose.push(r);
    }
  }
  const earliest = (rs: MascotPicView[]) =>
    Math.min(...rs.map((r) => Date.parse(r.created_at)));
  const byCreatedAsc = (a: MascotPicView, b: MascotPicView) =>
    Date.parse(a.created_at) - Date.parse(b.created_at);
  const seriesGroups = [...named.entries()]
    .sort((a, b) => earliest(a[1]) - earliest(b[1]))
    .map(([name, rs]) => ({ name, pics: [...rs].sort(byCreatedAsc) }));
  return [...seriesGroups, ...(loose.length ? [{ name: null, pics: loose }] : [])];
}
