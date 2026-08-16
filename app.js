const STORE_KEY = "lexique-progress-v1";
const FUNC_POS = new Set(["PRE", "CON", "PRO:per", "ART:def", "ART:ind", "ADJ:num"]);
const VOWEL = /^[aeiouàâäæéèêëïîôœùûüyh]/i;
const SUB_TENSES = [
  { key: "present", label: "presente", level: "B1" },
  { key: "imperfect", label: "imperfetto", level: "B2" },
];
const SUB_CARDS = (window.SUBJONCTIF_VERBS || []).flatMap((verb, vi) =>
  SUB_TENSES.flatMap((tense, ti) =>
    (verb[tense.key] || []).map(([fr, it], fi) => ({
      id: 2000 + vi * 20 + ti * 10 + fi,
      fr,
      it,
      pos: "SUB",
      posIt: `congiuntivo ${tense.label}`,
      genre: null,
      ipa: null,
      freq: 2000 - vi * 20 - ti * 10 - fi,
      slang: false,
      level: tense.level,
      verb: verb.fr,
      verbIt: verb.it,
    }))
  )
);

const state = {
  dir: "it2fr",
  level: "all",
  pos: "all",
  hideSlang: true,
  session: [],
  index: 0,
  flipped: false,
  results: { no: 0, mid: 0, yes: 0 },
  lastMode: "mix",
};

const $ = (id) => document.getElementById(id);

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveProgress(progress) {
  localStorage.setItem(STORE_KEY, JSON.stringify(progress));
}

function now() {
  return Date.now();
}

function dayMs(n) {
  return n * 24 * 60 * 60 * 1000;
}

function articleFr(word, genre) {
  if (!genre) return word;
  if (VOWEL.test(word)) return `l’${word}`;
  return genre === "f" ? `la ${word}` : `le ${word}`;
}

function displayFr(card) {
  if (card.pos === "NOM") return articleFr(card.fr, card.genre);
  return card.fr;
}

function filteredWords() {
  const pool = state.pos === "SUB" ? SUB_CARDS : WORDS;
  return pool.filter((w) => {
    if (state.hideSlang && w.slang) return false;
    if (state.level !== "all" && w.level !== state.level) return false;
    if (state.pos === "SUB") return true;
    if (state.pos === "func") return FUNC_POS.has(w.pos);
    if (state.pos !== "all" && w.pos !== state.pos) return false;
    return true;
  });
}

function progressOf(card, progress) {
  return progress[card.id] || { box: 0, due: 0, seen: 0, known: 0 };
}

function statusLabel(card, progress) {
  const p = progressOf(card, progress);
  if (!p.seen) return "nuova";
  if (p.box >= 3) return "acquisita";
  if (p.due <= now()) return "da ripassare";
  return "in corso";
}

function pickSession(mode) {
  const progress = loadProgress();
  const pool = filteredWords();
  const size = Number($("session-size").value);
  const due = [];
  const fresh = [];
  const rest = [];

  for (const card of pool) {
    const p = progressOf(card, progress);
    if (!p.seen) fresh.push(card);
    else if (p.due <= now()) due.push(card);
    else rest.push(card);
  }

  const shuffle = (arr) => arr.sort(() => Math.random() - 0.5);
  shuffle(due);
  fresh.sort((a, b) => b.freq - a.freq);
  shuffle(rest);

  let picked = [];
  if (mode === "due") picked = due;
  else if (mode === "new") picked = fresh;
  else picked = [...due, ...fresh, ...rest];

  if (!picked.length) picked = shuffle(pool.slice());
  return picked.slice(0, size);
}

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((el) => el.classList.remove("is-visible"));
  $(`screen-${name}`).classList.add("is-visible");
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.screen === name);
  });
}

function updatePoolCount() {
  const n = filteredWords().length;
  $("pool-count").textContent = `${n} carte disponibili`;
  const link = $("open-subj-list");
  if (link) link.hidden = state.pos !== "SUB";
}

function startSession(mode) {
  state.lastMode = mode;
  state.session = pickSession(mode);
  state.index = 0;
  state.results = { no: 0, mid: 0, yes: 0 };
  if (!state.session.length) {
    $("pool-count").textContent = "Nessuna carta con questi filtri.";
    return;
  }
  showScreen("study");
  renderCard();
}

