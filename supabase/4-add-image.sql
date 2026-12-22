-- =====================================================================
-- NOTE FOUND · BƯỚC 4: mỗi bài có thể có 1 ảnh (nằm ở cuối bài)
-- Đã chạy ngày 2026-12-22 (Claude chạy qua Supabase). Ghi lại ở đây để biết cơ sở dữ liệu
-- được dựng thế nào.
--
-- Cột `image`: để trống (null) nếu bài không có ảnh; có ảnh thì ghi tên file và kích thước:
--   {"name": "k3m9q1z0.webp", "w": 1300, "h": 975}
-- File ảnh nằm trong kho post-images, ở thư mục mang mã bài: post-images/<mã-bài>/<name>
-- Kích thước được lưu để trang chừa sẵn đúng chỗ cho ảnh, chữ không bị đẩy khi ảnh tải xong.
-- =====================================================================

alter table public.posts add column image jsonb
  constraint posts_image_shape check (
    image is null or (
      jsonb_typeof(image) = 'object'
      and image->>'name' ~ '^[a-z0-9]{8}\.(webp|jpg|gif)$'
      and jsonb_typeof(image->'w') = 'number' and (image->>'w')::numeric between 1 and 4000
      and jsonb_typeof(image->'h') = 'number' and (image->>'h')::numeric between 1 and 10000
    )
  );
