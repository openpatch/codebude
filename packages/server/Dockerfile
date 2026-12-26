# Built from the folder that `npm run build` puts together: packages/server/dist, or codebude-server.tar.gz of a release.
FROM node:24-slim
# for the task library of teachers
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
WORKDIR /codebude
COPY . .
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production CODEBUDE_HOST=0.0.0.0 CODEBUDE_PORT=8080 CODEBUDE_DATA=/data NODE_NO_WARNINGS=1
VOLUME /data
EXPOSE 8080
HEALTHCHECK --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/me').then(a => process.exit(a.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "src/main.js"]
