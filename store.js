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
 * ẢNH: mỗi bài có tối đa 1 ảnh, hiện ở cuối bài.
 *  - Trước khi tải lên, ảnh được thu nhỏ ngay trong trình duyệt (rộng tối đa IMAGE_MAX_W)
 *    và lưu lại thành webp (Safari không lưu được webp thì thành jpg). Vẽ lại ảnh như vậy
 *    cũng xoá các thông tin ẩn trong ảnh chụp, kể cả vị trí GPS.
 *  - File nằm trong kho "post-images", thư mục mang mã bài: post-images/<mã-bài>/<tên>.webp
 *    Bảng posts chỉ ghi tên file và kích thước (cột image).
 *  - Kho ảnh không công khai: mỗi lần tải bài, trang xin Supabase "link xem có hạn".
 *    Luật trong kho chỉ cho xem ảnh của bài công khai (Khoa thì xem được tất cả).
 *
 * GHIM BÀI: mỗi lúc tối đa 1 bài được ghim (cột pinned), bài đó nằm trên cùng danh sách.
 *
 * Thư viện supabase-js được nạp trong index.html (thẻ <script> ngay trước file này).
 * Nguồn: Supabase Docs "Row Level Security", "Login with GitHub",
 * "JavaScript Client Library" (select / insert / update / delete, signInWithOAuth),
 * "Storage: upload, createSignedUrls, list, remove"; MDN "HTMLCanvasElement.toBlob()".
 */
