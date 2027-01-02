"""English spelling and inflection rules. Sense decisions belong to the level input."""

import re

PARTS_OF_SPEECH = {
    "n",
    "v",
    "adj",
    "adv",
    "pron",
    "prep",
    "conj",
    "det",
    "interj",
    "aux",
    "num",
}


def _words(text):
    return text.split()


CARDINAL = set(
    _words(
        """zero one two three four five six seven eight nine ten eleven twelve
thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty
fifty sixty seventy eighty ninety hundred thousand million billion trillion"""
    )
)
ORDINAL = set(
    _words(
        """first second third fourth fifth sixth seventh eighth ninth tenth
eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth
nineteenth twentieth thirtieth fortieth fiftieth sixtieth seventieth eightieth
ninetieth hundredth thousandth millionth billionth trillionth"""
    )
)


NUMBER_WORDS = CARDINAL | ORDINAL | {"tens"}

# These are spelling choices for the US deck, not corrections to the source.
# Words with another everyday meaning (e.g. mummy) need a sense-level decision.
US_SPELLINGS = {
    "gaol": "jail",
    "gaoler": "jailer",
    "grey": "gray",
    "moustache": "mustache",
    "pyjamas": "pajamas",
    "storey": "story",
    "lollypop": "lollipop",
    "bogyman": "boogeyman",
    "colour": "color",
    "favourite": "favorite",
    "neighbour": "neighbor",
    "centre": "center",
    "theatre": "theater",
    "metre": "meter",
    "flavour": "flavor",
    "behaviour": "behavior",
    "honour": "honor",
    "labour": "labor",
    "defence": "defense",
    "travelling": "traveling",
    "travelled": "traveled",
    "organise": "organize",
    "recognise": "recognize",
    "catalogue": "catalog",
    "programme": "program",
    "aeroplane": "airplane",
    "learnt": "learned",
    "spilt": "spilled",
}
OLDER_WORDS = {
    "bantling",
    "beeves",
    "buss",
    "thou",
    "thee",
    "thy",
    "thine",
    "ye",
    "hath",
    "hast",
    "doth",
    "doeth",
    "dost",
    "didst",
    "canst",
    "couldst",
    "wouldst",
    "shouldst",
    "shalt",
    "wherefore",
    "whence",
    "whither",
}


def usage_reason(word):
    """Only exclude unambiguous forms here. Rarity alone is insufficient."""
    word = word.casefold()
    if word in US_SPELLINGS:
        return f"Use the US spelling “{US_SPELLINGS[word]}” for this meaning."
    if word in OLDER_WORDS:
        return "Older usage outside everyday Kindergarten English."
    return None


def is_number(word):
    parts = re.split(r"[ -]+", word.lower())
    return bool(re.fullmatch(r"[+-]?\d[\d,.]*(?:st|nd|rd|th)?", word.lower())) or (
        parts[0] in NUMBER_WORDS
        and parts[-1] != "and"
        and all(p in NUMBER_WORDS or p == "and" for p in parts)
    )


# Only use these within the indicated part of speech. A noun like 'saw'
# must not be folded into 'see'. Multiple forms may share a spelling.
PLURALS = dict(
    pair.split(":")
    for pair in _words("""
children:child feet:foot geese:goose men:man women:woman mice:mouse oxen:ox
teeth:tooth people:person shelves:shelf knives:knife wives:wife lives:life
leaves:leaf halves:half wolves:wolf elves:elf selves:self grandchildren:grandchild
calves:calf loaves:loaf scarves:scarf thieves:thief potatoes:potato tomatoes:tomato
heroes:hero dice:die fungi:fungus cacti:cactus
crises:crisis analyses:analysis criteria:criterion phenomena:phenomenon
bacteria:bacterium stimuli:stimulus diagnoses:diagnosis lice:louse indices:index
firemen:fireman policemen:policeman fishermen:fisherman snowmen:snowman
milkmen:milkman newsmen:newsman postmen:postman mailmen:mailman
bogeymen:bogeyman boogeymen:boogeyman pocketknives:pocketknife hooves:hoof""")
)

# These name things in their own right, not counts of the apparent stem.
PLURAL_HEADWORDS = set(
    _words(
        "clothes glasses sunglasses eyeglasses jeans pants pajamas pyjamas scissors shorts tights underpants news "
        "goods groceries leftovers thanks comics economics mathematics physics gymnastics "
        "binoculars pliers trousers tweezers headquarters cattle"
    )
)

