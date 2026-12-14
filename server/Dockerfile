FROM node:26-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY src/types ./src/types
COPY src/utils/contestCore.ts ./src/utils/contestCore.ts
COPY server ./server

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8787
ENV SQLITE_PATH=/data/kinetictype-cv.sqlite

RUN mkdir -p /data && chown -R node:node /app /data
USER node

EXPOSE 8787

CMD ["node", "server/src/index.ts"]
