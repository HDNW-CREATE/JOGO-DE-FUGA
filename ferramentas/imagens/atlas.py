"""Junta os sprites em atlas de no máximo 2048 x 2048 e grava a posição de cada um em JSON.

Uso: python atlas.py pasta-carros pasta-mundo pasta-saida
Cada sprite guarda: posição no atlas, pixels por metro e ponto de contato com o chão.
"""
import glob
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

CARROS, MUNDO, SAI = sys.argv[1:4]
os.makedirs(SAI, exist_ok=True)
MAXIMO, FOLGA = 2048, 3
METAS = {}
for f in glob.glob(f"{CARROS}/meta_*.json") + glob.glob(f"{MUNDO}/meta_*.json"):
    d = json.load(open(f))
    car = re.match(r"meta_(cupe|viatura)_", os.path.basename(f))
    for k, v in d.items():
        METAS[(car.group(1) + "_" if car else "") + k] = v
INDICE = {"atlas": [], "sprites": {}}


def abrir(p):
    a = np.asarray(Image.open(p).convert("RGBA")).astype(np.float32) / 255
    a = a.copy()
    a[..., :3] *= a[..., 3:]
    return a


def reduzir(a, f):
    if f == 1:
        return a
    h, w = max(1, round(a.shape[0] * f)), max(1, round(a.shape[1] * f))
    return np.stack([np.asarray(Image.fromarray(a[..., k], "F").resize((w, h), Image.LANCZOS)) for k in range(a.shape[2])], -1)


def caixa(alfa, lim=.012):
    ys, xs = np.nonzero(alfa > lim)
    if len(ys) == 0:
        return 0, 0, 1, 1
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def item(nome, arq, meta, ppm, aux=None, soma=False):
    """soma=True: camada de luz (preto = nada), guardada sem alfa."""
    a = abrir(arq)
    esc = a.shape[1] / meta["w"]          # camadas de luz foram feitas com metade do tamanho
    f = ppm / (meta["ppm"] * esc)
    a = reduzir(a, f)
    ax, ay = meta["ax"] * ppm / meta["ppm"], meta["ay"] * ppm / meta["ppm"]
    if "_roda" in nome:  # borracha é quase preta: clareia para o giro do pneu aparecer
        a[..., :3] = np.minimum(a[..., :3] * 3.4 + a[..., 3:] * .02, a[..., 3:])
    if soma:
        m = a[..., :3].max(-1)
        x0, y0, x1, y1 = caixa(m, .02)
    else:
        x0, y0, x1, y1 = caixa(a[..., 3])
    it = {"nome": nome, "im": a[y0:y1, x0:x1], "ppm": ppm, "ax": ax - x0, "ay": ay - y0, "pontos": meta.get("pontos"), "soma": soma}
    if aux:
        b = abrir(aux)
        al = b[..., 3:]
        b[..., :3] = b[..., :3] / np.maximum(al, 1e-3)
        b[..., :3] = np.where(al > .3, b[..., :3], [.5, .6, 0])
        it["aux"] = np.clip(reduzir(b[..., :3], ppm / meta["ppm"])[y0:y1, x0:x1], 0, 1)
    return it


def empacotar(itens, larg, alt):
    """Prateleiras com linha do horizonte (skyline). Devolve None se não couber."""
    ceu = [(0, 0, larg)]
    pos = {}
    for it in sorted(itens, key=lambda i: (-i["im"].shape[0], -i["im"].shape[1])):
        h, w = it["im"].shape[0] + FOLGA * 2, it["im"].shape[1] + FOLGA * 2
        melhor = None
        for i, (x, y, _) in enumerate(ceu):
            if x + w > larg:
                break
            yy, resta, j = y, w, i
            while resta > 0:
                yy = max(yy, ceu[j][1])
                resta -= ceu[j][2]
                j += 1
            if yy + h <= alt and (melhor is None or yy + h < melhor[0]):
                melhor = (yy + h, x, yy)
        if not melhor:
            return None
        _, x, y = melhor
        pos[it["nome"]] = (x + FOLGA, y + FOLGA)
        novo = []
        for (sx, sy, sw) in ceu:
            if sx + sw <= x or sx >= x + w:
                novo.append((sx, sy, sw))
                continue
            if sx < x:
                novo.append((sx, sy, x - sx))
            if sx + sw > x + w:
                novo.append((x + w, sy, sx + sw - x - w))
        novo.append((x, y + h, w))
        novo.sort()
        ceu = []
        for s in novo:
            if ceu and ceu[-1][1] == s[1] and ceu[-1][0] + ceu[-1][2] == s[0]:
                ceu[-1] = (ceu[-1][0], s[1], ceu[-1][2] + s[2])
            else:
                ceu.append(s)
    return pos


