#version 300 es
precision highp float;
// Desfoque na direção do ponto de fuga. O alfa da cena diz o que pode borrar (1) e o que fica nítido (0).
in vec2 vUv;
out vec4 saida;
uniform sampler2D uCena;
uniform vec4 uBorrao;   // x e y do ponto de fuga, força, amostras
void main() {
  vec4 c = texture(uCena, vUv);
  vec2 d = vUv - uBorrao.xy;
  float r = length(d);
  float f = uBorrao.z * smoothstep(0.10, 0.75, r) * c.a;
  if (f < 0.002) { saida = vec4(c.rgb, 1.0); return; }
  float n = uBorrao.w;
  // ruído fino troca o serrilhado das amostras por grão
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 soma = c.rgb;
  float peso = 1.0;
  for (float i = 0.0; i < 12.0; i += 1.0) {
    if (i >= n) break;
    float t = (i + j) / n;
    vec4 a = texture(uCena, vUv - d * f * (t - 0.35));
    float w = a.a + 0.001;
    soma += a.rgb * w;
    peso += w;
  }
  saida = vec4(soma / peso, 1.0);
}
