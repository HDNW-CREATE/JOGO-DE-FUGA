#version 300 es
precision highp float;
in vec3 aPos;
in vec2 aPista;   // lado (m) e distância na pista (m)
in vec4 aZona;    // atalho (-1/1), oficina (-1/1), ponte, túnel
in vec4 aExtra;   // molhado, íngreme, cidade, altura do terreno
out vec3 vPos;
out vec2 vPista;
out vec4 vZona;
out vec4 vExtra;
//#comum
void main() {
  vPos = aPos;
  vPista = aPista;
  vZona = aZona;
  vExtra = aExtra;
  gl_Position = projetar(aPos);
}
