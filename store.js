/*
 * KHO BÀI VIẾT (store.js) · dùng Supabase
 *
 * Bài viết nằm trong bảng `posts` của cơ sở dữ liệu Supabase (dự án "note-found").
 *
 *  - Khách xem trang: đọc bài thẳng từ Supabase. Luật bảo vệ trong cơ sở dữ liệu (RLS:
 *    Row Level Security) chỉ trả về bài công khai, và từ chối mọi lần ghi.
 *  - Khoa: đăng nhập bằng tài khoản GitHub (qua Supabase). Tài khoản của Khoa nằm trong
 *    bảng `owners`, nên được đọc cả bài riêng tư và được đăng / sửa / xoá bài.
 *    Thay đổi hiện lên trang NGAY, không phải chờ GitHub Pages build lại.
 *
 * Hai chuỗi SUPABASE_URL và SUPABASE_KEY bên dưới là thông tin CÔNG KHAI (ai mở trang cũng
 * thấy), giống địa chỉ nhà: biết địa chỉ không có nghĩa là vào được nhà. Khoá thật là các
 * luật RLS trong supabase/1-schema.sql, chạy ở phía server.
 *
 * Thư viện supabase-js được nạp trong index.html (thẻ <script> ngay trước file này).
 * Nguồn: Supabase Docs "Row Level Security", "Login with GitHub",
 * "JavaScript Client Library" (select / insert / update / delete, signInWithOAuth).
 */
