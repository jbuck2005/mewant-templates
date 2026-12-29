// Tries a shop template on a saved page, with the reading code of the MeWant button itself: see instructions.md.
//
//     node try.js TEMPLATE PAGE --address LINK [--want part=value ...] [--phone]
//
// The page can't run its scripts here, and nothing on it can reach the internet.
"use strict";
const fs = require("fs"), path = require("path");
const HELP = `node try.js TEMPLATE PAGE --address LINK [--want part=value ...] [--phone]

TEMPLATE   the template, such as shops/shop.example.com.json
PAGE       a saved page: .mhtml (best) or .html
--address  the page's own address, starting with https://. An .mhtml file knows it already
--want     what the right answer is, for name, price, picture, size or colour. Empty (--want size=) means nothing may be found
--phone    shows the page as on a phone`;
const stop = (...lines) => {
  console.error(...lines);
  process.exit(2);
};
const button = (file, names) => new Function(`${fs.readFileSync(path.join(__dirname, "button", file), "utf8")}\nreturn { ${names} };`)();
const { PARTS, SHOP, usable, templateFor } = button("shops.js", "PARTS, SHOP, usable, templateFor");
const { neatPrice, tidy } = button("site.js", "neatPrice, tidy");
// Two ways to write the same price. A plain $ fits any dollar, because the button shows it by where people live.
const cost = price => {
  const [, sign, digits] = neatPrice(price, "").match(/^(\D*?)\s*(\d[\d.,]*)\D*$/) ?? [];
  return digits && { sign: sign.trim(), digits: Number(digits.replace(/[.,](?=\d{3})/g, "").replace(",", ".")) };
};
const same = (a, b) => [a, b].every(Boolean) && a.digits === b.digits && (a.sign === b.sign || [a, b].some(one => !one.sign || one.sign === "$" && [a, b].every(two => /\$$/.test(two.sign))));
const RULE = ["find", "read", "path", "join", "match", "drop", "currency", "hidden"];

function options(all) {
  const found = { files: [], want: {}, phone: false, address: "" };
  for (let n = 0; n < all.length; n++) {
    if (all[n] === "--phone") found.phone = true;
    else if (all[n] === "--address") found.address = all[++n] ?? "";
    else if (all[n] === "--want") {
      const [, part, value] = (all[++n] ?? "").match(/^(\w+)=([^]*)$/) ?? [];
      if (!PARTS.includes(part)) stop(`--want needs one of ${PARTS.join(", ")}, such as --want price=24.50`);
      found.want[part] = value.trim();
    } else if (all[n].startsWith("--")) stop(HELP);
    else found.files.push(all[n]);
  }
  if (found.files.length !== 2) stop(HELP);
  return found;
}

// What the button wouldn't take, in words. It leaves such a rule out without a sound.
function problems(template) {
  if (!template || typeof template !== "object" || Array.isArray(template)) return ["The file has to be one template, in { }."];
  const wrong = [];
  if (!SHOP.test(template.shop)) wrong.push('"shop" has to be the shop\'s address in small letters, without https:// and www.');
  for (const key of Object.keys(template)) if (!["shop", "ignore", ...PARTS].includes(key)) wrong.push(`"${key}" isn't something a template can have.`);
  if (template.ignore !== undefined && !(Array.isArray(template.ignore) && template.ignore.every(one => ["description", "preview"].includes(one)))) {
    wrong.push('"ignore" is a list with "description", "preview" or both.');
  }
  if (Object.keys(template).length < 2) wrong.push("The template says nothing about the shop.");
  for (const part of PARTS) {
    const rules = [template[part] ?? []].flat();
    if (rules.length > 8) wrong.push(`${part}: 8 rules at most.`);
    rules.forEach((rule, n) => {
      if (usable(rule, part)) return;
      const keys = rule && typeof rule === "object" ? Object.keys(rule) : [];
      const bad = keys.filter(key => !RULE.includes(key) || !usable({ find: "a", [key]: rule[key] }, part));
      wrong.push(`${part}, rule ${n + 1}: ${!keys.includes("find") ? 'needs "find".' : bad.length ? `not allowed as it is: ${bad.map(key => `"${key}"`).join(", ")}.` : 'some of its keys don\'t go together, such as "path" with "read" or "join".'}`);
    });
  }
  return wrong;
}

