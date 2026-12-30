"""Check actual Learn output against the Story study, using the offline pages."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

folder = Path(__file__).resolve().parents[1] / ".private/cards"
learn = (folder / "index.html").as_uri()
errors = []

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    context.on("weberror", lambda event: errors.append(str(event.error)))
    page = context.new_page()
    page.set_default_timeout(5000)
    study = context.new_page()
    study.goto((folder / "motion.html").as_uri() + "?hold")
    study.wait_for_selector("body[data-ready]")
    page.goto(learn)
    art = page.locator("#art")
    canvas = page.locator(".stage > article canvas")
    for word in ("flutter", "honey", "balloon"):
        expect(page.locator("#word")).to_have_text(word)
        expect(canvas).to_be_visible()
        expect(canvas).to_have_attribute("aria-label", art.get_attribute("alt"))
        # Compare the settled canvas pixel-for-pixel with the isolated renderer.
        expected = study.evaluate("""word=>{
          current=cards.findIndex(card=>card[0]===word);
          draw(1);
          return canvas.toDataURL();
        }""", word)
        page.wait_for_function("""expected=>document.querySelector('canvas').toDataURL()===expected""",
                               arg=expected, polling=200)
        page.screenshot(path=folder.parent / "motion-lab" / (word + "-learn.png"))
        page.locator("#word").tap()
        page.wait_for_function("""expected=>document.querySelector('canvas').toDataURL()!==expected""",
                               arg=expected, polling=100)
        page.locator("#next").tap()
        print(word, "matches the study and replays")
    expect(canvas).to_be_visible()
    page.keyboard.press("p")
    outgoing = page.locator(".departure canvas")
    expect(outgoing).to_be_visible()
    assert outgoing.evaluate("""c=>c.getContext('2d').getImageData(0,0,1,1).data[3]===255""")
    expect(page.locator(".departure")).to_have_count(0)
    expect(page.locator("#word")).to_have_text("honey")
    expect(canvas).to_be_visible()
    page.keyboard.press("Escape")
    expect(art).to_be_visible()
    page.locator("#next").click()
    page.locator("#next").click()
    expect(page.locator("#word")).to_have_text("flutter")
    expect(canvas).to_be_visible()
    page.emulate_media(reduced_motion="reduce")
    expect(art).to_be_visible()
    page.locator("#word").tap()
    expect(canvas).to_be_hidden()
    page.emulate_media(reduced_motion="no-preference")
    page.goto(learn + "?motion=still")
    expect(art).to_be_visible()
    expect(canvas).to_have_count(0)
    context.close()
    browser.close()
assert not errors, errors
print("Transitions, interruption, rapid navigation, reduced motion and still fallback passed")
