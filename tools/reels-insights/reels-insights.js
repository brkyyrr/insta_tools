/* Instagram Reels istatistik toplayıcı. instagram.com açıkken F12 > Console'a (ya da Sources > Snippets'e) yapıştırılır.
   Yalnızca kendi Reels'lerinin "View insights" sayfasını okur; hiçbir şeyi değiştirmez, dışarıya veri göndermez.
   Sonuçlar bu tarayıcıda (localStorage) kalır. */
(() => {
  const KEY = 'izlenmeToplayici';
  const WAIT = [4000, 7000];      // iki video arası bekleme (ms, rastgele)
  const TIMEOUT = 30000;          // bir sayfanın dolmasını bekleme süresi
  const LABELS = { izlenme: 'Views', kisi: 'Viewers', etkilesim: 'Interactions', begeni: 'Likes', yorum: 'Comments',
    kaydetme: 'Saves', gonderme: 'Shares', takip: 'Follows' };
  const COLS = ['tarih', 'kod', 'izlenme', 'takipciOrani', 'kisi', 'etkilesim', 'begeni', 'yorum', 'kaydetme', 'gonderme', 'takip', 'baslik'];
  const HEAD = ['Yüklendi', 'Kod', 'İzlenme', 'Takipçi %', 'Kişi', 'Etkileşim', 'Beğeni', 'Yorum', 'Kaydetme', 'Gönderme', 'Takip', 'Başlık'];
  const ID = 'izlenme-panel';

  if (window.__izlenme) window.__izlenme.kapat();
  if (!/(^|\.)instagram\.com$/.test(location.hostname)) { alert('Önce instagram.com sayfasını aç.'); return; }

  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const toId = (code) => [...code].reduce((n, c) => n * 64n + BigInt(ABC.indexOf(c)), 0n).toString();
  const toCode = (id) => { let n = BigInt(id), s = ''; while (n) { s = ABC[Number(n % 64n)] + s; n /= 64n; } return s; };
  // Reels numarası yükleme anını içerir (deneme Reels'te herkese açılma tarihi değil, ilk yükleme tarihi).
  const toDate = (id) => new Date(Number((BigInt(id) >> 23n) + 1314220021721n)).toLocaleDateString('sv-SE');
  const num = (s) => {
    const m = /^([\d.,]+)\s*([KMB]?)$/i.exec(s.trim());
    if (!m) return null;
    return m[2] ? Math.round(parseFloat(m[1].replace(/,/g, '')) * { K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()])
      : Number(m[1].replace(/[.,]/g, ''));
  };
  const fmt = (n) => (n === null || n === undefined || n === '') ? '–' : Number(n).toLocaleString('tr-TR');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = (r) => { const all = load(); all[r.kod] = r; localStorage.setItem(KEY, JSON.stringify(all)); };

  // Sınıf adları ve XPath sık değiştiği için satırlar ekrandaki yazıya göre bulunur.
  function read(doc) {
    const leaves = [...doc.querySelectorAll('span, h3')].filter((e) => !e.children.length);
    const row = (label) => {
      const re = new RegExp('^(?:[A-Za-z]+ icon)?' + label + '\\s*([\\d.,]+\\s*[KMB]?)$', 'i');
      for (const el of leaves) {
        if (el.textContent.trim() !== label) continue;
        for (let p = el.parentElement, i = 0; p && i < 5; p = p.parentElement, i++) {
          const m = re.exec(p.textContent.trim());
          if (m) return num(m[1]);
        }
      }
      return null;
    };
    const out = {};
    for (const k in LABELS) out[k] = row(LABELS[k]);
    const f = leaves.find((e) => e.textContent.trim() === 'Followers');   // ilki Views bölümündekidir
    const pct = f && /^[\d.,]+%$/.exec((f.parentElement.nextElementSibling?.textContent || '').trim());
    out.takipciOrani = pct ? pct[0] : null;
    return out;
  }
  const ready = (r) => r.izlenme !== null && r.etkilesim !== null;

  async function waitRead(getDoc, stop) {
    let last = '', same = 0, r = null;
    for (const t0 = Date.now(); Date.now() - t0 < TIMEOUT && !stop();) {
      const d = getDoc();
      if (d) {
        const now = read(d), key = JSON.stringify(now);
        same = key === last ? same + 1 : 0; last = key;
        if (ready(now)) { r = now; if (same >= 2) break; }   // sayılar art arda aynı kaldıysa sayfa dolmuştur
      }
      await sleep(700);
    }
    return r;
  }

  /* ---------- görünüm ---------- */
  const CSS = `
  #${ID}, #${ID} * { box-sizing: border-box; }
  #${ID} { position: fixed; right: 16px; top: 16px; width: 440px; max-width: calc(100vw - 24px); max-height: calc(100vh - 32px);
    display: flex; flex-direction: column; z-index: 2147483647; background: #161513; color: #f7f4ef;
    border: 1px solid rgba(247,244,239,.10); border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,.45), 0 2px 6px rgba(0,0,0,.3);
    font: 13px/1.45 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; overflow: hidden; color-scheme: dark; }
  #${ID} button, #${ID} input, #${ID} textarea { font: inherit; color: inherit; min-width: 0; margin: 0; }
  #${ID} .iz-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 12px 12px 14px;
    border-bottom: 1px solid rgba(247,244,239,.10); cursor: grab; user-select: none; }
  #${ID} .iz-brand { display: flex; align-items: center; gap: 10px; }
  #${ID} .iz-dot { width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5); }
  #${ID} .iz-title { font-size: 14px; font-weight: 600; }
  #${ID} .iz-sub { font-size: 11px; color: #9a948a; }
  #${ID} .iz-x { width: 28px; height: 28px; border: 0; border-radius: 6px; background: transparent; color: #9a948a; cursor: pointer; font-size: 16px; }
  #${ID} .iz-x:hover { background: #201e1a; color: #f7f4ef; }
  #${ID} [hidden] { display: none !important; }
  #${ID} .iz-body { flex: 1 1 auto; min-height: 0; padding: 12px 14px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
  #${ID} .iz-body > * { flex-shrink: 0; }   /* kayıtlar çoğalınca üstteki alanlar sıkışmasın, panel kaysın */
  #${ID} .iz-card { display: flex; flex-direction: column; gap: 10px; padding: 12px; background: #1c1a17;
    border: 1px solid rgba(247,244,239,.08); border-radius: 10px; }
  #${ID} .iz-step { font-size: 12px; font-weight: 600; color: #f7f4ef; }
  #${ID} .iz-info { display: flex; align-items: center; gap: 10px; color: #9a948a; font-size: 12px; }
  #${ID} .iz-info > span { flex: 1 1 auto; min-width: 0; }
  #${ID} .iz-info > button { flex: 0 0 auto; }
  #${ID} .iz-found { color: #f7f4ef; font-weight: 600; }
  #${ID} textarea { display: block; width: 100%; height: 76px; min-height: 76px; resize: vertical; background: #201e1a;
    border: 1px solid rgba(247,244,239,.10); border-radius: 8px; padding: 8px 10px;
    font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; }
  #${ID} textarea::placeholder, #${ID} input::placeholder { color: #6f6a62; }
  #${ID} .iz-divider { height: 1px; background: rgba(247,244,239,.08); }
  #${ID} textarea:focus, #${ID} input:focus { outline: none; border-color: #f0508a; }
  #${ID} .iz-run { display: flex; align-items: flex-end; gap: 8px; }
  #${ID} .iz-field { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #9a948a; }
  #${ID} .iz-field input { width: 100%; min-width: 0; height: 34px; padding: 0 10px; background: #201e1a; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; }
  #${ID} .iz-btn { height: 34px; padding: 0 14px; border: 1px solid rgba(247,244,239,.10); border-radius: 8px; background: #201e1a;
    cursor: pointer; font-weight: 500; white-space: nowrap; transition: background .15s, border-color .15s; }
  #${ID} .iz-btn:hover:not(:disabled) { background: #2b2823; border-color: rgba(247,244,239,.2); }
  #${ID} .iz-btn:disabled { opacity: .4; cursor: not-allowed; }
  #${ID} .iz-btn--primary { background: #f0508a; border-color: #f0508a; color: #161513; font-weight: 600; }
  #${ID} .iz-btn--primary:hover:not(:disabled) { background: #ff6b9d; border-color: #ff6b9d; }
  #${ID} .iz-btn--small { height: 28px; padding: 0 10px; font-size: 12px; }
  #${ID} .iz-btn--danger:hover:not(:disabled) { background: rgba(240,106,93,.15); border-color: rgba(240,106,93,.5); color: #f06a5d; }
  #${ID} .iz-bar { height: 6px; border-radius: 3px; background: rgba(255,255,255,.06); overflow: hidden; }
  #${ID} .iz-bar > span { display: block; height: 100%; width: 0; background: linear-gradient(135deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5); transition: width .3s; }
  #${ID} .iz-status { font-size: 12px; color: #9a948a; }
  #${ID} .iz-status:empty { display: none; }
  #${ID} .iz-status.iz-strong { color: #f7f4ef; font-weight: 500; }
  #${ID} .iz-summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  #${ID} .iz-stat { background: #201e1a; border-radius: 8px; padding: 8px 10px; }
  #${ID} .iz-stat b { display: block; font-size: 15px; font-weight: 600; }
  #${ID} .iz-stat span { font-size: 11px; color: #9a948a; }
  #${ID} .iz-list { display: flex; flex-direction: column; border-top: 1px solid rgba(247,244,239,.10); }
  #${ID} .iz-empty { padding: 16px 0 4px; text-align: center; color: #9a948a; font-size: 12px; }
  #${ID} .iz-row { padding: 9px 0; border-bottom: 1px solid rgba(255,255,255,.05); }
  #${ID} .iz-row-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  #${ID} .iz-row-top a { color: #f7f4ef; text-decoration: none; font-weight: 500; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
  #${ID} .iz-row-top a:hover { color: #ff6b9d; }
  #${ID} .iz-date { color: #9a948a; font-size: 11px; }
  #${ID} .iz-views { margin-left: auto; font-weight: 600; }
  #${ID} .iz-caption { color: #9a948a; font-size: 12px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #${ID} .iz-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
  #${ID} .iz-chip { padding: 1px 7px; border-radius: 999px; background: rgba(255,255,255,.06); color: #c9c3b8; font-size: 11px; }
  #${ID} .iz-foot { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 14px; border-top: 1px solid rgba(247,244,239,.10); }
  #${ID} .iz-foot .iz-btn--danger { margin-left: auto; }
  #${ID} ::-webkit-scrollbar { width: 8px; } #${ID} ::-webkit-scrollbar-thumb { background: rgba(247,244,239,.2); border-radius: 4px; }
  `;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const btn = (text, fn, cls = '') => { const b = el('button', 'iz-btn ' + cls, text); b.type = 'button'; b.onclick = fn; return b; };

  const box = el('section');
  box.id = ID;
  const head = el('header', 'iz-head');
  const brand = el('div', 'iz-brand');
  const titles = el('div');
  titles.append(el('div', 'iz-title', 'Reels İstatistikleri'), el('div', 'iz-sub', 'İzlenme, etkileşim ve kaydetme verilerini toplar'));
  brand.append(el('span', 'iz-dot'), titles);
  const xBtn = el('button', 'iz-x', '✕'); xBtn.type = 'button'; xBtn.title = 'Kapat';
  head.append(brand, xBtn);

  const body = el('div', 'iz-body');
  const card = el('div', 'iz-card');
  const infoRow = el('div', 'iz-info');
  const info = el('span');
  const foundCount = el('span', 'iz-found', '0');
  info.append(foundCount, ' gönderi bulundu · daha fazlası için aşağı kaydır');
  const addBtn = btn('Sayfadakileri ekle', () => addFound(), 'iz-btn--small');
  infoRow.append(info, addBtn);

  const links = el('textarea');
  links.placeholder = 'Reels bağlantıları (her satıra bir tane).\nBoş bırakırsan bu sayfada bulunan Reels\'ler kullanılır.';
  links.spellcheck = false;

  const runRow = el('div', 'iz-run');
  const field = el('label', 'iz-field');
  const countInput = el('input');
  countInput.type = 'number'; countInput.min = '1'; countInput.step = '1'; countInput.inputMode = 'numeric';
  countInput.placeholder = 'Boş = hepsi';
  field.append(el('span', 'iz-step', '2. Kaç Reels okunsun?'), countInput);
  const startBtn = btn('Başlat', () => start(), 'iz-btn--primary');
  const stopBtn = btn('Durdur', () => { stopped = true; setStatus('Durduruluyor…', true); });
  stopBtn.disabled = true;
  runRow.append(field, startBtn, stopBtn);

  const bar = el('div', 'iz-bar'); const barFill = el('span'); bar.append(barFill);
  const status = el('div', 'iz-status');
  const summary = el('div', 'iz-summary');
  const list = el('div', 'iz-list');
  bar.hidden = true;
  card.append(el('div', 'iz-step', '1. Okunacak Reels'), infoRow, links, el('div', 'iz-divider'), runRow);
  body.append(card, bar, status, summary, list);

  const foot = el('footer', 'iz-foot');
  foot.append(
    btn('Tabloyu kopyala', async () => { try { await navigator.clipboard.writeText(table('\t')); setStatus('Tablo kopyalandı. Excel\'e veya sohbete yapıştırabilirsin.', true); } catch { setStatus('Kopyalanamadı, CSV indir düğmesini kullan.', true); } }, 'iz-btn--small'),
    btn('CSV indir', () => { const a = el('a'); a.href = URL.createObjectURL(new Blob(['﻿' + table(';')], { type: 'text/csv' })); a.download = `reels_istatistik_${new Date().toLocaleDateString('sv-SE')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'iz-btn--small'),
    btn('Kayıtları sil', () => { if (confirm('Toplanan Reels kayıtları bu tarayıcıdan silinsin mi?')) { localStorage.removeItem(KEY); draw(); } }, 'iz-btn--small iz-btn--danger'));

  box.append(head, body, foot);

  const setStatus = (text, strong = false) => { status.textContent = text; status.classList.toggle('iz-strong', strong); };
  const setProgress = (done, total) => { barFill.style.width = total ? Math.round((done / total) * 100) + '%' : '0'; };

  // Paneli başlığından sürükleme
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = box.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      box.style.left = Math.max(0, Math.min(window.innerWidth - r.width, r.left + ev.clientX - sx)) + 'px';
      box.style.top = Math.max(0, Math.min(window.innerHeight - 40, r.top + ev.clientY - sy)) + 'px';
      box.style.right = 'auto';
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });

  /* ---------- veri ---------- */
  const found = new Map();
  function scan() {
    const own = /^\/([^/]+)\//.exec(location.pathname)?.[1];
    for (const a of document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')) {
      const m = /^\/(?:([^/]+)\/)?(?:p|reel)\/([\w-]{8,14})\//.exec(new URL(a.href).pathname);
      if (!m || (m[1] && m[1] !== own) || box.contains(a)) continue;
      const alt = a.querySelector('img')?.alt || '';
      if (!found.get(m[2])) found.set(m[2], alt.split('\n')[0].slice(0, 70));
    }
    foundCount.textContent = String(found.size);
  }
  const codes = () => [...new Set([...links.value.matchAll(/\/(?:p|reel)\/([\w-]{8,14})/g)].map((m) => m[1])
    .concat([...links.value.matchAll(/\/insights\/media\/(\d{15,20})/g)].map((m) => toCode(m[1]))))];
  function addFound() {
    links.value = [...new Set([...codes(), ...found.keys()])].map((c) => `https://www.instagram.com/reel/${c}/`).join('\n');
  }
  const rows = () => Object.values(load()).sort((a, b) => b.tarih.localeCompare(a.tarih));
  const table = (sep) => [HEAD, ...rows().map((r) => COLS.map((c) => r[c] ?? ''))]
    .map((r) => r.map((v) => String(v).replace(/[\t\r\n;]/g, ' ')).join(sep)).join('\n');

  function draw() {
    const all = rows();
    summary.replaceChildren();
    list.replaceChildren();
    if (!all.length) {
      summary.style.display = 'none';
      list.append(el('div', 'iz-empty', 'Henüz kayıt yok. Bağlantı ekleyip Başlat\'a bas.'));
      return;
    }
    summary.style.display = '';
    const sum = (k) => all.reduce((s, r) => s + (Number(r[k]) || 0), 0);
    for (const [label, value] of [['Reels', all.length], ['Toplam izlenme', sum('izlenme')], ['Ort. izlenme', Math.round(sum('izlenme') / all.length)]]) {
      const s = el('div', 'iz-stat'); s.append(el('b', '', fmt(value)), el('span', '', label)); summary.append(s);
    }
    for (const r of all) {
      const row = el('div', 'iz-row');
      const top = el('div', 'iz-row-top');
      const a = el('a', '', r.kod); a.href = `https://www.instagram.com/reel/${r.kod}/`; a.target = '_blank'; a.rel = 'noopener';
      top.append(a, el('span', 'iz-date', r.tarih), el('span', 'iz-views', `${fmt(r.izlenme)} izlenme`));
      row.append(top);
      if (r.baslik) row.append(el('div', 'iz-caption', r.baslik));
      const chips = el('div', 'iz-chips');
      for (const [k, label] of [['begeni', 'beğeni'], ['yorum', 'yorum'], ['kaydetme', 'kaydetme'], ['gonderme', 'gönderme'], ['takip', 'takip']]) {
        chips.append(el('span', 'iz-chip', `${fmt(r[k])} ${label}`));
      }
      if (r.takipciOrani) chips.append(el('span', 'iz-chip', `takipçi ${r.takipciOrani}`));
      row.append(chips);
      list.append(row);
    }
  }
  const record = (code, r) => { save({ ...r, kod: code, tarih: toDate(toId(code)), baslik: found.get(code) || load()[code]?.baslik || '', okundu: new Date().toISOString() }); draw(); };

  // Sayı alanı: boşsa hepsi, geçerli bir sayıysa o kadar Reels.
  function limit() {
    const raw = countInput.value.trim();
    if (!raw) return { ok: true, n: Infinity };
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1) return { ok: false };
    return { ok: true, n };
  }

  let stopped = false, running = false, win = null;
  async function start() {
    if (running) return;
    const lim = limit();
    if (!lim.ok) { setStatus('Kaç Reels alanına 1 veya daha büyük bir tam sayı yaz, ya da hepsi için boş bırak.', true); countInput.focus(); return; }
    let all = codes();
    if (!all.length) all = [...found.keys()];   // bağlantı yoksa sayfadakileri kullan
    if (!all.length) { setStatus('Okunacak Reels yok. Profilindeki Reels sekmesini aç ya da bağlantı ekle.', true); return; }
    const todo = all.slice(0, lim.n);
    win = window.open('about:blank', 'izlenmePenceresi', 'width=560,height=820');
    if (!win) { setStatus('Tarayıcı pencereyi engelledi. Adres çubuğundan açılır pencereye izin verip yeniden dene.', true); return; }
    running = true; stopped = false;
    startBtn.disabled = true; stopBtn.disabled = false; countInput.disabled = true;
    const bad = []; let ok = 0;
    setProgress(0, todo.length);
    bar.hidden = false;
    try {
      for (let i = 0; i < todo.length && !stopped; i++) {
        const code = todo[i], id = toId(code);
        setStatus(`${i + 1} / ${todo.length} okunuyor: ${code}` + (todo.length < all.length ? ` (toplam ${all.length} içinden)` : ''), true);
        win.location.href = `https://www.instagram.com/insights/media/${id}/?hl=en`;
        const r = await waitRead(() => {
          if (win.closed) { stopped = true; return null; }
          try { return win.location.pathname.includes(id) && win.document.body ? win.document : null; } catch { return null; }
        }, () => stopped);
        if (r) { record(code, r); ok++; } else if (!stopped) bad.push(code);
        setProgress(i + 1, todo.length);
        if (bad.length >= 3 && !ok) { stopped = true; break; }   // hiçbiri okunmuyorsa boşuna sürdürme
        if (i < todo.length - 1 && !stopped) await sleep(WAIT[0] + Math.random() * (WAIT[1] - WAIT[0]));
      }
    } finally {
      running = false;
      startBtn.disabled = false; stopBtn.disabled = true; countInput.disabled = false;
      if (win && !win.closed) win.close();
    }
    setStatus(`${stopped ? 'Durdu' : 'Bitti'}: ${ok} Reels okundu` + (bad.length ? `, ${bad.length} okunamadı (${bad.join(', ')})` : '') + '.', true);
  }

  const timer = setInterval(scan, 1000);
  const close = () => { stopped = true; clearInterval(timer); box.remove(); style.remove(); delete window.__izlenme; };
  xBtn.onclick = close;
  document.body.append(box);
  window.__izlenme = { kapat: close, oku: read, toId, toCode };
  scan(); draw();

  // Doğrudan bir insights sayfasında çalıştırılırsa o videoyu hemen okur.
  const here = /\/insights\/media\/(\d+)/.exec(location.pathname);
  if (here) { setStatus('Bu sayfa okunuyor…', true); waitRead(() => document, () => false).then((r) => { if (r) record(toCode(here[1]), r); setStatus(r ? 'Bu video kaydedildi.' : 'Sayılar okunamadı. Sayfa İngilizce mi (?hl=en)?', true); }); }
})();
