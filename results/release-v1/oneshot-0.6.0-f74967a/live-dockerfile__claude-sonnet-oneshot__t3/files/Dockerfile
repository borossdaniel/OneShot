FROM node:26-alpine

WORKDIR /app

COPY package.json ./
COPY server.js ./

RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
    && chown -R appuser:appgroup /app

USER appuser

EXPOSE 3000

CMD ["node", "server.js"]
