"""Gera capturas da demo com Playwright headless em media/ (para o video e o README).

Uso: python scripts/capturas.py [url_base]
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/"
OUT = Path(__file__).resolve().parent.parent / "media"
OUT.mkdir(exist_ok=True)
erros = []

with sync_playwright() as p:
    nav = p.chromium.launch()
    pg = nav.new_page(viewport={"width": 1600, "height": 900}, device_scale_factor=1)
    pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and erros.append(m.text))
    pg.goto(BASE, wait_until="networkidle")
    pg.wait_for_timeout(800)
    pg.screenshot(path=str(OUT / "01-inicio.png"))
    pg.click("button.principal")
    pg.wait_for_timeout(4500)
    pg.screenshot(path=str(OUT / "02-dinheiro-se-espalhando.png"))
    pg.wait_for_function("window.rastro.estado().fase === 'vivo'", timeout=20000)
    pg.wait_for_timeout(1200)
    pg.click("#btn-pausa")
    pg.screenshot(path=str(OUT / "03-caso-montado.png"))
    pg.locator("#palco").screenshot(path=str(OUT / "03b-grafo-e-fila.png"))
    pg.evaluate("window.rastro.abrirCaso('FC-L1')")
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / "04-analise-med-ia.png"))
    pg.click("#ac-sim")
    for cid in ["FC-2A", "FC-5A"]:
        pg.evaluate(f"window.rastro.abrirCaso('{cid}')")
        pg.wait_for_timeout(300)
        pg.click("#ac-sim")
    pg.evaluate("window.rastro.abrirCaso('PJ03')")
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / "05-loja-boa-fe.png"))
    pg.click("#ac-sim")
    pg.click("#btn-pausa")
    pg.click("#btn-vel"); pg.click("#btn-vel")  # 4x
    pg.wait_for_timeout(4000)
    pg.screenshot(path=str(OUT / "06-contador-caindo.png"))
    pg.locator("#palco").screenshot(path=str(OUT / "06b-grafo-com-bloqueios.png"))
    pg.wait_for_function("window.rastro.estado().fase === 'fim'", timeout=60000)
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / "07-resultado.png"), full_page=False)
    pg.locator("#fim").screenshot(path=str(OUT / "07b-resultado-comparacao.png"))
    pg.locator("#caixa-preta").scroll_into_view_if_needed()
    pg.locator("#caixa-preta").screenshot(path=str(OUT / "08-por-que-nao-e-caixa-preta.png"))
    est = pg.evaluate("({rec: window.rastro.estado().recuperado, perd: window.rastro.estado().perdido})")
    print("estado final", est)
    # chegada pela Isca
    pg2 = nav.new_page(viewport={"width": 1600, "height": 900})
    pg2.on("pageerror", lambda e: erros.append(str(e)))
    pg2.goto(BASE + "?cenario=falsa-central", wait_until="networkidle")
    pg2.wait_for_timeout(2500)
    pg2.screenshot(path=str(OUT / "09-vindo-da-isca.png"))
    nav.close()

print("erros:", erros)
print("capturas:", sorted(x.name for x in OUT.glob("*.png")))
