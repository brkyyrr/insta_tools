/* Yorumcu ve Takipçi İnceleme: bir gönderiye yorum yapanları veya gönderiyi beğenenleri, bir profilin takipçilerini veya takip ettiklerini açık ve gizli diye ayırır,
   seçtiklerini sekmede açar, gizli hesaplara gönderilen takip isteklerini listede tutar.
   Kullanım: bir gönderi (/p/... veya /reel/...) ya da bir profil sayfası aç, bu kodu F12 > Console'a yapıştır, panelde sekmeyi seçip Başlat'a bas.
   Her sekme kendi listesini tutar; aynı anda yalnız biri çalışır.
   Kendiliğinden işlem yapmaz: istek yalnız seçtiğin gizli hesaplara, sen düğmeye basıp onaylayınca gider; geri çekme de tek tek senin tıklamanla olur.
   Toplanan liste sayfa kapanınca silinir; istek listesi yalnız bu tarayıcıda durur, dışarı gönderilmez. */
(() => {
  "use strict";
  const ID = 'cr-panel';
  const OPENED_KEY = 'cr-opened';       // açılan profillerin kimlikleri, yalnız bu tarayıcıda
  const REQUESTS_KEY = 'cr-requests';   // takip isteği gönderilen gizli profiller, yalnız bu tarayıcıda
  const LIMITED_KEY = 'cr-limited';     // Instagram'ın son sınır koyduğu zaman
  const LIMITED_MS = 3 * 60 * 60 * 1000; // sınırdan sonra bu süre dolmadan başlatılırsa uyar
  const OPENED_LIMIT = 5000;            // en fazla kaç profil hatırlansın
  const DEFAULT_COUNT = 100;            // bir turda toplanacak kişi sayısı
  const DEFAULT_GROUP = 5;              // tek tıkla açılacak sekme sayısı
  const MAX_GROUP = 10;
  const FOLLOWER_LIMIT = 1000;          // takipçilerde sayı boş bırakılırsa bir turda en çok bu kadar kişi
  const PAGE_DELAY_MS = [2500, 4500];   // yorum sayfaları arasında bekleme
  const SCROLL_DELAY_MS = [2500, 4000]; // sayfayı kaydırdıktan sonra yeni yorumları bekleme
  const CHECK_DELAY_MS = [4000, 7000];  // istek durumuna bakarken profiller arasında bekleme
  const SENT_KEY = 'cr-sent';           // bugün aracın gönderdiği istek sayısı
  const MAX_SEND = 10;                  // bir seferde en çok kaç takip isteği gönderilsin
  const MAX_SEND_DAY = 20;              // bir günde en çok; yükseltmek hesabın kısıtlanma riskini artırır
  const SEND_DELAY_MS = [25000, 50000]; // iki istek arasında bekleme
  const LOAD_TIMEOUT_MS = 15000;        // profil sayfasının açılmasını bekleme süresi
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

  // requests: kullanıcı adı -> { username, sentAt, status ('waiting' | 'accepted' | 'none'), checkedAt }
  function loadRequests() {
    try {
      const items = JSON.parse(localStorage.getItem(REQUESTS_KEY));
      return new Map((Array.isArray(items) ? items : []).filter((q) => /^[A-Za-z0-9._]{1,30}$/.test(q?.username || '')).map((q) => [q.username, q]));
    } catch { return new Map(); }
  }
  const requests = loadRequests();
  function saveRequests() {
    try { localStorage.setItem(REQUESTS_KEY, JSON.stringify([...requests.values()])); } catch { setWarn('İstek listesi tarayıcıya kaydedilemedi. Kaybolmaması için adresleri kopyala.'); }
  }
  function addRequest(username) {
    const old = requests.get(username);
    if (old?.status === 'waiting') return;
    requests.set(username, { username, sentAt: Date.now(), status: 'waiting', checkedAt: 0 });
    saveRequests();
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

  const NOT_PROFILE = new Set(['explore', 'reels', 'reel', 'p', 'tv', 'stories', 'direct', 'accounts', 'notifications', 'challenge', 'emails', 'about', 'legal', 'web', 'api']);
  function currentProfile() {
    const match = location.pathname.match(/^\/([A-Za-z0-9._]{1,30})(?:\/(?:followers|following|reels|tagged)(?:\/.*)?|\/)?$/);
    return match && !NOT_PROFILE.has(match[1].toLowerCase()) ? match[1].toLowerCase() : null;
  }
  // Yazılan kullanıcı adını, @adı veya profil adresini kullanıcı adına çevirir
  function parseUsername(text) {
    const typed = text.trim();
    const name = (typed.match(/instagram\.com\/([A-Za-z0-9._]{1,30})(?:[/?#]|$)/) || typed.match(/^@?([A-Za-z0-9._]{1,30})$/) || [])[1]?.toLowerCase();
    return name && !NOT_PROFILE.has(name) ? name : null;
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
  // extra: Instagram kişileri paketle verir; istenen sayıyı (target) aşanlar burada bekler, Devam et'te önce onlar eklenir
  // people: kullanıcı adı -> { id, username, fullName, avatar, verified, isPrivate (true/false/null), text, selected }
  const onPost = (kind) => kind === 'post' || kind === 'likers';   // kaynağı açık gönderi olan sekmeler
  const newJob = (source) => ({ kind: source?.kind || 'post', key: source?.key || '', mediaId: onPost(source?.kind) ? source.key : '', userId: '', limited: false, people: new Map(), target: Infinity, extra: new Map(), ownerId: '', ownerName: '', cursor: null, started: false, finished: false, needScroll: false, total: 0, seenComments: new Set(), replyCount: 0, seenCursors: new Set(), replyQueue: [], queuedReplies: new Set() });
  // Her sekmenin kendi listesi vardır. mode: açık sekme ('post', 'likers', 'followers', 'following', 'requests'); job: son açılan kaynak sekmesinin listesi
  const jobs = Object.fromEntries(['post', 'likers', 'followers', 'following'].map((kind) => [kind, newJob({ kind, key: '' })]));
  let mode = currentMediaId() || !currentProfile() ? 'post' : /\/following(\/|$)/.test(location.pathname) ? 'following' : 'followers';
  let job = jobs[mode];
  function currentSource() {
    const key = onPost(job.kind) ? currentMediaId() : targetInput.value.trim() ? parseUsername(targetInput.value) : currentProfile();
    return key ? { kind: job.kind, key } : null;
  }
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
    const username = String(user?.username || '');
    const id = String(user?.pk ?? user?.pk_id ?? user?.id ?? 'u:' + username);   // sayfadan okunan kişilerde numara yoktur
    if (!/^(\d+|u:.+)$/.test(id) || !/^[A-Za-z0-9._]{1,30}$/.test(username) || job.people.has(username)) return;
    if (id === job.ownerId || username === job.ownerName) return;
    if (job.people.size >= job.target) { if (!job.extra.has(username)) job.extra.set(username, { user, text }); return; }
    job.people.set(username, {
      id, username, fullName: String(user.full_name || ''), avatar: String(user.profile_pic_url || ''), verified: Boolean(user.is_verified),
      isPrivate: typeof user.is_private === 'boolean' ? user.is_private : null, text: String(text || ''), selected: user.is_private !== true && !opened.has(id),   // gizliler seçilmeden gelir: istek gönderilecekleri kullanıcı seçer
    });
  }

  function takeExtra() {
    const waiting = [...job.extra.values()];
    job.extra.clear();
    for (const { user, text } of waiting) addPerson(user, text);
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
      console.info('[inceleme]', `${job.seenComments.size} yorum okundu, gönderide ${job.total || '?'}`, { imlec: next?.[0] || 'yok', headload: data.has_more_headload_comments, more: data.has_more_comments, bitti: job.finished, kaydir: job.needScroll });
      render();
    }
  }

  /* ---------- beğenenler ---------- */
  // Instagram beğenenleri tek yanıtta verir, devamı istenemez. İstenen sayıyı aşanlar job.extra'da bekler; Devam et yeni istek göndermez.
  async function collectLikers() {
    if (job.started) return;
    const data = await pacedGet(`/api/v1/media/${job.mediaId}/likers/`, PAGE_DELAY_MS);
    if (!data) return;
    if (!Array.isArray(data.users)) throw new Error('Beğenenler okunamadı. Instagram yanıt yapısını değiştirmiş olabilir.');
    if (!data.users.length) throw new Error('Hiç beğenen gelmedi. Gönderi beğenilmemiş olabilir veya Instagram listeyi göstermiyor.');
    job.started = job.finished = true;
    job.received = data.users.length;
    job.total = Number(data.user_count) || 0;
    job.limited = job.total > job.received;
    job.ownerId = (document.cookie.match(/(?:^|; )ds_user_id=(\d+)/) || [])[1] || '';   // kendi beğenin listeye girmesin
    for (const user of data.users) addPerson(user, user.full_name);
    render();
  }

  /* ---------- takipçiler ve takip edilenler ---------- */
  // Profil numarası sayfanın kaynağında yazar. Sayfa içinden gelindiyse kaynak eski profile ait olabilir; o zaman profil yeniden okunur.
  async function findUserId(username) {
    const pattern = /"profile_id":"(\d+)"/;
    const loaded = performance.getEntriesByType('navigation')[0]?.name;
    if (loaded && new URL(loaded).pathname.split('/')[1].toLowerCase() === username) {
      for (const script of document.scripts) { const match = script.textContent.match(pattern); if (match) return match[1]; }
    }
    abort = new AbortController();
    const response = await fetch(`/${username}/`, { credentials: 'include', signal: abort.signal });
    if (response.status === 429) throw new StopError('Instagram hız sınırı koydu, araç durdu. Birkaç saat bekle, sonra dene. (HTTP 429)');
    const match = (await response.text()).match(pattern);
    if (!match) throw new Error(`@${username} bulunamadı. Adı kontrol et ya da profili açıp sayfayı F5 ile yenile ve kodu yeniden yapıştır.`);
    return match[1];
  }

  async function collectFriends(target) {
    if (!job.userId) { setStatus('Profil okunuyor…'); job.userId = await findUserId(job.key); job.ownerId = job.userId; job.ownerName = job.key; }
    let emptyPages = 0;
    while (!stopped && !job.finished && job.people.size < target) {
      const data = await pacedGet(`/api/v1/friendships/${job.userId}/${job.kind}/?count=25&search_surface=follow_list_page${cursorQuery(job.cursor)}`, PAGE_DELAY_MS);
      if (!data) return;
      if (!Array.isArray(data.users)) throw new Error('Liste okunamadı. Liste gizli olabilir ya da Instagram yanıt yapısını değiştirmiş olabilir.');
      if (!job.started && !data.users.length) throw new Error('Hiç kişi gelmedi. Liste boş veya profil gizli olabilir; takip isteğin kabul edilmeden gizli profilin listeleri görünmez.');
      job.started = true;
      job.limited = job.limited || data[job.kind === 'followers' ? 'should_limit_list_of_followers' : 'should_limit_list_of_followings'] === true;
      const before = job.people.size + job.extra.size;
      for (const user of data.users) addPerson(user, user.full_name);
      emptyPages = job.people.size + job.extra.size > before ? 0 : emptyPages + 1;
      const next = data.next_max_id ? ['max_id', data.next_max_id] : null;
      const key = next && next.join('=');
      if (next && emptyPages < 2 && !job.seenCursors.has(key)) { job.seenCursors.add(key); job.cursor = next; } else job.finished = true;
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

  const hasMore = () => job.started && (job.extra.size > 0 || !job.finished || job.needScroll || (repliesInput.checked && job.replyQueue.length > 0));

  async function start() {
    if (running || working) return;
    const count = countInput.value.trim() || countInput.validity.badInput ? Number(countInput.value.trim()) : Infinity;
    if (!(count >= 1) || (count !== Infinity && !Number.isInteger(count))) { setWarn('Kişi sayısına 1 veya daha büyük bir tam sayı yaz; hepsi için boş bırak.'); countInput.focus(); return; }
    const source = currentSource();
    if (!source) {
      setWarn(onPost(job.kind) ? 'Önce bir gönderi aç. Adres çubuğunda /p/ veya /reel/ görünmeli.' : 'Kimin listesi? Kullanıcı adını yaz veya o kişinin profilini aç.');
      return;
    }
    const sameJob = job.key === source.key;
    if (!onPost(source.kind) && currentProfile() === source.key && !(sameJob && job.started) && readRelation(window, source.key) !== 'accepted'
      && isPrivatePage(window)) {
      setWarn('Bu profil gizli. Takip isteğin kabul edilmeden takipçileri ve takip ettikleri görünmez.');
      return;
    }
    if (recentlyLimited() && !confirm('Instagram kısa süre önce sınır koydu. Şimdi denemek kısıtlamayı uzatabilir. Yine de başlatılsın mı?')) return;
    if (!sameJob) job = jobs[source.kind] = newJob(source);
    const before = job.people.size;
    const target = before + (count === Infinity && !onPost(job.kind) ? FOLLOWER_LIMIT : count);
    job.target = target;
    takeExtra();
    setWarn('');
    running = true; stopped = false;
    render();
    let problem = '';
    try {
      if (job.kind === 'likers') await collectLikers(); else if (job.kind === 'post') await collect(target); else await collectFriends(target);
    } catch (error) {
      if (!stopped) problem = error instanceof StopError ? error.message : `${error.message} Biraz bekleyip tekrar dene.`;
      if (error instanceof StopError) { try { localStorage.setItem(LIMITED_KEY, String(Date.now())); } catch { /* depolama kapalı */ } }
      if (problem) console.warn('[inceleme]', problem);
    } finally {
      running = false;
    }
    if (destroyed) return;
    const added = job.people.size - before;
    setStatus(stopped ? 'Durduruldu' : problem ? 'Yarıda kaldı' : hasMore() ? `${added} kişi eklendi, devamı var` : job.kind === 'likers' ? 'Gelen beğenenlerin hepsi listede' : job.kind !== 'post' ? 'Liste sonuna kadar okundu' : 'Bütün yorumlar okundu');
    setWarn(problem);
    render();
  }

  /* ---------- profilleri açma ---------- */
  // view: 'public' (açık veya gizliliği bilinmeyen), 'private' (gizli)
  let view = 'public', working = false;
  const viewPeople = () => [...job.people.values()].filter((p) => (p.isPrivate === true) === (view === 'private'));
  const isWaiting = (person) => requests.get(person.username)?.status === 'waiting';
  const visiblePeople = () => viewPeople().filter((p) => !(hideInput.checked && opened.has(p.id)) || (p.isPrivate && isWaiting(p)));   // bekleyen istek geri çekilebilsin diye görünür kalır
  const waitingPeople = () => viewPeople().filter((p) => p.selected);
  const openedPeople = () => viewPeople().filter((p) => opened.has(p.id));
  const profileURL = (person) => `${location.origin}/${person.username}/`;
  const groupSize = () => Math.min(MAX_GROUP, Math.max(1, Math.floor(Number(groupInput.value)) || DEFAULT_GROUP));

  // Açılan gizli profil sekmeleri: kullanıcı sekmede Takip Et'e basarsa istek listeye kendiliğinden eklenir. Ek istek göndermez.
  const watched = new Map();
  function openProfile(person) {
    const tab = window.open(profileURL(person), '_blank');   // engellenirse null döner; noopener verilirse hep null olur
    if (!tab) return false;
    try { tab.opener = null; } catch { /* önemli değil */ }
    if (person.isPrivate) watched.set(person.username, { tab, last: null });
    opened.add(person.id);
    person.selected = false;
    return true;
  }

  function openGroup() {
    const group = waitingPeople().slice(0, groupSize());
    let count = 0;
    for (const person of group) {
      if (!openProfile(person)) break;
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

  /* ---------- takip istekleri ---------- */
  const REQUESTED = ['istek gönderildi', 'requested'];
  const FOLLOWING = ['takiptesin', 'takip ediliyor', 'takip ediyorsun', 'following'];
  const FOLLOW = ['takip et', 'sen de takip et', 'sen de onu takip et', 'follow', 'follow back'];
  const WITHDRAW = ['takibi bırak', 'takipten çık', 'isteği geri çek', 'isteği iptal et', 'unfollow', 'withdraw request', 'cancel request'];
  function buttonLabel(node) {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('svg').forEach((svg) => svg.remove());   // simge adları yazıya karışmasın
    return copy.textContent.trim().toLocaleLowerCase('tr');
  }
  const findButton = (root, labels) => [...(root?.querySelectorAll('button, [role="button"]') || [])].find((b) => labels.includes(buttonLabel(b))) || null;

  // Açık bir profil sayfasındaki düğmeden durumu okur. Sayfa hazır değilse veya başka sayfadaysa null döner.
  function readRelation(win, username) {
    try {
      if (win.location.pathname.toLowerCase() !== `/${username}/`.toLowerCase()) return null;
      const header = win.document.querySelector('main header');
      if (findButton(header, REQUESTED)) return 'waiting';
      if (findButton(header, FOLLOWING)) return 'accepted';
      return findButton(header, FOLLOW) ? 'none' : null;
    } catch { return null; }   // sekme başka siteye geçmiş olabilir
  }

  function applyRelation(username, relation) {
    const request = requests.get(username);
    if (relation === 'waiting' && request?.status !== 'waiting') { addRequest(username); return true; }
    if (!request || request.status === relation) return false;
    request.status = relation; request.checkedAt = Date.now();
    saveRequests();
    return true;
  }

  function watchTabs() {
    let changed = false;
    for (const [username, entry] of watched) {
      if (entry.tab.closed) { watched.delete(username); continue; }
      const relation = readRelation(entry.tab, username);
      if (!relation || relation === entry.last) continue;   // eski sekme, başka yerde değişen durumu geri almasın
      entry.last = relation;
      if (applyRelation(username, relation)) changed = true;
    }
    if (changed) render();
  }

  // Durum bakma ve geri çekme tek bir küçük pencerede yapılır; pencere kullanıcının tıklamasıyla açılır.
  // Pencere yeniden kullanıldığı için yeni sayfa gelene kadar eski belge okunmaz.
  let staleDoc = null;
  const docOf = (win) => { try { return win.document; } catch { return null; } };
  function openReader(username) {
    const win = window.open(profileURL({ username }), 'cr-okuma', 'popup,width=520,height=720');
    if (win) staleDoc = docOf(win);
    return win;
  }
  function goTo(win, username) { staleDoc = docOf(win); win.location.href = profileURL({ username }); }
  const POPUP_HELP = 'Tarayıcı küçük pencereyi açtırmadı. Adres çubuğunun solundaki simge > Site ayarları > Pop-up\'lar ve yönlendirmeler (Pop-ups and redirects) > İzin ver (Allow).';
  const sleep = (ms) => new Promise((resolve) => { wake = resolve; setTimeout(resolve, ms); });

  const isPrivatePage = (win) => /bu (profil|hesap) gizli|this (account|profile) is private/i.test(win.document.querySelector('main')?.innerText || '');

  function assertNotLimited(win) {
    let path = '', text = '';
    try {
      path = win.location.pathname;
      text = [win.document.body, ...win.document.querySelectorAll('[role="dialog"]')].map((node) => (node?.innerText || '').slice(0, 2000)).join('\n');
    } catch { return; }   // sayfa değişiyor
    if (/^\/(accounts\/login|challenge|accounts\/suspended)/.test(path) || /try again later|wait a few minutes|we restrict certain activity|birkaç dakika bekle|daha sonra tekrar dene|topluluğumuzu korumak/i.test(text)) {
      try { localStorage.setItem(LIMITED_KEY, String(Date.now())); } catch { /* depolama kapalı */ }
      throw new StopError('Instagram sınır koydu veya uyarı verdi, araç durdu. Küçük penceredeki uyarıya bak ve en az birkaç saat bekle.');
    }
  }

  async function waitRelation(win, username) {
    const until = Date.now() + LOAD_TIMEOUT_MS;
    while (!stopped && Date.now() < until) {
      if (win.closed) throw new Error('Küçük pencere kapatıldı.');
      if (docOf(win) === staleDoc) { await sleep(200); continue; }
      const relation = readRelation(win, username);
      if (relation) return relation;
      assertNotLimited(win);
      await sleep(400);
    }
    return null;
  }

  async function runWork(task) {
    if (running || working) return;
    working = true; stopped = false;
    setWarn('');
    render();
    try { await task(); } catch (error) { if (!stopped) { setWarn(error.message); setStatus('Yarıda kaldı'); } } finally { working = false; }
    if (destroyed) return;
    if (stopped) setStatus('Durduruldu');
    render();
  }

  function checkRequests() {
    const names = [...requests.values()].filter((q) => q.status === 'waiting').sort((a, b) => a.checkedAt - b.checkedAt).map((q) => q.username);
    if (!names.length || running || working) return;
    const win = openReader(names[0]);
    if (!win) { setWarn(POPUP_HELP); return; }
    runWork(async () => {
      let done = 0, unread = 0, unreadInRow = 0;
      for (const username of names) {
        if (done) {
          await pause(done % BREAK_EVERY === 0 ? BREAK_MS : CHECK_DELAY_MS, `${done}/${names.length} bakıldı, bekleniyor:`);
          if (stopped) break;
          if (win.closed) throw new Error('Küçük pencere kapatıldı.');
          goTo(win, username);
        }
        setStatus(`${done + 1}/${names.length} okunuyor…`);
        const relation = await waitRelation(win, username);
        if (stopped) break;
        done += 1;
        if (relation) {
          unreadInRow = 0;
          applyRelation(username, relation);
          const request = requests.get(username);
          if (request) request.checkedAt = Date.now();
          saveRequests();
        } else {
          unread += 1; unreadInRow += 1;
          if (unreadInRow >= 3) throw new Error('Üst üste 3 profil okunamadı, araç durdu. Instagram sayfa yapısını değiştirmiş veya sınır koymuş olabilir.');
        }
        render();
      }
      win.close();
      setStatus(`${done} profile bakıldı`);
      if (unread) setWarn(`${unread} profil okunamadı; hesap kapanmış veya adı değişmiş olabilir.`);
    });
  }

  /* ---------- seçili gizli hesaplara istek gönderme ---------- */
  function sentToday() {
    try { const saved = JSON.parse(localStorage.getItem(SENT_KEY)); return saved?.day === new Date().toDateString() ? Number(saved.count) || 0 : 0; } catch { return 0; }
  }
  function countSent() {
    try { localStorage.setItem(SENT_KEY, JSON.stringify({ day: new Date().toDateString(), count: sentToday() + 1 })); } catch { /* depolama kapalı */ }
  }
  let armed = '';   // ilk tıklamada onaya sunulan kişiler; seçim değişirse onay düşer
  const sendable = () => [...job.people.values()].filter((p) => p.isPrivate === true && p.selected && !isWaiting(p)).slice(0, Math.max(0, Math.min(MAX_SEND, MAX_SEND_DAY - sentToday())));

  function sendRequests() {
    if (running || working) return;
    if (recentlyLimited()) { setWarn('Instagram kısa süre önce sınır koydu. Hesabını korumak için son sınırdan sonra 3 saat istek gönderilmez.'); return; }
    const people = sendable();
    if (!people.length) { setWarn(`Bugünlük sınıra ulaşıldı (${MAX_SEND_DAY} istek). Yarın devam edebilirsin.`); return; }
    const key = people.map((p) => p.username).join();
    if (armed !== key) {
      armed = key;
      setWarn(`Şu ${people.length} gizli hesaba senin adına takip isteği gidecek: ${people.map((p) => p.username).join(', ')}.\nOtomatik istek Instagram kurallarına aykırıdır, hesabın kısıtlanabilir. Göndermek için düğmeye bir kez daha bas.`);
      renderButtons();
      return;
    }
    armed = '';
    const win = openReader(people[0].username);
    if (!win) { setWarn(POPUP_HELP); renderButtons(); return; }
    runWork(async () => {
      let sent = 0, skipped = 0, unreadInRow = 0;
      for (const [index, person] of people.entries()) {
        const { username } = person;
        if (index) {
          await pause(SEND_DELAY_MS, `${sent} istek gitti, sıradaki:`);
          if (stopped) return;
          if (win.closed) throw new Error('Küçük pencere kapatıldı.');
          goTo(win, username);
        }
        setStatus(`${index + 1}/${people.length} açılıyor…`);
        const relation = await waitRelation(win, username);
        if (stopped) return;
        person.selected = false;
        if (relation === 'none' && isPrivatePage(win)) {
          unreadInRow = 0;
          await sleep(randomBetween([1500, 3000]));
          if (stopped) return;
          countSent();
          findButton(win.document.querySelector('main header'), FOLLOW)?.click();
          const until = Date.now() + 10000;
          while (!stopped && !win.closed && Date.now() < until && readRelation(win, username) !== 'waiting') { assertNotLimited(win); await sleep(400); }
          await sleep(2000);   // Instagram isteği reddederse düğme kısa sürede eski hâline döner
          assertNotLimited(win);
          if (readRelation(win, username) !== 'waiting') {
            if (stopped) return;
            throw new Error(`${username} için istek doğrulanamadı, araç durdu. Küçük pencereye bak.`);
          }
          addRequest(username);
          opened.add(person.id);
          saveOpened();
          sent += 1;
        } else {
          skipped += 1;   // okunamadı, zaten istek var, takiptesin ya da artık gizli değil
          unreadInRow = relation ? 0 : unreadInRow + 1;
          if (relation) applyRelation(username, relation);
          if (unreadInRow >= 2) throw new Error('Üst üste 2 profil okunamadı, araç durdu.');
        }
        render();
      }
      win.close();
      setStatus(`${sent} istek gönderildi`);
      if (skipped) setWarn(`${skipped} kişi atlandı: zaten istek var, takiptesin, artık gizli değil veya profil okunamadı.`);
    });
  }

  // Tek kişi, tek tıklama: Instagram'ın kendi düğmelerine basar ve sonucu sayfadan doğrular.
  function withdraw(username) {
    if (running || working) return;
    const win = openReader(username);
    if (!win) { setWarn(POPUP_HELP); return; }
    runWork(async () => {
      setStatus('Profil açılıyor…');
      const relation = await waitRelation(win, username);
      if (stopped) return;
      if (!relation) throw new Error(`${username} okunamadı. Açılan pencereden kendin bakabilirsin.`);
      if (relation !== 'waiting') {
        applyRelation(username, relation);
        win.close();
        setStatus(relation === 'accepted' ? 'İstek kabul edilmiş, dokunulmadı' : 'Bekleyen istek yok');
        return;
      }
      setStatus('İstek geri çekiliyor…');
      await sleep(randomBetween([800, 1500]));
      if (stopped) return;
      findButton(win.document.querySelector('main header'), REQUESTED)?.click();
      const until = Date.now() + 10000;
      let confirmed = false;
      while (!stopped && !win.closed && Date.now() < until) {
        await sleep(500);
        if (readRelation(win, username) === 'none') {
          requests.delete(username);
          saveRequests();
          win.close();
          setStatus(`${username}: istek geri çekildi`);
          return;
        }
        const confirmBtn = !confirmed && findButton(win.document, WITHDRAW);
        if (confirmBtn) { confirmed = true; confirmBtn.click(); }
      }
      if (!stopped) throw new Error(`${username} için geri çekme doğrulanamadı, kişi listede kaldı. Açılan pencerede "İstek Gönderildi"ye basıp kendin geri çekebilirsin.`);
    });
  }

  /* ---------- panel ---------- */
  const CSS = `
  #${ID}, #${ID} * { box-sizing: border-box; }
  #${ID} { position: fixed; left: 16px; bottom: 16px; width: 440px; max-width: calc(100vw - 24px); max-height: calc(100vh - 32px); z-index: 2147483647;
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
  #${ID} .cr-body { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; }
  #${ID} .cr-body > * { flex: none; }
  #${ID} .cr-head, #${ID} .cr-foot { flex: none; }
  #${ID} .cr-foot { display: flex; flex-direction: column; gap: 8px; padding: 10px 14px 14px; border-top: 1px solid rgba(247,244,239,.10); }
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
  #${ID} .cr-list { max-height: max(150px, min(320px, calc(100vh - 560px))); overflow-y: auto; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; }
  #${ID} .cr-person { display: flex; align-items: center; gap: 8px; padding: 6px 10px; }
  #${ID} .cr-person + .cr-person { border-top: 1px solid rgba(247,244,239,.06); }
  #${ID} .cr-person img { flex: none; width: 32px; height: 32px; border-radius: 50%; background: #2b2823; object-fit: cover; }
  #${ID} .cr-info { flex: 1 1 auto; min-width: 0; }
  #${ID} .cr-info > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #${ID} .cr-info a { color: #f7f4ef; font-weight: 600; text-decoration: none; }
  #${ID} .cr-info a:hover { text-decoration: underline; }
  #${ID} .cr-text { color: #9a948a; font-size: 12px; }
  #${ID} .cr-tag { flex: none; color: #9a948a; font-size: 11px; }
  #${ID} .cr-person > .cr-link { flex: none; font-size: 11px; }
  #${ID} .cr-tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 3px; background: #201e1a; border-radius: 9px; }
  #${ID} .cr-tab { flex: 1 1 auto; height: 28px; padding: 0 4px; border: 0; border-radius: 7px; background: transparent; color: #9a948a; cursor: pointer; font-size: 12px; font-weight: 500; white-space: nowrap; }
  #${ID} .cr-tab:disabled { opacity: .4; cursor: not-allowed; }
  #${ID} .cr-tab[aria-pressed="true"] { background: #39352e; color: #f7f4ef; }
  #${ID} .cr-name { flex: 1 1 auto; height: 34px; padding: 0 10px; background: #201e1a; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; }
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

  const box = el('section'); box.id = ID; box.setAttribute('aria-label', 'Yorumcu ve Takipçi İnceleme');
  const head = el('header', 'cr-head');
  const titles = el('div');
  const sourceText = el('div', 'cr-sub');
  titles.append(el('div', 'cr-title', 'Yorumcu ve Takipçi İnceleme'), sourceText);
  const brand = el('div', 'cr-brand'); brand.append(el('span', 'cr-dot'), titles);
  const xBtn = button('cr-x', '✕'); xBtn.title = 'Kapat'; xBtn.setAttribute('aria-label', 'Kapat');
  head.append(brand, xBtn);

  const body = el('div', 'cr-body');
  const hint = el('p', 'cr-hint', 'Otomatik istekler Instagram kurallarına aykırı olabilir ve hesabın geçici olarak kısıtlanabilir. Az sayıda kişiyle başla.');
  const countInput = numberInput('cr-count-input', DEFAULT_COUNT);
  countInput.placeholder = 'hepsi';
  const countLabel = labelFor(countInput, '');
  const [repliesLabel, repliesInput] = checkbox('Yanıt yazanları da ekle (daha çok istek gönderir)', false);
  const targetInput = el('input', 'cr-name'); targetInput.type = 'text'; targetInput.id = 'cr-target-input'; targetInput.placeholder = 'Kullanıcı adı veya profil adresi';
  const targetRow = row(labelFor(targetInput, 'Kimin?'), targetInput); targetRow.firstChild.style.flex = 'none';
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
  groupInput.title = 'Tek seferde kaç sekme açılsın?'; groupInput.setAttribute('aria-label', groupInput.title); groupInput.style.width = '54px';
  const openBtn = button('cr-btn cr-btn--primary cr-grow', '');
  const forgetBtn = button('cr-link', '');
  const sendBtn = button('cr-btn cr-grow', '');
  const sendRow = row(sendBtn);
  const selectRow = row(selectBtn, selectOpenedBtn); selectRow.style.justifyContent = 'space-between';
  const viewHint = el('p', 'cr-hint', 'İşaretleyip aşağıdan istek gönder ya da profili açıp Takip Et\'e kendin bas; istek listeye eklenir. Ctrl ile açtıysan "istek gönderdim"e bas.');
  results.append(viewHint, row(hideLabel, forgetBtn), selectRow, list);
  const foot = el('footer', 'cr-foot'); foot.append(row(openBtn, groupInput), sendRow);   // düğmeler kısa ekranda da görünsün diye kaydırılan alanın dışında
  results.style.overflow = 'visible';

  const makeTabs = (names, onPick) => {
    const bar = el('div', 'cr-tabs');
    return [bar, names.map((name) => { const b = button('cr-tab', ''); b.onclick = () => onPick(name); bar.append(b); return [name, b]; })];
  };
  const [modeTabs, modeButtons] = makeTabs(['post', 'likers', 'followers', 'following', 'requests'], (name) => {
    if (name === mode) return;
    mode = name;
    if (jobs[name] && !running) {
      job = jobs[name];
      if (hideInput.checked) for (const person of job.people.values()) if (opened.has(person.id)) person.selected = false;   // öbür sekmede açılmış olabilir
    }
    if (!running && !working) { setStatus('Hazır'); setWarn(''); }
    list.scrollTop = 0;
    render();
  });
  const [viewTabs, viewButtons] = makeTabs(['public', 'private'], (name) => { view = name; list.scrollTop = 0; render(); });

  const requestBox = el('div', 'cr-body'); requestBox.style.padding = '0'; requestBox.style.overflow = 'visible';
  const requestHint = el('p', 'cr-hint', 'Bu liste yalnız bu tarayıcıda durur; site verilerini silersen kaybolur. Arada bir adresleri kopyalayıp sakla.');
  const requestList = el('div', 'cr-list');
  const nameInput = el('input', 'cr-name'); nameInput.type = 'text'; nameInput.placeholder = 'Kullanıcı adı veya profil adresi'; nameInput.setAttribute('aria-label', 'Listeye eklenecek kullanıcı adı veya profil adresi');
  const addBtn = button('cr-btn', 'Ekle');
  const checkBtn = button('cr-btn cr-btn--primary cr-grow', '');
  const copyBtn = button('cr-btn', 'Adresleri kopyala');
  requestBox.append(requestHint, requestList, row(nameInput, addBtn), row(checkBtn, copyBtn));

  const countRow = row(countLabel, countInput), runRow = row(startBtn, stopBtn);
  body.append(modeTabs, hint, targetRow, countRow, repliesLabel, runRow, meta, progress, warn, viewTabs, results, requestBox);
  box.append(head, body, foot);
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
    link.addEventListener('click', (e) => {
      if (!person.isPrivate || e.ctrlKey || e.metaKey || e.shiftKey) { markOpened(); return; }
      if (openProfile(person)) { e.preventDefault(); saveOpened(); setTimeout(render); } else markOpened();   // gizli profil sekmesi izlenebilsin
    });
    link.addEventListener('auxclick', (e) => { if (e.button === 1) markOpened(); });
    const text = el('span', 'cr-text', person.text); text.title = person.text;
    info.append(link, text);
    line.append(check, avatar, info);
    if (person.isPrivate) {
      if (isWaiting(person)) {
        const back = button('cr-link', 'Geri çek');
        back.title = 'Takip isteğini Instagram\'dan geri çeker';
        back.disabled = running || working;
        back.onclick = () => withdraw(person.username);
        line.append(el('span', 'cr-tag', 'istek gönderildi'), back);
        check.disabled = true;
        return line;
      }
      if (requests.get(person.username)?.status === 'accepted') line.append(el('span', 'cr-tag', 'kabul etti ✓'));
      else {
        const sent = button('cr-link', 'istek gönderdim');
        sent.onclick = () => { addRequest(person.username); opened.add(person.id); person.selected = false; saveOpened(); render(); };
        line.append(sent);
      }
    } else if (person.isPrivate === null) line.append(el('span', 'cr-tag', 'gizliliği bilinmiyor'));
    if (opened.has(person.id)) line.append(el('span', 'cr-tag', 'açıldı'));
    return line;
  }

  function requestRow(request) {
    const line = el('div', 'cr-person');
    const info = el('div', 'cr-info');
    const link = el('a', '', request.username);
    link.href = profileURL(request); link.target = '_blank'; link.rel = 'noopener'; link.title = link.href;
    const days = Math.floor((Date.now() - request.sentAt) / 86400000);
    const age = days < 1 ? 'bugün eklendi' : `${days} gündür bekliyor`;
    info.append(link, el('span', 'cr-text', request.status === 'accepted' ? 'Kabul etti ✓' : request.status === 'none' ? 'Bekleyen istek yok' : age));
    line.append(info);
    if (request.status === 'waiting') {
      const back = button('cr-link', 'Geri çek');
      back.disabled = running || working;
      back.onclick = () => withdraw(request.username);
      line.append(back);
    }
    const remove = button('cr-link', 'Listeden sil');
    remove.title = 'Yalnız bu listeden siler, isteği geri çekmez';
    remove.onclick = () => {
      if (request.status === 'waiting' && !confirm('Yalnız listeden silinir, takip isteği geri çekilmez. Silinsin mi?')) return;
      requests.delete(request.username); saveRequests(); render();
    };
    line.append(remove);
    return line;
  }

  function renderRequests() {
    const items = [...requests.values()].sort((a, b) => a.sentAt - b.sentAt);   // en eski istek en üstte
    const waiting = items.filter((q) => q.status === 'waiting').length;
    const scroll = requestList.scrollTop;
    requestList.replaceChildren(...(items.length ? items.map(requestRow) : [el('p', 'cr-hint', 'Henüz istek yok. Gizli bir profil açıp Takip Et\'e bas veya aşağıdan ekle.')]));
    if (!items.length) requestList.firstChild.style.padding = '10px';
    requestList.scrollTop = scroll;
    checkBtn.disabled = running || working || !waiting;
    checkBtn.textContent = `Durumlara bak (${waiting})`;
    copyBtn.disabled = !items.length;
  }

  function renderButtons() {
    const waiting = waitingPeople().length;
    const next = Math.min(waiting, groupSize());
    openBtn.disabled = !waiting;
    openBtn.textContent = waiting ? `Sıradaki ${next} profili aç (${waiting} seçili)` : 'Açılacak seçili profil yok';
    selectBtn.textContent = waiting ? 'Seçimi kaldır' : 'Hepsini seç';
    const targets = sendable(), marked = viewPeople().filter((p) => p.isPrivate && p.selected && !isWaiting(p)).length;
    const armedNow = armed !== '' && armed === targets.map((p) => p.username).join();
    if (!armedNow) armed = '';
    sendRow.hidden = view !== 'private';
    sendBtn.disabled = running || working || !marked;
    sendBtn.textContent = armedNow ? `Onayla: ${targets.length} istek gönder` : targets.length ? `Seçili ${targets.length} gizli hesaba istek gönder` : marked ? 'Bugünlük istek sınırı doldu' : 'İstek göndermek için kişi seç';
    sendBtn.classList.toggle('cr-btn--primary', armedNow);
    const again = openedPeople();
    selectOpenedBtn.disabled = !again.length;
    selectOpenedBtn.textContent = again.length && again.every((p) => p.selected) ? 'Açılanları bırak' : `Açılanları da seç (${again.length})`;
  }

  function render() {
    if (destroyed) return;
    const all = [...job.people.values()];
    const shown = visiblePeople();
    const publicCount = all.filter((p) => p.isPrivate === false).length;
    const privateCount = all.filter((p) => p.isPrivate === true).length;
    const unknownCount = all.length - publicCount - privateCount;
    countText.textContent = all.length ? `${publicCount} açık, ${privateCount} gizli` + (unknownCount ? `, ${unknownCount} bilinmiyor` : '') : 'Henüz kişi yok';
    const canContinue = hasMore();
    const source = currentSource();
    const samePost = job.started && job.key === source?.key;
    const friends = !onPost(job.kind), likers = job.kind === 'likers', onRequests = mode === 'requests';
    sourceText.textContent = onRequests ? 'Gönderdiğin takip istekleri' : friends ? (source ? `Kaynak: @${source.key} ${job.kind === 'followers' ? 'takipçileri' : 'takip ettikleri'}` : 'Kullanıcı adı yaz veya profil aç') : source ? `Kaynak: bu gönderi${likers ? 'yi beğenenler' : 'nin yorumcuları'}` : 'Bir gönderi aç';
    countLabel.textContent = friends ? `Kaç kişi toplansın? (boş = ${FOLLOWER_LIMIT})` : 'Kaç kişi toplansın? (boş = hepsi)';
    countInput.placeholder = friends ? String(FOLLOWER_LIMIT) : 'hepsi';
    countRow.hidden = countText.hidden = onRequests;
    hint.hidden = onRequests || all.length > 0;   // liste gelince yer açılsın
    targetRow.hidden = onRequests || !friends;
    repliesLabel.hidden = onRequests || friends || likers;
    startBtn.hidden = onRequests;
    runRow.hidden = onRequests && !running && !working;
    progress.hidden = onRequests || !job.started;
    progress.textContent = friends
      ? `@${job.key}: ${job.people.size} ${job.kind === 'followers' ? 'takipçi' : 'takip edilen kişi'} listelendi.` + (job.limited ? ' Instagram bu listenin yalnız bir bölümünü gösteriyor.' : '')
      : likers ? `Instagram ${job.received} beğenen verdi` + (job.limited ? `, gönderide ${job.total} beğeni var. Kalanını göstermiyor; burada olmayan biri de beğenmiş olabilir.` : '. Çok beğenilen gönderilerde liste eksik olabilir.')
      : `${job.seenComments.size} yorum okundu` + (job.total ? ` (gönderide yanıtlarla birlikte ${job.total} yorum var).` : '.')
      + (running && !job.needScroll ? ' Okuma arka planda sürüyor: sayfadaki liste kaymaz, yeni kişiler bu panele eklenir.' : '');
    startBtn.disabled = running || working || (samePost && !canContinue);
    startBtn.textContent = running ? 'Toplanıyor…' : samePost && canContinue ? 'Devam et' : 'Başlat';
    stopBtn.disabled = !running && !working;
    countInput.disabled = repliesInput.disabled = targetInput.disabled = running;
    const modeLabels = { post: 'Yorumcular', likers: 'Beğenenler', followers: 'Takipçiler', following: 'Takip ettikleri', requests: `İsteklerim (${requests.size})` };
    for (const [name, b] of modeButtons) {
      b.textContent = modeLabels[name];
      b.setAttribute('aria-pressed', String(mode === name));
      b.disabled = running && name !== 'requests' && name !== job.kind;   // aynı anda yalnız biri çalışır
      b.title = b.disabled ? 'Önce çalışan taramayı durdur' : '';
    }
    const viewLabels = { public: `Açık (${publicCount + unknownCount})`, private: `Gizli (${privateCount})` };
    for (const [name, b] of viewButtons) { b.textContent = viewLabels[name]; b.setAttribute('aria-pressed', String(view === name)); }
    viewHint.hidden = view !== 'private';
    viewTabs.hidden = results.hidden = foot.hidden = onRequests || !all.length;
    requestBox.hidden = !onRequests;
    renderRequests();
    const scroll = list.scrollTop;
    list.replaceChildren(...(shown.length ? shown.map(personRow) : [el('p', 'cr-hint', viewPeople().length ? 'Buradaki profillerin hepsini daha önce açmışsın.' : 'Henüz profil bulunmadı.')]));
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
  function close() { destroyed = true; stop(); clearInterval(postWatch); clearInterval(tabWatch); box.remove(); style.remove(); delete window.__commentReview; }

  startBtn.onclick = start;
  stopBtn.onclick = () => { setStatus('Durduruluyor…'); stop(); };
  xBtn.onclick = close;
  openBtn.onclick = openGroup;
  sendBtn.onclick = sendRequests;
  groupInput.oninput = renderButtons;
  hideInput.onchange = () => { if (hideInput.checked) for (const person of openedPeople()) person.selected = false; render(); };   // gizlenen kişi seçili kalmasın
  repliesInput.onchange = render;
  targetInput.oninput = render;
  targetInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') startBtn.click(); });
  selectBtn.onclick = () => { const select = !waitingPeople().length; for (const person of viewPeople()) person.selected = select && !opened.has(person.id); render(); };
  selectOpenedBtn.onclick = () => {
    const people = openedPeople(), select = !people.every((p) => p.selected);
    for (const person of people) person.selected = select;
    if (select) hideInput.checked = false;   // seçilenler listede görünsün
    render();
  };
  forgetBtn.onclick = () => { if (confirm('Daha önce açtığın profillerin kaydı silinsin mi?')) { for (const person of job.people.values()) if (opened.has(person.id)) person.selected = person.isPrivate !== true; opened.clear(); saveOpened(); render(); } };
  checkBtn.onclick = checkRequests;
  addBtn.onclick = () => {
    const username = parseUsername(nameInput.value);
    if (!username) { setWarn('Kullanıcı adını veya profil adresini yaz.'); return; }
    addRequest(username);
    nameInput.value = '';
    setWarn('');
    render();
  };
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addBtn.click(); });
  copyBtn.onclick = async () => {
    const text = [...requests.values()].map((q) => profileURL(q)).join('\n');
    try { await navigator.clipboard.writeText(text); setStatus(`${requests.size} adres kopyalandı`); } catch { setWarn('Panoya kopyalanamadı. Sayfaya bir kez tıklayıp tekrar dene.'); }
  };
  // Paneldeki tuşlar Instagram'ın klavye kısayollarını (gönderi değiştirme gibi) tetiklemesin
  for (const type of ['keydown', 'keyup', 'keypress']) box.addEventListener(type, (e) => e.stopPropagation());

  // Bir profildeyken Kimin? alanına o kişi gelir. Elle yazılan ad, başka bir profile geçilene kadar korunur.
  let autoTarget = '';
  function fillTarget(moved) {
    const profile = currentProfile() || '';
    const typed = targetInput.value.trim() !== '' && targetInput.value !== autoTarget;
    if ((typed && !(moved && profile)) || targetInput.value === profile) return false;
    targetInput.value = autoTarget = profile;
    return true;
  }
  fillTarget(true);

  // Kullanıcı başka sayfaya geçerse alan ve Başlat düğmesi yenilensin
  let lastPath = location.pathname;
  const postWatch = setInterval(() => {
    if (running || document.activeElement === targetInput) return;
    const moved = location.pathname !== lastPath;
    lastPath = location.pathname;
    if (fillTarget(moved) || moved) render();
  }, 1000);
  const tabWatch = setInterval(watchTabs, 1500);

  window.__commentReview = { kapat: close };
  render();
})();
