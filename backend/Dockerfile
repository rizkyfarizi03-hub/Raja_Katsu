FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY db ./db
COPY data ./data

ENV NODE_ENV=production \
    PORT=4000

EXPOSE 4000

CMD ["sh", "-c", "node db/migrate.js && node src/server.js"]
