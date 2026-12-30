"""Noun usage for the study list, independent of recorded inflections."""

import re

from assets.english import PLURALS, regular_bases


def _words(text):
    return frozenset(text.split())


# Conservative defaults for common meanings. Ambiguous words such as
# paper (material or newspaper) belong in the level's sense-specific input.
_UNCOUNTABLE = _words(
    """advice equipment evidence furniture homework information knowledge luggage
    baggage news progress research traffic weather workwear clothing underwear
    swimwear money music math mathematics physics electricity air water milk
    flour rice sugar salt bread butter honey spinach pasta spaghetti oatmeal
    popcorn meat beef pork food dirt sand mud snow rain sunshine sunlight
    lightning thunder dew dust garbage trash silverware cardboard toothpaste
    hair laundry honesty kindness patience happiness sadness fairness laughter
    fun courage anger sleepiness chickenpox measles"""
)
_UNCHANGED = _words(
    """sheep deer reindeer moose fish goldfish starfish tuna trout salmon
    shrimp bison offspring species series aircraft spacecraft"""
)
_PLURAL_ONLY = _words(
    """glasses sunglasses eyeglasses binoculars scissors trousers pants shorts
    jeans pajamas pyjamas tights panties underpants clothes pliers tweezers
    police cattle goods thanks"""
)

# The grouping rules also know some predictable spellings (e.g. potatoes).
# Only use unpredictable plural forms as teaching hints.
_IRREGULAR = {
    base: plural
    for plural, base in PLURALS.items()
    if base not in dict(regular_bases(plural, "n"))
}
_LABELS = {
    "uncountable": "No usual plural",
    "unchanged": "Same plural",
    "pluralOnly": "Plural only",
    "usuallyPlural": "Usually plural",
    "irregular": "Irregular plural",
}


def validate_number(row):
    """An explicit sense decision takes precedence over a spelling default."""
    if "nounNumber" not in row and "pluralForms" not in row:
        return
    kind = row.get("nounNumber")
    if (
        row["pos"] != "n"
        or not isinstance(kind, str)
        or kind not in {*_LABELS, "regular"}
    ):
        raise ValueError(f"Invalid nounNumber for {row['word']}")
    if "baseWord" in row:
        raise ValueError("Put nounNumber on the base sense, not on a linked form")
    if kind == "usuallyPlural" and "pluralForms" not in row:
        return
    if kind not in ("irregular", "usuallyPlural"):
        if "pluralForms" in row:
            raise ValueError(
                "Only irregular or usually plural nouns accept pluralForms"
            )
        return
    forms = row.get("pluralForms")
    if (
        not isinstance(forms, list)
        or not forms
        or any(
            not isinstance(f, str)
            or not re.fullmatch(r"[A-Za-z]+(?:[ '-][A-Za-z]+)*", f)
            or f.casefold() == row["word"].casefold()
            for f in forms
        )
        or len({f.casefold() for f in forms}) != len(forms)
    ):
        raise ValueError(f"Expected distinct pluralForms for {row['word']}")


def noun_forms(entries, linked):
    """Index only noteworthy nouns. Never invent a linked card or audio ID."""
    notes = {}
    for item in entries:
        if item["status"] != "keep" or item["pos"] != "n":
            continue
        sid = item["id"]
        word = item["word"].casefold()
        kind = item.get("nounNumber")
        forms = item.get("pluralForms", [])
        if not kind:
            if sid in linked:
                kind = "irregular"
                forms = [f["word"] for f in linked[sid]]
            elif word in _IRREGULAR:
                kind, forms = "irregular", [_IRREGULAR[word]]
            elif word in _UNCHANGED:
                kind = "unchanged"
            elif word in _UNCOUNTABLE:
                kind = "uncountable"
            elif word in _PLURAL_ONLY:
                kind = "pluralOnly"
        if not kind or kind == "regular":
            continue
        label = _LABELS[kind]
        if kind == "unchanged":
            forms = [item["word"]]
            label = f"one {item['word']} · two {item['word']}"
        elif forms:
            label += " · " + ", ".join(forms)
        notes[sid] = {"kind": kind, "forms": forms, "label": label}
    return notes
