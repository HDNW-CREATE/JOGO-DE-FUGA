"""Fundos panorâmicos (360 graus, sem emenda) dos quatro trechos, em três camadas cada.

Uso: python fundos.py pasta [trecho_camada,...] [amostras] [largura]
  trecho: cerrado serra mata cidade    camada: longe meio perto
"""
import json
import os
import sys
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from base import *
from objetos import folhas, folha_mat, novo

GRAUS = {"longe": 26.4, "meio": 19.3, "perto": 17.6}  # altura visível de cada camada
ABAIXO = 1.5


# ------------------------------------------------------------ ruído em grade
def _hash(ix, iy, s):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + s * 974711) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / 0xFFFFFF


def ruido(x, y, s=0):
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    ux, uy = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    a, b = _hash(ix, iy, s), _hash(ix + 1, iy, s)
    c, d = _hash(ix, iy + 1, s), _hash(ix + 1, iy + 1, s)
    return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy


def fbm(x, y, s=0, o=6, g=.5):
    v, a, t = 0, 1, 0
    for i in range(o):
        v = v + a * ruido(x * 2 ** i + i * 17.3, y * 2 ** i - i * 9.1, s + i)
        t += a
        a *= g
    return v / t


def crista(x, y, s=0, o=6):
    v, a, t = 0, 1, 0
    for i in range(o):
        n = 1 - np.abs(ruido(x * 2 ** i + i * 7.7, y * 2 ** i + i * 3.3, s + i) * 2 - 1)
        v = v + a * n * n
        t += a
        a *= .5
    return v / t


