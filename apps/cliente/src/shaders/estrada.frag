#version 300 es
precision highp float;
in vec3 vPos;
in vec2 vPista;
in vec4 vZona;
in vec4 vExtra;
out vec4 saida;
uniform sampler2D uRuido;
uniform sampler2D uAsfalto;
uniform sampler2D uChao;
uniform sampler2D uReflexo;
uniform vec4 uCarro;       // s e x do meu carro, força do farol, alcance
uniform vec4 uTela2;       // largura, altura, tempo, qualidade
uniform vec4 uLuzPos[6];   // X, Y, z, raio
uniform vec4 uLuzCor[6];   // cor e força
uniform vec4 uFeixe[4];    // faróis de outros carros: s, x, força, sentido
uniform vec3 uGramaA;
uniform vec3 uGramaB;
uniform vec3 uTerraCor;
uniform vec3 uRochaCor;
uniform vec4 uCidade;      // luz dos postes, passo entre postes, tachões, guia do melhor caminho
//#ambiente

const float FAIXA = 3.5;
float faixaLisa(float d, float l, float e) { return 1.0 - smoothstep(l - e, l + e, abs(d)); }

void main() {
  float x = vPista.x, s = vPista.y, z = vPos.z;
  float ax = abs(x);
  vec2 p = vec2(x, s);
  float perto = 1.0 / (1.0 + z * 0.035);
  float fina = clamp(1.0 - z / 90.0, 0.0, 1.0);

  // ruído em três escalas, em posição de mundo: 60 m, 12 m e 3 m
  vec4 r60 = texture(uRuido, p / 60.0);
  vec4 r12 = texture(uRuido, p.yx / 12.0 + 0.37);
  vec4 r3 = texture(uRuido, p / 3.0);
  float g = uTec1.x;
  float n60 = mix(0.5, r60.r, g), n12 = mix(0.5, r12.g, g), n3 = mix(0.5, r3.b, g);

  float ponte = vZona.z, tunel = vZona.w, cidade = vExtra.z;
  // o morro por cima do túnel recebe sol; só a parte de dentro fica escura
  float interior = tunel * (1.0 - smoothstep(9.4, 10.2, ax));
  float lado = sign(x);
  float atalho = clamp(vZona.x * lado, 0.0, 1.0);
  float oficina = clamp(vZona.y * lado, 0.0, 1.0);

  // ---------------------------------------------------------- materiais
  vec4 tA = texture(uAsfalto, p / 4.0);
  vec4 tA2 = texture(uAsfalto, p.yx / 11.0 + 0.21);
  vec4 tC = texture(uChao, p / 3.0);
  vec4 tC2 = texture(uChao, p.yx / 15.0 + 0.13);

  // asfalto: remendos, trilha dos pneus, óleo no meio da faixa e trincas
  float dentro = mod(x + 7.0, FAIXA) - FAIXA * 0.5;
  float trilha = exp(-pow((abs(dentro) - 0.85) / 0.36, 2.0));
  float meio = exp(-pow(dentro / 0.40, 2.0));
  float remendo = mix(0.5, texture(uRuido, vec2(x / 9.0, s / 34.0)).a, g);
  float pedrisco = mix(0.5, tA.b, fina);
  vec3 asf = vec3(0.112, 0.110, 0.113) * (0.70 + 0.34 * n60 + 0.26 * n12 + 0.20 * n3 * fina + 0.10);
  asf *= 0.86 + pedrisco * 0.30;
  asf *= 1.0 + trilha * 0.13 - meio * 0.12;
  asf *= mix(1.0, 0.74, smoothstep(0.60, 0.64, remendo) * g);
  asf *= mix(1.0, tA2.a * 0.75 + 0.25, 0.85 * clamp(1.0 - z / 120.0, 0.0, 1.0) * (1.0 - ponte));
  if (ponte > 0.01) {
    float junta = mod(s, 20.0);
    asf = mix(asf, asf * 1.22 + 0.012, ponte);
    asf *= 1.0 - ponte * 0.65 * (1.0 - smoothstep(0.06, 0.16, min(junta, 20.0 - junta)));
  }

  // pintura: borda contínua, faixas tracejadas (4 m pintado, 8 m vazio) e desgaste
  float px = fwidth(x) * 0.8 + 0.004;
  float ps = fwidth(s) * 0.8 + 0.01;
  float m12 = mod(s, 12.0);
  float traco = smoothstep(0.0, ps, m12) * (1.0 - smoothstep(4.0, 4.0 + ps, m12));
  float tin = faixaLisa(ax - 6.82, 0.075, px);
  tin = max(tin, max(faixaLisa(x, 0.065, px), faixaLisa(ax - FAIXA, 0.065, px)) * traco);
  // quando a linha fica menor que um pixel, ela some devagar em vez de tremer
  tin *= clamp(0.13 / max(px, 0.001), 0.0, 1.0) * 0.35 + 0.65;
  tin *= 0.62 + 0.38 * smoothstep(0.18, 0.62, r12.r * 0.6 + n3 * 0.5);
  vec3 cor = mix(asf, vec3(0.63, 0.625, 0.60), tin);

  // terra do acostamento
  float borda = 7.02 + (n12 - 0.5) * 0.34 + (n3 - 0.5) * 0.16;
  borda = mix(borda, 9.35, max(ponte, tunel));
  borda = mix(borda, 11.6, oficina);
  float terra = smoothstep(borda - 0.05, borda + 0.07 + z * 0.002, ax);
  vec3 cTerra = uTerraCor * (0.52 + 0.42 * n60 + 0.34 * n12 + 0.20 * n3);
  cTerra = mix(cTerra, cTerra * 1.5 + 0.02, tC.a * 0.40 * fina);

  // grama e capim
  float bg = 9.15 + (n12 - 0.5) * 1.5 + (r60.g - 0.5) * 1.2;
  bg = mix(bg, 16.2 + (n12 - 0.5), atalho);
  bg = mix(bg, 12.4, oficina);
  float grama = smoothstep(bg - 0.5, bg + 0.5, ax);
  vec3 cGrama = mix(uGramaA, uGramaB, clamp(n60 * 0.85 + n12 * 0.75 - 0.32, 0.0, 1.0));
  cGrama *= 0.42 + 0.50 * mix(0.5, tC.b, fina) + 0.42 * mix(0.5, tC2.b, clamp(1.0 - z / 220.0, 0.0, 1.0)) + 0.14 * n3;
  float falha = smoothstep(0.60, 0.82, r60.a * 0.6 + r12.r * 0.5) * (1.0 - vExtra.y);
  cGrama = mix(cGrama, cTerra, falha * 0.75);
  // atalho: duas trilhas de roda na terra
  if (atalho > 0.01) {
    float c = ax - 13.3;
    float roda = exp(-pow((abs(c) - 0.95) / 0.34, 2.0));
    cTerra = mix(cTerra, cTerra * (0.66 + 0.2 * n3), roda * atalho * step(9.4, ax));
  }
  // calçada na cidade
  float calc = cidade * smoothstep(9.0, 9.06, ax) * (1.0 - smoothstep(12.4, 12.5, ax)) * (1.0 - max(ponte, tunel)) * (1.0 - oficina);
  vec3 cCalc = vec3(0.27, 0.262, 0.25) * (0.72 + 0.3 * n12 + 0.25 * n3);
  cCalc *= 1.0 - 0.35 * (1.0 - smoothstep(0.02, 0.05 + ps, abs(mod(s, 1.5) - 0.75))) * fina;
  cCalc = mix(cCalc, vec3(0.50, 0.49, 0.46), 1.0 - smoothstep(9.24, 9.28, ax));
  // rocha onde o barranco é íngreme, com camadas
  float rocha = smoothstep(0.30, 0.62, vExtra.y + (n12 - 0.5) * 0.45);
  float cam = sin((vExtra.w + n12 * 1.6) * 3.1) * 0.5 + 0.5;
  vec3 cRocha = uRochaCor * (0.40 + 0.5 * n12 + 0.36 * n3 + 0.16 * cam);

  cor = mix(cor, cTerra, terra);
  cor = mix(cor, cGrama, grama);
  cor = mix(cor, cRocha, rocha * smoothstep(9.3, 10.4, ax));
  cor = mix(cor, cCalc, calc);

  // ---------------------------------------------------------- relevo
  vec2 nA = (tA.xy - 0.5) * 2.0, nC = (tC.xy - 0.5) * 2.0;
  vec2 rel = mix(nA * 0.55, nC * 1.25, max(terra, grama)) * perto * uTec1.y;
  // ---------------------------------------------------------- água na pista
  float molhado = vExtra.x * (1.0 - interior);
  float baixo = smoothstep(0.50, 0.72, n60 * 0.50 + n12 * 0.42 + trilha * 0.12) * (1.0 - terra);
  float lamina = molhado * (0.42 + 0.58 * baixo);
  float rug = mix(0.85, 0.20, molhado * 0.94);
  rug = mix(rug, 0.08, molhado * baixo * 0.9);
  rug = mix(rug, 0.92, max(terra, grama) * (1.0 - molhado * 0.35));
  rug = mix(0.6, rug, uTec1.z);
  cor *= mix(1.0, 0.56, molhado * (1.0 - 0.4 * grama));
  rel *= 1.0 - lamina * 0.72;
  // anéis da chuva
  if (molhado > 0.2 && z < 60.0 && uTela2.w > 0.5) {
    vec2 c = floor(p * 1.4), f = fract(p * 1.4) - 0.5;
    float h = fract(sin(dot(c, vec2(12.9, 78.2))) * 4375.5);
    float t = fract(uTela2.z * 1.3 + h);
    float d = length(f + (h - 0.5) * 0.4);
    float anel = (1.0 - smoothstep(0.0, 0.05, abs(d - t * 0.42))) * (1.0 - t);
    rel += normalize(f + 0.001) * anel * 0.55 * molhado * (1.0 - z / 60.0);
  }

  vec3 N = normalize(vec3(rel.x, 1.0, rel.y));
  vec3 V = normalize(vec3(-vPos.x, -vPos.y, -z));
  vec3 L = normalize(uSolDir);
  // ---------------------------------------------------------- luz
  float dentroTunel = interior;
  vec3 luz = uAmb * (1.0 + (N.y - 1.0) * 0.8 + rel.x * 0.4);
  float dif = max(0.0, dot(N, L));
  // luz rasante: o relevo muda bastante o brilho, sem apagar a pista
  luz += uSolCor * (0.42 * L.y + 0.58 * dif + 0.55 * dot(N.xz, L.xz));
  // oclusão nas juntas: pé da guia, borda da terra
  float oc = 1.0 - uTec1.w * 0.40 * (exp(-pow((ax - borda) / 0.34, 2.0)) * (1.0 - ponte) + ponte * exp(-pow((ax - 9.1) / 0.5, 2.0)));
  luz *= oc;
  luz *= 1.0 - 0.82 * dentroTunel;
  vec3 espec = vec3(0.0);
  vec3 R = reflect(-V, N);
  float brilho = exp2(9.5 * (1.0 - rug) + 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  espec += uSolCor * pow(max(dot(R, L), 0.0), brilho) * (1.0 - rug) * 2.6 * (1.0 - dentroTunel);

  // meu farol: dois fachos que abrem com a distância
  float ds = s - uCarro.x, dx = x - uCarro.y;
  float farol = 0.0;
  if (ds > 0.0) {
    float ab = 0.95 + ds * 0.135;
    farol = (exp(-pow((dx - 0.6) / ab, 2.0)) + exp(-pow((dx + 0.6) / ab, 2.0))) * smoothstep(1.0, 7.0, ds) * exp(-ds / uCarro.w);
  }
  luz += vec3(1.0, 0.95, 0.84) * farol * uCarro.z * (2.1 + 1.4 * tin);
  for (int i = 0; i < 4; i++) {
    float d2 = (s - uFeixe[i].x) * uFeixe[i].w, e = x - uFeixe[i].y;
    if (d2 > 0.0 && uFeixe[i].z > 0.0) {
      float ab = 0.9 + d2 * 0.14;
      luz += vec3(0.92, 0.96, 1.0) * exp(-pow(e / ab, 2.0)) * smoothstep(1.0, 6.0, d2) * exp(-d2 / 26.0) * uFeixe[i].z;
    }
  }
  for (int i = 0; i < 6; i++) {
    float f = uLuzCor[i].a;
    if (f <= 0.0) continue;
    vec3 d = uLuzPos[i].xyz - vPos;
    float q = dot(d, d) / (uLuzPos[i].w * uLuzPos[i].w);
    float at = f / (1.0 + q * 3.0) * max(0.0, 1.0 - q * 0.10);
    vec3 dl = normalize(d);
    luz += uLuzCor[i].rgb * at * (0.35 + 0.65 * max(0.0, dot(N, dl)) + dot(N.xz, dl.xz) * 0.8);
    espec += uLuzCor[i].rgb * at * pow(max(dot(R, dl), 0.0), brilho * 0.35) * (1.0 - rug) * 1.8;
  }
  // postes da cidade: dos dois lados, a cada passo fixo
  if (uCidade.x > 0.001 && cidade > 0.01) {
    float sp = mod(s + uCidade.y * 0.5, uCidade.y) - uCidade.y * 0.5;
    float dA = sp * sp / 110.0 + pow((ax - 6.6) / 5.4, 2.0);
    float dB = sp * sp / 110.0 + pow((ax + 6.6) / 5.4, 2.0);
    luz += vec3(1.0, 0.72, 0.40) * uCidade.x * cidade * (exp(-dA) + exp(-dB) * 0.6);
  }
  // lâmpadas do túnel
  if (interior > 0.01) {
    float st = mod(s, 10.0) - 5.0;
    luz += vec3(1.0, 0.70, 0.36) * interior * (0.34 + 0.62 * exp(-st * st / 9.0)) * (1.0 - 0.35 * ax / 9.0);
  }
  cor = cor * luz + espec * (1.0 - 0.75 * grama);

  // tachões: pontinhos que acendem no farol
  float tach = faixaLisa(ax - FAIXA, 0.07, px) + faixaLisa(x, 0.07, px);
  tach *= 1.0 - smoothstep(0.10, 0.16 + ps, abs(mod(s, 12.0) - 8.0));
  cor += vec3(1.0, 0.86, 0.5) * tach * (0.15 + farol * uCarro.z * 2.2) * uCidade.z * clamp(0.2 / max(px, 0.01), 0.0, 1.0);

  // ---------------------------------------------------------- reflexo
  float quanto = max(lamina * (1.0 - max(terra * 0.7, grama)), 0.0) * uTec2.z;
  vec2 uv = gl_FragCoord.xy / uTela2.xy;
  if (ponte > 0.01) {
    // rio lá embaixo
    float agua = ponte * smoothstep(9.42, 9.6, ax);
    vec2 on = (texture(uRuido, p / 26.0 + uTela2.z * 0.010).rg + texture(uRuido, p.yx / 17.0 - uTela2.z * 0.013).gr - 1.0);
    vec3 ceu = uNevoaCor * 0.62 + uAmb * 0.10;
    vec3 rio = mix(vec3(0.010, 0.022, 0.030), ceu, 0.30 + 0.45 * smoothstep(10.0, 220.0, z)) + on.x * 0.05 * ceu * 2.0;
    rio += uSolCor * pow(max(0.0, on.y * 0.5 + 0.5), 14.0) * 0.6;
    cor = mix(cor, rio, agua);
    quanto *= 1.0 - agua;
  }
  if (quanto > 0.01) {
    vec2 des = rel * vec2(0.055, 0.10) * (0.35 + rug) + vec2(0.0, 0.0);
    float espalha = rug * 0.035 + 0.002;
    vec3 rf = texture(uReflexo, uv + des).rgb * 0.40;
    rf += texture(uReflexo, uv + des + vec2(0.0, espalha)).rgb * 0.22;
    rf += texture(uReflexo, uv + des - vec2(0.0, espalha)).rgb * 0.22;
    rf += texture(uReflexo, uv + des + vec2(0.0, espalha * 2.4)).rgb * 0.16;
    float longe = mix(0.34, 1.0, smoothstep(4.0, 70.0, z));
    cor += rf * quanto * clamp(fres * 1.5 + 0.16 + 0.24 * baixo, 0.0, 1.0) * longe;
  }
  // guia do item Reflexo no online
  if (uCidade.w > -90.0) {
    float d = abs(x - uCidade.w);
    float seta = step(0.5, fract((s - abs(x - uCidade.w) * 1.4) / 7.0 - uTela2.z * 1.5));
    cor += vec3(0.10, 0.75, 0.42) * (1.0 - smoothstep(0.55, 0.95, d)) * seta * 0.55 * smoothstep(4.0, 14.0, z);
  }

  float f = nevoa(z) * (1.0 - dentroTunel * 0.75);
  cor = mix(cor, corNevoa(vPos.x, z), f);
  saida = vec4(max(cor, 0.0), 1.0);
}
