import { supabase, run } from '../supabase';

const BUCKET = 'pics';

export async function uploadPic(file: Blob, ext: string): Promise<string> {
  const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  await run(supabase.storage.from(BUCKET).upload(path, file));
  return path;
}

/** RN 场景：以二进制上传（配合 base64 解码使用） */
export async function uploadBytes(data: Uint8Array, ext: string): Promise<string> {
  const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  await run(supabase.storage.from(BUCKET).upload(path, data));
  return path;
}

/** 列表/详情图片展示：私有桶签名 URL（1 小时） */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const data = await run(supabase.storage.from(BUCKET).createSignedUrls(paths, 3600));
  const map: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
  }
  return map;
}

export async function removePics(paths: string[]): Promise<void> {
  if (paths.length) await run(supabase.storage.from(BUCKET).remove(paths));
}
