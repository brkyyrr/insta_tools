/* Yorumcu İnceleme: bir gönderiye yorum yapanlardan açık (gizli olmayan) profilleri listeler, seçtiklerini grup grup sekmede açar.
   Kullanım: gönderiyi aç (adres çubuğunda /p/... veya /reel/... görünsün), bu kodu F12 > Console'a yapıştır, panelde Başlat'a bas.
   Yalnız okuma yapar: takip, beğeni, yorum veya mesaj göndermez. Liste sayfa kapanınca silinir, dışarı gönderilmez. */
(() => {
  "use strict";
  const ID = 'cr-panel';
  const OPENED_KEY = 'cr-opened';       // açılan profillerin kimlikleri, yalnız bu tarayıcıda
  const LIMITED_KEY = 'cr-limited';     // Instagram'ın son sınır koyduğu zaman
  const LIMITED_MS = 3 * 60 * 60 * 1000; // sınırdan sonra bu süre dolmadan başlatılırsa uyar
  const OPENED_LIMIT = 5000;            // en fazla kaç profil hatırlansın
  const DEFAULT_COUNT = 100;            // bir turda toplanacak kişi sayısı
  const DEFAULT_GROUP = 5;              // tek tıkla açılacak sekme sayısı
  const MAX_GROUP = 10;
  const PAGE_DELAY_MS = [2500, 4500];   // yorum sayfaları arasında bekleme
  const SCROLL_DELAY_MS = [2500, 4000]; // sayfayı kaydırdıktan sonra yeni yorumları bekleme
  const CHECK_DELAY_MS = [4000, 7000];  // tek tek profil kontrolleri arasında bekleme
  const BREAK_EVERY = 20;               // bu kadar istekten sonra mola
  const BREAK_MS = [30000, 45000];
  const HEADERS = { 'x-ig-app-id': '936619743392459', 'x-requested-with': 'XMLHttpRequest' };

  if (window.__commentReview) window.__commentReview.kapat();
  if (!/(^|\.)instagram\.com$/.test(location.hostname)) { alert('Önce instagram.com sayfasını aç.'); return; }

  const randomBetween = ([min, max]) => Math.floor(min + Math.random() * (max - min + 1));

  /* ---------- hatırlanan profiller ---------- */
  function loadOpened() {
    try { const list = JSON.parse(localStorage.getItem(OPENED_KEY)); return new Set(Array.isArray(list) ? list.map(String) : []); } catch { return new Set(); }
  }
  const opened = loadOpened();
  function saveOpened() {
    try { localStorage.setItem(OPENED_KEY, JSON.stringify([...opened].slice(-OPENED_LIMIT))); } catch { /* depolama kapalıysa yalnız bu oturumda hatırlanır */ }
  }

  function recentlyLimited() {
    try { return Date.now() - Number(localStorage.getItem(LIMITED_KEY)) < LIMITED_MS; } catch { return false; }
  }

  /* ---------- Instagram istekleri ---------- */
  // Adresteki kısa kod, gönderi numarasının 64 tabanındaki yazılışıdır. Gizli hesap gönderilerinde sonda 28 karakterlik ek bulunur.
  function currentMediaId() {
    const match = location.pathname.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})/);
    if (!match) return null;
    const code = match[1].length > 28 ? match[1].slice(0, -28) : match[1];
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let id = 0n;
    for (const ch of code) id = id * 64n + BigInt(alphabet.indexOf(ch));
    return id.toString();
  }

  class StopError extends Error {}   // Instagram sınır koydu: hemen dur
  let abort = null;

  async function getJSON(path) {
    abort = new AbortController();
    const response = await fetch(path, { credentials: 'include', headers: HEADERS, signal: abort.signal });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* aşağıda ele alınır */ }
    const message = String(json?.message || json?.error_type || (json ? '' : text.slice(0, 300)));
    const code = `HTTP ${response.status}${json && message ? ', ' + message.slice(0, 80) : ''}`;
    if (response.status === 429 || /rate.?limit|too many requests|wait a few minutes|birkaç dakika/i.test(message)) {
      throw new StopError(`Instagram hız sınırı koydu, araç durdu. Birkaç saat bekle, sonra dene. (${code})`);
    }
    if (json?.challenge || json?.checkpoint_url || json?.feedback_required || json?.spam || /feedback_required|checkpoint_required|challenge_required/i.test(message)) {
      throw new StopError(`Instagram bir uyarı verdi, araç durdu. Instagram'ı aç, uyarıya bak ve bugün tekrar deneme. (${code})`);
    }
    if (response.status === 401 || response.status === 403 || json?.require_login || /login_required/i.test(message) || (response.redirected && /\/accounts\/login/.test(response.url))) {
      throw new StopError(`Instagram isteği reddetti, araç durdu. Giriş yaptığından emin ol; giriş açıksa birkaç saat bekle. (${code})`);
    }
    if (!response.ok || !json) throw new Error(`Instagram beklenen yanıtı vermedi. (${code})`);
    return json;
  }

  // Sonraki sayfanın imleci. Sıralamaya göre min_id veya max_id gelir. "Devamı var" alanları her zaman doğru olmadığı için
  // imleç varsa denenir; okuma, imleç bitince, tekrarlanınca veya yeni yorum gelmeyince durur.
  const nextCommentPage = (data) => data.next_min_id ? ['min_id', data.next_min_id] : data.next_max_id ? ['max_id', data.next_max_id] : null;
  const nextReplyPage = (data) => data.next_max_child_cursor ? ['max_id', data.next_max_child_cursor] : data.next_min_child_cursor ? ['min_id', data.next_min_child_cursor] : null;
  const cursorQuery = (cursor) => cursor ? `&${cursor[0]}=${encodeURIComponent(cursor[1])}` : '';

  /* ---------- toplama durumu ---------- */
  // people: kullanıcı adı -> { id, username, fullName, avatar, verified, isPrivate (true/false/null), text, selected }
  const newJob = (mediaId) => ({ mediaId, people: new Map(), ownerId: '', ownerName: '', cursor: null, started: false, finished: false, needScroll: false, total: 0, seenComments: new Set(), replyCount: 0, seenCursors: new Set(), replyQueue: [], queuedReplies: new Set() });
  let job = newJob(null);
  let running = false, stopped = false, destroyed = false, wake = null, requestCount = 0;

  // Durdur'a basılınca yarıda kesilebilen, geri sayımlı bekleme
  async function pause(range, label) {
    const until = Date.now() + randomBetween(range);
    while (!stopped && Date.now() < until) {
      setStatus(`${label} ${Math.ceil((until - Date.now()) / 1000)} sn`);
      await new Promise((resolve) => { wake = resolve; setTimeout(resolve, Math.min(1000, Math.max(0, until - Date.now()))); });
    }
    wake = null;
  }
  async function pacedGet(path, delay) {
    if (requestCount > 0) {
      if (requestCount % BREAK_EVERY === 0) await pause(BREAK_MS, 'Mola:'); else await pause(delay, 'Bekleniyor:');
    }
    if (stopped) return null;
    requestCount += 1;
    setStatus('Okunuyor…');
    return getJSON(path);
  }

  function addPerson(user, text) {
    const id = String(user?.pk ?? user?.pk_id ?? user?.id ?? '');   // sayfadan okunan kişilerde boştur, gizlilik kontrolünde dolar
    const username = String(user?.username || '');
    if ((id && !/^\d+$/.test(id)) || !/^[A-Za-z0-9._]{1,30}$/.test(username) || job.people.has(username)) return;
    if ((id && id === job.ownerId) || username === job.ownerName) return;
    job.people.set(username, {
      id, username, fullName: String(user.full_name || ''), avatar: String(user.profile_pic_url || ''), verified: Boolean(user.is_verified),
      isPrivate: id && typeof user.is_private === 'boolean' ? user.is_private : null, text: String(text || ''), selected: !opened.has(id),
    });
  }

  function readComments(comments) {
    for (const comment of comments || []) {
      addPerson(comment.user, comment.text);
      const commentId = String(comment.pk ?? comment.id ?? '');
      if (!job.seenComments.has(commentId)) { job.seenComments.add(commentId); job.replyCount += Number(comment.child_comment_count) || 0; }
      if (Number(comment.child_comment_count) > 0 && /^\d+$/.test(commentId) && !job.queuedReplies.has(commentId)) {
        job.queuedReplies.add(commentId);
        job.replyQueue.push({ commentId, cursor: null });
      }
    }
  }

  async function readReplies(target) {
    while (job.replyQueue.length && !stopped && job.people.size < target) {
      const item = job.replyQueue[0];
      const query = item.cursor ? cursorQuery(item.cursor).slice(1) : 'max_id=';
      const data = await pacedGet(`/api/v1/media/${job.mediaId}/comments/${item.commentId}/child_comments/?${query}`, PAGE_DELAY_MS);
      if (!data) return;
      for (const reply of data.child_comments || []) addPerson(reply.user, reply.text);
      const next = nextReplyPage(data);
      const key = next && item.commentId + next.join('=');
      if (next && data.child_comments?.length && !job.seenCursors.has(key)) { job.seenCursors.add(key); item.cursor = next; } else job.replyQueue.shift();
      render();
    }
  }

  async function collect(target) {
    let emptyPages = 0;
    while (!stopped) {
      if (repliesInput.checked) await readReplies(target);
      if (stopped || job.people.size >= target) return;
      if (job.finished) { if (job.needScroll) await scrollComments(target); return; }
      const data = await pacedGet(`/api/v1/media/${job.mediaId}/comments/?can_support_threading=true&permalink_enabled=false${cursorQuery(job.cursor)}`, PAGE_DELAY_MS);
      if (!data) return;
      if (!Array.isArray(data.comments)) throw new Error('Yorum listesi okunamadı. Yorumlar kapalı olabilir ya da Instagram sayfa yapısını değiştirmiş olabilir.');
      if (!job.started) {
        job.started = true;
        job.ownerId = String(data.caption?.user_id ?? data.caption?.user?.pk ?? '');
        job.ownerName = String(data.caption?.user?.username || '');
      }
      job.total = Number(data.comment_count) || job.total;
      const before = job.seenComments.size;
      readComments(data.comments);
      emptyPages = job.seenComments.size > before ? 0 : emptyPages + 1;
      const next = nextCommentPage(data);
      const key = next && next.join('=');
      if (next && emptyPages < 2 && !job.seenCursors.has(key)) { job.seenCursors.add(key); job.cursor = next; } else {
        job.finished = true;
        // Gönderideki yorum sayısının belirgin altında kaldıysa kalanını sayfayı kaydırarak topla
        job.needScroll = job.seenComments.size + job.replyCount < job.total * 0.8;
      }
      // Sorun aramak için: kişi bilgisi içermez
      console.info('[yorumcu inceleme]', `${job.seenComments.size} yorum okundu, gönderide ${job.total || '?'}`, { imlec: next?.[0] || 'yok', headload: data.has_more_headload_comments, more: data.has_more_comments, bitti: job.finished, kaydir: job.needScroll });
      render();
    }
  }

  /* ---------- yedek yol: sayfayı kaydırma ---------- */
  // Yorumun tarih bağlantısı /p/KOD/c/YORUM/ biçimindedir; yanıtlarda sonuna /r/YANIT/ eklenir.
  const commentLinks = () => [...document.querySelectorAll('a[href*="/c/"]')].filter((a) => /\/(?:p|reel|reels|tv)\/[^/]+\/c\/\d+/.test(a.pathname) && !box.contains(a));
  function readPage() {
    for (const link of commentLinks()) {
      if (!repliesInput.checked && /\/r\/\d+/.test(link.pathname)) continue;
      for (let node = link.parentElement, depth = 0; node && depth < 12; node = node.parentElement, depth += 1) {
        const profile = [...node.querySelectorAll('a[href]')].find((a) => a.origin === location.origin && /^\/[A-Za-z0-9._]{1,30}\/$/.test(a.pathname));
        if (!profile) continue;
        addPerson({ username: profile.pathname.slice(1, -1), profile_pic_url: node.querySelector('img')?.src });
        break;
      }
    }
  }
  function scrollToEnd() {
    const links = commentLinks();
    let node = links[links.length - 1]?.parentElement;
    while (node && !(node.scrollHeight > node.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement;
    node = node || document.scrollingElement;
    node.scrollTop = node.scrollHeight;
    document.querySelector('svg[aria-label="Load more comments"], svg[aria-label="Daha fazla yorum yükle"]')?.closest('button, [role="button"]')?.click();
  }
  async function scrollComments(target) {
    if (!commentLinks().length) throw new Error('Instagram yorumların devamını vermedi ve sayfada yorum listesi bulunamadı. Yorumlar ekranda görünürken tekrar dene.');
    let idle = 0;
    while (!stopped && job.people.size < target) {
      if (currentMediaId() !== job.mediaId) throw new Error('Gönderi değişti. Aynı gönderiye dönüp tekrar dene.');
      readPage();
      render();
      if (job.people.size >= target) return;
      const before = commentLinks().length;
      scrollToEnd();
      await pause(SCROLL_DELAY_MS, 'Sayfa kaydırılıyor:');
      idle = commentLinks().length > before ? 0 : idle + 1;
      if (idle >= 3) { readPage(); job.needScroll = false; }
      if (!job.needScroll) return;
    }
  }

  // Yorum yanıtında gizlilik bilgisi gelmeyen kişiler tek tek sorulur
  async function checkUnknown() {
    const unknown = [...job.people.values()].filter((p) => p.isPrivate === null);
    let done = 0;
    for (const person of unknown) {
      if (stopped) return;
      setWarn(`${unknown.length - done} kişinin gizliliği tek tek kontrol ediliyor.`);
      const data = await pacedGet(person.id ? `/api/v1/friendships/show/${person.id}/` : `/api/v1/users/web_profile_info/?username=${encodeURIComponent(person.username)}`, CHECK_DELAY_MS);
      if (!data) return;
      const profile = person.id ? data : data.data?.user;
      if (typeof profile?.is_private !== 'boolean') throw new Error('Profilin gizli olup olmadığı okunamadı. Instagram yanıt yapısını değiştirmiş olabilir.');
      if (!person.id) { person.id = String(profile.id || 'u:' + person.username); person.fullName = String(profile.full_name || ''); person.verified = Boolean(profile.is_verified); }
      person.isPrivate = profile.is_private;
      person.selected = !opened.has(person.id);
      done += 1;
      render();
    }
    setWarn('');
  }

  const hasMore = () => job.started && (!job.finished || job.needScroll || (repliesInput.checked && job.replyQueue.length > 0));

  async function start() {
    if (running) return;
    const count = countInput.value.trim() || countInput.validity.badInput ? Number(countInput.value.trim()) : Infinity;
    if (!(count >= 1) || (count !== Infinity && !Number.isInteger(count))) { setWarn('Kişi sayısına 1 veya daha büyük bir tam sayı yaz; hepsi için boş bırak.'); countInput.focus(); return; }
    const mediaId = currentMediaId();
    if (!mediaId) { setWarn('Önce bir gönderi aç. Adres çubuğunda /p/ veya /reel/ görünmeli.'); return; }
    if (recentlyLimited() && !confirm('Instagram kısa süre önce sınır koydu. Şimdi denemek kısıtlamayı uzatabilir. Yine de başlatılsın mı?')) return;
    if (job.mediaId !== mediaId) job = newJob(mediaId);
    const before = job.people.size;
    setWarn('');
    running = true; stopped = false;
    render();
    let problem = '';
    try {
      const waiting = [...job.people.values()].some((p) => p.isPrivate === null);
      if (!waiting) await collect(before + count);   // yarım kalan kontrol varsa önce o bitsin
      if (!stopped) await checkUnknown();
    } catch (error) {
      if (!stopped) problem = error instanceof StopError ? error.message : `${error.message} Biraz bekleyip tekrar dene.`;
      if (error instanceof StopError) { try { localStorage.setItem(LIMITED_KEY, String(Date.now())); } catch { /* depolama kapalı */ } }
      if (problem) console.warn('[yorumcu inceleme]', problem);
    } finally {
      running = false;
    }
    if (destroyed) return;
    const added = job.people.size - before;
    setStatus(stopped ? 'Durduruldu' : problem ? 'Yarıda kaldı' : hasMore() ? `${added} kişi eklendi, devamı var` : 'Bütün yorumlar okundu');
    setWarn(problem);
    render();
  }

  /* ---------- profilleri açma ---------- */
  const publicPeople = () => [...job.people.values()].filter((p) => p.isPrivate === false);
  const visiblePeople = () => publicPeople().filter((p) => !(hideInput.checked && opened.has(p.id)));
  const waitingPeople = () => publicPeople().filter((p) => p.selected);
  const openedPeople = () => publicPeople().filter((p) => opened.has(p.id));
  const profileURL = (person) => `${location.origin}/${person.username}/`;
  const groupSize = () => Math.min(MAX_GROUP, Math.max(1, Math.floor(Number(groupInput.value)) || DEFAULT_GROUP));

  function openGroup() {
    const group = waitingPeople().slice(0, groupSize());
    let count = 0;
    for (const person of group) {
      const tab = window.open(profileURL(person), '_blank');   // engellenirse null döner; noopener verilirse hep null olur
      if (!tab) break;
      try { tab.opener = null; } catch { /* önemli değil */ }
      opened.add(person.id);
      person.selected = false;
      count += 1;
    }
    if (count) saveOpened();
    setWarn(count < group.length
      ? `${group.length} sekmeden ${count} tanesi açıldı; kalanını tarayıcı engelledi.\n`
        + 'İzinsiz yol: Ctrl basılıyken listedeki adlara tıkla. Her tıklama bir profili arka sekmede açar.\n'
        + 'Hepsi birden açılsın istersen: adres çubuğunun solundaki simge > Site ayarları > Pop-up\'lar ve yönlendirmeler (Pop-ups and redirects) > İzin ver (Allow).'
      : '');
    render();
  }

  /* ---------- panel ---------- */
  const CSS = `
  #${ID}, #${ID} * { box-sizing: border-box; }
  #${ID} { position: fixed; left: 16px; bottom: 16px; width: 360px; max-width: calc(100vw - 24px); max-height: calc(100vh - 32px); z-index: 2147483647;
    display: flex; flex-direction: column; background: #161513; color: #f7f4ef; border: 1px solid rgba(247,244,239,.10); border-radius: 14px;
    box-shadow: 0 24px 60px rgba(0,0,0,.45), 0 2px 6px rgba(0,0,0,.3); color-scheme: dark; pointer-events: auto; text-align: left;
    font: 13px/1.45 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; overflow: hidden; }
  #${ID} [hidden] { display: none !important; }
  #${ID} button, #${ID} input { font: inherit; color: inherit; min-width: 0; margin: 0; }
  #${ID} :focus-visible { outline: 2px solid #f0508a; outline-offset: 1px; }
  #${ID} .cr-head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 12px 12px 14px;
    border-bottom: 1px solid rgba(247,244,239,.10); cursor: grab; user-select: none; touch-action: none; }
  #${ID} .cr-brand { display: flex; align-items: center; gap: 10px; }
  #${ID} .cr-dot { width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5); }
  #${ID} .cr-title { font-size: 14px; font-weight: 600; }
  #${ID} .cr-sub { font-size: 11px; color: #9a948a; }
  #${ID} .cr-x { width: 28px; height: 28px; border: 0; border-radius: 6px; background: transparent; color: #9a948a; cursor: pointer; font-size: 16px; }
  #${ID} .cr-x:hover { background: #201e1a; color: #f7f4ef; }
  #${ID} .cr-body { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
  #${ID} .cr-body > * { flex: none; }
  #${ID} .cr-hint { color: #9a948a; font-size: 12px; margin: 0; }
  #${ID} .cr-row { display: flex; align-items: center; gap: 8px; }
  #${ID} .cr-row > label:first-child { flex: 1 1 auto; }
  #${ID} .cr-num { width: 68px; height: 34px; padding: 0 8px; background: #201e1a; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; }
  #${ID} .cr-check { display: flex; align-items: center; gap: 8px; cursor: pointer; }
  #${ID} input[type="checkbox"] { flex: none; width: 15px; height: 15px; accent-color: #f0508a; cursor: pointer; }
  #${ID} .cr-btn { height: 34px; padding: 0 14px; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; background: #201e1a; cursor: pointer; font-weight: 500; white-space: nowrap; }
  #${ID} .cr-btn:hover:not(:disabled) { background: #2b2823; }
  #${ID} .cr-btn:disabled { opacity: .4; cursor: not-allowed; }
  #${ID} .cr-btn--primary { background: #f0508a; border-color: #f0508a; color: #161513; font-weight: 600; }
  #${ID} .cr-btn--primary:hover:not(:disabled) { background: #ff6b9d; }
  #${ID} .cr-grow { flex: 1 1 auto; }
  #${ID} .cr-link { border: 0; padding: 0; background: none; color: #9a948a; font-size: 12px; text-decoration: underline; cursor: pointer; }
  #${ID} .cr-link:hover:not(:disabled) { color: #f7f4ef; }
  #${ID} .cr-link:disabled { opacity: .5; cursor: not-allowed; }
  #${ID} .cr-meta { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
  #${ID} .cr-count { font-weight: 600; }
  #${ID} .cr-status { color: #9a948a; text-align: right; }
  #${ID} .cr-warn { color: #f0b450; font-size: 12px; white-space: pre-line; }
  #${ID} .cr-list { flex: 0 1 auto; min-height: 120px; max-height: 320px; overflow-y: auto; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; }
  #${ID} .cr-person { display: flex; align-items: center; gap: 8px; padding: 6px 10px; }
  #${ID} .cr-person + .cr-person { border-top: 1px solid rgba(247,244,239,.06); }
  #${ID} .cr-person img { flex: none; width: 32px; height: 32px; border-radius: 50%; background: #2b2823; object-fit: cover; }
  #${ID} .cr-info { flex: 1 1 auto; min-width: 0; }
  #${ID} .cr-info > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #${ID} .cr-info a { color: #f7f4ef; font-weight: 600; text-decoration: none; }
  #${ID} .cr-info a:hover { text-decoration: underline; }
  #${ID} .cr-text { color: #9a948a; font-size: 12px; }
  #${ID} .cr-tag { flex: none; color: #9a948a; font-size: 11px; }
  `;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
  const numberInput = (id, value, max) => { const i = el('input', 'cr-num'); i.type = 'number'; i.min = '1'; i.step = '1'; if (max) i.max = String(max); i.value = String(value); i.id = id; return i; };
  const labelFor = (input, text) => { const l = el('label', '', text); l.htmlFor = input.id; return l; };
  const checkbox = (text, checked) => { const l = el('label', 'cr-check'); const i = el('input'); i.type = 'checkbox'; i.checked = checked; l.append(i, el('span', '', text)); return [l, i]; };
  const row = (...children) => { const r = el('div', 'cr-row'); r.append(...children); return r; };

  const box = el('section'); box.id = ID; box.setAttribute('aria-label', 'Yorumcu İnceleme');
  const head = el('header', 'cr-head');
  const titles = el('div');
  titles.append(el('div', 'cr-title', 'Yorumcu İnceleme'), el('div', 'cr-sub', 'Yorum yapan açık profilleri listeler'));
  const brand = el('div', 'cr-brand'); brand.append(el('span', 'cr-dot'), titles);
  const xBtn = button('cr-x', '✕'); xBtn.title = 'Kapat'; xBtn.setAttribute('aria-label', 'Kapat');
  head.append(brand, xBtn);

  const body = el('div', 'cr-body');
  const hint = el('p', 'cr-hint', 'Otomatik istekler Instagram kurallarına aykırı olabilir ve hesabın geçici olarak kısıtlanabilir. Az sayıda kişiyle başla.');
  const countInput = numberInput('cr-count-input', DEFAULT_COUNT);
  countInput.placeholder = 'hepsi';
  const [repliesLabel, repliesInput] = checkbox('Yanıt yazanları da ekle (daha çok istek gönderir)', false);
  const startBtn = button('cr-btn cr-btn--primary cr-grow', 'Başlat');
  const stopBtn = button('cr-btn', 'Durdur');
  const meta = el('div', 'cr-meta');
  const countText = el('span', 'cr-count');
  const status = el('span', 'cr-status', 'Hazır'); status.setAttribute('role', 'status');
  meta.append(countText, status);
  const progress = el('p', 'cr-hint'); progress.hidden = true;
  const warn = el('div', 'cr-warn'); warn.hidden = true; warn.setAttribute('role', 'alert');

  const results = el('div', 'cr-body'); results.style.padding = '0';
  const [hideLabel, hideInput] = checkbox('Daha önce açtıklarımı gizle', true);
  const selectBtn = button('cr-link', '');
  const selectOpenedBtn = button('cr-link', '');
  const list = el('div', 'cr-list');
  const groupInput = numberInput('cr-group-input', DEFAULT_GROUP, MAX_GROUP);
  const openBtn = button('cr-btn cr-btn--primary cr-grow', '');
  const forgetBtn = button('cr-link', '');
  const selectRow = row(selectBtn, selectOpenedBtn); selectRow.style.justifyContent = 'space-between';
  results.append(hideLabel, selectRow, list, row(labelFor(groupInput, 'Tek seferde kaç sekme?'), groupInput), row(openBtn));
  results.style.flex = '0 1 auto';

  body.append(hint, row(labelFor(countInput, 'Kaç kişi toplansın? (boş = hepsi)'), countInput), repliesLabel, row(startBtn, stopBtn), meta, progress, warn, results, forgetBtn);
  box.append(head, body);
  document.body.append(box);

  function setStatus(text) { status.textContent = text; }
  function setWarn(text) { warn.textContent = text || ''; warn.hidden = !text; }

  function personRow(person) {
    const line = el('div', 'cr-person');
    const check = el('input'); check.type = 'checkbox'; check.checked = person.selected;
    check.setAttribute('aria-label', `${person.username} seç`);
    check.addEventListener('change', () => { person.selected = check.checked; renderButtons(); });
    const avatar = el('img'); avatar.alt = ''; avatar.loading = 'lazy';
    if (/^https:/.test(person.avatar)) avatar.src = person.avatar;
    const info = el('div', 'cr-info');
    const link = el('a', '', person.username + (person.verified ? ' ✓' : ''));
    link.href = profileURL(person); link.target = '_blank'; link.rel = 'noopener'; link.title = person.fullName || person.username;
    const markOpened = () => { opened.add(person.id); person.selected = false; saveOpened(); setTimeout(render); };
    link.addEventListener('click', markOpened);
    link.addEventListener('auxclick', (e) => { if (e.button === 1) markOpened(); });
    const text = el('span', 'cr-text', person.text); text.title = person.text;
    info.append(link, text);
    line.append(check, avatar, info);
    if (opened.has(person.id)) line.append(el('span', 'cr-tag', 'açıldı'));
    return line;
  }

  function renderButtons() {
    const waiting = waitingPeople().length;
    const next = Math.min(waiting, groupSize());
    openBtn.disabled = !waiting;
    openBtn.textContent = waiting ? `Sıradaki ${next} profili aç (${waiting} seçili)` : 'Açılacak seçili profil yok';
    selectBtn.textContent = waiting ? 'Seçimi kaldır' : 'Hepsini seç';
    const again = openedPeople();
    selectOpenedBtn.disabled = !again.length;
    selectOpenedBtn.textContent = again.length && again.every((p) => p.selected) ? 'Açılanları bırak' : `Açılanları da seç (${again.length})`;
  }

  function render() {
    if (destroyed) return;
    const all = [...job.people.values()];
    const shown = visiblePeople();
    const publicCount = publicPeople().length;
    const privateCount = all.filter((p) => p.isPrivate === true).length;
    const unknownCount = all.length - publicCount - privateCount;
    countText.textContent = all.length ? `${publicCount} açık, ${privateCount} gizli` + (unknownCount ? `, ${unknownCount} bilinmiyor` : '') : 'Henüz kişi yok';
    const canContinue = hasMore() || unknownCount > 0;
    const samePost = job.started && job.mediaId === currentMediaId();
    progress.hidden = !job.started;
    progress.textContent = `${job.seenComments.size} yorum okundu` + (job.total ? ` (gönderide yanıtlarla birlikte ${job.total} yorum var).` : '.')
      + (running && !job.needScroll ? ' Okuma arka planda sürüyor: sayfadaki liste kaymaz, yeni kişiler bu panele eklenir.' : '');
    startBtn.disabled = running || (samePost && !canContinue);
    startBtn.textContent = running ? 'Toplanıyor…' : samePost && canContinue ? 'Devam et' : 'Başlat';
    stopBtn.disabled = !running;
    countInput.disabled = repliesInput.disabled = running;
    results.hidden = !all.length;
    const scroll = list.scrollTop;
    list.replaceChildren(...(shown.length ? shown.map(personRow) : [el('p', 'cr-hint', publicCount ? 'Buradaki açık profillerin hepsini daha önce açmışsın.' : 'Henüz açık profil bulunmadı.')]));
    if (!shown.length) list.firstChild.style.padding = '10px';
    list.scrollTop = scroll;
    forgetBtn.style.visibility = opened.size ? '' : 'hidden';   // yeri hep ayrılı dursun ki ilk profil açılınca liste kaymasın
    forgetBtn.textContent = `Açtıklarımı unut (${opened.size})`;
    renderButtons();
  }

  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = box.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      box.style.left = Math.max(0, Math.min(window.innerWidth - r.width, r.left + ev.clientX - sx)) + 'px';
      box.style.top = Math.max(0, Math.min(window.innerHeight - 40, r.top + ev.clientY - sy)) + 'px';
      box.style.bottom = 'auto';
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });

  const stop = () => { stopped = true; abort?.abort(); wake?.(); };
  function close() { destroyed = true; stop(); clearInterval(postWatch); box.remove(); style.remove(); delete window.__commentReview; }

  startBtn.onclick = start;
  stopBtn.onclick = () => { setStatus('Durduruluyor…'); stop(); };
  xBtn.onclick = close;
  openBtn.onclick = openGroup;
  groupInput.oninput = renderButtons;
  hideInput.onchange = () => { if (hideInput.checked) for (const person of openedPeople()) person.selected = false; render(); };   // gizlenen kişi seçili kalmasın
  repliesInput.onchange = render;
  selectBtn.onclick = () => { const select = !waitingPeople().length; for (const person of publicPeople()) person.selected = select && !opened.has(person.id); render(); };
  selectOpenedBtn.onclick = () => {
    const people = openedPeople(), select = !people.every((p) => p.selected);
    for (const person of people) person.selected = select;
    if (select) hideInput.checked = false;   // seçilenler listede görünsün
    render();
  };
  forgetBtn.onclick = () => { if (confirm('Daha önce açtığın profillerin kaydı silinsin mi?')) { for (const person of openedPeople()) person.selected = true; opened.clear(); saveOpened(); render(); } };
  // Paneldeki tuşlar Instagram'ın klavye kısayollarını (gönderi değiştirme gibi) tetiklemesin
  for (const type of ['keydown', 'keyup', 'keypress']) box.addEventListener(type, (e) => e.stopPropagation());

  // Kullanıcı başka gönderiye geçerse Başlat düğmesi yeniden açılsın
  let lastPath = location.pathname;
  const postWatch = setInterval(() => { if (location.pathname !== lastPath) { lastPath = location.pathname; if (!running) render(); } }, 1000);

  window.__commentReview = { kapat: close };
  render();
})();
