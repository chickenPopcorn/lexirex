"""Drag and snap regression checks. Same local Playwright setup as check.py."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

private = Path(__file__).resolve().parent.parent / ".private"
url = (private / "cards" / "practice.html").as_uri() + "#spell"
screens = private / "practice-check"
screens.mkdir(exist_ok=True)


def check(browser, width, touch, motion):
    page = browser.new_page(
        viewport={"width": width, "height": 800},
        has_touch=touch,
        is_mobile=touch,
        reduced_motion=motion,
    )
    page.set_default_timeout(2400)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.evaluate("document.fonts.ready")
    session = page.context.new_cdp_session(page)
    slots = page.locator(".sp-slot")
    bank = page.locator(".sp-bank")

    def pointer(kind, x, y):
        if touch:
            event = {
                "down": "touchStart",
                "move": "touchMove",
                "up": "touchEnd",
                "cancel": "touchCancel",
            }[kind]
            session.send(
                "Input.dispatchTouchEvent",
                {
                    "type": event,
                    "touchPoints": []
                    if kind in ("up", "cancel")
                    else [{"x": x, "y": y}],
                },
            )
        else:
            page.mouse.move(x, y)
            if kind == "down":
                page.mouse.down()
            if kind == "up":
                page.mouse.up()
            if kind == "cancel":
                page.keyboard.press("Escape")
                page.mouse.up()

    def settle():
        page.evaluate(
            "Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})))"
        )

    def drag(letter, index, accepted=True, cancel=False):
        settle()
        tile = bank.get_by_role("button", name=letter, exact=True).first
        tile_id = tile.element_handle()
        slot = slots.nth(index)
        start = tile.bounding_box()
        end = slot.bounding_box()
        x = start["x"] + start["width"] / 2
        y = start["y"] + start["height"] / 2
        dx = end["x"] + end["width"] / 2 + 6
        dy = end["y"] + end["height"] / 2 + 7
        pointer("down", x, y)
        pointer("move", x, y - 25)
        pointer("move", dx, dy)
        expect(page.locator(".sp-drag")).to_have_count(1)
        if not slot.inner_text():
            expect(slot).to_have_class(
                "sp-slot sp-target"
                if "sp-current" not in slot.get_attribute("class")
                else "sp-slot sp-current sp-target"
            )
        for dim in ("width", "height"):
            assert abs(tile_id.bounding_box()[dim] - start[dim]) < 0.1
        pointer("cancel" if cancel else "up", dx, dy)
        if motion == "reduce":
            assert not page.evaluate("document.getAnimations().length")
        settle()
        expect(page.locator(".sp-drag,.sp-target")).to_have_count(0)
        dest = end if accepted else start
        rect = tile_id.bounding_box()
        for dim in ("x", "y", "width", "height"):
            assert abs(rect[dim] - dest[dim]) < 0.1, (rect, dest)
        if accepted:
            expect(slot).to_have_text(letter)
        assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")

    drag("y", 0, False)
    expect(page.locator("#feedback")).to_have_text("Try another letter.")
    drag("h", 0, False, True)
    drag("y", 4)
    drag("n", 2)
    drag("o", 2, False)
    page.keyboard.press("Backspace")
    expect(slots.nth(2)).to_be_empty()
    expect(slots.nth(4)).to_have_text("y")
    bank.get_by_role("button", name="h", exact=True).click()
    expect(slots.nth(0)).to_have_text("h")
    settle()
    page.screenshot(path=screens / f"spell-drop-{width}.png")
    for i in [3, 1, 2]:
        drag("honey"[i], i)
    for word, order in [
        ("balloon", [3, 2, 5, 4, 1, 0, 6]),
        ("flutter", [4, 3, 6, 5, 2, 1, 0]),
    ]:
        page.locator("#advance").click()
        for i in order:
            drag(word[i], i)
        assert "".join(slots.all_text_contents()) == word
    page.locator("#advance").click()
    expect(page.locator(".finished")).to_be_visible()
    assert not errors, errors
    print("Passed", width, touch, motion, flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    check(browser, 1000, False, "no-preference")
    check(browser, 390, True, "no-preference")
    check(browser, 320, True, "reduce")
    browser.close()
