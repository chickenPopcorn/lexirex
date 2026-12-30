"""Exercise the local previews and Learn gestures in a fresh browser profile."""
import os
from playwright.sync_api import sync_playwright, expect

root = os.environ.get("TALESAURUS_URL", "http://127.0.0.1:52491").rstrip("/")
errors = []


def open_page(browser, touch=False, reduced=False):
    context = browser.new_context(
        viewport=dict(width=390, height=844) if touch else dict(width=920, height=830),
        has_touch=touch, is_mobile=touch,
        reduced_motion="reduce" if reduced else "no-preference",
    )
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(3000)
    return page


def swipe(page, touch=False, direction=-1, fraction=.56, cancel=False):
    card = page.locator("article").first.bounding_box()
    x, y = card["x"], card["y"]
    w, h = card["width"], card["height"]
    start = .80 if direction < 0 else .20
    points = [(x+w*(start+direction*fraction*t/10), y+h*.45) for t in range(11)]
    if touch:
        session = page.context.new_cdp_session(page)
        for t, (x, y) in enumerate(points):
            session.send("Input.dispatchTouchEvent", dict(
                type="touchMove" if t else "touchStart", touchPoints=[dict(x=x, y=y)]
            ))
        session.send("Input.dispatchTouchEvent", dict(type="touchCancel" if cancel else "touchEnd", touchPoints=[]))
        session.detach()
    else:
        page.mouse.move(*points[0])
        page.mouse.down()
        page.mouse.move(*points[-1], steps=10)
        if cancel:
            page.keyboard.press("Escape")
        page.mouse.up()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    for reduced in (False, True):
        p = open_page(browser, reduced=reduced)
        p.goto(root + "/compare.html")
        for effect in ("keep", "rex"):
            f = next(frame for frame in p.frames if "?demo=" + effect in frame.url)
            f.locator("article").click()
            expect(f.locator("#word")).to_have_text("honey")
            if not reduced:
                expect(f.locator(".departure")).to_have_count(1)
            expect(f.locator(".departure")).to_have_count(0)
            f.locator("article").click()
            expect(f.locator("#word")).to_have_text("balloon")
            expect(f.locator(".departure")).to_have_count(0)
        assert p.evaluate("localStorage.length") == 0
        p.context.close()
    for touch in (False, True):
        p = open_page(browser, touch=touch)
        p.goto(root + "/index.html")
        L = p.locator
        expect(L("#word")).to_have_text("flutter")
        L("#word").click()
        L("#quote").click()
        L("figure").click()
        expect(L("#saved")).to_be_hidden()
        for options in (dict(fraction=.13), dict(cancel=True)):
            swipe(p, touch, **options)
            expect(L("#word")).to_have_text("flutter")
            expect(L("#saved")).to_be_hidden()
            expect(L("article")).to_have_css("transform","none")
        swipe(p, touch, direction=1)
        expect(L(".departure.keep")).to_have_count(1)
        expect(L(".departure")).to_have_count(0)
        expect(L("#saved")).to_be_hidden()
        expect(L("#word")).to_have_text("honey")
        p.keyboard.press("ArrowLeft")
        expect(L(".departure.bite")).to_have_count(1)
        expect(L(".departure")).to_have_count(0)
        expect(L("#confirmation")).to_contain_text("honey")
        L("#undo").click()
        for advance in (lambda: L("#next").click(), lambda: p.keyboard.press("ArrowRight")):
            advance()
            expect(L(".departure.keep")).to_have_count(1)
            expect(L(".departure")).to_have_count(0)
        expect(L("#word")).to_have_text("flutter")
        swipe(p, touch)
        expect(L(".departure.bite")).to_have_count(1)
        p.wait_for_function("""() => {
          const paper = document.querySelector('.outgoing');
          return paper && getComputedStyle(paper).clipPath.startsWith('path(');
        }""")
        expect(L("#confirmation")).to_contain_text("flutter")
        expect(L(".departure")).to_have_count(0)
        expect(L("#word")).to_have_text("honey")
        L("#undo").click()
        expect(L("#word")).to_have_text("flutter")
        p.emulate_media(reduced_motion="reduce")
        p.keyboard.press("p")
        expect(L("#word")).to_have_text("honey")
        expect(L("#saved")).to_be_hidden()
        p.keyboard.press("ArrowRight")
        L("#next").click()
        expect(L("#word")).to_have_text("flutter")
        L("#prev").click()
        assert L(".departure").count() == 0
        p.reload()
        expect(L("#saved")).to_contain_text("(1)")
        expect(L("#word")).to_have_text("honey")
        practice = p.context.new_page()
        practice.on("pageerror", lambda error: errors.append(str(error)))
        for activity, n in [("match", 4), ("meaning", 4), ("listen", 2)]:
            practice.goto(root + "/practice.html#" + activity)
            expect(practice.locator("#round .choice")).to_have_count(n)
            expect(practice.locator("#round")).not_to_contain_text("flutter")
        p.keyboard.press("k")
        expect(practice.get_by_text("Practice all words")).to_be_visible()
        p.keyboard.press("k")
        expect(L("#finished")).to_be_visible()
        L("#see-all").click()
        expect(L("#saved-words li")).to_have_count(3)
        p.get_by_role("button", name="Restore flutter").click()
        expect(L("#word")).to_have_text("flutter")
        expect(L("#count")).to_have_text("1 / 1")
        practice.close()
        p.context.close()
    browser.close()
assert not errors, errors
print("Both effects, replay, preview isolation, mouse, touch, keys, Undo, persistence, Practice and restore passed.")
