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
        window.axes=[0,0,0,0];window.pressed = -1
        navigator.getGamepads = () => [{
            axes: window.axes,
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
                    Object.assign(msg, {yaw:-.029, pitch:-.29, sneak:true,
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
    press(15)
    assert page.evaluate("document.activeElement.dataset.a") == "slot37"
    press(1)
    page.wait_for_selector("#cross")
    press(8)
    page.wait_for_selector("#map")
    press(1)
    page.evaluate("window.approach=true")
    page.wait_for_function("matchState.ps[0].z <= 4.3")
    press(2)
    page.wait_for_function("matchState.drops.length>=3 && matchState.drops.every(d=>d.y<14.5)")
    assert page.locator(".bag").count() == 0
    assert page.evaluate("bag.inv.every(i=>!i)")
    page.evaluate("window.approach=false")
    page.mouse.click(450,310)
    page.wait_for_function("document.pointerLockElement && !matchState.ps[0].sneak")
    # Aim the camera at the frontmost stack. Only the controller collects it.
    page.evaluate("""() => {
        const p=matchState.ps[0], t=matchState.drops.reduce((a,b)=>a.z>b.z?a:b)
        const yaw=Math.atan2(p.x-t.x,p.z-t.z)
        const pitch=Math.atan2(t.y-p.y-1.6,Math.hypot(t.x-p.x,t.z-p.z))
        dispatchEvent(new MouseEvent("mousemove",{movementX:Math.round(-yaw/.002),movementY:Math.round(-pitch/.002)}))
    }""")
    page.wait_for_function("document.body.innerText.includes('Take ')")
    press(2)
    page.wait_for_function("bag.inv[0]")
    press(3)
    page.wait_for_selector("#recipe")
    assert page.evaluate("document.activeElement.dataset.a")=="slot36"
    before = page.evaluate("matchState.ps[0].x")
    page.evaluate("axes[0]=1")
    page.wait_for_function("document.activeElement.dataset.a==='slot37'")
    page.evaluate("axes[0]=0")
    assert page.evaluate("matchState.ps[0].x")==before
    press(14)
    press(12)
    press(12)
    press(12)
    assert page.evaluate("document.activeElement.dataset.a")=="slot0"
    press(0)
    press(15)
    press(0)
    page.wait_for_function("bag.inv[1] && !bag.inv[0]")
    press(11)
    page.wait_for_function("!bag.inv[1]")
    page.keyboard.press("Escape")
    page.wait_for_selector("#cross")
    page.evaluate("document.exitPointerLock()")
    page.wait_for_function("!document.pointerLockElement")
    page.evaluate("document.dispatchEvent(new Event('pointerlockchange'))")
    assert page.locator("#ui section").count()==0
    page.evaluate("peer.close()")
    page.wait_for_selector("[data-a=again]")
    assert "Scout wins!" in page.locator("body").inner_text()
    assert not errors, errors
    browser.close()
    print("Browser input, lobby, game, inventory, map and results passed")
