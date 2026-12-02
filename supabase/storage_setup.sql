-- ============================================================================
-- AST'LABRASA DO GRILL — SUPABASE STORAGE PARA UPLOAD DE FOTOS DO CARDÁPIO
-- Execute este script no SQL Editor do Supabase para guardar as fotos enviadas
-- pelo painel administrativo diretamente no CDN do Supabase Storage.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Leitura pública das fotos do menu" on storage.objects;
drop policy if exists "Admin envia fotos do menu" on storage.objects;
drop policy if exists "Admin atualiza fotos do menu" on storage.objects;
drop policy if exists "Admin apaga fotos do menu" on storage.objects;

create policy "Leitura pública das fotos do menu"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'menu-images');

create policy "Admin envia fotos do menu"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'menu-images');

create policy "Admin atualiza fotos do menu"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'menu-images')
  with check (bucket_id = 'menu-images');

create policy "Admin apaga fotos do menu"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'menu-images');
