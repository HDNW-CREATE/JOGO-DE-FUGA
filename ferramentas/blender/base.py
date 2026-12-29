"""Funções comuns para fotografar sprites no Blender (módulo bpy).

O jogo NÃO usa modelos 3D. Estes scripts montam modelos simples só para tirar
"fotos" (PNG) com a mesma perspectiva da câmera do jogo.

Eixos: X = direita, Y = frente (sentido da corrida), Z = altura. Unidade: metro.
"""
import math
import bpy
import numpy as np
from mathutils import Vector


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ------------------------------------------------------------------ materiais
def material(nome, cor, rug=0.5, metal=0.0, verniz=0.0, emissao=None, forca=0.0, spec=0.5):
    m = bpy.data.materials.get(nome)
    if m:
        return m
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*cor, 1)
    b.inputs["Roughness"].default_value = rug
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = verniz
    b.inputs["Coat Roughness"].default_value = 0.06
    b.inputs["Specular IOR Level"].default_value = spec
    if emissao:
        b.inputs["Emission Color"].default_value = (*emissao, 1)
        b.inputs["Emission Strength"].default_value = forca
    return m


def nos(m):
    return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes.get("Principled BSDF")


def math_no(m, op, a, b=None, c=None):
    n = m.node_tree.nodes.new("ShaderNodeMath")
    n.operation = op
    for i, v in enumerate((a, b, c)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            m.node_tree.links.new(v, n.inputs[i])
    return n.outputs[0]


def faixa(m, v, a, b, suave=0.004):
    """1 quando a < v < b, com borda macia."""
    s1 = m.node_tree.nodes.new("ShaderNodeMapRange")
    s1.interpolation_type = "SMOOTHSTEP"
    s2 = m.node_tree.nodes.new("ShaderNodeMapRange")
    s2.interpolation_type = "SMOOTHSTEP"
    for s, lim in ((s1, a), (s2, b)):
        s.inputs["From Min"].default_value = lim - suave
        s.inputs["From Max"].default_value = lim + suave
        m.node_tree.links.new(v, s.inputs["Value"])
    return math_no(m, "SUBTRACT", s1.outputs["Result"], s2.outputs["Result"])


def coords(m):
    n = m.node_tree.nodes.new("ShaderNodeTexCoord")
    s = m.node_tree.nodes.new("ShaderNodeSeparateXYZ")
    m.node_tree.links.new(n.outputs["Object"], s.inputs[0])
    return s.outputs[0], s.outputs[1], s.outputs[2], n.outputs["Object"]


def normal_xyz(m):
    g = m.node_tree.nodes.new("ShaderNodeTexCoord")
    s = m.node_tree.nodes.new("ShaderNodeSeparateXYZ")
    m.node_tree.links.new(g.outputs["Normal"], s.inputs[0])
    return s.outputs[0], s.outputs[1], s.outputs[2]


def mistura(m, fator, a, b):
    n = m.node_tree.nodes.new("ShaderNodeMix")
    n.data_type = "RGBA"
    e = [i for i in n.inputs if i.enabled]
    if isinstance(fator, (int, float)):
        n.inputs[0].default_value = fator
    else:
        m.node_tree.links.new(fator, n.inputs[0])
    for idx, v in ((6, a), (7, b)):
        if isinstance(v, tuple):
            n.inputs[idx].default_value = (*v[:3], 1)
        else:
            m.node_tree.links.new(v, n.inputs[idx])
    return n.outputs[2]


# ------------------------------------------------------------------ geometria
def objeto(nome, verts, faces, mats, idx=None, suave=True, pai=None):
    me = bpy.data.meshes.new(nome)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.validate()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in mats if isinstance(mats, (list, tuple)) else [mats]:
        me.materials.append(m)
    if idx is not None:
        me.polygons.foreach_set("material_index", idx)
    me.polygons.foreach_set("use_smooth", [suave] * len(me.polygons))
    if pai:
        ob.parent = pai
    return ob


def subdividir(ob, nivel=3):
    s = ob.modifiers.new("sub", "SUBSURF")
    s.levels = s.render_levels = nivel
    return ob


def chanfro(ob, larg=0.02, seg=3):
    b = ob.modifiers.new("bev", "BEVEL")
    b.width = larg
    b.segments = seg
    b.limit_method = "ANGLE"
    w = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    w.keep_sharp = False
    return ob


def caixa(nome, centro, tam, mat, bev=0.02, rot=(0, 0, 0), pai=None, afunila=(1, 1)):
    x, y, z = [t / 2 for t in tam]
    ax, ay = afunila
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z),
         (-x * ax, -y * ay, z), (x * ax, -y * ay, z), (x * ax, y * ay, z), (-x * ax, y * ay, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = objeto(nome, v, f, mat, pai=pai)
    ob.location = centro
    ob.rotation_euler = rot
    if bev:
        chanfro(ob, bev)
    return ob


def cilindro(nome, centro, raio, comp, mat, eixo="X", seg=48, bev=0.0, raio2=None, pai=None):
    r2 = raio if raio2 is None else raio2
    v, f = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        v.append((math.cos(a) * raio, math.sin(a) * raio, -comp / 2))
        v.append((math.cos(a) * r2, math.sin(a) * r2, comp / 2))
    for i in range(seg):
        j = (i + 1) % seg
        f.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    f.append(tuple(range(2 * seg - 2, -1, -2)))
    f.append(tuple(range(1, 2 * seg, 2)))
    ob = objeto(nome, v, f, mat, pai=pai)
    ob.location = centro
    ob.rotation_euler = {"X": (0, math.pi / 2, 0), "Y": (-math.pi / 2, 0, 0), "Z": (0, 0, 0)}[eixo]
    chanfro(ob, bev or 0.004, 2)
    return ob


def tubo(nome, pontos, raio, mat, pai=None, ciclico=False):
    cu = bpy.data.curves.new(nome, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = raio
    cu.bevel_resolution = 5
    sp = cu.splines.new("POLY")
    sp.points.add(len(pontos) - 1)
    for p, q in zip(sp.points, pontos):
        p.co = (*q, 1)
    sp.use_cyclic_u = ciclico
    cu.materials.append(mat)
    ob = bpy.data.objects.new(nome, cu)
    bpy.context.scene.collection.objects.link(ob)
    if pai:
        ob.parent = pai
    return ob


def casco(nome, estacoes, mats, mat_idx=None, vincos=(), vincos_est=(), nivel=3, tampa=(True, True), pai=None):
    """Loft: cada estação é (y, [(x,z)...]) com meio perfil, do centro de baixo ao centro de cima.

    vincos: {indice do perfil: força} deixa a linha nítida ao longo do carro.
    vincos_est: {indice da estação: força} deixa o anel nítido.
    mat_idx: função (estacao, segmento) -> índice do material.
    """
    n = len(estacoes[0][1])
    verts, faces, idx = [], [], []
    total = 2 * n - 2
    for y, p in estacoes:
        lado = [(x, y, z) for x, z in p]
        outro = [(-x, y, z) for x, z in reversed(p[1:-1])]
        verts += lado + outro
    for e in range(len(estacoes) - 1):
        for k in range(total):
            a, b = e * total + k, e * total + (k + 1) % total
            faces.append((a, b, b + total, a + total))
            seg = k if k < n - 1 else total - 1 - k
            idx.append(mat_idx(e, seg) if mat_idx else 0)
    for ponta, usar in ((0, tampa[0]), (len(estacoes) - 1, tampa[1])):
        if not usar:
            continue
        o = ponta * total
        for k in range(n - 1):
            a, b = k, k + 1
            c, d = (total - b) % total, (total - a) % total
            q = [o + a, o + b, o + c, o + d]
            q = list(dict.fromkeys(q))
            if ponta == 0:
                q = q[::-1]
            faces.append(tuple(q))
            idx.append(mat_idx(-1 if ponta == 0 else -2, k) if mat_idx else 0)
    ob = objeto(nome, verts, faces, mats, idx, pai=pai)
    me = ob.data
    at = me.attributes.new("crease_edge", "FLOAT", "EDGE")
    val = np.zeros(len(me.edges))
    vd = dict(vincos) if vincos else {}
    ved = dict(vincos_est) if vincos_est else {}
    ne = len(estacoes)
    for i, e in enumerate(me.edges):
        a, b = e.vertices
        ea, eb, ka, kb = a // total, b // total, a % total, b % total
        if ea != eb and ka == kb:
            k = ka if ka < n else total - ka
            val[i] = vd.get(k, 0)
        elif ea == eb:
            val[i] = ved.get(ea, ved.get(ea - ne, 0))
    at.data.foreach_set("value", val)
    subdividir(ob, nivel)
    return ob


def recortar(ob, cortador):
    b = ob.modifiers.new("corte", "BOOLEAN")
    b.operation = "DIFFERENCE"
    b.solver = "EXACT"
    b.object = cortador
    cortador.hide_render = True
    cortador.hide_viewport = False
    cortador.display_type = "WIRE"


# ------------------------------------------------------------------ luz e câmera
def luz_padrao(forca_ceu=0.95, sol=3.6):
    """Mesma luz para TODOS os sprites do jogo: céu macio + sol alto pela direita."""
    w = bpy.data.worlds.new("ceu")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes.get("Background")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sp = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sp.inputs[0])
    r = nt.nodes.new("ShaderNodeValToRGB")
    mp = nt.nodes.new("ShaderNodeMapRange")
    mp.inputs["From Min"].default_value = -1
    nt.links.new(sp.outputs[2], mp.inputs["Value"])
    nt.links.new(mp.outputs["Result"], r.inputs["Fac"])
    el = r.color_ramp.elements
    el[0].position, el[0].color = 0.0, (0.03, 0.03, 0.033, 1)
    el[1].position, el[1].color = 1.0, (0.20, 0.23, 0.29, 1)
    for p, c in ((0.47, (0.09, 0.09, 0.095, 1)), (0.505, (0.55, 0.54, 0.52, 1)),
                 (0.56, (1.0, 0.98, 0.95, 1)), (0.68, (0.36, 0.40, 0.47, 1))):
        e = r.color_ramp.elements.new(p)
        e.color = c
    nt.links.new(r.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = forca_ceu
    li = bpy.data.lights.new("sol", "SUN")
    li.energy = sol
    li.angle = math.radians(9)
    li.color = (1.0, 0.96, 0.9)
    so = bpy.data.objects.new("sol", li)
    bpy.context.scene.collection.objects.link(so)
    # vem do alto, da direita e um pouco de trás da câmera, para a traseira ficar legível
    so.rotation_euler = Vector((-0.62, 0.42, -0.85)).to_track_quat("-Z", "Y").to_euler()
    ar = bpy.data.lights.new("cheia", "AREA")
    ar.energy = 90
    ar.size = 5
    ao = bpy.data.objects.new("cheia", ar)
    ao.location = (-4.5, -6.0, 4.0)
    ao.rotation_euler = Vector((4.5, 5.0, -3.4)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(ao)
    chao = objeto("chao", [(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)],
                  material("asfalto_rebate", (0.06, 0.06, 0.062), 0.9))
    chao.visible_camera = False
    return so, ao, chao


def preparar_render(amostras=48, transparente=True):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = amostras
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.05
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 4
    s.cycles.transparent_max_bounces = 24
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.film_transparent = transparente
    s.render.use_persistent_data = True
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.render.image_settings.color_depth = "8"
    s.view_settings.view_transform = "Standard"
    s.view_settings.look = "None"
    s.render.resolution_percentage = 100
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    s.collection.objects.link(co)
    s.camera = co
    return co


def camera_jogo(cam, dist, alt, px_por_m, janela, y_ref=0.0, frente=False, x_ref=0.0):
    """Câmera igual à do jogo: olha reto para o horizonte e só desloca a lente.

    janela = (esq, dir, abaixo, acima) em metros no plano de referência (contato das rodas).
    """
    e, d, b, a = janela
    larg, alt_px = round((d - e) * px_por_m), round((a + b) * px_por_m)
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = larg, alt_px
    foco = px_por_m * dist
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.sensor_width = 36
    cam.data.lens = foco * 36 / larg
    cx = (e + d) / 2 * px_por_m
    cy = (-alt + (a - b) / 2) * px_por_m
    cam.data.shift_x = cx / larg
    cam.data.shift_y = cy / larg
    cam.data.clip_start = 0.05
    cam.data.clip_end = 5000
    if frente:
        cam.location = (x_ref, y_ref + dist, alt)
        cam.rotation_euler = (math.pi / 2, 0, math.pi)
    else:
        cam.location = (x_ref, y_ref - dist, alt)
        cam.rotation_euler = (math.pi / 2, 0, 0)
    return larg, alt_px


def render(caminho, amostras=None):
    s = bpy.context.scene
    if amostras:
        s.cycles.samples = amostras
    s.render.filepath = caminho
    bpy.ops.render.render(write_still=True)


def filhos(raiz):
    return [o for o in bpy.data.objects if o.parent == raiz or (o.parent and o.parent.parent == raiz)]


class Dados:
    """Troca todos os materiais por um que grava dados: R=normal x, G=normal z, B=máscara de pintura."""

    def __init__(self, nomes_pintura):
        self.m = {}
        for pintura in (False, True):
            m = bpy.data.materials.new(f"dados_{pintura}")
            m.use_nodes = True
            nt = m.node_tree
            nt.nodes.clear()
            g = nt.nodes.new("ShaderNodeNewGeometry")
            sp = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(g.outputs["Normal"], sp.inputs[0])
            co = nt.nodes.new("ShaderNodeCombineColor")
            for i, o in ((0, 0), (1, 2)):
                r = nt.nodes.new("ShaderNodeMath")
                r.operation = "MULTIPLY_ADD"
                r.inputs[1].default_value = r.inputs[2].default_value = 0.5
                nt.links.new(sp.outputs[o], r.inputs[0])
                nt.links.new(r.outputs[0], co.inputs[i])
            co.inputs[2].default_value = 1.0 if pintura else 0.0
            em = nt.nodes.new("ShaderNodeEmission")
            nt.links.new(co.outputs[0], em.inputs["Color"])
            sa = nt.nodes.new("ShaderNodeOutputMaterial")
            nt.links.new(em.outputs[0], sa.inputs[0])
            self.m[pintura] = m
        self.nomes = set(nomes_pintura)

    def render(self, caminho):
        s = bpy.context.scene
        salvo = []
        for o in bpy.data.objects:
            for sl in getattr(o, "material_slots", []):
                if sl.material:
                    salvo.append((sl, sl.material))
                    sl.material = self.m[sl.material.name in self.nomes]
        vt, am, dn = s.view_settings.view_transform, s.cycles.samples, s.cycles.use_denoising
        s.view_settings.view_transform = "Raw"
        s.cycles.use_denoising = False
        render(caminho, 12)
        s.view_settings.view_transform = vt
        s.cycles.samples = am
        s.cycles.use_denoising = dn
        for sl, m in salvo:
            sl.material = m
