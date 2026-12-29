"""Árvores, arbustos, capim, cupinzeiro e pedras de beira de estrada, só para fotografar sprites.

Uso: python natureza.py pasta [nome,nome] [amostras]
"""
import json
import os
import sys
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from base import *
from objetos import folhas, folha_mat, novo, pedra_obj


class Arvore:
    """Galhos recursivos em tubos afinados. Guarda as pontas para pendurar as folhas."""

    def __init__(self, semente, mat):
        self.r = np.random.default_rng(semente)
        self.mat = mat
        self.pontas, self.cachos = [], []
        self.cu = bpy.data.curves.new("galhos", "CURVE")
        self.cu.dimensions = "3D"
        self.cu.bevel_depth = 1.0
        self.cu.bevel_resolution = 4
        self.cu.materials.append(mat)
        ob = bpy.data.objects.new("galhos", self.cu)
        bpy.context.scene.collection.objects.link(ob)

    def ramo(self, p, d, comp, raio, nivel, torto=.25, sobe=.10, passos=6, filhos=(3, 4), abre=(.5, .95), fator=.68, comeco=.45):
        r = self.r
        p, d = np.array(p, float), np.array(d, float)
        pts, raios = [p.copy()], [raio]
        for i in range(passos):
            d = d + r.normal(size=3) * torto * np.array([1, 1, .5])
            d[2] += sobe
            d /= np.linalg.norm(d)
            p = p + d * comp / passos
            pts.append(p.copy())
            raios.append(raio * (1 - .55 * (i + 1) / passos))
        sp = self.cu.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for q, a, b in zip(sp.points, pts, raios):
            q.co = (*a, 1)
            q.radius = b
        if nivel == 0:
            self.pontas.append(pts[-1])
            self.cachos += pts[len(pts) // 2:]
            return
        n = int(r.integers(filhos[0], filhos[1] + 1))
        giro = r.uniform(0, 6.28)
        for k in range(n):
            t = comeco + (1 - comeco) * (k + 1) / n
            i = min(len(pts) - 1, max(1, int(round(t * passos))))
            base = pts[i]
            a = giro + k * 2.4
            incl = r.uniform(*abre)
            u = np.cross(d, [math.cos(a), math.sin(a), .1])
            u /= np.linalg.norm(u)
            nd = d * math.cos(incl) + u * math.sin(incl)
            self.ramo(base, nd, comp * fator * r.uniform(.8, 1.15), raios[i] * .72, nivel - 1, torto, sobe, passos, filhos, abre, fator, .35)


def casca(nome, a=(.20, .15, .11), b=(.07, .05, .04), e=9):
    return novo(nome, a, b, e, .95, .9)


def ipe(cor):
    A = Arvore(7 if cor == "amarelo" else 21, casca("cascaI", (.24, .20, .16), (.09, .07, .055)))
    A.ramo((0, 0, 0), (.03, 0, 1), 3.6, .20, 3, .13, .10, 7, (3, 5), (.45, .85), .72, .55)
    c = {"amarelo": ((.86, .50, .008), (.98, .72, .03)), "roxo": ((.52, .09, .30), (.80, .28, .55))}[cor]
    m = folha_mat("flor_" + cor, *c, .45)
    folhas(A.pontas, .62, 15000, m, .105, .8, 1.25, 3, .25)
    folhas(A.cachos, .30, 3000, m, .10, .9, 1.25, 4, .2)
    # flores caídas no chão
    r = np.random.default_rng(3)
    n = 700
    a = r.uniform(0, 6.28, n)
    d = np.sqrt(r.random(n)) * 2.6
    folhas(np.stack([np.cos(a) * d, np.sin(a) * d * .8 + .2, np.full(n, .02)], 1), .02, n, m, .09, .1, 1.2, 5)


def torta():
    """Árvore baixa e retorcida do cerrado."""
    A = Arvore(12, casca("cascaC", (.19, .14, .10), (.05, .036, .028), 14))
    A.ramo((0, 0, 0), (.35, 0, 1), 2.4, .19, 3, .42, .10, 8, (2, 4), (.55, 1.1), .74, .5)
    folhas(A.pontas, .50, 5200, folha_mat("f_torta", (.10, .16, .035), (.27, .32, .08)), .17, .7, 1.5, 6, .3)


def frondosa(k):
    A = Arvore(31 + k, casca("cascaF"))
    A.ramo((0, 0, 0), (.02, 0, 1), 4.6 + k * .5, .27, 3, .14, .08, 7, (3, 5), (.5, .95), .66, .5)
    c = [((.025, .07, .012), (.12, .21, .035)), ((.045, .09, .015), (.17, .24, .045))][k]
    m = folha_mat(f"f_frond{k}", *c)
    folhas(A.pontas, .95, 17000, m, .15, .75, 1.6, 8 + k, .35)
    folhas(A.cachos, .55, 5000, m, .15, .8, 1.6, 9 + k, .2)


def eucalipto():
    A = Arvore(44, casca("cascaE", (.46, .41, .34), (.24, .19, .15), 4))
    A.ramo((0, 0, 0), (.02, 0, 1), 9.5, .22, 2, .05, .12, 10, (7, 9), (.5, .95), .34, .50)
    folhas(A.pontas + A.cachos, .80, 9000, folha_mat("f_euc", (.05, .10, .045), (.16, .23, .10)), .14, 1.1, 2.6, 10, .2, .6)


def araucaria():
    A = Arvore(5, casca("cascaA", (.17, .12, .09), (.06, .045, .035), 7))
    tubo("tr", [(0, 0, 0), (.04, 0, 4), (0, 0, 9.4)], .21, A.mat)
    r = A.r
    tufos = []
    for andar in range(6):
        z = 7.0 + andar * .48
        raio = 3.3 - andar * .36
        n = 11
        for k in range(n):
            a = k / n * 6.28 + andar * .5 + r.uniform(-.12, .12)
            c = raio * r.uniform(.85, 1.08)
            u = np.array([math.cos(a), math.sin(a), 0])
            p = [np.array([0, 0, z - .2]), u * c * .5 + [0, 0, z - .25], u * c * .85 + [0, 0, z + .15], u * c + [0, 0, z + .55]]
            tubo("g", [tuple(q) for q in p], .045, A.mat)
            tufos += [p[3], p[2] * .5 + p[3] * .5, p[2] + r.normal(size=3) * .12]
    folhas(tufos, .42, 17000, folha_mat("f_arau", (.018, .05, .018), (.075, .14, .04)), .075, .8, 3.4, 12, .1)


def palmeira():
    """Buriti: leque de folhas em cima de um tronco reto."""
    m = casca("cascaP", (.26, .21, .16), (.13, .10, .08), 5)
    tubo("tr", [(0, 0, 0), (.05, 0, 3), (.0, 0, 6.6)], .17, m)
    f = folha_mat("f_palm", (.04, .10, .015), (.20, .29, .05))
    seca = folha_mat("f_palms", (.26, .16, .06), (.36, .24, .10))
    r = np.random.default_rng(9)
    vs, fs, fi = [], [], []
    for k in range(30):
        a = r.uniform(0, 6.28)
        el = r.uniform(-.75, 1.25)
        u = np.array([math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)])
        base = np.array([0, 0, 6.6])
        cab = base + u * r.uniform(.9, 1.5)
        tubo("pec", [tuple(base), tuple(cab)], .022, m)
        lado = np.cross(u, [0, 0, 1])
        lado /= np.linalg.norm(lado)
        cima = np.cross(lado, u)
        for j in range(26):
            t = (j / 25 - .5) * 3.9
            dr = u * math.cos(t) + lado * math.sin(t)
            c = 1.05 * (1 - .10 * abs(t))
            w = np.cross(dr, cima) * .045
            meio, fim = cab + dr * c * .6 + cima * .05, cab + dr * c - np.array([0, 0, .30 * c])
            o = len(vs)
            vs += [cab, meio + w, fim, meio - w]
            fs.append((o, o + 1, o + 2, o + 3))
            fi.append(1 if el < -.45 else 0)
    ob = objeto("leques", vs, fs, [f, seca], fi, suave=False)
    at = ob.data.attributes.new("sorte", "FLOAT", "FACE")
    at.data.foreach_set("value", r.random(len(fs)))


