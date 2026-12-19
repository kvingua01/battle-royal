"""Optional browser check against a running local server with no other lobbies."""
import os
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

    # Aim the test player at the center chest using the normal input protocol.
    # The server still generates the loot and validates movement and reach.
    page.add_init_script("""
        const NativeSocket = WebSocket
        window.WebSocket = class extends NativeSocket {
            constructor(...args) {
                super(...args)
                if (window.player) return
                window.player = this
                this.addEventListener("message", ({data}) => {
                    const msg = JSON.parse(data)
                    if (msg.state) window.matchState = msg.state
                    if (msg.inv) window.bag = msg
                })
            }
            send(raw) {
                const msg = JSON.parse(raw)
                if (this === window.player && msg.op === 'input' && window.approach) {
                    Object.assign(msg, {yaw:-.09, pitch:-.29, sneak:true,
                        z:window.matchState.ps[0].z > 4.3 ? 1 : 0})
                }
                super.send(JSON.stringify(msg))
            }
        }
    """)
    page.goto("http://localhost:" + os.getenv("PORT", "3000"))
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
        window.peer = new WebSocket('ws://' + location.host)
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
    page.evaluate("window.approach=true")
    page.wait_for_function("matchState.ps[0].z <= 4.3")
    page.keyboard.press("f")
    page.wait_for_selector(".storage")
    assert page.locator(".rarity").inner_text() == "Legendary Chest"
    assert page.locator(".storage .slot").count() == 42
    assert page.evaluate("!document.pointerLockElement && bag.inv.every(i=>!i)")
    initial = page.evaluate("bag.chest")
    page.keyboard.press("f")
    page.wait_for_function("!bag.chest")
    page.keyboard.press("f")
    page.wait_for_selector(".storage")
    assert page.evaluate("bag.chest") == initial
    chest_slot = page.locator('[data-a="slot40"]')
    chest_slot.hover()
    page.wait_for_function("document.querySelector('#tip').innerText.includes('×')")
    chest_slot.click()
    page.wait_for_selector("#carried")
    page.click('[data-a="slot9"]')
    page.wait_for_function("bag.inv[9] && !bag.chest[0]")
    assert page.evaluate("bag.inv[9]") == initial[0]
    page.locator('[data-a="slot9"]').click(modifiers=["Shift"])
    page.wait_for_function("!bag.inv[9] && bag.chest[0]")
    for shortcut in ("e", "Escape", "release-only"):
        chest_slot.focus()
        if shortcut == "release-only":
            chest_slot.dispatch_event("keyup", {"key": "Escape"})
        else:
            page.keyboard.press(shortcut)
        page.wait_for_function("!bag.chest && !document.querySelector('#ui section')")
        page.wait_for_selector("#cross")
        if shortcut == "Escape":
            # A delayed browser unlock must not turn the same Esc into Pause.
            page.evaluate("document.exitPointerLock()")
            page.wait_for_function("!document.pointerLockElement")
            page.evaluate("document.dispatchEvent(new Event('pointerlockchange'))")
            assert page.locator("#ui section").count() == 0
            page.wait_for_selector("#cross")
            page.keyboard.press("Escape")
            page.wait_for_selector('[data-a="defaults"]')
            page.click('[data-a="back"]')
        if shortcut != "release-only":
            page.keyboard.press("f")
            page.wait_for_selector(".storage")
    press(2)
    page.wait_for_selector(".storage")
    assert page.evaluate("bag.chest") == initial
    assert page.evaluate("document.activeElement.dataset.a") == "slot40"
    press(4)
    page.wait_for_function("bag.inv[0] && !bag.chest[0]")
    press(2)
    page.wait_for_function("!bag.chest")
    page.evaluate("peer.close()")
    page.wait_for_selector("[data-a=again]")
    assert "Scout wins!" in page.locator("body").inner_text()
    assert not errors, errors
    browser.close()
    print("Browser input, lobby, game, inventory, map and results passed")
