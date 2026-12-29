"""Fotografa todos os sprites dos dois carros. Uso: python fotografar_carros.py cupe|viatura pasta [grupos]"""
import sys
import json
import os
sys.path.insert(0, __file__.rsplit("/", 1)[0])
from base import *
import carros
from bpy_extras.object_utils import world_to_camera_view

QUAL, PASTA = sys.argv[1], sys.argv[2]
GRUPOS = sys.argv[3].split(",") if len(sys.argv) > 3 else ["tras", "frente", "giro", "longe"]
os.makedirs(PASTA, exist_ok=True)
META = {}
EIXO = carros.EIXO_T if QUAL == "cupe" else carros.V_EIXO_T
PINT = ["pintura", "pintura_lisa"] if QUAL == "cupe" else []
ANG = [-12, -8, -4, 0, 4, 8, 12]
PONTOS = {
    "cupe": {"freioE": (-.62, -2.36, .78), "freioD": (.62, -2.36, .78), "rodaE": (-.83, EIXO, 0), "rodaD": (.83, EIXO, 0),
             "escape": (-1.0, -1.0, .24), "nitroE": (-.30, -2.36, .40), "nitroD": (.30, -2.36, .40), "farolE": (-.65, 2.4, .6), "farolD": (.65, 2.4, .6)},
    "viatura": {"freioE": (-.70, -2.46, .89), "freioD": (.70, -2.46, .89), "rodaE": (-.81, EIXO, 0), "rodaD": (.81, EIXO, 0),
                "giroE": (-.37, -.22, 1.62), "giroD": (.37, -.22, 1.62), "nitroE": (-.58, -2.5, .40), "nitroD": (.58, -2.5, .40),
                "holofote": (-.93, .9, 1.24), "farolE": (-.72, 2.5, .69), "farolD": (.72, 2.5, .69)},
}[QUAL]


def cena(dano, giro=0.0):
    limpar()
    cam = preparar_render(22)
    luzes = luz_padrao()
    r = getattr(carros, QUAL)(dano)
    corpo = [o for o in bpy.data.objects if o.type in ("MESH", "CURVE") and o.name != "chao" and not o.name.startswith("corte")]
    M = carros.mats_comuns()
    rodas = []
    for fase in range(3 if dano == 0 else 1):
        antes = set(bpy.data.objects)
        getattr(carros, "rodas_" + QUAL)(M, giro + fase * 2 * math.pi / 72, r)
        rodas.append([o for o in bpy.data.objects if o not in antes and o.type == "MESH"])
    piv = bpy.data.objects.new("piv", None)
    bpy.context.scene.collection.objects.link(piv)
    r.parent = piv
    return cam, luzes, r, piv, corpo, rodas


def mostrar(obs, v):
    for o in obs:
        o.hide_render = not v


def ver_camera(obs, v):
    for o in obs:
        o.visible_camera = v


def emitir(nome, f):
    m = bpy.data.materials.get(nome)
    if m:
        m.node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value = f


def so_luz(cam_nome, nomes, forca, caminho, luzes, amostras=16):
    """Camada aditiva: apaga o mundo e acende só as lâmpadas pedidas."""
    so, ao, chao = luzes
    bg = bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"]
    f0 = bg.default_value
    bg.default_value = 0
    so.hide_render = ao.hide_render = True
    for n in nomes:
        emitir(n, forca)
    bpy.context.scene.render.resolution_percentage = 50  # brilho não precisa de detalhe
    render(caminho, amostras)
    bpy.context.scene.render.resolution_percentage = 100
    for n in nomes:
        emitir(n, 0)
    bg.default_value = f0
    so.hide_render = ao.hide_render = False


def registrar(nome, cam, janela, ppm, dist, alt, piv, r, ref):
    s = bpy.context.scene
    bpy.context.view_layer.update()
    L, H = s.render.resolution_x, s.render.resolution_y
    ax, ay = -janela[0] * ppm, janela[3] * ppm
    pts = {}
    for k, p in PONTOS.items():
        q = r.matrix_world @ Vector(p)
        c = world_to_camera_view(s, cam, q)
        pts[k] = [round((c.x * L - ax) / ppm, 4), round((ay - (1 - c.y) * H) / ppm, 4)]
    META[nome] = {"ppm": ppm, "ax": ax, "ay": ay, "w": L, "h": H, "dist": dist, "alt": alt, "ref": ref, "pontos": pts}


def salvar_meta(grupo):
    json.dump(META, open(f"{PASTA}/meta_{QUAL}_{grupo}.json", "w"), indent=0)
    META.clear()


