# ReflexLearn

**多智能体个性化学习平台** · [本地启动](#本地启动) · [系统架构](#系统架构) · [第三方声明](docs/third-party.md)

从一个具体的学习目标出发，ReflexLearn 将学习画像、阶段任务、课程资料和错题复盘串在一起。学习者可以在同一条路径里查看下一步、向导师提问，并记录哪些知识点还需要练习。

![学习路径界面](frontend/public/landing/learning-path.png)

## 学习流程

| 场景 | 操作 |
| --- | --- |
| 确定方向 | 在「学习画像」自评知识基础，填写每周时间和资料偏好。 |
| 制定计划 | 在「目标」查看阶段安排，进入「路径」逐项阅读任务。 |
| 学习与提问 | 从「今日」继续学习，打开关联资料或向 AI 导师提问。 |
| 复盘 | 在「错题」对照作答和参考答案，记录错因，在「成长」查看学习记录。 |

## 本地启动

准备 Bash、Git、Docker Compose v2、Python 3.11 或更高版本、uv、Node.js 22 和 npm。Windows 下使用 Git Bash。先启动 Docker，再在仓库根目录执行。

```bash
bash scripts/setup.sh
```

首次安装请让脚本自动创建 `.env`。如果已手动复制示例，请先填好随机密钥和学习账号密码。开发初始化仅接受 `APP_ENV=development` 和不带查询参数的本机服务地址。

首次安装会同步 Python 依赖，使用锁文件重装前端依赖，创建本地 `.env`，启动 PostgreSQL、Redis、Qdrant 并初始化数据库和课程目录。脚本会写入数据库，请使用独立的本地开发环境。已有 `.env` 会保留原凭据，请事先检查数据库地址和账号角色。初始化会更新开发环境的登录配置。

分别在两个终端中启动服务。

```bash
bash scripts/start_api.sh
```

```bash
bash scripts/start_frontend.sh
```

访问 [本地工作台](http://127.0.0.1:23002)。首次创建的学习账号和管理员账号分别读取本地 `.env` 的 `AUTH_DEMO_USERNAME`、`AUTH_DEMO_PASSWORD` 和 `ADMIN_USERNAME`、`ADMIN_PASSWORD`。已有数据库账号沿用原密码。请勿提交或分享 `.env`、`output/` 和 `logs/`。

使用 AI 导师前，在 `.env` 中配置模型供应商。使用兼容接口时填写 `OPENAI_COMPAT_BASE_URL`、`OPENAI_COMPAT_MODEL`、`OPENAI_COMPAT_API_KEY`，按服务商要求选择 `OPENAI_COMPAT_WIRE_API`，然后重启 API。请求可能产生费用。

### 后续启动与停止

日常启动先执行 `bash scripts/start_core.sh`，再启动 API 和前端。日志按服务写入 `logs/`。停止时依次执行以下脚本。

```bash
bash scripts/stop_frontend.sh
bash scripts/stop_api.sh
bash scripts/stop_all.sh
```

如需知识图谱，执行 `bash scripts/start_graph.sh`，待 Neo4j 就绪后执行 `bash scripts/init_all.sh --graph` 导入概念关系。默认安装不导入模拟学习记录。

## 系统架构

```mermaid
flowchart LR
    UI["Next.js · React"] -->|/api| API["FastAPI"]
    API --> Learn["学习服务"]
    API --> Flow["LangGraph 多智能体编排"]
    Flow --> Model["模型网关"]
    Flow --> Search["知识检索"]
    Search --> Q["Qdrant"]
    Search -. 可选 .-> G["Neo4j"]
    Learn --> DB["PostgreSQL"]
    API --> Cache["Redis"]
```

| 目录 | 职责 |
| --- | --- |
| [frontend](frontend/) | 学习工作台和管理界面 |
| [src/reflexlearn](src/reflexlearn/) | API、学习服务、智能体编排与模型网关 |
| [data/catalog](data/catalog/) | 课程来源、目录和核对记录 |
| [deploy](deploy/) 与 [scripts](scripts/) | 环境配置、初始化和服务管理 |
| [tests](tests/) | 后端与流程测试 |

## 许可

原创代码采用 [MIT License](LICENSE)，版权归 ReflexLearn contributors 所有。第三方组件、品牌素材及站外内容的许可范围见[第三方声明](docs/third-party.md)。