def terreno(alt_fn, r0, r1, nr, na, mat, a0=0, a1=2 * math.pi):
    ang = np.linspace(a0, a1, na, endpoint=abs(a1 - a0 - 2 * math.pi) > 1e-6)
    t = np.linspace(0, 1, nr)
    ra = r0 * (r1 / r0) ** t
    R, A = np.meshgrid(ra, ang, indexing="ij")
    X, Y = np.sin(A) * R, np.cos(A) * R
    Z = alt_fn(X, Y, R)
    v = np.stack([X, Y, Z], -1).reshape(-1, 3)
    i = np.arange(nr - 1)[:, None] * na + np.arange(na)[None]
    j = np.arange(nr - 1)[:, None] * na + (np.arange(na)[None] + 1) % na
    f = np.stack([i, j, j + na, i + na], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("terreno")
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, 4))
    me.polygons.foreach_set("loop_total", np.full(len(f), 4))
    me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
    me.update()
    ob = bpy.data.objects.new("terreno", me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def mat_terra(nome, plano, encosta, paredao, escala=.004, camadas=True, corte=(.55, .82)):
    """Cor pela inclinação: plano = vegetação, íngreme = rocha com camadas horizontais."""
    m = material(nome, plano[0], .95, spec=.05)
    n, l, bs = nos(m)
    g = n.new("ShaderNodeNewGeometry")
    sp = n.new("ShaderNodeSeparateXYZ")
    l.new(g.outputs["Normal"], sp.inputs[0])
    po = n.new("ShaderNodeSeparateXYZ")
    l.new(g.outputs["Position"], po.inputs[0])
    def tex(e, d=8):
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = e
        t.inputs["Detail"].default_value = d
        l.new(g.outputs["Position"], t.inputs["Vector"])
        r = n.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value = .36
        r.inputs["From Max"].default_value = .64
        l.new(t.outputs[0], r.inputs["Value"])
        return r.outputs["Result"]
    veg = mistura(m, tex(escala * 3), plano[0], plano[1])
    enc = mistura(m, tex(escala * 5), encosta[0], encosta[1])
    par = mistura(m, tex(escala * 4), paredao[0], paredao[1])
    if camadas:
        s = math_no(m, "SINE", math_no(m, "ADD", math_no(m, "MULTIPLY", po.outputs[2], escala * 30), math_no(m, "MULTIPLY", tex(escala), 3.0)))
        par = mistura(m, math_no(m, "MULTIPLY_ADD", s, .22, .25), par, tuple(c * .45 for c in paredao[1]))
    def degrau(a, b):
        r = n.new("ShaderNodeMapRange")
        r.interpolation_type = "SMOOTHSTEP"
        r.inputs["From Min"].default_value = a
        r.inputs["From Max"].default_value = b
        l.new(math_no(m, "ADD", sp.outputs[2], math_no(m, "MULTIPLY_ADD", tex(escala * 8), .16, -.08)), r.inputs["Value"])
        return r.outputs["Result"]
    c = mistura(m, degrau(corte[0], corte[0] + .12), par, enc)
    c = mistura(m, degrau(corte[1], corte[1] + .10), c, veg)
    l.new(c, bs.inputs["Base Color"])
    bp = n.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = .8
    bp.inputs["Distance"].default_value = .05 / escala
    t = n.new("ShaderNodeTexNoise")
    t.inputs["Scale"].default_value = escala * 14
    t.inputs["Detail"].default_value = 8
    l.new(g.outputs["Position"], t.inputs["Vector"])
    l.new(t.outputs[0], bp.inputs["Height"])
    l.new(bp.outputs[0], bs.inputs["Normal"])
    return m


# --------------------------------------------------------------- vegetação
def arvore_malha(nome, alt, raio, cor, forma="bola", qtd=420, tam=.5, tronco=(.12, .08, .05), semente=1):
    r = np.random.default_rng(semente)
    if forma == "bola":
        c = [(r.uniform(-.5, .5) * raio, r.uniform(-.5, .5) * raio, alt - raio * r.uniform(.5, 1.1)) for _ in range(6)]
        o = folhas(c, raio * .62, qtd, cor, tam, .8, 1.4, semente, .4)
    elif forma == "taca":
        c = []
        for k in range(26):
            a = k * 2.4
            q = raio * (.35 + .65 * (k % 3) / 2)
            c.append((math.cos(a) * q, math.sin(a) * q, alt - .6 - (k % 4) * .45))
        o = folhas(c, .8, qtd, cor, tam, .55, 1.6, semente, .2)
    else:
        c = [(0, 0, alt * (.45 + .1 * k)) for k in range(6)]
        o = folhas(c, raio * .7, qtd, cor, tam, 1.2, 2.0, semente, .3)
    bpy.context.scene.collection.objects.unlink(o)
    me = o.data
    # tronco simples, juntado na malha
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    w = max(.22, raio * .085)
    base = len(bm.verts)
    vs = [bm.verts.new((math.cos(a) * w * k, math.sin(a) * w * k, z)) for z, k in ((-1, 1.2), (alt * .8, .6)) for a in (0, 1.57, 3.14, 4.71)]
    me.materials.append(material("tronco_" + nome, tronco, .9))
    for i in range(4):
        fc = bm.faces.new((vs[i], vs[(i + 1) % 4], vs[(i + 1) % 4 + 4], vs[i + 4]))
        fc.material_index = 1
    bm.to_mesh(me)
    bm.free()
    return me


def plantar(malhas, alt_fn, r0, r1, qtd, semente, escala=(.7, 1.3), regra=None):
    r = np.random.default_rng(semente)
    a = r.uniform(0, 2 * math.pi, qtd)
    d = np.sqrt(r.uniform(r0 * r0, r1 * r1, qtd))
    X, Y = np.sin(a) * d, np.cos(a) * d
    Z = alt_fn(X, Y, d)
    usa = np.ones(qtd, bool) if regra is None else regra(X, Y, Z, d, r)
    col = bpy.context.scene.collection
    for i in np.nonzero(usa)[0]:
        o = bpy.data.objects.new("a", malhas[int(r.integers(0, len(malhas)))])
        o.location = (X[i], Y[i], Z[i])
        o.rotation_euler = (0, 0, float(r.uniform(0, 6.28)))
        e = float(r.uniform(*escala))
        o.scale = (e, e, e * float(r.uniform(.9, 1.15)))
        col.objects.link(o)


# ----------------------------------------------------------------- cenários
def S(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mesas(x, y, s, f, alto, limiar=.52, quebra=.035):
    """Chapada: planalto com paredão e tálus."""
    n = fbm(x * f, y * f, s, 6, .48) + (crista(x * f * 5, y * f * 5, s + 9, 4) - .5) * .05
    par = S(limiar, limiar + quebra, n)
    par2 = S(limiar + .09, limiar + .09 + quebra * .8, n)
    talus = S(limiar - .16, limiar + .01, n)
    return alto * (talus ** 1.6 * .34 + par * .42 + par2 * .24) + fbm(x * f * 9, y * f * 9, s + 3, 4) * alto * .05


def cerrado_longe():
    m = mat_terra("c1", ((.20, .19, .075), (.30, .24, .10)), ((.24, .17, .08), (.17, .17, .06)), ((.46, .20, .09), (.30, .12, .06)), .0016)
    terreno(lambda x, y, r: mesas(x, y, 5, .00036, 1400) * S(2500, 5200, r) - 40, 1500, 14000, 420, 3000, m)


def cerrado_meio():
    m = mat_terra("c2", ((.27, .21, .075), (.36, .27, .10)), ((.17, .18, .05), (.24, .20, .07)), ((.36, .15, .07), (.26, .11, .05)), .012, False, (.4, .6))
    h = lambda x, y, r: fbm(x * .0022, y * .0022, 21, 6) * 210 * S(300, 1700, r) - 58
    terreno(h, 220, 2600, 300, 2400, m)
    f = [folha_mat("fc1", (.10, .13, .03), (.22, .24, .06)), folha_mat("fc2", (.07, .11, .025), (.17, .20, .05)), folha_mat("fc3", (.70, .40, .01), (.92, .62, .03), .45)]
    arv = [arvore_malha("a", 5.5, 3.2, f[0], semente=1), arvore_malha("b", 4.2, 2.6, f[1], semente=2), arvore_malha("c", 6.5, 3.4, f[1], semente=3)]
    plantar(arv * 6 + [arvore_malha("i", 7, 3.4, f[2], semente=4)], h, 420, 2300, 5200, 3, (.8, 1.7), lambda x, y, z, d, r: fbm(x * .006, y * .006, 5, 3) + r.random(len(x)) * .25 > .55)


def cerrado_perto():
    m = mat_terra("c3", ((.33, .25, .09), (.42, .32, .13)), ((.27, .22, .08), (.2, .2, .06)), ((.4, .17, .08), (.3, .12, .05)), .05, False, (.2, .4))
    h = lambda x, y, r: fbm(x * .012, y * .012, 31, 4) * 7 - 5
    terreno(h, 40, 420, 90, 900, m)
    f = [folha_mat("fc1", (.10, .13, .03), (.24, .26, .07)), folha_mat("fc2", (.07, .11, .025), (.19, .22, .055)), folha_mat("fc3", (.75, .43, .01), (.96, .68, .03), .45), folha_mat("fc4", (.45, .08, .26), (.7, .25, .48), .45)]
    arv = [arvore_malha("a", 6, 3.4, f[0], qtd=1500, tam=.34, semente=1), arvore_malha("b", 4.6, 3.0, f[1], qtd=1300, tam=.34, semente=2),
           arvore_malha("c", 7.4, 3.8, f[1], qtd=1700, tam=.36, semente=3), arvore_malha("d", 2.2, 1.9, f[0], qtd=800, tam=.26, semente=6)]
    plantar(arv * 3 + [arvore_malha("i", 8, 3.8, f[2], qtd=2200, tam=.26, semente=4), arvore_malha("r", 7.5, 3.4, f[3], qtd=2000, tam=.26, semente=5)], h, 95, 400, 1100, 3, (.75, 1.35))


def serra_longe():
    m = mat_terra("s1", ((.075, .13, .045), (.14, .17, .06)), ((.06, .10, .035), (.11, .13, .05)), ((.34, .22, .15), (.20, .14, .10)), .0020)
    def h(x, y, r):
        return (mesas(x, y, 14, .00040, 1750, .50, .03) + crista(x * .0009, y * .0009, 3, 6) * 420) * S(2000, 4300, r) - 120
    terreno(h, 1300, 11000, 520, 3600, m)


def serra_meio():
    m = mat_terra("s2", ((.055, .105, .03), (.11, .15, .045)), ((.05, .09, .028), (.10, .12, .04)), ((.27, .19, .13), (.17, .12, .085)), .010, True, (.50, .66))
    h = lambda x, y, r: (crista(x * .0017, y * .0017, 41, 6) * 330 + fbm(x * .004, y * .004, 8, 5) * 70) * S(260, 1300, r) - 70
    terreno(h, 200, 2300, 380, 2800, m)
    f = [folha_mat("fs1", (.03, .07, .015), (.11, .17, .04)), folha_mat("fs2", (.02, .05, .015), (.07, .13, .035))]
    arv = [arvore_malha("a", 9, 4.0, f[0], semente=1), arvore_malha("b", 11, 4.4, f[1], semente=2), arvore_malha("p", 15, 4.6, f[1], "taca", semente=3)]
    plantar(arv[:2] * 4 + arv[2:], h, 380, 1900, 9000, 5, (.8, 1.5), lambda x, y, z, d, r: fbm(x * .005, y * .005, 6, 3) + r.random(len(x)) * .2 > .50)


def serra_perto():
    m = mat_terra("s3", ((.09, .13, .035), (.17, .19, .06)), ((.08, .11, .03), (.15, .16, .05)), ((.27, .19, .13), (.17, .12, .085)), .05, False, (.4, .6))
    h = lambda x, y, r: fbm(x * .010, y * .010, 51, 5) * 26 * S(60, 300, r) - 10
    terreno(h, 45, 480, 120, 1100, m)
    f = [folha_mat("fs1", (.03, .07, .015), (.12, .18, .04)), folha_mat("fs2", (.018, .045, .014), (.065, .12, .033))]
    arv = [arvore_malha("a", 8, 3.6, f[0], qtd=1700, tam=.34, semente=1), arvore_malha("p", 14, 4.4, f[1], "taca", 2600, .30, semente=3), arvore_malha("e", 13, 2.4, f[0], "coluna", 1800, .34, (.4, .36, .3), 4),
           arvore_malha("d", 2.4, 2.0, f[0], qtd=800, tam=.26, semente=6)]
    plantar(arv + [arv[0]] * 3 + [arv[3]] * 3, h, 100, 440, 2600, 8, (.75, 1.3))


def mata_longe():
    m = mat_terra("m1", ((.025, .06, .022), (.06, .10, .035)), ((.022, .055, .02), (.055, .09, .032)), ((.11, .11, .09), (.07, .07, .06)), .004, False, (.30, .45))
    h = lambda x, y, r: (crista(x * .00055, y * .00055, 61, 7) * 1150 + fbm(x * .008, y * .008, 9, 4) * 60) * S(1500, 3600, r) - 120
    terreno(h, 1100, 9000, 460, 3400, m)


def mata_meio():
    m = mat_terra("m2", ((.022, .05, .016), (.05, .09, .028)), ((.022, .05, .016), (.05, .08, .025)), ((.1, .09, .07), (.07, .06, .05)), .012, False, (.2, .3))
    h = lambda x, y, r: fbm(x * .0026, y * .0026, 71, 5) * 230 * S(150, 1100, r) - 55
    terreno(h, 180, 1700, 240, 1800, m)
    f = [folha_mat("fm1", (.018, .05, .012), (.075, .14, .03)), folha_mat("fm2", (.03, .065, .015), (.11, .17, .045)), folha_mat("fm3", (.05, .09, .03), (.19, .24, .10))]
    arv = [arvore_malha("a", 13, 5.4, f[0], semente=1, tam=.8), arvore_malha("b", 16, 6.0, f[1], semente=2, tam=.8), arvore_malha("c", 12, 4.6, f[2], semente=3, tam=.9)]
    plantar(arv + arv[:2] * 2, h, 300, 1450, 12000, 9, (.7, 1.45))


def mata_perto():
    m = mat_terra("m3", ((.03, .05, .016), (.06, .09, .03)), ((.03, .05, .016), (.06, .08, .03)), ((.1, .08, .06), (.07, .06, .05)), .05, False, (.2, .3))
    h = lambda x, y, r: fbm(x * .010, y * .010, 81, 4) * 12 - 6
    terreno(h, 40, 420, 90, 900, m)
    f = [folha_mat("fm1", (.018, .05, .012), (.08, .15, .033)), folha_mat("fm2", (.03, .065, .015), (.12, .19, .05)), folha_mat("fm3", (.05, .09, .03), (.22, .28, .12))]
    arv = [arvore_malha("a", 13, 4.8, f[0], qtd=2200, tam=.42, semente=1), arvore_malha("b", 17, 5.4, f[1], qtd=2400, tam=.44, semente=2), arvore_malha("c", 14, 3.6, f[2], "taca", 700, .8, (.42, .4, .36), 3),
           arvore_malha("d", 4, 3.0, f[0], qtd=1200, tam=.4, semente=6), arvore_malha("e", 18, 2.8, f[1], "coluna", 1800, .4, (.35, .32, .28), 4)]
    plantar(arv + [arv[0], arv[1]] + [arv[3]] * 4, h, 95, 380, 3200, 8, (.75, 1.25))


def cidade_longe():
    m = mat_terra("k1", ((.05, .08, .035), (.09, .11, .05)), ((.05, .08, .035), (.09, .10, .05)), ((.2, .15, .11), (.13, .1, .08)), .003, False, (.3, .45))
    h = lambda x, y, r: (crista(x * .0004, y * .0004, 91, 7) * 800) * S(2500, 5000, r) - 130
    terreno(h, 1800, 12000, 380, 3000, m)


def janelas_mat(nome, parede, densidade, cor=(1.0, .62, .26), forca=3.0, passo=(3.0, 3.2)):
    m = material(nome, parede, .8)
    n, l, bs = nos(m)
    g = n.new("ShaderNodeNewGeometry")
    p = n.new("ShaderNodeSeparateXYZ")
    l.new(g.outputs["Position"], p.inputs[0])
    nn = n.new("ShaderNodeSeparateXYZ")
    l.new(g.outputs["Normal"], nn.inputs[0])
    lado = math_no(m, "GREATER_THAN", math_no(m, "ABSOLUTE", nn.outputs[0]), .7)
    h = math_no(m, "ADD", math_no(m, "MULTIPLY", p.outputs[1], lado), math_no(m, "MULTIPLY", p.outputs[0], math_no(m, "SUBTRACT", 1.0, lado)))
    u, v = math_no(m, "DIVIDE", math_no(m, "ADD", h, 5000.0), passo[0]), math_no(m, "DIVIDE", math_no(m, "ADD", p.outputs[2], 100.0), passo[1])
    jan = math_no(m, "MULTIPLY", faixa(m, math_no(m, "FRACT", u), .28, .74, .02), faixa(m, math_no(m, "FRACT", v), .32, .74, .02))
    jan = math_no(m, "MULTIPLY", jan, math_no(m, "LESS_THAN", math_no(m, "ABSOLUTE", nn.outputs[2]), .5))
    wn = n.new("ShaderNodeTexWhiteNoise")
    wn.noise_dimensions = "3D"
    cb = n.new("ShaderNodeCombineXYZ")
    oi = n.new("ShaderNodeObjectInfo")
    l.new(math_no(m, "FLOOR", u), cb.inputs[0])
    l.new(math_no(m, "FLOOR", v), cb.inputs[1])
    l.new(math_no(m, "MULTIPLY", oi.outputs["Random"], 91.0), cb.inputs[2])
    l.new(cb.outputs[0], wn.inputs["Vector"])
    ac = math_no(m, "LESS_THAN", wn.outputs["Value"], densidade)
    l.new(math_no(m, "MULTIPLY", math_no(m, "MULTIPLY", jan, ac), forca), bs.inputs["Emission Strength"])
    bs.inputs["Emission Color"].default_value = (*cor, 1)
    l.new(mistura(m, jan, parede, (.012, .014, .02)), bs.inputs["Base Color"])
    return m


def luzes_rua(h, r0, r1, qtd, semente, tam):
    r = np.random.default_rng(semente)
    m = [material("lr1", (0, 0, 0), .5, emissao=(1, .58, .22), forca=9), material("lr2", (0, 0, 0), .5, emissao=(.85, .92, 1), forca=8)]
    malhas = []
    for k in range(2):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=tam)
        o = bpy.context.object
        o.data.materials.append(m[k])
        malhas.append(o.data)
        bpy.data.objects.remove(o)
    a = r.uniform(0, 2 * math.pi, qtd)
    d = r.uniform(r0, r1, qtd)
    X, Y = np.sin(a) * d, np.cos(a) * d
    Z = h(X, Y, d) + r.uniform(4, 9, qtd)
    for i in range(qtd):
        o = bpy.data.objects.new("l", malhas[0 if r.random() < .75 else 1])
        o.location = (X[i], Y[i], Z[i])
        bpy.context.scene.collection.objects.link(o)


def cidade_meio():
    m = mat_terra("k2", ((.05, .075, .03), (.09, .11, .05)), ((.05, .08, .035), (.09, .10, .05)), ((.2, .15, .11), (.13, .1, .08)), .012, False, (.3, .45))
    h = lambda x, y, r: fbm(x * .0022, y * .0022, 95, 5) * 200 * S(400, 1700, r) - 52
    terreno(h, 250, 2500, 220, 1800, m)
    luzes_rua(h, 700, 1900, 1500, 3, 1.5)
    casas(h, 600, 1700, 900, 4, (9, 16), (4, 9))


def casas(h, r0, r1, qtd, semente, larg, alt, predios=0):
    r = np.random.default_rng(semente)
    mats = [janelas_mat("j1", (.30, .26, .20), .34), janelas_mat("j2", (.22, .25, .27), .28, (1, .82, .55)), janelas_mat("j3", (.34, .30, .26), .30, (.9, .92, 1.0), 2.4)]
    telha = material("telha_f", (.17, .06, .035), .9)
    ops = []
    for i in range(qtd):
        a, d = r.uniform(0, 6.283), r.uniform(r0, r1)
        x, y = math.sin(a) * d, math.cos(a) * d
        z = float(h(np.array([x]), np.array([y]), np.array([d]))[0])
        l, p = r.uniform(*larg), r.uniform(*larg)
        alto = r.uniform(*alt) if i >= predios else r.uniform(16, 34)
        ob = caixa("c", (x, y, z + alto / 2 - 1), (l, p, alto + 2), mats[int(r.integers(0, 3))], 0, (0, 0, -a + r.uniform(-.25, .25)))
        if alto < 10:
            v = [(-l / 2 - .5, -p / 2 - .5, 0), (l / 2 + .5, -p / 2 - .5, 0), (l / 2 + .5, p / 2 + .5, 0), (-l / 2 - .5, p / 2 + .5, 0), (-l / 2 - .5, 0, 2.2), (l / 2 + .5, 0, 2.2)]
            t = objeto("t", v, [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)], telha, suave=False)
            t.location = (x, y, z + alto)
            t.rotation_euler = ob.rotation_euler
    return ops


