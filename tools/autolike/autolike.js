(async function autoLikeBatches() {
    "use strict";

    // ===== Ayarlar =====
    const BATCH_SIZE = 30;            // Bir turda beğenilecek gönderi sayısı
    const BATCH_COUNT = 2;            // Kaç tur yapılacak (2 = 30 + mola + 30)
    const BREAK_MINUTES = 3;          // Turlar arasındaki mola (dakika)
    const LIKE_DELAY_MS = [2000, 3000];   // İki beğeni arası bekleme (min, maks)
    const PRE_CLICK_MS = [800, 1200];     // Gönderi ekrana geldikten sonra tıklamadan önce bekleme
    const SCROLL_WAIT_MS = 1500;          // Aşağı kaydırdıktan sonra yeni gönderiler için bekleme
    const MAX_EMPTY_SCROLLS = 25;         // Üst üste bu kadar kaydırmada yeni gönderi çıkmazsa dur

    if (!/(^|\.)instagram\.com$/.test(location.hostname)) {
        alert("Önce https://www.instagram.com adresini aç, sonra kodu yapıştır.");
        return;
    }
    if (window.__autoLikeRunning) {
        console.warn("Otomatik beğenme zaten çalışıyor. Durdurmak için: autoLikeStop()");
        return;
    }
    window.__autoLikeRunning = true;

    let stopped = false;
    window.autoLikeStop = () => {
        stopped = true;
        console.log("%c⏹ Durdurma isteği alındı, mevcut adım bitince duracak.", "color: orange; font-weight: bold;");
    };

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const randomBetween = ([min, max]) => Math.floor(min + Math.random() * (max - min + 1));
    const tried = new WeakSet();   // Tıklanıp beğenilemeyen butonlar tekrar denenmesin

    // Sadece gönderi kalplerini al (yorum kalpleri küçüktür, onları atla)
    function findUnlikedButtons() {
        return Array.from(document.querySelectorAll('svg[aria-label="Beğen"], svg[aria-label="Like"]'))
            .filter((svg) => {
                const size = svg.getBoundingClientRect();
                return Math.max(size.width, size.height, Number(svg.getAttribute("width")) || 0) >= 20;
            })
            .map((svg) => svg.closest('div[role="button"]') || svg.closest("button"))
            .filter((btn) => btn && !tried.has(btn));
    }

    function isLiked(button) {
        return Boolean(button.querySelector('svg[aria-label="Beğenmekten Vazgeç"], svg[aria-label="Unlike"]'));
    }

    // Uzun beklemelerde konsola geri sayım yaz ve durdurmaya izin ver
    async function waitWithCountdown(totalMs) {
        const end = Date.now() + totalMs;
        while (!stopped && Date.now() < end) {
            const left = Math.ceil((end - Date.now()) / 1000);
            if (left % 30 === 0 || left <= 5) {
                console.log(`☕ Mola: ${Math.floor(left / 60)} dk ${left % 60} sn kaldı...`);
            }
            await sleep(Math.min(1000, end - Date.now()));
        }
    }

    async function runBatch(batchNo) {
        let liked = 0;
        let emptyScrolls = 0;
        console.log(`%c🚀 Tur ${batchNo}/${BATCH_COUNT} başladı. Hedef: ${BATCH_SIZE} beğeni`, "color: #00ff00; font-size: 14px; font-weight: bold;");

        while (liked < BATCH_SIZE && !stopped) {
            const buttons = findUnlikedButtons();

            if (!buttons.length) {
                if (++emptyScrolls > MAX_EMPTY_SCROLLS) {
                    console.warn("📭 Yeni gönderi bulunamadı, tur erken bitti.");
                    break;
                }
                console.log("📜 Yeni gönderiler yükleniyor, aşağı kaydırılıyor...");
                window.scrollBy({ top: 600, behavior: "smooth" });
                await sleep(SCROLL_WAIT_MS);
                continue;
            }
            emptyScrolls = 0;

            const button = buttons[0];
            tried.add(button);
            button.scrollIntoView({ behavior: "smooth", block: "center" });
            await sleep(randomBetween(PRE_CLICK_MS));
            if (stopped) break;

            button.click();
            await sleep(600);

            if (isLiked(button) || !document.contains(button)) {
                liked += 1;
                console.log(`❤️ Beğenildi! Tur ${batchNo}: [${liked}/${BATCH_SIZE}]`);
            } else {
                console.warn("⚠️ Beğeni doğrulanamadı, bu gönderi atlandı.");
            }

            if (liked < BATCH_SIZE && !stopped) {
                const wait = randomBetween(LIKE_DELAY_MS);
                console.log(`⏳ Bekleniyor: ${(wait / 1000).toFixed(1)} saniye...`);
                await sleep(wait);
            }
        }
        return liked;
    }

    let total = 0;
    try {
        for (let batch = 1; batch <= BATCH_COUNT && !stopped; batch += 1) {
            total += await runBatch(batch);
            if (batch < BATCH_COUNT && !stopped) {
                console.log(`%c☕ Tur ${batch} bitti. ${BREAK_MINUTES} dakika mola veriliyor...`, "color: #ffcc00; font-size: 14px; font-weight: bold;");
                await waitWithCountdown(BREAK_MINUTES * 60 * 1000);
            }
        }
    } finally {
        window.__autoLikeRunning = false;
        delete window.autoLikeStop;
    }

    console.log(`%c✅ İşlem ${stopped ? "durduruldu" : "tamamlandı"}! Toplam ${total} beğeni yapıldı.`, "color: #00ffff; font-size: 15px; font-weight: bold;");
})();
