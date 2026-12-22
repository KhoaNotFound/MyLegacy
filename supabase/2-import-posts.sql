-- =====================================================================
-- NOTE FOUND · BƯỚC 2: chuyển các bài hiện có (từ content/posts.json) sang Supabase
-- Chạy MỘT LẦN, sau bước 1. Sinh tự động từ content/posts.json ngày 2026-12-22.
-- =====================================================================

insert into public.posts (id, title, body, visibility, created_at, updated_at) values
  ('2026-12-22-3ag7', 'test token', '', 'public', '2026-12-22T15:05:28+07:00', null),
  ('2026-11-30-lor3', 'Ut enim ad minima veniam', 'Ut enim ad minima veniam, quis nostrum exercitationem ullam corporis suscipit laboriosam, nisi ut aliquid ex ea commodi consequatur.

Quis autem vel eum iure reprehenderit qui in ea voluptate velit esse quam nihil molestiae consequatur, vel illum qui dolorem eum fugiat quo voluptas nulla pariatur.

At vero eos et accusamus et iusto odio dignissimos ducimus qui blanditiis praesentium voluptatum deleniti atque corrupti quos dolores et quas molestias excepturi sint occaecati cupiditate non provident.

Similique sunt in culpa qui officia deserunt mollitia animi, id est laborum et dolorum fuga. Et harum quidem rerum facilis est et expedita distinctio.', 'public', '2026-11-30T00:00:00+07:00', '2026-12-22T17:54:21+07:00');

-- Kiểm tra: phải ra 2 bài
select id, title, created_at from public.posts order by created_at desc;
