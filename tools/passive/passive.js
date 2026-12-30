/* Uyuyan Hesaplar 1.4.0: takip ettiklerinden uzun süredir gönderi paylaşmayanları bulur, seçtiklerini takipten çıkar.
   Kullanım: instagram.com'da giriş yapmışken bu kodu F12 > Console'a yapıştır, panelde Taramayı başlat'a bas.
   Şifre istemez; tarayıcında açık olan Instagram oturumuyla çalışan bir script'tir.
   Tarama hesabında hiçbir şeyi değiştirmez. Takipten çıkma yalnız seçtiğin kişilere, sen onaylayınca çalışır.
   İlerleme yalnız bu tarayıcıda saklanır; sekmeyi kapatsan da kaldığı yerden devam eder. */
(() => {
  "use strict";

  /* ---------- ayarlar ---------- */
  const DEFAULT_CUTOFF = "2026-11-01";     // son paylaşımı bu tarihten önce olan hesap pasif sayılır (panelden değişir)
  const TEST_LIMIT = 0;                    // deneme için: 10 yazılırsa yalnız listedeki ilk 10 profile bakılır; 0 = kapalı
  const DAILY_SCAN_LIMIT = 50;             // bir günde en çok kaç profile bakılsın (dolunca panelden o günlük artırılabilir)
  const DAILY_UNFOLLOW_LIMIT = 100;        // bir günde en çok kaç kişi takipten çıkarılsın
  const MAX_MORE = 500;                    // panelden bir seferde en çok bu kadar eklenebilir
  const T = {
    listDelay: [1500, 3300],               // takip listesi sayfaları arası
    listBreakEvery: 7, listBreak: [10000, 15000],
    profileDelay: [12000, 20000],            // iki profil arası
    profileBreakEvery: 10, profileBreak: [120000, 180000],
    unfollowDelay: [4000, 4800],           // iki takipten çıkma arası
    unfollowBreakEvery: 5, unfollowBreak: [300000, 330000],
  };
  const COOLDOWN = { rate: 60 * 60 * 1000, blocked: 3 * 60 * 60 * 1000 };  // Instagram durdurunca bu süre dolmadan başlamaz
  const STORY_LIFE = 24 * 60 * 60 * 1000;      // hikâye bu kadar yayında kalır
  const RECHECK_AFTER = 24 * 60 * 60 * 1000;   // sonuç bundan eskiyse çıkarmadan önce son paylaşıma yeniden bakılır
  const PAGE_SIZE = 50;                    // takip listesinde istek başına kişi; Takip Etmeyenler aracıyla aynı
  const POSTS_PER_CHECK = 12;
  const MAX_PINNED = 3;                    // Instagram en çok 3 gönderi sabitletir
  const MAX_FAILS = 3;                     // üst üste bu kadar takipten çıkma başarısız olursa dur
  const MAX_UNREAD = 3;                    // üst üste bu kadar profil okunamazsa dur
  const MAX_EMPTY_PAGES = 10;

  const ID = "ph-panel";
  const APP_ID = "936619743392459", ASBD_ID = "129477";
  const HEADERS = { "x-ig-app-id": APP_ID, "x-asbd-id": ASBD_ID, "x-requested-with": "XMLHttpRequest" };
  const UNFOLLOW_DOC_ID = "27789106940691111", UNFOLLOW_NAME = "usePolarisUnfollowMutation";
  // Instagram'ın profil sayfasındaki gönderi ve profil sorguları. Numara ve ek değişkenler önce sayfadan okunur; bulunmazsa bunlar kullanılır.
  const POSTS_NAME = "PolarisProfilePostsQuery", POSTS_DOC_ID = "40778511785128035";
  const POSTS_FLAGS = { ProductTagIndicatorEnabled: true, LinksInMediaEnabled: true, MultiCaptionCarouselEnabled: false, ShortDramaEnabled: true, FeaturesViewCountEnabled: false,
    SEOIsCrawler: false, ThreadsStyleCommentsEnabled: false, ReelsRecoDebugOverlayEnabled: false, IsMobileWeb: false };
  const PROFILE_NAME = "PolarisProfilePageContentQuery", PROFILE_DOC_ID = "29442174885450179";
  const PROFILE_FLAGS = { CASB976ProfileEnabled: false, CannesGuardianExperienceEnabled: true, LegalReportEnabled: false, ProfileInformTreatmentBannerEnabled: false,
    ProfileRingsGradientEnabled: true, RepostsConsumptionEnabled: false, ShortDramaEnabled: true, WebSchoolsEnabled: false };
  const LIMIT_TEXT = /rate.?limit|too many requests|wait a few minutes|try again later|birkaç dakika/i;
  const WARNING_TEXT = /feedback_required|checkpoint_required|challenge_required|action_blocked/i;

  if (location.hostname !== "www.instagram.com") { alert("Önce https://www.instagram.com sayfasını aç, sonra kodu yeniden yapıştır."); return; }
  const getCookie = (name) => { const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : null; };
  const viewerId = getCookie("ds_user_id");
  if (!viewerId) { alert("Instagram'da giriş yapmamışsın. Giriş yap, sonra kodu yeniden yapıştır."); return; }
  if (window.__pasifHesaplar) window.__pasifHesaplar.close();

  /* ---------- kayıt ---------- */
  // Liste bir kez yazılır, sonuçlar her profilden sonra. Hesap değişirse kayıtlar karışmasın diye anahtarda hesap numarası var.
  const key = (name) => `ph_${name}_${viewerId}`;
  const load = (name, fallback) => { try { return JSON.parse(localStorage.getItem(key(name))) ?? fallback; } catch { return fallback; } };
  let saveFailed = false;
  function save(name, value) {
    try { localStorage.setItem(key(name), JSON.stringify(value)); } catch { saveFailed = true; }
  }
  // list: { users: [{ id, username, fullName, isPrivate }], cursor, done }
  let list = load("list", null) || { users: [], cursor: "", done: false };
  // results: kimlik -> { s: "ok" | "none" | "unread", t: son paylaşım (ms), c: bakıldığı zaman, r: okunamama nedeni }
  let results = load("results", {});
  for (const id in results) if (results[id].r === "HTTP 404") delete results[id];   // ilk sürümün kapanmış adresten okuyamadıkları
  const settings = { cutoff: DEFAULT_CUTOFF, keep: [], ...load("settings", {}) };
  const keep = new Set(settings.keep);
  const saveSettings = () => save("settings", { cutoff: settings.cutoff, keep: [...keep] });
  const today = () => new Date().toDateString();
  const countToday = (name) => { const c = load(name, null); return c?.day === today() ? Number(c.n) || 0 : 0; };
  const addToday = (name) => save(name, { day: today(), n: countToday(name) + 1 });

  // Kullanıcı sınır dolunca adet yazıp devam ederse o günün sınırı yükselir; ertesi gün yine DAILY_SCAN_LIMIT olur.
  const scanLimit = () => { const more = load("more", null); return more?.day === today() ? Math.max(DAILY_SCAN_LIMIT, Number(more.n) || 0) : DAILY_SCAN_LIMIT; };
  const scanFull = () => countToday("scans") >= scanLimit();

  /* ---------- durum ---------- */
  const avatars = new Map(Object.entries(load("pics", {})));   // kimlik -> resim adresi; adresler birkaç günde geçersizleşir, liste okundukça ve profile bakıldıkça yenilenir
  const stories = new Map(Object.entries(load("stories", {})));   // kimlik -> son hikâyenin zamanı (ms); yalnız yayında olanlar tutulur
  const selected = new Set();
  let tab = "passive", search = "", running = "", stopped = false, destroyed = false, confirming = false, switching = false;
  let lastKind = "scan", status = "Hazır", warning = "", log = null, wake = null, request = null, webTokens = null;

  class StopError extends Error {}         // Instagram sınır koydu veya uyardı: hemen dur, kendiliğinden deneme
  class ReadError extends Error {}         // yalnız bu hesap okunamadı

  const cutoffTime = () => new Date(settings.cutoff + "T00:00:00").getTime();

  // Kural: sabitlenenler ne kadar eski olursa olsun, en yeni gönderinin tarihi sınırdan önceyse hesap pasiftir.
  function classify(user) {
    const r = results[user.id];
    if (!r) return "pending";
    if (keep.has(user.id)) return "keep";
    if (r.s === "none") return "none";
    if (r.s !== "ok" || !(r.t > 0)) return "unread";
    return r.t < cutoffTime() ? "passive" : "active";
  }
  function groups() {
    const g = { passive: [], none: [], unread: [], keep: [], active: [], pending: [] };
    for (const user of inScope()) g[classify(user)].push(user);
    g.passive.sort((a, b) => results[a.id].t - results[b.id].t || a.username.localeCompare(b.username));
    for (const name of ["none", "unread", "keep"]) g[name].sort((a, b) => a.username.localeCompare(b.username));
    return g;
  }
  // Denemede hep aynı ilk kişilere bakılır; biri takipten çıkınca yerine yenisi alınmaz.
  function inScope() {
    if (!TEST_LIMIT) return list.users;
    let ids = load("test", null);
    if (!ids) { ids = list.users.slice(0, TEST_LIMIT).map((u) => u.id); if (listReady()) save("test", ids); }
    return list.users.filter((u) => ids.includes(u.id));
  }
  const listReady = () => list.done || Boolean(TEST_LIMIT && !list.refresh && list.users.length >= TEST_LIMIT);
  // Adresler uzun olduğu için yalnız listede görünenlerinki saklanır. Resim ilerlemeden önemsizdir; yer yoksa sessizce vazgeçilir.
  function savePics() {
    const shown = list.users.filter((u) => avatars.get(u.id) && !["pending", "active"].includes(classify(u)));
    try { localStorage.setItem(key("pics"), JSON.stringify(Object.fromEntries(shown.map((u) => [u.id, avatars.get(u.id)])))); } catch { /* resimsiz de çalışır */ }
  }
  // Hikâye zamanı liste, gönderi ve profil yanıtlarında zaten gelir; ayrı istek atılmaz, hikâye açılmaz.
  const hasStory = (user) => Date.now() - (stories.get(user.id) || 0) < STORY_LIFE;
  function setStory(id, raw) {
    if (raw?.latest_reel_media === undefined) return;   // alan gelmediyse bilinen değer kalsın
    const time = Math.max(Number(raw.latest_reel_media) || 0, Number(raw.latest_besties_reel_media) || 0) * 1000;
    const before = hasStory({ id });
    if (Date.now() - time < STORY_LIFE) stories.set(id, time); else stories.delete(id);
    if (!before && hasStory({ id })) selected.delete(id);   // işaretlendikten sonra hikâye paylaşmış; yeniden karar verilsin
  }
  const saveStories = () => save("stories", Object.fromEntries([...stories].filter(([id]) => hasStory({ id }))));
  const setPic = (id, url) => { if (/^https:/.test(url || "")) avatars.set(id, url); };
  const canSelect = (name) => name === "passive" || name === "none";
  const matches = (user) => !search || `${user.username} ${user.fullName}`.toLocaleLowerCase("tr").includes(search);
  const visible = (g) => g[tab].filter(matches);
  const chosen = (g) => [...g.passive, ...g.none].filter((u) => selected.has(u.id));   // iki sekmenin işaretlileri birlikte çıkarılır

  /* ---------- bekleme ---------- */
  const between = ([min, max]) => min + Math.random() * (max - min);
  async function pause(range, label) {
    const until = Date.now() + between(range);
    while (!stopped && Date.now() < until) {
      setStatus(`${label} ${Math.ceil((until - Date.now()) / 1000)} sn`);
      await new Promise((resolve) => { wake = resolve; setTimeout(resolve, Math.min(1000, Math.max(0, until - Date.now()))); });
    }
    wake = null;
  }

  /* ---------- Instagram istekleri ---------- */
  // Son bir saatte giden istekler: sınır gelince hangi istekte ve kaçıncıda geldiği yazılabilsin.
  function countRequest(source) {
    const hour = load("requests", []).filter(([time]) => Date.now() - time < 60 * 60 * 1000);
    hour.push([Date.now(), source]);
    save("requests", hour);
  }
  function requestNote() {
    const hour = load("requests", []), counts = {};
    for (const [, source] of hour) counts[source] = (counts[source] || 0) + 1;
    return hour.length ? `\nSınır şu istekte geldi: ${hour[hour.length - 1][1]}. Aracın son 1 saatteki istekleri: ${Object.entries(counts).map(([name, n]) => `${name} ${n}`).join(", ")}.` : "";
  }
  function limitError(kind, code) {
    save("until", Date.now() + COOLDOWN[kind]);
    const error = new StopError(kind === "rate"
      ? `Instagram hız sınırı koydu, araç durdu. En az 1 saat bekle, sonra kaldığı yerden devam et. (${code})${requestNote()}`
      : `Instagram bir uyarı verdi, araç durdu. Instagram'ı açıp uyarıya bak ve en az 3 saat bekle. (${code})${requestNote()}`);
    error.limit = true;
    return error;
  }
  // Yanıtta sınır, uyarı veya oturum sorunu varsa durdurur. Hem okumada hem takipten çıkmada kullanılır.
  function assertAllowed(httpStatus, json, text) {
    const message = [json?.message, json?.error_type, json?.errorSummary, json?.errors && JSON.stringify(json.errors), json ? "" : text.slice(0, 300)].filter(Boolean).join(" ");
    const code = `HTTP ${httpStatus}`;
    if (json?.challenge || json?.checkpoint_url || json?.feedback_required || json?.spam || WARNING_TEXT.test(message)) throw limitError("blocked", code);
    if (httpStatus === 429 || LIMIT_TEXT.test(message)) throw limitError("rate", code);
    if (httpStatus === 401 || json?.require_login || /login_required/i.test(message)) throw new StopError("Instagram oturumu kapanmış görünüyor. Giriş yapıp kodu yeniden yapıştır; tarama kaldığı yerden devam eder.");
    if (httpStatus === 403) throw limitError("blocked", code);
    return message;
  }
  async function getJSON(path, source, options = {}) {
    countRequest(source);
    request = new AbortController();
    let response, text;
    try {
      response = await fetch(path, { credentials: "include", headers: HEADERS, ...options, signal: request.signal });
      text = await response.text();
    } catch (error) {
      if (stopped) throw error;
      throw new StopError("Bağlantı koptu. İnterneti kontrol edip devam et.");
    }
    let json = null;
    try { json = JSON.parse(text.replace(/^for \(;;\);/, "")); } catch { /* aşağıda ele alınır */ }
    const message = assertAllowed(response.status, json, text);
    if (response.redirected && /\/accounts\/login/.test(response.url)) throw new StopError("Instagram giriş sayfasına yönlendirdi. Giriş yapıp kodu yeniden yapıştır.");
    if (response.status >= 500) throw new StopError(`Instagram şu an yanıt vermiyor, araç durdu. Biraz sonra devam et. (HTTP ${response.status})`);
    if (!response.ok || !json || (json.status && json.status !== "ok") || json.error || (json.errors && !json.data)) throw new ReadError(`HTTP ${response.status}${json && message ? " · " + message.slice(0, 160) : ""}`);
    return json;
  }

  async function readFollowing() {
    let page = 0, empty = 0;
    const known = new Set(list.users.map((u) => u.id)), cursors = new Set();
    while (!stopped && !listReady()) {
      if (page) await pause(page % T.listBreakEvery === 0 ? T.listBreak : T.listDelay, "Takip listesi okunuyor, bekleniyor:");
      if (stopped) return;
      setStatus(`Takip listesi okunuyor: ${list.users.length} kişi`);
      const data = await getJSON(`/api/v1/friendships/${viewerId}/following/?count=${PAGE_SIZE}${list.cursor ? "&max_id=" + encodeURIComponent(list.cursor) : ""}`, "takip listesi");
      if (!Array.isArray(data.users)) throw new StopError("Takip listesi okunamadı. Instagram yanıt yapısını değiştirmiş olabilir.");
      for (const raw of data.users) {
        const id = String(raw.pk || raw.pk_id || raw.id || ""), username = String(raw.username || "");
        if (!/^\d+$/.test(id) || !/^[A-Za-z0-9._]{1,30}$/.test(username)) continue;
        setPic(id, raw.profile_pic_url); setStory(id, raw);
        if (known.has(id)) continue;
        known.add(id);
        list.users.push({ id, username, fullName: String(raw.full_name || ""), isPrivate: Boolean(raw.is_private) });
      }
      empty = data.users.length ? 0 : empty + 1;
      if (empty > MAX_EMPTY_PAGES) throw new StopError("Instagram takip listesinde boş sayfalar gönderiyor, araç durdu. Birkaç saat sonra devam et.");
      const next = data.next_max_id ? String(data.next_max_id) : "";
      list.done = !next || cursors.has(next);
      cursors.add(next);
      list.cursor = list.done ? "" : next;
      if (list.done) delete list.refresh;
      page += 1;
      save("list", list);
      savePics(); saveStories();
      render();
    }
    if (page && !stopped) await pause(T.profileBreak, "Liste tamam, profillere geçmeden mola:");
  }

  // Son paylaşımı okur. Emin olunamayan her durum ReadError'dır; hesap pasif sayılmaz.
  async function readLastPost(user) {
    const { docId, flags } = pageQuery(POSTS_NAME, POSTS_DOC_ID, POSTS_FLAGS);
    const data = await getJSON("/api/graphql", "gönderi tarihi", await graphqlRequest(POSTS_NAME, docId, {
      data: { count: POSTS_PER_CHECK, include_reel_media_seen_timestamp: true, include_relationship_info: true, latest_besties_reel_media: true, latest_reel_media: true },
      username: user.username, ...flags,
    }));
    const feed = data.data?.xdt_api__v1__feed__user_timeline_graphql_connection;
    if (!Array.isArray(feed?.edges)) throw new ReadError(`gönderiler gelmedi${data.errors ? " · " + JSON.stringify(data.errors).slice(0, 160) : ""}`);
    if (!feed.edges.length) {
      await pause(T.profileDelay, `@${user.username} gönderi sayısı için bekleniyor:`);
      if (stopped) throw new StopError("Durduruldu");
      const profile = pageQuery(PROFILE_NAME, PROFILE_DOC_ID, PROFILE_FLAGS);
      const info = await getJSON("/api/graphql", "gönderi sayısı", await graphqlRequest(PROFILE_NAME, profile.docId, { enable_integrity_filters: true, id: user.id, render_surface: "PROFILE", ...profile.flags }))
        .catch((error) => {
          // Kişi "Okunamadı"ya geçer; yoksa her Devam et'te sıra yine ona gelir ve araç hep aynı yerde durur.
          if (error.limit) { results[user.id] = { s: "unread", c: Date.now(), r: "gönderi sayısı sorulurken sınır geldi" }; save("results", results); }
          throw error;
        });
      const found = info.data?.user;
      if (String(found?.pk || "") !== user.id || typeof found.media_count !== "number") throw new ReadError("gönderi sayısı gelmedi");   // boş yanıt "gönderi yok" demek olmayabilir; sayıyla doğrula
      setPic(user.id, found.profile_pic_url); setStory(user.id, found);
      if (found.media_count === 0) return { s: "none", c: Date.now() };
      throw new ReadError("gönderisi var ama Instagram göstermedi");
    }
    const items = feed.edges.map((edge) => edge?.node);
    // Sorgu kullanıcı adıyla yapılır; ad değişip başkasına geçtiyse gelen gönderiler bu kişinin değildir.
    if (!items.some((item) => [item?.user, ...(item?.coauthor_producers || [])].some((u) => String(u?.pk || "") === user.id))) throw new ReadError("gelen gönderiler bu hesaba ait değil, kullanıcı adı değişmiş olabilir");
    setPic(user.id, items.flatMap((item) => [item?.user, ...(item?.coauthor_producers || [])]).find((u) => String(u?.pk || "") === user.id && u.profile_pic_url)?.profile_pic_url);
    setStory(user.id, items.flatMap((item) => [item?.user, ...(item?.coauthor_producers || [])]).find((u) => String(u?.pk || "") === user.id && u.latest_reel_media !== undefined));
    const times = items.map((item) => Number(item?.taken_at) * 1000);
    if (times.some((t) => !(t > 0))) throw new ReadError("gönderi tarihi okunamadı");
    // En yeni tarih alındığı için baştaki eski sabit gönderiler sonucu bozmaz. Yalnız sabitler geldiyse karar verilemez.
    if (feed.page_info?.has_next_page !== false && times.length <= MAX_PINNED) throw new ReadError("yalnız sabit gönderiler geldi");
    return { s: "ok", t: Math.max(...times), c: Date.now() };
  }

  async function scanProfiles() {
    const queue = inScope().filter((u) => !results[u.id]);
    let done = 0, unread = 0;
    for (const user of queue) {
      if (scanFull()) { warning = `Bugünlük sınıra ulaşıldı (${scanLimit()} profil). İlerleme kaydedildi; yarın sürdür veya aşağıdaki adet kadar bugün devam et.`; return; }
      if (done) await pause(done % T.profileBreakEvery === 0 ? T.profileBreak : T.profileDelay, done % T.profileBreakEvery === 0 ? "Mola:" : "Sıradaki profil:");
      if (stopped) return;
      setStatus(`@${user.username} okunuyor`);
      addToday("scans");
      try { results[user.id] = await readLastPost(user); unread = 0; } catch (error) {
        if (!(error instanceof ReadError)) throw error;
        results[user.id] = { s: "unread", c: Date.now(), r: error.message };
        unread += 1;
      }
      if (destroyed) return;
      done += 1;
      save("results", results);
      savePics(); saveStories();
      render();
      if (unread >= MAX_UNREAD) throw new StopError(`Üst üste ${MAX_UNREAD} profil okunamadı, araç durdu. Instagram yanıt yapısını değiştirmiş veya seni sınırlamış olabilir. Son neden: ${results[user.id].r}`);
    }
  }

  /* ---------- takipten çıkma ---------- */
  function tokensFrom(html) {
    const fbDtsg = /"DTSGInitialData",\[\],\{"token":"([^"]+)"/.exec(html)?.[1] || /"dtsg":\{"token":"([^"]+)"/.exec(html)?.[1];
    const lsd = /"LSD",\[\],\{"token":"([^"]+)"/.exec(html)?.[1];
    return fbDtsg && lsd ? { fbDtsg, lsd, revision: /"client_revision":(\d+)/.exec(html)?.[1] || "" } : null;
  }
  async function getWebTokens() {
    if (webTokens) return webTokens;
    try {
      const fbDtsg = window.require("DTSGInitialData")?.token, lsd = window.require("LSD")?.token;
      if (fbDtsg && lsd) return webTokens = { fbDtsg, lsd, revision: String(window.require("SiteData")?.client_revision || "") };
    } catch { /* sayfanın kaynağından okunur */ }
    webTokens = tokensFrom(document.documentElement?.innerHTML || "");
    if (!webTokens) { try { webTokens = tokensFrom(await (await fetch("/", { credentials: "include" })).text()); } catch { /* aşağıda bildirilir */ } }
    return webTokens;
  }
  const jazoest = (token) => "2" + [...token].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  function pageQuery(name, fallbackId, fallbackFlags) {
    try {
      const { id, providedVariables } = window.require(name + ".graphql").params;
      if (/^\d+$/.test(id)) return { docId: id, flags: Object.fromEntries(Object.entries(providedVariables).map(([flag, v]) => [flag, v.get()])) };
    } catch { /* sorgu bu sayfada yüklü değil */ }
    return { docId: fallbackId, flags: Object.fromEntries(Object.entries(fallbackFlags).map(([flag, on]) => [`__relay_internal__pv__Polaris${flag}relayprovider`, on])) };
  }
  async function graphqlRequest(name, docId, variables) {
    const csrf = getCookie("csrftoken"), tokens = await getWebTokens();
    if (!csrf || !tokens) throw new StopError("Instagram oturum bilgisi sayfada bulunamadı. Sayfayı yenileyip kodu yeniden yapıştır.");
    const params = {
      av: viewerId, __d: "www", __user: "0", __a: "1", __comet_req: "7", fb_dtsg: tokens.fbDtsg, jazoest: jazoest(tokens.fbDtsg), lsd: tokens.lsd,
      fb_api_caller_class: "RelayModern", fb_api_req_friendly_name: name, server_timestamps: "true", doc_id: docId, variables: JSON.stringify(variables),
    };
    if (tokens.revision) { params.__rev = tokens.revision; params.__spin_r = tokens.revision; }
    return {
      method: "POST", credentials: "include", body: new URLSearchParams(params).toString(),
      headers: { "content-type": "application/x-www-form-urlencoded", "x-csrftoken": csrf, "x-fb-friendly-name": name, "x-fb-lsd": tokens.lsd, "x-ig-app-id": APP_ID, "x-asbd-id": ASBD_ID },
    };
  }
  function friendshipIn(node) {
    if (!node || typeof node !== "object") return undefined;
    if (node.friendship_status && typeof node.friendship_status === "object") return node.friendship_status;
    for (const value of Object.values(node)) { const found = friendshipIn(value); if (found) return found; }
    return undefined;
  }

  async function unfollow(user) {
    const options = await graphqlRequest(UNFOLLOW_NAME, UNFOLLOW_DOC_ID, { target_user_id: user.id, container_module: "profile", nav_chain: "PolarisProfilePostsTabRoot:profilePage:1:via_cold_start" });
    countRequest("takipten çıkma");
    addToday("unfollows");                 // yanıt gelmese de istek gitmiş olabilir
    let response, text;
    try {
      response = await fetch("/api/graphql", options);
      text = await response.text();
    } catch { throw new StopError(`Bağlantı koptu; @${user.username} takipten çıkmış olabilir, profilinden kontrol et.`); }
    let json = null;
    try { json = JSON.parse(text.replace(/^for \(;;\);/, "")); } catch { /* aşağıda ele alınır */ }
    const message = assertAllowed(response.status, json, text);
    if (!response.ok || !json || json.errors || json.error || json.status === "fail" || !json.data) return { ok: false, reason: message || `HTTP ${response.status}` };
    const relation = friendshipIn(json.data);
    if (relation?.following === false && !relation.outgoing_request) return { ok: true };
    if (relation?.following === true) return { ok: false, reason: "Instagram hâlâ takip ettiğini gösteriyor" };
    const check = await getJSON(`/api/v1/friendships/show/${user.id}/`, "takip durumu").catch((error) => { if (error instanceof ReadError) return {}; throw error; });
    if (check.following === false && !check.outgoing_request) return { ok: true };
    return { ok: false, reason: check.following === true ? "Instagram hâlâ takip ettiğini gösteriyor" : "sonuç doğrulanamadı" };
  }

  async function unfollowAll(people) {
    log = { ok: 0, skipped: [], failed: [], total: people.length };
    let fails = 0, actions = 0;
    for (const user of people) {
      if (stopped) return;
      if (countToday("unfollows") >= DAILY_UNFOLLOW_LIMIT) { warning = `Bugünlük takipten çıkma sınırına ulaşıldı (${DAILY_UNFOLLOW_LIMIT}). Kalanları yarın çıkarabilirsin.`; return; }
      if (actions) await pause(actions % T.unfollowBreakEvery === 0 ? T.unfollowBreak : T.unfollowDelay, actions % T.unfollowBreakEvery === 0 ? "Mola:" : "Sıradaki kişi:");
      if (stopped) return;
      actions += 1;
      setStatus(`${log.ok + log.skipped.length + log.failed.length + 1}/${log.total} @${user.username}`);
      if (Date.now() - results[user.id].c > RECHECK_AFTER) {
        const knownStory = hasStory(user);
        try { results[user.id] = await readLastPost(user); } catch (error) {
          if (!(error instanceof ReadError)) throw error;
          results[user.id] = { s: "unread", c: Date.now(), r: error.message };
        }
        save("results", results);
        saveStories();
        if (stopped) return;
        const newStory = !knownStory && hasStory(user);   // onaydan sonra görülen hikâye: kullanıcı bunu bilmeden onayladı
        if (newStory || !canSelect(classify(user))) {
          selected.delete(user.id);
          log.skipped.push(`@${user.username}: ${classify(user) === "active" ? "yeniden paylaşım yapmış" : canSelect(classify(user)) ? "şu an aktif hikâyesi var" : "son paylaşımı okunamadı"}`);
          render();
          continue;
        }
      }
      const outcome = await unfollow(user);
      if (outcome.ok) {
        fails = 0;
        log.ok += 1;
        selected.delete(user.id);
        list.users = list.users.filter((u) => u.id !== user.id);
        delete results[user.id];
        save("list", list);
        save("results", results);
      } else {
        fails += 1;
        log.failed.push(`@${user.username}: ${outcome.reason}`);
      }
      render();
      if (fails >= MAX_FAILS) throw new StopError(`Üst üste ${MAX_FAILS} kişi çıkarılamadı, araç durdu. Son neden: ${outcome.reason}`);
    }
  }

  /* ---------- çalıştırma ---------- */
  async function run(kind, task, keepLog = false) {
    if (running || destroyed) return;
    lastKind = kind;
    const until = Number(load("until", 0));
    if (until > Date.now()) { warning = `Instagram kısa süre önce durdurdu. Hesabını korumak için ${new Date(until).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} saatinden sonra devam et.`; render(); return; }
    running = kind; stopped = false; confirming = switching = false; warning = "";
    if (kind === "scan" && !keepLog) log = null;
    render();
    let failed = false;
    try { await task(); } catch (error) {
      if (!stopped) { failed = true; warning = error.message; console.warn("[pasif]", error); }
    }
    running = ""; switching = false;
    if (destroyed) return;
    const left = groups().pending.length;
    status = stopped ? "Durduruldu" : failed || warning ? "Durdu" : kind === "scan" ? (left || !listReady() ? "Yarıda kaldı" : TEST_LIMIT ? "Deneme bitti" : "Tarama bitti") : "Bitti";
    render();
  }
  const startScan = (keepLog = false) => run("scan", async () => { await readFollowing(); if (!stopped) await scanProfiles(); }, keepLog);
  async function startUnfollow() {
    const people = chosen(groups());       // onaylanan kişiler; tarama dururken değişmesin
    if (!people.length) return;
    await halt();
    if (!destroyed) await run("unfollow", () => unfollowAll(people));
  }
  // Tarama ve takipten çıkma aynı anda çalışmaz; biri başlarken öteki yarım işini bitirip durur.
  async function halt() {
    if (!running) return;
    stop(); setStatus("Durduruluyor…");
    while (running) await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const coolingDown = () => Number(load("until", 0)) > Date.now();
  async function continueScan() {
    const unfollowing = running === "unfollow";
    if (unfollowing) {
      if (!switching) { switching = true; render(); return; }   // ilk basış yalnız uyarır
      await halt();
      if (destroyed) return;
    } else if (coolingDown() && warning) { save("until", 0); warning = ""; }   // uyarıyı gördü, yine de istedi
    if (listReady() && scanFull()) scanMore(unfollowing); else startScan(unfollowing);   // sınır doluyken düz devam hemen yine dururdu
  }
  function stop() { stopped = true; request?.abort(); wake?.(); }

  /* ---------- panel ---------- */
  const style = document.createElement("style");
  style.textContent = `
  #${ID}, #${ID} * { box-sizing: border-box; }
  #${ID} { position: fixed; right: 16px; bottom: 16px; width: 420px; max-width: calc(100vw - 24px); max-height: calc(100vh - 32px); z-index: 2147483647; display: flex; flex-direction: column;
    background: #161513; color: #f7f4ef; border: 1px solid rgba(247,244,239,.12); border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,.45); color-scheme: dark; overflow: hidden; text-align: left;
    font: 13px/1.45 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
  #${ID} [hidden] { display: none !important; }
  #${ID} button, #${ID} input { font: inherit; color: inherit; margin: 0; min-width: 0; }
  #${ID} :focus-visible { outline: 2px solid #f0508a; outline-offset: 1px; }
  #${ID} p { margin: 0; }
  #${ID} .ph-head { flex: none; display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid rgba(247,244,239,.1); cursor: grab; user-select: none; touch-action: none; }
  #${ID} .ph-dot { width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5); }
  #${ID} .ph-title { flex: 1; font-size: 14px; font-weight: 600; }
  #${ID} .ph-x { width: 28px; height: 28px; border: 0; border-radius: 6px; background: transparent; color: #9a948a; cursor: pointer; font-size: 16px; }
  #${ID} .ph-top, #${ID} .ph-foot { flex: none; display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; }
  #${ID} .ph-foot { border-top: 1px solid rgba(247,244,239,.1); }
  #${ID} .ph-row { display: flex; align-items: center; gap: 8px; }
  #${ID} .ph-row > .ph-grow { flex: 1 1 auto; }
  #${ID} .ph-muted { color: #9a948a; font-size: 12px; }
  #${ID} .ph-warn { color: #f0b450; font-size: 12px; white-space: pre-line; max-height: 110px; overflow-y: auto; }
  #${ID} .ph-input { height: 34px; padding: 0 10px; background: #201e1a; border: 1px solid rgba(247,244,239,.12); border-radius: 8px; }
  #${ID} .ph-btn { height: 34px; padding: 0 14px; border: 1px solid rgba(247,244,239,.12); border-radius: 8px; background: #201e1a; cursor: pointer; font-weight: 600; white-space: nowrap; }
  #${ID} .ph-btn:hover:not(:disabled) { background: #2b2823; }
  #${ID} button:disabled { opacity: .4; cursor: not-allowed; }
  #${ID} .ph-main { background: #f0508a; border-color: #f0508a; color: #161513; }
  #${ID} .ph-main:hover:not(:disabled) { background: #ff6b9d; }
  #${ID} .ph-danger { background: #b3251c; border-color: #b3251c; color: #fff; }
  #${ID} .ph-danger:hover:not(:disabled) { background: #c93126; }
  #${ID} .ph-link { border: 0; padding: 0; background: none; color: #9a948a; font-size: 12px; text-decoration: underline; cursor: pointer; }
  #${ID} .ph-bar { height: 4px; border-radius: 4px; background: #2b2823; overflow: hidden; }
  #${ID} .ph-bar > div { height: 100%; background: #f0508a; }
  #${ID} .ph-tabs { display: flex; gap: 4px; padding: 3px; background: #201e1a; border-radius: 9px; }
  #${ID} .ph-tab { flex: 1 1 auto; height: 28px; padding: 0 6px; border: 0; border-radius: 7px; background: transparent; color: #9a948a; cursor: pointer; font-size: 12px; font-weight: 500; white-space: nowrap; }
  #${ID} .ph-tab[aria-pressed="true"] { background: #39352e; color: #f7f4ef; }
  #${ID} .ph-list { flex: 1 1 auto; min-height: 90px; overflow-y: auto; border-top: 1px solid rgba(247,244,239,.1); }
  #${ID} .ph-person { display: flex; align-items: center; gap: 10px; padding: 7px 14px; border-bottom: 1px solid rgba(247,244,239,.06); }
  #${ID} .ph-person input { flex: none; width: 15px; height: 15px; accent-color: #f0508a; cursor: pointer; }
  #${ID} .ph-person img { flex: none; width: 32px; height: 32px; border-radius: 50%; background: #2b2823; object-fit: cover; }
  #${ID} .ph-person img.ph-ring { outline: 2px solid #f0508a; outline-offset: 2px; }
  #${ID} .ph-story { color: #ff8db5; font-size: 12px; font-weight: 600; }
  #${ID} .ph-info { flex: 1 1 auto; min-width: 0; }
  #${ID} .ph-info > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #${ID} .ph-info a { color: #f7f4ef; font-weight: 600; text-decoration: none; }
  #${ID} .ph-info a:hover { text-decoration: underline; }
  #${ID} .ph-names { max-height: 90px; overflow-y: auto; }`;
  document.head.append(style);

  const el = (tag, cls = "", text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, onclick) => { const b = el("button", cls, text); b.type = "button"; b.onclick = onclick; return b; };
  const row = (...children) => { const r = el("div", "ph-row"); r.append(...children); return r; };

  const box = el("section"); box.id = ID; box.setAttribute("aria-label", "Uyuyan Hesaplar");
  const head = el("header", "ph-head");
  const closeBtn = button("ph-x", "✕", close); closeBtn.setAttribute("aria-label", "Kapat");
  head.append(el("span", "ph-dot"), el("span", "ph-title", "Uyuyan Hesaplar"), closeBtn);
  const dateInput = el("input", "ph-input"); dateInput.type = "date"; dateInput.id = "ph-date"; dateInput.value = settings.cutoff;
  const dateLabel = el("label", "ph-grow", "Son paylaşımı bu tarihten önce olanlar:"); dateLabel.htmlFor = "ph-date";
  const scanBtn = button("ph-btn ph-main ph-grow", "", continueScan);
  const stopBtn = button("ph-btn", "Durdur", () => { stop(); setStatus("Durduruluyor…"); });
  const statusText = el("p", "ph-muted"); statusText.setAttribute("role", "status");
  const countText = el("p", "ph-muted");
  const bar = el("div", "ph-bar"), barFill = el("div"); bar.append(barFill);
  const warnText = el("p", "ph-warn"); warnText.setAttribute("role", "alert");
  const forceBtn = button("ph-btn", "Yine de başlat", () => {
    save("until", 0); warning = "";
    if (lastKind === "scan") startScan(); else { confirming = true; render(); }   // takipten çıkma yeniden onay ister
  });
  forceBtn.style.flex = "none";
  forceBtn.title = "Bekleme süresini atlar. Sınır sürüyorsa Instagram kısıtlamayı uzatabilir";
  const moreInput = el("input", "ph-input"); moreInput.type = "number"; moreInput.id = "ph-more"; moreInput.min = "1"; moreInput.max = String(MAX_MORE); moreInput.step = "1"; moreInput.value = String(DAILY_SCAN_LIMIT); moreInput.style.width = "76px";
  const moreLabel = el("label", "ph-grow", "Bugün kaç profile daha bakılsın?"); moreLabel.htmlFor = "ph-more";
  function scanMore(keepLog = false) {
    const n = Number(moreInput.value);
    if (!Number.isInteger(n) || n < 1 || n > MAX_MORE) { warning = `Adet 1 ile ${MAX_MORE} arasında bir tam sayı olmalı.`; render(); moreInput.focus(); return; }
    save("more", { day: today(), n: countToday("scans") + n });
    startScan(keepLog);
  }
  const moreBtn = button("ph-btn", "Bak", () => scanMore());
  moreBtn.title = "Art arda çok profile bakmak Instagram'ın hız sınırına takılma ihtimalini artırır";
  moreInput.oninput = () => render();
  moreInput.onkeydown = (e) => { if (e.key === "Enter") moreBtn.click(); };
  const moreRow = row(moreLabel, moreInput, moreBtn);
  const tabBar = el("div", "ph-tabs");
  const TABS = { passive: "Pasif", none: "Gönderisi yok", unread: "Okunamadı", keep: "Korunan", ...(TEST_LIMIT ? { active: "Aktif" } : {}) };
  const tabButtons = Object.keys(TABS).map((name) => { const b = button("ph-tab", "", () => { tab = name; confirming = false; listBox.scrollTop = 0; render(); }); tabBar.append(b); return [name, b]; });
  const searchInput = el("input", "ph-input ph-grow"); searchInput.type = "search"; searchInput.placeholder = "Ad veya kullanıcı adı ara"; searchInput.setAttribute("aria-label", searchInput.placeholder);
  const selectBtn = button("ph-link", "", () => {
    const shown = visible(groups()), pool = shown.filter((u) => !hasStory(u)), all = pool.every((u) => selected.has(u.id));   // aktif hikâyesi olan yalnız elle seçilir
    if (all) for (const u of shown) selected.delete(u.id); else for (const u of pool) selected.add(u.id);
    confirming = false; render();
  });
  const retryBtn = button("ph-link", "Yeniden dene", () => { for (const u of groups().unread) delete results[u.id]; save("results", results); startScan(); });
  const resetBtn = button("ph-link", "Baştan tara", () => {
    if (!confirm("Kayıtlı tarama silinip takip listen baştan okunsun mu? Korunanlar kalır.")) return;
    list = { users: [], cursor: "", done: false }; results = {}; stories.clear(); selected.clear(); log = null;
    save("list", list); save("results", results);
    startScan();
  });
  // Instagram listeyi bazen eksik verir. Bakılan kişiler ve tarihleri kalır, yalnız listede olmayanlar eklenir.
  const refreshBtn = button("ph-link", "Listeyi yenile", async () => {
    const before = list.users.length;
    list.cursor = ""; list.done = false; list.refresh = true;
    save("list", list);
    await startScan();
    if (!destroyed && list.done) { warning = [`Liste yeniden okundu: ${list.users.length - before} yeni kişi eklendi, toplam ${list.users.length}. Aktif hikâyesi olan: ${list.users.filter(hasStory).length}.`, warning].filter(Boolean).join("\n"); render(); }
  });
  refreshBtn.title = "Takip listeni yeniden okur: eksik kalanları ekler, kimin aktif hikâyesi olduğunu günceller; bakılan profiller silinmez";
  const top = el("div", "ph-top");
  const filterRow = row(searchInput, selectBtn, retryBtn);
  top.append(row(dateLabel, dateInput), row(scanBtn, stopBtn), bar, row(countText, refreshBtn, resetBtn), statusText, row(warnText, forceBtn), moreRow, tabBar, filterRow);
  countText.classList.add("ph-grow"); warnText.classList.add("ph-grow");
  const listBox = el("div", "ph-list");
  const foot = el("footer", "ph-foot");
  const confirmText = el("p", "ph-names");
  const unfollowBtn = button("ph-btn ph-danger ph-grow", "", () => { if (confirming) startUnfollow(); else { confirming = true; render(); } });
  const cancelBtn = button("ph-btn", "Vazgeç", () => { confirming = false; render(); });
  foot.append(confirmText, row(unfollowBtn, cancelBtn));
  box.append(head, top, listBox, foot);
  document.body.append(box);

  function setStatus(text) { status = text; statusText.textContent = text; }
  const dateText = (t) => new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  function ago(t) {
    const days = Math.floor((Date.now() - t) / 86400000);
    return days < 60 ? `${days} gün önce` : days < 730 ? `${Math.floor(days / 30.44)} ay önce` : `${Math.floor(days / 365.25)} yıl önce`;
  }
  function detail(user) {
    const r = results[user.id];
    if (r.s === "ok") return `Son paylaşım: ${dateText(r.t)} · ${ago(r.t)}`;
    return r.s === "none" ? "Hiç gönderisi yok" : `Okunamadı: ${r.r || "bilinmiyor"}`;
  }

  function personRow(user) {
    const line = el("div", "ph-person");
    if (canSelect(tab)) {
      const check = el("input"); check.type = "checkbox"; check.checked = selected.has(user.id); check.disabled = running === "unfollow";
      check.setAttribute("aria-label", `${user.username} seç`);
      check.onchange = () => { if (check.checked) selected.add(user.id); else selected.delete(user.id); confirming = false; renderActions(groups()); };
      line.append(check);
    }
    const img = el("img"); img.alt = ""; img.loading = "lazy"; img.onerror = () => { const blank = el("img"); blank.alt = ""; blank.className = img.className; img.replaceWith(blank); };   // süresi geçmiş adreste kırık simge yerine boş daire
    if (avatars.get(user.id)) img.src = avatars.get(user.id);
    const info = el("div", "ph-info"), link = el("a", "", user.username);
    link.href = `/${user.username}/`; link.target = "_blank"; link.rel = "noopener"; link.title = user.fullName || user.username;
    const sub = el("span", "ph-muted", detail(user)); sub.title = sub.textContent;
    info.append(link, sub);
    if (hasStory(user)) {
      img.classList.add("ph-ring");
      const story = el("span", "ph-story", "Şu an aktif hikâyesi var");
      story.title = `Son hikâye: ${new Date(stories.get(user.id)).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`;
      info.append(story);
    }
    line.append(img, info);
    if (tab !== "unread") {
      const guard = button("ph-link", tab === "keep" ? "Korumayı kaldır" : "Koru", () => {
        if (keep.has(user.id)) keep.delete(user.id); else { keep.add(user.id); selected.delete(user.id); }
        confirming = false; saveSettings(); render();
      });
      guard.disabled = running === "unfollow";
      guard.title = "Korunan hesap pasif listesinde görünmez ve takipten çıkarılmaz";
      line.append(guard);
    }
    return line;
  }

  function renderActions(g) {
    const people = chosen(g), shown = visible(g);
    if (!people.length) confirming = false;
    const none = people.filter((u) => classify(u) === "none").length, passive = people.length - none;
    const split = none && passive ? `: ${passive} pasif + ${none} gönderisi yok` : "";
    foot.hidden = !canSelect(tab) || !(g[tab].length || people.length);
    const pool = shown.filter((u) => !hasStory(u));
    selectBtn.hidden = !canSelect(tab) || !(pool.length || shown.some((u) => selected.has(u.id)));
    selectBtn.disabled = running === "unfollow";
    selectBtn.textContent = pool.every((u) => selected.has(u.id)) ? "Seçimi kaldır" : `Hepsini seç (${pool.length})`;
    selectBtn.title = pool.length < shown.length ? "Aktif hikâyesi olanlar seçilmez; istersen tek tek işaretleyebilirsin" : "";
    const withStory = people.filter(hasStory);
    unfollowBtn.disabled = running === "unfollow" || !people.length;
    unfollowBtn.textContent = confirming ? `Evet, ${people.length} kişiyi takipten çık` : people.length ? `Takipten çık (${people.length}${split})` : "Takipten çıkmak için kişi seç";
    cancelBtn.hidden = confirmText.hidden = !confirming;
    const left = Math.max(0, DAILY_UNFOLLOW_LIMIT - countToday("unfollows"));
    confirmText.textContent = confirming ? `Takipten çıkılacak${split && ` (${split.slice(2)})`}: ${people.map((u) => "@" + u.username).join(", ")}.${people.length > left ? ` Bugün en çok ${left} kişi çıkarılır, kalanı yarına kalır.` : ""}${withStory.length ? ` Şu an aktif hikâyesi olanlar: ${withStory.map((u) => "@" + u.username).join(", ")}.` : ""}${running === "scan" ? " Süren tarama durur, sonra Devam et ile kaldığı yerden sürer." : ""} Araç bunu geri alamaz.` : "";
  }

  function render() {
    if (destroyed) return;
    const g = groups(), total = inScope().length, done = total - g.pending.length;
    const complete = listReady() && !g.pending.length;
    scanBtn.disabled = running === "scan" || complete;
    scanBtn.textContent = running === "scan" ? "Taranıyor…" : switching ? "Durdur ve taramaya geç" : complete ? (TEST_LIMIT ? "Deneme bitti" : "Tarama bitti") : total ? `Devam et (${listReady() ? g.pending.length + " kaldı" : "liste yarım"})` : "Taramayı başlat";
    stopBtn.disabled = !running;
    dateInput.disabled = running === "unfollow";
    resetBtn.hidden = !total || TEST_LIMIT > 0; resetBtn.disabled = Boolean(running);
    refreshBtn.hidden = !total || !list.done; refreshBtn.disabled = Boolean(running);
    bar.hidden = !total;
    barFill.style.width = `${total ? Math.round(done / total * 100) : 0}%`;
    countText.textContent = total ? `${TEST_LIMIT ? "Deneme: " : ""}${total} hesabın ${done} tanesine bakıldı, ${g.active.length} aktif` : `Profillere tek tek ve yavaş bakılır; ${TEST_LIMIT ? `denemede yalnız ilk ${TEST_LIMIT} kişi` : `günde en çok ${DAILY_SCAN_LIMIT}`}. Tarama hesabında bir şey değiştirmez.`;
    statusText.textContent = status;
    const notes = [warning];
    if (switching) notes.push("Şu an takipten çıkma sürüyor. Taramaya geçersen çıkarma yarıda kesilir; kalanların işareti kaybolmaz, sonra yeniden başlatabilirsin. Geçmek için pembe düğmeye bir daha bas.");
    if (log && running !== "unfollow") {
      notes.push(`${log.ok} kişi takipten çıkarıldı${log.failed.length ? `, ${log.failed.length} başarısız` : ""}${log.skipped.length ? `, ${log.skipped.length} atlandı` : ""}.`, ...log.failed, ...log.skipped);
    }
    if (saveFailed) notes.push("İlerleme bu tarayıcıya kaydedilemedi; sekmeyi kapatırsan tarama baştan başlar.");
    warnText.textContent = notes.filter(Boolean).join("\n");
    warnText.hidden = !warnText.textContent;
    forceBtn.hidden = Boolean(running) || !warning || !coolingDown();
    if (!forceBtn.hidden && !scanBtn.disabled) scanBtn.textContent = `Yine de devam et (${listReady() ? g.pending.length + " kaldı" : "liste yarım"})`;
    moreRow.hidden = Boolean(running) || !forceBtn.hidden || !total || complete || !scanFull();
    if (!moreRow.hidden && listReady()) scanBtn.textContent = `Devam et (${Math.min(Number(moreInput.value) || 0, g.pending.length) || "?"} profil daha)`;
    warnText.parentElement.hidden = warnText.hidden && forceBtn.hidden;
    tabBar.hidden = filterRow.hidden = listBox.hidden = !done;
    for (const [name, b] of tabButtons) { b.textContent = `${TABS[name]} (${g[name].length})`; b.setAttribute("aria-pressed", String(tab === name)); }
    retryBtn.hidden = tab !== "unread" || !g.unread.length; retryBtn.disabled = Boolean(running);
    const people = visible(g), scroll = listBox.scrollTop;
    listBox.replaceChildren(...(people.length ? people.map(personRow) : [el("p", "ph-muted", search ? "Aramaya uyan kimse yok." : "Burada kimse yok.")]));
    if (!people.length) listBox.firstChild.style.padding = "12px 14px";
    listBox.scrollTop = scroll;
    renderActions(g);
  }

  dateInput.onchange = () => {
    if (!dateInput.value) { dateInput.value = settings.cutoff; return; }
    settings.cutoff = dateInput.value; selected.clear(); confirming = false; saveSettings(); render();   // tarihler kayıtlı: yeniden tarama gerekmez
  };
  searchInput.oninput = () => { search = searchInput.value.trim().toLocaleLowerCase("tr"); render(); };
  head.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    const r = box.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      box.style.left = Math.max(0, Math.min(innerWidth - r.width, r.left + ev.clientX - sx)) + "px";
      box.style.top = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - sy)) + "px";
      box.style.right = box.style.bottom = "auto";
    };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  });
  for (const type of ["keydown", "keyup", "keypress"]) box.addEventListener(type, (e) => e.stopPropagation());   // Instagram kısayolları tetiklenmesin

  function close() { destroyed = true; stop(); box.remove(); style.remove(); delete window.__pasifHesaplar; }
  window.__pasifHesaplar = { close };
  render();
})();
