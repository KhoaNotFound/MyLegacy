/*
 * KHO BÀI VIẾT (store.js)
 *
 * Mọi bài viết nằm trong MỘT file của repo: prototype/content/posts.json
 *
 *  - Khách xem trang: tải file đó từ GitHub Pages (file tĩnh, ai cũng tải được).
 *  - Khoa (đã đăng nhập bằng token): đọc và ghi file đó qua GitHub API.
 *    Mỗi lần đăng / sửa / xoá bài = một commit vào repo, nên lịch sử bài nằm trong git.
 *    GitHub Pages tự build lại khoảng 1 phút sau đó, rồi khách mới thấy thay đổi.
 *
 * Token: một chuỗi bí mật do GitHub cấp (fine-grained personal access token), chỉ có quyền
 * "Contents: Read and write" trên riêng repo MyLegacy. Token chỉ nằm trong trình duyệt của
 * Khoa (localStorage) và chỉ được gửi tới api.github.com. Không có token thì GitHub từ chối
 * mọi lần ghi, dù ai đó tự mò ra công cụ viết.
 *
 * Nguồn: GitHub Docs, "REST API endpoints for repository contents" (đọc / ghi file)
 * và "Managing your personal access tokens".
 */
const NoteStore = (() => {
  // ---- Các thông số ----
  const OWNER = 'KhoaNotFound';
  const REPO = 'MyLegacy';
  const BRANCH = 'main';
  const PATH = 'prototype/content/posts.json';   // đường dẫn trong repo
  const STATIC_URL = 'content/posts.json';       // cùng file đó trên GitHub Pages
  const TOKEN_KEY = 'notefound:token';
  // Tên ghi trên commit: dùng địa chỉ noreply của GitHub để không lộ email thật
  const AUTHOR = { name: 'KhoaNotFound', email: '171642126+KhoaNotFound@users.noreply.github.com' };
  const API = `https://api.github.com/repos/${OWNER}/${REPO}`;

  /*
   * Lỗi có phân loại, để trang báo đúng cho Khoa:
   *   network   không gọi được GitHub (mất mạng)
   *   auth      token sai hoặc hết hạn (đã tự đăng xuất)
   *   forbidden token đúng nhưng không có quyền ghi
   *   missing   bài không còn (đã xoá ở máy khác)
   *   other     lỗi khác (kèm mã lỗi của GitHub)
   */
  class StoreError extends Error {
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  }

  // ---- Token (trình duyệt có thể chặn localStorage: coi như chưa đăng nhập) ----
  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  }
  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch { /* bỏ qua */ }
  }
  const isOwner = () => Boolean(getToken());
  const logout = () => setToken('');

  // ---- Đổi chữ (có dấu tiếng Việt) ↔ base64, dạng mà GitHub API dùng cho nội dung file ----
  function toBase64(text) {
    const bytes = new TextEncoder().encode(text);           // chữ → các byte UTF-8
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }
  function fromBase64(b64) {
    const binary = atob(b64.replace(/\s/g, ''));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);                 // các byte UTF-8 → chữ
  }

  // Gọi GitHub API kèm token. Token sai / hết hạn (401) thì tự đăng xuất.
  async function api(path, options = {}, token = getToken()) {
    let res;
    try {
      res = await fetch(API + path, {
        ...options,
        cache: 'no-store',                                  // luôn lấy bản mới nhất
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          Authorization: `Bearer ${token}`,
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        },
      });
    } catch {
      throw new StoreError('network', 'network');
    }
    if (res.status === 401) {
      if (token === getToken()) logout();
      throw new StoreError('auth', 'auth');
    }
    if (res.status === 403) throw new StoreError('forbidden', 'forbidden');
    return res;
  }

  const clean = data => ({ posts: Array.isArray(data && data.posts) ? data.posts : [] });

  // Đọc file bài viết qua API: được nội dung + sha (mã phiên bản của file, cần khi ghi)
  async function readRemote() {
    const res = await api(`/contents/${PATH}?ref=${BRANCH}`);
    if (!res.ok) throw new StoreError('other', String(res.status));
    const file = await res.json();
    return { data: clean(JSON.parse(fromBase64(file.content))), sha: file.sha };
  }

  /*
   * Ghi một thay đổi: đọc bản mới nhất → áp thay đổi → ghi lên kèm sha vừa đọc.
   * Nếu file vừa bị sửa ở máy khác (sha cũ, GitHub trả 409), đọc lại và thử thêm một lần.
   * `change(data)` sửa trực tiếp data.posts và trả về lời ghi chú cho commit.
   * Trả về danh sách bài sau khi ghi.
   */
  async function commit(change) {
    for (let attempt = 1; ; attempt++) {
      const { data, sha } = await readRemote();
      const message = change(data);
      const res = await api(`/contents/${PATH}`, {
        method: 'PUT',
        body: JSON.stringify({
          message,
          content: toBase64(JSON.stringify(data, null, 2) + '\n'),
          sha,
          branch: BRANCH,
          author: AUTHOR,
          committer: AUTHOR,
        }),
      });
      if (res.ok) return data.posts;
      if (res.status === 409 && attempt < 2) continue;
      throw new StoreError('other', String(res.status));
    }
  }

  // Giờ địa phương kèm múi giờ, ví dụ "2026-12-22T21:05:00+07:00"
  function localISO(d = new Date()) {
    const pad = n => String(Math.abs(n)).padStart(2, '0');
    const off = -d.getTimezoneOffset();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
      `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
      `${off >= 0 ? '+' : '-'}${pad(Math.trunc(off / 60))}:${pad(off % 60)}`;
  }

  // ---- Những gì trang dùng ----
  return {
    StoreError,
    isOwner,
    logout,

    // Kiểm tra token rồi mới lưu: token phải đọc được repo và chủ token có quyền ghi.
    async login(token) {
      token = token.trim();
      if (!token) throw new StoreError('auth', 'auth');
      const res = await api('', {}, token);
      if (!res.ok) throw new StoreError('other', String(res.status));
      const repo = await res.json();
      if (!(repo.permissions && repo.permissions.push)) throw new StoreError('forbidden', 'forbidden');
      setToken(token);
    },

    // Danh sách bài, mới nhất ở trên. Khoa đọc qua API (bản mới nhất, kể cả khi
    // GitHub Pages chưa build xong); đọc API lỗi thì dùng file tĩnh như khách.
    async loadPosts() {
      if (isOwner()) {
        try { return (await readRemote()).data.posts; }
        catch (err) { if (err.kind === 'auth') { /* đã đăng xuất: đọc như khách */ } }
      }
      let res;
      try { res = await fetch(STATIC_URL, { cache: 'no-cache' }); }   // no-cache: hỏi lại bản mới
      catch { throw new StoreError('network', 'network'); }
      if (!res.ok) throw new StoreError('other', String(res.status));
      return clean(await res.json()).posts;
    },

    // Đăng bài mới; trả về { id, posts }
    async publish({ title, body }) {
      const date = localISO();
      const id = `${date.slice(0, 10)}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
      const posts = await commit(data => {
        data.posts.unshift({ id, date, updated: null, title, body });
        return `Đăng bài: ${title}`;
      });
      return { id, posts };
    },

    // Sửa bài (giữ nguyên id, nên link cũ vẫn dùng được); trả về danh sách bài
    update(id, { title, body }) {
      return commit(data => {
        const post = data.posts.find(p => p.id === id);
        if (!post) throw new StoreError('missing', 'missing');
        Object.assign(post, { title, body, updated: localISO() });
        return `Sửa bài: ${title}`;
      });
    },

    // Xoá bài; trả về danh sách bài
    remove(id) {
      return commit(data => {
        const post = data.posts.find(p => p.id === id);
        if (!post) throw new StoreError('missing', 'missing');
        data.posts = data.posts.filter(p => p !== post);
        return `Xoá bài: ${post.title}`;
      });
    },
  };
})();