// An .mhtml file holds the page as it looked, and its styles, each with its own address.
function unpack(data) {
  const head = piece => {
    const end = piece.search(/\r?\n\r?\n/), lines = piece.slice(0, end).replace(/\r?\n[ \t]+/g, " ");
    return { get: name => lines.match(new RegExp(`^${name}:\\s*(.*)$`, "im"))?.[1].trim() ?? "", body: piece.slice(end).replace(/^\r?\n\r?\n/, "") };
  };
  const top = head(data.toString("latin1")), edge = top.get("Content-Type").match(/boundary="?([^";]+)/i)?.[1];
  if (!edge) stop("That .mhtml file can't be read.");
  const parts = new Map();
  let first = "";
  for (const piece of top.body.split(`--${edge}`).slice(1, -1)) {
    const { get, body } = head(piece.replace(/^\r?\n/, "")), way = get("Content-Transfer-Encoding").toLowerCase();
    const bytes = way === "base64" ? Buffer.from(body, "base64") : way !== "quoted-printable" ? Buffer.from(body, "latin1")
      : Buffer.from(body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))), "latin1");
    const link = get("Content-Location").replace(/^cid:/, "https://inside.invalid/");
    first ||= link;
    if (!parts.has(link)) parts.set(link, { kind: get("Content-Type"), bytes });
  }
  if (!first) stop("That .mhtml file has no page in it.");
  parts.get(first).bytes = Buffer.from(parts.get(first).bytes.toString("latin1").replaceAll("cid:", "https://inside.invalid/"), "latin1");
  return { first, parts };
}

function playwright() {
  for (const name of ["playwright", "playwright-core"]) try { return require(name); } catch { /* the next one */ }
  return stop("This needs Playwright: npm install playwright && npx playwright install chromium");
}

async function browser() {
  const { chromium } = playwright();
  // Not even the name of a site on the page is looked up.
  const args = ["--host-resolver-rules=MAP * ~NOTFOUND", "--no-proxy-server"];
  let wrong;
  for (const channel of [undefined, "chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel, args });
    } catch (error) {
      wrong ??= error;
    }
  }
  return stop(`No browser could be started. Try: npx playwright install chromium\n${wrong.message.split("\n")[0]}`);
}

// A plain square stands in for every picture, because the real ones aren't fetched.
const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ccc"/></svg>';

async function show(browser, file, { address, phone }) {
  const data = fs.readFileSync(file), saved = /\.mht(ml)?$/i.test(file) ? unpack(data) : null, folder = path.resolve(path.dirname(file));
  address = (address || saved?.first || "").split("#")[0];
  if (!/^https?:\/\/[^/]+\.[^/]+/.test(address)) stop("Add the page's own address: --address https://…");
  address = new URL(address).href;
  const page = await browser.newPage({ viewport: phone ? { width: 412, height: 915 } : { width: 1366, height: 900 }, isMobile: phone, hasTouch: phone, serviceWorkers: "block" });
  let given = false;
  await page.route("**/*", async route => {
    const request = route.request(), link = request.url(), kind = request.resourceType();
    if (kind === "document" && request.frame() === page.mainFrame() && !given) {
      given = true;
      const { bytes, kind: type } = saved ? saved.parts.get(saved.first) : { bytes: data, kind: "text/html" };
      // The page's own scripts stay off, and it still thinks that scripts are on, so <noscript> parts don't show.
      return route.fulfill({ body: bytes, headers: { "content-type": /charset/i.test(type) ? type : "text/html; charset=utf-8", "content-security-policy": "script-src 'none'" } });
    }
    if (kind === "image") return route.fulfill({ contentType: "image/svg+xml", body: SQUARE });
    if (kind !== "stylesheet") return route.fulfill({ status: 204 });
    if (saved?.parts.has(link)) return route.fulfill({ contentType: "text/css", body: saved.parts.get(link).bytes });
    // A page saved as "complete" has its styles in a folder beside it.
    const [, own] = decodeURIComponent(new URL(link).pathname).match(/\/([^/]+_files\/.+\.css)$/) ?? [], style = own && path.resolve(folder, own);
    if (style?.startsWith(folder + path.sep) && fs.existsSync(style)) return route.fulfill({ contentType: "text/css", body: fs.readFileSync(style) });
    return route.fulfill({ contentType: "text/css", body: "" });
  });
  await page.goto(address, { waitUntil: "load", timeout: 60000 });
  return { page, address };
}

