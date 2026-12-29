"""Modelos simples dos dois carros principais, usados apenas para fotografar sprites.

O desenho segue as imagens em arte-original/: cupê laranja com faixas pretas e
sedã interceptador preto e branco. Não há marca nem brasão.
"""
import math
import bpy
import numpy as np
from base import *

LARANJA = (0.93, 0.155, 0.006)
R_RODA = 0.36
EIXO_T, EIXO_D = -1.58, 1.38


def mats_comuns():
    return {
        "preto": material("preto_fosco", (0.012, 0.012, 0.013), 0.45, spec=0.35),
        "preto_br": material("preto_brilho", (0.008, 0.008, 0.009), 0.18, verniz=0.6),
        "vidro": material("vidro", (0.010, 0.012, 0.015), 0.07, spec=0.9, verniz=0.4),
        "borracha": material("borracha", (0.018, 0.018, 0.019), 0.88, spec=0.25),
        "aro": material("aro", (0.035, 0.035, 0.038), 0.32, 0.7),
        "cromo": material("cromo", (0.55, 0.55, 0.57), 0.18, 1.0),
        "pinca": material("pinca", (0.55, 0.01, 0.008), 0.35, verniz=0.5),
        "lente": material("lente_verm", (0.16, 0.004, 0.004), 0.12, verniz=1.0),
        "lanterna": material("lanterna", (0.5, 0.01, 0.01), 0.2, emissao=(1.0, 0.03, 0.02), forca=0.0),
        "farol": material("farol", (0.75, 0.8, 0.85), 0.2, emissao=(0.8, 0.92, 1.0), forca=0.0),
        "cinza": material("cinza", (0.16, 0.16, 0.17), 0.5, 0.5),
        "fundo": material("fundo_caixa", (0.004, 0.004, 0.004), 0.95, spec=0.05),
    }


def pintura_cupe():
    m = material("pintura", LARANJA, 0.30, verniz=1.0)
    n, l, b = nos(m)
    if m.get("pronto"):
        return m
    x, y, z, obj = coords(m)
    ax = math_no(m, "ABSOLUTE", x)
    f = math_no(m, "MULTIPLY", faixa(m, ax, 0.055, 0.345), faixa(m, z, 0.86, 9.0))
    frente = faixa(m, y, 0.0, 9.0)
    f = math_no(m, "MAXIMUM", f, math_no(m, "MULTIPLY", faixa(m, ax, 0.055, 0.345), frente))
    cor = mistura(m, f, LARANJA, (0.010, 0.010, 0.011))
    l.new(cor, b.inputs["Base Color"])
    m["pronto"] = 1
    return m


def pintura_lisa(nome, cor, rug=0.30):
    return material(nome, cor, rug, verniz=1.0)


