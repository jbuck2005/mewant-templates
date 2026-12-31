// Finds the gift on the shop's page that is open. It runs in that page when somebody presses the button,
// and again for a few seconds if the page is still loading.
// It only reads: it changes nothing, sends nothing, and its answer goes back to popup.js. The answer is the value of
// the last line: how far the page has loaded, and the gift, or null when there is none. MeWant checks everything again, so
// nothing here is trusted.
(() => {
  const words = tag => (tag?.textContent || "").replace(/\s+/g, " ").trim();
  const text = value => typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  // What the person's MeWant says about this shop, if anything: see shops.js, which checked it before popup.js left it here.
  const template = globalThis.mewantTemplate ?? null, ignored = what => Boolean(template?.ignore.includes(what));
  const meta = (...names) => {
    if (ignored("preview")) return "";
    for (const name of names) {
      const found = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.content?.trim();
      if (found) return found;
    }
    return "";
  };
  const web = link => {
    try {
      const url = new URL(link, location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? url : null;
    } catch {
      return null;
    }
  };

  // A price as people write it: $24.97, C $59.99, $24.97 CAD, 24,99 $. Words such as Now, and /ea for each, can be around it.
  const money = /^(?!WAS|REG|ORD)(?:[A-Z]{1,3}\s?)?[$€£¥]\s?\d[\d.,\s]*(?:CAD|USD|EUR|GBP|AUD)?$|^(?:CAD|USD|EUR|GBP|AUD)\s?\d[\d.,\s]*$|^\d[\d.,\s]*(?:[$€£]|CAD|USD|EUR)$/;
  const around = /^(?:now|sale|price|sale price|our price|only|maintenant|prix|solde)\b\s?:?\s*|\s?(?:\+|\/?\s?\b(?:ea|each|ch)\b\.?)$/gi;
  const number = price => {
    const digits = price.replace(/[^\d.,]/g, "").replace(/[.,]+$/, ""), cents = digits.match(/[.,](\d{1,2})$/)?.[1] ?? "";
    return Number(`${digits.slice(0, cents ? -cents.length - 1 : undefined).replace(/\D/g, "")}.${cents}`);
  };
  let heading = null;  // the tag with the gift's name
  const letters = tag => parseFloat(getComputedStyle(tag).fontSize) || 0;

  // The price in a tag, or "". The cents can be small and raised, without a point: a large 199 and a small 00.
  function amount(tag) {
    const pieces = [], walker = document.createTreeWalker(tag, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (walker.currentNode.data.trim()) pieces.push(walker.currentNode);
    // Some shops write the price twice: once for screen readers, in a tag of one pixel, and once in parts that show.
    const showing = pieces.filter(piece => { const box = piece.parentElement.getBoundingClientRect(); return box.width > 1 && box.height > 1; });
    if (showing.length) pieces.splice(0, pieces.length, ...showing);
    let line = "";
    pieces.forEach((piece, n) => {
      const cents = n && /^\s*\d\d\s*$/.test(piece.data) && /\d\s*$/.test(line) && !/[.,]\d{0,2}\s*$/.test(line)
        && letters(piece.parentElement) < letters(pieces[n - 1].parentElement);
      line += cents ? `.${piece.data}` : piece.data;
    });
    line = line.replace(/\s+/g, " ").trim().replace(around, "");
    return money.test(line) ? line.replace(/(\d)\s+(?=[\d.,])|([.,])\s+(?=\d)/g, "$1$2") : "";
  }

  // The words right beside a price can say that it's the old one, a saving, one payment of many, for a weight, or for buying many.
  function another(tag) {
    const beside = side => {
      for (let part = tag, n = 0; part && n < 4; part = part.parentElement, n++) {
        for (let next = part[side]; next; next = next[side]) if (next.nodeType !== Node.COMMENT_NODE && !/^(CAD|USD|EUR|GBP|AUD)?$/.test(words(next))) return words(next);
      }
      return "";
    };
    return /(^|[^\p{L}])(was|were|reg|regular|regular price|list|list price|save|you save|saving|savings|compare at|msrp|before|payments of|était|ord|courant|épargnez|économisez)[\s.:]*$/iu.test(beside("previousSibling"))
      || /^(\/|per\b|a\b|par\b)\s?(\d|k?g\b|lbs?\b|oz\b|m?l\b|mo\b|month|week|mois)|^(\/\s?\p{L}+\s*)?\(?(lowest price|(for|when you buy|if you buy|buy)\s\d|\d+\s?\+|\d+ or more)/iu.test(beside("nextSibling"));
  }

  function amazon() {
    // The last one is on the pages for phones.
    const name = words(document.querySelector("#productTitle, #ebooksProductTitle") || document.querySelector("#title"));
    const id = location.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:\/|$)/)?.[1];
    if (!name || !id) return null;
    // A price that is crossed out, or that is for one piece of a pack, has the class a-text-price.
    let price = "";
    for (const tag of document.querySelectorAll("#corePrice_feature_div .a-price, #corePriceDisplay_desktop_feature_div .a-price, "
        + "#corePriceDisplay_mobile_feature_div .a-price, #tmmSwatches .selected .a-price, #tmmSwatches .selected .slot-price")) {
      if (tag.classList.contains("a-text-price")) continue;
      // The part for screen readers is whole. The part that shows can be split over several lines.
      const whole = words(tag.querySelector(".a-offscreen"));
      price = /\d/.test(whole) ? whole : words(tag.querySelector("[aria-hidden]") || tag).replace(/\s/g, "");
      if (/\d/.test(price)) break;
      price = "";
    }
    const image = document.querySelector("#landingImage, #imgBlkFront, #ebooksImgBlkFront, #main-image");
    return { name, price, picture: image?.dataset.oldHires || image?.dataset.aHires || image?.src || "", url: `${location.origin}/dp/${id}` };
  }

  // Names in a description sometimes hold codes, such as &#39; for an apostrophe.
  const CODES = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">", reg: "®", trade: "™", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘",
    eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", ccedil: "ç", ocirc: "ô" };
  const plain = value => value.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(\w+));/gi, (all, number, hex, name) =>
    name ? CODES[name] ?? all : String.fromCodePoint(number ? Number(number) : parseInt(hex, 16))).replace(/\s+/g, " ").trim();

  // Shops describe their items for search engines, as a list of things inside things.
  function described() {
    if (ignored("description")) return null;
    const queue = [];
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        // Some shops leave line breaks inside the texts, which isn't allowed.
        queue.push(JSON.parse(script.textContent.replace(/[\u0000-\u001f]+/g, " ")));
      } catch { /* Some shops write it wrong. */ }
    }
    for (let n = 0; n < queue.length && n < 5000; n++) {
      const thing = queue[n];
      if (Array.isArray(thing)) queue.push(...thing);
      else if (thing && typeof thing === "object") {
        if ([thing["@type"]].flat().some(kind => /^(https?:\/\/schema\.org\/)?Product(Group)?$/.test(kind))) return thing;
        queue.push(thing["@graph"], thing.mainEntity);
      }
    }
    return null;
  }

  // Other shops mark the parts of the page itself. Suggestions can be marked too, so with several, none of them counts
  // unless it has the heading's name.
  function marked(heading) {
    if (ignored("description")) return {};
    const items = [...document.querySelectorAll('[itemtype$="schema.org/Product"]')];
    const parts = (item, name) => [...item.querySelectorAll(`[itemprop="${name}"]`)];
    const read = tag => tag?.getAttribute("content")?.trim() || words(tag);
    const item = items.length > 1 ? items.find(one => heading && read(parts(one, "name")[0]) === heading) : items[0];
    if (items.length && !item) return {};
    const costs = new Set(parts(item ?? document, "price").filter(tag => !tag.closest("del, s, strike"))
      .map(tag => /^\d[\d.,]*$/.test(read(tag)) ? read(tag) : amount(tag)).filter(price => /[1-9]/.test(price)));
    const [price] = costs, image = item && parts(item, "image")[0];
    return {
      name: item && read(parts(item, "name")[0]), picture: image && (image.getAttribute("content") || image.currentSrc || image.src || image.href),
      price: costs.size !== 1 ? "" : /^\d[\d.,]*$/.test(price) ? `${price} ${read(parts(item ?? document, "priceCurrency")[0])}`.trim() : price,
    };
  }

  // The price in a description. If it depends on a size or colour that the address doesn't name, there is only `fits`, which
  // says if a price on the page can be the one. `picture` finds the picture that goes with a price.
  function cost(product) {
    const list = value => [value].flat().filter(thing => thing && typeof thing === "object");
    const offers = [...list(product?.offers).map(offer => ({ offer, of: offer })),
      ...list(product?.hasVariant).flatMap(one => list(one.offers).map(offer => ({ offer, of: one })))];
    for (const one of offers) {
      // A shop can give the old price here as well, marked as such.
      const now = list(one.offer.priceSpecification).find(part => !/ListPrice|Strikethrough|SRP|RegularPrice/i.test(text(part.priceType)));
      const all = { ...now, ...one.offer }, price = text(all.price) || text(all.lowPrice);
      Object.assign(one, { price: `${price} ${text(all.priceCurrency)}`.trim(), low: number(price), high: number(text(all.price) || text(all.highPrice) || price) });
    }
    // Some shops write 0 until a size is chosen.
    const known = offers.filter(one => one.low > 0);
    const here = new URL(location.href), page = url => url && url.pathname + url.search;
    const chosen = known.find(one => here.search && [one.offer, one.of].some(thing => (text(thing.url) || text(thing["@id"]))
        && page(web(text(thing.url) || text(thing["@id"]))) === page(here)))
      ?? known.find(one => [one.offer.sku, one.of.sku, one.of.productID].map(text).some(id => id.length > 4 && [...here.searchParams.values()].includes(id)));
    const left = chosen ? [chosen] : known;
    const fits = (one, price) => one.low <= number(price) && number(price) <= one.high;
    return {
      price: left.length && left.every(one => one.low === one.high && one.low === left[0].low) ? left[0].price : "",
      fits: price => !left.length || left.some(one => fits(one, price)),
      picture: price => {
        const pictures = new Set(left.filter(one => price && fits(one, price)).map(one => image(one.of)));
        return pictures.size === 1 ? [...pictures][0] : "";
      },
    };
  }
  // Some shops give the address of a list of pictures, which is no picture.
  const image = thing => [thing?.image].flat().map(picture => text(picture) || text(picture?.url) || text(picture?.contentUrl))
    .find(link => link && !/\.(json|xml|html?)(\?|$)/i.test(link)) ?? "";

  // Some shops change the page without loading it anew, and leave the description of the item before. It belongs to this page
  // if its name has enough words in common with the heading or the title.
  const split = value => new Set(value.toLowerCase().match(/[\p{L}\d]{2,}/gu));
  const shared = (these, those) => these.size ? [...these].filter(word => those.has(word)).length / these.size : 1;
  function stale(name, heading) {
    return Boolean(name && heading) && Math.max(shared(split(heading), split(name)), shared(split(name), split(`${heading} ${document.title}`))) < 0.34;
  }

  // The item before can have a similar name, as in shops where each colour is an item of its own. Then its number gives it away: the
  // address that is open has one, and the addresses in the description only have others.
  function elsewhere(links) {
    const numbers = url => url ? (url.pathname + url.search).match(/\d{5,}/g) ?? [] : [];
    const here = numbers(new URL(location.href)), theirs = links.map(text).filter(Boolean).flatMap(link => numbers(web(link)));
    return location.pathname.search(/\d{5,}/) >= 0 && theirs.length > 0 && !theirs.some(one => here.includes(one));
  }
  const links = thing => !thing || typeof thing !== "object" ? [] : [thing.url, thing["@id"],
    ...[thing.offers, thing.hasVariant].flat().flatMap(links)];

  // AliExpress makes small copies of its pictures, with the size after the name.
  const whole = link => /^https:\/\/[^/]+\.(alicdn|aliexpress-media)\.com\//.test(link) ? link.replace(/(\.(?:jpe?g|png|webp))_.*$/i, "$1") : link;

  // How much of a picture shows. The other pictures of a row that slides are as large, but cut off by the frame around it.
  const uncut = tag => {
    let { left, right, top, bottom } = tag.getBoundingClientRect();
    for (let part = tag.parentElement; part && part !== document.body; part = part.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(part), box = part.getBoundingClientRect();
      if (overflowX !== "visible") [left, right] = [Math.max(left, box.left), Math.min(right, box.right)];
      if (overflowY !== "visible") [top, bottom] = [Math.max(top, box.top), Math.min(bottom, box.bottom)];
    }
    return Math.max(0, right - left) * Math.max(0, bottom - top);
  };
  const address = tag => [tag.currentSrc, tag.getAttribute("src") && tag.src, tag.dataset.src].find(found => /^https?:/.test(found));

  // The largest picture on the page that is described with words of the gift's name. After somebody chooses another colour,
  // it's the right one, and the picture for other sites can still be the one from before.
  function shown(name) {
    const at = heading?.getBoundingClientRect(), all = split(name);
    let picture = "", area = 40000;
    for (const tag of document.images) {
      const box = tag.getBoundingClientRect(), link = address(tag), about = split(tag.alt);
      if (!link || !about.size || box.width * box.height <= area || box.top - (at?.height ? at.top : 0) > innerHeight || shared(about, all) < 0.5) continue;
      if (uncut(tag) > area) [picture, area] = [link, uncut(tag)];
    }
    return picture;
  }

  // Some shops name only a small copy of the picture in the description, and show a large one. A copy counts as small by the size
  // in its address, or by what the page has loaded. The large one is the same picture in another size, or one described with
  // the gift's name.
  function sharper(picture, name) {
    const url = web(picture), wide = tag => Math.max(tag.naturalWidth, tag.naturalHeight), all = [...document.images].filter(address);
    if (!url) return picture;
    const sizes = /(^|[/_.-])(\d{2,4})x(\d{2,4})?(?=[/_.-])/g, same = one => one && one.host + one.pathname.replace(sizes, "$1");
    const told = [...url.pathname.matchAll(sizes)].flatMap(([, , w, h]) => [Number(w), Number(h ?? 0)])
      .concat(["w", "wid", "width"].map(part => Number(url.searchParams.get(part)) || 0));
    const size = Math.max(0, ...all.filter(tag => address(tag) === url.href).map(wide)) || Math.max(...told);
    if (!size || size >= 300) return picture;
    const larger = all.filter(tag => wide(tag) > size), copies = larger.filter(tag => same(web(address(tag))) === same(url));
    const named = shown(name);
    const best = copies.sort((one, two) => wide(two) - wide(one))[0] ?? larger.find(tag => address(tag) === named);
    return best ? address(best) : picture;
  }

  // Some pages describe nothing, or leave out the price. Then this looks where a person would: the price in the largest
  // letters near the top, the longest line just above it, and the largest picture. `title` is the tag with the gift's
  // name, if the page has one, and then the price has to be close to it. Two prices of the same size are for two things,
  // as in a list of search results, so neither counts.
  // `fits` says if a price can be the gift's.
  function seen(title, fits = () => true) {
    const place = tag => {
      const box = tag.getBoundingClientRect();
      return { top: box.top + scrollY, bottom: box.bottom + scrollY, area: box.width * box.height };
    };
    const near = tag => {
      const { top, area } = place(tag);
      return area > 0 && top < 3 * innerHeight;
    };
    const all = [...document.body?.querySelectorAll("*") ?? []].slice(0, 20000);
    const from = title ? place(title).top - 300 : 0, to = title ? place(title).bottom + innerHeight : 3 * innerHeight;
    let price = null, cost = "", size = 0, two = false;
    for (const tag of all) {
      // A part of the price found before, such as the $298 of $298.00, isn't another price.
      if (price?.contains(tag) || tag.textContent.length > 400 || words(tag).length > 40 || !/\d/.test(tag.textContent) || !/[$€£¥]|[A-Z]{3}/i.test(tag.textContent) || !near(tag) || place(tag).top < from || place(tag).top > to) continue;
      const found = amount(tag);
      if (!found || !fits(found) || another(tag)) continue;
      // The digits can be larger than the rest, and the old price is crossed out.
      const parts = [tag, ...tag.querySelectorAll("*")];
      if (tag.closest("del, s, strike") || parts.concat(tag.parentElement ?? []).some(part => getComputedStyle(part).textDecorationLine.includes("line-through"))) continue;
      const largest = Math.max(...parts.map(letters));
      if (largest > size) [price, cost, size, two] = [tag, found, largest, false];
      else if (largest === size && found !== cost) two = true;
    }
    if (two) price = null;
    let name = "", picture = "", area = 0;
    const end = price ? place(price).top : 0;
    for (const tag of all) {
      if (price && tag.childElementCount < 4 && !/^(SCRIPT|STYLE|NOSCRIPT|A|BUTTON)$/.test(tag.tagName)) {
        const line = words(tag), { top, bottom } = place(tag);
        if (line.length > 14 && line.length < 400 && line.length > name.length && near(tag) && bottom <= end + 5 && end - top < 500
          && letters(tag) >= 12) name = line;
      }
      if (tag.tagName !== "IMG" || !near(tag)) continue;
      const link = address(tag);
      if (link && place(tag).area > Math.max(area, 10000) && uncut(tag) > Math.max(area, 10000)) [picture, area] = [link, uncut(tag)];
    }
    return { name, picture: whole(picture), price: price ? cost : "" };
  }

  // Shops name the address of an item without what they add for each visit. It leaves out the chosen colour or size too, so
  // those parts are added again. It can be left over from the item before, or be the home page or a whole department, so it
  // counts only if it has the last part of the address that is open.
  function plainest() {
    const here = new URL(location.href.split("#")[0]), site = url => url.hostname.replace(/^(www|m)\./, "");
    const last = here.pathname.split("/").filter(Boolean).at(-1);
    const told = [document.querySelector('link[rel="canonical"]')?.href, meta("og:url")].map(link => link && web(link))
      .find(url => url?.protocol === "https:" && site(url) === site(here) && last && url.pathname.split("/").includes(last));
    // An address that ends in the item's number needs nothing else either.
    const plain = told ?? (/\d{6,}(\.\w+)?$/.test(last ?? "") && new URL(here.pathname, here));
    if (!plain) return here.href;
    const choice = /^(id|pid|piid|v\d)$|(^|_)(var|variants?|variation\d*|attr(ibute)?s?|storage|capacity|(sku|product|prod|goods|item|article)s?(id|code)?|style|model|options?|colou?r|couleur|size|sz|taille|width|length|pack)(_|$)/;
    for (const [name, value] of here.searchParams) {
      const parts = name.replace(/([a-z0-9])(?=[A-Z])/g, "$1_").toLowerCase().replace(/[^a-z0-9]+/g, "_");
      if (choice.test(parts)) plain.searchParams.set(name, value);
    }
    // The address can keep the colour from before. The chosen button often has an address of its own, with the same part in it.
    for (const { tag, part } of options().chosen) {
      const own = web(tag.dataset.url || tag.getAttribute("href") || "")?.searchParams;
      for (const name of [...plain.searchParams.keys()]) if (part.test(name) && own?.get(name)) plain.searchParams.set(name, own.get(name));
    }
    plain.hash = "";
    return plain.href;
  }

  // A title often ends with the shop's name, as in "Blue kettle | Example Shop".
  function unbranded(title) {
    const [, name, shop] = title.match(/^(.{4,})\s[-–—|]\s(.+)$/) ?? [], bare = line => line.toLowerCase().replace(/[^\p{L}\d]/gu, "");
    return name && [meta("og:site_name"), ...location.hostname.replace(/^(www|m)\./, "").split(".").slice(0, -1)].some(one => one && bare(one) === bare(shop)) ? name.trim() : title;
  }

  function other() {
    // The title for other sites often ends with the shop's name, and the heading doesn't.
    // Of several headings, the gift's is the one with the words of the page's title, and then the largest one that shows.
    const rank = tag => {
      const box = tag.getBoundingClientRect(), line = words(tag);
      return box.width * box.height > 1 && line ? 1000 * Math.round(3 * shared(split(line), split(document.title))) + letters(tag) : 0;
    };
    heading = [...document.querySelectorAll("h1")].reduce((best, tag) => !best || rank(tag) > rank(best) ? tag : best, null);
    // A heading can hold a button too, such as Temu's "Local warehouse".
    const alone = heading?.cloneNode(true);
    alone?.querySelectorAll("button, [role=button]").forEach(part => part.remove());
    const short = words(alone) || words(heading);
    const about = described(), named = plain(text(about?.name)), other = Boolean(short) && elsewhere(links(about));
    const old = stale(named, short) || other && named !== short, product = old ? null : about;
    const headline = meta("og:title", "twitter:title").replace(/\s+/g, " ");
    const lost = stale(headline, short) || short && !headline.includes(short) && elsewhere([meta("og:url")]), told = (...names) => lost ? "" : meta(...names);
    const title = lost ? "" : unbranded(headline), page = marked(short);
    // Some shops' titles are only the words of the address, and the heading says it all.
    const fuller = title && short.length > title.length && shared(split(title), split(short)) >= 0.5;
    const offer = cost(product);
    const gift = {
      name: plain(text(product?.name)) || page.name || (short.length > 3 && title.startsWith(short) || fuller ? short : title || short),
      price: offer.price,
      picture: image(product) || told("og:image", "twitter:image") || page.picture || "",
      url: plainest(),
    };
    const others = [`${told("product:price:amount", "og:price:amount")} ${told("product:price:currency", "og:price:currency")}`.trim(), page.price ?? ""];
    gift.price ||= others.find(price => /\d/.test(price) && offer.fits(price)) ?? "";
    // After another item, or another colour, what the page shows is newer than anything it says about itself.
    const newer = other || old;
    if (newer || !gift.name || !gift.price || !gift.picture) {
      const looked = seen(gift.name && gift.name.includes(short) && short ? heading : null, newer ? undefined : offer.fits);
      for (const part of ["name", "price", "picture"]) gift[part] = newer && part !== "name" && looked[part] || gift[part] || looked[part];
      // If the described price shows there too, it's right after all, and a larger one can be for something else.
      const before = newer ? cost(about).price : "";
      if (before && seen(heading, price => number(price) === number(before)).price) gift.price = before;
    }
    const { searchParams } = new URL(location.href), colour = options().color || searchParams.get("colour") || searchParams.get("color");
    // If the address still has the colour from before, so does the description.
    const behind = [...new URL(gift.url).searchParams].some(([name, value]) => searchParams.has(name) && searchParams.get(name) !== value);
    gift.picture = colour && shown(`${gift.name} ${colour}`) || behind && seen(heading).picture || offer.picture(gift.price) || gift.picture;
    gift.picture = sharper(gift.picture, gift.name);
    return gift;
  }

  // The part of a class before "--" is a name that AliExpress gives it, and the rest changes. Its page for phones has no
  // description, and the picture that it gives to other sites is the same for every item.
  function aliexpress() {
    const phone = {
      name: words(document.querySelector('div[class*="titleText--"]')),
      price: words(document.querySelector('[class*="priceWrap--"] [class*="current--"], [class*="price-default--current"]')),
      picture: whole(document.querySelector('img[class*="mainImage--"]')?.src || ""),
    };
    const usual = other();
    if (meta("og:type") === "activity") usual.picture = seen().picture;
    const title = document.title.replace(/\s+[-–|]\s+AliExpress\b.*$/i, "").trim();
    const gift = { url: usual.url };
    for (const part of ["name", "price", "picture"]) gift[part] = phone[part] || usual[part];
    gift.name ||= /^(aliexpress\b.*)?$/i.test(title) ? "" : title;
    return gift;
  }

  // The size and colour that are chosen on the page. Shops write "Colour: Black" above the choices, or mark the chosen one for
  // screen readers. Two answers for the same thing are for two gifts, so neither counts.
  function options() {
    const KINDS = { size: /^(?:(?:select|choose|pick) (?:an? |your )?)?(size|taille)\b/i, color: /^(?:(?:select|choose|pick) (?:an? |your )?)?(colou?r|couleur)\b/i };
    const no = /\b(select|choose|pick|guide|chart|required|please|choisi\p{L}*|sélection\p{L}*|(?<!one )size|colou?r|taille|couleur|out of stock|sold out)\b/iu;
    const value = line => line.length > 0 && line.length < 41 && !no.test(line) && !/[$€£:]/.test(line) ? line : "";
    // Reviews and other gifts further down name sizes too.
    const at = heading?.getBoundingClientRect(), end = (at?.height ? at.bottom + scrollY : innerHeight) + 2 * innerHeight;
    const showing = tag => { const box = tag.getBoundingClientRect(); return box.width * box.height > 0 && box.top + scrollY < end; };
    // Several sizes in one text, or measurements, aren't a choice.
    const several = /[,|]|\b(\d?x{0,4}[sl]|m)\s+(\d?x{0,4}[sl]|m)\b|^\d+([.]\d)?(\s\d+([.]\d)?)+$|\d\s?(mm|cm)\b|\dx?\s?x\s?\d.*x\s?\d/i;
    const label = tag => tag.getAttribute("aria-label") || words(document.getElementById(tag.getAttribute("aria-labelledby")?.split(" ")[0] ?? ""))
      || words(tag.querySelector(":scope > legend"));
    const found = { size: new Set(), color: new Set() }, coded = { size: new Set(), color: new Set() }, closed = new Set(), chosen = [];
    const add = (name, line, to = found) => {
      for (const kind in KINDS) if (KINDS[kind].test(name) && value(line)) to[kind].add(value(line));
    };
    const ask = ':is(select, input[type="radio"]:checked, [role="radio"][aria-checked="true"], [role="option"][aria-selected="true"], button[aria-pressed="true"], button[aria-checked="true"])';
    for (const tag of document.querySelectorAll(ask)) {
      const own = tag.labels?.[0];
      if (!showing(tag) && !(own && showing(own))) continue;
      if (tag.tagName === "SELECT") {
        const line = words(tag.selectedOptions[0]);
        if (tag.value) add(label(tag) || words(own) || (tag.name || tag.id).replace(/^.*(size|colou?r).*$/i, "$1"), line);
        continue;
      }
      let name = "";
      for (let part = tag.parentElement, n = 0; part && n < 6 && !name; part = part.parentElement, n++) {
        const line = label(part) || words(part.previousElementSibling);
        if (Object.values(KINDS).some(kind => kind.test(line)) && line.length < 60) name = line;
      }
      name ||= (tag.name ?? "").replace(/^.*(size|colou?r).*$/i, "$1");
      const line = (tag.getAttribute("aria-label") || words(own) || words(tag) || tag.title || tag.value || "").replace(/^(size|colou?r|taille|couleur)\s*:?\s*/i, "").replace(/,?\s*(is )?selected$/i, "");
      add(name, line);
      // Sometimes only the shop's own names for the parts say it, such as data-testid="color-swatches". Those count if nothing else does.
      for (let part = tag, n = 0; part && n < 5 && !name; part = part.parentElement, n++) {
        const own = [part.id, ...Object.values(part.dataset)].join(" ");
        name = own.match(/(?:^|[^a-z])(size|colou?r)s?[ _-]?(?:swatch|option|select|picker|list|button)/i)?.[1] ?? "";
        if (name) add(name, line, coded);
      }
    }
    // Other shops mark the chosen button only with the class "selected", or with that word for screen readers. The button's own label
    // has to say what it's for, such as "Select Colour White". Or a closed list says "Size M". A tab named "Size & Fit" isn't a choice.
    // The class goes before the word, because Roots leaves the word "selected" at every size.
    const marked = { size: found.size.size, color: found.color.size };
    const picked = tag => /(^|\s)(is-)?(selected|active|checked)(\s|$)/i.test(tag.getAttribute("class"));
    const LABEL = /^(select |choose |pick )?(size|colou?r|taille|couleur)(\s?:)?\s+(.+)$/i, SIZE = /^(one size|\d?x{0,4}[sml]|\d{1,2}([.]\d)?)$/i, said = [];
    const choose = ({ tag, kind, line }) => {
      add(kind, line);
      chosen.push({ tag, part: kind === "color" ? /colou?r|couleur/i : /size|taille/i });
    };
    for (const tag of document.querySelectorAll('button, [role="button"], [role="combobox"], a[aria-label]')) {
      if (!showing(tag)) continue;
      const [, verb, name, colon, rest = ""] = (tag.getAttribute("aria-label") || words(tag)).trim().match(LABEL) ?? [];
      const kind = name && (/colou?r|couleur/i.test(name) ? "color" : "size"), line = rest.replace(/,?\s*(is )?selected$/i, "").replace(/\s+[—–-]\s+[^—–-]*\b(left|stock|sold out|last|low)\b.*$/i, "");
      if (!kind || marked[kind] || !(verb || colon || kind === "size" && SIZE.test(line))) continue;
      const about = document.getElementById(tag.getAttribute("aria-describedby")?.split(" ")[0] ?? "");
      if (picked(tag) || [...tag.children].some(picked)) choose({ tag, kind, line });
      else if (/^selected$/i.test(words(about))) said.push({ tag, kind, line });
      else if (kind === "size" && !verb && SIZE.test(line) && LABEL.test(words(tag))) closed.add(line);
    }
    for (const kind in found) {
      const only = said.filter(one => one.kind === kind);
      if (!found[kind].size && only.length === 1) choose(only[0]);
    }
    if (!found.size.size && closed.size === 1) add("size", [...closed][0]);
    const marks = { size: found.size.size, color: found.color.size };
    // The words, if nothing is marked. The label and its answer are at most two pieces of text, because more are the choices.
    // A longer label, such as "Ring Size: 15", counts only right above the choices, because lists of measurements have those too.
    // A plain "Size:" wins over those, and any size over a length.
    const longer = { size: new Set(), color: new Set() }, lengths = new Set();
    const above = tag => {
      const next = tag.nextElementSibling;
      return next && (next.querySelectorAll(":is(a, button, input, option, [role=radio]):not(p *)").length > 1
        || next.querySelector('[class*="selected" i], [aria-current]:not([aria-current="false"]), [aria-checked="true"], [aria-pressed="true"]'));
    };
    for (const tag of document.querySelectorAll("p, span, div, legend, label, h2, h3, h4, dt, strong, b")) {
      if (tag.textContent.length > 200) continue;
      const line = words(tag), [, more, name, rest] = line.match(/^(?:selected )?((?:[\p{L}-]+ ){0,2})(size|colou?r|taille|couleur|length|longueur)\s?:\s?(.+)$/iu) ?? [];
      const kind = name && (/colou?r|couleur/i.test(name) ? "color" : "size"), long = /^l/i.test(name);
      if (!kind || marks[kind] || !showing(tag) || tag.closest("[itemprop=review]")) continue;
      if ((more || long) && (/\b(model|purchased|bought|reviewer|popular)/i.test(more) || !above(tag))) continue;
      const walker = document.createTreeWalker(tag, NodeFilter.SHOW_TEXT);
      let pieces = 0;
      while (walker.nextNode()) if (/[^\s:]/.test(walker.currentNode.data)) pieces++;
      if (pieces < 3 && !several.test(rest) && value(rest)) (long ? lengths : more ? longer[kind] : found[kind]).add(value(rest));
    }
    if (!longer.size.size) longer.size = lengths;
    for (const kind in found) found[kind] = [found, longer, coded].find(lines => lines[kind].size)?.[kind] ?? found[kind];
    const only = kind => found[kind].size === 1 ? [...found[kind]][0] : "";
    return { size: told("size") || only("size"), color: told("colour") || only("color"), chosen };
  }

  // What a template finds for a part of the gift, or "". Then the usual way of reading has to do.
  const answers = new Map();
  function told(part) {
    if (!answers.has(part)) answers.set(part, (template?.[part] ?? []).reduce((found, rule) => found || follow(rule, part), ""));
    return answers.get(part);
  }

  // An email address in a picture's address. In kettle@2x.jpg there is none.
  const EMAIL = /[\w.+-](@|%40)(?![\d.]+x\b)[\w-]+(\.[\w-]+)*\.[a-z]{2,}/i;

  const FILE = /\.(jpe?g|png|webp|gif|avif)([?#]|$)/i;

  // The same as in shops.js, which isn't in the page.
  const SECRETS = /csrf|xsrf|token|secret|passw|session|e-?mail|phone|postal|street|address|billing|login|customer|account|\buser\b/i;
  const SIGN_IN = /csrf|xsrf|token|secret|passw|session/i;

  // Everything a template can do: find parts of the page with a CSS selector, read their words or one attribute, or a value
  // inside the data of a script; join pieces; keep or drop what fits a pattern; and add a currency.
  function follow(rule, part) {
    let tags = [];
    try {
      tags = [...document.querySelectorAll(rule.find)].slice(0, 200);
    } catch { /* This browser doesn't know that selector. */ }
    const showing = tag => { const box = tag.getBoundingClientRect(); return box.width * box.height > 0; };
    const from = tag => {
      if (["name", "property", "itemprop", "id"].some(key => (tag.tagName === "META" ? SECRETS : SIGN_IN).test(tag.getAttribute(key) ?? ""))) return "";
      if (rule.path) {
        if (tag.tagName !== "SCRIPT" || !/^application\/(ld\+)?json$/.test(tag.type) || tag.textContent.length > 3000000) return "";
        try {
          const value = text(rule.path.reduce((thing, step) => Object.hasOwn(thing, step) ? thing[step] : undefined, JSON.parse(tag.textContent)));
          return part !== "picture" || /^(https?:)?\/\//.test(value) || FILE.test(value) ? value : "";
        } catch {
          return "";
        }
      }
      // What somebody typed, an address or a sign-in is never read. A hidden part can be for another item, but the dot of a choice is
      // often hidden.
      const choice = tag.matches("input[type=radio], input[type=checkbox]");
      if (tag.matches("script, style, textarea") || tag.isContentEditable || tag.tagName === "INPUT" && !choice) return "";
      if (tag.closest("address, select[autocomplete]") || tag.closest("form")?.querySelector("input[type=password]")) return "";
      if (!rule.hidden && !choice && !tag.closest("head") && !showing(tag)) return "";
      const value = rule.read ? (tag.getAttribute(rule.read) ?? "").trim() : part === "picture" ? address(tag) ?? "" : null;
      // Nobody sees the picture's address before it's sent. So a tag that isn't made for pictures has to name a picture file.
      if (part === "picture") return tag.matches("img, source, link, meta") || FILE.test(value) ? value : "";
      if (value !== null) return value;
      return tag.tagName === "SELECT" ? words(tag.selectedOptions[0]) : part === "price" && rule.join === undefined && amount(tag) || words(tag);
    };
    const most = part === "picture" ? 2000 : 200;
    let found = "";
    if (rule.join === undefined) for (const tag of tags) if (found ||= from(tag)) break;
    if (rule.join !== undefined) found = tags.map(from).filter(Boolean).join(rule.join);
    // Only a whole address counts, or one that starts with /. Anything else, such as a code or a name, isn't a picture's address.
    if (part === "picture") return /^(https?:\/)?\/./.test(found) && found.length <= most && !EMAIL.test(found) && web(found)?.href || "";
    found = found.slice(0, most).replace(/\s+/g, " ").trim();
    if (rule.match) {
      const fits = found.match(new RegExp(rule.match, "i"));
      found = fits ? fits[1] ?? fits[0] : "";
    }
    if (rule.drop) found = found.replace(new RegExp(rule.drop, "i"), "");
    found = found.trim();
    if (/[^\s@]@[^\s@]+\.[a-z]{2,}/i.test(found)) return "";  // an email address is never part of a gift
    if (part !== "price") return found.length <= (part === "name" ? 200 : 60) ? found : "";
    found = found.replace(around, "");
    if (rule.currency && /^\d[\d.,\s]*$/.test(found)) found = `${found} ${rule.currency}`;
    return money.test(found) && /[1-9]/.test(found) ? found : "";
  }

  // Somebody pressed "Something's wrong?", so this lists the pictures and prices on the page, for the person to choose from.
  // `find` is where each one is, as a template says it, and "" if there's no simple way to say it.
  function choices(gift) {
    const showing = tag => { const box = tag.getBoundingClientRect(); return box.width * box.height > 0; };
    const pictures = new Map(), prices = new Map(), wide = tag => Math.max(tag.naturalWidth, tag.naturalHeight);
    const images = [...document.images].filter(tag => /^https:/.test(address(tag)) && wide(tag) >= 100 && showing(tag) && !EMAIL.test(address(tag)));
    const area = tag => { const box = tag.getBoundingClientRect(); return box.width * box.height; };
    for (const tag of images.sort((one, two) => area(two) - area(one))) {
      const url = whole(address(tag)), same = url.split("?")[0];
      if (!pictures.has(same)) pictures.set(same, { value: url, find: where(tag, "picture", gift, web(address(tag))?.href) });
    }
    for (const url of [image(described()), meta("og:image")].map(link => link && web(link)?.href)) {
      if (/^https:/.test(url) && !EMAIL.test(url) && !pictures.has(url.split("?")[0])) pictures.set(url.split("?")[0], { value: url, find: "" });
    }
    const tags = [...document.body.querySelectorAll("*")].slice(0, 20000).filter(tag => tag.textContent.length < 100 && /\d/.test(tag.textContent)
      && !tag.matches("script, style, option") && showing(tag) && tag.getBoundingClientRect().top + scrollY < 3 * innerHeight);
    const size = tag => Math.max(...[tag, ...tag.querySelectorAll("*")].map(letters));
    for (const { tag, price } of tags.map(tag => ({ tag, price: amount(tag), size: size(tag) })).filter(one => /[1-9]/.test(one.price)).sort((one, two) => two.size - one.size)) {
      if (!prices.get(price)?.find) prices.set(price, { value: price, find: where(tag, "price", gift, price) });
    }
    return { pictures: [...pictures.values()].slice(0, 12), prices: [...prices.values()].slice(0, 8) };
  }

  // A place on the page in the simplest words: tags, and what shops call the parts, such as .product-price. Only names with a
  // common word for a part of a shop's page count, and none with a number or a word of the gift's name, so a place says
  // nothing about the gift or the person. It has to lead back to the same picture or price.
  function where(tag, part, gift, value) {
    const PLAIN = /(^|[^a-z])(price|pricing|cost|amount|sale|offer|buy|product|pdp|detail|info|summary|main|hero|primary|image|img|picture|photo|media|gallery|carousel|slide|slider|zoom|thumb|thumbnail)s?([^a-z]|$)/;
    const name = split(gift?.name ?? ""), apart = word => word.replace(/([a-z])(?=[A-Z])/g, "$1-").toLowerCase();
    const plain = word => /^[A-Za-z_-]{3,40}$/.test(word) && PLAIN.test(apart(word)) && !SECRETS.test(word) && !SIGN_IN.test(word)
      && !apart(word).split(/[^a-z]+/).some(one => name.has(one) && !PLAIN.test(one));
    const pieces = one => {
      const kind = /^[a-z]+[1-6]?$/.test(one.localName) && !["div", "span"].includes(one.localName) ? one.localName : "", said = [];
      for (const key of ["itemprop", "data-testid", "data-test", "data-test-id", "data-qa", "data-component", "data-role"]) {
        if (plain(one.getAttribute(key) ?? "")) said.push(`${kind}[${key}="${one.getAttribute(key)}"]`);
      }
      for (const word of one.classList) {
        // Some shops add letters that change with every version of their site, as in price__xK3aq. The rest stays.
        const [, stays, changes] = word.match(/^([A-Za-z-]+_{1,2})([A-Za-z\d]{4,})$/) ?? [];
        if (stays && !PLAIN.test(apart(changes))) {
          if (plain(stays)) said.push(`${kind}[class*="${stays}"]`);
        } else if (plain(word)) said.push(`${kind}.${word}`);
      }
      return kind ? [...said, kind] : said;
    };
    const right = find => find.length <= 300 && follow({ find }, part) === value;
    const own = pieces(tag), parents = [];
    for (let up = tag.parentElement; up && up !== document.body && parents.length < 10; up = up.parentElement) parents.push(...pieces(up).filter(piece => /[.[]/.test(piece)));
    for (const find of own) if (/[.[]/.test(find) && right(find)) return find;
    for (const over of parents) for (const piece of own.length ? own : ["span", "div"].filter(kind => kind === tag.localName)) if (right(`${over} ${piece}`)) return `${over} ${piece}`;
    return "";
  }

  // Only Amazon's own pages have these parts. On any other page of Amazon's, such as a search, there is no single gift.
  const found = /(^|\.)amazon\.[a-z.]{2,6}$/.test(location.hostname) ? amazon()
    : /(^|\.)aliexpress\.(com|us|ru)$/.test(location.hostname) ? aliexpress() : other();
  // Some shops hand out their pictures through a page of their own that names the real address, and that page may refuse MeWant's server.
  // MeWant's server doesn't take AVIF pictures. Temu's address says which kind to send.
  const original = url => {
    const inside = url?.pathname.endsWith("/_next/image") && url.searchParams.get("url");
    if (url?.search.includes("imageMogr2/")) url.search = url.search.replace("/format/avif", "/format/webp");
    return inside && /^https:\/\//.test(inside) ? web(inside) ?? url : url;
  };
  for (const part of ["name", "price", "picture"]) if (found && told(part)) found[part] = told(part);
  const state = document.readyState;
  if (globalThis.mewantChoices) {
    globalThis.mewantChoices = false;
    return choices(found);
  }
  if (!found?.name || !web(found.url)) return { state, gift: null };
  return { state, gift: {
    name: found.name.slice(0, 200),
    price: found.price.replace(/^\D*\d+\.\d(?=\D*$)/, "$&0").slice(0, 40),  // 45.9 is 45.90
    url: found.url.slice(0, 2000),
    picture: (found.picture && original(web(found.picture))?.href || "").slice(0, 2000),
    ...(({ size, color }) => ({ size, color }))(options()),
    // Which parts came from the template.
    ...(template && { told: ["name", "price", "picture", "size", "colour"].filter(told) }),
  } };
})();
