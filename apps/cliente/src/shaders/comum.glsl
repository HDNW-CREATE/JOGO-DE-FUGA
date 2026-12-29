// Projeção da estrada. Tudo chega em metros, já relativo à câmera:
//   X = lado, Y = altura, z = distância para a frente.
// gl_Position com w = z faz a placa de vídeo corrigir a perspectiva da textura.
uniform vec4 uProj;    // 2*foco/largura, 2*foco/altura, 1-2*horizonte, espelho(1 = desenha o reflexo)
uniform vec4 uGiro;    // cosseno e seno da inclinação da câmera, proporção da tela, folga da profundidade
uniform vec2 uTremor;  // deslocamento da tela em batidas

vec4 projetar(vec3 p) {
  vec2 c = vec2(p.x * uProj.x, p.y * uProj.y + uProj.z * p.z);
  c.x *= uGiro.z;
  c = vec2(c.x * uGiro.x - c.y * uGiro.y, c.x * uGiro.y + c.y * uGiro.x);
  c.x /= uGiro.z;
  // o z do meio guarda a profundidade (perto 0,5 m; longe 420 m): é ele que faz lombadas e barrancos esconderem o que está atrás
  return vec4(c + uTremor * p.z, 1.002384 * p.z * uGiro.w - 1.001192, p.z);
}
