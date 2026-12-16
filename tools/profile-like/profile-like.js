/* Profil gönderilerini yan yana geçerek beğenme.
   Kullanım: birinin profilini aç, ilk gönderiye tıkla (gönderi penceresi açılsın), sonra bu kodu F12 > Console'a yapıştır.
   Paneldeki alana kaç gönderi beğenileceğini yaz ve Başlat'a bas. */
(() => {
  "use strict";
  const ID = 'pl-panel';
  const DEFAULT_COUNT = 30;
  const PRE_CLICK_MS = [800, 1200];   // gönderi açıldıktan sonra beğenmeden önce bekleme
  const NEXT_DELAY_MS = [2000, 3000]; // sonraki gönderiye geçmeden önce bekleme
  const LOAD_TIMEOUT_MS = 8000;       // sonraki gönderinin açılmasını bekleme süresi

  if (window.__profileLike) window.__profileLike.kapat();
  if (!/(^|\.)instagram\.com$/.test(location.hostname)) { alert('Önce instagram.com sayfasını aç.'); return; }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const randomBetween = ([min, max]) => Math.floor(min + Math.random() * (max - min + 1));

  /* ---------- Instagram sayfası ---------- */
  // Gönderi penceresi (modal). Yoksa doğrudan gönderi sayfasındayız; o zaman tüm belge kullanılır.
  const postRoot = () => [...document.querySelectorAll('div[role="dialog"]')].find((d) => d.querySelector('article, a[href*="/p/"], a[href*="/reel/"]')) || null;
  const postKey = () => location.pathname;

  // Gönderinin büyük kalbi (yorum kalpleri küçüktür, onlar atlanır)
  function bigHeart(root, labels) {
    const selector = labels.map((l) => `svg[aria-label="${l}"]`).join(', ');
    return [...(root || document).querySelectorAll(selector)].find((svg) => {
      const r = svg.getBoundingClientRect();
      return Math.max(r.width, r.height, Number(svg.getAttribute('width')) || 0) >= 20;
    }) || null;
  }
  const likeButton = (root) => { const svg = bigHeart(root, ['Beğen', 'Like']); return svg ? (svg.closest('div[role="button"]') || svg.closest('button')) : null; };
  const isLiked = (root) => Boolean(bigHeart(root, ['Beğenmekten Vazgeç', 'Unlike']));

  const pressRight = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true, cancelable: true }));

  // Sonraki gönderi oku. Çoklu fotoğraflı gönderilerdeki kaydırma oku gönderinin (article) içindedir, onu seçme.
  function clickNextArrow() {
    const nextSvg = [...document.querySelectorAll('svg[aria-label="İleri"], svg[aria-label="Next"]')].find((svg) => !svg.closest('article'));
    const nextBtn = nextSvg && (nextSvg.closest('button') || nextSvg.closest('div[role="button"]') || nextSvg.closest('a'));
    if (!nextBtn) return false;
    nextBtn.click();
    return true;
  }

  async function goNext() {
    const before = postKey();
    if (clickNextArrow() && await waitForChange(before)) return true;
    if (stopped) return false;
    pressRight();                                   // ok bulunamadıysa ya da işe yaramadıysa sağ ok tuşu
    return waitForChange(before);
  }

  async function waitForChange(oldKey) {
    const t0 = Date.now();
    while (Date.now() - t0 < LOAD_TIMEOUT_MS && !stopped) {
      if (postKey() !== oldKey) { await sleep(700); return true; }   // yeni gönderi geldi, içeriğin dolmasını bekle
      await sleep(250);
    }
    return false;
  }

  /* ---------- panel ---------- */
  const CSS = `
  #${ID}, #${ID} * { box-sizing: border-box; }
  #${ID} { position: fixed; left: 16px; bottom: 16px; width: 340px; max-width: calc(100vw - 24px); z-index: 2147483647;
    background: #161513; color: #f7f4ef; border: 1px solid rgba(247,244,239,.10); border-radius: 14px;
    box-shadow: 0 24px 60px rgba(0,0,0,.45), 0 2px 6px rgba(0,0,0,.3); color-scheme: dark;
    font: 13px/1.45 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; overflow: hidden; }
  #${ID} button, #${ID} input { font: inherit; color: inherit; min-width: 0; margin: 0; }
  #${ID} .pl-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 12px 12px 14px;
    border-bottom: 1px solid rgba(247,244,239,.10); cursor: grab; user-select: none; }
  #${ID} .pl-brand { display: flex; align-items: center; gap: 10px; }
  #${ID} .pl-dot { width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5); }
  #${ID} .pl-title { font-size: 14px; font-weight: 600; }
  #${ID} .pl-sub { font-size: 11px; color: #9a948a; }
  #${ID} .pl-x { width: 28px; height: 28px; border: 0; border-radius: 6px; background: transparent; color: #9a948a; cursor: pointer; font-size: 16px; }
  #${ID} .pl-x:hover { background: #201e1a; color: #f7f4ef; }
  #${ID} .pl-body { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; }
  #${ID} .pl-hint { color: #9a948a; font-size: 12px; margin: 0; }
  #${ID} .pl-label { font-size: 12px; color: #9a948a; margin-bottom: -4px; }
  #${ID} .pl-run { display: flex; align-items: center; gap: 8px; }
  #${ID} .pl-run input { flex: 1 1 auto; min-width: 70px; width: 100%; height: 34px; padding: 0 10px; background: #201e1a; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; }
  #${ID} .pl-run input:focus { outline: none; border-color: #f0508a; }
  #${ID} .pl-btn { flex: 0 0 auto; height: 34px; padding: 0 14px; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; background: #201e1a;
    cursor: pointer; font-weight: 500; white-space: nowrap; }
  #${ID} .pl-btn:hover:not(:disabled) { background: #2b2823; }
  #${ID} .pl-btn:disabled { opacity: .4; cursor: not-allowed; }
  #${ID} .pl-btn--primary { background: #f0508a; border-color: #f0508a; color: #161513; font-weight: 600; }
  #${ID} .pl-btn--primary:hover:not(:disabled) { background: #ff6b9d; }
  #${ID} .pl-bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,.06); overflow: hidden; }
  #${ID} .pl-bar > span { display: block; height: 100%; width: 0; background: linear-gradient(135deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5); transition: width .3s; }
  #${ID} .pl-meta { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
  #${ID} .pl-count { font-weight: 600; }
  #${ID} .pl-status { color: #9a948a; text-align: right; }
  #${ID} .pl-warn { color: #f0b450; font-size: 12px; }
  `;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const box = el('section'); box.id = ID;
  const head = el('header', 'pl-head');
  const titles = el('div');
  titles.append(el('div', 'pl-title', 'Profil Beğenme'), el('div', 'pl-sub', 'Gönderileri yan yana geçerek beğenir'));
  const brand = el('div', 'pl-brand'); brand.append(el('span', 'pl-dot'), titles);
  const xBtn = el('button', 'pl-x', '✕'); xBtn.type = 'button'; xBtn.title = 'Kapat';
  head.append(brand, xBtn);

  const body = el('div', 'pl-body');
  const hint = el('p', 'pl-hint', 'Profildeki ilk gönderiye tıklayıp gönderi penceresini aç, sonra Başlat\'a bas. Zaten beğenilmiş gönderiler atlanır ve sayılmaz.');
  const run = el('div', 'pl-run');
  const countInput = el('input');
  countInput.type = 'number'; countInput.min = '1'; countInput.step = '1'; countInput.inputMode = 'numeric';
  countInput.value = String(DEFAULT_COUNT); countInput.id = 'pl-count-input';
  const label = el('label', 'pl-label', 'Kaç gönderi beğenilsin?'); label.htmlFor = countInput.id;
  const startBtn = el('button', 'pl-btn pl-btn--primary', 'Başlat'); startBtn.type = 'button';
  const stopBtn = el('button', 'pl-btn', 'Durdur'); stopBtn.type = 'button'; stopBtn.disabled = true;
  run.append(countInput, startBtn, stopBtn);
  const bar = el('div', 'pl-bar'); const barFill = el('span'); bar.append(barFill);
  const meta = el('div', 'pl-meta');
  const countText = el('span', 'pl-count', '0 / 0');
  const status = el('span', 'pl-status', 'Hazır');
  meta.append(countText, status);
  const warn = el('div', 'pl-warn'); warn.hidden = true;
  body.append(hint, label, run, bar, meta, warn);
  box.append(head, body);
  document.body.append(box);

  const setStatus = (text) => { status.textContent = text; };
  const setWarn = (text) => { warn.textContent = text || ''; warn.hidden = !text; };
  const setProgress = (done, total) => { countText.textContent = `${done} / ${total} beğeni`; barFill.style.width = total ? Math.round((done / total) * 100) + '%' : '0'; };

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

  /* ---------- çalışma ---------- */
  let stopped = false, running = false;

  async function start() {
    if (running) return;
    const target = Number(countInput.value.trim());
    if (!Number.isInteger(target) || target < 1) { setWarn('Kaç gönderi alanına 1 veya daha büyük bir tam sayı yaz.'); countInput.focus(); return; }
    if (!postRoot() && !/^\/(?:[^/]+\/)?(?:p|reel)\//.test(location.pathname)) { setWarn('Önce profildeki bir gönderiye tıklayıp gönderi penceresini aç.'); return; }
    setWarn('');
    running = true; stopped = false;
    startBtn.disabled = true; stopBtn.disabled = false; countInput.disabled = true;
    let liked = 0, skipped = 0, endReason = '';
    setProgress(0, target);
    console.log(`%c🚀 Profil beğenme başladı. Hedef: ${target} beğeni`, 'color: #00ff00; font-size: 14px; font-weight: bold;');

    try {
      while (liked < target && !stopped) {
        const root = postRoot();
        const btn = likeButton(root);
        if (btn) {
          setStatus('Beğeniliyor…');
          await sleep(randomBetween(PRE_CLICK_MS));
          if (stopped) break;
          btn.click();
          await sleep(600);
          if (isLiked(postRoot())) {
            liked += 1;
            setProgress(liked, target);
            console.log(`❤️ Beğenildi! [${liked}/${target}] ${location.pathname}`);
          } else {
            skipped += 1;
            console.warn('⚠️ Beğeni doğrulanamadı, geçiliyor.', location.pathname);
          }
        } else {
          skipped += 1;
          console.log('ℹ️ Zaten beğenilmiş ya da kalp bulunamadı, geçiliyor.', location.pathname);
        }
        if (liked >= target || stopped) break;

        const wait = randomBetween(NEXT_DELAY_MS);
        setStatus(`Sonraki gönderi ${(wait / 1000).toFixed(1)} sn sonra`);
        await sleep(wait);
        if (stopped) break;

        setStatus('Sonraki gönderi açılıyor…');
        if (!(await goNext())) {
          if (!stopped) endReason = 'Sonraki gönderi açılmadı; profilin sonuna gelinmiş olabilir.';
          break;
        }
      }
    } finally {
      running = false;
      startBtn.disabled = false; stopBtn.disabled = true; countInput.disabled = false;
    }
    const summary = `${stopped ? 'Durduruldu' : liked >= target ? 'Tamamlandı' : 'Bitti'}: ${liked} beğeni` + (skipped ? `, ${skipped} atlandı` : '');
    setStatus(summary);
    if (endReason) setWarn(endReason);
    console.log(`%c✅ ${summary}. ${endReason}`, 'color: #00ffff; font-size: 15px; font-weight: bold;');
  }

  const close = () => { stopped = true; box.remove(); style.remove(); delete window.__profileLike; };
  startBtn.onclick = start;
  stopBtn.onclick = () => { stopped = true; setStatus('Durduruluyor…'); };
  xBtn.onclick = close;
  window.__profileLike = { kapat: close };
  countInput.focus(); countInput.select();
})();
