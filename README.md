# 火眼·X

火眼·X 股票推荐与会员服务平台。

## 新架构（独立开发分支）

- `apps/client`：uni-app + Vue 3 + TypeScript，H5 优先。
- `apps/server`：Node.js + Fastify API。
- `infra/db/migrations`：PostgreSQL 数据库迁移。
- `infra/docker-compose.yml`：本地 PostgreSQL 开发数据库。

### 环境要求

- Node.js 22 LTS
- npm 10+
- Docker Desktop（本地数据库）

### 启动数据库

```bash
docker compose -f infra/docker-compose.yml up -d
```

### 安装依赖

```bash
npm install
```

### 启动前端 H5

```bash
npm run dev:client
```

### 启动 API

复制 `apps/server/.env.example` 为 `apps/server/.env`，配置数据库密码后执行：

```bash
npm run dev:server
```

API 健康检查：
- `GET /health/live`：进程存活检查。
- `GET /health/ready`：数据库就绪检查。

### 应用数据库结构

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f infra/db/migrations/001_initial_schema.sql
```

生产环境部署前必须替换示例密码、设置严格的 CORS 域名、配置 TLS、数据库备份和密钥管理。不得将真实凭据提交到 Git。
