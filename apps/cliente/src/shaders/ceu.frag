#version 300 es
precision highp float;
// Céu em camadas: degradê, sol ou lua, estrelas, nuvens e três fundos de paisagem por trecho.
in vec2 vUv;
out vec4 saida;
uniform sampler2D uRuido;
uniform sampler2D uFundoA;
uniform sampler2D uFundoB;
uniform vec4 uCeu;        // proporção (largura/altura), horizonte (0-1 de baixo), giro em telas, tempo
uniform vec4 uCeu2;       // mistura entre trechos, espelho, inclinação da estrada, foco
uniform vec3 uAlto;
uniform vec3 uMeio;
uniform vec3 uBaixo;
uniform vec4 uSolPos;     // x e y em alturas de tela a partir do horizonte, tamanho, brilho
uniform vec4 uNuvem;      // cobertura, claridade, estrelas, relâmpago
uniform vec3 uNuvemCor;
uniform vec4 uCamA[3];    // topo e altura na textura, passo entre metades, altura em px
uniform vec4 uCamB[3];
uniform vec4 uTintaA[3];  // cor da camada e neblina
uniform vec4 uTintaB[3];
uniform vec2 uTamA;
uniform vec2 uTamB;
uniform vec2 uGiroTela;   // seno da inclinação da câmera, tremor
//#ambiente

vec4 camada(sampler2D tex, vec4 cam, vec2 tam, float x, float y, float esc) {
  // y em px da textura acima da base; a volta inteira tem 2 metades empilhadas
  float h = cam.y;
  float linha = h - y;
  if (linha < 0.5) return vec4(0.0);
  linha = min(linha, h - 1.5);
  float metade = tam.x - 4.0;
  float u = mod(x, metade * 2.0);
  float k = floor(u / metade);
  float px = u - k * metade + 2.0;
  vec2 uv = vec2(px, cam.x + 1.0 + k * cam.z + linha) / tam;
  vec4 c = textureLod(tex, uv, esc);
  return c;
}

