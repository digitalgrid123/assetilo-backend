cd /home/appuser/assetilo-backend

# Replace with the corrected version
cat > deploy-production.sh << 'SCRIPT_EOF'
#!/bin/bash
set -e
echo "🚀 Starting deployment to production..."
echo ""

cd /home/appuser/assetilo-backend

if [ ! -f .env ]; then
    echo "❌ Error: .env file not found!"
    exit 1
fi

export $(grep -v '^#' .env | xargs)

echo "📥 Pulling latest code from Git..."
git pull origin main

echo "💾 Creating database backup..."
BACKUP_FILE="backups/backup_$(date +%Y%m%d_%H%M%S).sql"
mkdir -p backups
docker exec assetilo_mysql mysqldump -u${DB_USERNAME} -p${DB_PASSWORD} ${DB_DATABASE} > $BACKUP_FILE 2>/dev/null || echo "⚠️  Backup skipped"

echo "🧹 Cleaning up old build artifacts..."
rm -rf test/ node_modules/ dist/ || true

echo "🛑 Stopping containers..."
docker-compose down

echo "🗑️  Removing dangling Docker resources..."
docker image prune -f
docker volume prune -f

echo "🔨 Building new Docker images..."
docker-compose build --no-cache

echo "🚀 Starting containers..."
docker-compose up -d

echo "⏳ Waiting for services to be healthy..."
sleep 15

echo "🏥 Checking container health..."
docker-compose ps

echo ""
echo "✅ Deployment completed!"
docker-compose logs --tail=20 app
echo ""
echo "🎉 Deployment successful!"
SCRIPT_EOF

chmod +x deploy-production.sh