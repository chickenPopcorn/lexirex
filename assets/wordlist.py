"""Select teaching targets across a level before it is split into media batches."""

import json
import re
from collections import Counter, defaultdict

from assets.context import validate_phrase
from assets.division import validate_breaks
from assets.english import (
    PARTS_OF_SPEECH,
    PLURAL_HEADWORDS,
    PLURALS,
    VERBS,
    close_bases,
    is_number,
    regular_bases,
    unpaired_bases,
    usage_reason,
)
from assets.noun_forms import validate_number
from assets.store import SENSE_ID, first_sense_id, sense_id


def key(row):
    if "senseNumber" in row:
        number = row["senseNumber"]
        if type(number) is not int or not 2 <= number <= 99:
            raise ValueError("Expected a distinct numbered sense")
        generated = sense_id(row["word"].lower(), row["pos"], number)
        if row.get("id", generated) != generated:
            raise ValueError("Conflicting ID and senseNumber")
        return generated
    return row.get("id") or first_sense_id(row["word"].lower(), row["pos"])


def family(pos):
    return "v" if pos == "aux" else pos


def process(rows, *, whole_level=True):
    """Return an ordered, non-destructive selection and the reason for each omission."""
    if not isinstance(rows, list) or not rows:
        raise ValueError("Expected a nonempty level word list")
    index = defaultdict(list)
    seen = set()
    for row in rows:
        if not isinstance(row, dict) or any(
            not isinstance(row.get(k), str) or not row[k].strip()
            for k in ("word", "pos")
        ):
            raise ValueError("Each word list entry needs word and pos")
        if row["word"] != row["word"].strip() or "  " in row["word"]:
            raise ValueError(
                "Use a clean headword and preserve the original in inventory"
            )
        if row["pos"] not in PARTS_OF_SPEECH:
            raise ValueError(f"Invalid part of speech for {row['word']}")
        validate_number(row)
        if "wordBreaks" in row:
            validate_breaks(row["word"], row["wordBreaks"])
        if "contextPhrase" in row:
            validate_phrase(row["word"], row["contextPhrase"])
        if (
            "needsContext" in row
            and row["needsContext"] is not True
            and row["needsContext"] is not False
        ):
            raise ValueError("needsContext must be a boolean")
        if row.get("usage", "everyday") not in (
            "everyday",
            "archaic",
            "obsolete",
            "regional",
            "specialist",
            "variant",
            "rare",
        ):
            raise ValueError(f"Invalid usage for {row['word']}")
        for field in (
            "baseWord",
            "baseId",
            "distinctMeaning",
            "id",
            "inventory",
            "excludeReason",
            "gloss",
        ):
            if field in row and (
                not isinstance(row[field], str) or not row[field].strip()
            ):
                raise ValueError(f"Invalid {field}")
        if "irregularForm" in row and (
            not row.get("baseWord")
            or family(row["pos"]) != "v"
            or row["irregularForm"]
            not in ("present", "past", "participle", "past/participle")
        ):
            raise ValueError("irregularForm requires a verb baseWord and a valid tense")
        if ("baseId" in row and "baseWord" not in row) or (
            "baseWord" in row and "distinctMeaning" in row
        ):
            raise ValueError("Specify either a form with baseWord or a distinctMeaning")
        sid = key(row)
        if not SENSE_ID.fullmatch(sid) or not SENSE_ID.fullmatch(
            row.get("baseId", sid)
        ):
            raise ValueError("Invalid sense ID")
        if sid in seen:
            raise ValueError(f"Invalid or duplicate sense in word list: {sid}")
        seen.add(sid)
        index[row["word"].lower(), family(row["pos"])].append(sid)
    spellings = {word for word, _ in index}
    result = []
    for row in rows:
        word, pos = row["word"].lower(), family(row["pos"])
        item = {
            "id": key(row),
            "word": row["word"],
            "pos": row["pos"],
            "status": "keep",
        }
        for field in (
            "inventory",
            "gloss",
            "wordBreaks",
            "contextPhrase",
            "nounNumber",
            "pluralForms",
        ):
            if field in row:
                item[field] = row[field]
        result.append(item)
        reason = row.get("excludeReason") or usage_reason(word)
        if reason:
            item.update(status="excluded", reason=reason)
            continue
        usage = row.get("usage", "everyday")
        if usage in ("archaic", "obsolete", "variant"):
            item.update(status="excluded", reason=f"Editorial usage label: {usage}")
            continue
        if usage in ("regional", "specialist", "rare") and not row.get(
            "distinctMeaning"
        ):
            item.update(status="review", reason=f"Review usefulness of {usage} sense")
            continue
        if row.get("needsContext") and not row.get("contextPhrase"):
            item.update(status="review", reason="Add a phrase for this meaning")
            continue
        if row.get("distinctMeaning") and pos != "num" and not word.isdigit():
            item["reason"] = row["distinctMeaning"]
            continue
        if pos == "num" or is_number(word):
            item["status"] = "number"
            continue
        twin = next((base for base in close_bases(word, pos) if base in spellings), None)
        if twin:
            item.update(
                status="review",
                closeTo=twin,
                reason=f"Close to {twin}. Keep it only with a distinctMeaning",
            )
            continue
        if pos not in ("n", "v"):
            continue
        if row.get("nounNumber") in {
            "pluralOnly",
            "usuallyPlural",
            "uncountable",
            "unchanged",
        }:
            continue
        if pos == "n" and word in PLURAL_HEADWORDS and not row.get("baseWord"):
            item["reason"] = "Independent noun"
            continue
        special = (
            (PLURALS[word], "plural")
            if pos == "n" and word in PLURALS
            else (VERBS.get(word) if pos == "v" else None)
        )
        regular = dict(regular_bases(word, pos))
        matches = [(b, k) for b, k in regular.items() if (b, pos) in index]
        if row.get("baseWord"):
            base = row["baseWord"].lower()
            if base == word:
                raise ValueError(f"Self reference: {word}")
            kind = regular.get(base, "plural" if pos == "n" else "verb")
            if special and special[0] == base:
                kind = special[1]
        elif special:
            base, kind = special
        elif len(matches) == 1:
            base, kind = matches[0]
        else:
            possible = [b for b, _ in matches]
            if not possible and whole_level:
                possible = unpaired_bases(word, pos, regular, spellings)
            if not possible:
                continue
            if len(possible) > 1:
                item.update(
                    status="review",
                    reason="multiple possible base spellings",
                    candidates=possible,
                )
                continue
            base = possible[0]
            kind = regular[base]
        if usage_reason(base):
            item.update(status="excluded", reason=usage_reason(base))
            continue
        if is_number(base) and (base, pos) not in index:
            item.update(status="number")
            continue
        if "irregularForm" in row:
            kind = row["irregularForm"]
        elif kind == "verb":
            item.update(
                status="review", baseWord=base, reason="Confirm irregular verb form"
            )
            continue
        targets = index.get((base, pos), [])
        if row.get("baseId"):
            # A reviewed alternative sense may not yet have a card.
            targets = [sid for sid in targets if sid == row["baseId"]]
            item["requestedBaseId"] = row["baseId"]
        item.update(
            baseWord=base,
            form=kind,
            # Some explicit mappings resolve the base but still follow ordinary
            # spelling rules (showed, goes, tomatoes). Does changes its vowel.
            irregular=bool(
                "irregularForm" in row
                or (
                    special
                    and special[0] == base
                    and (base not in regular or word == "does")
                )
            ),
        )
        if len(targets) == 1:
            item.update(status="linked", baseId=targets[0])
        elif not targets:
            item.update(status="needsBase", reason="no matching base entry")
        else:
            item.update(status="review", reason="multiple base senses")
    by_id = {item["id"]: item for item in result}
    for item in result:
        if item["status"] != "linked":
            continue
        target = by_id[item["baseId"]]
        if target["status"] != "keep":
            item.pop("baseId")
            status = (
                target["status"]
                if target["status"] in ("number", "excluded")
                else "review"
            )
            item.update(status=status, reason="base is not a standalone sense")
        elif item["pos"] == "n" and target.get("nounNumber"):
            item["irregular"] = target["nounNumber"] == "irregular" and any(
                word.casefold() == item["word"].casefold()
                for word in target.get("pluralForms", [])
            )
    return {
        "counts": dict(Counter(item["status"] for item in result)),
        "entries": result,
    }


