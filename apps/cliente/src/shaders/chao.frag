#version 300 es
precision highp float;
// Tudo que fica deitado na pista: manchas, sombras, marcas de pneu e poças de luz.
in vec2 vUv;
in vec4 vCor;
in vec4 vLuz;
in vec4 vLado;
in vec4 vTinta;
in vec4 vFim;
flat in ivec2 vTex;
in vec2 vMat;
out vec4 saida;
uniform sampler2D uT0;      // marcas
uniform sampler2D uT1;      // natureza
uniform sampler2D uT2;      // objetos
uniform sampler2D uT5;      // placas e itens
uniform sampler2D uRuido;
uniform sampler2D uReflexo;
uniform vec4 uTela2;        // largura, altura, tempo, qualidade
//#ambiente
// tipos: 0 mancha comum, 1 poça, 2 óleo, 3 lama, 4 sombra projetada, 5 luz no chão, 6 pintura que brilha
void main() {
  int tipo = vTex.y;
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  float borra = tipo == 4 ? 3.0 : 1.0;   // sombra lida em resolução menor: borda macia
  vec4 t = vTex.x == 0 ? textureGrad(uT0, vUv, dx * borra, dy * borra) : vTex.x == 1 ? textureGrad(uT1, vUv, dx * borra, dy * borra) : vTex.x == 2 ? textureGrad(uT2, vUv, dx * borra, dy * borra) : textureGrad(uT5, vUv, dx * borra, dy * borra);
  float z = vFim.y;
  float f = vLuz.a;
  if (tipo == 4) {
    float a = t.a * vCor.a * (1.0 - f);
    saida = vec4(uAmb * 0.02 * a, a);
    return;
  }
  if (tipo == 5) {
    saida = vec4(vCor.rgb * vCor.a * t.a * (1.0 - f), 0.0);
    return;
  }
  float a = t.a * vCor.a;
  if (a < 0.004) discard;
  vec3 cor = (t.a > 0.0 ? t.rgb / t.a : t.rgb) * vCor.rgb;
  vec2 uv = gl_FragCoord.xy / uTela2.xy;
  if (tipo >= 1 && tipo <= 3) {
    vec2 p = vTinta.xy * vec2(40.0, 40.0);
    vec2 n = (texture(uRuido, vUv * 9.0 + uTela2.z * vec2(0.020, 0.013)).rg - 0.5) * 2.0;
    vec3 V = normalize(vec3(-vFim.z / max(z, 0.01), 3.0, -z));
    float fres = 0.05 + 0.95 * pow(1.0 - V.y, 4.0);
    float forca = tipo == 1 ? 1.0 : tipo == 2 ? 0.85 : 0.30;
    vec3 rf = texture(uReflexo, uv + n * vec2(0.010, 0.016) * (tipo == 3 ? 3.0 : 1.0)).rgb;
    vec3 L = normalize(uSolDir);
    vec3 N = normalize(vec3(n.x * 0.22, 1.0, n.y * 0.22));
    float br = pow(max(dot(reflect(-V, N), L), 0.0), tipo == 3 ? 24.0 : 240.0);
    cor = cor * vLuz.rgb;
    float anel = smoothstep(0.55, 0.98, t.a) * (1.0 - smoothstep(0.98, 1.0, t.a)); 
    if (tipo == 2) {
      // película colorida do óleo
      float h = texture(uRuido, vUv * 5.0).r * 7.0 + V.y * 6.0;
      cor += (0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + h * 3.0)) * 0.10 * (0.3 + vLuz.rgb);
    }
    cor += rf * forca * mix(0.35, 0.95, clamp(fres * 1.6, 0.0, 1.0)) * mix(0.35, 1.0, uTec2.z);
    cor += uSolCor * br * (tipo == 3 ? 0.5 : 2.4) * uTec1.z + uAmb * anel * 0.12;
  } else {
    cor *= vLuz.rgb;
    if (tipo == 6) cor += t.rgb * vCor.rgb * vMat.y;
  }
  cor = mix(cor, corNevoa(vFim.z / max(z, 0.01), z), f);
  saida = vec4(max(cor, 0.0) * a, a);
}
