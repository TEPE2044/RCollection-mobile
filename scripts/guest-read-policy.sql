-- 游客浏览：为 anon 角色开放只读策略（幂等脚本，可重复执行）
-- 前置说明：RLS 本就启用，此前策略只放行 authenticated；本脚本仅为 anon 增加 select，
--           所有写操作（insert/update/delete）依旧只允许登录用户。
-- 执行方式：Supabase 控制台 → SQL Editor → 粘贴执行。
-- 同步要求：需并入 Web 端 Supabase 全量重建脚本，避免重建后游客浏览失效。

-- ============ 业务表：anon 只读 ============
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'goods' and policy_name = 'guest select goods') then
    create policy "guest select goods" on goods for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'character' and policy_name = 'guest select character') then
    create policy "guest select character" on character for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'project' and policy_name = 'guest select project') then
    create policy "guest select project" on project for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'tag' and policy_name = 'guest select tag') then
    create policy "guest select tag" on tag for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'goods_pic' and policy_name = 'guest select goods_pic') then
    create policy "guest select goods_pic" on goods_pic for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'goods_tag' and policy_name = 'guest select goods_tag') then
    create policy "guest select goods_tag" on goods_tag for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'goods_character' and policy_name = 'guest select goods_character') then
    create policy "guest select goods_character" on goods_character for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'character_project' and policy_name = 'guest select character_project') then
    create policy "guest select character_project" on character_project for select to anon using (true);
  end if;
end $$;

-- ============ 存储桶：pics 私有桶允许 anon 建签名 URL ============
-- createSignedUrls 走 storage.objects 的 select 权限；游客看到的仍是一次性签名地址，不暴露桶内容
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policy_name = 'guest read pics') then
    create policy "guest read pics" on storage.objects for select to anon using (bucket_id = 'pics');
  end if;
end $$;