const NoteStore = (() => {
  // ---- Các thông số ----
  const SUPABASE_URL = 'https://ramtdtuyveiqpiftttcz.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_wtkB0CxnF1nTSJlGTju6zA_RZl9Td3U';   // khoá công khai
  const OWNER_HINT_KEY = 'notefound:owner';   // nhớ "máy này đang là Khoa" để hiện công cụ ngay
  const JUST_LOGGED_IN = 'notefound:login';   // đánh dấu vừa bấm "Log in with GitHub"
  const OFFSET = '+07:00';                    // ngày giờ của bài hiển thị theo giờ Việt Nam

  // Dọn token GitHub của cách đăng nhập cũ (không còn dùng)
  try { localStorage.removeItem('notefound:token'); } catch { /* bỏ qua */ }

  const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      flowType: 'pkce',            // GitHub trả về ?code=…, thư viện đổi nó ra phiên đăng nhập
      persistSession: true,        // nhớ đăng nhập trên máy này (localStorage)
      autoRefreshToken: true,      // tự gia hạn phiên, không phải đăng nhập lại
      detectSessionInUrl: true,
    },
  });

  /*
   * Lỗi có phân loại, để trang báo đúng cho Khoa:
   *   network   không gọi được Supabase (mất mạng)
   *   auth      chưa đăng nhập / phiên đã hết (đã tự đăng xuất)
   *   forbidden đăng nhập rồi nhưng tài khoản không phải chủ trang
   *   missing   bài không còn (đã xoá ở máy khác)
   *   other     lỗi khác (kèm lời báo của Supabase)
   */
  class StoreError extends Error {
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  }

  // Lỗi của supabase-js → StoreError
  function toStoreError(error) {
    const message = String((error && error.message) || error);
    const code = error && error.code;
    if (/fetch|network|load failed/i.test(message)) return new StoreError('network', message);
    if (code === '42501') return new StoreError('forbidden', message);        // RLS từ chối
    if (code === 'PGRST301' || code === 'PGRST303' || /jwt/i.test(message)) {
      return new StoreError('auth', message);                                 // phiên hỏng / hết hạn
    }
    return new StoreError('other', message);
  }

  // ---- Có phải Khoa không ----
  // Đọc nhanh từ lần kiểm tra trước (để công cụ hiện ngay lúc mở trang),
  // rồi `ready` hỏi lại server cho chắc.
  function readHint() {
    try { return localStorage.getItem(OWNER_HINT_KEY) === '1'; } catch { return false; }
  }
  function setOwnerFlag(on) {
    owner = on;
    try {
      if (on) localStorage.setItem(OWNER_HINT_KEY, '1');
      else localStorage.removeItem(OWNER_HINT_KEY);
    } catch { /* bỏ qua */ }
  }
  let owner = readHint();

  // Hỏi server: người đang đăng nhập có nằm trong bảng `owners` không (hàm is_owner()).
  async function checkOwner() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return false;
    const { data, error } = await db.rpc('is_owner');
    if (error) throw toStoreError(error);
    return data === true;
  }

  function takeFlag(key) {
    try {
      const had = sessionStorage.getItem(key) === '1';
      sessionStorage.removeItem(key);
      return had;
    } catch { return false; }
  }

  /*
   * Kiểm tra lúc mở trang. Trả về { owner, changed, justLoggedIn, notOwner }:
   *   owner         đúng là Khoa
   *   changed       khác với lần nhớ trước (ví dụ phiên đã hết ở máy này)
   *   justLoggedIn  vừa đăng nhập GitHub xong và quay về trang
   *   notOwner      đăng nhập bằng một tài khoản GitHub không phải của Khoa (đã đăng xuất ngay)
   * Mất mạng thì giữ nguyên trạng thái cũ.
   */
  const ready = (async () => {
    const before = owner;
    const justLoggedIn = takeFlag(JUST_LOGGED_IN);
    let notOwner = false;
    try {
      const yes = await checkOwner();
      if (!yes) {
        const { data: { session } } = await db.auth.getSession();
        if (session) {                                      // có đăng nhập nhưng không phải Khoa
          notOwner = true;
          await db.auth.signOut({ scope: 'local' });
        }
      }
      setOwnerFlag(yes);
    } catch { /* mất mạng: giữ nguyên */ }
    return { owner, changed: owner !== before, justLoggedIn, notOwner };
  })();

  // Phiên đăng nhập bị huỷ (đăng xuất ở tab khác, hết hạn hẳn): bỏ quyền ngay
  db.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') setOwnerFlag(false);
  });

  // ---- Ngày giờ ----
  // "2026-11-29T17:00:00+00:00" (server lưu theo UTC) → "2026-11-30T00:00:00+07:00"
  function toLocalISO(value) {
    const d = new Date(value);
    const shifted = new Date(d.getTime() + 7 * 60 * 60 * 1000);
    return shifted.toISOString().slice(0, 19) + OFFSET;
  }

  // Một dòng của bảng posts → dạng bài mà trang dùng
  const toPost = row => ({
    id: row.id,
    date: toLocalISO(row.created_at),
    updated: row.updated_at ? toLocalISO(row.updated_at) : null,
    title: row.title,
    body: row.body,
    visibility: row.visibility,
  });

  // Mã bài mới: ngày viết + 4 ký tự ngẫu nhiên, ví dụ "2026-12-22-k3x9"
  function newId() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const random = Array.from(crypto.getRandomValues(new Uint8Array(4)),
      n => chars[n % chars.length]).join('');
    return `${toLocalISO(new Date()).slice(0, 10)}-${random}`;
  }

  // Trước khi ghi: phải đang đăng nhập (chưa thì báo 'auth' và bỏ quyền)
  async function requireSession() {
    let session;
    try { ({ data: { session } } = await db.auth.getSession()); }
    catch (err) { throw toStoreError(err); }
    if (!session) {
      setOwnerFlag(false);
      throw new StoreError('auth', 'auth');
    }
  }

  // Chạy một lệnh của supabase-js, đổi lỗi ra StoreError
  async function run(query) {
    let result;
    try { result = await query; }
    catch (err) { throw toStoreError(err); }
    if (result.error) {
      const err = toStoreError(result.error);
      if (err.kind === 'auth') setOwnerFlag(false);
      throw err;
    }
    return result.data;
  }

  // ---- Những gì trang dùng ----
  async function loadPosts() {
    const rows = await run(db.from('posts')
      .select('id, title, body, visibility, created_at, updated_at')
      .order('created_at', { ascending: false }));
    return rows.map(toPost);
  }

  // Sửa / xoá không trúng dòng nào: bài đã mất (nếu là Khoa) hoặc không có quyền
  function nothingChanged() {
    return owner ? new StoreError('missing', 'missing') : new StoreError('forbidden', 'forbidden');
  }

  return {
    StoreError,
    ready,
    isOwner: () => owner,

    // Chuyển sang trang đăng nhập của GitHub; xong GitHub đưa về lại đúng trang này
    async login() {
      try { sessionStorage.setItem(JUST_LOGGED_IN, '1'); } catch { /* bỏ qua */ }
      const { error } = await db.auth.signInWithOAuth({
        provider: 'github',
        options: { redirectTo: location.origin + location.pathname },
      });
      if (error) throw toStoreError(error);
    },

    // Đăng xuất trên máy này
    async logout() {
      setOwnerFlag(false);
      try { await db.auth.signOut({ scope: 'local' }); } catch { /* đã bỏ quyền ở máy này */ }
    },

    // Danh sách bài, mới nhất ở trên (Khoa thấy cả bài riêng tư)
    loadPosts,

    // Đăng bài mới; trả về { id, posts }
    async publish({ title, body }) {
      await requireSession();
      for (let attempt = 1; ; attempt++) {
        const id = newId();
        try {
          await run(db.from('posts').insert({ id, title, body }));
          return { id, posts: await loadPosts() };
        } catch (err) {
          // Trùng mã bài (rất hiếm): thử lại một lần với mã khác
          if (attempt < 2 && /duplicate key/i.test(err.message)) continue;
          throw err;
        }
      }
    },

    // Sửa bài (giữ nguyên id, nên link cũ vẫn dùng được); trả về danh sách bài
    async update(id, { title, body }) {
      await requireSession();
      const rows = await run(db.from('posts')
        .update({ title, body, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id'));
      if (!rows.length) throw nothingChanged();
      return loadPosts();
    },

    // Xoá bài; trả về danh sách bài
    async remove(id) {
      await requireSession();
      const rows = await run(db.from('posts').delete().eq('id', id).select('id'));
      if (!rows.length) throw nothingChanged();
      return loadPosts();
    },
  };
})();
