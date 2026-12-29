#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vCor;
in vec4 vLuz;
in vec4 vLado;
in vec4 vTinta;
in vec4 vFim;
flat in ivec2 vTex;
in vec2 vMat;
out vec4 saida;
uniform sampler2D uT0; uniform sampler2D uT1; uniform sampler2D uT2; uniform sampler2D uT3; uniform sampler2D uT4;
uniform sampler2D uT5; uniform sampler2D uT6; uniform sampler2D uT7; uniform sampler2D uT8; uniform sampler2D uT9; uniform sampler2D uT10;
uniform sampler2D uA3; uniform sampler2D uA4; uniform sampler2D uA6; uniform sampler2D uA7; uniform sampler2D uA9;
uniform vec4 uReflexoCfg; // 1 = desenhando o reflexo, 1 = retrovisor
//#ambiente

vec4 ler(int t, vec2 uv, float l) {
  if (t < 5) {
    if (t < 2) return t == 0 ? textureLod(uT0, uv, l) : textureLod(uT1, uv, l);
    if (t == 2) return textureLod(uT2, uv, l);
    return t == 3 ? textureLod(uT3, uv, l) : textureLod(uT4, uv, l);
  }
  if (t < 8) {
    if (t == 5) return textureLod(uT5, uv, l);
    return t == 6 ? textureLod(uT6, uv, l) : textureLod(uT7, uv, l);
  }
  if (t == 8) return textureLod(uT8, uv, l);
  return t == 9 ? textureLod(uT9, uv, l) : textureLod(uT10, uv, l);
}
vec3 lerAux(int t, vec2 uv, float l) {
  if (t == 3) return textureLod(uA3, uv, l).rgb;
  if (t == 4) return textureLod(uA4, uv, l).rgb;
  if (t == 6) return textureLod(uA6, uv, l).rgb;
  if (t == 7) return textureLod(uA7, uv, l).rgb;
  if (t == 9) return textureLod(uA9, uv, l).rgb;
  return vec3(0.5, 0.60, 0.0);
}
float ruidinho(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1, 0), vec2(12.99, 78.23)), dot(i + vec2(0, 1), vec2(12.99, 78.23)), dot(i + 1.0, vec2(12.99, 78.23)))) * 43758.55);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}

