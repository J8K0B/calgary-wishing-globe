# The globe and its API in one container, on one port.
#
#   docker build -t calgary-globe .
#   docker run -p 3000:3000 -v calgary-votes:/data calgary-globe
#
# The ballots lie in the volume. To open it from outside, mount a folder instead: -v "$PWD/data:/data". The folder has to
# belong to user 1000, who runs the server.
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# The server uses nothing but Node itself, so no packages come along.
FROM node:26-slim
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/shared ./shared
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/index.js"]
