"""Obstáculos, placas, construções e aparelhos, só para fotografar sprites.

Uso: python objetos.py pasta [nome,nome] [amostras]
Origem no chão, no centro da face mais perto da câmera.
"""
import json
import os
import sys
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from base import *
from carros import mats_comuns

RNG = np.random.default_rng(12)


def ruido_cor(m, escala, a, b, contraste=.25, relevo=0.0, detalhe=6):
    """Mistura duas cores com ruído e, se pedido, dá relevo."""
    n, l, bs = nos(m)
    t = n.new("ShaderNodeTexNoise")
    t.inputs["Scale"].default_value = escala
    t.inputs["Detail"].default_value = detalhe
    c = n.new("ShaderNodeTexCoord")
    l.new(c.outputs["Object"], t.inputs["Vector"])
    r = n.new("ShaderNodeMapRange")
    r.inputs["From Min"].default_value = .5 - contraste
    r.inputs["From Max"].default_value = .5 + contraste
    l.new(t.outputs[0], r.inputs["Value"])
    l.new(mistura(m, r.outputs["Result"], a, b), bs.inputs["Base Color"])
    if relevo:
        bp = n.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = relevo
        bp.inputs["Distance"].default_value = .05
        l.new(t.outputs[0], bp.inputs["Height"])
        l.new(bp.outputs[0], bs.inputs["Normal"])
    return m


def novo(nome, a, b, escala=6, rug=.8, relevo=.4, contraste=.2, **k):
    return ruido_cor(material(nome, a, rug, **k), escala, a, b, contraste, relevo)


def listras(m, a, b, passo=.42, larg=.5, angulo=1.0):
    n, l, bs = nos(m)
    x, y, z, _ = coords(m)
    s = math_no(m, "FRACT", math_no(m, "DIVIDE", math_no(m, "ADD", math_no(m, "ADD", x, math_no(m, "MULTIPLY", z, angulo)), 20.0), passo))
    l.new(mistura(m, math_no(m, "GREATER_THAN", s, larg), a, b), bs.inputs["Base Color"])
    return m


def pedra_obj(nome, tam, semente, mat, sub=5, forca=.35):
    from mathutils import noise
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1)
    o = bpy.context.object
    o.name = nome
    d = Vector((semente * 7.3, semente * 3.1, semente * 5.7))
    planos = [Vector(RNG.normal(size=3)).normalized() for _ in range(9)]
    cortes = [float(RNG.uniform(.62, .92)) for _ in planos]
    for v in o.data.vertices:
        p = v.co.copy()
        for n, c in zip(planos, cortes):
            e = p.dot(n) - c
            if e > 0:
                p -= n * e * .92
        r = 1 + forca * noise.fractal(p * 1.3 + d, 1.0, 2.0, 5) * .7
        p *= r
        v.co = Vector((p.x * tam[0] / 2, p.y * tam[1] / 2, max(p.z, -.62) * tam[2] / 2))
    o.data.materials.append(mat)
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


def M_():
    M = mats_comuns()
    M["laranja"] = novo("cone_l", (.75, .13, .01), (.55, .09, .01), 9, .5, .1)
    M["branco"] = material("br", (.68, .68, .66), .4)
    M["concreto"] = novo("concreto", (.42, .41, .38), (.27, .265, .25), 5, .92, .5)
    M["madeira"] = novo("mad", (.30, .16, .07), (.17, .085, .035), 14, .82, .5)
    M["madeira_c"] = novo("madc", (.42, .26, .13), (.28, .16, .075), 12, .82, .5)
    M["casca"] = novo("casca", (.16, .10, .06), (.05, .032, .02), 11, .95, 1.0)
    M["miolo"] = novo("miolo", (.50, .31, .16), (.36, .20, .09), 18, .85, .3)
    M["ferro"] = material("ferro", (.20, .21, .22), .45, .8)
    M["galv"] = material("galv", (.42, .43, .44), .42, .85)
    M["amarelo"] = material("amar", (.80, .50, .02), .42, verniz=.4)
    M["listra"] = listras(material("listra", (1, 1, 1), .42), (.78, .47, .02), (.02, .02, .02), .5)
    M["listra_v"] = listras(material("listrav", (1, 1, 1), .4), (.70, .70, .68), (.72, .10, .02), .42)
    M["luz_a"] = material("luz_a", (.8, .4, .02), .3, emissao=(1, .55, .06), forca=1.2)
    M["luz_b"] = material("luz_b", (.9, .85, .7), .3, emissao=(1, .86, .62), forca=1.6)
    M["parede"] = novo("parede", (.62, .52, .36), (.52, .42, .28), 3, .9, .15)
    M["parede2"] = novo("parede2", (.24, .40, .42), (.18, .32, .34), 3, .9, .15)
    M["parede3"] = novo("parede3", (.60, .60, .56), (.48, .47, .43), 3, .9, .15)
    M["telha"] = telhado("telha")
    M["zinco"] = zinco("zinco")
    M["verde"] = material("verde_p", (.012, .13, .075), .4, verniz=.3)
    return M


