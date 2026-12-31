# Shop templates for MeWant

MeWant is a gift registry with a browser button that adds a gift from a shop's page. The button finds the gift by itself in most shops. Where it reads a shop wrongly, a template tells it where that shop keeps the name, price, picture, size or colour.

Each shop has its own file in [`shops`](shops). These are the **originals**: the publisher of MeWant checks them and signs them, and every MeWant site uses them by itself.

Edit only the files in `shops`, one for each shop. After a change there, GitHub makes `originals.json` from them by itself: one signed set of all shops, which MeWant sites download from the branch `published`. Never edit that file by hand.

## Use them

There is nothing to do. A MeWant site looks here soon after noon and midnight, and the button uses a change from the next press. From version 0.4.0, the MeWant extension also looks here itself when your browser starts, at most twice a day. GitHub sees the address it comes from, but not who you are or which shops you visit. If you're the administrator, you can leave out a shop, or all of them, under **Management**, **Shops**.

## What to know first

- A template is plain data. It can't hold code, change a gift's link or send anything.
- Your site uses a set from here only if it has the publisher's signature and isn't older than the one it has. It also checks every template itself, and so does the button.
- A template can read any words on that shop's pages and put them in a box, apart from what somebody typed, email addresses, and data with a name that sounds like a sign-in or an account. So look at what the button shows before you add a gift.
- GitHub sees your server's address when it looks here. It learns nothing about your people or the shops they visit.

## Shops that work without a template

Most shops need no template, because the button's own rules read them. A template goes before those rules, so only write one for something that's read wrongly.

These were checked from Canada, up to December 29, 2026, with versions of the button up to 0.2.8. Shops change their pages, so look at what the button shows.

**Tried with the button, in Chrome on a computer:** AliExpress, Aritzia, Best Buy, Cabela's, eBay, Gap, Home Depot, Lee Valley, LEGO, Lululemon, MEC, Memory Express, Old Navy, Roots, Sephora, Shein, Shoppers Drug Mart, Staples, Temu, Walmart and Wayfair.

**Only the button's reading was tested, on some of the shop's pages:** Amazon, Apple, Bambu Lab, Canada Computers, Canadian Tire, Costco, Etsy, IKEA, Indigo, Mastermind Toys, Michaels, Princess Auto, Rona, Samsung, Simons and Sport Chek.

Known gaps:

- **Apple:** on one page, the button gave the name of the phone as its size.
- **Rona:** on the phone version, the price of one item stayed empty.

Aritzia has a template as an example. Its template finds the same colour as the button's own rules. Best Buy has one for its picture, because the button could take the small one beside it.

## Add or fix a shop

There are three ways to make a template. With all of them, only your own button uses it at first. Check a few items in the shop, also with another size or colour chosen. Then you can sign it for everybody on your site. That works only on your site, and at your own risk.

### In your browser

This needs no code, and it's the easiest way if you're the administrator of a MeWant site:

1. In the shop, open an item in a private window, so that your name isn't on the page. In Chrome or Edge, press Ctrl+S (Command+S on a Mac) and choose **Webpage, Single File**.
2. On your MeWant site, under **Management**, **Shops**, press **Write a template**. Choose the saved page. It stays in your browser, and MeWant shows what the button finds by itself.
3. For each part that's wrong, press **Point at it on the page** and click the right place.
4. Press **Save it for my own button**, and try it in the shop.
5. To offer it to everybody, open the template on your site and press **Open GitHub**. The template is usually filled in already. You need a GitHub account, and everybody can see its name.

### With an AI agent

Give it [`instructions.md`](instructions.md), a saved page and a screenshot. The instructions explain how to save a page without anything private in it. The agent starts from a [made-up example](example/shop.example.com.json) and tests its template with `try.js`. Then add the file to your site, as in step 3 below.

### As a file

1. Open an item in the shop, right-click the part that's read wrongly and choose **Inspect**. Look for something that stays the same between items, such as a `data-` name.
2. Write a template, in a file named after the shop, such as `shop.example.com.json`:

   ```json
   {
     "shop": "shop.example.com",
     "price": {"find": ".price-now", "currency": "CAD"},
     "colour": {"find": ".swatches [aria-pressed=true]", "read": "aria-label"}
   }
   ```

3. Try it on your own site: under **Management**, **Shops**, add the file.
4. When it's right, put the file in `shops`, or offer it in a pull request. `python3 check.py` checks it on your computer first.

### After an offer

GitHub checks every file, and the pull request's checks show which one is wrong and why. An offer that changes anything outside `shops` fails too, so leave the rest as it is.

Once the publisher takes it over, it goes to every site. If a shop's file is taken away, sites drop that shop.

### What a template can have

`shop` is the shop's address without `www.`. It also covers what comes before it, so `example.com` fits `ca.example.com`. What many sites share, such as `co.uk` or `myshopify.com`, is refused.

The parts are `name`, `price`, `picture`, `size` and `colour`. Leave out the ones that the button already reads well. Each has one rule, or several in `[ ]`, of which the first that finds something counts:

| In a rule | What it does |
| --- | --- |
| `find` | Where to look: a CSS selector |
| `read` | Which attribute to read, such as `aria-label`, `content` or one that starts with `data-`. Without it, the words are read, or a picture's address. `href` and `src` are only for the picture |
| `path` | The way to a value inside a `<script>` with JSON data that `find` points at, such as `["offers", 0, "price"]`. Names that sound like a sign-in, an account or an address are refused |
| `join` | Puts all matches together, with this between them |
| `match` | Keeps only what fits this pattern |
| `drop` | Leaves out what fits this pattern |
| `currency` | For a price without one: CAD, USD, EUR, GBP, AUD or NZD |
| `hidden` | `true` also reads parts that don't show on the page |

`"ignore": ["description"]` skips what the shop tells search engines, and `"ignore": ["preview"]` what it tells sites that show a preview of a link.

Patterns are regular expressions of at most 100 letters, with limits so that they can't slow down a browser.

## How they are signed

A pull request is checked with the copy of `check.py` on `main`. If one changes something in `.github`, its check says nothing: look at that by hand. After every change on `main`, GitHub checks all files. If they're right, it signs them as one set and puts it on the branch [`published`](../../tree/published), as `originals.json`. If one is wrong, nothing is published and every site keeps the set it has. Only the publisher can change `main`.

- The signature is ML-DSA-87 (FIPS 204), which is made to hold against quantum computers too. The public halves of the keys are in [`keys`](keys).
- The private key is a secret of this repository's environment `publish`. Only `main` can use it, so a pull request never sees it. The spare key isn't on GitHub.
- Each set has a higher number than the one before, so nobody can bring back an old one.
- To take back a change, undo it on `main`. That makes a new set.

To check the signature yourself, with OpenSSL 3.5 or newer:

```bash
curl -sO https://raw.githubusercontent.com/jbuck2005/mewant-templates/published/originals.json
python3 -c "import base64, json; s = json.load(open('originals.json', encoding='utf-8')); open('payload', 'wb').write(s['payload'].encode()); open('signature', 'wb').write(base64.b64decode(s['signature']))"
openssl pkeyutl -verify -pubin -inkey keys/main.pub.pem -rawin -in payload -sigfile signature -pkeyopt context-string:mewant-originals
```

## Keep private things out

This list is public. Don't put a saved shop page, an order, an account name or a postal code in a template, an issue or a pull request. The shop's address, and what is read wrongly, is enough.
