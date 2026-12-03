FROM node:20-alpine

WORKDIR /app

# Install signaling & optional Redis adapter dependencies cleanly without Next.js root deps
RUN npm init -y && npm install --omit=dev --ignore-scripts socket.io @socket.io/redis-adapter redis

# Copy signaling server code
COPY server/ ./server/

ENV PORT=3001
ENV NODE_ENV=production

EXPOSE 3001

CMD ["node", "server/roulette-server.js"]
