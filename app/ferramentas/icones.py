"""Desenha todos os ícones a partir da marca. Rodar: python3 ferramentas/icones.py"""
import pathlib
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).resolve().parent.parent
def marca(a, b, v, k=1.0):
    return f'<g transform="translate(50 50) scale({k}) translate(-50 -50)"><circle cx="63" cy="50" r="31" fill="{b}"/><circle cx="37" cy="50" r="31" fill="{a}"/><path d="M23 51 L34 62 L55 38" stroke="{v}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>'
G, M, B = "#0C7550", "#F2B53A", "#FFFFFF"
mono = '<mask id="m"><rect width="100" height="100" fill="#fff"/><path d="M23 51 L34 62 L55 38" stroke="#000" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/></mask><g transform="translate(50 50) scale({k}) translate(-50 -50)"><g mask="url(#m)"><circle cx="37" cy="50" r="31" fill="{c}"/><path d="M52 21 A31 31 0 1 1 52 79 A34 34 0 0 0 71 50 A34 34 0 0 0 52 21 Z" fill="{c}" opacity="{o}"/></g></g>'
ARQ = {
  "assets/icon.png": (1024, "#EFF4F1", marca(G, M, B, .8)), "assets/android-icon-foreground.png": (1024, None, marca(G, M, B, .58)),
  "assets/android-icon-monochrome.png": (1024, None, mono.format(k=.58, c="#fff", o=.75)), "assets/notification-icon.png": (96, None, mono.format(k=1, c="#fff", o=.8)),
  "assets/splash-icon.png": (768, None, marca(G, M, B)), "assets/splash-icon-dark.png": (768, None, marca("#62D2A2", M, "#12211A")), "assets/favicon.png": (64, None, marca(G, M, B)),
  "public/icone-192.png": (192, "#EFF4F1", marca(G, M, B, .8)), "public/icone-512.png": (512, "#EFF4F1", marca(G, M, B, .8)), "public/icone-mascara.png": (512, "#EFF4F1", marca(G, M, B, .6)), "public/aviso.png": (96, None, mono.format(k=1, c="#fff", o=.8)),
}
with sync_playwright() as p:
    n = p.chromium.launch()
    for f, (s, fundo, m) in ARQ.items():
        g = n.new_page(viewport={"width": s, "height": s})
        g.set_content(f'<body style="margin:0"><svg width="{s}" height="{s}" viewBox="0 0 100 100" style="display:block">{f"<rect width=100 height=100 fill={fundo!r}/>" if fundo else ""}{m}</svg>')
        g.screenshot(path=str(R / f), omit_background=True); g.close()
