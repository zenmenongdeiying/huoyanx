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

认证接口（当前阶段）：
- `POST /api/v1/auth/user/login`、`GET /api/v1/auth/user/me`、`POST /api/v1/auth/user/logout`。
- `POST /api/v1/auth/admin/login`、`GET /api/v1/auth/admin/me`、`POST /api/v1/auth/admin/logout`。
- 登录使用 HttpOnly 会话 Cookie；数据库只保存会话令牌哈希。
- 用户账号新设备登录会撤销旧会话；连续5次输错密码锁定15分钟。

首次创建管理员（仅首次部署执行）：
1. 在 `apps/server/.env` 中设置 `BOOTSTRAP_ADMIN_USERNAME` 和至少12位的强密码 `BOOTSTRAP_ADMIN_PASSWORD`。
2. 执行 `npm --workspace @huoyan/server run bootstrap:admin`。
3. 创建成功后从环境变量/密钥管理器移除引导密码；脚本不会覆盖已存在的管理员账号。

### 应用数据库结构

配置 `apps/server/.env` 中的 `DATABASE_URL` 后执行迁移器：

```bash
npm run db:migrate
```

迁移器按文件编号顺序执行，并将已应用的迁移记录在 `schema_migrations` 中。

生产环境部署前必须替换示例密码、设置严格的 CORS 域名、配置 TLS、数据库备份和密钥管理。不得将真实凭据提交到 Git。
