"""Browser integration checks with a disposable Postgres instance and two independent clients."""

import json
import os
import socket
import sqlite3
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
screens = HERE.parent / ".private/v0-check"
screens.mkdir(exist_ok=True)
errors = []


def test(browser, base):
    def device(touch=False):
        ctx = browser.new_context(
            viewport={"width": 375, "height": 800}
            if touch
            else {"width": 1024, "height": 810},
            has_touch=touch,
            is_mobile=touch,
        )
        p = ctx.new_page()
        p.set_default_timeout(4000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.add_init_script("""window.heard=[];const play=HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play=function(){heard.push(this.src);return play.call(this)}""")
        p.goto(base)
        p.get_by_text("Open local preview").click()
        return p

    def synced(p):
        p.wait_for_function("!Object.keys(localStorage).some(k=>k.includes('.edit.'))")

    def open_link(p, name):
        old = p.locator("#app > :first-child").element_handle()
        p.locator('a[href="#' + name + '"]').first.click()
        p.wait_for_function("(old)=>!old.isConnected", arg=old)

    def hit(p, word):
        p.get_by_role("button", name=word, exact=True).click()

    deck = json.loads((HERE.parent / ".private/v0-catalog.json").read_text())["deck"]
    total = len(deck)
    private = HERE.parent / ".private"
    selection = private / "generation/wordlist/selection.json"
    excluded = {row["id"] for row in json.loads(selection.read_text())["entries"]
                if row["status"] != "keep"} if selection.exists() else set()
    db = sqlite3.connect((private / "k/talesaurus.sqlite3").as_uri() + "?mode=ro", uri=True)
    try:
        original = [row[0] for row in db.execute("""
            SELECT sense_id FROM selection WHERE batch_id IN ('k-stretch-01','k-stretch-02')
            ORDER BY batch_id,position""")]
    finally:
        db.close()
    assert len(original) in (100, 200)
    assert [c["id"] for c in deck] == [sid for sid in original if sid not in excluded]
    p = device()
    L = p.locator
    expect(L("h1")).to_have_text("Choose your grade")
    hit(p, "Kindergarten")
    expect(L(".headword")).to_have_text("sunflower")
    if deck[0].get("wordBreaks"):
        expect(L(".headword")).to_have_accessible_name("sunflower")
        expect(L(".headword .division-dot")).to_have_count(2)
        assert L(".headword .division-dot").first.evaluate(
            "(el) => getComputedStyle(el, '::before').content.includes('·')"
        )
        p.keyboard.press("Escape")
        expect(L(".headword .division-dot")).to_have_count(2)
    # A phrase belongs to the heading. The audio button retains only its target.
    p.evaluate("""async () => {
        const { printHeadword } = await import('./widgets.js');
        const heading = document.createElement('h1');
        const target = document.createElement('button');
        heading.append(target);
        for (const [phrase, text] of [
            ['a beaten path', 'a beaten path'],
            ['beaten path', 'beaten path'],
            ['unbeaten path', 'beaten'],
            [null, 'beaten'],
        ]) {
            printHeadword(target, 'beaten', 'beat·en', phrase);
            if (heading.textContent !== text || target.textContent !== 'beaten'
                || target.getAttribute('aria-label') !== 'beaten'
                || heading.querySelectorAll('.division-dot').length !== 1) {
                throw Error('Incorrect target or phrase on a reused heading');
            }
        }
    }""")
    expect(L(".count")).to_have_text(f"1 / {total}")
    synced(p)
    # Rex follows the pointer in both directions without making a choice until release.
    rect = L(".stage>article").bounding_box()
    x, y = rect["x"] + 0.60 * rect["width"], rect["y"] + 0.46 * rect["height"]
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x - 32, y)
    peek = L(".rex-peek .rex")
    first = peek.bounding_box()
    p.mouse.move(x - 120, y)
    assert peek.bounding_box()["x"] > first["x"] + 20
    p.mouse.move(x - 32, y)
    assert abs(peek.bounding_box()["x"] - first["x"]) < 1
    p.mouse.move(x + 30, y)
    expect(peek).to_have_count(0)
    p.mouse.up()
    expect(L(".stage>article")).to_have_css("transform", "none")
    expect(L(".count")).to_have_text(f"1 / {total}")
    p.goto(base + "#edit")
    expect(L(".panel .forward")).to_have_text("Continue with sunflower")
    expect(L('a[href="#edit"]')).to_have_count(0)
    print("Grade starts the full deck and old picker links go home")
    q = device(True)
    Q = q.locator
    expect(Q(".panel .forward")).to_contain_text("Continue with sunflower")
    open_link(q, "learn")
    expect(Q(".headword")).to_have_text("sunflower")
    q.wait_for_function("heard.length>=2")
    assert q.evaluate("heard[0]!==heard[1]")
    Q(".headword").tap()
    Q(".definition").tap()
    assert q.evaluate("heard[0]===heard.at(-2)&&heard[1]===heard.at(-1)")
    q.keyboard.press("Escape")

    def swipe(left, amount, cancel=False):
        card = Q(".stage>article").bounding_box()
        session = q.context.new_cdp_session(q)
        for i in range(9):
            x = card["x"] + card["width"] * (
                (0.78 - amount * i / 8) if left else (0.22 + amount * i / 8)
            )
            session.send(
                "Input.dispatchTouchEvent",
                {
                    "type": "touchStart" if not i else "touchMove",
                    "touchPoints": [{"x": x, "y": card["y"] + card["height"] * 0.42}],
                },
            )
        expect(Q(".rex-peek .rex")).to_have_count(1 if left else 0)
        expect(Q(".chomp, .paper-bit, .departure")).to_have_count(0)
        expect(Q('a[href="#practice"]')).to_have_text(f"Practice ({total})")
        if left:
            q.evaluate("window.waitingRex = document.querySelector('.rex-peek .rex')")
        session.send(
            "Input.dispatchTouchEvent",
            {"type": "touchCancel" if cancel else "touchEnd", "touchPoints": []},
        )
        session.detach()

    swipe(True, 0.5, cancel=True)
    expect(Q(".rex-peek, .departure")).to_have_count(0)
    expect(Q(".stage>article")).to_have_css("transform", "none")
    swipe(True, 0.1)
    expect(Q(".rex-peek, .departure")).to_have_count(0)
    expect(Q(".headword")).to_have_text("sunflower")
    # The bite should carry the current painting even while its animation runs.
    Q(".headword").tap()
    expect(Q(".stage > article canvas")).to_be_visible()
    swipe(True, 0.56)
    expect(Q(".departure.bite")).to_have_count(1)
    assert q.evaluate("window.waitingRex === document.querySelector('.bite .rex')")
    outgoing = Q(".departure.bite canvas")
    expect(outgoing).to_be_visible()
    assert outgoing.evaluate("el => el.getContext('2d').getImageData(0,0,1,1).data[3]===255")
    expect(Q(".mouthful .paper-bit")).to_have_count(3)
    assert Q(".bite > .paper-bit").count() > 1
    expect(Q(".departure")).to_have_count(0)
    expect(Q(".result")).to_have_text("sunflower · Known")
    expect(Q('a[href="#practice"]')).to_have_text(f"Practice ({total-1})")
    q.screenshot(path=screens / "fed.png")
    hit(q, "Undo")
    expect(Q('a[href="#practice"]')).to_have_text(f"Practice ({total})")
    expect(Q(".headword")).to_have_text("sunflower")
    Q(".turn > button").first.tap()
    expect(Q(".departure.bite")).to_have_count(1)
    expect(Q(".departure")).to_have_count(0)
    expect(Q(".result")).to_have_text("sunflower · Known")
    expect(Q('a[href="#practice"]')).to_have_text(f"Practice ({total-1})")
    hit(q, "Undo")
    q.emulate_media(reduced_motion="reduce")
    q.keyboard.press("ArrowLeft")
    expect(Q(".departure")).to_have_count(0)
    synced(q)
    p.reload()
    expect(L(".panel .forward")).to_have_text("Continue with groundhog")
    expect(L('a[href="#remembered"]')).to_have_text("Known words (1)")
    expect(L(".panel .small-copy")).to_have_text(f"{total-1} words to practice")
    open_link(p, "practice")
    expect(L(".group-name").first).to_have_text(f"My words ({total-1})")
    open_link(p, "odd")
    expect(L("#progress")).to_have_text("1 / 2")
    open_link(p, "practice")
    open_link(p, "listen")
    expect(L(".choice")).to_have_count(3)
    open_link(p, "practice")
    open_link(p, "home")

    # With just three catalog entries the known card must be absent even as a distractor.
    def small_level(route):
        library = route.fetch().json()
        library["deck"] = library["deck"][:3]
        route.fulfill(json=library)

    p.route("**/catalog", small_level)
    p.reload()
    expect(L(".panel .small-copy")).to_have_text("2 words to practice")
    open_link(p, "practice")
    for activity in ("listen", "match", "meaning", "spell"):
        open_link(p, activity)
        expect(L(".choice").first).to_be_visible()
        expect(L("#round")).not_to_contain_text("sunflower")
        if activity == "spell":
            letters = sorted(L(".sp-bank .printed-word").all_inner_texts())
            assert letters in (sorted("groundhog"), sorted("pretzel"))
        else:
            expect(L(".choice")).to_have_count(2 if activity == "listen" else 4)
        open_link(p, "practice")
    p.unroute("**/catalog", small_level)
    open_link(p, "home")
    p.reload()
    expect(L(".panel .small-copy")).to_have_text(f"{total-1} words to practice")
    open_link(p, "remembered")
    hit(p, "Restore sunflower")
    synced(p)
    open_link(p, "home")
    expect(L(".panel .small-copy")).to_have_text(f"{total} words to practice")
    open_link(p, "learn")
    expect(L(".headword")).to_have_text("groundhog")
    p.get_by_role("button", name="Keep practicing", exact=True).click()
    expect(L(".departure.keep")).to_have_count(1)
    expect(L(".departure")).to_have_count(0)
    expect(L(".headword")).to_have_text("pretzel")
    expect(L(".count")).to_have_text(f"3 / {total}")
    card = L(".stage>article").bounding_box()
    x, y = card["x"] + 0.20 * card["width"], card["y"] + 0.55 * card["height"]
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x + card["width"] * 0.55, y, steps=8)
    p.mouse.up()
    expect(L(".departure.keep")).to_have_count(1)
    expect(L(".departure")).to_have_count(0)
    expect(L(".count")).to_have_text(f"4 / {total}")
    p.keyboard.press("ArrowRight")
    expect(L(".departure.keep")).to_have_count(1)
    expect(L(".departure")).to_have_count(0)
    expect(L(".headword")).to_have_text("umbrella")
    expect(L(".count")).to_have_text(f"5 / {total}")
    p.keyboard.press("ArrowLeft")
    expect(L(".departure.bite")).to_have_count(1)
    expect(L(".departure")).to_have_count(0)
    expect(L(".result")).to_have_text("umbrella · Known")
    hit(p, "Undo")
    synced(p)
    open_link(p, "home")
    p.goto(base + "#review")
    expect(L(".headword")).to_have_text("sunflower")
    p.keyboard.press("ArrowLeft")
    expect(L(".headword")).to_have_text(deck[-1]["word"])
    hit(p, "Next word")
    expect(L(".headword")).to_have_text("sunflower")
    expect(L(".count")).to_have_text(f"1 / {total}")
    open_link(p, "home")
    expect(L(".panel .forward")).to_have_text("Continue with umbrella")
    print(
        "Touch, audio, both arrow actions, read-only review, resume, Undo and Restore passed"
    )
    catalog = p.evaluate(
        """async ()=> (await fetch('./catalog',{headers:{'X-Preview-Account': '00000000-0000-4000-8000-000000000001'}})).json().then(data=>data.deck.map(({word,meaning,alt})=>({word,meaning,alt})))"""
    )
    by_alt = {c["alt"]: c["word"] for c in catalog}
    by_def = {c["word"]: c["meaning"] for c in catalog}
    open_link(p, "practice")
    for game, answers in [
        ("listen", [None] * 5),
        ("match", [None]),
        ("spell", [None] * 5),
        ("meaning", [None]),
        ("odd", ["scarf", "tulip", "pear"]),
        ("relations", ["large", "cold", "fast", "sad"]),
    ]:
        open_link(p, game)
        expect(L(".choice").first).to_be_visible()
        for width, height in [(320, 655), (768, 1024), (1000, 800)]:
            p.set_viewport_size({"width": width, "height": height})
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), game
            p.screenshot(path=screens / f"{game}-{width}.png", full_page=True)
        for w in answers:
            if game == "match":
                for tile in L(".mp-tile:has(img)").all():
                    target = by_alt[tile.locator("img").get_attribute("alt")]
                    tile.click()
                    L(".mp-tile").filter(has_text=target).click()
            elif game == "meaning":
                for tile in L(".meaning-word").all():
                    word = tile.locator(".mp-tile").inner_text()
                    tile.locator(".meaning-audio").click()
                    tile.locator(".mp-tile").click()
                    L(".meaning-definition").filter(has_text=by_def[word]).locator(
                        ".mp-tile"
                    ).click()
            elif game == "spell":
                letters = sorted(L(".sp-bank .printed-word").all_inner_texts())
                word = next(w for w in by_def if sorted(w) == letters)
                p.keyboard.type("x")
                expect(L("#feedback")).to_have_text("Try another letter.")
                p.keyboard.type(word)
            elif game == "listen":
                expect(L(".choice")).to_have_count(3)
                for opt in L(".choice").all():
                    opt.click()
                    if L("#advance").is_visible():
                        break
            else:
                L(".choice").filter(has_not_text=w).first.click()
                expect(L(".wrong")).to_have_count(1)
                L(".choice").filter(has_text=w).click()
            L("#advance").click()
        expect(L(".finished")).to_be_visible()
        open_link(p, "practice")
        print(game, "passed")
    open_link(p, "home")

    # Only one eligible word remains in a small release. No picker or edits required.
    def single_word(route):
        library = route.fetch().json()
        library["deck"] = [
            card for card in library["deck"] if card["word"] == "grasshopper"
        ]
        route.fulfill(json=library)

    p.route("**/catalog", single_word)
    p.reload()
    expect(L(".panel .forward")).to_have_text("Continue with grasshopper")
    open_link(p, "practice")
    expect(L('a[href="#listen"]')).to_have_count(0)
    expect(L('a[href="#spell"]')).to_have_count(1)
    open_link(p, "home")
    open_link(p, "learn")
    hit(p, "Feed Rex and mark known")
    expect(L(".panel h1")).to_have_text("All caught up!")
    open_link(p, "review")
    p.keyboard.press("p")
    open_link(p, "home")
    expect(L(".panel h1")).to_have_text("All caught up!")
    synced(p)
    open_link(p, "account")
    hit(p, "Sign out on this device")
    hit(p, "Use second test account")
    expect(L("h1")).to_have_text("Choose your grade")
    hit(p, "Kindergarten")
    expect(L(".headword")).to_have_text("grasshopper")
    expect(L(".count")).to_have_text("1 / 1")
    synced(p)
    p.emulate_media(reduced_motion="reduce")
    p.context.set_offline(True)
    p.keyboard.press("k")
    hit(p, "Undo")
    open_link(p, "home")
    expect(L("#notice")).to_contain_text("this device only")
    open_link(p, "account")
    hit(p, "Sign out on this device")
    expect(L("h1")).to_have_text("Still saving")
    p.context.set_offline(False)
    synced(p)
    p.reload()
    expect(L("h1")).to_have_text("Account")
    open_link(p, "home")
    open_link(p, "practice")
    open_link(p, "spell")
    p.set_viewport_size({"width": 320, "height": 680})
    expect(L(".sp-bank button")).to_have_count(11)
    p.keyboard.type("grasshopper")
    expect(L("#advance")).to_be_visible()
    print(
        "One-word set, all remembered, isolation, offline retry and long spelling passed"
    )
    assert not errors, errors


if __name__ == "__main__":
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    proc = subprocess.Popen(
        ["node", "web/preview.js"],
        cwd=HERE.parent,
        env=dict(os.environ, TALESAURUS_PORT=str(port), TALESAURUS_TEST="1"),
        stdout=subprocess.PIPE,
        text=True,
    )
    try:
        assert "preview at" in proc.stdout.readline()
        with sync_playwright() as api:
            browser = api.chromium.launch(
                executable_path=os.environ.get("CHROMIUM_PATH")
            )
            test(browser, f"http://127.0.0.1:{port}/")
            browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=10)