def load_selection(path):
    """A missing list is valid on a fresh checkout."""
    if not path.is_file():
        return {}
    entries = json.loads(path.read_text())["entries"]
    result = {item["id"]: item for item in entries}
    if len(result) != len(entries) or any(
        item["status"]
        not in {"number", "keep", "linked", "needsBase", "review", "excluded"}
        for item in entries
    ):
        raise ValueError("Invalid level selection")
    return result


def select_for_plan(rows, selection):
    """Preserve level-wide decisions even when forms arrive in separate jobs."""
    # A partial batch is not evidence that a regular base is missing.
    entries = process(rows, whole_level=False)["entries"]
    for i, item in enumerate(entries):
        prior = selection.get(item["id"])
        if prior:
            if (
                prior["word"].lower() != item["word"].lower()
                or prior["pos"] != item["pos"]
                or (
                    prior["status"] == "keep"
                    and "gloss" in prior
                    and prior["gloss"] != item.get("gloss")
                )
            ):
                raise ValueError(f"Stale level word list for {item['id']}")
            if item["status"] == "excluded":
                continue
            row = rows[i]
            if (
                prior["status"] == "keep"
                and item["status"] == "review"
                and (
                    row.get("usage") in ("regional", "specialist", "rare")
                    or (row.get("needsContext") and not prior.get("contextPhrase"))
                )
            ):
                raise ValueError(f"Refresh the level decision for {item['id']}")
            entries[i] = prior
    return entries


