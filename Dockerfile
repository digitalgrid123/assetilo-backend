# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Use npm install instead of npm ci since lockfile might be missing or old
RUN npm install

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Production stage
FROM node:20-alpine AS runner

# Install wget for health checks (needed by docker-compose)
RUN apk add --no-cache wget

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

WORKDIR /app

# Copy package files from builder
COPY --from=builder /app/package*.json ./

# Copy built application from builder
COPY --from=builder /app/dist ./dist

# Install ONLY production dependencies
RUN npm install --only=production && \
    npm cache clean --force

# Create directories for runtime data and set ownership
RUN mkdir -p uploads logs backups && \
    chown -R nestjs:nodejs /app

# Switch to non-root user (SECURITY)
USER nestjs

# Expose application port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

# Start the application
CMD ["node", "dist/main"]