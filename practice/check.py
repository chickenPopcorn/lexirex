"""Check the six local practice flows with Playwright and a Chromium installation."""

from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os
import re

here = Path(__file__).resolve().parent
directory = here.parent / ".private"
url = (directory / "cards" / "practice.html").as_uri()
screens = directory / "practice-check"
screens.mkdir(exist_ok=True)
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    p = browser.new_page(viewport={"width": 1040, "height": 850})
    p.set_default_timeout(2200)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.add_init_script("""window.testClips=[];
    const originalPlay=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){
      window.testClips.push(this);return originalPlay.call(this);
    }""")
    p.goto(url)
    L = p.locator
    p.screenshot(path=screens / "menu.png")

    def progress():
        assert L("#advance").is_visible(), L("#feedback").inner_text()
        L("#advance").click()

    def visible():
        assert p.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
        assert not L("#soundStatus").inner_text().startswith("Sound unavailable")

    def clickword(selector, w):
        L(selector).filter(has_text=re.compile("^" + w + "$")).first.click()

    for activity in ["listen", "match", "spell", "meaning", "odd", "relations"]:
        L(f'a[href="#{activity}"]').click()
        expect(L("#round .choice").first).to_be_visible()
        expect(L("section")).to_have_css("box-shadow", "none")
        expect(L("#round .choice:not(.paper-card)")).to_have_count(0)
        expect(L(".paper-table .paper-deck .choice > .paper-face")).to_have_count(
            L("#round .choice").count()
        )
        assert L(".paper-face").evaluate_all(
            "faces => faces.every(f => getComputedStyle(f).boxShadow !== 'none')"
        )
        for width, height in [(390, 844), (320, 655), (1040, 850)]:
            p.set_viewport_size(dict(width=width, height=height))
            p.evaluate("document.fonts.ready")
            visible()
            p.screenshot(path=screens / f"{activity}-{width}.png", full_page=True)
        if activity == "listen":
            expect(L(".paper-deck .paper-card")).to_have_count(3)
            for w in ["flutter", "honey", "balloon"]:
                L(".lf-replay").click()
                p.wait_for_function(
                    "testClips.length && !testClips.at(-1).paused && testClips.at(-1).currentTime>0"
                )
                misses = L(".lf-card").filter(has_not_text=w)
                for index in (0, 0, 1):
                    misses.nth(index).click()
                    expect(L(".wrong")).to_have_count(1)
                    expect(misses.nth(index).locator(".paper-retry")).to_be_visible()
                    expect(L("#advance")).to_be_hidden()
                clickword(".choice", w)
                expect(L(".wrong")).to_have_count(0)
                expect(L(".correct .paper-check")).to_be_visible()
                expect(L(".correct")).to_have_accessible_name(w)
                progress()
        if activity == "match":
            expect(L(".paper-deck .paper-card .paper-face")).to_have_count(6)
            expect(L(".paper-picture")).to_have_count(3)
            for j in range(3):
                pic = L(".mp-tile:has(img)").nth(j)
                target = {
                    "A rabbit": "balloon",
                    "A tawny": "flutter",
                    "Two bees": "honey",
                }
                alt = pic.locator("img").get_attribute("alt")
                w = next(w for k, w in target.items() if alt.startswith(k))
                if j == 2:
                    dest = L(".mp-tile").filter(has_text=w)
                    original = pic.locator("img").bounding_box()
                    start, end = pic.bounding_box(), dest.bounding_box()
                    p.mouse.move(start["x"] + 30, start["y"] + 25)
                    p.mouse.down()
                    p.mouse.move(end["x"] + 30, end["y"] + 25, steps=5)
                    expect(L(".mp-target")).to_have_text(w)
                    expect(L(".mp-loose")).to_have_count(1)
                    moving = pic.locator("img").bounding_box()
                    for axis in ("width", "height"):
                        assert abs(original[axis] - moving[axis]) < 0.01
                    p.mouse.up()
                    expect(L(".mp-drag")).to_have_count(0)
                elif j == 1:
                    clickword(".mp-tile", w)
                    pic.click()
                else:
                    pic.click()
                    if j == 0:
                        L(".mp-tile:not(:has(img))").filter(
                            has_not_text=w
                        ).first.click()
                        expect(L(".wrong")).to_have_count(1)
                        expect(L(".wrong .paper-retry")).to_be_visible()
                        expect(L(".mp-cord")).to_have_count(0)
                    clickword(".mp-tile", w)
                expect(L(".correct .paper-check:visible")).to_have_count(2 * (j + 1))
                expect(L(".mp-loose")).to_have_count(0)
                expect(L(".mp-cord")).to_have_count(j + 1)
                cord = L(".mp-cord").nth(j)
                expect(cord.locator(".mp-eyelet")).to_have_count(2)
                assert cord.locator(".mp-fibers").count() > 10
                endpoints = cord.locator(".mp-eyelet")
                for pin, tile in [(0, pic), (1, L(".mp-tile").filter(has_text=w))]:
                    anchor = endpoints.nth(pin).bounding_box()
                    box = tile.bounding_box()
                    assert (
                        abs(
                            anchor["y"]
                            + anchor["height"] / 2
                            - box["y"]
                            - box["height"] / 2
                        )
                        < 1
                    )
            progress()
        if activity == "spell":
            for w in ["honey", "balloon", "flutter"]:
                expect(L(".sp-tools, .sp-hint")).to_have_count(0)
                p.keyboard.press("x")
                expect(L("#advance")).to_be_hidden()
                p.keyboard.press(w[0])
                expect(L(".sp-slot").first).to_have_text(w[0])
                p.keyboard.press("Backspace")
                expect(L(".sp-slot").first).to_be_empty()
                if w == "balloon":
                    for letter in w:
                        clickword(".sp-tile:enabled", letter)
                else:
                    p.keyboard.type(w)
                progress()
        if activity == "meaning":
            expect(L(".meaning-word .mp-tile")).to_have_count(3)
            expect(L(".meaning-definition .mp-tile")).to_have_count(3)
            expect(L("#progress")).to_have_text("0 / 3")
            for j, (word, clue) in enumerate(
                [("flutter", "flap wings"), ("balloon", "hot air"), ("honey", "bees")]
            ):
                term = L(".meaning-word").filter(has_text=word)
                definition = L(".meaning-definition").filter(has_text=clue)
                term.locator(".meaning-audio").click()
                p.wait_for_function(
                    "testClips.length && testClips.at(-1).duration < 2 && !testClips.at(-1).paused"
                )
                definition.locator(".meaning-audio").click()
                p.wait_for_function(
                    "testClips.at(-1).duration > 2 && !testClips.at(-1).paused"
                )
                expect(L(".mp-tile[aria-pressed=true]")).to_have_count(0)
                expect(L("#advance")).to_be_hidden()
                left = term.locator(".mp-tile")
                right = definition.locator(".mp-tile")
                if j == 0:
                    left.click()
                    definition.locator(".meaning-audio").click()
                    expect(left).to_have_attribute("aria-pressed", "true")
                    L(".meaning-definition .mp-tile").filter(
                        has_not_text=clue
                    ).first.click()
                    expect(L(".wrong")).to_have_count(1)
                    expect(L(".mp-cord")).to_have_count(0)
                    right.click()
                elif j == 1:
                    right.drag_to(left)
                else:
                    right.focus()
                    p.keyboard.press("Enter")
                    left.focus()
                    p.keyboard.press("Space")
                expect(L(".mp-cord")).to_have_count(j + 1)
                expect(L(".mp-tile.correct")).to_have_count(2 * (j + 1))
                expect(L("#progress")).to_have_text(f"{j + 1} / 3")
            expect(L("#advance")).to_have_text("Finish")
            progress()
        if activity in ["odd", "relations"]:
            answers = (
                ["scarf", "tulip", "pear"]
                if activity == "odd"
                else ["large", "cold", "fast", "sad"]
            )
            for w in answers:
                if activity == "odd":
                    expect(L(".paper-picture")).to_have_count(4)
                    L(".odd-hear").click()
                else:
                    expect(L(".rel-choice .paper-face")).to_have_count(3)
                    expect(L(".rel-example .rel-art")).to_be_visible()
                    expect(L(".rel-choice .rel-art")).to_have_count(3)
                    assert L(".rel-art").evaluate_all(
                        "images => new Set(images.map(e => e.style.backgroundSize + e.style.backgroundPosition)).size === 4"
                    )
                    expect(L(".rel-options .rel-hear")).to_have_count(3)
                    L(".prompt .rel-hear").click()
                    L(".rel-target").click()
                    L(".rel-options .rel-hear").first.click()
                    p.wait_for_function(
                        "!testClips.at(-1).paused && testClips.at(-1).currentTime>0"
                    )
                expect(L(".wrong,.correct")).to_have_count(0)
                misses = L(".choice").filter(has_not_text=w)
                misses.first.click()
                expect(L(".wrong .paper-retry")).to_be_visible()
                misses.last.click()
                expect(L(".wrong")).to_have_count(1)
                expect(L("#advance")).to_be_hidden()
                clickword(".choice", w)
                expect(L(".correct .paper-check")).to_be_visible()
                expect(L(".wrong")).to_have_count(0)
                if activity == "odd":
                    expect(L("#feedback")).to_contain_text("other three")
                progress()
        expect(L(".finished")).to_be_visible()
        L(".finished button").click()
        expect(L("#round .choice").first).to_be_visible()
        expect(L("section")).to_have_css("box-shadow", "none")
        expect(L("#round .choice:not(.paper-card)")).to_have_count(0)
        expect(L(".paper-table .paper-deck .choice > .paper-face")).to_have_count(
            L("#round .choice").count()
        )
        assert L(".paper-face").evaluate_all(
            "faces => faces.every(f => getComputedStyle(f).boxShadow !== 'none')"
        )
        visible()
        L("#back").click()
        expect(L(".menu a")).to_have_count(6)
        assert p.evaluate("testClips.every(a=>a.paused)")
        print(activity, "OK", flush=True)
    L("#back").click()
    expect(L("#word")).to_have_text("flutter")
    L(".to-practice").click()
    expect(L(".menu a")).to_have_count(6)
    assert not errors, errors
    browser.close()
