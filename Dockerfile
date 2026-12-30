FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN apk add --no-cache font-noto-cjk ffmpeg && npm install --omit=dev
COPY src ./src
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
