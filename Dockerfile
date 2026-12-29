# Imagem pronta para publicar o jogo na internet (servidor online + página).
FROM node:22-slim AS montagem
WORKDIR /jogo
COPY package.json package-lock.json ./
COPY pacotes/regras/package.json pacotes/regras/
COPY apps/cliente/package.json apps/cliente/
COPY apps/servidor/package.json apps/servidor/
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund
COPY . .
RUN npm run montar

FROM node:22-slim
WORKDIR /jogo
ENV NODE_ENV=production PORT=3000 BANCO=/jogo/dados/fuga.db
COPY --from=montagem /jogo/configuracao.json ./
COPY --from=montagem /jogo/apps/cliente/dist apps/cliente/dist
COPY --from=montagem /jogo/apps/servidor/dist apps/servidor/dist
RUN mkdir -p dados && chown node:node dados
USER node
VOLUME /jogo/dados
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=4s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/saude').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "apps/servidor/dist/servidor.mjs"]
