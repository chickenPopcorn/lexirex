"""Run in a fresh browser against the offline review export, never the live learner profile."""

import os

from playwright.sync_api import expect, sync_playwright

from .store import DEFAULT


def check():
    errors = []
    with sync_playwright() as api:
        browser = api.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 1160, "height": 860})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto((DEFAULT.parent / "review.html").as_uri())
        page.evaluate("document.fonts.ready")
        page.evaluate("Promise.all([...document.images].map(img=>img.decode()))")
        total = page.locator("article").count()
        assert total in (100, 200)
        expect(page.locator("img")).to_have_count(total)
        decoded = page.evaluate("""async () => {
          const ctx = new OfflineAudioContext(1, 1, 24000);
          let n = 0;
          for (const card of words) {
            for (const type of ['word_audio','gloss_audio']) {
              if(type==='gloss_audio' && !card[type])continue;
              const response = await fetch(card[type]);
              const buf = await ctx.decodeAudioData(await response.arrayBuffer());
              if (buf.duration < .25 || !buf.getChannelData(0).some(x=>Math.abs(x)>.01)) {
                throw new Error('Check '+card.spelling+' '+type);
              }
              n++;
            }
          }
          return n;
        }""")
        assert decoded == (380 if total == 200 else 200)
        for width in (320, 390, 820):
            page.set_viewport_size({"width": width, "height": 830})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        word = page.locator(".title").first.inner_text()
        page.locator("#search").fill(word)
        for control in ["title", "phon", "meaning"]:
            page.locator("." + control).first.click()
            page.wait_for_function("!player.paused && player.currentTime>0")
        page.keyboard.press("Escape")
        assert page.evaluate("player.paused")
        page.locator("#search").fill("")
        page.locator("#filter").select_option("checked")
        page.locator("summary").first.click()
        assert (
            page.locator("mark").first.inner_text().lower()
            == page.locator(".title").first.inner_text()
        )
        page.locator("#filter").select_option("flag")
        assert (
            page.locator("article").count() == page.locator(".note:not(.voice)").count()
        )
        assert (
            page.locator('#filter option[value="voice"]').get_attribute("hidden")
            is not None
        )
        assert page.evaluate("words.every(w=>!w.voice_note)")
        assert not errors, errors
        browser.close()
        print(
            f"All {total} illustrations and {decoded} recordings decoded. Playback, search, filters and book spans passed."
        )


if __name__ == "__main__":
    check()
