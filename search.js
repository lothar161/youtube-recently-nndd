/* Shared only inside the extension's isolated content-script world. */
const freshSearch = (() => {
  const periods = { today: 2, week: 3, month: 4, year: 5 };
  // Keep YouTube's current priority, duration and feature selections. Only
  // the upload window and result type are set by this panel.
  function varint(value) {
    const bytes = [];
    while (value >= 128) {
      bytes.push((value % 128) + 128);
      value = Math.floor(value / 128);
    }
    return [...bytes, value];
  }
  function fields(bytes) {
    let i = 0;
    const result = [];
    function read() {
      let value = 0;
      for (let scale = 1; i < bytes.length && scale <= 2 ** 49; scale *= 128) {
        const byte = bytes[i++];
        value += (byte & 127) * scale;
        if (byte < 128) return value;
      }
      throw Error("varint");
    }
    while (i < bytes.length) {
      const start = i, tag = read(), wire = tag % 8;
      let value;
      if (wire === 0) value = read();
      else if (wire === 2) {
        const length = read();
        value = bytes.slice(i, i + length);
        i += length;
      } else if (wire === 1 || wire === 5) i += wire === 1 ? 8 : 4;
      else throw Error("wire");
      if (i > bytes.length) throw Error("length");
      result.push({ tag, value, raw: bytes.slice(start, i) });
    }
    return result;
  }
  function nativeFilters(encoded) {
    try {
      if (!encoded || encoded.length > 4096) throw Error("empty");
      const decoded = atob(decodeURIComponent(encoded).replace(/-/g, "+").replace(/_/g, "/"));
      const top = fields(Array.from(decoded, char => char.charCodeAt(0)));
      const inner = fields(top.find(field => field.tag === 18)?.value ?? []);
      const date = inner.find(field => field.tag === 8)?.value;
      return { top, inner, period: Object.keys(periods).find(p => periods[p] === date) };
    } catch { return { top: [], inner: [] }; }
  }
  function searchParams(period, base) {
    const outer = base.top.filter(field => field.tag !== 18).flatMap(field => field.raw);
    const extra = base.inner.filter(field => field.tag !== 8 && field.tag !== 16).flatMap(field => field.raw);
    const inner = [8, periods[period], 16, 1, ...extra];
    return encodeURIComponent(btoa(String.fromCharCode(...outer, 18, ...varint(inner.length), ...inner)));
  }
  const days = { second: 1 / 86400, minute: 1 / 1440, hour: 1 / 24, day: 1, week: 7, month: 30, year: 365 };
  const idPattern = /^[\w-]{11}$/;
  const text = field => field?.simpleText ?? field?.content ?? field?.runs?.map(run => run.text).join("") ?? "";

  function age(label) {
    if (/just now|только что/i.test(label)) return 0;
    if (/yesterday|вчера/i.test(label)) return 1;
    const en = label.match(/(?:^|\s)(\d+|a|an)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i);
    if (en) return (Number(en[1]) || 1) * days[en[2].toLowerCase()];
    const ru = label.match(/(?:^|\s)(?:(\d+)\s+)?(секунд|минут|час|день|дня|дней|недел|месяц|год|лет)[а-яё]*\s+назад/i);
    if (!ru) return null;
    const units = { секунд: "second", минут: "minute", час: "hour", день: "day", дня: "day", дней: "day", недел: "week", месяц: "month", год: "year", лет: "year" };
    return Number(ru[1] ?? 1) * days[units[ru[2].toLowerCase()]];
  }

  function views(label) {
    if (/no views|нет просмотров|просмотров нет/i.test(label)) return 0;
    const match = label.match(/([\d][\d.,\s\u00a0\u202f]*?)\s*(тыс\.?|млн\.?|млрд\.?|[kmb])?\s*(?:views?\b|просмотр[а-яё]*)/i);
    if (!match) return null;
    const scale = match[2]?.toLowerCase().replace(".", "");
    const factors = { k: 1e3, тыс: 1e3, m: 1e6, млн: 1e6, b: 1e9, млрд: 1e9 };
    const digits = match[1].replace(/\s/g, "");
    return scale ? Number(digits.replace(",", ".")) * factors[scale] : Number(digits.replace(/[,.]/g, ""));
  }

  function channelPath(node) {
    if (!node || typeof node !== "object") return "";
    const browse = node.browseEndpoint;
    if (/^UC[\w-]{22}$/.test(browse?.browseId)) return "/channel/" + browse.browseId;
    if (/^\/@[^/?#\\]+$/u.test(browse?.canonicalBaseUrl ?? "")) return browse.canonicalBaseUrl;
    for (const child of Object.values(node)) {
      const path = channelPath(child);
      if (path) return path;
    }
    return "";
  }
  function readVideo(item) {
    const v = item.videoRenderer;
    let id, title, channel, published, count, path, duration = "", badges = "", upcoming = false;
    if (v) {
      id = v.videoId;
      title = text(v.title);
      channel = text(v.ownerText) || text(v.longBylineText);
      published = text(v.publishedTimeText);
      count = views(text(v.viewCountText)) ?? views(text(v.shortViewCountText));
      path = channelPath(v.ownerText) || channelPath(v.longBylineText) || channelPath(v.shortBylineText);
      const overlay = v.thumbnailOverlays?.map(o => o.thumbnailOverlayTimeStatusRenderer).find(Boolean);
      duration = text(v.lengthText) || text(overlay?.text);
      badges = [overlay?.style, ...(v.badges ?? []).map(b => b.metadataBadgeRenderer?.style)].join(" ");
      upcoming = Boolean(v.upcomingEventData);
    } else {
      const lockup = item.lockupViewModel;
      if (lockup?.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return null;
      id = lockup.contentId;
      const meta = lockup.metadata?.lockupMetadataViewModel;
      title = text(meta?.title);
      const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows ?? [];
      const parts = rows.flatMap(row => (row.metadataParts ?? []).map(p => text(p.text)));
      published = parts.find(p => age(p) !== null) ?? "";
      count = parts.map(views).find(n => n !== null) ?? null;
      channel = parts.find(p => p && age(p) === null && views(p) === null) ?? "";
      path = channelPath(rows) || channelPath(meta?.image);
      const overlays = lockup.contentImage?.thumbnailViewModel?.overlays ?? [];
      const labels = overlays.flatMap(o => o.thumbnailBottomOverlayViewModel?.badges ?? o.thumbnailOverlayBadgeViewModel?.thumbnailBadges ?? [])
        .map(b => b.thumbnailBadgeViewModel).filter(Boolean);
      duration = labels.map(b => b.text).find(t => typeof t === "string" && /^\d+(:\d{2}){1,2}$/.test(t)) ?? "";
      badges = labels.map(b => [b.badgeStyle, b.text, b.icon?.sources?.[0]?.clientResource?.imageName].join(" ")).join(" ");
      upcoming = /upcoming|scheduled/i.test(badges);
    }
    let kind = "Видео";
    if (upcoming || /UPCOMING/i.test(badges)) kind = "Анонс";
    else if (/LIVE_NOW|STYLE_LIVE\b|\bLIVE\b|ПРЯМОЙ ЭФИР/i.test(badges)) kind = "В эфире";
    else if (/streamed|трансляци|стрим/i.test(published)) kind = "Запись стрима";
    else if (/premiered|премьера/i.test(published)) kind = "Премьера";
    if (!idPattern.test(id ?? "") || !title || (!published && kind === "Видео")) return null;
    if (!/^\d+(:\d{2}){1,2}$/.test(duration)) duration = "";
    return { id, title, channel, path, published, age: age(published), views: count, duration, kind };
  }

  function page(items) {
    if (!Array.isArray(items)) throw Error("Не удалось прочитать формат выдачи YouTube.");
    const videos = [];
    let next = null;
    function collect(entries) {
      for (const item of entries) {
        if (item.itemSectionRenderer) {
          collect(item.itemSectionRenderer.contents ?? []);
        } else if (item.continuationItemRenderer) {
          next = item.continuationItemRenderer.continuationEndpoint?.continuationCommand?.token ?? next;
        } else {
          // Only direct search hits. Shelves contain unrelated recommendations.
          const video = readVideo(item);
          if (video) videos.push(video);
        }
      }
    }
    collect(items);
    return { videos, next };
  }

  // Extract JSON without executing page scripts or parsing the page as active HTML.
  function initialData(html) {
    const marker = /(?:\b(?:var\s+)?ytInitialData\s*=|window\[\s*["']ytInitialData["']\s*\]\s*=)\s*(?=\{)/g.exec(html);
    if (!marker) throw Error("YouTube не вернул результаты. Проверьте, открывается ли поиск в этой вкладке.");
    const start = marker.index + marker[0].length;
    let quoted = false, depth = 0;
    for (let i = start; i < html.length; i++) {
      const c = html[i];
      if (quoted && c === "\\") { i++; continue; }
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === "{") depth++;
      if (c === "}" && --depth === 0) return JSON.parse(html.slice(start, i + 1));
    }
    throw Error("YouTube передал неполную страницу. Повторите загрузку.");
  }

  async function request(url, options, signal) {
    const response = await fetch(url, {
      ...options, credentials: "same-origin", signal: AbortSignal.any([signal, AbortSignal.timeout(20000)])
    });
    if (!response.ok) throw Error("YouTube вернул ошибку " + response.status + ".");
    return response;
  }

  async function first(query, period, base, signal) {
    const url = new URL("/results", location.origin);
    url.search = new URLSearchParams({ search_query: query, sp: searchParams(period, base), hl: "en" });
    const html = await (await request(url, {}, signal)).text();
    const data = initialData(html);
    const results = data.contents?.twoColumnSearchResultsRenderer?.primaryContents ??
                    data.contents?.singleColumnSearchResultsRenderer;
    const parsed = page(results?.sectionListRenderer?.contents);
    const clientVersion = /"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/.exec(html)?.[1] ??
                          /"clientVersion"\s*:\s*"([^"]+)"/.exec(html)?.[1];
    const visitorData = data.responseContext?.visitorData;
    const client = { clientName: "WEB", clientVersion, hl: "en", visitorData };
    return { ...parsed, client };
  }

  async function more(client, token, signal) {
    if (!client?.clientVersion) throw Error("YouTube не передал настройки для загрузки следующих страниц.");
    const headers = { "Content-Type": "application/json", "X-YouTube-Client-Name": "1", "X-YouTube-Client-Version": client.clientVersion };
    if (client.visitorData) headers["X-Goog-Visitor-Id"] = client.visitorData;
    const response = await request("/youtubei/v1/search?prettyPrint=false", {
      method: "POST", headers, body: JSON.stringify({ context: { client }, continuation: token })
    }, signal);
    const data = await response.json();
    const actions = [...(data.onResponseReceivedCommands ?? []), ...(data.onResponseReceivedActions ?? []), ...(data.onResponseReceivedEndpoints ?? [])];
    const command = actions.map(a => a.appendContinuationItemsAction ?? a.reloadContinuationItemsCommand).find(a => a?.continuationItems);
    return page(command?.continuationItems ?? data.continuationContents?.sectionListContinuation?.contents);
  }
  async function subscribers(path, signal) {
    const response = await request(path + "?hl=en", {}, signal);
    const header = initialData(await response.text()).header;
    const legacy = text(header?.c4TabbedHeaderRenderer?.subscriberCountText);
    const modern = header?.pageHeaderRenderer?.content?.pageHeaderViewModel?.metadata?.contentMetadataViewModel;
    const labels = [legacy, ...(modern?.metadataRows ?? []).flatMap(row => (row.metadataParts ?? []).map(p => text(p.text)))];
    for (const label of labels) {
      if (/no subscribers|нет подписчиков/i.test(label)) return 0;
      if (/subscribers?\b|подписчик/i.test(label)) {
        const count = views(label.replace(/subscribers?\b|подписчик[а-яё]*/i, "views"));
        if (count !== null) return count;
      }
    }
    return null;
  }
  return { first, more, nativeFilters, subscribers };
})();