const NoteStore = (() => {
  // ---- Các thông số ----
  const SUPABASE_URL = 'https://ramtdtuyveiqpiftttcz.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_wtkB0CxnF1nTSJlGTju6zA_RZl9Td3U';   // khoá công khai
  const OWNER_HINT_KEY = 'notefound:owner';   // nhớ "máy này đang là Khoa" để hiện công cụ ngay
  const JUST_LOGGED_IN = 'notefound:login';   // đánh dấu vừa bấm "Log in with GitHub"
  const OFFSET = '+07:00';                    // ngày giờ của bài hiển thị theo giờ Việt Nam
  const BUCKET = 'post-images';               // kho ảnh trên Supabase
  const IMAGE_MAX_W = 1300;                   // rộng tối đa của file ảnh (gấp đôi cột chữ, để nét)
  const IMAGE_QUALITY = 0.82;                 // chất lượng khi lưu webp / jpg (0–1)
  const GIF_MAX_BYTES = 2 * 1024 * 1024;      // GIF giữ nguyên (để còn chuyển động), tối đa 2 MB
  const LINK_SECONDS = 6 * 60 * 60;           // link xem ảnh dùng được 6 giờ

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
   *   image-type  trình duyệt không đọc được ảnh này (ví dụ HEIC trên máy tính)
   *   image-big   ảnh quá lớn (GIF quá 2 MB)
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
    if (code === '42501' || /row-level security|unauthorized/i.test(message)) {
      return new StoreError('forbidden', message);                            // RLS từ chối
    }
    if (/maximum allowed size|too large/i.test(message)) return new StoreError('image-big', message);
    if (/mime type/i.test(message)) return new StoreError('image-type', message);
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
    image: row.image,             // { name, w, h } hoặc null; loadPosts thêm url (link xem)
    pinned: row.pinned === true,  // bài đang được ghim (nằm trên cùng)
  });

  // n ký tự ngẫu nhiên a–z, 0–9
  function randomText(n) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(n)), x => chars[x % chars.length]).join('');
  }
  // Mã bài mới: ngày viết + 4 ký tự ngẫu nhiên, ví dụ "2026-12-22-k3x9"
  const newId = () => `${toLocalISO(new Date()).slice(0, 10)}-${randomText(4)}`;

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

  // ================= Ảnh =================

  // Đọc ảnh trong máy thành hình vẽ được. Lỗi (định dạng lạ) → 'image-type'.
  async function decode(file) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });   // xoay đúng chiều
    } catch {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
      } catch {
        throw new StoreError('image-type', 'image-type');
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }

  // Thu nhỏ từng nửa một cho tới gần cỡ cần, rồi bước cuối về đúng cỡ: ảnh mịn hơn thu một lần.
  function shrink(source, sw, sh, w, h) {
    let canvas = null, cw = sw, ch = sh;
    while (cw / 2 >= w) {
      const half = document.createElement('canvas');
      half.width = Math.round(cw / 2);
      half.height = Math.round(ch / 2);
      const hctx = half.getContext('2d');
      hctx.imageSmoothingQuality = 'high';
      hctx.drawImage(canvas || source, 0, 0, half.width, half.height);
      canvas = half; cw = half.width; ch = half.height;
    }
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';                       // phần trong suốt (PNG) thành trắng như tờ giấy
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas || source, 0, 0, w, h);
    return out;
  }

  const toBlob = (canvas, type) =>
    new Promise(resolve => canvas.toBlob(resolve, type, IMAGE_QUALITY));

  /*
   * Chuẩn bị một ảnh Khoa vừa chọn: thu nhỏ và đổi định dạng (chưa tải lên đâu cả).
   * Trả về { blob, w, h, ext, preview } — preview là link tạm để xem trước trong trang.
   */
  async function prepareImage(file) {
    if (!file || !/^image\//.test(file.type || 'image/')) throw new StoreError('image-type', 'image-type');
    const picture = await decode(file);
    const sw = picture.naturalWidth || picture.width, sh = picture.naturalHeight || picture.height;
    if (!sw || !sh) throw new StoreError('image-type', 'image-type');

    let blob, w = sw, h = sh, ext;
    if (file.type === 'image/gif') {
      // GIF: giữ nguyên file để không mất chuyển động; trang tự co lại cho vừa cột chữ
      if (file.size > GIF_MAX_BYTES) throw new StoreError('image-big', 'image-big');
      blob = file;
      ext = 'gif';
    } else {
      const scale = Math.min(1, IMAGE_MAX_W / sw);
      w = Math.max(1, Math.round(sw * scale));
      h = Math.max(1, Math.round(sh * scale));
      const canvas = shrink(picture, sw, sh, w, h);
      blob = await toBlob(canvas, 'image/webp');
      ext = 'webp';
      if (!blob || blob.type !== 'image/webp') {              // Safari: không lưu được webp
        blob = await toBlob(canvas, 'image/jpeg');
        ext = 'jpg';
      }
      if (!blob) throw new StoreError('image-type', 'image-type');
    }
    if (picture.close) picture.close();
    if (w > 4000 || h > 10000) throw new StoreError('image-big', 'image-big');
    return { blob, w, h, ext, preview: URL.createObjectURL(blob) };
  }

  const imagePath = (postId, name) => `${postId}/${name}`;
  const isNewImage = image => Boolean(image && image.blob);

  // Tải một ảnh đã chuẩn bị lên thư mục của bài. Trả về { name, w, h } để ghi vào bảng.
  async function uploadImage(postId, image) {
    const name = `${randomText(8)}.${image.ext}`;
    await run(db.storage.from(BUCKET).upload(imagePath(postId, name), image.blob, {
      contentType: image.blob.type,
      cacheControl: '31536000',             // tên file không bao giờ dùng lại: trình duyệt giữ lâu được
      upsert: false,
    }));
    return { name, w: image.w, h: image.h };
  }

  // Xoá mọi file trong thư mục của bài, trừ file `keep` (nếu có). Dọn luôn ảnh thừa từ lần
  // trước bị lỗi giữa chừng. Lỗi khi dọn thì bỏ qua: bài đã lưu xong, lần lưu sau dọn tiếp.
  async function cleanImages(postId, keep = null) {
    try {
      const { data: files } = await db.storage.from(BUCKET).list(postId, { limit: 100 });
      const extra = (files || []).filter(f => f.name !== keep).map(f => imagePath(postId, f.name));
      if (extra.length) await db.storage.from(BUCKET).remove(extra);
    } catch { /* bỏ qua */ }
  }

  // Xin link xem cho ảnh của các bài, trong một lần gọi. Không xin được thì url = null: bài hiện
  // không ảnh, nhưng vẫn nhớ ảnh (sửa bài lúc đó không làm mất ảnh).
  async function addImageLinks(posts) {
    const withImage = posts.filter(p => p.image);
    if (!withImage.length) return posts;
    try {
      const paths = withImage.map(p => imagePath(p.id, p.image.name));
      const { data } = await db.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS);
      const links = new Map((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
      for (const p of withImage) {
        const url = links.get(imagePath(p.id, p.image.name));
        p.image = { ...p.image, url: url || null };
      }
    } catch {
      for (const p of withImage) p.image = { ...p.image, url: null };
    }
    return posts;
  }

  // ---- Những gì trang dùng ----
  // Phiên đăng nhập hỏng (server từ chối thẻ): đăng xuất ở máy này rồi đọc lại như khách,
  // để trang không bị trống.
  async function loadPosts() {
    const query = () => run(db.from('posts')
      .select('id, title, body, visibility, image, pinned, created_at, updated_at')
      .order('pinned', { ascending: false })              // bài ghim lên đầu,
      .order('created_at', { ascending: false }));        // rồi tới bài mới nhất
    let rows;
    try {
      rows = await query();
    } catch (err) {
      if (err.kind !== 'auth') throw err;
      try { await db.auth.signOut({ scope: 'local' }); } catch { /* bỏ qua */ }
      rows = await query();
    }
    return addImageLinks(rows.map(toPost));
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

    // Thu nhỏ ảnh vừa chọn, chưa tải lên (xem prepareImage ở trên)
    prepareImage,

    /*
     * Đăng bài mới; trả về { id, posts }.
     * image: null (không ảnh) hoặc ảnh từ prepareImage. Ảnh được tải lên trước, rồi mới ghi bài;
     * ghi bài lỗi thì xoá ảnh vừa tải, để kho không có ảnh thừa.
     */
    async publish({ title, body, image = null }) {
      await requireSession();
      for (let attempt = 1; ; attempt++) {
        const id = newId();
        let meta = null;
        try {
          if (isNewImage(image)) meta = await uploadImage(id, image);
          await run(db.from('posts').insert({ id, title, body, image: meta }));
          return { id, posts: await loadPosts() };
        } catch (err) {
          if (meta) await cleanImages(id);
          // Trùng mã bài (rất hiếm): thử lại một lần với mã khác
          if (attempt < 2 && /duplicate key/i.test(err.message)) continue;
          throw err;
        }
      }
    },

    /*
     * Sửa bài (giữ nguyên id, nên link cũ vẫn dùng được); trả về danh sách bài.
     * image: ảnh đang có của bài (giữ nguyên), null (bỏ ảnh), hoặc ảnh mới từ prepareImage
     * (thay ảnh). Ghi bài xong mới xoá file ảnh cũ.
     */
    async update(id, { title, body, image = null }) {
      await requireSession();
      let meta = image && !isNewImage(image) ? { name: image.name, w: image.w, h: image.h } : null;
      let uploaded = false;
      try {
        if (isNewImage(image)) { meta = await uploadImage(id, image); uploaded = true; }
        const rows = await run(db.from('posts')
          .update({ title, body, image: meta, updated_at: new Date().toISOString() })
          .eq('id', id)
          .select('id'));
        if (!rows.length) throw nothingChanged();
      } catch (err) {
        if (uploaded) {                                 // bỏ ảnh mới vừa tải lên
          try { await db.storage.from(BUCKET).remove([imagePath(id, meta.name)]); } catch { /* bỏ qua */ }
        }
        throw err;
      }
      await cleanImages(id, meta && meta.name);
      return loadPosts();
    },

    /*
     * Ghim một bài (bài đang ghim, nếu có, tự bỏ ghim); trả về danh sách bài.
     * Gọi hàm pin_post trong cơ sở dữ liệu (supabase/5-pin.sql): bỏ ghim cũ và ghim mới
     * diễn ra trong một lần, nên không bao giờ có 2 bài cùng được ghim.
     */
    async pin(id) {
      await requireSession();
      const ok = await run(db.rpc('pin_post', { post_id: id }));
      if (ok !== true) throw nothingChanged();
      return loadPosts();
    },

    // Bỏ ghim: không bài nào được ghim nữa; trả về danh sách bài
    async unpin() {
      await requireSession();
      const ok = await run(db.rpc('pin_post', { post_id: null }));
      if (ok !== true) throw nothingChanged();
      return loadPosts();
    },

    // Xoá bài (và ảnh của bài); trả về danh sách bài
    async remove(id) {
      await requireSession();
      const rows = await run(db.from('posts').delete().eq('id', id).select('id'));
      if (!rows.length) throw nothingChanged();
      await cleanImages(id);
      return loadPosts();
    },
  };
})();
