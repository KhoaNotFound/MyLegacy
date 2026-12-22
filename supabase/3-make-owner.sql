-- =====================================================================
-- NOTE FOUND · BƯỚC 3: đánh dấu tài khoản GitHub của Khoa là chủ trang
-- Chạy SAU KHI Khoa đã đăng nhập bằng GitHub trên trang ít nhất một lần
-- (lần đăng nhập đầu tiên tạo ra tài khoản trong Supabase).
--
-- Dò theo mã số tài khoản GitHub (không đổi được), không theo tên hiển thị
-- (tên hiển thị người dùng tự sửa được, nên không an toàn để làm khoá).
-- 171642126 là mã số của tài khoản GitHub "KhoaNotFound".
-- =====================================================================

insert into public.owners (user_id)
select u.id
from auth.users u
join auth.identities i on i.user_id = u.id
where i.provider = 'github'
  and i.provider_id = '171642126'
on conflict do nothing;

-- Kiểm tra: phải ra đúng 1 dòng
select o.user_id, u.email, u.created_at
from public.owners o
join auth.users u on u.id = o.user_id;
