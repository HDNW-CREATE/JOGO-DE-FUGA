"""Texturas que se repetem sem emenda e fundos panorâmicos prontos para o jogo.

Uso: python texturas.py pasta-fundos pasta-saida
  ruido.webp    R nuvem grande, G nuvem média, B grão fino, A manchas (células)
  asfalto.webp  RG relevo, B pedrisco, A trincas
  chao.webp     RG relevo da grama, B tufos claros, A pedrinhas da terra
  marcas.webp   desenho de lama, poça, óleo, buraco, areia, galhos, sujeira e marca de pneu
  fundo-*.webp  três camadas de cada trecho, cortadas em duas metades
"""
import json
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

FUNDOS, SAI = sys.argv[1:3]
os.makedirs(SAI, exist_ok=True)
RNG = np.random.default_rng(2026)


def norm(a):
    lo, hi = np.percentile(a, .3), np.percentile(a, 99.7)
    return np.clip((a - lo) / (hi - lo), 0, 1)


def espectro(n, beta, fmin=1, fmax=None, semente=0, ax=1.0):
    """Ruído feito no domínio da frequência: sempre se repete sem emenda."""
    r = np.random.default_rng(semente)
    fx, fy = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n)
    f = np.hypot(fx * ax, fy)
    amp = np.where(f >= fmin, np.maximum(f, .5) ** -beta, 0)
    if fmax:
        amp *= np.exp(-(f / fmax) ** 4)
    return norm(np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) * amp).real)