def cidade_perto():
    m = mat_terra("k3", ((.06, .08, .035), (.10, .11, .05)), ((.05, .08, .035), (.09, .10, .05)), ((.2, .15, .11), (.13, .1, .08)), .05, False, (.3, .45))
    h = lambda x, y, r: fbm(x * .006, y * .006, 97, 4) * 14 * S(80, 400, r) - 6
    terreno(h, 45, 600, 90, 900, m)
    casas(h, 170, 520, 420, 5, (8, 15), (4, 9.5), 60)
    # torre da igreja: ponto de referência da cidadezinha
    ig = janelas_mat("ig", (.55, .50, .42), .5, (1, .75, .4), 3, (4, 6))
    for a, d in ((.9, 260), (3.9, 300)):
        x, y = math.sin(a) * d, math.cos(a) * d
        caixa("ig", (x, y, 10), (7, 7, 26), ig, 0, (0, 0, -a))
        cilindro("igt", (x, y, 27.5), 5.2, 9, material("telha_f", (.17, .06, .035), .9), "Z", 4, .01, .05)
    luzes_rua(h, 130, 520, 420, 6, .42)
    f = [folha_mat("fk1", (.02, .05, .014), (.08, .14, .035))]
    plantar([arvore_malha("a", 8, 3.4, f[0], qtd=1500, tam=.36, semente=1), arvore_malha("b", 5, 2.6, f[0], qtd=1200, tam=.34, semente=2)], h, 100, 420, 380, 8, (.8, 1.4))


