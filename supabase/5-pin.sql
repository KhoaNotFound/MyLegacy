-- =====================================================================
-- NOTE FOUND · BƯỚC 5: ghim bài (mỗi lúc chỉ 1 bài được ghim)
-- Đã chạy ngày 2026-12-23 (Claude chạy qua Supabase). Ghi lại ở đây để biết cơ sở dữ liệu
-- được dựng thế nào.
--
--  - Cột `pinned`: true nếu bài đang được ghim (nằm trên cùng trang).
--  - Chỉ mục "posts_one_pinned" chỉ tính các dòng có pinned = true và không cho trùng,
--    nên cơ sở dữ liệu từ chối nếu có bài thứ hai được ghim.
--    Nguồn: PostgreSQL Docs "Partial Indexes", ví dụ 11.3.
--  - Hàm pin_post: bỏ ghim bài cũ + ghim bài mới trong MỘT lần gọi (một transaction),
--    nên không bao giờ kẹt ở giữa chừng. "security invoker": hàm chạy với quyền của người gọi,
--    nên các luật RLS ở 1-schema.sql vẫn áp dụng (chỉ chủ trang sửa được bài).
--    Nguồn: Supabase Docs "Database Functions".
-- =====================================================================

alter table public.posts add column pinned boolean not null default false;

create unique index posts_one_pinned on public.posts (pinned) where pinned;

-- pin_post('2026-12-20-ab12'): ghim bài đó (bài đang ghim, nếu có, tự bỏ ghim)
-- pin_post(null): bỏ ghim, không bài nào được ghim
-- Trả về false nếu không phải chủ trang, hoặc không có bài mang mã đó.
create or replace function public.pin_post(post_id text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_owner()) then
    return false;
  end if;

  if post_id is null then
    update public.posts set pinned = false where pinned;
    return true;
  end if;

  if not exists (select 1 from public.posts where id = post_id) then
    return false;
  end if;

  update public.posts set pinned = false where pinned and id <> post_id;   -- bỏ ghim bài cũ trước
  update public.posts set pinned = true where id = post_id;
  return true;
end;
$$;

-- Khách không gọi được hàm này; chỉ người đã đăng nhập (và RLS còn chặn thêm một lớp nữa)
revoke all on function public.pin_post(text) from public, anon;
grant execute on function public.pin_post(text) to authenticated;
