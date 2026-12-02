FROM node:26-alpine

WORKDIR /app

COPY package.json ./
COPY server.js ./

ENV NODE_ENV=production

USER node

EXPOSE 3000

CMD ["node", "server.js"]
