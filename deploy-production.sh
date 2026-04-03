#!/bin/bash
set -e

echo "🚀 Starting deployment to production..."
echo ""

# Navigate to project directory
# Adjust this path if your project is in a different location on the VPS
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
# Ensure backups directory exists
mkdir -p backups
docker exec assetilo_mysql mysqldump -u${DB_USERNAME} -p${DB_PASSWORD} ${DB_DATABASE} > $BACKUP_FILE 2>/dev/null || echo "⚠️  Backup skipped (database may not be running)"

# Stop containers
echo "🛑 Stopping containers..."
docker-compose down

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
HEALTHY=$(docker-compose ps | grep "healthy" | wc -l)
TOTAL=$(docker-compose ps | grep "Up" | wc -l)

if [ $HEALTHY -eq $TOTAL ]; then
    echo "✅ All containers are healthy!"
else
    echo "⚠️  Warning: Some containers may not be healthy yet"
    echo "Current status:"
    docker-compose ps
fi

# Clean up source code (keep only what Docker needs)
# WARNING: This removes source code from the VPS disk. 
# Docker containers will continue to run because they use the built image.
echo "🧹 Cleaning up source files from host..."
rm -rf src/
rm -rf test/
rm -rf node_modules/
rm -rf dist/

# Clean up old Docker images
echo "🗑️  Removing old Docker images..."
docker image prune -f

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
echo "📝 Recent logs (last 10 lines):"
docker-compose logs --tail=10 app

echo ""
echo "🎉 Deployment successful! Your application is running."
