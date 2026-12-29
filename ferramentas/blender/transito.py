"""Dez veículos de trânsito, sem marca, só para fotografar sprites.

Uso: python transito.py pasta [tipo,tipo] [amostras]
Cada veículo tem a origem no chão, no meio da traseira (Y cresce para a frente).
A pintura é cinza-clara: o jogo multiplica pela cor sorteada usando a máscara.
"""
import json
import os
import sys
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from base import *
from carros import mats_comuns
from bpy_extras.object_utils import world_to_camera_view

PINT = ["tinta"]


def M_():
    M = mats_comuns()
    M["tinta"] = material("tinta", (0.62, 0.62, 0.62), 0.32, verniz=0.9)
    M["seta"] = material("seta", (0.45, 0.13, 0.01), 0.2, verniz=0.8)
    M["re"] = material("re", (0.55, 0.55, 0.55), 0.2, verniz=0.8)
    M["placa"] = material("placa", (0.62, 0.63, 0.66), 0.5)
    M["branco"] = material("branco", (0.66, 0.66, 0.64), 0.45, verniz=0.3)
    M["prata"] = material("prata", (0.42, 0.43, 0.45), 0.35, 0.8)
    M["refletivo"] = material("refletivo", (0.75, 0.05, 0.03), 0.35)
    M["verde"] = material("verde_faixa", (0.02, 0.16, 0.12), 0.35, verniz=0.6)
    return M


def espelhar(f, *a, **k):
    for l in (-1, 1):
        f(l, *a, **k)


def rodas(M, l, ys, raio=.32, larg=.22, dupla=False):
    for y in ys:
        for s in (-1, 1):
            x = s * (l / 2 - larg / 2 - .03)
            cilindro("pneu", (x, y, raio), raio, larg, M["borracha"], "X", 40, .03)
            cilindro("aro", (x + s * (larg / 2 - .02), y, raio), raio * .62, .05, M["prata"], "X", 24, .01)
            if dupla:
                cilindro("pneu", (x - s * (larg + .04), y, raio), raio, larg, M["borracha"], "X", 40, .03)


