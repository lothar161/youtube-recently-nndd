(() => {
  const host = document.createElement("div");
  host.id = "yt-fresh-plus";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { all:initial; font:14px/1.45 Roboto,Arial,sans-serif; color:var(--yt-spec-text-primary,#172225); }
    * { box-sizing:border-box; }
    [hidden] { display:none !important; }
    button,select,input { font:inherit; color:inherit; }
    button,select { cursor:pointer; }
    button:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible { outline:3px solid #399d95; outline-offset:2px; }
    button,select,input { background:var(--sheet,#fff); border:1px solid var(--line,#cbd8d6); border-radius:8px; padding:7px 10px; }
    button:hover,a.video:hover { background:var(--soft,#e8f4f2); }
    #launch,#more { background:#175f58; color:white; font-weight:600; border:0; }
    #launch:hover,#more:hover { background:#124c47; }
    #launch { position:fixed; right:18px; bottom:68px; z-index:2100; border-radius:20px; padding:9px 16px; }
    :host([data-inline]) #launch { position:static; }
    dialog { --sheet:var(--yt-spec-base-background,#fff); --soft:var(--yt-spec-badge-chip-background,#eff5f3);
      --line:var(--yt-spec-10-percent-layer,#d1ddd9); --secondary:var(--yt-spec-text-secondary,#465957);
      color:inherit; background:var(--sheet); width:min(780px,95vw); max-height:90vh; padding:0;
      border:1px solid var(--line); border-radius:18px; box-shadow:0 20px 80px #0005; }
    dialog[open] { display:flex; flex-direction:column; } dialog::backdrop { background:#101a1dcc; }
    header,footer { padding:16px 22px; flex:none; } header { border-bottom:1px solid var(--line); }
    .heading,footer,.controls { display:flex; align-items:center; gap:10px; }
    .heading,footer { justify-content:space-between; } h2 { font-size:22px; margin:0; line-height:1.2; }
    #close { padding:3px 10px; font-size:21px; } #query { margin:2px 0 14px; overflow-wrap:anywhere; }
    .controls { flex-wrap:wrap; } label { display:grid; gap:3px; font-size:12px; color:var(--secondary); }
    input,select { color:var(--yt-spec-text-primary,#172225); font-size:14px; color-scheme:inherit; }
    :host-context(html[dark]) dialog { color-scheme:dark; }
    fieldset { border:1px solid var(--line); padding:7px 12px 10px; margin:12px 0 0; border-radius:10px;
      display:flex; align-items:center; flex-wrap:wrap; gap:8px 12px; min-width:0; }
    legend { padding:0 5px; font-weight:600; } fieldset label { display:flex; align-items:center; gap:6px; }
    input { width:128px; } #range-hint { font-size:12px; max-width:260px; }
    #query,#range-hint,#status,.meta,.channel { color:var(--secondary); }
    #list { overflow-y:auto; overscroll-behavior:contain; min-height:0; padding:0 22px; }
    .video { display:flex; gap:16px; align-items:center; color:inherit; text-decoration:none; padding:12px 0; border-bottom:1px solid var(--line); }
    .poster { position:relative; width:142px; flex:none; } img { width:100%; aspect-ratio:16/9; display:block; object-fit:cover; background:var(--soft); border-radius:9px; }
    .duration { position:absolute; bottom:4px; right:4px; background:#101314e6; color:#fff; padding:1px 5px; border-radius:4px; font-size:12px; font-variant-numeric:tabular-nums; }
    .copy { display:grid; justify-items:start; min-width:0; gap:2px; } .copy strong { font-size:16px; line-height:1.3; overflow-wrap:anywhere; }
    .kind { color:var(--secondary); font-size:11px; font-weight:600; } .kind.live { background:#a42238; color:white; padding:1px 6px; border-radius:4px; }
    .meta,.channel,#status { font-size:13px; } #status { margin:0 auto 0 0; } footer { border-top:1px solid var(--line); flex-wrap:wrap; }
    button:disabled { opacity:.65; cursor:wait; }
    @media(max-width:540px), (max-height:620px) {
      header,footer { padding:10px 12px; } #list { padding:0 12px; } .poster { width:96px; } .video { gap:10px; }
      input { width:95px; } dialog[open] { display:block; overflow:auto; } #list { overflow:visible; }
    }
  `;
  root.append(style);

  function element(tag, content, id) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (id) node.id = id;
    return node;
  }
  function select(label, options) {
    const wrapper = element("label", label);
    const field = element("select");
    for (const [value, name] of options) field.add(new Option(name, value));
    wrapper.append(field);
    controls.append(wrapper);
    return field;
  }

  const launch = element("button", "Поиск по каналам", "launch");
  launch.setAttribute("aria-haspopup", "dialog");
  const dialog = element("dialog");
  dialog.setAttribute("aria-labelledby", "title");
  const header = element("header");
  const heading = element("div");
  heading.className = "heading";
  const close = element("button", "×", "close");
  close.setAttribute("aria-label", "Закрыть");
  heading.append(element("h2", "Поиск по каналам", "title"), close);
  const query = element("p", "", "query");
  const controls = element("div");
  controls.className = "controls";
  const period = select("Период", [["today", "Сегодня"], ["week", "За неделю"], ["month", "За месяц"], ["year", "За год"]]);
  period.value = "week";
  const order = select("Порядок", [["age", "Сначала свежие"], ["views", "Меньше просмотров"]]);
  const limit = select("Просмотры", [["", "Любое число"], ["100", "До 100"], ["1000", "До 1 000"], ["10000", "До 10 000"]]);
  const bounds = element("fieldset");
  bounds.append(element("legend", "Подписчики канала"));
  function numberField(name, placeholder) {
    const label = element("label", name);
    const input = element("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.placeholder = placeholder;
    label.append(input);
    bounds.append(label);
    return input;
  }
  const low = numberField("От", "0");
  const high = numberField("До", "Без предела");
  const hint = element("span", "", "range-hint");
  hint.setAttribute("role", "status");
  bounds.append(hint);
  header.append(heading, query, controls, bounds);
  const list = element("div", "", "list");
  const footer = element("footer");
  const status = element("p", "", "status");
  status.setAttribute("role", "status");
  const loadMore = element("button", "Найти ещё", "more");
  const retryChannels = element("button", "Повторить проверку каналов");
  retryChannels.hidden = true;
  const lucky = element("button", "Мне повезёт", "lucky");
  lucky.title = "Открыть случайный ролик до 1 000 просмотров в новой вкладке";
  footer.append(status, retryChannels, lucky, loadMore);
  let candidates = [];
  dialog.append(header, list, footer);
  root.append(launch, dialog);
  const numbers = new Intl.NumberFormat("ru");
  const when = new Intl.RelativeTimeFormat("ru", { numeric: "always" });
  const units = [["year", 365], ["month", 30], ["week", 7], ["day", 1], ["hour", 1 / 24], ["minute", 1 / 1440], ["second", 1 / 86400]];
  let term = "", route = "", state, base, inheritPeriod = true;
  const channelCounts = new Map();
  let channelJob;
  function activeRange() { return low.value !== "" || high.value !== ""; }
  function validRange() {
    return [low, high].every(input => input.validity.valid && (!input.value || Number.isSafeInteger(input.valueAsNumber)))
      && (!low.value || !high.value || low.valueAsNumber <= high.valueAsNumber);
  }
  function stopChannels() {
    channelJob?.abort();
    channelJob = null;
  }
  function updateChannels() {
    if (!dialog.open || !activeRange() || !validRange() || channelJob) return;
    const paths = [...new Set([...state.videos.values()].map(v => v.path))]
      .filter(path => path && !channelCounts.has(path) && !state.failed.has(path));
    if (!paths.length) return;
    const job = new AbortController();
    channelJob = job;
    async function worker() {
      while (paths.length && !job.signal.aborted) {
        const path = paths.shift();
        try {
          const count = await freshSearch.subscribers(path, job.signal);
          if (!job.signal.aborted) channelCounts.set(path, count);
        } catch {
          if (!job.signal.aborted) state.failed.add(path);
        }
        if (!job.signal.aborted) render();
      }
    }
    Promise.all([worker(), worker()]).finally(() => {
      if (channelJob !== job) return;
      channelJob = null;
      updateChannels();
      render();
    });
  }

  function reset() {
    state?.controller?.abort();
    stopChannels();
    state = { videos: new Map(), failed: new Set(), used: new Set(), pages: 0, next: null, client: null, controller: null, error: "" };
    state.opened = new Set();
    list.scrollTop = 0;
  }
  function relative(video) {
    if (video.age === null) return video.published;
    if (video.age === 0) return "только что";
    const [unit, factor] = units.find(([, value]) => video.age >= value && Math.abs(video.age / value - Math.round(video.age / value)) < 0.00001) ?? units.at(-1);
    return when.format(-Math.round(video.age / factor), unit);
  }
  function card(video) {
    const link = element("a");
    link.className = "video";
    link.href = "/watch?v=" + video.id;
    link.target = "_blank";
    link.rel = "noopener";
    const image = element("img");
    image.loading = "lazy";
    image.alt = "";
    image.src = "https://i.ytimg.com/vi/" + video.id + "/mqdefault.jpg";
    const copy = element("span");
    copy.className = "copy";
    const count = video.views === null ? "просмотры скрыты" : numbers.format(video.views) + " просм.";
    const subs = channelCounts.get(video.path);
    const channel = element("span", [video.channel, subs != null ? numbers.format(subs) + " подписчиков" : ""].filter(Boolean).join(" · "));
    channel.className = "channel";
    const details = element("span", [relative(video), count].filter(Boolean).join(" · "));
    details.className = "meta";
    const kind = element("span", video.kind);
    kind.className = video.kind === "В эфире" ? "kind live" : "kind";
    const poster = element("span");
    poster.className = "poster";
    poster.append(image);
    if (video.duration) {
      const length = element("span", video.duration);
      length.className = "duration";
      poster.append(length);
    }
    copy.append(kind, element("strong", video.title), channel, details);
    link.append(poster, copy);
    return link;
  }
  function render() {
    const active = activeRange(), valid = validRange();
    const items = [...state.videos.values()].filter(v => {
      if (!valid || (limit.value && (v.views === null || v.views > Number(limit.value)))) return false;
      const count = channelCounts.get(v.path);
      return !active || (count != null && count >= Number(low.value) && (!high.value || count <= Number(high.value)));
    });
    const field = order.value;
    candidates = items.filter(v => v.views !== null && v.views <= 1000 &&
      v.kind !== "В эфире" && v.kind !== "Анонс" && !state.opened.has(v.id));
    lucky.disabled = !candidates.length;
    items.sort((a, b) => (a[field] ?? Infinity) - (b[field] ?? Infinity) || (a.age ?? Infinity) - (b.age ?? Infinity));
    list.replaceChildren(...items.map(card));
    if (valid && !items.length && state.pages && !state.controller && !channelJob) {
      list.append(element("p", "Подходящих видео пока нет. Можно изменить фильтры" + (state.next ? " или нажать «Найти ещё»." : ".")));
    }
    const unavailable = active ? [...state.videos.values()].filter(v => !v.path || channelCounts.get(v.path) === null || state.failed.has(v.path)).length : 0;
    hint.textContent = !valid ? "Введите целые числа от нуля. Верхняя граница должна быть не меньше нижней." :
      [(channelJob ? "Проверяем каналы…" : ""), (unavailable ? "Видео без данных о подписчиках: " + unavailable : "")].filter(Boolean).join(" ");
    retryChannels.hidden = !valid || !active || !state.failed.size || Boolean(channelJob);
    const summary = "Показано " + items.length + " из " + state.videos.size + ".";
    const busy = Boolean(state.controller);
    const progress = " Страниц загружено: " + state.pages + ".";
    status.textContent = summary + progress + (state.error ? " " + state.error : busy ? " Идёт поиск…" : !state.next && state.pages ? " Конец выдачи." : "");
    if (valid && !busy && !channelJob && !candidates.length && !state.error) {
      status.textContent += " Для «Мне повезёт» пока нет новых роликов до 1 000 просмотров.";
    }
    loadMore.disabled = busy;
    loadMore.hidden = !busy && state.pages > 0 && !state.next && !state.error;
    loadMore.textContent = busy ? "Идёт поиск…" : state.error ? "Повторить" : "Найти ещё";
  }
  async function batch() {
    const current = state;
    if (current.controller || (current.pages && !current.next)) return;
    const controller = new AbortController();
    current.controller = controller;
    current.error = "";
    render();
    try {
      const maxAge = { today: 1, week: 7, month: 31, year: 366 }[period.value];
      for (let i = 0; i < 3; i++) {
        const token = current.next;
        const page = current.pages
          ? await freshSearch.more(current.client, token, controller.signal)
          : await freshSearch.first(term, period.value, base, controller.signal);
        if (controller.signal.aborted) return;
        if (page.client) current.client = page.client;
        for (const video of page.videos) {
          if (video.age === null || video.age <= maxAge) current.videos.set(video.id, video);
        }
        if (token) current.used.add(token);
        current.pages++;
        current.next = current.used.has(page.next) ? null : page.next;
        updateChannels();
        render();
        if (!current.next) break;
      }
    } catch (error) {
      if (!controller.signal.aborted) current.error = /[А-Яа-яЁё]/.test(error.message) ? error.message : "Не удалось загрузить страницу. Проверьте соединение и повторите.";
    } finally {
      if (current.controller === controller) current.controller = null;
      if (state === current && dialog.open) render();
    }
  }

  function stop() {
    stopChannels();
    state?.controller?.abort();
    if (state) state.controller = null;
  }
  launch.addEventListener("click", () => {
    if (inheritPeriod) {
      const selected = [...document.querySelectorAll("#filter-menu ytd-search-filter-renderer.selected #label yt-formatted-string")].map(n => n.textContent.trim().toLowerCase());
      const labels = { "за эту неделю": "week", "this week": "week", "за этот месяц": "month", "this month": "month", "сегодня": "today", "today": "today", "за этот год": "year", "this year": "year" };
      period.value = base.period ?? selected.map(s => labels[s]).find(Boolean) ?? "week";
      inheritPeriod = false;
    }
    launch.hidden = true;
    dialog.showModal();
    if (!state.pages) batch();
    else { updateChannels(); render(); }
  });
  function dismiss() {
    stop();
    dialog.close();
    launch.hidden = false;
    if (host.isConnected) launch.focus({ preventScroll: true });
  }
  close.addEventListener("click", dismiss);
  dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
  period.addEventListener("change", () => { reset(); batch(); });
  for (const field of [order, limit]) field.addEventListener("change", () => { list.scrollTop = 0; render(); });
  loadMore.addEventListener("click", batch);
  lucky.addEventListener("click", () => {
    if (!candidates.length) return;
    const weights = candidates.map(v => /угар|прикол|ржач|рофл|смешн|мем|фейл|funny|bloopers/i.test(v.title) ? 3 : 1);
    let ticket = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
    const index = weights.findIndex(weight => (ticket -= weight) < 0);
    const picked = candidates[index];
    window.open("/watch?v=" + picked.id, "_blank", "noopener");
    state.opened.add(picked.id);
    render();
  });
  for (const input of [low, high]) input.addEventListener("input", () => {
    if (!activeRange() || !validRange()) stopChannels();
    updateChannels();
    list.scrollTop = 0;
    render();
  });
  retryChannels.addEventListener("click", () => { state.failed.clear(); updateChannels(); render(); });

  function sync() {
    const url = new URL(location.href);
    const nextTerm = url.pathname === "/results" ? (url.searchParams.get("search_query") ?? "").trim() : "";
    const key = nextTerm ? url.pathname + url.search : "";
    if (key !== route) {
      if (dialog.open) dismiss();
      term = nextTerm;
      route = key;
      base = freshSearch.nativeFilters(url.searchParams.get("sp"));
      inheritPeriod = true;
      reset();
      query.textContent = "По запросу «" + term + "»";
    }
    if (term) mount();
    if (!term && host.isConnected) host.remove();
  }
  const toolbarSelector = "#filter-menu > #container > ytd-toggle-button-renderer";
  function mount() {
    if (dialog.open && host.isConnected) return;
    const toggle = document.querySelector(toolbarSelector);
    if (toggle && host.previousElementSibling !== toggle) {
      toggle.after(host);
      host.setAttribute("data-inline", "");
    } else if (!toggle && (!host.isConnected || host.hasAttribute("data-inline"))) {
      document.body.append(host);
      host.removeAttribute("data-inline");
    }
  }
  let pending = false;
  new MutationObserver(() => {
    if (!term || pending || (host.hasAttribute("data-inline") && host.isConnected)) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; if (term) mount(); });
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("yt-navigate-finish", sync);
  window.addEventListener("popstate", sync);
  window.addEventListener("pageshow", sync);
  sync();
})();
