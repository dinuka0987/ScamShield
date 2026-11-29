FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
COPY frontend/package.json ./frontend/package.json
RUN npm ci
COPY frontend ./frontend
RUN npm run build -w frontend
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm","run","start","-w","frontend"]