def cabine(M, wb, wt, zb, zt, y0b, y0t, y1t, y1b, meio=(.45,), teto="tinta"):
    """Vidros em forma de tronco, teto pintado e colunas."""
    v = [(-wb, y0b, zb), (wb, y0b, zb), (wb, y1b, zb), (-wb, y1b, zb), (-wt, y0t, zt), (wt, y0t, zt), (wt, y1t, zt), (-wt, y1t, zt)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    chanfro(objeto("vidros", v, f, M["vidro"]), .07, 4)
    caixa("teto", (0, (y0t + y1t) / 2, zt - .005), (wt * 2 + .05, y1t - y0t + .10, .07), M[teto], .035)
    for s in (-1, 1):
        tubo("colT", [(s * (wb - .02), y0b + .02, zb), (s * (wt - .01), y0t + .01, zt - .01)], .055, M[teto])
        tubo("colD", [(s * (wb - .02), y1b - .02, zb), (s * (wt - .01), y1t - .01, zt - .01)], .04, M[teto])
        for m in meio:
            a = y0b + (y1b - y0b) * m
            b = y0t + (y1t - y0t) * m
            tubo("colM", [(s * wb, a, zb), (s * wt, b, zt - .01)], .035, M["preto"])


def corpo(M, l, c, zb, zt, cap=.0, tras_incl=.10, frente_incl=.35, porta=0.0):
    """Carroceria baixa: loft com quinas arredondadas."""
    w = l / 2
    def per(w, zb, zt, abaul=.02):
        h = zt - zb
        return [(0, zb), (w * .88, zb), (w * .97, zb + h * .14), (w, zb + h * .45), (w * .985, zb + h * .72), (w * .93, zt - .03), (w * .80, zt), (0, zt + abaul)]
    est = [
        (0.02, per(w * .86, zb + .10, zt - .10)), (0.0 + tras_incl * .3, per(w * .93, zb + .04, zt - .04)), (.28, per(w * .985, zb, zt)),
        (c * .30, per(w, zb, zt)), (c * .62, per(w, zb, zt + cap * .2)), (c * .80, per(w * .985, zb, zt - cap)),
        (c - .30, per(w * .95, zb + .02, zt - cap - .06)), (c - .04, per(w * .84, zb + .08, zt - cap - .16)),
    ]
    casco("corpo", est, [M["tinta"]], vincos={3: .5, 6: .45, 1: .7}, nivel=3)


def traseira(M, l, z_lamp, larg_l=.30, alt_l=.14, z_placa=.62, z_para=.42, vert=False, y=0.0, para="preto"):
    w = l / 2
    for s in (-1, 1):
        x = s * (w - larg_l / 2 - .055)
        caixa("lamp", (x, y + .01, z_lamp), (larg_l, .10, alt_l), M["lente"], .03)
        caixa("lampi", (x, y - .035, z_lamp + alt_l * .18), (larg_l * .8, .02, alt_l * .3), M["lanterna"], .008)
        if vert:
            caixa("seta", (x, y - .038, z_lamp - alt_l * .16), (larg_l * .8, .02, alt_l * .18), M["seta"], .006)
        else:
            caixa("seta", (x + s * larg_l * .26, y - .038, z_lamp - alt_l * .24), (larg_l * .36, .02, alt_l * .28), M["seta"], .006)
            caixa("re", (x - s * larg_l * .18, y - .038, z_lamp - alt_l * .24), (larg_l * .36, .02, alt_l * .28), M["re"], .006)
    caixa("parachoque", (0, y + .03, z_para), (l * .97, .20, .22), M[para], .05)
    caixa("placaf", (0, y - .03, z_placa), (.46, .02, .17), M["preto"], .01)
    caixa("placa", (0, y - .042, z_placa), (.41, .012, .13), M["placa"], .006)


def espelhos(M, l, y, z, t=.18, mat="tinta"):
    for s in (-1, 1):
        caixa("retro", (s * (l / 2 + .08), y, z), (.18, .10, t), M[mat], .035)


def hatch(M):
    corpo(M, 1.7, 3.9, .24, .93, .08)
    cabine(M, .76, .62, .90, 1.46, .16, .55, 2.05, 2.75, (.42, ))
    traseira(M, 1.7, .86, .22, .30, .60, .40, True)
    caixa("aerof", (0, .42, 1.47), (1.18, .28, .04), M["tinta"], .018)
    caixa("limpa", (0, .16, 1.02), (.40, .02, .02), M["preto"], .005, (0, .25, 0))
    espelhos(M, 1.7, 2.45, 1.02)
    cilindro("esc", (-.45, 0, .26), .035, .2, M["cinza"], "Y", 20)
    rodas(M, 1.7, (.68, 3.12), .31, .20)
    return {"freio": (.68, .86), "seta": (.68, .80)}


def seda(M):
    corpo(M, 1.75, 4.5, .24, .95, .06)
    cabine(M, .77, .61, .92, 1.44, .72, 1.32, 2.55, 3.25, (.30, .62))
    traseira(M, 1.75, .80, .40, .16, .66, .42)
    caixa("friso", (0, -.02, .74), (.7, .05, .03), M["cromo"], .01)
    espelhos(M, 1.75, 2.95, 1.02)
    for s in (-1, 1):
        cilindro("esc", (s * .5, 0, .27), .035, .2, M["cinza"], "Y", 20)
    rodas(M, 1.75, (.82, 3.55), .32, .21)
    return {"freio": (.63, .82), "seta": (.70, .76)}


def suv(M):
    corpo(M, 1.85, 4.5, .34, 1.08, .06)
    cabine(M, .83, .70, 1.05, 1.70, .14, .42, 2.60, 3.25, (.28, .6))
    traseira(M, 1.85, 1.02, .24, .36, .78, .50, True)
    for s in (-1, 1):
        tubo("rack", [(s * .62, .55, 1.80), (s * .62, 2.45, 1.80)], .022, M["prata"])
        caixa("rackp", (s * .62, .6, 1.765), (.05, .08, .06), M["prata"], .01)
        caixa("saia", (s * .90, 2.2, .40), (.07, 2.4, .16), M["preto"], .02)
    caixa("skid", (0, -.04, .40), (.9, .12, .12), M["prata"], .03)
    espelhos(M, 1.85, 2.95, 1.18, .2)
    rodas(M, 1.85, (.85, 3.6), .37, .24)
    return {"freio": (.75, 1.06), "seta": (.75, .97)}


def picape(M):
    corpo(M, 1.9, 5.2, .40, 1.06, -.02)
    # caçamba aberta
    caixa("vao", (0, 1.02, 1.05), (1.52, 1.75, .10), M["fundo"], .02)
    for s in (-1, 1):
        caixa("borda", (s * .84, 1.02, 1.08), (.13, 1.9, .07), M["preto"], .02)
    caixa("tampa", (0, .06, .90), (1.40, .06, .36), M["tinta"], .02)
    caixa("puxador", (0, .02, 1.0), (.26, .03, .07), M["preto"], .01)
    cabine(M, .82, .68, 1.04, 1.74, 2.0, 2.12, 3.35, 4.05, (.52,))
    tubo("santo", [(-.74, 1.85, 1.08), (-.62, 1.86, 1.72), (.62, 1.86, 1.72), (.74, 1.85, 1.08)], .035, M["preto_br"])
    traseira(M, 1.9, .92, .17, .36, .56, .50, True, para="cinza")
    espelhos(M, 1.9, 3.75, 1.22, .22, "preto")
    rodas(M, 1.9, (1.05, 4.2), .39, .25)
    return {"freio": (.81, .97), "seta": (.81, .87)}


def caixote(M, l, c, zb, zt, mat="tinta", bev=.10, y0=0.0, af=.97):
    ob = caixa("caixote", (0, y0 + c / 2, (zb + zt) / 2), (l, c, zt - zb), M[mat], bev, afunila=(af, .995))
    ob.modifiers["bev"].segments = 5
    return ob


def furgao(M):
    caixote(M, 2.0, 4.6, .36, 2.36, bev=.16, af=.93)
    corpo(M, 1.96, 5.4, .36, 1.20, .10)
    cabine(M, .92, .80, 1.15, 2.2, 3.6, 3.7, 4.15, 4.9, ())
    for s in (-1, 1):
        caixa("vtras", (s * .44, -.005, 1.72), (.70, .05, .56), M["vidro"], .06)
        for z in (.95, 1.45, 2.05):
            caixa("dobr", (s * .91, -.02, z), (.06, .06, .10), M["preto"], .01)
    caixa("junta", (0, -.012, 1.35), (.018, .03, 1.65), M["fundo"], .003)
    caixa("maca", (.10, -.03, 1.22), (.05, .05, .24), M["preto"], .01)
    traseira(M, 2.0, 1.12, .13, .56, .72, .44, True)
    caixa("vlat", (0, 3.0, 1.75), (2.0, .7, .5), M["vidro"], .06)
    espelhos(M, 2.0, 4.35, 1.45, .32, "preto")
    rodas(M, 2.0, (1.0, 4.4), .34, .23)
    return {"freio": (.88, 1.24), "seta": (.88, 1.03)}


def microonibus(M):
    caixote(M, 2.15, 7.2, .42, 2.75, "branco", .20, af=.93)
    caixa("faixa", (0, 3.62, 1.02), (2.18, 7.0, .42), M["tinta"], .06)
    caixa("jan", (0, 3.75, 1.86), (2.14, 6.2, .72), M["vidro"], .08)
    caixa("vtras", (0, -.005, 1.88), (1.62, .06, .74), M["vidro"], .10)
    caixa("tamp", (0, -.01, 1.02), (1.3, .05, .5), M["tinta"], .05)
    caixa("ar", (0, 3.2, 2.84), (1.3, 1.8, .20), M["branco"], .08)
    for s in (-1, 1):
        caixa("delim", (s * .82, -.0, 2.62), (.14, .05, .05), M["lanterna"], .01)
    traseira(M, 2.15, 1.0, .18, .50, .66, .48, True)
    espelhos(M, 2.15, 7.0, 1.9, .4, "preto")
    rodas(M, 2.15, (1.7, 5.9), .40, .24, True)
    return {"freio": (.93, 1.09), "seta": (.93, .92)}


def onibus(M):
    caixote(M, 2.5, 11.5, .40, 3.35, "tinta", .22, af=.95)
    caixa("faixa1", (0, 5.75, 1.18), (2.53, 11.2, .16), M["branco"], .03)
    caixa("faixa2", (0, 5.75, .98), (2.53, 11.2, .10), M["verde"], .03)
    caixa("jan", (0, 6.0, 2.25), (2.47, 10.6, .95), M["vidro"], .10)
    caixa("vtras", (0, 0, 2.42), (1.85, .06, .86), M["vidro"], .14)
    caixa("motor", (0, -.012, 1.12), (1.5, .05, .78), M["preto"], .05)
    for i in range(8):
        caixa("grade", (0, -.045, .82 + i * .085), (1.36, .03, .03), M["cinza"], .008)
    for s in (-1, 1):
        for x in (.95, .75):
            caixa("delim", (s * x, 0, 3.17), (.12, .05, .05), M["lanterna"], .01)
    traseira(M, 2.5, 1.34, .20, .72, .60, .50, True, para="cinza")
    caixa("ar", (0, 5, 3.42), (1.6, 3.2, .20), M["branco"], .08)
    espelhos(M, 2.5, 11.3, 2.4, .5, "preto")
    rodas(M, 2.5, (2.6, 9.2), .50, .28, True)
    return {"freio": (1.09, 1.48), "seta": (1.09, 1.22)}


def chassi(M, l, c):
    for s in (-1, 1):
        caixa("long", (s * .42, c * .45, .84), (.10, c * .88, .20), M["preto"], .01)
        caixa("lameira", (s * (l / 2 - .32), .55, .48), (.54, .03, .62), M["borracha"], .01)
        cilindro("tanque", (s * (l / 2 - .34), c * .55, .70), .28, 1.1, M["prata"], "Y", 28, .04)
    caixa("antie", (0, .06, .62), (l * .94, .10, .16), M["branco"], .02)
    for i in range(7):
        if i % 2:
            caixa("ref", ((i - 3) * l * .125, .004, .62), (l * .12, .01, .12), M["refletivo"], .002)
    for s in (-1, 1):
        caixa("lamp", (s * (l / 2 - .28), .04, .88), (.46, .10, .17), M["preto"], .02)
        caixa("lampi", (s * (l / 2 - .20), -.015, .88), (.17, .02, .11), M["lanterna"], .008)
        caixa("seta", (s * (l / 2 - .38), -.015, .88), (.13, .02, .11), M["seta"], .008)
    caixa("placaf", (0, 0, .90), (.44, .02, .16), M["placa"], .01)
    rodas(M, l, (1.75, 2.95, c - 1.1), .50, .28, True)


def cab_caminhao(M, l, c, h=2.85):
    caixa("cabc", (0, c - .85, 1.70), (l * .95, 1.8, h - .75), M["tinta"], .16, afunila=(.94, .86))
    caixa("defl", (0, c - 1.1, h + .15), (l * .8, 1.0, .5), M["tinta"], .14, afunila=(.9, .4))
    espelhos(M, l * .98, c - .4, 2.2, .55, "preto")


def bau(M):
    l, c = 2.45, 8.6
    chassi(M, l, c)
    cab_caminhao(M, l, c)
    caixa("bau", (0, 3.25, 2.36), (l, 6.45, 2.62), M["branco"], .03)
    caixa("quadro", (0, .02, 2.36), (l, .06, 2.62), M["prata"], .015)
    for s in (-1, 1):
        caixa("porta", (s * .585, -.012, 2.36), (1.12, .04, 2.42), M["branco"], .012)
        for x in (.30, .82):
            tubo("vareta", [(s * x, -.055, 1.12), (s * x, -.055, 3.60)], .018, M["prata"])
            for z in (1.2, 2.0, 3.45):
                caixa("trinco", (s * x, -.05, z), (.12, .04, .06), M["cinza"], .01)
        for z in (1.35, 2.0, 2.7, 3.35):
            caixa("dobr", (s * 1.16, -.03, z), (.12, .05, .09), M["cinza"], .01)
        for i in range(5):
            caixa("fita", (s * 1.19, -.03, 1.25 + i * .5), (.05, .02, .30), M["refletivo"], .002)
        caixa("delim", (s * 1.0, 0, 3.62), (.13, .05, .05), M["lanterna"], .01)
    caixa("faixal", (0, 3.25, 1.35), (l + .012, 6.3, .22), M["tinta"], .01)
    return {"freio": (1.02, .88), "seta": (.85, .88)}


def carga(M):
    l, c = 2.45, 9.0
    chassi(M, l, c)
    cab_caminhao(M, l, c)
    mad = material("madeira", (0.23, 0.115, 0.045), .75)
    mad2 = material("madeira2", (0.32, 0.18, 0.08), .78)
    lona = material("lona", (0.035, 0.09, 0.06), .8)
    caixa("piso", (0, 3.4, 1.06), (l, 6.7, .14), mad, .01)
    for s in (-1, 1):
        for z in (1.28, 1.56, 1.84):
            caixa("tabua", (s * (l / 2 - .03), 3.4, z), (.05, 6.7, .20), mad, .01)
        for i in range(6):
            caixa("esteio", (s * (l / 2), .1 + i * 1.32, 1.5), (.08, .08, .95), M["preto"], .01)
    for z in (1.28, 1.56, 1.84):
        caixa("tabuat", (0, .04, z), (l - .1, .05, .20), mad, .01)
    for x in (-.8, 0, .8):
        caixa("esteiot", (x, 0, 1.55), (.08, .05, .85), M["preto"], .01)
    rng = np.random.default_rng(4)
    for i, (x, z) in enumerate([(-.72, 2.22), (.02, 2.26), (.74, 2.20), (-.42, 2.98), (.40, 2.95)]):
        t = .70 if z < 2.6 else .74
        r = float(rng.uniform(-.10, .10))
        caixa("cx", (x, .65, z), (t, t, t), mad2, .015, (0, 0, r))
        for e in (-1, 1):
            caixa("rip", (x + e * t * .42 * math.cos(r), .65 - t / 2 - .01 + e * t * .42 * math.sin(r), z), (.07, .04, t), mad, .005, (0, 0, r))
            caixa("rip", (x, .65 - t / 2 - .01, z + e * t * .42), (t, .04, .07), mad, .005, (0, 0, r))
    caixa("carga", (0, 3.9, 2.55), (2.2, 5.0, 1.5), lona, .22)
    for y in (1.15, 2.4, 3.8, 5.2):
        tubo("corda", [(-1.24, y, 1.9), (-1.12, y, 3.2), (0, y, 3.36), (1.12, y, 3.2), (1.24, y, 1.9)], .022, M["branco"])
    tubo("corda", [(-1.2, .30, 1.9), (-.8, .27, 3.32), (.8, .27, 3.32), (1.2, .30, 1.9)], .02, M["branco"])
    return {"freio": (1.02, .88), "seta": (.85, .88)}


def moto(M):
    jaq = material("jaqueta", (0.05, 0.06, 0.08), .7)
    jeans = material("jeans", (0.045, 0.075, 0.14), .85)
    for y in (.32, 1.62):
        cilindro("pneu", (0, y, .31), .31, .13, M["borracha"], "X", 40, .05)
        cilindro("aro", (0, y, .31), .21, .135, M["prata"], "X", 24, .01)
    caixa("quadro", (0, 1.0, .52), (.24, .75, .34), M["preto"], .06)
    caixa("tanque", (0, 1.15, .86), (.30, .50, .24), M["tinta"], .10)
    caixa("banco", (0, .55, .82), (.27, .75, .10), M["preto"], .04)
    caixa("rabeta", (0, .22, .76), (.20, .36, .12), M["tinta"], .05)
    caixa("lamp", (0, .02, .76), (.20, .05, .08), M["lente"], .02)
    caixa("lampi", (0, -.01, .765), (.16, .02, .05), M["lanterna"], .008)
    caixa("paral", (0, .12, .55), (.16, .05, .34), M["preto"], .02, (.35, 0, 0))
    caixa("placa", (0, .02, .50), (.20, .015, .15), M["placa"], .005)
    for s in (-1, 1):
        caixa("seta", (s * .17, .05, .70), (.08, .05, .05), M["seta"], .015)
        tubo("susp", [(s * .13, .30, .33), (s * .13, .52, .74)], .03, M["prata"])
        tubo("guid", [(0, 1.38, 1.02), (s * .34, 1.28, 1.08)], .02, M["preto"])
        caixa("retro", (s * .36, 1.36, 1.24), (.13, .04, .08), M["preto"], .02)
        tubo("hret", [(s * .28, 1.30, 1.08), (s * .36, 1.36, 1.24)], .01, M["preto"])
        tubo("coxa", [(s * .13, .60, .94), (s * .24, 1.02, .82), (s * .22, .92, .42), (s * .21, 1.02, .34)], .085, jeans)
        tubo("braco", [(s * .22, .78, 1.42), (s * .33, .98, 1.18), (s * .32, 1.26, 1.10)], .06, jaq)
        caixa("bota", (s * .22, 1.0, .33), (.10, .26, .11), M["preto"], .04)
    cilindro("esc", (.17, .40, .42), .05, .6, M["cromo"], "Y", 24, .01)
    subdividir(caixa("torso", (0, .70, 1.20), (.46, .30, .62), jaq, 0, (-.16, 0, 0), afunila=(1.12, .9)), 3)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=.155, location=(0, .84, 1.66))
    o = bpy.context.object
    o.scale = (.95, 1.12, 1.05)
    o.data.materials.append(M["tinta"])
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    caixa("bagfix", (0, .30, .90), (.36, .40, .04), M["preto"], .01)
    caixa("bag", (0, .26, 1.16), (.46, .44, .46), M["refletivo"], .04)
    caixa("bagr", (0, .03, 1.22), (.40, .01, .05), M["branco"], .003)
    return {"freio": (0.0, .765), "seta": (.17, .70)}


