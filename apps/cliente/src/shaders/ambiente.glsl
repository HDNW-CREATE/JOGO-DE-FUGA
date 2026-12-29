// Luz e neblina do trecho. A paleta vem de dados/paletas.json, misturada no TypeScript.
uniform vec3 uSolCor;     // cor e força do sol ou da lua
uniform vec3 uSolDir;     // direção de onde vem a luz (x = direita, y = alto, z = frente)
uniform vec3 uAmb;        // luz espalhada do céu
uniform vec3 uNevoaCor;
uniform vec4 uNevoa;      // densidade, expoente, brilho perto do sol, noite (0 a 1)
uniform vec4 uTec1;       // técnicas: ruído, normais, rugosidade, oclusão
uniform vec4 uTec2;       // técnicas: céu como luz, sombras, reflexo, dispersão

float nevoa(float z) {
  return 1.0 - exp(-pow(max(z, 0.0) * uNevoa.x, uNevoa.y));
}
vec3 corNevoa(float X, float z) {
  // perto do sol a neblina acende
  float a = max(0.0, dot(normalize(vec3(X, 0.0, z)), normalize(vec3(uSolDir.x, 0.0, uSolDir.z))));
  return uNevoaCor + uSolCor * pow(a, 10.0) * uNevoa.z * uTec2.w;
}