VERBS = {}
for line in """be was were been
awake awoke awoken
bear bore borne
bend bent
bleed bled
begin began begun
become became become
bite bit bitten
blow blew blown
break broke broken
bring brought
build built
buy bought
catch caught
choose chose chosen
come came come
do did done
draw drew drawn
dig dug
dream dreamt
drink drank drunk
drive drove driven
eat ate eaten
fall fell fallen
feed fed
feel felt
fight fought
find found
fly flew flown
forget forgot forgotten
freeze froze frozen
get got gotten
give gave given
go went gone
grow grew grown
hang hung
have had
hear heard
hide hid hidden
hold held
keep kept
know knew known
lay laid
learn learnt
leave left
lie lay lain
light lit
lose lost
make made
mean meant
meet met
pay paid
ride rode ridden
ring rang rung
run ran run
say said
see saw seen
send sent
shake shook shaken
show showed shown
sing sang sung
sink sank sunk
sit sat
sleep slept
slide slid
speak spoke spoken
spill spilt
spin spun
spring sprang sprung
stand stood
stick stuck
sting stung
stink stank stunk
swim swam swum
string strung
sweep swept
swing swung
take took taken
teach taught
tear tore torn
tell told
think thought
throw threw thrown
wake woke woken
wear wore worn
win won
arise arose arisen
creep crept
deal dealt
forgive forgave forgiven
forbid forbade forbidden
lead led
rise rose risen
seek sought
sell sold
shoot shot
shine shone
shrink shrank shrunk
steal stole stolen
strike struck
swear swore sworn
understand understood
weave wove woven
withdraw withdrew withdrawn
write wrote written""".splitlines():
    base, *forms = line.split()
    for i, form in enumerate(forms):
        if form != base:
            kind = "participle" if i == len(forms) - 1 else "past"
            VERBS[form] = (base, "past/participle" if len(forms) == 1 else kind)
for base, words in {
    "be": "am is are",
    "do": "does",
    "have": "has",
    "go": "goes",
}.items():
    VERBS.update({word: (base, "present") for word in words.split()})
VERBS.update({"sawn": ("saw", "participle"), "beaten": ("beat", "participle")})


def regular_bases(word, pos):
    """Suggest stems only when another entry actually supplies that base."""
    if word.endswith("s") and not word.endswith("ss"):
        kind = "plural" if pos == "n" else "present"
        yield word[:-1], kind
        if word.endswith("ies"):
            yield word[:-3] + "y", kind
        if word.endswith(("ses", "xes", "zes", "ches", "shes", "oes")):
            yield word[:-2], kind
    if pos == "n":
        return
    for ending, kind in (("ed", "past/participle"), ("ing", "progressive")):
        if not word.endswith(ending):
            continue
        stem = word[: -len(ending)]
        yield stem, kind
        yield stem + "e", kind
        if len(stem) > 2 and stem[-1] == stem[-2] and stem[-1] not in "aeiou":
            yield stem[:-1], kind
        if ending == "ed" and stem.endswith("i"):
            yield stem[:-1] + "y", kind
        if ending == "ing" and stem.endswith("y"):
            yield stem[:-1] + "ie", kind


def close_bases(word, pos):
    """Suggest the word inside a noun or adjective that may repeat its meaning.

    Greeting repeats greet, and annoying repeats annoy. A building is not the act of building,
    so the caller asks for a reason and never decides by spelling alone.
    """
    if pos not in ("n", "adj"):
        return
    if word.endswith("ing") or (pos == "adj" and word.endswith("ed")):
        yield from (base for base, _ in regular_bases(word, "v"))
    if pos == "adj":
        for ending in ("er", "est"):
            if word.endswith(ending):
                stem = word[: -len(ending)]
                yield stem
                yield stem + "e"
                if stem.endswith("i"):
                    yield stem[:-1] + "y"
                if len(stem) > 2 and stem[-1] == stem[-2]:
                    yield stem[:-1]


# Unpaired suffixes can be ambiguous (bus, need, sing, canvas). A suffix
# suggests a review, never a reason to invent a new sense or recording.
SINGULAR_S = set(
    _words(
        """
atlas bias bonus cactus campus canvas chaos chorus circus class compass crisis
gas genius grass lens mess moss octopus plus princess process radius recess
series sis species status tennis triceratops virus walrus yes Christmas measles
""".lower()
    )
)


_BASE_VERBS = set(
    _words("""
need feed bleed speed breed succeed proceed ring bring spring string sting swing
sing cling fling shed wed exceed
""")
)


def unpaired_bases(word, pos, regular, spellings):
    """Suggest a missing base or offer alternatives for editorial review."""
    if not regular or not word.isalpha():
        return []
    if word in SINGULAR_S or word.endswith(("us", "is", "ss")):
        return []
    if pos == "v" and word in _BASE_VERBS:
        return []
    candidates = [b for b in regular if len(b) >= 2]
    # A known spelling in another part of speech can suggest the spelling
    # of a draft. It must never supply the sense link.
    known = [b for b in candidates if b in spellings]
    if known:
        return known
    if word.endswith(("ed", "ing")):
        stem = word[:-2] if word.endswith("ed") else word[:-3]
        if len(stem) < 2:
            return []
        if stem.endswith("i") and len(stem) > 2:
            return [stem[:-1] + "y"]
        if len(stem) > 2 and stem[-1] == stem[-2] and stem[-1] in "bdgmnprt":
            return [stem[:-1]]
    if word.endswith("ies") and len(word) > 4 and word[-4] not in "aeiou":
        return [word[:-3] + "y"]
    return candidates