void main() {
  vec2 q = vec2((vUv.x - 0.5) * uCeu.x, vUv.y - uCeu.y);
  q = vec2(q.x + q.y * uGiroTela.x, q.y - q.x * uGiroTela.x);
  if (uCeu2.y > 0.5) q.y = -q.y;
  q.y += uCeu2.z;
  float y = max(q.y, 0.0);
  float h = clamp(y / 0.64, 0.0, 1.0);
  vec3 cor = mix(uBaixo, uMeio, smoothstep(0.0, 0.34, h));
  cor = mix(cor, uAlto, smoothstep(0.22, 1.0, h));

  vec2 d = vec2(q.x, y) - uSolPos.xy;
  float ds = length(d);
  // estrelas
  if (uNuvem.z > 0.01) {
    vec2 g = vec2(q.x + uCeu.z * 0.25, y) * 70.0;
    vec2 c = floor(g);
    float r = fract(sin(dot(c, vec2(41.3, 289.1))) * 45758.5);
    vec2 o = vec2(fract(r * 91.7), fract(r * 37.3)) * 0.7 + 0.15;
    float e = smoothstep(0.10, 0.0, length(fract(g) - o)) * step(0.90, r) * (0.55 + 0.45 * sin(uCeu.w * (1.0 + r * 3.0) + r * 50.0));
    cor += e * uNuvem.z * smoothstep(0.05, 0.4, h);
  }
  // sol ou lua com halo
  float halo = exp(-ds * 7.0) * 0.55 + exp(-ds * 2.4) * 0.26;
  cor += uSolCor * halo * uSolPos.w;
  // nuvens: duas camadas de ruído, com o lado do sol mais claro
  vec2 pn = vec2(q.x + uCeu.z * 0.30, 0.0) / (0.24 + y * 1.35) * 0.20;
  pn.y = 0.85 / (0.24 + y * 1.35) * 0.55 + uCeu.w * 0.0012;
  pn.x += uCeu.w * 0.0015;
  float n = texture(uRuido, pn).r * 0.62 + texture(uRuido, pn * 2.7 + 0.31).g * 0.30 + texture(uRuido, pn * 7.0).g * 0.10;
  vec2 ps = normalize(-d + 0.0001) * 0.022;
  float n2 = texture(uRuido, pn + vec2(ps.x, -ps.y)).r * 0.62 + texture(uRuido, pn * 2.7 + 0.31 + vec2(ps.x, -ps.y) * 2.0).g * 0.30 + 0.05;
  float cob = smoothstep(1.0 - uNuvem.x, 1.0 - uNuvem.x + 0.30, n) * smoothstep(0.02, 0.16, y);
  float luzN = clamp(0.5 + (n - n2) * 4.2, 0.0, 1.3);
  vec3 cn = uNuvemCor * (0.45 + 0.65 * luzN * uNuvem.y) + uSolCor * (exp(-ds * 3.2) * 0.65 * luzN) * uSolPos.w;
  cor = mix(cor, cn, cob * 0.92);
  cor += vec3(0.65, 0.72, 0.95) * uNuvem.w * (0.25 + 0.6 * cob);
  float disco = smoothstep(uSolPos.z, uSolPos.z * 0.86, ds) * (1.0 - cob * 0.85);
  cor += (uSolCor * 1.6 + 0.25) * disco * step(0.0001, uSolPos.z);

  // paisagem: cada camada anda numa velocidade
  float px = 1000.0;
  float aa = 0.0;
  float andar[3] = float[3](0.34, 0.52, 0.80);
  float amp[3] = float[3](1.0, 1.0, 1.0);
  for (int i = 0; i < 3; i++) {
    float sobe = float(i) * -0.004 - 0.012;
    float yy = (q.y - sobe) * px;
    float xx = q.x * px + uCeu.z * andar[i] * px + float(i) * 733.0;
    float zf = i == 0 ? 0.86 : i == 1 ? 0.62 : 0.34;
    if (uCeu2.x < 0.995) {
      vec4 c = camada(uFundoA, uCamA[i], uTamA, xx, yy, 0.0);
      vec3 k = (c.a > 0.0 ? c.rgb / max(c.a, 0.01) : c.rgb) * uTintaA[i].rgb;
      vec3 nb = mix(uBaixo, corNevoa(q.x, 1.0), 0.6);
      float base = smoothstep(0.14, -0.02, q.y) * 0.30;
      k = mix(k, nb, clamp(uTintaA[i].a + base, 0.0, 1.0));
      cor = mix(cor, k, c.a * (1.0 - uCeu2.x * step(0.001, uCeu2.x)));
    }
    if (uCeu2.x > 0.005) {
      vec4 c = camada(uFundoB, uCamB[i], uTamB, xx, yy, 0.0);
      vec3 k = (c.a > 0.0 ? c.rgb / max(c.a, 0.01) : c.rgb) * uTintaB[i].rgb;
      vec3 nb = mix(uBaixo, corNevoa(q.x, 1.0), 0.6);
      float base = smoothstep(0.14, -0.02, q.y) * 0.30;
      k = mix(k, nb, clamp(uTintaB[i].a + base, 0.0, 1.0));
      cor = mix(cor, k, c.a * smoothstep(0.0, 1.0, uCeu2.x));
    }
  }
  if (q.y < -0.010) {
    // fundo do vale: o que aparece quando o terreno desce mais que a malha da estrada
    float xx = q.x * px * 1.6 + uCeu.z * 0.80 * px;
    float yy = 10.0 + (-0.010 - q.y) * px * 0.55;
    vec3 a = camada(uFundoA, uCamA[2], uTamA, xx, mod(yy, uCamA[2].y * 0.45), 1.5).rgb * uTintaA[2].rgb;
    vec3 b = camada(uFundoB, uCamB[2], uTamB, xx, mod(yy, uCamB[2].y * 0.45), 1.5).rgb * uTintaB[2].rgb;
    vec3 vale = mix(a, b, uCeu2.x) * 0.62;
    vale = mix(vale, mix(uBaixo, corNevoa(q.x, 1.0), 0.6), 0.16 + 0.34 * exp(q.y * 14.0));
    cor = mix(cor, vale, smoothstep(-0.010, -0.022, q.y));
  }
  saida = vec4(max(cor, 0.0), 1.0);
}
