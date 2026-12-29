/// <reference types="vite/client" />
declare module "*.frag?raw" { const t: string; export default t; }
declare module "*.vert?raw" { const t: string; export default t; }
declare module "*.glsl?raw" { const t: string; export default t; }
declare module "virtual:tamanhos" { const t: Record<string, number>; export default t; }
