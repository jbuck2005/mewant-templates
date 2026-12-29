"""Checks the templates in shops/, one file for each shop, and puts them together in shops.json.

If a file is wrong, it says which and leaves shops.json as it is. It needs Python 3.10 or newer and nothing else:

    python3 build.py

The checks are the same as in MeWant, which makes them again itself, and so does its button."""
import json
import re
import sys
import warnings
from pathlib import Path

HERE = Path(__file__).resolve().parent
PARTS = ("name", "price", "picture", "size", "colour")
IGNORE = ("description", "preview")
SHOP = re.compile(r"(?!www\.)(?=.{4,100}\Z)[a-z0-9-]+(\.[a-z0-9-]+)+")
READS = re.compile(r"alt|content|title|value|href|src|aria-label|data-[a-z0-9-]{1,40}")
CURRENCIES = ("CAD", "USD", "EUR", "GBP", "AUD", "NZD")
MAX_FILE = 200_000  # bytes
MAX_SHOPS = 300
MAX_RULES = 8  # for each part. When one finds nothing, the next is tried


def safe_pattern(text):
    """Whether a pattern can't keep a page busy."""
    if not isinstance(text, str) or not re.fullmatch(r"[^\x00-\x1f]{1,100}", text):
        return False
    if any(not re.fullmatch(r"\\([bBdDsSwW]|[^A-Za-z0-9])", one) for one in re.findall(r"\\.?", text)):
        return False
    rest = re.sub(r"\\.|\[\^?(?:\\.|[^\]\\])+\]", "x", text).replace("(?:", "(")
    if re.search(r"[\[\]\\]|[)*+?}][*+{]|\(\?|\{(?![0-9]{1,2}(,[0-9]{0,2})?\})", rest) or len(re.findall(r"[*+{]", rest)) > 2:
        return False
    if rest.count("?") > 2 or rest.count("(") > 3 or rest.count("|") > 10:
        return False
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            re.compile(text)
    except (re.error, OverflowError):
        return False
    return True


def rule_problem(rule, part):
    """What is wrong with one way to find a part, or None."""
    if not isinstance(rule, dict):
        return "has to be a rule in { }, or a list of them"
    unknown = set(rule) - {"find", "read", "path", "join", "match", "drop", "currency", "hidden"}
    if unknown:
        return f'has something unknown in it: "{sorted(unknown)[0][:40]}"'
    find = rule.get("find")
    if not isinstance(find, str) or not 0 < len(find) <= 300 or find.count(":has(") > 1:
        return 'needs "find": a CSS selector of at most 300 letters, with :has() at most once'
    if "read" in rule and not (isinstance(rule["read"], str) and READS.fullmatch(rule["read"])):
        return 'can only "read" alt, content, title, value, href, src, aria-label or a name that starts with data-'
    if "path" in rule:
        path = rule["path"]
        if "read" in rule or "join" in rule:
            return 'can\'t have "path" together with "read" or "join"'
        if not isinstance(path, list) or not 0 < len(path) <= 12 or not all(
                isinstance(s, str) and 0 < len(s) <= 100 or type(s) is int and 0 <= s < 1000 for s in path):
            return 'needs a "path" of 1 to 12 names or numbers, such as ["offers", 0, "price"]'
    if "join" in rule and not (isinstance(rule["join"], str) and len(rule["join"]) < 4):
        return 'can only "join" pieces with 3 letters or fewer between them'
    for key in ("match", "drop"):
        if key in rule and not safe_pattern(rule[key]):
            return (f'has a "{key}" pattern that isn\'t allowed. At most two parts may repeat, a group in ( ) can\'t repeat, '
                    "and it can't look around or back")
    if "currency" in rule and not (part == "price" and rule["currency"] in CURRENCIES):
        return f'can only have a "currency" for the price: {", ".join(CURRENCIES)}'
    if "hidden" in rule and rule["hidden"] is not True:
        return 'can only have "hidden": true'
    if part == "picture" and {"join", "match", "drop"} & set(rule):
        return 'can\'t have "join", "match" or "drop", because a picture\'s address is used as it is'
    return None


def problem(template):
    """What is wrong with a template, in words for whoever wrote it, or None."""
    if not isinstance(template, dict):
        return 'A template has to start with { and name its "shop".'
    shop = template.get("shop")
    if not isinstance(shop, str) or not SHOP.fullmatch(shop):
        return 'A template needs its "shop", such as "shop.example.com", in small letters and without www.'
    unknown = set(template) - {"shop", "ignore", *PARTS}
    if unknown:
        return f'{shop}: "{sorted(unknown)[0][:40]}" isn\'t something a template can have.'
    ignore = template.get("ignore", [])
    if not isinstance(ignore, list) or any(one not in IGNORE for one in ignore):
        return f'{shop}: "ignore" can only have "description" and "preview" in it.'
    if len(template) < 2:
        return f"{shop}: this template says nothing about the shop."
    for part in PARTS:
        rules = template.get(part, [])
        rules = rules if isinstance(rules, list) else [rules]
        if len(rules) > MAX_RULES:
            return f"{shop}: the {part} can have {MAX_RULES} rules at most."
        for rule in rules:
            if wrong := rule_problem(rule, part):
                return f"{shop}: the {part} {wrong}."
    return None


def read(path):
    """The template in a file. Returns (template, problem)."""
    if path.suffix != ".json" or not path.is_file():
        return None, "only files that end in .json belong in this folder."
    try:
        template = json.loads(path.read_bytes().decode("utf-8-sig"))
        json.dumps(template, ensure_ascii=False).encode()  # half a character can be written in JSON, but not signed
    except json.JSONDecodeError as error:
        return None, f"this isn't right JSON. Look near line {error.lineno}: {error.msg}."
    except (ValueError, RecursionError):
        return None, "this isn't right JSON."
    if wrong := problem(template):
        return None, wrong
    if path.name != f"{template['shop']}.json":
        return None, f"this file has to be called {template['shop']}.json, after its shop."
    return template, None


def main(folder=HERE):
    found, wrong = [], []
    for path in sorted((folder / "shops").iterdir()):
        template, bad = read(path)
        found.append(template)
        if bad:
            wrong.append(f"shops/{path.name}: {bad}")
    feed = json.dumps(found, ensure_ascii=False, indent=2) + "\n"
    if not 0 < len(found) <= MAX_SHOPS or len(feed.encode()) > MAX_FILE:
        wrong.append(f"A feed has 1 to {MAX_SHOPS} shops, and at most {MAX_FILE // 1000} KB.")
    if wrong:
        print(*wrong, "shops.json stays as it was.", sep="\n")
        return 1
    (folder / "shops.json").write_text(feed, encoding="utf-8", newline="\n")
    print(f"shops.json has {len(found)} shop{'s' * (len(found) != 1)}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