def roda(nome, centro, lado, M, tipo, giro=0.0, larg=0.30, raio=R_RODA, pai=None):
    """Pneu com blocos na banda de rodagem + aro. lado: -1 esquerda, 1 direita."""
    e = bpy.data.objects.new(nome, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = pai
    e.location = centro
    # pneu: perfil girado em torno do eixo X
    perfil = [(-larg / 2 + .02, raio * .66), (-larg / 2, raio * .74), (-larg / 2, raio * .90), (-larg / 2 + .035, raio * .985),
              (-.055, raio), (-.045, raio * .975), (-.03, raio), (.03, raio), (.045, raio * .975), (.055, raio),
              (larg / 2 - .035, raio * .985), (larg / 2, raio * .90), (larg / 2, raio * .74), (larg / 2 - .02, raio * .66)]
    seg = 72
    v, f = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg + giro
        sulco = 0.972 if (i % 3 == 0) else 1.0
        for j, (px, pr) in enumerate(perfil):
            r = pr * (sulco if 3 <= j <= 10 and j not in (5, 6, 7, 8) else 1)
            v.append((px, math.cos(a) * r, math.sin(a) * r))
    n = len(perfil)
    for i in range(seg):
        k = (i + 1) % seg
        for j in range(n - 1):
            f.append((i * n + j, i * n + j + 1, k * n + j + 1, k * n + j))
    objeto(nome + "_pneu", v, f, M["borracha"], suave=False, pai=e)
    s = lado
    cx = s * (larg / 2 - 0.03)
    d = cilindro(nome + "_fundo", (cx - s * .10, 0, 0), raio * .66, .02, M["fundo"], pai=e)
    aro = objeto_anel(nome + "_aro", raio * .60, raio * .69, 0.05, M["aro"], e, cx + s * .012)
    if tipo == "Y":
        for i in range(5):
            a = 2 * math.pi * i / 5 + giro
            for d1, r0, r1, w in ((0, .05, raio * .36, .05), (.24, raio * .33, raio * .64, .032), (-.24, raio * .33, raio * .64, .032)):
                p0 = (math.cos(a) * r0, math.sin(a) * r0)
                p1 = (math.cos(a + d1) * r1, math.sin(a + d1) * r1)
                barra(nome + "_raio", (cx, *p0), (cx + s * .005, *p1), w, .04, M["aro"], e)
        cilindro(nome + "_cubo", (cx + s * .012, 0, 0), .05, .05, M["preto_br"], pai=e)
        cilindro(nome + "_disco", (cx - s * .07, 0, 0), raio * .52, .02, M["cinza"], pai=e)
        caixa(nome + "_pinca", (cx - s * .045, .0 + raio * .36, .05), (.05, .09, .17), M["pinca"], .015, pai=e)
    else:
        cilindro(nome + "_prato", (cx - s * .015, 0, 0), raio * .62, .03, M["aro"], pai=e)
        for i in range(10):
            a = 2 * math.pi * i / 10 + giro
            cilindro(nome + "_furo", (cx + s * .002, math.cos(a) * raio * .45, math.sin(a) * raio * .45), .030, .02, M["fundo"], pai=e, seg=16)
        cilindro(nome + "_centro", (cx + s * .025, 0, 0), .055, .05, M["cromo"], pai=e, seg=8)
        objeto_anel(nome + "_anel2", raio * .22, raio * .27, .03, M["aro"], e, cx + s * .005)
    return e


def objeto_anel(nome, r0, r1, esp, mat, pai, x):
    seg, v, f = 56, [], []
    pr = [(-esp / 2, r0), (esp / 2, r0), (esp / 2, r1), (-esp / 2, r1)]
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for px, r in pr:
            v.append((px, math.cos(a) * r, math.sin(a) * r))
    for i in range(seg):
        k = (i + 1) % seg
        for j in range(4):
            q = (j + 1) % 4
            f.append((i * 4 + j, i * 4 + q, k * 4 + q, k * 4 + j))
    ob = objeto(nome, v, f, mat, pai=pai)
    ob.location = (x, 0, 0)
    chanfro(ob, .008, 2)
    return ob


def barra(nome, p0, p1, larg, esp, mat, pai):
    from mathutils import Vector
    a, b = Vector(p0), Vector(p1)
    d = b - a
    ob = caixa(nome, (0, 0, 0), (esp, d.length, larg), mat, .008, pai=pai)
    ob.location = (a + b) / 2
    ob.rotation_euler = (math.atan2(d.z, d.y), 0, 0)
    return ob


def paralama(nome, y0, lado, mat, pai, r0=.405, r1=.66, x_f=.86, x_o=1.0, z0=R_RODA, a0=-8, a1=188, alt=1.0):
    """Arco saltado em volta da roda."""
    seg = 18
    pr = [(x_f - .10, r0 + .012), (x_o - .035, r0), (x_o, r0 + .03), (x_o - .004, r0 + .10), (x_o - .05, r0 + .17), (x_f - .02, r1)]
    v, f = [], []
    for i in range(seg + 1):
        a = math.radians(a0 + (a1 - a0) * i / seg)
        fim = min(1, min(i, seg - i) / 2.0)
        for x, r in pr:
            xx = x_f - .10 + (x - x_f + .10) * (.62 + .38 * fim)
            v.append((lado * xx, y0 + math.cos(a) * r, z0 + math.sin(a) * r * alt))
    n = len(pr)
    for i in range(seg):
        for j in range(n - 1):
            q = (i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j)
            f.append(q if lado < 0 else q[::-1])
    ob = objeto(nome, v, f, mat, pai=pai)
    subdividir(ob, 2)
    so = ob.modifiers.new("esp", "SOLIDIFY")
    so.thickness = .02
    return ob


def cortes_roda(corpo, eixos, pai, r=.415, z=R_RODA, x0=.56):
    for y in eixos:
        for s in (-1, 1):
            c = cilindro("corte", (s * (x0 + .4), y, z), r, .8, material("fundo_caixa", (0, 0, 0)), pai=pai)
            c.modifiers.clear()
            recortar(corpo, c)


def meio(*p):
    """Meio perfil do casco: centro de baixo, pontos, centro de cima."""
    return list(p)


def perfil_carro(xb, zb, xr, zr, xm, zm, xs, zs, xd, zd, zc=.02):
    return [(0, zb), (xb, zb), (xr, zr), (xm, zm), (xs, zs), (xd, zd), (xd * .55, zd + zc * .8), (0, zd + zc)]


# =================================================================== CUPÊ
def cupe(dano=0, giro=0.0):
    raiz = bpy.data.objects.new("cupe", None)
    bpy.context.scene.collection.objects.link(raiz)
    M = mats_comuns()
    P = pintura_cupe()
    PL = pintura_lisa("pintura_lisa", LARANJA)
    P_ = perfil_carro
    est = [
        (-2.27, P_(.70, .50, .78, .54, .83, .66, .83, .86, .76, .935, .008)),
        (-2.20, P_(.76, .46, .86, .52, .90, .66, .89, .915, .79, 1.02, .010)),
        (-2.00, P_(.80, .42, .90, .48, .945, .66, .93, .925, .79, 1.0, .015)),
        (-1.58, P_(.82, .24, .92, .36, .965, .64, .95, .93, .80, .985, .02)),
        (-.80, P_(.84, .18, .895, .28, .930, .56, .91, .87, .80, .94, .02)),
        (.20, P_(.84, .18, .88, .28, .900, .52, .88, .83, .80, .90, .02)),
        (.90, P_(.84, .18, .89, .28, .920, .54, .90, .84, .78, .91, .03)),
        (1.38, P_(.84, .20, .90, .32, .945, .58, .92, .86, .74, .915, .025)),
        (1.95, P_(.84, .20, .89, .32, .920, .54, .87, .75, .66, .82, .035)),
        (2.28, P_(.80, .22, .84, .32, .870, .50, .82, .66, .60, .73, .03)),
        (2.40, P_(.72, .28, .76, .36, .790, .50, .76, .61, .56, .67, .02)),
    ]
    corpo = casco("corpo", est, [P], vincos={4: .55, 2: .3, 5: .25}, vincos_est={0: .75, 1: .45, 10: .5}, pai=raiz)
    cortes_roda(corpo, (EIXO_T, EIXO_D), raiz)

    # cabine
    def cab(y, xb, zb, xm, zm, xt, zt):
        return (y, [(0, zb - .06), (xb, zb - .05), (xm, zm), (xt, zt - .035), (xt * .62, zt), (0, zt + .012)])
    ec = [cab(-1.90, .62, .98, .59, .985, .54, 1.0), cab(-1.76, .74, .98, .68, 1.02, .60, 1.045), cab(-.95, .81, .93, .665, 1.22, .56, 1.315),
          cab(-.62, .82, .92, .665, 1.245, .565, 1.35), cab(.12, .82, .90, .665, 1.245, .56, 1.36), cab(.30, .82, .90, .665, 1.20, .555, 1.33),
          cab(1.02, .77, .88, .69, .95, .58, .975), cab(1.14, .70, .87, .66, .91, .54, .935)]
    VID, PIN, PRE = 0, 1, 2

    def mi(e, k):
        if e in (0, 6, -1, -2):
            return PIN
        if e == 1:                       # vidro traseiro e coluna larga
            return VID if k >= 3 else PIN
        if e == 2:
            return VID if k >= 3 else (PIN if k == 2 else VID)
        if e == 3:                       # teto
            return PIN if k >= 2 else VID
        return VID if k >= 3 else (PRE if k == 2 else VID)
    casco("cabine", ec, [M["vidro"], P, M["preto"]], mi, vincos={3: .55, 1: .3}, vincos_est={1: .55, 3: .5, 4: .5, 2: .15}, pai=raiz)
    # friso preto do vidro traseiro
    for s in (-1, 1):
        tubo("friso", [(s * .570, -1.76, 1.038), (s * .555, -1.35, 1.168), (s * .54, -1.0, 1.272)], .010, M["preto"], raiz)
    tubo("friso", [(-.56, -1.775, 1.045), (0, -1.79, 1.055), (.56, -1.775, 1.045)], .011, M["preto"], raiz)

    # para-lamas largos
    for s in (-1, 1):
        paralama("pt", EIXO_T, s, PL, raiz, x_o=1.0, x_f=.90, r1=.625)
        paralama("pd", EIXO_D, s, PL, raiz, x_o=.985, x_f=.88, r1=.545)
        caixa("saia", (s * .90, -.02, .20), (.12, 1.85, .07), M["preto"], .02, pai=raiz)
        caixa("retro", (s * 1.0, .62, 1.0), (.20, .12, .12), PL, .035, pai=raiz)
        caixa("retro_b", (s * .92, .64, .945), (.16, .05, .03), M["preto"], .01, pai=raiz)
        caixa("entrada", (s * .935, -.92, .62), (.03, .13, .24), M["preto"], .01, rot=(.35, 0, 0), pai=raiz)
        caixa("macan", (s * .915, -.42, .80), (.02, .17, .035), PL, .01, pai=raiz)

    # traseira: painel preto com lanternas próprias (três traços em LED)
    painel = [(-.80, .72), (-.77, .855), (-.40, .885), (.40, .885), (.77, .855), (.80, .72), (.70, .685), (-.70, .685)]
    placa_perfil("painel_t", painel, -2.300, .06, M["preto_br"], raiz, .012)
    for s in (-1, 1):
        for i in range(3):
            x0 = s * (.36 + i * .145)
            ps = [(x0, .715), (x0 + s * .045, .848), (x0 + s * .105, .843), (x0 + s * .060, .715)]
            placa_perfil("lente", ps, -2.318, .03, M["lente"], raiz, .008)
            pl = [(x0 + s * .012, .725), (x0 + s * .052, .840), (x0 + s * .080, .838), (x0 + s * .040, .725)]
            placa_perfil("led", pl, -2.334, .02, M["lanterna"], raiz, .003)
    caixa("led_centro", (0, -2.326, .868), (.62, .02, .014), M["lanterna"], .003, pai=raiz)
    # para-choque com vinco, nicho sem placa, respiros e difusor entre os pneus
    placa_perfil("nicho", [(-.33, .54), (-.29, .645), (.29, .645), (.33, .54)], -2.292, .06, M["preto"], raiz, .01)
    for s in (-1, 1):
        ps = [(s * .50, .535), (s * .52, .635), (s * .745, .645), (s * .775, .565)]
        placa_perfil("respiro", ps, -2.292, .06, M["preto"], raiz, .01)
        for j in range(2):
            caixa("aleta_r", (s * .64, -2.300, .568 + j * .036), (.20, .02, .010), M["cinza"], .003, pai=raiz)
    placa_perfil("labio", [(-.80, .525), (.80, .525), (.76, .485), (-.76, .485)], -2.29, .16, M["preto_br"], raiz, .008)
    dif = [(-.60, .50), (.60, .50), (.56, .27), (.50, .235), (-.50, .235), (-.56, .27)]
    placa_perfil("difusor", dif, -2.13, .40, M["preto"], raiz, .02)
    for i in range(6):
        x = -.45 + i * .18
        caixa("aleta", (x, -2.15, .385), (.018, .16, .17), M["preto_br"], .004, rot=(-.25, 0, 0), pai=raiz)

    # escapamento duplo na lateral esquerda, à frente da roda traseira
    for i in range(2):
        cilindro("esc", (-.955, -1.02 + .13 * i, .235), .052, .12, M["cromo"], pai=raiz, seg=24)
        cilindro("esc_f", (-1.012, -1.02 + .13 * i, .235), .042, .012, M["fundo"], pai=raiz, seg=24)

    # aerofólio alto com placas laterais
    asa = bpy.data.objects.new("asa", None)
    bpy.context.scene.collection.objects.link(asa)
    asa.parent = raiz
    asa.location = (0, -2.02, 1.01)
    pa = [(-.17, .325), (-.05, .355), (.10, .35), (.165, .335), (.10, .325), (-.05, .322)]
    va, fa = [], []
    for x in (-.90, .90):
        va += [(x, a, b) for a, b in pa]
    k = len(pa)
    fa = [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)] + [tuple(range(k))[::-1], tuple(range(k, 2 * k))]
    o = objeto("lamina", va, fa, M["preto_br"], pai=asa)
    chanfro(o, .008, 2)
    caixa("gurney", (0, -.168, .345), (1.80, .012, .035), M["preto"], .003, pai=asa)
    for s in (-1, 1):
        vp = [(-.24, .22), (-.20, .42), (.02, .45), (.23, .40), (.20, .25), (0, .22)]
        v = [(s * .90, a, b) for a, b in vp] + [(s * .925, a, b) for a, b in vp]
        k = len(vp)
        f = [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)] + [tuple(range(k))[::-1], tuple(range(k, 2 * k))]
        o = objeto("placa", v, f, M["preto"], pai=asa)
        chanfro(o, .006, 2)
        caixa("suporte", (s * .46, .02, .17), (.03, .15, .34), M["preto"], .008, rot=(.22, 0, 0), pai=asa)

    # frente
    frente_cupe(raiz, M, P, PL)
    if dano:
        amassar([o for o in bpy.data.objects if o.name.startswith(("corpo", "cabine", "pt", "pd"))], dano)
        asa.rotation_euler = (0, math.radians(-4 if dano == 1 else -13), math.radians(0 if dano == 1 else 5))
        if dano == 2:
            asa.location.z -= .05
    return raiz


