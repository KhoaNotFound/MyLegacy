-- =====================================================================
-- NOTE FOUND · BƯỚC 1: tạo bảng bài viết, luật bảo vệ (RLS) và kho ảnh
-- Chạy MỘT LẦN trong Supabase: SQL Editor → New query → dán cả file → Run.
--
-- Ý tưởng bảo vệ:
--   - Khách (chưa đăng nhập) chỉ ĐỌC được bài công khai và ảnh của bài công khai.
--   - Chỉ tài khoản nằm trong bảng `owners` (tài khoản của Khoa) được đọc bài riêng
--     tư, và được thêm / sửa / xoá bài, ảnh.
--   - Bảng `owners` không mở cho ai qua API: chỉ thêm được bằng SQL ở đây
--     (file 3-make-owner.sql).
-- Nguồn: Supabase Docs "Row Level Security", "Storage access control".
-- =====================================================================

-- ---------- Bảng bài viết ----------
create table public.posts (
  id          text primary key
              check (id ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9]{4}$'),   -- ví dụ 2026-12-22-k3x9
  title       text not null check (char_length(title) between 1 and 300),
  body        text not null default '' check (char_length(body) <= 200000),
  visibility  text not null default 'public' check (visibility in ('public', 'private')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);
create index posts_created_at_idx on public.posts (created_at desc);

-- ---------- Ai là chủ trang ----------
create table public.owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- true nếu người đang gọi là chủ trang. "security definer": hàm được đọc bảng owners
-- dù người gọi không có quyền đọc bảng đó.
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.owners where user_id = (select auth.uid()));
$$;

-- ---------- Quyền cơ bản: chỉ mở đúng những gì cần ----------
alter table public.posts  enable row level security;
alter table public.owners enable row level security;   -- không có policy nào = không ai đọc/ghi qua API

revoke all on public.posts  from anon, authenticated;
revoke all on public.owners from anon, authenticated;
grant select                 on public.posts to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;
grant execute on function public.is_owner() to anon, authenticated;

-- ---------- Luật cho bài viết ----------
create policy "doc bai cong khai, chu trang doc tat ca"
  on public.posts for select to anon, authenticated
  using (visibility = 'public' or (select public.is_owner()));

create policy "chu trang them bai"
  on public.posts for insert to authenticated
  with check ((select public.is_owner()));

create policy "chu trang sua bai"
  on public.posts for update to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

create policy "chu trang xoa bai"
  on public.posts for delete to authenticated
  using ((select public.is_owner()));

-- ---------- Kho ảnh ----------
-- Kho KHÔNG công khai: ảnh được phát qua link có chữ ký (hết hạn sau một lúc).
-- Ảnh nằm trong thư mục mang id bài: post-images/<id-bài>/<tên>.webp
-- Ai được xem ảnh đi theo bài: bài công khai thì ai cũng xem được, bài riêng tư thì
-- chỉ chủ trang. Đổi bài sang riêng tư là ảnh của bài cũng thành riêng tư theo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', false, 5242880,
        array['image/webp', 'image/gif', 'image/png', 'image/jpeg']);

create policy "xem anh cua bai cong khai, chu trang xem tat ca"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'post-images'
    and (
      (storage.foldername(name))[1] in (select id from public.posts where visibility = 'public')
      or (select public.is_owner())
    )
  );

create policy "chu trang tai anh len"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and (select public.is_owner()));

create policy "chu trang sua anh"
  on storage.objects for update to authenticated
  using (bucket_id = 'post-images' and (select public.is_owner()))
  with check (bucket_id = 'post-images' and (select public.is_owner()));

create policy "chu trang xoa anh"
  on storage.objects for delete to authenticated
  using (bucket_id = 'post-images' and (select public.is_owner()));
