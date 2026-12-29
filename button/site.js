// The permission to ask for: one site, which is the person's own MeWant. Firefox doesn't take a port number here.
"use strict";
const HERE = "";  // the address of the MeWant that this copy was downloaded from, which fills it in: see button.py
const pattern = site => {
  const { protocol, hostname } = new URL(site);
  return `${protocol}//${hostname}/*`;
};

// The address of an AliExpress item without the codes that AliExpress adds for the visit and for this browser. Nothing for
// any other page.
const aliexpress = page => {
  const { hostname, origin, pathname } = new URL(page);
  const item = /(^|\.)aliexpress\.(com|us|ru)$/.test(hostname) && pathname.match(/^\/(?:item|i)\/(?:[^/]+\/)?(\d{6,20})\.html$/);
  return item ? `${origin}/item/${item[1]}.html` : "";
};

// The parts of a link that say who found the item or that could sign somebody in. They stay here: MeWant would drop them, but they
// aren't its business. The patterns are the same as in mewant/importing.py.
const TRACKING = /^(?:utm_.*|gclid|gbraid|wbraid|dclid|fbclid|msclkid|ttclid|yclid|irclickid|srsltid|mkt_tok|epik|_hs.*|_kx|mc_[ce]id|ref_?|tag|_ga|_gl|igshid|spm|scm|pvid|browser_id|aff_.*)$/i;
const PRIVATE = /(^|_)([a-z]*token|[a-z]*sess(ion|n|id)?(id)?|sid|auth|oauth|sig|signature|jwt|password|passwd|pwd|secret|otp|credentials?|e?mail|phone|postal|postcode|zip|login|user(name|id)?|customer(id)?|account(id)?|visitor(id)?|member(id)?|uid|(client|profile|cart|order|click)_?id|(first|last)_?name|address|tel|telephone|mobile|ticket|bearer|r?tkn|saml_?response|((api|access|auth|private)_?|^)key)(_|$)/;
const PRIVATE_VALUE = /[^@\s](@|%40)[^@%\s]+\.[a-z]{2,}|^eyJ[\w-]+\.[\w-]+\./i;
function tidy(link) {
  const url = new URL(link);
  url.username = url.password = url.hash = "";
  url.pathname = url.pathname.replace(/;[a-z]{0,20}(?:sess|sid)[a-z]{0,20}=[^/;]*|\/\(S\([^/]*\)\)/gi, "");
  const names = [...url.searchParams.keys()].map(name => name.toLowerCase()), signingIn = names.includes("code") && names.includes("state");
  url.search = url.search.slice(1).split("&").filter(part => {
    const [[name, value] = ["", ""]] = new URLSearchParams(part);
    const words = name.replace(/([a-z0-9])(?=[A-Z])/g, "$1_").toLowerCase().replace(/[^a-z0-9]+/g, "_");
    return !TRACKING.test(name) && !PRIVATE.test(words) && !PRIVATE_VALUE.test(value) && !(signingIn && words === "code");
  }).join("&");
  return url.href;
}

// 328 CAD or CA$328, as shops write it for others, the way people here do: $328.00. Where people live, by the computer's
// time zone, a plain $ means their own dollar. The time zone stays here. The table is the same as in mewant/importing.py.
const DOLLARS = {
  CAD: ["CA$", /^(?:America\/(Atikokan|Blanc-Sablon|Cambridge_Bay|Coral_Harbour|Creston|Dawson|Dawson_Creek|Edmonton|Fort_Nelson|Glace_Bay|Goose_Bay|Halifax|Inuvik|Iqaluit|Moncton|Montreal|Nipigon|Pangnirtung|Rainy_River|Rankin_Inlet|Regina|Resolute|St_Johns|Swift_Current|Thunder_Bay|Toronto|Vancouver|Whitehorse|Winnipeg|Yellowknife)|Canada\/.*)$/],
  USD: ["US$", /^(?:America\/(Adak|Anchorage|Boise|Chicago|Denver|Detroit|Indianapolis|Juneau|Los_Angeles|Louisville|Menominee|Metlakatla|New_York|Nome|Phoenix|Sitka|Yakutat|(Indiana|Kentucky|North_Dakota)\/.*)|Pacific\/Honolulu|US\/.*)$/],
  AUD: ["A$", /^(?:Australia\/.*)$/], NZD: ["NZ$", /^(?:Pacific\/(Auckland|Chatham)|NZ)$/],
};
const SHORT = { C: "CAD", CA: "CAD", US: "USD", A: "AUD", AU: "AUD", NZ: "NZD" };
function neatPrice(price, zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const [, before, whole, cents = "", after] = price.match(/^(?:(CAD|USD|AUD|NZD|EUR|GBP|(?:CA|C|US|AU|A|NZ)(?= ?\$)) ?)?\$? ?(\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.(\d{1,2})0{0,4})? ?(CAD|USD|AUD|NZD|EUR|GBP)?$/) ?? [];
  const code = after ?? SHORT[before] ?? before;
  if (!code) return price;
  const [sign, home] = DOLLARS[code] ?? [{ EUR: "€", GBP: "£" }[code]];
  return `${home?.test(zone) ? "$" : sign}${Number(whole.replaceAll(",", "")).toLocaleString("en-CA")}.${cents.padEnd(2, "0")}`;
}
