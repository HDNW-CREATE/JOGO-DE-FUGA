#version 300 es
precision highp float;
// Último passe, uma única vez: brilho, tons de filme, vinheta, grão, barro na tela e retrovisor.
in vec2 vUv;
out vec4 saida;
uniform sampler2D uCena;
uniform sampler2D uBrilho;
uniform sampler2D uRetro;
uniform sampler2D uRuido;
uniform vec4 uGrade;    // exposição, contraste, saturação, força da correção
uniform vec4 uEfeito;   // brilho, vinheta, grão, tempo
uniform vec4 uTela3;    // barro na tela, chuva no vidro, dano, proporção
uniform vec4 uRetroRet; // retrovisor: x, y, largura, altura (0-1, de baixo); largura 0 = escondido
uniform vec4 uPixel;    // tamanho do pixel da cena, nitidez, apagão do painel
uniform vec3 uSombraCor;
uniform vec3 uLuzCor2;

vec3 filme(vec3 x) {
  // mantém os tons médios e só segura os claros, como um filme
  x = max(vec3(0.0), x);
  vec3 alto = 0.62 + 0.38 * (1.0 - exp(-(x - 0.62) / 0.38));
  vec3 canal = mix(x, alto, step(0.62, x));
  // segurar os três canais juntos mantém o tom: o laranja não vira amarelo
  float m = max(x.r, max(x.g, x.b));
  float s = m > 0.62 ? (0.62 + 0.38 * (1.0 - exp(-(m - 0.62) / 0.38))) / m : 1.0;
  return mix(canal, x * s, 0.6);
}
void main() {
  vec2 uv = vUv;
  vec2 m = vUv - 0.5;
  float gota = 0.0;
  if (uTela3.y > 0.01) {
    // gotas de chuva no vidro
    vec2 g = vec2(vUv.x * uTela3.w, vUv.y) * 9.0;
    g.y += uEfeito.w * 0.12;
    vec2 c = floor(g), f = fract(g) - 0.5;
    float h = fract(sin(dot(c, vec2(27.1, 61.7))) * 4375.5);
    vec2 o = f - (vec2(h, fract(h * 17.0)) - 0.5) * 0.6;
    float vida = fract(uEfeito.w * 0.22 + h * 7.0);
    float r = 0.11 * h * (1.0 - vida) + 0.01;
    gota = (1.0 - smoothstep(r * 0.6, r, length(o * vec2(1.25, 1.0)))) * step(0.60, h) * uTela3.y;
    uv += o * gota * 0.22;
  }
  vec3 c = texture(uCena, uv).rgb;
  if (uPixel.z > 0.0) {
    // nitidez leve quando a resolução interna baixa
    vec3 b = texture(uCena, uv + vec2(uPixel.x, 0.0)).rgb + texture(uCena, uv - vec2(uPixel.x, 0.0)).rgb + texture(uCena, uv + vec2(0.0, uPixel.y)).rgb + texture(uCena, uv - vec2(0.0, uPixel.y)).rgb;
    c = max(vec3(0.0), c + (c - b * 0.25) * uPixel.z);
  }
  vec3 br = texture(uBrilho, uv).rgb;
  c += br * uEfeito.x;
  vec3 cru = c;
  // correção de cor
  c *= uGrade.x;
  c = filme(c);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uGrade.z);
  c = mix(c * uSombraCor, c * uLuzCor2, smoothstep(0.05, 0.65, l));
  c = mix(vec3(0.5), c, uGrade.y);
  c = mix(clamp(cru, 0.0, 1.0), c, uGrade.w);
  // barro na tela
  if (uTela3.x > 0.01) {
    vec2 q = vec2(vUv.x * uTela3.w, vUv.y);
    float b = texture(uRuido, q * 1.3).a * 0.6 + texture(uRuido, q * 5.0).g * 0.45;
    float s = smoothstep(1.02 - uTela3.x * 0.34, 1.10 - uTela3.x * 0.34, b + dot(m, m) * 0.5);
    c = mix(c, vec3(0.16, 0.095, 0.05) * (0.7 + b * 0.5), s * 0.88);
  }
  c *= 1.0 - uEfeito.y * smoothstep(0.22, 0.95, dot(m, m) * 2.2);
  c += vec3(0.55, 0.03, 0.0) * uTela3.z * smoothstep(0.12, 0.55, dot(m, m));
  // retrovisor com moldura de cantos cortados
  if (uRetroRet.z > 0.0) {
    vec2 q = (vUv - uRetroRet.xy) / uRetroRet.zw;
    vec2 a = abs(q - 0.5);
    float prop = uRetroRet.z / uRetroRet.w * uTela3.w;
    vec2 e = (0.5 - a) * vec2(prop, 1.0);
    float d = min(min(e.x, e.y), (e.x + e.y - 0.16) * 0.7071);
    float fora = smoothstep(-0.050, -0.035, d), dent = smoothstep(0.0, 0.012, d);
    if (fora > 0.0) {
      vec3 r = texture(uRetro, vec2(q.x, q.y)).rgb;
      r = filme(r * uGrade.x * 1.15);
      r *= 1.0 - 0.35 * smoothstep(0.28, 0.5, a.x);
      r += vec3(0.05) * smoothstep(0.80, 1.0, q.y + q.x * 0.15);
      vec3 mold = vec3(0.045, 0.05, 0.05) + 0.10 * smoothstep(-0.02, 0.0, -abs(d + 0.022) + 0.004);
      c = mix(c, mix(mold, r, dent), fora);
    }
  }
  float gr = fract(sin(dot(gl_FragCoord.xy + fract(uEfeito.w) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c += gr * uEfeito.z * (1.0 - l * 0.6);
  saida = vec4(clamp(c, 0.0, 1.0), 1.0);
}