def frente_cupe(raiz, M, P, PL):
    grade = [(-.62, .50), (-.66, .62), (.66, .62), (.62, .50)]
    placa_perfil("grade", grade, 2.44, .06, M["preto"], raiz, .01, frente=True)
    placa_perfil("grade2", [(-.42, .30), (-.50, .43), (.50, .43), (.42, .30)], 2.40, .06, M["preto"], raiz, .01, frente=True)
    for i in range(7):
        caixa("trama", (0, 2.48, .515 + i * .015), (1.2, .012, .004), M["cinza"], 0, pai=raiz)
    for s in (-1, 1):
        o = placa_perfil("farol_cx", [(s * .50, .52), (s * .47, .63), (s * .80, .665), (s * .82, .555)][::s], 2.36, .10, M["preto_br"], raiz, .01, frente=True)
        for a, b in (((s * .53, .620), (s * .79, .645)), ((s * .79, .645), (s * .80, .565)), ((s * .80, .565), (s * .60, .535))):
            tubo("led_f", [(a[0], 2.45 - abs(a[0]) * .05, a[1]), (b[0], 2.45 - abs(b[0]) * .05, b[1])], .012, M["farol"], raiz)
        placa_perfil("duto", [(s * .58, .30), (s * .54, .45), (s * .80, .46), (s * .76, .32)][::s], 2.34, .08, M["preto"], raiz, .01, frente=True)
    placa_perfil("lamina_f", [(-.92, .19), (-.95, .225), (.95, .225), (.92, .19)], 2.40, .30, M["preto"], raiz, .01, frente=True)
    caixa("capo", (0, 1.42, .945), (.74, .10, .045), M["preto"], .015, rot=(-.12, 0, 0), pai=raiz)


