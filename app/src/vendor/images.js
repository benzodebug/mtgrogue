// Copied from Babam/mtg-site/shared/images.js on 2026-12-27 (the user's own MTG Workshop site). Keep changes small and noted.
// Card image lookup shared by the deckbuilder and the collection page.
//
// Asking Scryfall's API for one image per card gets the site rate-limited
// (HTTP 429) once a collection has a few hundred cards. Instead, cards are
// looked up 75 at a time with POST /cards/collection, and the images then load
// straight from Scryfall's image CDN, which has no such limit. Results are kept
// in localStorage so each card is only ever looked up once per browser.
//
//   CardImages.peek(name, set, num)     -> URL string | null (no image) | undefined (not looked up yet)
//   CardImages.back(name, set, num)     -> back-face URL for double-faced cards, else null
//   CardImages.url(entry, size)         -> entry resized: "small" | "normal" | "art_crop"
//   CardImages.request(cards)           -> Promise; cards = [{ name, set, num }]
//   CardImages.lookup(name, set, num)   -> Promise<URL | null>
//   CardImages.pt(name, set, num, back) -> "2/3" for creatures (back: the back face's), else null;
//                                          undefined while not looked up yet
//   CardImages.onUpdate(cb)             -> cb(keys) after each batch resolves
//   CardImages.remember(scryfallCard)   -> caches a card already fetched (a search result)
//
// num is the collector number. It picks the exact printing: the showcase,
// borderless or extended-art version rather than the set's regular one.
// Without it (or if Scryfall doesn't know that number) the card's name is used.
(function () {
  // v3 also stores power/toughness. Older versions are dropped, so each card is
  // looked up once more (in the same 75-card batches) to get it.
  const STORE_KEY = "mtg.cardImages.v3";
  const BATCH = 75;
  const GAP_MS = 600; // Scryfall asks for 50–100 ms between API requests // Roguewalker: was 120; Scryfall answers 429 above about 2 a second

  const cache = new Map();   // "name|SET" or "name|SET|#num" -> normal-size front URL, or null when Scryfall has no match
  const backs = new Map();   // same keys -> normal-size back URL (double-faced cards only)
  const pts = new Map();     // same keys -> [front P/T, back P/T], e.g. ["2/2", "4/4"]; null where not a creature
  try {
    localStorage.removeItem("mtg.cardImages.v1");
    localStorage.removeItem("mtg.cardImages.v2");
    for (const [k, front, back, pt, backPt] of JSON.parse(localStorage.getItem(STORE_KEY) || "[]")) {
      cache.set(k, front);
      if (back) backs.set(k, back);
      pts.set(k, [pt || null, backPt || null]);
    }
  } catch {}

  let saveTimer;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      // [key, front, back, P/T, back P/T], with empty values at the end left off
      const rows = [...cache].map(([k, front]) => {
        const row = [k, front, backs.get(k) || null, ...(pts.get(k) || [null, null])];
        while (row.length > 2 && row[row.length - 1] == null) row.pop();
        return row;
      });
      try { localStorage.setItem(STORE_KEY, JSON.stringify(rows)); }
      catch { try { localStorage.removeItem(STORE_KEY); } catch {} } // storage full: start over next time
    }, 400);
  }

  const keyOf = (name, set, num) => `${name}|${(set || "").toUpperCase()}${num ? `|#${num}` : ""}`;
  const listeners = new Set();
  const queue = [];                 // { key, name, set, stage } waiting to be looked up
  const queued = new Map();         // key -> Promise resolving when that key is settled
  const resolvers = new Map();      // key -> resolve()
  let running = false;

  function settle(key, [front, back, pt, backPt] = [null, null, null, null]) {
    cache.set(key, front);
    if (back) backs.set(key, back);
    pts.set(key, [pt || null, backPt || null]);
    queued.delete(key);
    resolvers.get(key)?.();
    resolvers.delete(key);
  }

  const ptText = o => o && o.power != null && o.toughness != null ? `${o.power}/${o.toughness}` : null;

  // [front, back, front P/T, back P/T]. Transforming and modal double-faced cards
  // have an image per face; split, adventure and flip cards share one image and
  // get no back. Each face of a double-faced card has its own P/T.
  function imagesOf(card) {
    const faces = card.card_faces || [];
    const pt = ptText(card) || ptText(faces[0]);
    if (card.image_uris) return [card.image_uris.normal, null, pt, null];
    return [faces[0]?.image_uris?.normal || null, faces[1]?.image_uris?.normal || null, pt, ptText(faces[1])];
  }

  // Identifier to try for a lookup stage:
  // -1 exact printing (set + collector number), 0 exact name + set,
  // 1 front face + set, 2 name anywhere, 3 front face anywhere
  function identifier(job) {
    const front = job.name.split(" // ")[0];
    switch (job.stage) {
      case -1: return { set: job.set.toLowerCase(), collector_number: job.num };
      case 0: return job.set ? { name: job.name, set: job.set.toLowerCase() } : { name: job.name };
      case 1: return { name: front, set: job.set.toLowerCase() };
      case 2: return { name: job.name };
      default: return { name: front };
    }
  }
  function nextStage(job) {
    const hasFace = job.name.includes(" // ");
    for (let s = job.stage + 1; s <= 3; s++) {
      if ((s === 1 || s === 3) && !hasFace) continue;
      if (s === 1 && !job.set) continue;
      if (s === 2 && !job.set) continue;
      return s;
    }
    return -1;
  }

  // Compares identifiers the way Scryfall echoes them back in not_found,
  // whatever their key order or letter case
  const sigOf = id => JSON.stringify(Object.keys(id).sort().map(k => [k, String(id[k]).toLowerCase()]));

  async function post(identifiers) {
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await fetch("https://api.scryfall.com/cards/collection", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ identifiers })
        });
      } catch (e) {
        // (Roguewalker, 2026-12-28) A refusal without CORS headers looks like a network error here: try again later,
        // or the cards stay blank until the page is reloaded
        if (attempt >= 5) throw e;
        await new Promise(r => setTimeout(r, 2000 * 2 ** attempt));
        continue;
      }
      if (res.status === 429 && attempt < 4) {
        // Rate limited: back off and try again
        const wait = (Number(res.headers.get("Retry-After")) || 2 ** attempt) * 1000;
        await new Promise(r => setTimeout(r, wait));
        continue;
      }
      if (!res.ok) throw new Error(`Scryfall returned HTTP ${res.status}`);
      return res.json();
    }
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      while (queue.length) {
        // Take up to BATCH jobs with distinct identifiers; matching results back to
        // jobs relies on each identifier appearing only once per request
        const jobs = [], ids = [], seen = new Set(), later = [];
        while (queue.length && jobs.length < BATCH) {
          const job = queue.shift();
          const id = identifier(job);
          const sig = sigOf(id);
          if (seen.has(sig)) { later.push(job); continue; }
          seen.add(sig);
          jobs.push(job);
          ids.push(id);
        }
        queue.unshift(...later);
        const done = [];
        try {
          const data = await post(ids);
          const missing = new Set((data.not_found || []).map(sigOf));
          // Found cards come back in request order, minus the missing ones
          let i = 0;
          for (let j = 0; j < jobs.length; j++) {
            if (missing.has(sigOf(ids[j]))) {
              const stage = nextStage(jobs[j]);
              if (stage >= 0) queue.push({ ...jobs[j], stage });
              else { settle(jobs[j].key); done.push(jobs[j].key); }
            } else {
              const card = data.data[i++];
              settle(jobs[j].key, imagesOf(card));
              window.CardPrices?.note(jobs[j].key, card);   // (shared/prices.js, where loaded: the prices come free)
              done.push(jobs[j].key);
            }
          }
        } catch (e) {
          // Network trouble: give up on this batch for now without caching anything,
          // so the cards are retried next time they are requested
          console.warn("Card image lookup failed:", e);
          for (const job of jobs) {
            queued.delete(job.key);
            resolvers.get(job.key)?.();
            resolvers.delete(job.key);
          }
        }
        if (done.length) {
          persist();
          listeners.forEach(cb => { try { cb(done); } catch (e) { console.error(e); } });
        }
        if (queue.length) await new Promise(r => setTimeout(r, GAP_MS));
      }
    } finally {
      running = false;
    }
  }

  window.CardImages = {
    keyOf,
    peek(name, set, num) {
      return cache.get(keyOf(name, set, num));
    },
    back(name, set, num) {
      return backs.get(keyOf(name, set, num)) || null;
    },
    pt(name, set, num, back = false) {
      const key = keyOf(name, set, num);
      if (!cache.has(key)) return undefined;
      return pts.get(key)?.[back ? 1 : 0] ?? null;
    },
    url(entry, size = "normal") {
      return entry ? entry.replace("/normal/", `/${size}/`) : entry;
    },
    request(cards) {
      const waits = [];
      for (const { name, set, num } of cards) {
        if (!name) continue;
        const key = keyOf(name, set, num);
        if (cache.has(key)) continue;
        if (!queued.has(key)) {
          queued.set(key, new Promise(r => resolvers.set(key, r)));
          // An exact printing needs both the set and the number
          const exact = !!(num && set);
          queue.push({ key, name, set: set || "", num: exact ? String(num) : "", stage: exact ? -1 : 0 });
        }
        waits.push(queued.get(key));
      }
      if (waits.length) run();
      return Promise.all(waits);
    },
    async lookup(name, set, num) {
      await this.request([{ name, set, num }]);
      const key = keyOf(name, set, num);
      return cache.has(key) ? cache.get(key) : undefined;
    },
    onUpdate(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    // A card already fetched from Scryfall (e.g. a search result): its images go
    // straight into the cache under its exact printing, so it needn't be looked up
    remember(card) {
      const key = keyOf(card.name, card.set, card.collector_number);
      window.CardPrices?.note(key, card);
      if (cache.has(key)) return;
      const [front, back, pt, backPt] = imagesOf(card);
      cache.set(key, front);
      if (back) backs.set(key, back);
      pts.set(key, [pt || null, backPt || null]);
      persist();
    }
  };
})();
