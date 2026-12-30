# Talesaurus | Evidence behind the scope

29 December 2026 · Private feasibility audit · [Web app pilot](../SCOPE.md) · [Source manifest](sources.json)

## What was reproduced

All seven source counts, every grade bucket and all 260 sample placements match the handoff **when the literal word `null` is omitted**. Preserving that word yields **43,009** keys including 3,209 multiword entries. The extra key lands in grade 6. The original import code was unavailable, so the cause of its omission is uncertain. Keep the spelling in future data and use the 43,008 variant for comparison.

| Source | CSV rows | Unique spellings | Added in order | Handoff unique |
| --- | ---: | ---: | ---: | ---: |
| [Brysbaert & Biemiller 2017](https://manynorms.wordnorms.com/datasets/Brysbaert2017) | 43,991 | 31,769 | 31,769 | 31,768 |
| [Kuperman et al. 2012](https://manynorms.wordnorms.com/datasets/Kuperman2012) | 31,124 | 31,124 | 10,312 | 31,123 |
| [CEFR-J 1.5](https://github.com/openlanguageprofiles/olp-en-cefrj) | 7,799 | 6,863 | 542 | 6,863 |
| [Octanove 1.0](https://github.com/openlanguageprofiles/olp-en-cefrj) | 2,136 | 1,955 | 361 | 1,955 |
| [NGSL 1.2](https://www.newgeneralservicelist.com/new-general-service-list) | 2,809 | 2,809 | 2 | 2,809 |
| [NAWL 1.2](https://www.newgeneralservicelist.com/new-academic-word-list) | 957 | 957 | 18 | 956 |
| [New Dolch 1.1](https://www.newgeneralservicelist.com/new-dolch-list) | 874 | 874 | 5 | 874 |

**Why a spelling is a poor unit of mastery.** The first source contains 43,986 distinct raw word–meaning pairs. For 5,262 normalized spellings, the tested grades vary across rows. The two largest sources share 20,812 spellings. The [authors describe](https://backoffice.biblio.ugent.be/download/8535511/8535516#page=8) including Kuperman ratings in the test-based file. Treating the two columns as independent votes would overstate confidence.

**How much does the grade estimate move?** Normalize with Unicode NFKC, case folding, straight apostrophes and collapsed whitespace. Keep forms, variants, phrases and meanings intact. For the handoff comparison, prefer the lowest explicit Flocabulary grade (1,317), then the median of all available age ratings across rows, less six, rounded up and floored at K (31,104), then the lowest test grade (9,653). The other 934 lack evidence. The counts below are newly assigned spellings.

| Calculation | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Later | Unknown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Handoff reproduced | 2449 | 1639 | 2533 | 2739 | 4015 | 3787 | 5240 | 4019 | 4441 | 2434 | 2307 | 723 | 3030 | 2718 | 934 |
| Repeated ratings counted once per column per word | 2476 | 1645 | 2520 | 2722 | 4001 | 3782 | 5221 | 4030 | 4455 | 2440 | 2309 | 725 | 3030 | 2718 | 934 |

That single change moves 693 entries, including five of the 60 K–2 samples. *Question* moves from K to 1, *feeling*, *choice* and *surprise* move from 1 to K, and *detective* moves from 2 to 1. Neither rule establishes a child's level. The second calculation measures sensitivity and still shares evidence across columns.

## Can real books supply the examples?

Counts below are **distinct targets from the same 60 supplied spellings**. They measure source availability. They say nothing about how much of the story a child understands.

| US public-domain text | K | 1 | 2 | Any hit | At least one short passage | Two or more |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [The Tale of Peter Rabbit](https://www.gutenberg.org/ebooks/14838) | 4 | 2 | 2 | 8 | 1 | 0 |
| [The Wonderful Wizard of Oz](https://www.gutenberg.org/ebooks/55) | 15 | 13 | 12 | 40 | 27 | 17 |
| [The Railway Children](https://www.gutenberg.org/ebooks/1874) | 18 | 17 | 14 | 49 | 38 | 28 |
| Combined | 19 | 18 | 14 | 51 | 43 | 32 |

The screen uses approximate sentence boundaries in the story body, case-insensitive whole tokens and 5–15 words including the target. Internal apostrophes and hyphens stay together. Dialogue can split incorrectly. Some matches are names or different senses. With a ten-word maximum, 24 targets have two candidates. At twenty words, 41 do. Length alone cannot decide quality.

Nine exact forms were absent — control, detective, difference, discuss, finish, music, nervous, problem and realize. Yet *finished* occurs in 11 passages. Recognizing inflections could help. Eight more fall outside the length window — attention, building, calm, choice, excellent, flight, information and lunch.

### Three examples from the source audit

The Railway Children remains a research sample only. A familiar topic alone does not predict interest in a book. These are editorial hypotheses, with line numbers in the pinned UTF-8 files. Emphasis marks the exact target. No ranking accuracy has been measured.

1. **Interest can break a tie.** For the verb *wonder*, compare “I **wonder** if that train was going to London,” Bobbie said. (Railway II, line 923) with “I **wonder** what the garden's like.” (Railway II, line 795). Ask which scene sparks curiosity and whether the place name distracts from the question. Either or neither may work.
2. **A longer sentence may teach more.** For *careful*, the action of carrying someone without hurting her (Oz XIV, line 3185) gives a stronger clue than the warning alone (Oz XI, line 2502). Check whether the listener can picture who is carrying whom. If both need substantial explanation, defer.
3. **The wrong meaning is disqualifying.** Railway XIII, line 6996 uses *train* to mean teach. Even a short, easy line cannot establish knowledge of the rail vehicle. Review safety and meaning before comparing interest or sentence length.

For the eventual pilot, use the handoff weights only as a starting hypothesis. Exclude the target when judging surrounding words. Reject uncertain rights, unsafe material, weak meaning evidence and excessive unfamiliar context first. Record parent disagreements about meaning separately from preferences about interest. The proposed 100-pair evaluation is still outstanding.

## Rights, tests and later milestones

- Use the norms for private noncommercial investigation. The [Brysbaert project license](https://osf.io/download/94cmf/) states CC BY-NC-SA 4.0. Kuperman redistribution terms remain unresolved. The research mirrors are pinned, without a claim that they are byte-identical to author originals.
- [Open Language Profiles](https://github.com/openlanguageprofiles/olp-en-cefrj/blob/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/README.md) specifies citation for the CEFR-J Wordlist v1.5 compiled by Yukio Tono, Tokyo University of Foreign Studies. Octanove and the three Browne project pages above specify [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Retain attribution per source. Review distribution of any combined data separately.
- Book status is edition-specific and US-specific. See the [archive terms](https://www.gutenberg.org/policy/license.html). Keep authorized private works separate. No Harry Potter text was obtained. [McQuillan, table 1](https://files.eric.ed.gov/fulltext/EJ1276827.pdf#page=8) reports 98% token coverage in book one at 5,000 common families. A count of learned spellings cannot substitute for that measure or predict independent reading.
- **Zero exam lists imported.** [SSAT levels](https://www.admission.org/assessments/ssat/about-the-ssat) describe participating grades. The [digital SAT framework](https://satsuite.collegeboard.org/media/pdf/assessment-framework-for-digital-sat-suite.pdf#page=142) discusses age norms and textbook frequency. [IELTS criteria](https://cdn.ielts.org/Guides/ielts-writing-key-assessment-criteria.pdf) assess contextual vocabulary use. Keep official occurrence, third-party reporting and inferred relevance distinct. None of the seven datasets establishes an official exam appearance.

## Repeat the audit

From the repo root, use Python 3.11+ and curl. Read [the source terms](sources.json) first. For a private noncommercial run, `python3 research/audit.py --fetch` downloads missing sources and verifies all ten hashes. A changed file stops the run. After that, `python3 research/audit.py` runs offline. Run `python3 -m unittest discover -s research -v` for the normalization, replication, sensitivity and passage checks. Three snapshot tests skip without the files.

The [sample file](samples.json) contains the supplied 20 spellings per grade. Local raw files, the overlap matrix and counts in `summary.json`, and unreviewed candidates in `screen.tsv` stay under ignored `.private/research/`. Passage offsets are zero-based Unicode character positions in the decoded source, retaining CRLF. Display text collapses whitespace. Never serve the research folder with the web app.