def telhado(nome):
    m = novo(nome, (.36, .13, .06), (.20, .07, .035), 7, .85, 0)
    n, l, bs = nos(m)
    x, y, z, _ = coords(m)
    o = math_no(m, "SINE", math_no(m, "MULTIPLY", x, 30.0))
    bp = n.new("ShaderNodeBump")
    bp.inputs["Distance"].default_value = .06
    l.new(o, bp.inputs["Height"])
    l.new(bp.outputs[0], bs.inputs["Normal"])
    return m


def zinco(nome):
    m = novo(nome, (.40, .42, .43), (.30, .30, .30), 2, .5, 0, metal=.6)
    n, l, bs = nos(m)
    x, y, z, _ = coords(m)
    o = math_no(m, "SINE", math_no(m, "MULTIPLY", math_no(m, "ADD", x, y), 40.0))
    bp = n.new("ShaderNodeBump")
    bp.inputs["Distance"].default_value = .05
    l.new(o, bp.inputs["Height"])
    l.new(bp.outputs[0], bs.inputs["Normal"])
    return m


# ---------------------------------------------------------------- obstáculos
def cone(M):
    caixa("base", (0, .21, .025), (.44, .44, .05), M["laranja"], .015)
    r = lambda z: .155 * (1 - z / .80) + .028
    for a, b, m in ((.05, .30, "laranja"), (.30, .42, "branco"), (.42, .53, "laranja"), (.53, .61, "branco"), (.61, .76, "laranja")):
        cilindro("c", (0, .21, (a + b) / 2), r(a), b - a, M[m], "Z", 48, .003, r(b))


def barreira(M):
    p = [(-.35, 0), (.35, 0), (.35, .10), (.20, .32), (.13, .92), (-.13, .92), (-.20, .32), (-.35, .10)]
    v = [(x, y + .35, z) for x in (-1.5, 1.5) for y, z in p]
    n = len(p)
    f = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    chanfro(objeto("jersey", v, f, M["concreto"]), .03)
    for x in (-1.0, 0, 1.0):
        caixa("ref", (x, .165, .70), (.5, .02, .22), M["listra"], .005, (-.115, 0, 0))
    for x in (-.8, .8):
        caixa("furo", (x, .06, .07), (.35, .10, .12), M["fundo"], .02)


def cavalete(M):
    for s in (-1, 1):
        for y in (0.0, .5):
            tubo("pe", [(s * 1.0, y, 0), (s * .98, .25, 1.10)], .035, M["madeira"])
    for z, h in ((.96, .22), (.60, .20)):
        caixa("tabua", (0, .25 - (1.1 - z) * .23, z), (2.4, .035, h), M["listra_v"], .008, (-.22, 0, 0))
    for s in (-1, 1):
        caixa("luzb", (s * .9, .25, 1.16), (.12, .08, .06), M["preto"], .01)
        cilindro("luz", (s * .9, .24, 1.26), .075, .07, M["luz_a"], "Y", 28, .012)


