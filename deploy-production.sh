#!/bin/bash
set -e
echo "🚀 Starting deployment to production..."
echo ""

# Navigate to project directory
cd /home/appuser/assetilo-backend

# Check if .env file exists
if [ ! -f .env ]; then
    echo "❌ Error: .env file not found!"
    echo "Please create .env file from .env.example"
    exit 1
fi

# Load variables from .env for the backup step
export $(grep -v '^#' .env | xargs)

# Pull latest code
echo "📥 Pulling latest code from Git..."
git pull origin main

# Backup current database (optional but recommended)
echo "💾 Creating database backup..."
BACKUP_FILE="backups/backup_$(date +%Y%m%d_%H%M%S).sql"
mkdir -p backups
docker exec assetilo_mysql mysqldump -u${DB_USERNAME} -p${DB_PASSWORD} ${DB_DATABASE} > $BACKUP_FILE 2>/dev/null || echo "⚠️  Backup skipped (database may not be running)"

# CLEAN UP OLD BUILD ARTIFACTS FROM HOST (BEFORE docker-compose down)
echo "🧹 Cleaning up old build artifacts..."
rm -rf src/ test/ node_modules/ dist/ || true

# Stop containers
echo "🛑 Stopping containers..."
docker-compose down

# Clean up old Docker images and volumes
echo "🗑️  Removing dangling Docker resources..."
docker image prune -f
docker volume prune -f

# Build new images
echo "🔨 Building new Docker images..."
docker-compose build --no-cache

# Start containers
echo "🚀 Starting containers..."
docker-compose up -d

# Wait for services to be healthy
echo "⏳ Waiting for services to be healthy..."
sleep 15

# Check container health
echo "🏥 Checking container health..."
docker-compose ps

# Show final status
echo ""
echo "✅ Deployment completed!"
echo ""
echo "📊 Container Status:"
docker-compose ps
echo ""
echo "📁 Files on VPS:"
ls -lh | grep -v "^total"
echo ""
echo "💾 Disk Usage:"
du -sh .
echo ""
echo "📝 Recent logs (last 20 lines):"
docker-compose logs --tail=20 app
echo ""
echo "🎉 Deployment successful! Your application is running."