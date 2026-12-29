# Shop templates for MeWant

MeWant is a gift registry with a browser button that adds a gift from a shop's page. The button finds the gift by itself in most shops. Where it reads a shop wrongly, a template tells it where that shop keeps the name, price, picture, size or colour.

Each shop has its own file in [`shops`](shops). They're put together in [`shops.json`](shops.json), and a MeWant site can subscribe to that one.

## Subscribe

You need to be the administrator of a MeWant site that has feeds of shop templates.

1. Open **Management**, then **Shops**, and look for **Subscribe to a feed**.
2. Paste this address and press **Subscribe**:

   ```
   https://raw.githubusercontent.com/jbuck2005/mewant-templates/main/shops.json
   ```

3. Tick the shops you want and press **Save the ticks**. If a shop is listed twice, tick only one of the two.

Your site looks at the file every day. Changes to the shops you ticked then reach everybody's button by themselves. New shops wait for a tick.

## What to know first

- A template is plain data. It can't hold code, change a gift's link or send anything.
- Your site checks every template and signs it with its own key. The button turns away any other.
- Whoever can change these files can change how the button reads the shops you ticked. A wrong template can put the wrong words in a box, so look at what the button shows before you add a gift.
- GitHub sees your server's address when it looks at the file. It learns nothing about your people or the shops they visit.

## Shops that work without a template

Most shops need no template, because the button's own rules read them. A template goes before those rules, so only write one for something that's read wrongly.

These were checked from Canada, up to December 29, 2026, with versions of the button up to 0.2.8. Shops change their pages, so look at what the button shows.

**Tried with the button, in Chrome on a computer:** AliExpress, Aritzia, Best Buy, Cabela's, eBay, Gap, Home Depot, Lee Valley, LEGO, Lululemon, MEC, Memory Express, Old Navy, Roots, Sephora, Shein, Shoppers Drug Mart, Staples, Temu, Walmart and Wayfair.

**Only the button's reading was tested, on some of the shop's pages:** Amazon, Apple, Bambu Lab, Canada Computers, Canadian Tire, Costco, Etsy, IKEA, Indigo, Mastermind Toys, Michaels, Princess Auto, Rona, Samsung, Simons and Sport Chek.

Known gaps:

- **Apple:** on one page, the button gave the name of the phone as its size.
- **Rona:** on the phone version, the price of one item stayed empty.

Aritzia is in the feed as an example. Its template finds the same colour as the button's own rules.

## Add or fix a shop

An AI agent can do most of this for you: give it [`instructions.md`](instructions.md), a saved page and a screenshot. It explains how to save a page without anything private in it. The agent starts from a [made-up example](example/shop.example.com.json) and tests its template with `try.js`.

To do it yourself:

1. Open an item in the shop, right-click the part that's read wrongly and choose **Inspect**. Look for something that stays the same between items, such as a `data-` name.
2. Write a template, in a file named after the shop, such as `shop.example.com.json`:

   ```json
   {
     "shop": "shop.example.com",
     "price": {"find": ".price-now", "currency": "CAD"},
     "colour": {"find": ".swatches [aria-pressed=true]", "read": "aria-label"}
   }
   ```

3. Try it on your own site: under **Management**, **Shops**, add the file. Only your own button uses it until you tick it. Check a few items, also with another size or colour chosen.
4. When it's right, put the file in `shops`, or offer it in a pull request. Leave `shops.json` alone: whoever keeps this list puts it together, with `python3 build.py`.

GitHub checks every file, and **Actions** shows which one is wrong and why. `build.py` makes the same checks, and leaves `shops.json` as it was until every file is right.

If you take a shop's file away, sites drop that shop, and somebody has to tick it again if it comes back.

### What a template can have

`shop` is the shop's address without `www.`. It also covers what comes before it, so `example.com` fits `ca.example.com`.

The parts are `name`, `price`, `picture`, `size` and `colour`. Leave out the ones that the button already reads well. Each has one rule, or several in `[ ]`, of which the first that finds something counts:

| In a rule | What it does |
| --- | --- |
| `find` | Where to look: a CSS selector |
| `read` | Which attribute to read, such as `aria-label`, `content` or one that starts with `data-`. Without it, the words are read, or a picture's address |
| `path` | The way to a value inside a `<script>` with JSON data that `find` points at, such as `["offers", 0, "price"]` |
| `join` | Puts all matches together, with this between them |
| `match` | Keeps only what fits this pattern |
| `drop` | Leaves out what fits this pattern |
| `currency` | For a price without one: CAD, USD, EUR, GBP, AUD or NZD |
| `hidden` | `true` also reads parts that don't show on the page |

`"ignore": ["description"]` skips what the shop tells search engines, and `"ignore": ["preview"]` what it tells sites that show a preview of a link.

Patterns are regular expressions of at most 100 letters, with limits so that they can't slow down a browser.

## Keep private things out

This list is public. Don't put a saved shop page, an order, an account name or a postal code in a template, an issue or a pull request. The shop's address, and what is read wrongly, is enough.