def placa_perfil(nome, pts, y, esp, mat, pai, bev=.01, frente=False):
    """Peça plana recortada no plano XZ, com espessura ao longo de Y."""
    k = len(pts)
    v = [(x, y, z) for x, z in pts] + [(x, y + (esp if not frente else -esp), z) for x, z in pts]
    f = [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)] + [tuple(range(k))[::-1], tuple(range(k, 2 * k))]
    me_ob = objeto(nome, v, f, mat, pai=pai)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me_ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me_ob.data)
    bm.free()
    if bev:
        chanfro(me_ob, bev, 2)
    return me_ob


def amassar(obs, dano):
    tx = bpy.data.textures.new("amassado", "CLOUDS")
    tx.noise_scale = .42 if dano == 1 else .34
    tx.noise_depth = 1
    tx2 = bpy.data.textures.new("amassado2", "VORONOI")
    tx2.noise_scale = .5
    for o in obs:
        d = o.modifiers.new("d", "DISPLACE")
        d.texture = tx
        d.texture_coords = "GLOBAL"
        d.strength = .07 if dano == 1 else .15
        d.mid_level = .56
        if dano == 2:
            d2 = o.modifiers.new("d2", "DISPLACE")
            d2.texture = tx2
            d2.texture_coords = "GLOBAL"
            d2.strength = .07
            d2.mid_level = .6
    # riscos e fuligem
    for nome in ("pintura", "pintura_lisa", "pv_preto", "pv_corpo"):
        m = bpy.data.materials.get(nome)
        if not m or m.get("riscado"):
            continue
        m["riscado"] = 1
        n, l, b = nos(m)
        tc = n.new("ShaderNodeTexCoord")
        mp = n.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (2.0, .5, 9.0)
        l.new(tc.outputs["Object"], mp.inputs["Vector"])
        no = n.new("ShaderNodeTexNoise")
        no.inputs["Scale"].default_value = 3.2
        no.inputs["Detail"].default_value = 9
        l.new(mp.outputs[0], no.inputs["Vector"])
        lim = .64 if dano == 1 else .575
        r = n.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value = lim
        r.inputs["From Max"].default_value = lim + .03
        l.new(no.outputs[0], r.inputs["Value"])
        ent = b.inputs["Base Color"]
        ant = ent.links[0].from_socket if ent.links else tuple(ent.default_value)
        cor = mistura(m, r.outputs[0], ant, (.20, .19, .18))
        if dano == 2:
            n2 = n.new("ShaderNodeTexNoise")
            n2.inputs["Scale"].default_value = 1.7
            l.new(tc.outputs["Object"], n2.inputs["Vector"])
            r2 = n.new("ShaderNodeMapRange")
            r2.inputs["From Min"].default_value = .50
            r2.inputs["From Max"].default_value = .72
            r2.inputs["To Max"].default_value = .85
            l.new(n2.outputs[0], r2.inputs["Value"])
            cor = mistura(m, r2.outputs[0], cor, (.012, .011, .010))
        l.new(cor, ent)