def celulas(n, qtd, semente, segundo=False):
    r = np.random.default_rng(semente)
    p = r.random((qtd, 2)) * n
    q = np.concatenate([p + [dx * n, dy * n] for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    from scipy.spatial import cKDTree
    y, x = np.mgrid[0:n, 0:n]
    d, i = cKDTree(q).query(np.stack([x.ravel(), y.ravel()], 1), k=2)
    id_ = (i[:, 0] % qtd).reshape(n, n)
    return d[:, 0].reshape(n, n), (d[:, 1] - d[:, 0]).reshape(n, n), id_


def borra(a, s):
    return nd.gaussian_filter(a, s, mode="wrap")


def relevo(h, forca):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * forca
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * forca
    k = 1 / np.sqrt(dx * dx + dy * dy + 1)
    return -dx * k * .5 + .5, -dy * k * .5 + .5


def gravar(nome, canais, q=88, sem_perda=False):
    a = (np.clip(np.stack(canais, -1), 0, 1) * 255 + .5).astype(np.uint8)
    im = Image.fromarray(a, "RGBA" if a.shape[-1] == 4 else "RGB")
    im.save(f"{SAI}/{nome}.webp", quality=q, alpha_quality=q, method=5, exact=True, lossless=sem_perda)
    print(nome, a.shape, os.path.getsize(f"{SAI}/{nome}.webp") // 1024, "KB")


def ruido():
    n = 512
    d, b, i = celulas(n, 90, 5)
    man = borra(RNG.random(90)[i], 3)
    gravar("ruido", [espectro(n, 1.9, 1, None, 1), espectro(n, 1.35, 3, None, 2), espectro(n, .35, 20, None, 3), norm(man * .6 + espectro(n, 1.6, 2, None, 4) * .5)], 90)


def asfalto():
    n = 1024
    # pedrisco: pedrinhas de tamanhos diferentes presas no piche
    h = np.zeros((n, n))
    for qtd, s, p in ((26000, 7, .8), (9000, 9, 1.0)):
        d, b, i = celulas(n, qtd, s)
        h = np.maximum(h, np.clip(b / b.max() * 3.2, 0, 1) ** .7 * p * np.random.default_rng(s).uniform(.35, 1, qtd)[i])
    h = borra(h, .7) + espectro(n, 1.0, 8, None, 6) * .28
    # trincas finas: bordas de células grandes, distorcidas e interrompidas
    y, x = np.mgrid[0:n, 0:n]
    dx, dy = (espectro(n, 1.8, 2, None, 11) - .5) * 90, (espectro(n, 1.8, 2, None, 12) - .5) * 90
    _, b, _ = celulas(n, 26, 14)
    b = nd.map_coordinates(b, [(y + dy) % n, (x + dx) % n], order=1, mode="wrap")
    tr = np.clip(1 - b / 2.4, 0, 1) * np.clip((espectro(n, 1.5, 2, None, 15) - .52) * 9, 0, 1)
    rx, ry = relevo(h - borra(tr, .8) * 1.4, 1.7)
    gravar("asfalto", [rx, ry, norm(h), 1 - tr], 86)


def chao():
    n = 512
    # grama: fios curtos em várias direções
    r = np.random.default_rng(3)
    base = np.zeros((n, n))
    for k in range(5):
        a = r.normal(size=(n, n))
        fx, fy = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))
        t = .5 + k * .52
        u, v = fx * np.cos(t) + fy * np.sin(t), -fx * np.sin(t) + fy * np.cos(t)
        base = np.maximum(base, norm(np.fft.ifft2(np.fft.fft2(a) * np.exp(-(u * 17) ** 2 - (v * 1.7) ** 2)).real))
    tuf = espectro(n, 1.2, 8, None, 21)
    g = norm(base * .7 + tuf * .7)
    ped = np.zeros((n, n))
    for qtd, s in ((420, 31), (110, 32)):
        d, b, i = celulas(n, qtd, s)
        tam = np.random.default_rng(s).uniform(.05, .55, qtd)[i] ** 2 * 2.2
        ped = np.maximum(ped, np.clip(1 - d / (n / np.sqrt(qtd) * tam + .1), 0, 1) ** .6)
    rx, ry = relevo(borra(g, .6) + borra(ped, .6) * .5, 3.4)
    gravar("chao", [rx, ry, g, norm(ped * .8 + espectro(n, .9, 10, None, 22) * .5)], 84)


# ------------------------------------------------------------- marcas no chão
def mancha(w, h, semente, aspera=.35, freq=3.2, enche=.80):
    """Contorno orgânico: 1 dentro, 0 fora, com borda macia."""
    n = 512
    r1, r2 = espectro(n, 1.7, 2, None, semente), espectro(n, 1.2, 5, None, semente + 50)
    y, x = np.mgrid[0:h, 0:w]
    u, v = (x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1
    ix, iy = (x / w * n * freq / 4).astype(int) % n, (y / h * n * freq / 4).astype(int) % n
    d = (np.abs(u) ** 2.4 + np.abs(v) ** 2.4) ** (1 / 2.4)
    d = d + (r1[iy, ix] - .5) * aspera + (r2[iy, ix] - .5) * aspera * .35
    return nd.gaussian_filter(np.clip((enche - d) / .07, 0, 1), .8), d


def rec(a, w, h):
    n = a.shape[0]
    y, x = np.mgrid[0:h, 0:w]
    return a[y % n, x % n]


def marcas():
    """Atlas 2048x1024. RGB = cor, A = cobertura. O tipo (água, óleo...) vai no vértice."""
    A = np.zeros((1024, 2048, 4), np.float32)
    A[..., :3] = .2
    pos = {}

    def por(nome, x, y, cor, alfa):
        h, w = alfa.shape
        A[y:y + h, x:x + w, :3] = np.clip(cor, 0, 1)
        A[y:y + h, x:x + w, 3] = np.clip(alfa, 0, 1)
        pos[nome] = [x, y, w, h]

    n1, n2, n3 = espectro(1024, 1.5, 3, None, 101), espectro(1024, 1.1, 8, None, 102), espectro(1024, .6, 30, None, 103)
    c3 = lambda *c: np.array(c, np.float32)
    w, h = 380, 500
    m, d = mancha(w, h, 201, .5)
    sulco = rec(espectro(1024, 1.3, 6, None, 104, .22), w, h)
    t = rec(n1, w, h) * .5 + sulco * .6
    por("lama", 4, 4, c3(.20, .115, .06) * (.55 + t[..., None] * .95), m * np.clip(1.2 - d * .35, 0, 1))
    m, d = mancha(w, h, 233, .55)
    por("poca", 392, 4, np.ones((h, w, 3)) * c3(.09, .10, .11), m)
    m, d = mancha(w, 300, 262, .55, 3)
    por("oleo", 780, 4, np.ones((300, w, 3)) * c3(.02, .018, .022), m)
    # buraco: borda quebrada, fundo de brita
    w2, h2 = 300, 280
    m, d = mancha(w2, h2, 303, .45, 3, .78)
    fundo = np.clip((.62 - d) / .10, 0, 1)
    b = rec(norm(celulas(512, 900, 77)[1]), w2, h2)
    cor = c3(.075, .066, .058) * (.6 + b[..., None] * 1.1) * (1 - fundo[..., None] * .45) + (1 - fundo[..., None]) * c3(.05, .048, .046)
    luz = np.clip((np.roll(d, 5, 0) - d) * 6, 0, 1)
    por("buraco", 780, 310, cor + luz[..., None] * .16 * (1 - fundo[..., None]), m)
    w3, h3 = 400, 620
    m, d = mancha(w3, h3, 351, .75, 3.4, .74)
    pont = rec(n3, w3, h3)
    cob = np.clip(m * 1.1 - d * .42 + (rec(n1, w3, h3) - .5) * .9 + (pont - .5) * .5, 0, 1)
    ond = np.sin(np.mgrid[0:h3, 0:w3][0] * .16 + rec(n1, w3, h3) * 9) * .5 + .5
    por("areia", 1168, 4, c3(.60, .43, .25) * (.72 + rec(n2, w3, h3)[..., None] * .35 + ond[..., None] * .08), cob)
    # folhas e gravetos espalhados
    w4, h4 = 460, 620
    F = np.zeros((h4, w4, 4), np.float32)
    r = np.random.default_rng(9)
    for k in range(1500):
        cx, cy = r.normal(.5, .21) * w4, r.normal(.5, .21) * h4
        a, c, l = r.uniform(0, 6.28), r.uniform(4, 10), r.uniform(1.6, 3.4)
        cor = np.array([(.16, .20, .05), (.30, .22, .07), (.22, .12, .05), (.40, .30, .08)][int(r.integers(0, 4))]) * r.uniform(.6, 1.1)
        if k % 28 == 0:
            c, l, cor = r.uniform(26, 80), 1.7, np.array((.13, .085, .05))
        x0, x1, y0, y1 = int(max(0, cx - c)), int(min(w4, cx + c)), int(max(0, cy - c)), int(min(h4, cy + c))
        if x1 - x0 < 3 or y1 - y0 < 3:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        p, q = (xx - cx) * np.cos(a) + (yy - cy) * np.sin(a), -(xx - cx) * np.sin(a) + (yy - cy) * np.cos(a)
        al = np.clip(1.4 - np.hypot(p / c, q / l * (1 + np.abs(p / c) * .5)) * 1.4, 0, 1) ** .5
        z = F[y0:y1, x0:x1]
        z[..., :3] = z[..., :3] * (1 - al[..., None]) + cor * al[..., None]
        z[..., 3] = np.maximum(z[..., 3], al)
    por("galhos", 1576, 4, F[..., :3] / np.maximum(F[..., 3:], .05), F[..., 3])
    # marca de pneu e rachado escuro
    h5, w5 = 256, 64
    yy, xx = np.mgrid[0:h5, 0:w5]
    u = np.abs((xx + .5) / w5 * 2 - 1)
    banda = np.clip((.82 - u) / .14, 0, 1) * (.72 + .28 * (np.abs(np.sin(u * 9)) > .3))
    por("pneu", 4, 520, np.ones((h5, w5, 3)) * .016, banda * (.65 + rec(n2, w5, h5) * .5))
    # sombra macia redonda (contato)
    g = 160
    yy, xx = np.mgrid[0:g, 0:g]
    d = np.hypot(xx - g / 2 + .5, yy - g / 2 + .5) / (g / 2)
    s = np.clip(1 - d, 0, 1)
    por("sombra", 80, 520, np.zeros((g, g, 3)), s * s * (3 - 2 * s))
    # sombra retangular macia (debaixo de carros)
    q = np.maximum(np.abs(xx - g / 2 + .5), np.abs(yy - g / 2 + .5)) / (g / 2)
    s = np.clip((1 - q) / .42, 0, 1)
    por("sombraq", 250, 520, np.zeros((g, g, 3)), s * s * (3 - 2 * s))
    # brilho (halo) macio
    s = np.clip(1 - d, 0, 1) ** 2.6
    por("halo", 420, 520, np.ones((g, g, 3)), s)
    # fumaça: quatro formatos
    for k in range(4):
        f = 200
        y2, x2 = np.mgrid[0:f, 0:f]
        d2 = np.hypot(x2 - f / 2 + .5, y2 - f / 2 + .5) / (f / 2)
        nz = espectro(256, 1.75, 2, None, 400 + k)[:f, :f]
        dens = np.clip((1 - d2) * 1.75 - (1 - nz) * .62, 0, 1) ** 1.3
        lz = np.clip(.74 + (nz - np.roll(nz, (6, -6), (0, 1))) * 1.6, .4, 1)
        por(f"fumaca{k}", 4 + k * 206, 786, np.ones((f, f, 3)) * lz[..., None], nd.gaussian_filter(dens, 1.2))
    # gota, faísca, folha e caco para partículas
    e = 64
    y2, x2 = np.mgrid[0:e, 0:e]
    X, Y = (x2 + .5) / e * 2 - 1, (y2 + .5) / e * 2 - 1
    por("gota", 840, 700, np.ones((e, e, 3)), np.clip((1 - np.hypot(X * 1.6, Y)) * 2, 0, 1) ** .8)
    por("faisca", 910, 700, np.ones((e, e, 3)), np.clip(1 - np.hypot(X * 5, Y), 0, 1) ** 1.2)
    por("folha", 980, 700, np.ones((e, e, 3)) * (.75 + .25 * (np.abs(X) > .06))[..., None], np.clip((1 - np.hypot(X * (1.7 + np.abs(Y)), Y)) * 9, 0, 1))
    por("caco", 1050, 700, np.ones((e, e, 3)) * (.7 + .3 * (X + Y > 0))[..., None], ((np.abs(X * 1.2 + Y * .4) < .62) & (np.abs(Y - X * .3) < .66)).astype(np.float32))
    por("barro", 1120, 700, np.ones((e, e, 3)) * (.8 + .2 * rec(n2, e, e))[..., None], np.clip((.75 - np.hypot(X, Y) + (rec(n2, e, e) - .5) * .5) * 6, 0, 1))
    por("branco", 1190, 700, np.ones((16, 16, 3)), np.ones((16, 16)))
    gravar("marcas", [A[..., k] for k in range(4)], 88)
    return pos


def fundos():
    info = {}
    for t in ("cerrado", "serra", "mata", "cidade"):
        blocos, y = [], 0
        info[t] = []
        for c in ("longe", "meio", "perto"):
            a = np.asarray(Image.open(f"{FUNDOS}/f_{t}_{c}.png").convert("RGBA")).astype(np.float32) / 255
            topo = max(0, np.nonzero(a[..., 3].max(1) > .03)[0].min() - 3)
            a = a[topo:]
            h, w = a.shape[:2]
            a[-1] = a[-2]
            m = w // 2
            # duas metades, uma sobre a outra, com 2 px repetidos de cada lado para não aparecer emenda
            for k in range(2):
                ix = (np.arange(-2, m + 2) + k * m) % w
                parte = a[:, ix]
                parte = np.concatenate([parte[:1] * [1, 1, 1, 0], parte, parte[-1:]], 0)
                blocos.append(parte)
            info[t].append({"y": y, "h": h, "passo": h + 2})
            y += (h + 2) * 2
        im = np.zeros((y, m + 4, 4), np.float32)
        yy = 0
        for b in blocos:
            im[yy:yy + b.shape[0]] = b
            yy += b.shape[0]
        # espalha a cor nas bordas transparentes
        cheio = im[..., 3] > .05
        idx = nd.distance_transform_edt(~cheio, return_distances=False, return_indices=True)
        im[..., :3] = im[..., :3][idx[0], idx[1]]
        larg = 2048
        im8 = (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)
        Image.fromarray(im8, "RGBA").save(f"{SAI}/fundo-{t}.webp", quality=82, alpha_quality=88, method=5, exact=True)
        info[t] = {"w": m + 4, "h": y, "camadas": info[t]}
        print("fundo", t, im.shape, os.path.getsize(f"{SAI}/fundo-{t}.webp") // 1024, "KB")
    return info


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex:
        for f in [ex.submit(ruido), ex.submit(asfalto), ex.submit(chao)]:
            f.result()
    m = marcas()
    json.dump({"marcas": m, "fundos": fundos()}, open(f"{SAI}/texturas.json", "w"), separators=(",", ":"))
