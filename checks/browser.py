"""Optional browser check against a running local server with no other lobbies."""
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path="/usr/bin/chromium", args=["--enable-unsafe-swiftshader"]
    )
    page = browser.new_page(viewport={"width": 900, "height": 620})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
        window.pressed = -1
        navigator.getGamepads = () => [{
            axes: [0, 0, 0, 0],
            buttons: Array.from({length: 16}, (_, i) => ({pressed: window.pressed === i}))
        }]
    """)

    def press(button):
        for value in (button, -1):
            page.evaluate("(value) => window.pressed = value", value)
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())))")

    page.goto("http://localhost:3000")
    page.wait_for_selector(".online")
    page.click("[data-a=settings]")
    page.click('[data-a="bind:key:forward"]')
    page.keyboard.press("y")
    assert page.evaluate("JSON.parse(localStorage.controls).key.forward") == "KeyY"
    page.click('[data-a="bind:buttons:attack"]')
    press(5)
    assert page.evaluate("JSON.parse(localStorage.controls).buttons.attack") == 5
    page.click("[data-a=defaults]")
    page.click("[data-a=back]")
    press(13)
    press(13)
    press(0)
    page.wait_for_selector("[data-a=start]")
    page.evaluate("""() => {
        window.peer = new WebSocket('ws://localhost:3000')
        peer.onmessage = e => {
            let m = JSON.parse(e.data)
            if (m.list && !window.joined) {
                window.joined = true
                peer.send(JSON.stringify({op:'join', id:m.list[0].id, name:'Peer'}))
            }
        }
    }""")
    page.wait_for_selector("text=Peer")
    page.click("[data-a=start]")
    page.wait_for_selector("#cross")
    press(3)
    page.wait_for_selector("#recipe")
    press(13)
    press(15)
    assert page.evaluate("document.activeElement.dataset.a") == "slot37"
    press(1)
    page.wait_for_selector("#cross")
    press(8)
    page.wait_for_selector("#map")
    press(1)
    page.evaluate("peer.close()")
    page.wait_for_selector("[data-a=again]")
    assert "Scout wins!" in page.locator("body").inner_text()
    assert not errors, errors
    browser.close()
    print("Browser input, lobby, game, inventory, map and results passed")
