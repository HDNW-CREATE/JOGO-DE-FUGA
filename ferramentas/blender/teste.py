import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import time
from base import *
import carros
qual, ang, dano, saida, modo = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), sys.argv[4], (sys.argv[5] if len(sys.argv) > 5 else "tras")
limpar(); cam = preparar_render(16); luz_padrao()
r = getattr(carros, qual)(dano)
M = carros.mats_comuns()
getattr(carros, "rodas_" + qual)(M, 0.2, r)
piv = bpy.data.objects.new("piv", None); bpy.context.scene.collection.objects.link(piv)
r.parent = piv; r.location = (0, 1.58 if qual == 'cupe' else 1.62, 0)
piv.rotation_euler = (0, 0, math.radians(ang))
t = time.time()
if modo == "tras":
    camera_jogo(cam, 6.25, 3.2, 384, (-1.3, 1.3, .2, 2.0))
elif modo == "frente":
    camera_jogo(cam, 8, 1.6, 300, (-1.6, 1.6, .2, 1.7), y_ref=2.8, frente=True)
else:
    camera_jogo(cam, 7.5, 2.6, 200, (-3, 3, 1.4, 2.0))
render(saida); print("tempo", time.time() - t)