def embauba():
    A = Arvore(17, casca("cascaM", (.44, .42, .38), (.26, .24, .21), 4))
    A.ramo((0, 0, 0), (.05, 0, 1), 6.5, .13, 2, .07, .14, 8, (3, 4), (.5, .8), .42, .62)
    folhas(A.pontas, .78, 2600, folha_mat("f_emb", (.07, .13, .03), (.28, .34, .17)), .34, .55, 1.5, 15, .3)


def arbusto(k):
    c = [((.05, .10, .015), (.19, .26, .05)), ((.12, .13, .03), (.34, .32, .09)), ((.02, .06, .012), (.09, .17, .03))][k]
    A = Arvore(60 + k, casca("cascaB"))
    for i in range(6):
        a = i * 1.05
        A.ramo((math.cos(a) * .12, math.sin(a) * .1, 0), (math.cos(a) * .7, math.sin(a) * .5, 1), .8, .035, 1, .25, .1, 5, (3, 4), (.4, .9), .7, .4)
    folhas(A.pontas + A.cachos, .27, 4200, folha_mat(f"f_arb{k}", *c), .09, .85, 1.7, 20 + k, .2)
    if k == 0:
        folhas(A.pontas, .30, 160, folha_mat("flor_arb", (.75, .10, .08), (.9, .3, .12)), .10, .9, 1.1, 30, .8)


