#version 300 es
precision highp float;
// Separa só o que é bem claro, para o brilho
in vec2 vUv;
out vec4 saida;
uniform sampler2D uCena;
uniform vec4 uPasso; // tamanho do pixel, limite, modo (0 separa, 1 borra na horizontal, 2 na vertical)
void main() {
  if (uPasso.w < 0.5) {
    vec3 s = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0) * uPasso.xy;
      vec3 c = texture(uCena, vUv + o).rgb;
      float l = max(c.r, max(c.g, c.b));
      s += c * smoothstep(uPasso.z, uPasso.z + 0.42, l);
    }
    saida = vec4(s * 0.25, 1.0);
    return;
  }
  vec2 e = uPasso.w < 1.5 ? vec2(uPasso.x, 0.0) : vec2(0.0, uPasso.y);
  vec3 s = texture(uCena, vUv).rgb * 0.227;
  s += (texture(uCena, vUv + e * 1.385).rgb + texture(uCena, vUv - e * 1.385).rgb) * 0.316;
  s += (texture(uCena, vUv + e * 3.231).rgb + texture(uCena, vUv - e * 3.231).rgb) * 0.0703;
  saida = vec4(s, 1.0);
}