def families(entries):
    """Group source links, including regular forms needed for editorial checks."""
    grouped = defaultdict(list)
    for item in entries:
        if item["status"] == "linked":
            grouped[item["baseId"]].append(
                {k: item[k] for k in ("id", "word", "form", "irregular")}
            )
    return dict(grouped)


def study_forms(entries):
    """Show only irregular links, in grammatical order, regardless of batch order."""
    groups = families(r for r in entries if r.get("irregular"))
    order = {
        "present": 0,
        "past": 1,
        "past/participle": 1,
        "participle": 2,
        "plural": 3,
    }
    for sid, forms in groups.items():
        forms.sort(
            key=lambda f: (
                order[f["form"]],
                {"am": 0, "is": 1, "are": 2}.get(f["word"].lower(), 3),
                f["word"].casefold(),
            )
        )
        unique = {}
        for form in forms:
            unique.setdefault(form["word"].casefold(), form)
        groups[sid] = list(unique.values())
    return groups


def _headword(text):
    """Compare printed and source spellings without changing their sense IDs."""
    return re.sub(r"[\s·-]+", "", text.casefold().replace("’", "'"))


def base_drafts(entries, notes=None):
    """Propose base senses separately from the audited list and playable cards."""
    if notes is None:
        notes = {}
    if not isinstance(notes, dict) or not all(
        isinstance(k, str) and SENSE_ID.fullmatch(k) for k in notes
    ):
        raise ValueError("Expected base notes keyed by proposed sense ID")
    ids = {row["id"] for row in entries}
    study = defaultdict(set)
    linked = defaultdict(set)
    for row in entries:
        if row["status"] == "keep":
            for word in (row["word"], row.get("inventory", row["word"])):
                study[_headword(word)].add(row["id"])
        elif row["status"] == "linked":
            linked[_headword(row["word"])].add(row["id"])
    drafts = {}
    for row in entries:
        if row["status"] != "needsBase":
            continue
        word, pos = row["baseWord"], family(row["pos"])
        lookup = _headword(word)
        sid = row.get("requestedBaseId") or first_sense_id(word, pos)
        if sid in ids:
            raise ValueError(
                f"Proposed base {sid} already exists. Check the sense link."
            )
        draft = drafts.setdefault(
            sid,
            {
                "id": sid,
                "word": word,
                "pos": pos,
                "status": "draft",
                # Same spelling is a review cue, never proof of the same meaning.
                "studyIds": sorted(study[lookup]),
                "linkedFormIds": sorted(linked[lookup]),
                "sources": [],
            },
        )
        if (word, pos) != (draft["word"], draft["pos"]):
            raise ValueError(f"Conflicting base spelling or part of speech for {sid}")
        draft["sources"].append(
            {k: row[k] for k in ("id", "word", "form", "irregular")}
        )

    for sid, draft in drafts.items():
        draft["check"] = "pending"
        draft["explanation"] = "Compare the intended meaning with the study list."
        if sid not in notes:
            continue
        note = notes[sid]
        expected = sorted(r["id"] for r in draft["sources"])
        if (
            not isinstance(note, dict)
            or not isinstance(note.get("sourceIds"), list)
            or not all(isinstance(x, str) for x in note["sourceIds"])
            or sorted(note["sourceIds"]) != expected
        ):
            raise ValueError(f"Review changed source forms for {sid}")
        for field in ("gloss", "reviewNote"):
            if field == "reviewNote" and field not in note:
                continue
            if not isinstance(note.get(field), str) or not note[field].strip():
                raise ValueError(f"Invalid {field} for {sid}")
            draft[field] = note[field]
        if "contextPhrase" in note:
            draft["contextPhrase"] = validate_phrase(
                draft["word"], note["contextPhrase"]
            )
        if "check" not in note:
            continue
        decision = note["check"]
        if decision not in ("new", "related", "different"):
            raise ValueError(f"Invalid meaning check for {sid}")
        explanation = note.get("explanation")
        if not isinstance(explanation, str) or not explanation.strip():
            raise ValueError(f"Explain the meaning check for {sid}")
        # An editorial comparison is valid only against the reviewed senses.
        comparison = note.get("compareId")
        if (
            note.get("studyIds") != draft["studyIds"]
            or note.get("linkedFormIds", []) != draft["linkedFormIds"]
            or (decision == "new") != (not draft["studyIds"])
            or (comparison and not any(comparison in group for group in study.values()))
        ):
            draft["explanation"] = "Study matches changed. Check this meaning again."
            continue
        draft.update(check=decision, explanation=explanation)
        if comparison:
            draft["compareId"] = comparison
    return list(drafts.values())
