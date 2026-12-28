FROM node:22-slim
WORKDIR /app
RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w api
COPY apps/api apps/api
COPY importer importer
RUN npx prisma generate --schema apps/api/prisma/schema.prisma && npm run build -w api
CMD ["npm", "start", "-w", "api"]
