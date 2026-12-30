"""Exercise the built SDK and callback while intercepting the test project's HTTP requests."""

import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def test(browser, origin):
    p = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
    p.set_default_timeout(5000)
    errors = []
    p.on("pageerror", lambda exc: errors.append(str(exc)))
    account = "11111111-1111-4111-8111-111111111111"
    host = "https://talesaurus-mock.supabase.co"
    calls = []
    private_deck = False
    relational = False
    rounds = []

    def mock(route):
        req = route.request
        path = urlparse(req.url).path
        if req.url.startswith(origin):
            if path == "/config.js":
                return route.fulfill(
                    content_type="text/javascript",
                    body="export default "
                    + json.dumps(
                        {"url": host, "key": "sb_publishable_mock", "preview": False}
                    ),
                )
            return route.continue_()
        if not req.url.startswith(host + "/"):
            errors.append("Unexpected external request")
            return route.abort()
        headers = {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
        }
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        calls.append(path)

        def reply(data, code=200):
            return route.fulfill(status=code, json=data, headers=headers)

        if path == "/auth/v1/authorize":
            args = parse_qs(urlparse(req.url).query)
            assert args["provider"] == ["google"]
            assert args["redirect_to"] == [origin + "/"]
            assert args["code_challenge_method"][0].lower() == "s256"
            return route.fulfill(
                status=302, headers={"Location": origin + "/?code=preview-code"}
            )
        if path == "/auth/v1/token":
            assert req.post_data_json["auth_code"] == "preview-code"
            assert req.post_data_json["code_verifier"]
            return reply(
                {
                    "access_token": "fake-session",
                    "token_type": "bearer",
                    "expires_in": 3600,
                    "refresh_token": "test-only",
                    "user": {
                        "id": account,
                        "email": "local@example.test",
                        "aud": "authenticated",
                        "role": "authenticated",
                    },
                }
            )
        if path == "/rest/v1/rpc/talesaurus_finish":
            rounds.append(req.post_data_json)
            return route.fulfill(status=204, headers=headers)
        if path == "/storage/v1/object/sign/talesaurus":
            return reply(
                [
                    {"path": x, "signedURL": "/object/sign/talesaurus/" + x}
                    for x in req.post_data_json["paths"]
                ]
            )
        if path.startswith("/storage/v1/object/sign/talesaurus/"):
            return route.fulfill(
                status=200,
                headers=headers,
                content_type="image/png",
                body=(
                    Path(__file__).resolve().parent.parent / "dist/favicon-32.png"
                ).read_bytes(),
            )
        if path == "/rest/v1/rpc/talesaurus_catalog" and relational:
            return reply(
                {
                    "deck": [
                        {
                            "id": "cat.n.01",
                            "word": "cat",
                            "alt": "A cat.",
                            "src": "cat.webp",
                            "voice": "cat.mp3",
                            "meaningVoice": "definition.mp3",
                            "meaning": "A pet.",
                            "ipa": "kæt",
                        }
                    ],
                    "extras": {},
                }
            )
        if path == "/rest/v1/rpc/talesaurus_catalog":
            return route.fulfill(status=204, headers=headers)
        if path == "/rest/v1/rpc/talesaurus_sync":
            assert req.post_data_json["learner"] == account
            return reply(
                {
                    "fields": {"grade": {"value": "K", "id": "grade-test"}},
                    "conflicts": {},
                }
            )
        if path.endswith("/decks/" + account + ".json"):
            if not private_deck:
                return reply({"statusCode": "404", "message": "Not found"}, 400)
            return reply(
                {
                    "deck": [
                        {
                            "id": "cat.n.01",
                            "word": "cat",
                            "alt": "A cat.",
                            "src": "favicon-32.png",
                        }
                    ]
                }
            )
        if path.endswith("/catalog.json"):
            return reply({"deck": []})
        if path.endswith("/examples/" + account + ".json"):
            return reply({"statusCode": "403", "message": "Access denied"}, 403)
        if path == "/auth/v1/logout":
            assert parse_qs(urlparse(req.url).query)["scope"] == ["local"]
            return reply({})
        errors.append("Unexpected API path " + path)
        return reply({}, 400)

    p.route("**/*", mock)
    p.goto(origin)
    expect(p.get_by_text("Open local preview")).to_have_count(0)
    sign_in = p.get_by_role("button", name="Continue with Google")
    expect(sign_in).to_be_enabled()
    sign_in.click()
    expect(p.locator("h1")).to_have_text("Words coming soon")
    assert "/auth/v1/token" in calls
    p.reload()
    expect(p.locator("h1")).to_have_text("Words coming soon")
    private_deck = True
    calls.clear()
    p.get_by_role("button", name="Check again").click()
    expect(p.locator("h1")).to_have_text("My words")
    expect(p.get_by_text("1 word to practice")).to_be_visible()
    assert any(path.endswith("/decks/" + account + ".json") for path in calls)
    assert any(path.endswith("/examples/" + account + ".json") for path in calls)
    assert not any(path.endswith("/catalog.json") for path in calls)
    p.reload()
    expect(p.locator("h1")).to_have_text("My words")
    p.locator('a[href="#account"]').click()
    # One tab upgrades a saved conflict while another already has Account open.
    other = p.context.new_page()
    other.on("pageerror", lambda exc: errors.append(str(exc)))
    other.route("**/*", mock)
    other.goto(origin + "/#account")
    expect(other.locator("h1")).to_have_text("Account")
    p.evaluate(
        """id => localStorage.setItem('talesaurus.v0.' + id + '.conflicts',
            JSON.stringify({'known:cat.n.01': true}))""",
        account,
    )
    p.reload()
    for tab in (p, other):
        expect(tab.locator(".conflict h2")).to_have_text("cat")
    other.get_by_role("button", name="Keep practicing").click()
    expect(p.locator(".conflict")).to_have_count(0)
    other.close()
    p.reload()
    expect(p.locator("h1")).to_have_text("Account")
    expect(p.locator(".conflict")).to_have_count(0)
    print("Two tabs shared a migrated conflict and its resolution")
    relational = True
    calls.clear()
    p.goto(origin + "/#spell")
    p.reload()
    expect(p.locator(".sp-bank")).to_be_visible()
    assert not any("/decks/" in path for path in calls)
    assert "/storage/v1/object/sign/talesaurus" in calls
    p.keyboard.type("x")
    expect(p.locator("#feedback")).to_have_text("Try another letter.")
    p.keyboard.type("cat")
    expect(p.locator("#advance")).to_be_visible()
    assert rounds == []
    p.locator("#advance").click()
    expect(p.locator(".finished")).to_be_visible()
    p.wait_for_function(
        "!Object.keys(localStorage).some(k=>k.startsWith('talesaurus.round.'))"
    )
    assert len(rounds) == 1 and rounds[0]["game"] == "spell"
    assert rounds[0]["results"] == [
        {"sense": "cat.n.01", "correct": False},
        {"sense": "cat.n.01", "correct": True},
    ]
    print("Relational catalog, media signing and completion-only results passed")
    p.goto(origin + "/#account")
    p.get_by_text("Sign out on this device").click()
    expect(sign_in).to_be_visible()
    assert "/auth/v1/logout" in calls
    assert not errors, errors
    print(
        "SDK Google routing, simulated callback, session restoration, empty and private catalogs, denied examples and local sign-out passed"
    )


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent / "dist"
    with ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Quiet, directory=root)
    ) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as api:
                browser = api.chromium.launch(
                    executable_path=os.environ.get("CHROMIUM_PATH")
                )
                test(browser, f"http://127.0.0.1:{server.server_port}")
                browser.close()
        finally:
            server.shutdown()