def tronco(M):
    seg, n = 40, 28
    v, f = [], []
    from mathutils import noise
    for i in range(n + 1):
        x = -1.75 + 3.5 * i / n
        for j in range(seg):
            a = 2 * math.pi * j / seg
            r = (.36 - .05 * i / n) * (1 + .16 * noise.noise(Vector((x * 1.4, math.cos(a) * 1.3, math.sin(a) * 1.3))) + .07 * noise.noise(Vector((x * 3, math.cos(a) * 6, math.sin(a) * 6))))
            v.append((x, .40 + math.cos(a) * r, .36 + math.sin(a) * r))
    for i in range(n):
        for j in range(seg):
            k = (j + 1) % seg
            f.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k, i * seg + k))
    f += [tuple(range(seg)), tuple(range(n * seg + seg - 1, n * seg - 1, -1))]
    objeto("tronco", v, f, [M["casca"], M["miolo"]], [0] * (n * seg) + [1, 1])
    for x, a, c in ((-.9, .5, .55), (.5, -.35, .7), (1.2, .3, .45)):
        tubo("galho", [(x, .35, .6), (x + a * .5, .3, .6 + c * .6), (x + a, .22, .6 + c)], .05, M["casca"])
    folhas([(-.7, .3, 1.05), (.32, .22, 1.2), (1.35, .2, 1.0)], .34, 260, folha_mat("folhaT", (.10, .20, .03), (.18, .26, .05)), .10)


def pedra(M, k):
    rocha = novo("rocha", (.30, .25, .20), (.15, .125, .105), 4, .95, .9)
    t = [(1.9, 1.7, 1.45), (1.8, 1.6, 1.15), (2.0, 1.7, 1.75)][k]
    o = pedra_obj("p", t, k + 1.5, rocha)
    o.location = (0, .85, t[2] * .30)
    for i in range(5):
        a = float(RNG.uniform(.12, .26))
        q = pedra_obj("s", (a, a, a * .8), i + 9, rocha, 3)
        q.location = (float(RNG.uniform(-1.0, 1.0)), float(RNG.uniform(-.1, .4)), a * .25)


def folha_mat(nome, a, b, transl=.35):
    m = bpy.data.materials.get(nome)
    if m:
        return m
    m = material(nome, a, .6, spec=.25)
    n, l, bs = nos(m)
    at = n.new("ShaderNodeAttribute")
    at.attribute_name = "sorte"
    cor = mistura(m, at.outputs["Fac"], a, b)
    l.new(cor, bs.inputs["Base Color"])
    tr = n.new("ShaderNodeBsdfTranslucent")
    l.new(cor, tr.inputs["Color"])
    mx = n.new("ShaderNodeMixShader")
    mx.inputs[0].default_value = transl
    l.new(bs.outputs[0], mx.inputs[1])
    l.new(tr.outputs[0], mx.inputs[2])
    out = [q for q in n if q.type == "OUTPUT_MATERIAL"][0]
    l.new(mx.outputs[0], out.inputs[0])
    return m