// tipos: 0 objeto, 1 luz somada, 2 partícula sem luz própria, 3 folhagem, 4 carro com pintura, 5 objeto com lâmpadas, 6 facho de luz
void main() {
  if (vFim.x < 0.0 && uReflexoCfg.x < 0.5) discard;
  int tipo = vTex.y;
  // nível da miniatura limitado a 3, para as figuras vizinhas do atlas não vazarem
  vec2 dx = dFdx(vUv) * 2048.0, dy = dFdy(vUv) * 2048.0;
  float nivel = clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-6) - 0.25, 0.0, 3.0);
  vec4 t = ler(vTex.x, vUv, nivel);
  if (tipo == 1) {
    // luz: a cor vem aberta no RGB e a força no alfa
    vec3 l = t.rgb * vCor.rgb * vCor.a * (1.0 - vLuz.a * 0.6) * 2.0;
    saida = vec4(l, 0.0);
    return;
  }
  if (tipo == 6) {
    float n = 0.65 + 0.35 * ruidinho(vec2(vUv.x * 40.0, vUv.y * 40.0));
    saida = vec4(vCor.rgb * vCor.a * t.a * n, 0.0);
    return;
  }
  float a = t.a * vCor.a;
  if (a < 0.004) discard;
  vec3 cor = t.a > 0.0 ? t.rgb / t.a : t.rgb;
  float sol = vLado.w;
  vec3 luz = vLuz.rgb;
  float emite = 0.0;
  if (tipo == 4) {
    vec3 ax = lerAux(vTex.x, vUv, max(nivel - 1.0, 0.0));
    float mask = clamp(ax.b * 1.15 - 0.05, 0.0, 1.0);
    // troca a cor da pintura mantendo sombra e brilho do desenho
    float lum = max(cor.r, max(cor.g, cor.b));
    float claro = min(cor.r, min(cor.g, cor.b));
    vec3 nova = vTinta.rgb * (0.10 + 1.02 * lum) + smoothstep(0.26, 1.0, claro) * 0.55 * (1.0 - min(vTinta.r, min(vTinta.g, vTinta.b))); // tinta clara não estoura
    if (vCor.r < 0.9) {
      // faixa do capô: é a parte cinza dentro da pintura. vCor.r diz qual desenho a pessoa escolheu
      int fx = int(vCor.r * 10.0 + 0.5);
      float cinza = (1.0 - smoothstep(0.16, 0.34, (lum - claro) / max(lum, 0.02))) * (1.0 - smoothstep(0.62, 0.80, claro));
      vec3 cf = fx == 1 ? vec3(1.55, 1.52, 1.45) : fx == 2 ? vec3(1.75, 1.25, 0.16) : fx == 3 ? vec3(1.35, 0.14, 0.10) : fx == 4 ? vec3(0.16, 0.85, 0.50) : vTinta.rgb * 1.7;
      if (fx == 0) nova = mix(nova, cor, cinza);
      else nova = mix(nova, cf * (0.16 + 1.15 * lum), cinza);
    }
    cor = mix(cor, nova, mask * vTinta.a);
    // relevo: x = lado, y = para cima
    vec2 n = (ax.rg - 0.5) * 2.0;
    n.y = ax.g * 2.0 - 1.0;
    float f = uTec1.y;
    float lx = dot(vec3(n.x, n.y, uReflexoCfg.y > 0.5 ? 0.35 : -0.35), normalize(uSolDir));
    luz *= 1.0 + f * 0.28 * n.y;
    luz += uSolCor * sol * f * (max(0.0, lx) * 0.75 - 0.10);
    // a pintura guarda a própria cor mesmo no pôr do sol
    luz = mix(vec3(dot(luz, vec3(0.34, 0.40, 0.26))), luz, 0.45);
    // sirenes: vermelho de um lado, azul do outro
    luz += vec3(1.0, 0.06, 0.04) * vLado.x * mix(0.6, max(0.0, -n.x * 0.9 + 0.42), f);
    luz += vec3(0.07, 0.22, 1.0) * vLado.y * mix(0.6, max(0.0, n.x * 0.9 + 0.42), f);
    // céu refletido na pintura e no vidro
    float beira = pow(clamp(1.0 - abs(n.y) * 0.6 - 0.2, 0.0, 1.0), 2.0) * abs(n.x);
    cor += (uAmb * 0.35 + uSolCor * max(0.0, n.x * sign(uSolDir.x)) * sol * 0.6) * beira * 0.30 * uTec2.x;
    // barro: sobe de baixo para cima, em manchas
    if (vMat.x > 0.01) {
      float b = ruidinho(vUv * 210.0) * 0.55 + ruidinho(vUv * 620.0) * 0.45;
      float alt = vCor.b; // altura dentro do carro chega pela cor
      float suja = smoothstep(0.0, 0.28, vMat.x * 1.25 - alt * 0.72 - b * 0.55 + 0.05);
      cor = mix(cor, vec3(0.235, 0.135, 0.070) * (0.65 + b * 0.7), suja * 0.92);
    }
    cor *= luz;
  } else if (tipo == 3) {
    // folha contra a luz acende
    cor = cor * vCor.rgb * luz + cor * uSolCor * vLado.z * (0.55 + 0.9 * max(cor.r, cor.g)) * uTec2.w;
  } else if (tipo == 5) {
    float l = max(cor.r, max(cor.g, cor.b));
    emite = smoothstep(0.93, 1.0, l) * vMat.y;
    vec3 quente = mix(vec3(1.0, 0.70, 0.36), cor, 0.55);
    cor = mix(cor * vCor.rgb * luz, quente * 1.15, emite);
  } else {
    cor = cor * vCor.rgb * luz;
    cor += (vec3(1.0, 0.05, 0.03) * vLado.x + vec3(0.06, 0.2, 1.0) * vLado.y) * 0.30 * t.a;
    cor = mix(cor, t.rgb / max(t.a, 0.001) * vCor.rgb, vMat.y);
  }
  float f = vLuz.a * (1.0 - emite * 0.55);
  cor = mix(cor, corNevoa(vFim.z / max(vFim.y, 0.001), vFim.y), f);
  saida = vec4(max(cor, 0.0) * a, a);
}