def rodas_cupe(M, giro, pai, larg=.34):
    r = []
    for y, nome in ((EIXO_T, "rt"), (EIXO_D, "rd")):
        for s in (-1, 1):
            r.append(roda(f"{nome}{s}", (s * (.985 - larg / 2), y, R_RODA), s, M, "Y", giro, larg, pai=pai))
    return r


# =================================================================== VIATURA
V_EIXO_T, V_EIXO_D = -1.62, 1.44
BRANCO, PRETO_V = (.80, .81, .82), (.011, .012, .014)


def pintura_viatura():
    m = material("pv_corpo", PRETO_V, 0.26, verniz=1.0)
    if m.get("pronto"):
        return m
    n, l, b = nos(m)
    x, y, z, obj = coords(m)
    nx, ny, nz = normal_xyz(m)
    porta = math_no(m, "MULTIPLY", faixa(m, y, -1.18, 1.02), faixa(m, z, .33, .985, .006))
    porta = math_no(m, "MULTIPLY", porta, faixa(m, math_no(m, "ABSOLUTE", x), .845, 3))
    vao = math_no(m, "MAXIMUM", faixa(m, y, -.085, -.075, .002), math_no(m, "MAXIMUM", faixa(m, y, 1.0, 1.02, .002), faixa(m, y, -1.18, -1.165, .002)))
    cor = mistura(m, porta, PRETO_V, BRANCO)
    cor = mistura(m, math_no(m, "MULTIPLY", vao, porta), cor, (.02, .02, .02))
    l.new(cor, b.inputs["Base Color"])
    m["pronto"] = 1
    return m


