"""Recorta o fundo cinza das duas imagens originais, sem halo, e cria as cores extras.

Uso: python recortar.py arte-original pasta-de-saida
O cinza vira transparência ("cor para alfa"): sombra e brilho da sirene continuam macios.
"""
import json
import os
import sys
import unicodedata
import numpy as np
from PIL import Image
from scipy import ndimage as nd

CORES = json.load(open(os.path.join(os.path.dirname(__file__), "../../configuracao.json")))["coresDoCarro"]


def cor_para_alfa(c, b):
    """Menor alfa que explica a cor `c` sobre o fundo `b`."""
    a = np.where(c > b, (c - b) / np.maximum(1 - b, 1e-4), (b - c) / np.maximum(b, 1e-4)).max(-1)
    a = np.clip(a, 0, 1)
    f = (c - (1 - a[..., None]) * b) / np.maximum(a[..., None], 1e-3)
    return a, np.clip(f, 0, 1)


def recortar(caminho, vaos=True, teto=.845):
    c = np.asarray(Image.open(caminho).convert("RGB")).astype(np.float32) / 255
    h, w, _ = c.shape
    lum = c.mean(-1)
    croma = c.max(-1) - c.min(-1)
    # fundo: neutro, claro, ligado à borda; o brilho da sirene também conta como fora do carro
    baixo = np.arange(h)[:, None] > h * .62
    neutro = (croma < .045) & (lum > np.where(baixo, .235, .36)) & (lum < teto)
    brilho = (lum > .40) & (croma < .42) & (np.arange(h)[:, None] < h * .2) & (c.min(-1) > .28) & (lum < teto + .02) & ~((croma < .05) & (lum > teto))
    marca, n = nd.label(nd.binary_opening(neutro | brilho, iterations=1) | (neutro & (lum > .7)))
    borda = np.unique(np.concatenate([marca[0], marca[-1], marca[:, 0], marca[:, -1]]))
    fora = np.isin(marca, borda[borda > 0])
    # sombra escura e lisa embaixo do carro, ligada ao fundo
    grad = nd.gaussian_gradient_magnitude(lum, 1.2)
    liso = (croma < .05) & baixo & (grad < .011) & (lum > .125)
    m4, _ = nd.label(liso | (fora & baixo))
    lig = np.unique(m4[fora & baixo])
    novo = np.isin(m4, lig[lig > 0]) & ~fora
    fora |= nd.binary_opening(novo, iterations=2)
    fora |= nd.binary_closing(fora & baixo, iterations=3) & (croma < .05) & baixo & (lum > .125)
    # vãos fechados (entre o aerofólio e a carroceria): mesma cor do fundo e lisos
    ref = np.median(c[:40].reshape(-1, 3), 0)
    igual = (np.abs(c - ref).max(-1) < .035)
    m2, n2 = nd.label(igual & ~fora & vaos)
    tam = nd.sum(igual, m2, np.arange(1, n2 + 1))
    for i in np.nonzero(tam > 260)[0]:
        fora |= m2 == i + 1
    # fundo estimado: cor do cinza espalhada por trás do carro
    claro = fora & (np.abs(c - ref).max(-1) < .03)
    peso = nd.gaussian_filter(claro.astype(np.float32), 60) + 1e-4
    b = np.stack([nd.gaussian_filter(np.where(claro, c[..., k], 0), 60) / peso for k in range(3)], -1)
    b = np.where(peso[..., None] < .01, ref, b)
    alfa = np.ones((h, w), np.float32)
    cor = c.copy()
    a, f = cor_para_alfa(c, b)
    a = np.clip((a - .045) / .955, 0, 1)
    alfa[fora] = a[fora]
    cor[fora] = f[fora]
    # sombra: preto puro com alfa
    somb = fora & (croma < .05)
    cor[somb] = 0
    # borda: mistura entre a cor de dentro e o cinza
    dentro = nd.binary_erosion(~fora, iterations=3)
    faixa = ~dentro & nd.binary_dilation(~fora, iterations=1)
    _, (iy, ix) = nd.distance_transform_edt(~dentro, return_indices=True)
    F = c[iy, ix]
    d = F - b
    t = ((c - b) * d).sum(-1) / np.maximum((d * d).sum(-1), 1e-4)
    t = np.where(np.sqrt((d * d).sum(-1)) < .12, 1.0, np.clip(t, 0, 1))
    na = np.where(fora, np.maximum(alfa * 0, t * .999), t)
    usa = faixa & (t > .02)
    alfa = np.where(usa, np.maximum(na, np.where(fora, alfa, 0)), np.where(faixa & ~fora, t, alfa))
    cor = np.where(usa[..., None], F, cor)
    # fio claro que sobra do cinza na borda: encolhe meio pixel e escurece
    alfa = np.where(faixa, np.clip((alfa - .22) / .78, 0, 1), alfa)
    # tira cisco solto longe do carro
    m3, n3 = nd.label(alfa > .02)
    if n3 > 1:
        t3 = nd.sum(np.ones_like(alfa), m3, np.arange(1, n3 + 1))
        alfa = np.where(m3 == np.argmax(t3) + 1, alfa, 0)
    return np.dstack([cor, alfa])