def folhas(centros, raio, qtd, mat, tam=.12, achat=.75, alonga=1.7, semente=1, casca=.55, cair=0.0):
    """Nuvem de folhas: losangos dobrados, com normais voltadas para fora da copa."""
    r = np.random.default_rng(semente)
    c = np.asarray(centros, float)
    k = r.integers(0, len(c), qtd)
    d = r.normal(size=(qtd, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    ra = raio if np.ndim(raio) == 0 else np.asarray(raio)[k][:, None]
    rr = (casca + (1 - casca) * r.random((qtd, 1))) * ra
    p = c[k] + d * rr * np.array([1, 1, achat])
    t = np.cross(d, r.normal(size=(qtd, 3)))
    t /= np.linalg.norm(t, axis=1)[:, None]
    t[:, 2] -= cair
    b = np.cross(d + r.normal(size=(qtd, 3)) * .55, t)
    b /= np.linalg.norm(b, axis=1)[:, None]
    s = tam * r.uniform(.6, 1.25, (qtd, 1))
    v = np.stack([p - t * s * alonga / 2, p + b * s / 2, p + t * s * alonga / 2, p - b * s / 2], 1).reshape(-1, 3)
    f = np.arange(qtd * 4).reshape(-1, 4)
    me = bpy.data.meshes.new("folhas")
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.ravel())
    me.loops.add(qtd * 4)
    me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(qtd)
    me.polygons.foreach_set("loop_start", np.arange(0, qtd * 4, 4))
    me.polygons.foreach_set("loop_total", np.full(qtd, 4))
    me.update()
    a = me.attributes.new("sorte", "FLOAT", "FACE")
    alto = (p[:, 2] - p[:, 2].min()) / max(1e-3, np.ptp(p[:, 2]))
    a.data.foreach_set("value", np.clip(r.random(qtd) * .65 + alto * .45, 0, 1))
    ob = bpy.data.objects.new("folhas", me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def caixote(M):
    t = 1.15
    caixa("cx", (0, t / 2, t / 2), (t * .96, t * .96, t * .96), M["madeira_c"], .01)
    for e in (-1, 1):
        for g in (-1, 1):
            caixa("r", (e * t * .44, t / 2 + g * t * .47, t / 2), (.12, .06, t), M["madeira"], .008)
            caixa("r", (0, t / 2 + g * t * .475, t / 2 + e * t * .44), (t, .07, .12), M["madeira"], .008)
            caixa("r", (e * t * .47, t / 2, t / 2 + g * t * .44), (.06, t, .12), M["madeira"], .008)
    caixa("diag", (0, .015, t / 2), (t * 1.12, .05, .11), M["madeira"], .008, (0, math.pi / 4, 0))


def rampa(M):
    v = [(-1.5, 0, 0), (1.5, 0, 0), (1.5, 6.3, 0), (-1.5, 6.3, 0), (-1.5, 0, .05), (1.5, 0, .05), (1.5, 6.3, 1.25), (-1.5, 6.3, 1.25)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    aco = novo("aco_r", (.30, .30, .31), (.20, .15, .12), 3, .55, .2, metal=.4)
    chanfro(objeto("r", v, f, aco), .02)
    inc = math.atan2(1.2, 6.3)
    for s in (-1, 1):
        caixa("b", (s * 1.42, 3.15, .69), (.16, 6.35, .09), M["listra"], .01, (inc, 0, 0))
    for i in range(4):
        y = 1.2 + i * 1.35
        for s in (-1, 1):
            caixa("seta", (s * .36, y, .115 + y * .1905), (.95, .22, .02), M["amarelo"], .004, (inc, 0, -s * .6))


def seta_obra(M):
    caixa("painel", (0, .30, 1.75), (2.5, .10, 1.30), M["preto"], .03)
    caixa("moldura", (0, .32, 1.75), (2.6, .07, 1.40), M["amarelo"], .03)
    pts = [(x * .33, 0) for x in range(-3, 4)] + [(.66, .30), (.33, .52), (.66, -.30), (.33, -.52)]
    for x, z in pts:
        cilindro("lampada", (x, .235, 1.75 + z), .085, .05, M["luz_a"], "Y", 24, .01)
    for s in (-1, 1):
        tubo("perna", [(s * .8, .36, 1.1), (s * .9, .42, .45)], .045, M["ferro"])
        cilindro("roda", (s * 1.12, .48, .28), .28, .16, M["borracha"], "X", 32, .03)
        cilindro("aro", (s * 1.18, .48, .28), .16, .10, M["galv"], "X", 20, .01)
    caixa("chassi", (0, .48, .46), (2.0, .7, .14), M["amarelo"], .02)
    caixa("bateria", (0, .42, .66), (.8, .5, .34), M["ferro"], .03)


def poste_caido(M):
    """Fio com faísca: poste quebrado, transformador e cabo no chão."""
    conc = M["concreto"]
    tubo("toco", [(1.9, .4, 0), (1.86, .4, 1.0)], .15, conc)
    tubo("poste", [(1.86, .4, .95), (.2, 1.1, .75), (-1.6, 2.0, .42)], .12, conc)
    caixa("cruz", (-1.2, 1.7, .62), (.12, 1.7, .12), M["madeira"], .01, (.35, .1, .3))
    for i in range(3):
        cilindro("iso", (-1.25 + i * .06, 1.05 + i * .55, .60 + i * .12), .05, .14, M["cinza"], "Z", 16, .01)
    a = [(-1.2, 1.2, .55), (-.9, .5, .10), (-.4, .15, .03), (.2, .05, .03), (.7, .3, .03), (1.0, .1, .03), (.6, -.25, .03), (.1, -.15, .03), (-.5, -.4, .04), (-1.2, -.2, .06)]
    tubo("fio", a, .022, M["preto"])
    tubo("fio2", [(-1.3, 1.6, .6), (-1.6, .8, .06), (-1.1, .3, .03), (-.3, .5, .03), (.4, .7, .03), (1.2, .8, .03)], .018, M["preto"])


def pregos(M):
    for i in range(14):
        x = -3.25 + i * .5
        caixa("base", (x, .45, .05), (.46, .8, .05), M["preto_br"], .01)
        for j in range(3):
            for k in range(2):
                cilindro("p", (x - .12 + k * .24, .2 + j * .25, .15), .028, .18, M["cromo"], "Z", 10, 0, .002)
    for s in (-1, 1):
        caixa("luz", (s * 3.42, .45, .10), (.10, .3, .12), M["luz_a"], .02)


def luva_poste(M, h, x=0, y=.1, r=.055):
    cilindro("poste", (x, y, h / 2), r, h, M["galv"], "Z", 24, .004)


def placa(M, forma, larg, alt, z, dois=False):
    """Só o poste e o verso: a frente da placa é desenhada em SVG e colada depois."""
    if dois:
        for s in (-1, 1):
            luva_poste(M, z + alt * .3, s * larg * .32)
    else:
        luva_poste(M, z + alt * .3)


def poste_luz(M, h=9.0, braco=2.6):
    v = [(0, .1, 0), (0, .1, h - .8), (.3, .1, h - .25), (.9, .1, h), (braco, .1, h + .12)]
    conc = material("poste_c", (.36, .36, .35), .7)
    cilindro("p1", (0, .1, (h - .8) / 2), .14, h - .8, conc, "Z", 32, .004, .085)
    tubo("p2", v[1:], .05, M["galv"])
    caixa("cab", (braco + .3, .1, h + .10), (.75, .28, .12), M["ferro"], .04)
    caixa("led", (braco + .32, .1, h + .035), (.55, .20, .02), M["luz_b"], .005)
    caixa("cx", (0, 0, 1.2), (.22, .12, .4), M["galv"], .02)


def poste_madeira(M):
    cilindro("p", (0, .1, 4), .13, 8, M["madeira"], "Z", 24, .004, .09)
    caixa("c1", (0, .1, 7.4), (2.2, .12, .14), M["madeira"], .01)
    caixa("c2", (0, .1, 6.8), (1.5, .12, .12), M["madeira"], .01)
    for x in (-1, -.45, .45, 1):
        cilindro("i", (x, .1, 7.56), .05, .18, M["cinza"], "Z", 16, .01)
    cilindro("tr", (.36, .0, 6.0), .26, .75, M["galv"], "Z", 28, .03)


def biruta(M):
    luva_poste(M, 5.2, 0, .1, .06)
    v, f = [], []
    seg, n = 28, 10
    for i in range(n + 1):
        t = i / n
        r = .34 - .17 * t
        for j in range(seg):
            a = 2 * math.pi * j / seg
            v.append((t * 2.1, .1 + math.cos(a) * r, 5.0 - t * t * .35 + math.sin(a) * r))
    idx = []
    for i in range(n):
        for j in range(seg):
            k = (j + 1) % seg
            f.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k, i * seg + k))
            idx.append((i // 2) % 2)
    objeto("saco", v, f, [M["laranja"], M["branco"]], idx)


def helicoptero(M):
    tinta = material("heli", (.015, .017, .022), .3, verniz=.9)
    br = material("helib", (.60, .60, .60), .3, verniz=.9)
    est = []
    for y, w, h, z in ((0, .16, .18, 1.75), (.5, .5, .55, 1.6), (1.3, .86, .95, 1.42), (2.3, .92, 1.05, 1.36), (3.2, .74, .86, 1.26), (3.8, .34, .40, 1.12)):
        est.append((y, [(0, z - h), (w * .7, z - h * .85), (w, z - h * .2), (w * .92, z + h * .45), (w * .5, z + h * .88), (0, z + h)]))
    casco("cab", est, [tinta, M["vidro"], br], lambda e, k: 1 if e >= 3 and k in (2, 3, 4) else (2 if k == 1 else 0))
    cilindro("cauda", (0, -1.9, 1.95), .10, 4.2, tinta, "Y", 28, .02, .24)
    caixa("deriva", (0, -3.9, 2.45), (.08, .6, 1.1), br, .03, (-.3, 0, 0))
    caixa("estab", (0, -3.4, 2.05), (1.7, .35, .06), tinta, .02)
    cilindro("mastro", (0, 1.6, 2.6), .08, .5, M["ferro"], "Z", 20)
    for a in (.35, .35 + math.pi / 2):
        caixa("pa", (0, 1.6, 2.85), (8.4, .22, .03), M["preto"], .01, (0, 0, a))
    for s in (-1, 1):
        tubo("esqui", [(s * .85, -.2, -.05), (s * .85, 2.8, -.05), (s * .85, 3.2, .12)], .045, M["ferro"])
        for y in (.6, 2.3):
            tubo("sup", [(s * .85, y, -.05), (s * .45, y, .62)], .035, M["ferro"])
    cilindro("holo", (0, 2.9, .15), .20, .3, M["luz_b"], "Z", 28, .03)


def drone(M):
    caixa("c", (0, .5, .25), (.42, .5, .16), M["preto_br"], .06)
    for s in (-1, 1):
        for t in (-1, 1):
            tubo("b", [(s * .15, .5 + t * .15, .27), (s * .55, .5 + t * .5, .33)], .025, M["preto"])
            cilindro("m", (s * .55, .5 + t * .5, .35), .05, .1, M["cinza"], "Z", 16, .01)
            cilindro("h", (s * .55, .5 + t * .5, .41), .30, .008, material("helice", (.08, .08, .09), .3), "Z", 40)
    cilindro("cam", (0, .22, .15), .08, .1, M["luz_a"], "Y", 20, .02)


def janela(M, x, y, z, l, h, acesa=True):
    caixa("jm", (x, y, z), (l + .16, .08, h + .16), M["branco"], .01)
    caixa("jv", (x, y - .03, z), (l, .06, h), M["luz_b"] if acesa else M["vidro"], .005)
    caixa("jx", (x, y - .07, z), (.05, .03, h), M["branco"], .005)


def casa(M, k):
    par = [M["parede"], M["parede2"], M["parede3"]][k % 3]
    l, p, h = [(8, 6, 3.1), (9.5, 6, 3.3), (7, 6, 6.0)][k]
    caixa("base", (0, p / 2, .2), (l + .1, p + .1, .4), M["concreto"], .02)
    caixa("par", (0, p / 2, h / 2), (l, p, h), par, .02)
    # telhado de duas águas com cumeeira paralela à estrada
    e, alt = .6, 1.5
    v = [(-l / 2 - e, -e, h - .1), (l / 2 + e, -e, h - .1), (l / 2 + e, p + e, h - .1), (-l / 2 - e, p + e, h - .1), (-l / 2 - e, p / 2, h + alt), (l / 2 + e, p / 2, h + alt)]
    f = [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]
    ob = objeto("telhado", v, f, M["telha"], suave=False)
    ob.modifiers.new("s", "SOLIDIFY").thickness = .12
    caixa("porta", (-.4, -.02, 1.1), (.95, .10, 2.15), M["madeira"], .01)
    for x in ([-2.6, 1.7, 3.0] if k != 2 else [-2.2, 1.9]):
        janela(M, x, -.02, 1.55, 1.1, 1.05, x > 0)
    if k == 2:
        for x in (-2.2, 0, 2.0):
            janela(M, x, -.02, 4.5, 1.0, 1.15, x != 0)
        caixa("sacada", (0, -.45, 3.35), (l * .92, .9, .14), M["concreto"], .02)
        for i in range(17):
            tubo("g", [(-3 + i * .375, -.85, 3.4), (-3 + i * .375, -.85, 4.2)], .015, M["ferro"])
        tubo("g", [(-3, -.85, 4.2), (3, -.85, 4.2)], .025, M["ferro"])
    if k == 1:
        # varanda
        v = [(-l / 2 - .3, -2.2, 2.35), (l / 2 + .3, -2.2, 2.35), (l / 2 + .3, 0, 3.0), (-l / 2 - .3, 0, 3.0)]
        objeto("var", v, [(0, 1, 2, 3)], M["telha"]).modifiers.new("s", "SOLIDIFY").thickness = .1
        for x in (-4.6, -1.6, 1.6, 4.6):
            caixa("pil", (x, -2.1, 1.2), (.16, .16, 2.4), M["madeira"], .01)


def comercio(M):
    """Bar de beira de estrada, com toldo e letreiro sem marca."""
    l, p, h = 9, 6, 4.2
    caixa("par", (0, p / 2, h / 2), (l, p, h), M["parede3"], .02)
    caixa("plat", (0, -.02, h + .25), (l + .2, .3, .9), M["verde"], .03)
    caixa("let", (0, -.19, h + .25), (5.4, .06, .45), M["luz_a"], .02)
    for x in (-2.9, 0, 2.9):
        caixa("vao", (x, -.01, 1.35), (2.4, .1, 2.5), M["luz_b"], .01)
        caixa("bal", (x, -.10, .55), (2.4, .2, 1.05), M["madeira"], .02)
    v = [(-l / 2, -1.9, 2.65), (l / 2, -1.9, 2.65), (l / 2, 0, 3.35), (-l / 2, 0, 3.35)]
    objeto("toldo", v, [(0, 1, 2, 3)], listras(material("toldo", (1, 1, 1), .8), (.60, .58, .52), (.012, .16, .10), .9, .5, 0)).modifiers.new("s", "SOLIDIFY").thickness = .05
    for x in (-3.2, 2.2):
        caixa("mesa", (x, -2.4, .72), (.9, .7, .05), M["amarelo"], .01)
        for a in (-1, 1):
            tubo("pm", [(x + a * .3, -2.4, 0), (x - a * .3, -2.4, .72)], .02, M["amarelo"])
            caixa("cad", (x + a * .8, -2.4, .42), (.4, .4, .05), M["amarelo"], .01)
            caixa("enc", (x + a * .98, -2.4, .68), (.04, .4, .5), M["amarelo"], .01)


def posto(M):
    """Posto de combustível sem marca."""
    caixa("cob", (0, 4, 5.4), (15, 8, .75), M["branco"], .06)
    caixa("faixa", (0, 4, 5.4), (15.1, 8.1, .32), M["verde"], .05)
    for x in (-6, -2, 2, 6):
        caixa("forro", (x, 4, 5.0), (1.4, 1.4, .06), M["luz_b"], .01)
    for x in (-5, 5):
        caixa("pil", (x, 4, 2.5), (.45, .45, 5.0), M["branco"], .04)
    for x in (-3.4, 3.4):
        caixa("ilha", (x, 4, .1), (1.3, 3.4, .2), M["concreto"], .04)
        caixa("bomba", (x, 3.2, 1.1), (.9, .55, 1.9), M["amarelo"], .06)
        caixa("visor", (x, 2.9, 1.55), (.62, .05, .45), M["luz_b"], .01)
        tubo("mang", [(x + .47, 3.1, 1.5), (x + .7, 3.0, .7), (x + .5, 2.95, .35), (x + .47, 3.0, 1.0)], .035, M["preto"])
    caixa("loja", (0, 11, 1.9), (13, 5, 3.8), M["parede3"], .04)
    caixa("vit", (0, 8.45, 1.6), (9, .1, 2.4), M["luz_b"], .01)
    for i in range(6):
        caixa("cx", (-4.5 + i * 1.8, 8.38, 1.6), (.08, .08, 2.4), M["ferro"], .005)


def oficina(M):
    """Oficina relâmpago: pórtico de zinco por onde o carro passa ao lado."""
    for x in (-3.6, 3.6):
        for y in (.3, 5.7):
            caixa("pil", (x, y, 2.1), (.28, .28, 4.2), M["ferro"], .02)
    v = [(-4.2, -.4, 4.1), (4.2, -.4, 4.1), (4.2, 6.4, 4.1), (-4.2, 6.4, 4.1), (-4.2, 3, 5.3), (4.2, 3, 5.3)]
    objeto("t", v, [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)], M["zinco"], suave=False).modifiers.new("s", "SOLIDIFY").thickness = .08
    caixa("faixa", (0, -.45, 4.15), (8.3, .12, .55), M["listra"], .01)
    for x in (-2, 2):
        caixa("lum", (x, 1.5, 3.95), (1.6, .18, .1), M["luz_b"], .01)
    caixa("fundo", (3.75, 3, 2), (.1, 5.6, 4), M["zinco"], .01)
    for i in range(4):
        cilindro("pneu", (2.9, .7, .13 + i * .25), .34, .24, M["borracha"], "Z", 32, .05)
    caixa("arm", (2.9, 2.2, .8), (.9, .7, 1.6), M["pinca"], .03)
    for i in range(4):
        caixa("gav", (2.9, 1.84, .3 + i * .36), (.8, .03, .28), M["cinza"], .01)


def tunel(M):
    pass


def portico(M):
    """Pórtico verde sobre a estrada (a frente vem do SVG)."""
    for x in (-9.6, 9.6):
        caixa("pil", (x, .2, 3.3), (.35, .35, 6.6), M["galv"], .03)
    for z in (5.9, 6.6):
        caixa("viga", (0, .2, z), (19.4, .14, .14), M["galv"], .01)
    for i in range(24):
        x = -9.4 + i * .8
        tubo("d", [(x, .2, 5.9), (x + .8 * (1 if i % 2 else 1), .2, 6.6 if i % 2 else 5.9)], .035, M["galv"])
        tubo("d", [(x, .2, 5.9 if i % 2 else 6.6), (x + .8, .2, 6.6 if i % 2 else 5.9)], .03, M["galv"])


def torre(M):
    """Pilar estaiado da ponte."""
    for s in (-1, 1):
        caixa("perna", (s * 10.4, .8, 10), (1.0, 1.4, 20), M["concreto"], .08, afunila=(.7, .8))
    for z in (6.8, 14.5, 19.5):
        caixa("viga", (0, .8, z), (20.6, .9, .9), M["concreto"], .06)
    for s in (-1, 1):
        caixa("luzv", (s * 10.4, .8, 20.2), (.3, .3, .35), M["lanterna"], .05)


def cruz_faixas(M):
    pass


ITENS = {
    # nome: (função, largura, altura, px por metro, distância, extra abaixo, extra dos lados)
    "cone": (cone, .5, .8, 170, 12), "barreira": (barreira, 3.1, 1.05, 140, 12), "cavalete": (cavalete, 2.5, 1.4, 140, 12),
    "tronco": (tronco, 3.9, 1.6, 130, 12), "pedra_0": (lambda M: pedra(M, 0), 2.6, 1.7, 130, 12), "pedra_1": (lambda M: pedra(M, 1), 2.6, 1.5, 130, 12),
    "pedra_2": (lambda M: pedra(M, 2), 2.6, 2.0, 130, 12), "caixa": (caixote, 1.45, 1.4, 150, 12), "rampa": (rampa, 3.3, 1.6, 130, 12),
    "setaobra": (seta_obra, 2.8, 2.6, 130, 12), "fio": (poste_caido, 5.0, 1.8, 110, 12), "pregos": (pregos, 7.2, .5, 110, 12),
    "poste": (poste_luz, 7.4, 9.5, 46, 16), "poste_mad": (poste_madeira, 2.5, 8.2, 60, 16), "biruta": (biruta, 4.8, 5.8, 70, 14),
    "helicoptero": (helicoptero, 8.8, 3.6, 60, 22), "drone": (drone, 1.9, .8, 170, 12),
    "casa_0": (lambda M: casa(M, 0), 10.4, 5.2, 46, 26), "casa_1": (lambda M: casa(M, 1), 12.4, 5.4, 46, 26), "casa_2": (lambda M: casa(M, 2), 9.4, 8.2, 46, 26),
    "bar": (comercio, 10.4, 5.5, 46, 26), "posto": (posto, 17, 6.4, 40, 30), "oficina": (oficina, 9.2, 5.8, 60, 14),
    "portico": (portico, 20.4, 7.2, 46, 20), "torre": (torre, 24, 22, 26, 34),
}


def main():
    pasta = sys.argv[1]
    quais = sys.argv[2].split(",") if len(sys.argv) > 2 else list(ITENS)
    am = int(sys.argv[3]) if len(sys.argv) > 3 else 32
    os.makedirs(pasta, exist_ok=True)
    for q in quais:
        f, larg, alt, ppm, dist = ITENS[q]
        limpar()
        cam = preparar_render(am)
        luz_padrao()
        f(M_())
        baixo = max(.25, min(1.2, 3 * larg / dist * .12))
        if q == "helicoptero":
            baixo = .8
        J = (-larg / 2 - .15, larg / 2 + .15, baixo, alt)
        camera_jogo(cam, dist, 3.1 if q != "helicoptero" else -7.0, ppm, J)
        render(f"{pasta}/o_{q}.png")
        s = bpy.context.scene
        json.dump({f"o_{q}": {"ppm": ppm, "ax": -J[0] * ppm, "ay": J[3] * ppm, "w": s.render.resolution_x, "h": s.render.resolution_y}},
                  open(f"{pasta}/meta_o_{q}.json", "w"))
    print("PRONTO")


if __name__ == "__main__":
    main()
