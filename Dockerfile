# Step 1: build the website.
FROM node:22-alpine AS website
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.config.js ./
COPY web ./web
RUN npm run build

# Step 2: the app itself, without build tools.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY scripts ./scripts
COPY --from=website /app/web/dist ./web/dist
USER node
EXPOSE 4000
CMD ["node", "src/server/index.js"]
