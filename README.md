# LexiRex

LexiRex is a vocabulary web app prototype for early readers. The goal is to help kids learn new words, recognize them in stories, and use them in their own sentences.

[Product decisions](PRODUCT.md) · [Design guide](DESIGN.md) · [Agent guide](AGENTS.md)

[Web app scope and pilot plan](SCOPE.md) · [Source investigation](research/FINDINGS.md)

## Kindergarten v0

[Setup, sync and verification](web/README.md) · [Local asset library](assets/README.md)

Use Node 22+, Python 3.11+ and `npm ci`. Run `npm start` for the local 100-word preview with the private assets installed. `npm run build` produces the separate web shell without the private library. Choose the level once to start its full deck with US English audio.

## Original example activity

**Peek** means to take a quick look.

> A little dinosaur peeked out from behind a fern.

Can you show how the dinosaur peeked? What do you think it saw?

## Prototype

The local review build covers Learn and [six practice activities](PRODUCT.md#practice). [Build notes](AGENTS.md#practice-review-build) list the required private inputs. The generated prototype and private reading material are excluded from this public repository.

[Moss & Linen palette](DESIGN.md#moss--linen) · [Web logo kit](design/brand/README.md) · [Illustration prompts](design/illustration-prompts.md)
