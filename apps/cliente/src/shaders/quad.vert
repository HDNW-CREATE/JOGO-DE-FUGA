#version 300 es
precision highp float;
// Formato único de tudo que é imagem: carro, árvore, placa, partícula, sombra e mancha no chão.
in vec4 aPos;     // X, Y, z e altura do chão embaixo do objeto (para o reflexo)
in vec2 aUv;
in vec4 aCor;     // cor que multiplica e transparência
in vec4 aLuz;     // luz recebida (dividida por 2) e neblina
in vec4 aMat;     // textura, tipo, sujeira, brilho próprio
in vec4 aLado;    // sirene vermelha, sirene azul, contraluz, sol
in vec4 aTinta;   // cor nova da pintura e quanto trocar
in float aCorte;  // linha da lombada: abaixo dela não aparece
out vec2 vUv;
out vec4 vCor;
out vec4 vLuz;
out vec4 vLado;
out vec4 vTinta;
out vec4 vFim;    // corte, z, X, sem uso
flat out ivec2 vTex;
out vec2 vMat;
//#comum
void main() {
  vec3 p = aPos.xyz;
  if (uProj.w > 0.5) p.y = 2.0 * aPos.w - p.y;
  gl_Position = projetar(p);
  vUv = aUv;
  vCor = aCor;
  vLuz = vec4(aLuz.rgb * 2.0, aLuz.a);
  vLado = aLado;
  vTinta = aTinta;
  vTex = ivec2(int(aMat.x * 255.0 + 0.5), int(aMat.y * 255.0 + 0.5));
  vMat = aMat.zw;
  vFim = vec4(p.y * uProj.y / p.z + uProj.z - aCorte, p.z, p.x, 0.0) ;
  vFim.xzw *= p.z;
}
