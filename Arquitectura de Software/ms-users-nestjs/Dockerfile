FROM node:20-slim

WORKDIR /app

# Instalar dependencias del sistema para módulos nativos (ej. argon2)
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package*.json ./

RUN npm install

COPY . .

RUN npm run build

EXPOSE 3001

# Ejecutar siembra inicial si no existe y luego levantar el servicio
CMD ["sh", "-c", "node dist/database/seed.js || true; node dist/main.js"]