def recolorir(im, hexa):
    """Troca só a pintura laranja, mantendo sombra, brilho e as faixas pretas."""
    alvo = np.array([int(hexa[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    c = im[..., :3]
    mx, mn = c.max(-1), c.min(-1)
    s = (mx - mn) / np.maximum(mx, 1e-3)
    g = (c[..., 1] - mn) / np.maximum(mx - mn, 1e-3)  # 0 = vermelho puro, 1 = amarelo
    m = np.clip((s - .45) / .25, 0, 1) * np.clip((g - .035) / .05, 0, 1) * (c[..., 0] >= mx - 1e-3) * np.clip((mx - .12) / .15, 0, 1)
    h, w = m.shape
    cx = (slice(int(h * .53), int(h * .74)), slice(int(w * .505), int(w * .565)))
    m[cx] *= np.clip((g[cx] - .16) / .06, 0, 1)  # pinça de freio continua vermelha
    claro = np.clip(mx / .97, 0, 1.05)
    brilho = np.clip((mn - .10) * 1.6, 0, 1)[..., None]
    novo = alvo * claro[..., None] ** 1.15
    novo = novo + (1 - novo) * brilho * .75
    out = im.copy()
    out[..., :3] = c * (1 - m[..., None]) + novo * m[..., None]
    return out


def salvar(im, caminho, larg):
    a = np.clip(im, 0, 1)
    ys, xs = np.nonzero(a[..., 3] > .03)
    a = a[max(0, ys.min() - 6):ys.max() + 7, max(0, xs.min() - 6):xs.max() + 7]
    p = a.copy()
    p[..., :3] *= p[..., 3:]
    alt = round(larg * a.shape[0] / a.shape[1])
    ch = [np.asarray(Image.fromarray(p[..., k].astype(np.float32), "F").resize((larg, alt), Image.LANCZOS)) for k in range(4)]
    q = np.clip(np.stack(ch, -1), 0, 1)
    q[..., :3] = np.clip(q[..., :3] / np.maximum(q[..., 3:], 1e-3), 0, 1)
    Image.fromarray((q * 255 + .5).astype(np.uint8), "RGBA").save(caminho, quality=86, alpha_quality=92, method=6)


if __name__ == "__main__":
    ent, sai = sys.argv[1], sys.argv[2]
    os.makedirs(sai, exist_ok=True)
    cupe = recortar(f"{ent}/carro-laranja.webp")
    for nome, hexa in CORES.items():
        nome = unicodedata.normalize("NFD", nome).encode("ascii", "ignore").decode()
        salvar(cupe if nome == "laranja" else recolorir(cupe, hexa), f"{sai}/cupe-{nome}.webp", 1200)
    salvar(recortar(f"{ent}/viatura.webp", False, .825), f"{sai}/viatura.webp", 1200)
    print("recortes prontos")
