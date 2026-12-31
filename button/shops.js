// Templates for shops: where a shop's page keeps the name, price, picture, size and colour. They come from the person's own
// MeWant, signed with that site's key. A template is data: it says where to look, and picks from what follow() in read.js can
// do. It can't bring code, and it can't change the gift's link or where the gift goes. This file checks the signature and
// every template, whoever signed it. mewant/templating.py has the same limits: see docs/shop-templates.md.
"use strict";
const PARTS = ["name", "price", "picture", "size", "colour"];
const SHOP = /^(?!www\.)(?!(?:co|com|net|org|gov|edu|ac|or|ne|go|gob|gouv|gc|ltd|plc|on|qc|bc|ab|mb|sk|ns|nb|nl|pe|yt|nt|nu)\.[a-z]{2}$)(?!(?:myshopify\.com|bigcartel\.com|blogspot\.com|wixsite\.com|square\.site|github\.io)$)(?=.{4,100}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const READS = /^(alt|content|title|value|href|src|aria-label|data-[a-z0-9-]{1,40})$/;
// What a page calls things that are about the person or that could sign somebody in. No rule may ask for those by name.
const SECRETS = /csrf|xsrf|token|secret|passw|session|e-?mail|phone|postal|street|address|billing|login|customer|account|\buser\b/i;
// What signs somebody in. No rule may look for a tag that is called that.
const SIGN_IN = /csrf|xsrf|token|secret|passw|session/i;
const CURRENCIES = ["CAD", "USD", "EUR", "GBP", "AUD", "NZD"];

// A pattern (regular expression) that can't keep a page busy: no more than two parts that repeat, nothing that repeats as a
// group, and none of what looks around or back. follow() uses it on 200 letters at most.
function safePattern(text) {
  if (typeof text !== "string" || !/^[^\u0000-\u001f]{1,100}$/.test(text)) return false;
  if ((text.match(/\\.?/g) ?? []).some(one => !/^\\([bBdDsSwW]|[^A-Za-z0-9])$/.test(one))) return false;
  const bare = text.replace(/\\.|\[\^?(?:\\.|[^\]\\])+\]/g, "x"), rest = bare.replaceAll("(?:", "(");
  if (/[[\]\\]|[)*+?}][*+{]|\(\?|\{(?!\d{1,2}(,\d{0,2})?\})/.test(rest) || (rest.match(/[*+{]/g) ?? []).length > 2) return false;
  if ((rest.match(/\?/g) ?? []).length > 2 || (rest.match(/\(/g) ?? []).length > 3 || (rest.match(/\|/g) ?? []).length > 10) return false;
  try {
    return Boolean(new RegExp(text, "i"));
  } catch {
    return false;
  }
}

// If a rule for a part can be used. One with something unknown in it is for a newer button, and is left out.
function usable(rule, part) {
  if (!rule || typeof rule !== "object" || Object.keys(rule).some(key => !["find", "read", "path", "join", "match", "drop", "currency", "hidden"].includes(key))) return false;
  const has = key => rule[key] !== undefined;
  return typeof rule.find === "string" && rule.find.length > 0 && rule.find.length <= 300 && (rule.find.match(/:has\(/gi) ?? []).length < 2
    && !/(?<!\\):[\w-]*\\|\/\*/.test(rule.find)  // other ways to write :has(
    && !SIGN_IN.test(rule.find)
    && (!has("read") || READS.test(rule.read) && !SECRETS.test(rule.read) && !has("path") && (part === "picture" || !["href", "src"].includes(rule.read)))
    && (!has("path") || Array.isArray(rule.path) && rule.path.length > 0 && rule.path.length < 13 && !has("join")
      && rule.path.every(step => typeof step === "string" && step.length > 0 && step.length <= 100 && !SECRETS.test(step) || Number.isInteger(step) && step >= 0 && step < 1000))
    && (!has("join") || typeof rule.join === "string" && rule.join.length < 4)
    && ["match", "drop"].every(key => !has(key) || safePattern(rule[key]))
    && (!has("currency") || part === "price" && CURRENCIES.includes(rule.currency))
    && (!has("hidden") || rule.hidden === true)
    && !(part === "picture" && ["join", "match", "drop"].some(has));
}

// The template for the shop of this address, with only what can be used, or null.
function templateFor(address, shops) {
  const host = new URL(address).hostname.replace(/\.$/, "");
  const fit = shops.filter(one => SHOP.test(one?.shop) && `.${host}`.endsWith(`.${one.shop}`));
  const found = fit.reduce((best, one) => !best || one.shop.length > best.shop.length ? one : best, null);
  if (!found) return null;
  const template = { shop: found.shop, trying: found.trying === true, ignore: [found.ignore ?? []].flat().filter(what => ["description", "preview"].includes(what)) };
  for (const part of PARTS) template[part] = [found[part] ?? []].flat().slice(0, 8).filter(rule => usable(rule, part));
  return template;
}

// Where to look for the publisher's own templates, and which shops to leave as this MeWant has them. Nothing if it doesn't say.
function openWhere(sent) {
  const names = list => Array.isArray(list) ? list.filter(shop => SHOP.test(shop)).slice(0, 1000) : [];
  if (!/^https:\/\/raw\.githubusercontent\.com\/[\w./-]{1,200}$/.test(sent?.feed) || !Number.isSafeInteger(sent.number)) return null;
  return { feed: sent.feed, number: sent.number, off: names(sent.off), own: names(sent.own) };
}

// All templates that count now. The publisher's that came straight from GitHub take the place of the ones from MeWant if they're
// newer. What this MeWant made itself always stays, and so does what its administrator switched off.
function inUse(templates, originals) {
  const where = templates.where;
  if (!where || !originals?.shops || originals.number <= where.number) return templates.shops;
  const own = new Set(where.own), leave = new Set([...where.own, ...where.off]);
  return [...templates.shops.filter(one => own.has(one?.shop)), ...originals.shops.filter(one => !leave.has(one?.shop))];
}

const bytes = text => Uint8Array.from(atob(text), letter => letter.charCodeAt(0));

// Checks what MeWant sent against what this button has kept, and returns what to keep now: the site's key, the number and
// version of the templates, and the templates. The first key that a site shows is the one that counts, until the person
// saves the address again. An answer in words says why the templates can't be used.
function openTemplates(sent, kept) {
  if (kept && sent.key !== kept.key) {
    return "The shop templates came with another key, so they weren't used. If your MeWant was set up anew, save its address again in this button's settings.";
  }
  const refused = "The shop templates weren't signed by your MeWant, so they weren't used.";
  try {
    if (sent.payload.length > 500000) return refused;
    const letters = new TextEncoder();
    if (!checkMlDsa87(bytes(sent.signature), letters.encode(sent.payload), bytes(sent.key), letters.encode("mewant-templates"))) return refused;
    const { number, version, shops, originals } = JSON.parse(sent.payload);
    if (!Number.isSafeInteger(number) || typeof version !== "string" || !Array.isArray(shops)) return refused;
    if (kept && number < kept.number) return "The shop templates were older than the ones this button has, so they weren't used.";
    return { key: sent.key, number, version, shops: shops.slice(0, 500), where: openWhere(originals) };
  } catch {
    return refused;
  }
}
