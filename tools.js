// RAPPSXYZ Toolbox — independent browser integrations using public APIs.
const $tool = (id) => document.getElementById(id);
const toolbox = document.getElementById("page-tools");
if (toolbox) {
  toolbox.insertAdjacentHTML("beforeend", `
    <div class="toolbox-intro">
      <p>Utilitas tambahan yang terhubung ke layanan API publik. Setiap layanan dapat mengalami batas permintaan atau gangguan dari penyedianya.</p>
      <span>RAPPSXYZ / PUBLIC API COLLECTION</span>
    </div>
    <div class="tools-grid">
      <article class="tool-panel">
        <div class="tool-kicker">TOOL / 001 · EXCHANGE RATE</div>
        <h2>Currency <span>Converter.</span></h2>
        <p>Konversi nilai mata uang berdasarkan kurs referensi terbaru yang tersedia.</p>
        <form id="fxForm" class="tool-form">
          <label>JUMLAH<input id="fxAmount" type="number" min="0.000001" step="any" value="1" required></label>
          <div class="tool-fields">
            <label>DARI<select id="fxFrom"></select></label>
            <label>KE<select id="fxTo"></select></label>
          </div>
          <button class="button button-red full" type="submit" id="fxSubmit">CONVERT ↗</button>
        </form>
        <div class="tool-result" id="fxResult" aria-live="polite">Masukkan jumlah untuk memulai konversi.</div>
        <small class="tool-attribution">Rates by <a href="https://www.exchangerate-api.com/" target="_blank" rel="noreferrer">ExchangeRate-API</a>. Data open access diperbarui berkala; bukan kurs transaksi bank.</small>
      </article>

      <article class="tool-panel quran-panel">
        <div class="tool-kicker">TOOL / 002 · QURAN READER</div>
        <h2>Al-Qur’an <span>Reader.</span></h2>
        <p>Pilih surah untuk membaca teks Arab dan terjemahan Bahasa Indonesia.</p>
        <form id="quranForm" class="tool-form">
          <label>PILIH SURAH<select id="surahSelect" required><option value="">Memuat daftar surah…</option></select></label>
          <button class="button button-dark full" type="submit" id="quranSubmit">BUKA SURAH ↗</button>
        </form>
        <div class="tool-result quran-result" id="quranResult" aria-live="polite">Pilih surah untuk mulai membaca.</div>
        <button class="button button-outline full hidden" id="quranMore" type="button">TAMPILKAN AYAT BERIKUTNYA</button>
        <small class="tool-attribution">Sumber teks: <a href="https://alquran.cloud/" target="_blank" rel="noreferrer">AlQuran Cloud API</a>.</small>
      </article>

      <article class="tool-panel nasa-panel">
        <div class="tool-kicker">TOOL / 003 · NASA IMAGE LIBRARY</div>
        <h2>Space <span>Explorer.</span></h2>
        <p>Cari koleksi foto antariksa dari NASA Image and Video Library.</p>
        <form id="nasaForm" class="tool-form nasa-search">
          <label>KATA KUNCI<input id="nasaQuery" type="search" maxlength="100" placeholder="Contoh: nebula, moon, mars" required></label>
          <button class="button button-red" type="submit" id="nasaSubmit">SEARCH ↗</button>
        </form>
        <div class="nasa-results" id="nasaResults" aria-live="polite"><p class="tool-empty">Masukkan kata kunci untuk mencari koleksi NASA.</p></div>
        <small class="tool-attribution">Images and metadata: <a href="https://images.nasa.gov/" target="_blank" rel="noreferrer">NASA Image and Video Library</a>. Hak penggunaan tiap aset mengikuti keterangan sumbernya.</small>
      </article>
    </div>
  `);

  const apiJson = async (url) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Layanan merespons HTTP " + response.status);
      return await response.json();
    } finally { clearTimeout(timer); }
  };
  const setBusy = (button, busy, label) => {
    button.disabled = busy;
    if (busy) { button.dataset.label = button.textContent; button.textContent = label || "LOADING…"; }
    else if (button.dataset.label) { button.textContent = button.dataset.label; delete button.dataset.label; }
  };
  const showError = (el, error) => { el.textContent = error.name === "AbortError" ? "Permintaan terlalu lama. Coba lagi." : (error.message || "Layanan sedang tidak tersedia."); };

  // Currency converter
  const currencies = ["IDR","USD","EUR","SGD","MYR","JPY","GBP","AUD","SAR","CNY","KRW","THB","PHP","INR","CAD"];
  const fromSelect = $tool("fxFrom"), toSelect = $tool("fxTo");
  currencies.forEach(code => {
    const a = document.createElement("option"); a.value = code; a.textContent = code; fromSelect.append(a);
    const b = document.createElement("option"); b.value = code; b.textContent = code; toSelect.append(b);
  });
  fromSelect.value = "IDR"; toSelect.value = "USD";
  const rateCache = new Map();
  async function getRates(base) {
    if (rateCache.has(base)) return rateCache.get(base);
    const data = await apiJson("https://open.er-api.com/v6/latest/" + encodeURIComponent(base));
    if (data.result !== "success" || !data.rates) throw new Error("Data kurs belum tersedia.");
    rateCache.set(base, data);
    return data;
  }
  $tool("fxForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const amount = Number($tool("fxAmount").value);
    const from = fromSelect.value, to = toSelect.value, result = $tool("fxResult"), button = $tool("fxSubmit");
    if (!Number.isFinite(amount) || amount <= 0) { result.textContent = "Jumlah harus lebih besar dari 0."; return; }
    setBusy(button, true, "CONVERTING…");
    result.textContent = "Mengambil data kurs…";
    try {
      const data = await getRates(from);
      const rate = data.rates[to];
      if (!Number.isFinite(rate)) throw new Error("Mata uang tidak tersedia.");
      const converted = amount * rate;
      result.textContent = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(amount) + " " + from + " = " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(converted) + " " + to + " · " + (data.time_last_update_utc || "waktu pembaruan tidak tersedia");
    } catch (error) { showError(result, error); }
    finally { setBusy(button, false); }
  });

  // Quran reader
  const surahSelect = $tool("surahSelect"), quranResult = $tool("quranResult"), quranMore = $tool("quranMore");
  let currentAyahs = [], visibleAyahs = 0;
  const renderAyahs = () => {
    const fragment = document.createDocumentFragment();
    currentAyahs.slice(visibleAyahs, visibleAyahs + 10).forEach(ayah => {
      const article = document.createElement("article"); article.className = "ayah-item";
      const meta = document.createElement("div"); meta.className = "ayah-number"; meta.textContent = "AYAT " + ayah.numberInSurah;
      const arabic = document.createElement("p"); arabic.className = "ayah-arabic"; arabic.lang = "ar"; arabic.dir = "rtl"; arabic.textContent = ayah.arabic;
      const translation = document.createElement("p"); translation.className = "ayah-translation"; translation.textContent = ayah.translation;
      article.append(meta, arabic, translation); fragment.append(article);
    });
    quranResult.append(fragment);
    visibleAyahs = Math.min(visibleAyahs + 10, currentAyahs.length);
    quranMore.classList.toggle("hidden", visibleAyahs >= currentAyahs.length);
    quranMore.textContent = "TAMPILKAN AYAT BERIKUTNYA (" + visibleAyahs + "/" + currentAyahs.length + ")";
  };
  async function loadSurah(number) {
    const data = await apiJson("https://api.alquran.cloud/v1/surah/" + number + "/editions/quran-uthmani,id.indonesian");
    if (data.code !== 200 || !Array.isArray(data.data) || data.data.length < 2) throw new Error("Data surah tidak lengkap.");
    const arabic = data.data[0], translation = data.data[1];
    currentAyahs = arabic.ayahs.map((ayah, index) => ({ numberInSurah: ayah.numberInSurah, arabic: ayah.text, translation: translation.ayahs[index]?.text || "" }));
    visibleAyahs = 0;
    quranResult.replaceChildren();
    const heading = document.createElement("div"); heading.className = "surah-heading";
    const name = document.createElement("strong"); name.textContent = arabic.englishName + " · " + arabic.name;
    const detail = document.createElement("small"); detail.textContent = arabic.numberOfAyahs + " AYAT · " + arabic.revelationType;
    heading.append(name, detail); quranResult.append(heading);
    renderAyahs();
  }
  (async () => {
    try {
      const data = await apiJson("https://api.alquran.cloud/v1/surah");
      if (data.code !== 200 || !Array.isArray(data.data)) throw new Error("Daftar surah gagal dimuat.");
      surahSelect.replaceChildren();
      const placeholder = document.createElement("option"); placeholder.value = ""; placeholder.textContent = "Pilih surah"; surahSelect.append(placeholder);
      data.data.forEach(surah => {
        const option = document.createElement("option"); option.value = String(surah.number); option.textContent = surah.number + ". " + surah.englishName + " — " + surah.name; surahSelect.append(option);
      });
    } catch (error) { surahSelect.replaceChildren(); const option = document.createElement("option"); option.value = ""; option.textContent = "Daftar surah tidak tersedia"; surahSelect.append(option); }
  })();
  $tool("quranForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!surahSelect.value) return;
    const button = $tool("quranSubmit"); setBusy(button, true, "MEMUAT…"); quranResult.textContent = "Memuat surah…"; quranMore.classList.add("hidden");
    try { await loadSurah(surahSelect.value); }
    catch (error) { showError(quranResult, error); }
    finally { setBusy(button, false); }
  });
  quranMore.addEventListener("click", renderAyahs);

  // NASA image search
  $tool("nasaForm").addEventListener("submit", async event => {
    event.preventDefault();
    const query = $tool("nasaQuery").value.trim(), results = $tool("nasaResults"), button = $tool("nasaSubmit");
    if (!query) return;
    setBusy(button, true, "SEARCHING…"); results.replaceChildren();
    const loading = document.createElement("p"); loading.className = "tool-empty"; loading.textContent = "Mencari koleksi NASA…"; results.append(loading);
    try {
      const url = "https://images-api.nasa.gov/search?q=" + encodeURIComponent(query) + "&media_type=image&page=1";
      const data = await apiJson(url), items = data.collection?.items || [];
      results.replaceChildren();
      if (!items.length) { const empty = document.createElement("p"); empty.className = "tool-empty"; empty.textContent = "Tidak ada hasil untuk pencarian ini."; results.append(empty); return; }
      items.slice(0, 8).forEach(item => {
        const info = item.data?.[0] || {}, preview = item.links?.find(link => link.rel === "preview")?.href;
        if (!preview || !preview.startsWith("https://")) return;
        const card = document.createElement("article"); card.className = "nasa-card";
        const image = document.createElement("img"); image.src = preview; image.alt = info.title || "NASA image"; image.loading = "lazy";
        const title = document.createElement("strong"); title.textContent = info.title || "Untitled";
        const date = document.createElement("small"); date.textContent = info.date_created ? new Date(info.date_created).toLocaleDateString("id-ID") : "Tanggal tidak tersedia";
        card.append(image, title, date);
        const nasaId = info.nasa_id;
        if (nasaId) { const link = document.createElement("a"); link.href = "https://images.nasa.gov/details/" + encodeURIComponent(nasaId); link.target = "_blank"; link.rel = "noreferrer"; link.textContent = "BUKA DETAIL ↗"; card.append(link); }
        results.append(card);
      });
      if (!results.children.length) { const empty = document.createElement("p"); empty.className = "tool-empty"; empty.textContent = "Hasil ditemukan, tetapi gambar pratinjau tidak tersedia."; results.append(empty); }
    } catch (error) { results.replaceChildren(); const message = document.createElement("p"); message.className = "tool-empty"; showError(message, error); results.append(message); }
    finally { setBusy(button, false); }
  });
}