FREIO = ["lanterna"]
if "tras" in GRUPOS:
    J, PPM = (-1.3, 1.3, .2, 2.0), 384
    for dano in (0, 1, 2):
        cam, luzes, r, piv, corpo, rodas = cena(dano)
        r.location = (0, -EIXO, 0)
        dados = Dados(PINT)
        camera_jogo(cam, 6.25, 3.2, PPM, J)
        for i, a in enumerate(ANG):
            piv.rotation_euler = (0, 0, math.radians(-a))
            for q in rodas:
                mostrar(q, False)
            emitir("lanterna", .9)
            render(f"{PASTA}/{QUAL}_tras_d{dano}_{i}.png", 22)
            emitir("lanterna", 0)
            if dano:
                continue
            registrar(f"tras_{i}", cam, J, PPM, 6.25, 3.2, piv, r, -EIXO)
            dados.render(f"{PASTA}/{QUAL}_tras_aux_{i}.png")
            ver_camera(corpo, False)
            for f in range(3):
                mostrar(rodas[f], True)
                render(f"{PASTA}/{QUAL}_tras_roda{f}_{i}.png", 14)
                mostrar(rodas[f], False)
            ver_camera(corpo, True)
            mostrar(rodas[0], True)
            so_luz(cam, FREIO, 9, f"{PASTA}/{QUAL}_tras_freio_{i}.png", luzes)
            if QUAL == "viatura":
                so_luz(cam, ["giro_v"], 11, f"{PASTA}/{QUAL}_tras_verm_{i}.png", luzes)
                so_luz(cam, ["giro_a"], 14, f"{PASTA}/{QUAL}_tras_azul_{i}.png", luzes)
    salvar_meta("tras")

if "frente" in GRUPOS:
    J, PPM = (-1.4, 1.4, .25, 2.1), 170
    yf = 2.5
    cam, luzes, r, piv, corpo, rodas = cena(0)
    for q in rodas[1:]:
        mostrar(q, False)
    r.location = (0, -yf, 0)
    camera_jogo(cam, 10, 1.7, PPM, J, frente=True)
    dados = Dados(PINT)
    for i, a in enumerate((-12, 0, 12)):
        piv.rotation_euler = (0, 0, math.radians(-a))
        render(f"{PASTA}/{QUAL}_frente_{i}.png", 22)
        registrar(f"frente_{i}", cam, J, PPM, 10, 1.7, piv, r, yf)
        dados.render(f"{PASTA}/{QUAL}_frente_aux_{i}.png")
        so_luz(cam, ["farol"], 7, f"{PASTA}/{QUAL}_frente_farol_{i}.png", luzes)
        if QUAL == "viatura":
            so_luz(cam, ["giro_v"], 11, f"{PASTA}/{QUAL}_frente_verm_{i}.png", luzes)
            so_luz(cam, ["giro_a"], 14, f"{PASTA}/{QUAL}_frente_azul_{i}.png", luzes)
    salvar_meta("frente")

if "giro" in GRUPOS:
    J, PPM = (-2.9, 2.9, 1.0, 2.2), 150
    for dano in (0, 2):
        cam, luzes, r, piv, corpo, rodas = cena(dano)
        for q in rodas[1:]:
            mostrar(q, False)
        camera_jogo(cam, 8.5, 3.2, PPM, J)
        dados = Dados(PINT)
        for i in range(8):
            piv.rotation_euler = (0, 0, math.radians(-45 * i))
            render(f"{PASTA}/{QUAL}_giro_d{dano}_{i}.png", 22)
            if dano == 0:
                registrar(f"giro_{i}", cam, J, PPM, 8.5, 3.2, piv, r, 0)
                dados.render(f"{PASTA}/{QUAL}_giro_aux_{i}.png")
    salvar_meta("giro")

if "longe" in GRUPOS:
    J, PPM = (-1.4, 1.4, .25, 2.1), 128
    cam, luzes, r, piv, corpo, rodas = cena(0)
    for q in rodas[1:]:
        mostrar(q, False)
    r.location = (0, -EIXO, 0)
    camera_jogo(cam, 24, 3.2, PPM, J)
    dados = Dados(PINT)
    for i, a in enumerate(ANG):
        piv.rotation_euler = (0, 0, math.radians(-a))
        emitir("lanterna", .9)
        render(f"{PASTA}/{QUAL}_longe_{i}.png", 26)
        emitir("lanterna", 0)
        registrar(f"longe_{i}", cam, J, PPM, 24, 3.2, piv, r, -EIXO)
        dados.render(f"{PASTA}/{QUAL}_longe_aux_{i}.png")
    salvar_meta("longe")
print("PRONTO", QUAL)
