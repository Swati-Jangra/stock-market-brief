FROM node:22-slim
WORKDIR /app
RUN apt-get update && apt-get install -y openssl python3 python3-venv && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w api
COPY apps/api apps/api
COPY prisma prisma
COPY importer importer
COPY importer/requirements.txt importer/requirements.txt
RUN python3 -m venv /opt/importer-venv && /opt/importer-venv/bin/pip install --no-cache-dir -r importer/requirements.txt
RUN npx prisma generate --schema prisma/schema.prisma && npm run build -w api
CMD ["npm", "start", "-w", "api"]