function currentCard() {
  return state.session[state.index];
}

function renderCard() {
  const card = currentCard();
  state.flipped = false;
  $("card").classList.remove("is-flipped");
  $("rate").hidden = true;

  const total = state.session.length;
  $("study-progress").textContent = `${state.index + 1} / ${total}`;
  $("progress-bar").style.width = `${(state.index / total) * 100}%`;
  $("study-dir").textContent =
    state.dir === "it2fr" ? "Italiano → Francese" : "Francese → Italiano";

  const fr = displayFr(card);
  const gender = card.genre === "m" ? "maschile" : card.genre === "f" ? "femminile" : "";
  const verb = card.verb ? `${card.verb} / ${card.verbIt}` : "";
  const hint = [card.posIt, verb, gender, card.level].filter(Boolean).join(" · ");

  if (state.dir === "it2fr") {
    $("front-kicker").textContent = "Italiano";
    $("front-word").textContent = card.it;
    $("front-hint").textContent = hint;
    $("back-kicker").textContent = "Francese";
    $("back-word").textContent = fr;
  } else {
    $("front-kicker").textContent = "Francese";
    $("front-word").textContent = fr;
    $("front-hint").textContent = hint;
    $("back-kicker").textContent = "Italiano";
    $("back-word").textContent = card.it;
  }

  $("back-ipa").textContent = card.ipa ? `/${card.ipa}/` : "";
  $("back-meta").textContent = hint;
}

function flipCard() {
  if (state.flipped) return;
  state.flipped = true;
  $("card").classList.add("is-flipped");
  $("rate").hidden = false;
}

function rateCard(score) {
  const card = currentCard();
  const progress = loadProgress();
  const p = progressOf(card, progress);
  p.seen += 1;
  if (score === 2) {
    p.known += 1;
    p.box = Math.min(5, (p.box || 0) + 1);
    p.due = now() + dayMs([1, 2, 4, 7, 15, 30][p.box]);
    state.results.yes += 1;
  } else if (score === 1) {
    p.box = Math.max(1, Math.min(p.box || 1, 2));
    p.due = now() + dayMs(1);
    state.results.mid += 1;
  } else {
    p.box = 0;
    p.due = now();
    state.results.no += 1;
  }
  progress[card.id] = p;
  saveProgress(progress);

  state.index += 1;
  if (state.index >= state.session.length) finishSession();
  else renderCard();
}

function finishSession() {
  const { no, mid, yes } = state.results;
  const total = no + mid + yes;
  $("done-title").textContent = yes >= total * 0.7 ? "Bravo." : "Ancora un po’.";
  $("done-stats").innerHTML = `
    <li>Lo so: <strong>${yes}</strong></li>
    <li>Quasi: <strong>${mid}</strong></li>
    <li>Da rivedere: <strong>${no}</strong></li>
  `;
  $("progress-bar").style.width = "100%";
  showScreen("done");
}

function renderBrowse() {
  const progress = loadProgress();
  const q = $("search").value.trim().toLowerCase();
  const rows = filteredWords()
    .filter((w) => {
      if (!q) return true;
      return w.fr.toLowerCase().includes(q) || w.it.toLowerCase().includes(q);
    })
    .slice(0, 250);

  $("browse-count").textContent = `${rows.length} parole`;
  $("browse-body").innerHTML = rows
    .map((w) => {
      const st = statusLabel(w, progress);
      return `<tr>
        <td><strong>${displayFr(w)}</strong></td>
        <td>${w.it}</td>
        <td>${w.posIt}</td>
        <td>${w.level}</td>
        <td>${st}</td>
      </tr>`;
    })
    .join("");
}