def sangrar(im, vezes=6):
    """Espalha a cor para fora da borda transparente: evita contorno escuro no zoom."""
    cor, a = im[..., :3].copy(), im[..., 3].copy()
    cheio = a > .02
    cor = np.where(cheio[..., None], cor / np.maximum(a[..., None], 1e-3), 0)
    for _ in range(vezes):
        s, n = np.zeros_like(cor), np.zeros(a.shape, np.float32)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            m = np.roll(cheio, (dy, dx), (0, 1))
            s += np.roll(cor, (dy, dx), (0, 1)) * m[..., None]
            n += m
        novo = ~cheio & (n > 0)
        cor[novo] = (s / np.maximum(n, 1)[..., None])[novo]
        cheio = cheio | novo
    return np.clip(np.dstack([cor, a]), 0, 1)


def gravar(nome, itens, q=84, grupo="base"):
    for larg, alt in ((512, 512), (1024, 512), (1024, 1024), (2048, 1024), (2048, 2048)):
        area = sum((i["im"].shape[0] + 6) * (i["im"].shape[1] + 6) for i in itens)
        if area > larg * alt * .97:
            continue
        pos = empacotar(itens, larg, alt)
        if pos:
            break
    else:
        raise SystemExit(f"atlas {nome}: não coube ({area / 1e6:.2f} MP)")
    tem_aux = any("aux" in i for i in itens)
    im = np.zeros((alt, larg, 4), np.float32)
    aux = np.zeros((alt, larg, 3), np.float32) + np.array([.5, .6, 0], np.float32)
    n = len(INDICE["atlas"])
    for it in itens:
        x, y = pos[it["nome"]]
        h, w = it["im"].shape[:2]
        p = it["im"].copy()
        if it["soma"]:
            p[..., 3] = 0  # com cor pré-multiplicada, alfa 0 = soma de luz
            im[y:y + h, x:x + w] = p
        else:
            im[y:y + h, x:x + w] = p
        if "aux" in it:
            aux[y:y + h, x:x + w] = it["aux"]
        INDICE["sprites"][it["nome"]] = {"a": n, "r": [int(x), int(y), int(w), int(h)], "p": round(it["ppm"], 2), "o": [round(float(it["ax"]), 1), round(float(it["ay"]), 1)],
                                         **({"l": it["pontos"]} if it.get("pontos") else {})}
    # a cor vai "aberta" (não multiplicada); a luz somada precisa de canal próprio, por isso alfa mínimo marca soma
    soma = np.zeros((alt, larg), bool)
    for it in itens:
        if it["soma"]:
            x, y = pos[it["nome"]]
            h, w = it["im"].shape[:2]
            soma[y:y + h, x:x + w] = True
    sai = sangrar(im)
    lum = im[..., :3].max(-1)
    sai[soma, :3] = (im[..., :3] / np.maximum(lum, 1e-3)[..., None])[soma]
    sai[soma, 3] = lum[soma]
    sai = np.clip(sai, 0, 1)
    Image.fromarray((sai * 255 + .5).astype(np.uint8), "RGBA").save(f"{SAI}/{nome}.webp", quality=q, alpha_quality=90, method=4, exact=True)
    if tem_aux:
        Image.fromarray((np.clip(aux, 0, 1) * 255 + .5).astype(np.uint8), "RGB").resize((larg // 2, alt // 2), Image.BILINEAR).save(f"{SAI}/{nome}-aux.webp", quality=88, method=4)
    INDICE["atlas"].append({"nome": nome, "w": larg, "h": alt, "aux": tem_aux, "grupo": grupo})
    return f"{nome}: {len(itens)} sprites em {larg}x{alt}, {os.path.getsize(f'{SAI}/{nome}.webp') // 1024} KB"


def carro(c):
    corpo, resto, grande, vistas = [], [], [], []
    A = []
    P = f"{CARROS}/{c}_"
    for i in range(7):
        m = METAS[f"{c}_tras_{i}"]
        for d in range(3):
            A.append((corpo, (f"{c}_d{d}_{i}", f"{P}tras_d{d}_{i}.png", m, 176, f"{P}tras_aux_{i}.png")))
        for f in range(3):
            A.append((resto, (f"{c}_roda{f}_{i}", f"{P}tras_roda{f}_{i}.png", m, 176)))
        A.append((grande, (f"{c}_g_{i}", f"{P}tras_d0_{i}.png", m, 384, f"{P}tras_aux_{i}.png")))
        A.append((resto, (f"{c}_freio_{i}", f"{P}tras_freio_{i}.png", m, 96, None, True)))
        if c == "viatura":
            for q in ("verm", "azul"):
                A.append((resto, (f"{c}_{q}_{i}", f"{P}tras_{q}_{i}.png", m, 96, None, True)))
        m = METAS[f"{c}_longe_{i}"]
        A.append((vistas, (f"{c}_longe_{i}", f"{P}longe_{i}.png", m, 100, f"{P}longe_aux_{i}.png")))
    for i in range(3):
        m = METAS[f"{c}_frente_{i}"]
        A.append((vistas, (f"{c}_frente_{i}", f"{P}frente_{i}.png", m, 110, f"{P}frente_aux_{i}.png")))
        A.append((resto, (f"{c}_ffarol_{i}", f"{P}frente_farol_{i}.png", m, 60, None, True)))
        if c == "viatura":
            for q in ("verm", "azul"):
                A.append((resto, (f"{c}_f{q}_{i}", f"{P}frente_{q}_{i}.png", m, 60, None, True)))
    for i in range(8):
        m = METAS[f"{c}_giro_{i}"]
        for d in (0, 2):
            A.append((vistas, (f"{c}_giro{d}_{i}", f"{P}giro_d{d}_{i}.png", m, 104, f"{P}giro_aux_{i}.png")))
    with ThreadPoolExecutor(4) as ex:
        for lista, it in zip([a[0] for a in A], ex.map(lambda a: item(*a[1]), A)):
            lista.append(it)
    print(gravar(f"{c}-corpo", corpo, 86, c))
    print(gravar(f"{c}-extra", resto, 84, c))
    print(gravar(f"{c}-vistas", vistas, 84, c))
    print(gravar(f"{c}-grande1", grande[:4], 84, "grande"))
    print(gravar(f"{c}-grande2", grande[4:], 84, "grande"))


def mundo():
    def juntar(pref, ppms, aux=False):
        nomes = sorted(k for k in METAS if k.startswith(pref))
        out = []
        for k in nomes:
            m = METAS[k]
            a = None
            if aux:
                r = re.match(r"t_(\w+)_(\d)$", k)
                a = f"{MUNDO}/t_{r.group(1)}_aux_{r.group(2)}.png" if r else None
            out.append((k, f"{MUNDO}/{k}.png", m, min(m["ppm"], ppms(k)), a))
        with ThreadPoolExecutor(4) as ex:
            return list(ex.map(lambda a: item(*a), out))
    t = juntar("t_", lambda k: 118 if re.search("hatch|seda|suv|picape", k) else 104 if re.search("furgao|micro", k) else 88 if re.search("onibus|bau|carga", k) else 140, True)
    print(gravar("transito", t, 84))
    o = juntar("o_", lambda k: {"o_portico": 40, "o_posto": 36, "o_torre": 22}.get(k, 999))
    print(gravar("objetos", o, 84))
    n = juntar("n_", lambda k: 999)
    print(gravar("natureza", n, 80))


if __name__ == "__main__":
    carro("cupe")
    carro("viatura")
    mundo()
    json.dump(INDICE, open(f"{SAI}/sprites.json", "w"), separators=(",", ":"))
    print("total KB:", sum(os.path.getsize(f) for f in glob.glob(f"{SAI}/*")) // 1024)