const READER = fs.readFileSync(path.join(__dirname, "button", "read.js"), "utf8");
async function read(page, template) {
  await page.evaluate(found => { globalThis.mewantTemplate = found; }, template);
  const { gift } = await page.evaluate(READER);
  return gift && { ...gift, colour: gift.color, url: tidy(gift.url) };
}

async function main() {
  const asked = options(process.argv.slice(2)), [file, saved] = asked.files;
  let template;
  try {
    template = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    stop(`${file}: ${error.message}`);
  }
  if (!fs.existsSync(saved)) stop(`${saved}: there's no such file.`);
  const wrong = problems(template);
  if (wrong.length) stop(`The button wouldn't take this template:\n- ${wrong.join("\n- ")}`);

  const running = await browser();
  const { page, address } = await show(running, saved, asked);
  const ready = templateFor(address, [template]);
  if (!ready) stop(`This template is for ${template.shop}, and the page is from ${new URL(address).hostname}.`);

  const before = await read(page, null), after = await read(page, ready);
  const says = (gift, part) => gift?.[part] ? part === "price" ? neatPrice(gift.price) : gift[part] : "(nothing)";
  console.log(`Page: ${address}${asked.phone ? " (phone)" : ""}\n\nRULES`);
  for (const part of PARTS) {
    for (const [n, rule] of ready[part].entries()) {
      const count = await page.evaluate(find => { try { return document.querySelectorAll(find).length; } catch { return -1; } }, rule.find);
      const only = Object.fromEntries([["shop", ready.shop], ["ignore", ready.ignore], ...PARTS.map(one => [one, one === part ? [rule] : []])]);
      const alone = count < 0 ? null : await read(page, only), found = alone?.told.includes(part);
      console.log(`${part}, rule ${n + 1}: ${count < 0 ? "this browser doesn't know that selector" : `${count} on the page fit "find", and the rule gives ${found ? JSON.stringify(says(alone, part)) : "nothing"}`}`);
    }
  }
  let bad = 0;
  console.log("\nTHE GIFT");
  for (const part of PARTS) {
    const now = says(after, part), by = after?.told.includes(part) ? "template" : "button's own rules", old = says(before, part);
    let verdict = "";
    if (part in asked.want) {
      const want = asked.want[part] || "(nothing)";
      const right = [now, after?.[part]].includes(want) || part === "price" && same(cost(want), cost(now));
      verdict = right ? "RIGHT  " : "WRONG  ";
      if (!right) bad++;
      if (!right) verdict += `wanted ${JSON.stringify(want)}, got `;
    }
    console.log(`${part.padEnd(8)}${verdict}${JSON.stringify(now)} (${by}${old === now ? "" : `; without the template: ${JSON.stringify(old)}`})`);
  }
  console.log(`link    ${after?.url ?? "(nothing)"}`);
  if (Object.keys(asked.want).length) console.log(bad ? `\n${bad} WRONG` : "\nALL RIGHT");
  else console.log("\nNothing was compared. Add --want for each part, with what a person sees on the page.");
  await running.close();
  process.exitCode = bad ? 1 : 0;
}
main().catch(error => stop(error.message));