TIPOS = {"hatch": (hatch, 1.7, 1.65, 150), "seda": (seda, 1.75, 1.65, 150), "suv": (suv, 1.85, 2.0, 150), "picape": (picape, 1.9, 2.0, 150),
         "furgao": (furgao, 2.0, 2.6, 140), "moto": (moto, .9, 1.95, 170), "microonibus": (microonibus, 2.15, 3.1, 130),
         "onibus": (onibus, 2.5, 3.7, 120), "bau": (bau, 2.45, 3.9, 120), "carga": (carga, 2.45, 3.75, 120)}
FOLGA = {"hatch": 1.1, "seda": 1.1, "suv": 1.2, "picape": 1.3, "furgao": 1.3, "moto": .5, "microonibus": 1.7, "onibus": 2.3, "bau": 1.9, "carga": 1.9}


def main():
    pasta = sys.argv[1]
    quais = sys.argv[2].split(",") if len(sys.argv) > 2 else list(TIPOS)
    am = int(sys.argv[3]) if len(sys.argv) > 3 else 24
    angs = [float(a) for a in sys.argv[4].split(",")] if len(sys.argv) > 4 else [0, 13, 27]
    os.makedirs(pasta, exist_ok=True)
    for q in quais:
        f, l, h, ppm = TIPOS[q]
        meta = {}
        limpar()
        cam = preparar_render(am)
        luz_padrao()
        M = M_()
        antes = set(bpy.data.objects)
        pts = f(M)
        piv = bpy.data.objects.new("piv", None)
        bpy.context.scene.collection.objects.link(piv)
        for o in bpy.data.objects:
            if o not in antes and o is not piv and o.parent is None:
                o.parent = piv
        dados = Dados(PINT)
        J = (-l / 2 - .3, l / 2 + FOLGA[q], .25, h + .1)
        camera_jogo(cam, 14, 3.1, ppm, J)
        s = bpy.context.scene
        # o carro da direita da câmera mostra o lado esquerdo: gira para a direita
        for i, a in enumerate(angs):
            piv.rotation_euler = (0, 0, math.radians(-a))
            emitir_l(.8)
            render(f"{pasta}/t_{q}_{i}.png")
            emitir_l(0)
            dados.render(f"{pasta}/t_{q}_aux_{i}.png")
            bpy.context.view_layer.update()
            L, H = s.render.resolution_x, s.render.resolution_y
            ax, ay = -J[0] * ppm, J[3] * ppm
            P = {}
            for k, (x, z) in pts.items():
                for lado, sg in (("E", -1), ("D", 1)):
                    c = world_to_camera_view(s, cam, piv.matrix_world @ Vector((sg * x, -.05, z)))
                    P[k + lado] = [round((c.x * L - ax) / ppm, 3), round((ay - (1 - c.y) * H) / ppm, 3)]
            meta[f"t_{q}_{i}"] = {"ppm": ppm, "ax": ax, "ay": ay, "w": L, "h": H, "pontos": P}
        if len(angs) == 3:
            # frente, para o retrovisor
            piv.rotation_euler = (0, 0, 0)
            c = max(o.matrix_world.translation.y for o in bpy.data.objects if o.parent == piv)
            piv.location = (0, -c, 0)
            J = (-l / 2 - .35, l / 2 + .35, .25, h + .1)
            camera_jogo(cam, 16, 2.0, 64, J, frente=True)
            render(f"{pasta}/t_{q}_f.png")
            meta[f"t_{q}_f"] = {"ppm": 64, "ax": -J[0] * 64, "ay": J[3] * 64, "w": s.render.resolution_x, "h": s.render.resolution_y, "pontos": {}}
        json.dump(meta, open(f"{pasta}/meta_t_{q}.json", "w"))
    print("PRONTO")


def emitir_l(f):
    m = bpy.data.materials.get("lanterna")
    m.node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value = f


if __name__ == "__main__":
    main()