def viatura(dano=0, giro=0.0, barra_luz=True):
    raiz = bpy.data.objects.new("viatura", None)
    bpy.context.scene.collection.objects.link(raiz)
    M = mats_comuns()
    P = pintura_viatura()
    PB = pintura_lisa("pv_branco", BRANCO)
    PP = pintura_lisa("pv_preto", PRETO_V, .26)
    GV = material("giro_v", (.45, .012, .012), .12, verniz=1.0, emissao=(1.0, .02, .015), forca=0)
    GA = material("giro_a", (.006, .04, .62), .12, verniz=1.0, emissao=(.02, .12, 1.0), forca=0)
    P_ = perfil_carro
    est = [
        (-2.40, P_(.72, .52, .79, .56, .84, .72, .83, .95, .75, 1.025, .008)),
        (-2.32, P_(.78, .48, .87, .54, .905, .72, .89, .99, .79, 1.105, .010)),
        (-2.05, P_(.82, .44, .91, .50, .945, .72, .92, .99, .79, 1.085, .015)),
        (-1.62, P_(.84, .26, .925, .38, .958, .70, .93, .985, .79, 1.065, .02)),
        (-.80, P_(.86, .20, .905, .30, .935, .62, .905, .94, .80, 1.02, .02)),
        (.30, P_(.86, .20, .90, .30, .930, .60, .90, .91, .80, .99, .02)),
        (1.02, P_(.86, .20, .905, .30, .935, .60, .905, .90, .79, .985, .035)),
        (1.44, P_(.86, .22, .915, .34, .955, .62, .92, .90, .75, .98, .035)),
        (2.02, P_(.86, .22, .90, .34, .930, .58, .88, .81, .70, .90, .035)),
        (2.36, P_(.84, .24, .87, .34, .895, .56, .85, .76, .66, .84, .03)),
        (2.50, P_(.76, .30, .80, .38, .820, .54, .79, .70, .60, .77, .02)),
    ]
    corpo = casco("corpo", est, [P], vincos={4: .6, 2: .3, 5: .3}, vincos_est={0: .7, 1: .5, 10: .5}, pai=raiz)
    cortes_roda(corpo, (V_EIXO_T, V_EIXO_D), raiz, x0=.58)

    def cab(y, xb, zb, xm, zm, xt, zt):
        return (y, [(0, zb - .06), (xb, zb - .05), (xm, zm), (xt, zt - .04), (xt * .62, zt), (0, zt + .015)])
    ec = [cab(-1.92, .60, 1.06, .58, 1.07, .54, 1.085), cab(-1.78, .72, 1.05, .67, 1.10, .60, 1.13), cab(-1.12, .82, 1.0, .69, 1.33, .575, 1.425),
          cab(-.80, .83, .99, .69, 1.36, .58, 1.47), cab(.08, .83, .97, .69, 1.36, .58, 1.485), cab(.28, .83, .97, .69, 1.32, .575, 1.455),
          cab(1.02, .78, .95, .70, 1.03, .59, 1.055), cab(1.14, .70, .94, .66, .98, .54, 1.01)]
    VID, BRA, PRE = 0, 1, 2

    def mi(e, k):
        if e in (0, -1):
            return PRE if k < 3 else PRE
        if e in (6, -2):
            return PRE
        if e == 1:
            return VID if k >= 3 else BRA
        if e == 2:
            return VID if k >= 3 else (BRA if k == 2 else VID)
        if e == 3:
            return BRA if k >= 2 else VID
        return VID if k >= 3 else (BRA if k == 2 and e == 4 else (PRE if k == 2 else VID))
    casco("cabine", ec, [M["vidro"], PB, PP], mi, vincos={3: .55, 1: .3}, vincos_est={1: .55, 3: .5, 4: .5, 2: .15}, pai=raiz)
    for s in (-1, 1):
        tubo("friso", [(s * .57, -1.78, 1.112), (s * .56, -1.45, 1.245), (s * .555, -1.18, 1.355)], .010, M["preto"], raiz)
        caixa("coluna", (s * .775, -.07, 1.16), (.03, .06, .40), M["preto"], .008, rot=(0, -s * .32, 0), pai=raiz)
    tubo("friso", [(-.57, -1.80, 1.118), (0, -1.815, 1.128), (.57, -1.80, 1.118)], .011, M["preto"], raiz)

    for s in (-1, 1):
        paralama("pt", V_EIXO_T, s, PP, raiz, x_o=.985, x_f=.90, r1=.60)
        paralama("pd", V_EIXO_D, s, PP, raiz, x_o=.98, x_f=.89, r1=.56)
        caixa("saia", (s * .89, -.06, .235), (.10, 2.1, .09), M["preto"], .02, pai=raiz)
        caixa("retro", (s * 1.01, .70, 1.07), (.22, .12, .14), M["preto"], .035, pai=raiz)
        for y in (-.36, .55):
            caixa("macan", (s * .925, y - .28, .86), (.03, .17, .035), M["preto"], .01, pai=raiz)

    # barra de luzes: vista por trás, vermelho à esquerda e azul à direita
    if barra_luz:
        caixa("gb", (0, -.22, 1.535), (1.18, .30, .05), M["preto"], .02, pai=raiz)
        for s in (-1, 1):
            caixa("gp", (s * .50, -.22, 1.505), (.10, .26, .05), M["preto"], .015, pai=raiz)
        caixa("gc", (0, -.22, 1.60), (.30, .27, .085), M["preto_br"], .02, pai=raiz)
        for i, x in enumerate((-.475, -.27)):
            caixa("gv", (x, -.22, 1.605), (.19, .28, .10), GV, .025, pai=raiz)
        for i, x in enumerate((.27, .475)):
            caixa("ga", (x, -.22, 1.605), (.19, .28, .10), GA, .025, pai=raiz)
    # antena e holofote (lado esquerdo)
    tubo("antena", [(.0, -.98, 1.46), (.0, -1.03, 1.93)], .006, M["preto"], raiz)
    cilindro("antena_b", (.0, -.98, 1.475), .025, .04, M["preto"], "Z", pai=raiz)
    cilindro("holo", (-.93, .80, 1.24), .095, .10, M["preto"], "Y", pai=raiz)
    cilindro("holo_l", (-.93, .855, 1.24), .080, .012, M["farol"], "Y", pai=raiz)
    tubo("holo_s", [(-.93, .78, 1.15), (-.86, .78, 1.02)], .015, M["preto"], raiz)

    # traseira
    placa_perfil("tampa", [(-.52, .76), (-.56, .985), (.56, .985), (.52, .76)], -2.418, .05, PP, raiz, .012)
    placa_perfil("filete", [(-.56, .885), (.56, .885), (.56, .855), (-.56, .855)], -2.432, .03, M["preto"], raiz, .005)
    for s in (-1, 1):
        ps = [(s * .54, .80), (s * .55, .955), (s * .845, .945), (s * .865, .855), (s * .78, .80)]
        placa_perfil("lente", ps, -2.425, .09, M["lente"], raiz, .012)
        pl = [(s * .565, .905), (s * .565, .940), (s * .825, .930), (s * .838, .900)]
        placa_perfil("led", pl, -2.440, .02, M["lanterna"], raiz, .003)
        pl = [(s * .565, .815), (s * .565, .845), (s * .79, .845), (s * .765, .815)]
        placa_perfil("led", pl, -2.440, .02, M["lanterna"], raiz, .003)
    placa_perfil("nicho", [(-.30, .60), (-.27, .705), (.27, .705), (.30, .60)], -2.408, .05, M["preto"], raiz, .01)
    # para-choque preto reforçado
    caixa("pc", (0, -2.40, .555), (1.62, .16, .15), M["preto"], .035, pai=raiz)
    caixa("pc2", (0, -2.475, .575), (1.10, .03, .06), M["cinza"], .012, pai=raiz)
    for s in (-1, 1):
        caixa("pc3", (s * .42, -2.485, .56), (.07, .05, .17), M["preto_br"], .015, pai=raiz)
        cilindro("esc", (s * .58, -2.36, .40), .042, .20, M["cromo"], "Y", pai=raiz, seg=24)
        cilindro("esc_f", (s * .58, -2.465, .40), .034, .012, M["fundo"], "Y", pai=raiz, seg=24)
    placa_perfil("difusor", [(-.60, .50), (.60, .50), (.52, .30), (-.52, .30)], -2.20, .40, M["preto"], raiz, .02)

    # frente: grade, faróis e quebra-mato
    placa_perfil("grade", [(-.55, .56), (-.58, .73), (.58, .73), (.55, .56)], 2.54, .06, M["preto"], raiz, .01, frente=True)
    placa_perfil("grade2", [(-.46, .30), (-.50, .48), (.50, .48), (.46, .30)], 2.51, .06, M["preto"], raiz, .01, frente=True)
    for i in range(6):
        caixa("trama", (0, 2.545, .58 + i * .026), (1.08, .012, .006), M["cinza"], 0, pai=raiz)
    for s in (-1, 1):
        placa_perfil("farol_cx", [(s * .58, .60), (s * .60, .72), (s * .86, .77), (s * .84, .64)], 2.53, .10, M["preto_br"], raiz, .01, frente=True)
        for a, b in (((s * .62, .712), (s * .835, .752)), ((s * .835, .752), (s * .82, .655)), ((s * .82, .655), (s * .64, .625))):
            tubo("led_f", [(a[0], 2.56 - abs(a[0]) * .03, a[1]), (b[0], 2.56 - abs(b[0]) * .03, b[1])], .012, M["farol"], raiz)
        placa_perfil("duto", [(s * .58, .32), (s * .56, .47), (s * .82, .48), (s * .78, .34)], 2.46, .08, M["preto"], raiz, .01, frente=True)
        caixa("drl", (s * .69, 2.52, .425), (.16, .02, .028), M["farol"], .006, pai=raiz)
        # quebra-mato
        tubo("qm", [(s * .40, 2.60, .28), (s * .40, 2.66, .45), (s * .40, 2.66, .78), (s * .40, 2.56, .90)], .045, M["preto"], raiz)
    for z in (.36, .55, .76):
        caixa("qmb", (0, 2.655, z), (.80, .045, .075), M["preto"], .02, pai=raiz)
    placa_perfil("lamina_f", [(-.80, .21), (-.83, .25), (.83, .25), (.80, .21)], 2.50, .28, M["preto"], raiz, .01, frente=True)
    if dano:
        amassar([o for o in bpy.data.objects if o.name.startswith(("corpo", "cabine", "pt", "pd", "tampa"))], dano)
        m = bpy.data.materials.get("pv_branco")
        for o in bpy.data.objects:
            if o.name.startswith("pc"):
                o.rotation_euler.y = math.radians(2 if dano == 1 else 6)
                o.location.z -= .0 if dano == 1 else .04
    return raiz


def rodas_viatura(M, giro, pai, larg=.31):
    r = []
    for y, nome in ((V_EIXO_T, "rt"), (V_EIXO_D, "rd")):
        for s in (-1, 1):
            r.append(roda(f"{nome}{s}", (s * (.965 - larg / 2), y, .37), s, M, "aco", giro, larg, .37, pai=pai))
    return r