def main():
    pasta = sys.argv[1]
    todos = [f"{t}_{c}" for t in ("cerrado", "serra", "mata", "cidade") for c in ("longe", "meio", "perto")]
    quais = sys.argv[2].split(",") if len(sys.argv) > 2 and sys.argv[2] != "todos" else todos
    am = int(sys.argv[3]) if len(sys.argv) > 3 else 24
    L = int(sys.argv[4]) if len(sys.argv) > 4 else 4096
    os.makedirs(pasta, exist_ok=True)
    for q in quais:
        limpar()
        cam = preparar_render(am)
        w = bpy.data.worlds.new("w")
        bpy.context.scene.world = w
        w.use_nodes = True
        bg = w.node_tree.nodes["Background"]
        noite = q.startswith("cidade")
        bg.inputs["Color"].default_value = (.42, .50, .66, 1)
        bg.inputs["Strength"].default_value = .75 if not noite else .30
        li = bpy.data.lights.new("sol", "SUN")
        li.energy = 3.4 if not noite else .45
        li.angle = math.radians(4)
        li.color = (1, .93, .82) if not noite else (.55, .68, 1)
        so = bpy.data.objects.new("sol", li)
        bpy.context.scene.collection.objects.link(so)
        # a luz vem sempre do lado direito da tela: um sol por quadrante daria emenda, então ele fica alto e lateral
        so.rotation_euler = Vector((-.80, .15, -.52)).to_track_quat("-Z", "Y").to_euler()
        globals()[q]()
        cd = cam.data
        cd.type = "PANO"
        alvo = cd if hasattr(cd, "panorama_type") else cd.cycles
        alvo.panorama_type = "EQUIRECTANGULAR"
        gr = GRAUS[q.split("_")[1]]
        alvo.latitude_min, alvo.latitude_max = math.radians(-ABAIXO), math.radians(gr - ABAIXO)
        alvo.longitude_min, alvo.longitude_max = -math.pi, math.pi
        cd.clip_end = 60000
        cam.location = (0, 0, 6)
        cam.rotation_euler = (math.pi / 2, 0, 0)
        s = bpy.context.scene
        s.render.resolution_x, s.render.resolution_y = L, round(L * gr / 360)
        render(f"{pasta}/f_{q}.png")
    print("PRONTO")


if __name__ == "__main__":
    main()