def capim(k):
    c = [((.38, .27, .10), (.62, .48, .20)), ((.09, .15, .025), (.28, .34, .07)), ((.28, .21, .08), (.45, .40, .14))][k]
    r = np.random.default_rng(80 + k)
    vs, fs = [], []
    larg = [1.0, .9, 1.5][k]
    for i in range(1500):
        x, y = r.normal(0, larg * .42), r.normal(0, .22)
        h = r.uniform(.35, 1.0) * [1.15, .8, .75][k] * math.exp(-(x / larg) ** 2 * .8)
        d = np.array([r.normal(0, .30) + x * .30, r.normal(0, .22), 1.0])
        w = r.uniform(.008, .016)
        o = len(vs)
        b = np.array([x, y + .2, 0])
        p1, p2 = b + d * h * .55, b + d * h + np.array([d[0] * h * .5, 0, -h * .10])
        vs += [b - [w, 0, 0], b + [w, 0, 0], p1 + [w * .8, 0, 0], p1 - [w * .8, 0, 0], p2]
        fs += [(o, o + 1, o + 2, o + 3), (o + 3, o + 2, o + 4)]
    ob = objeto("capim", vs, fs, folha_mat(f"f_cap{k}", *c, .5), suave=False)
    at = ob.data.attributes.new("sorte", "FLOAT", "FACE")
    at.data.foreach_set("value", np.repeat(r.random(1500), 2))


def cupinzeiro():
    o = pedra_obj("cup", (1.0, .95, 2.1), 4.4, novo("cupim", (.36, .15, .07), (.22, .085, .04), 9, .97, .9), 6, .30)
    o.location = (0, .4, .65)


def pedras(k):
    m = novo("rochaN", (.33, .29, .25), (.15, .13, .115), 3.5, .95, .9)
    conj = [[(1.6, 1.3, 1.1, 0)], [(2.6, 1.9, 1.5, -.3), (1.0, .9, .8, 1.35)], [(1.0, .9, .7, -.7), (1.3, 1.0, .95, .35), (.6, .5, .45, 1.2)],
            [(3.4, 2.2, 2.6, 0)], [(.8, .7, .5, -.2), (.45, .4, .3, .5)]][k]
    for i, (a, b, c, x) in enumerate(conj):
        o = pedra_obj("p", (a, b, c), k * 3 + i + 2.2, m, 5)
        o.location = (x, b * .4, c * .312)


ITENS = {
    "ipe_a": (lambda: ipe("amarelo"), 9.0, 9.8, 58), "ipe_r": (lambda: ipe("roxo"), 9.4, 9.8, 58), "torta": (torta, 7.6, 6.6, 62),
    "frond_0": (lambda: frondosa(0), 11.6, 11.2, 50), "frond_1": (lambda: frondosa(1), 12, 11.6, 50), "eucalipto": (eucalipto, 8.0, 15.4, 42),
    "araucaria": (araucaria, 8.0, 11.0, 54), "palmeira": (palmeira, 6.0, 9.2, 56), "embauba": (embauba, 7.0, 12.4, 46),
    "arb_0": (lambda: arbusto(0), 2.8, 2.2, 110), "arb_1": (lambda: arbusto(1), 2.8, 2.2, 110), "arb_2": (lambda: arbusto(2), 2.8, 2.2, 110),
    "capim_0": (lambda: capim(0), 3.0, 1.4, 110), "capim_1": (lambda: capim(1), 2.8, 1.1, 110), "capim_2": (lambda: capim(2), 3.8, 1.0, 110),
    "cupim": (cupinzeiro, 1.5, 1.9, 110), "ped_0": (lambda: pedras(0), 2.2, 1.3, 100), "ped_1": (lambda: pedras(1), 4.0, 1.7, 90),
    "ped_2": (lambda: pedras(2), 3.2, 1.2, 100), "ped_3": (lambda: pedras(3), 4.2, 2.7, 80), "ped_4": (lambda: pedras(4), 1.8, .8, 100),
}


def main():
    pasta = sys.argv[1]
    quais = sys.argv[2].split(",") if len(sys.argv) > 2 else list(ITENS)
    am = int(sys.argv[3]) if len(sys.argv) > 3 else 40
    os.makedirs(pasta, exist_ok=True)
    for q in quais:
        f, larg, alt, ppm = ITENS[q]
        limpar()
        cam = preparar_render(am)
        luz_padrao()
        f()
        J = (-larg / 2, larg / 2, .35, alt)
        camera_jogo(cam, 22, 3.1, ppm, J)
        bpy.context.scene.render.filter_size = 1.1
        render(f"{pasta}/n_{q}.png")
        s = bpy.context.scene
        json.dump({f"n_{q}": {"ppm": ppm, "ax": -J[0] * ppm, "ay": J[3] * ppm, "w": s.render.resolution_x, "h": s.render.resolution_y}},
                  open(f"{pasta}/meta_n_{q}.json", "w"))
    print("PRONTO")


if __name__ == "__main__":
    main()