function tenseTable(title, forms) {
  const rows = (forms || [])
    .map(([fr, it]) => `<tr><td><strong>${fr}</strong></td><td>${it}</td></tr>`)
    .join("");
  return `<div>
    <h5 class="tense-title">${title}</h5>
    <table>
      <thead><tr><th>Francese</th><th>Italiano</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function verbMatchesQuery(v, q) {
  if (!q) return true;
  const inForms = (forms) =>
    (forms || []).some(
      ([fr, it]) => fr.toLowerCase().includes(q) || it.toLowerCase().includes(q)
    );
  return (
    v.fr.toLowerCase().includes(q) ||
    v.it.toLowerCase().includes(q) ||
    inForms(v.present) ||
    inForms(v.imperfect)
  );
}

function renderSubjonctif() {
  const verbs = window.SUBJONCTIF_VERBS || [];
  const q = $("subj-search").value.trim().toLowerCase();
  const shown = verbs.filter((v) => verbMatchesQuery(v, q));

  $("subj-count").textContent = `${shown.length} verbi`;
  let lastGroup = "";
  $("subj-list").innerHTML = shown
    .map((v) => {
      const groupHead =
        v.group !== lastGroup
          ? `<h3 class="subj-group">${(lastGroup = v.group)}</h3>`
          : "";
      return `${groupHead}
        <article class="verb-card">
          <header>
            <h4>${v.fr}</h4>
            <p>${v.it}</p>
          </header>
          <div class="verb-tenses">
            ${tenseTable("Presente", v.present)}
            ${tenseTable("Imperfetto", v.imperfect)}
          </div>
        </article>`;
    })
    .join("");
}

function renderStats() {
  const progress = loadProgress();
  const all = WORDS.filter((w) => !(state.hideSlang && w.slang));
  let seen = 0;
  let known = 0;
  let due = 0;
  for (const w of all) {
    const p = progressOf(w, progress);
    if (p.seen) seen += 1;
    if (p.box >= 3) known += 1;
    if (p.seen && p.due <= now()) due += 1;
  }
  const pct = all.length ? Math.round((known / all.length) * 100) : 0;
  $("stats-grid").innerHTML = `
    <div class="stat-card"><span>Parole nel mazzo</span><strong>${all.length}</strong></div>
    <div class="stat-card"><span>Già viste</span><strong>${seen}</strong></div>
    <div class="stat-card"><span>Acquisite</span><strong>${known}</strong></div>
    <div class="stat-card"><span>Da ripassare oggi</span><strong>${due}</strong></div>
    <div class="stat-card"><span>Lessico consolidato</span><strong>${pct}%</strong></div>
  `;
}

function openSubjonctif() {
  renderSubjonctif();
  showScreen("subj");
}

function bindPills(id, key) {
  $(id).addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn) return;
    $(id).querySelectorAll(".pill").forEach((p) => p.classList.remove("is-on"));
    btn.classList.add("is-on");
    state[key] = btn.dataset[key];
    updatePoolCount();
    if ($(id).closest("#screen-browse")) renderBrowse();
  });
}

function init() {
  bindPills("dir-pills", "dir");
  bindPills("level-pills", "level");
  bindPills("pos-pills", "pos");

  $("hide-slang").addEventListener("change", (e) => {
    state.hideSlang = e.target.checked;
    updatePoolCount();
    renderBrowse();
    renderStats();
  });

  $("open-subj-list").addEventListener("click", openSubjonctif);
  $("start-due").addEventListener("click", () => startSession("due"));
  $("start-new").addEventListener("click", () => startSession("new"));
  $("start-mix").addEventListener("click", () => startSession("mix"));
  $("quit-study").addEventListener("click", () => showScreen("home"));
  $("again").addEventListener("click", () => startSession(state.lastMode));
  $("back-home").addEventListener("click", () => {
    showScreen("home");
    updatePoolCount();
  });
  $("card").addEventListener("click", flipCard);
  $("rate").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-rate]");
    if (!btn) return;
    rateCard(Number(btn.dataset.rate));
  });
  $("search").addEventListener("input", renderBrowse);
  $("subj-search").addEventListener("input", renderSubjonctif);
  $("reset-progress").addEventListener("click", () => {
    if (confirm("Azzerare tutti i progressi salvati in questo browser?")) {
      localStorage.removeItem(STORE_KEY);
      renderStats();
      renderBrowse();
    }
  });

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const screen = btn.dataset.screen;
      if (screen === "browse") renderBrowse();
      if (screen === "subj") renderSubjonctif();
      if (screen === "stats") renderStats();
      showScreen(screen === "home" ? "home" : screen);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (!$("screen-study").classList.contains("is-visible")) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (!state.flipped) flipCard();
    }
    if (!state.flipped) return;
    if (e.key === "1") rateCard(0);
    if (e.key === "2") rateCard(1);
    if (e.key === "3") rateCard(2);
  });

  updatePoolCount();
}

init();
