# ReflexLearn

[![CI](https://github.com/Yukibei/reflexlearn/actions/workflows/ci.yml/badge.svg)](https://github.com/Yukibei/reflexlearn/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB)](pyproject.toml)
[![Next.js](https://img.shields.io/badge/Next.js-15.4-black)](frontend/package.json)
[![MIT](https://img.shields.io/badge/License-MIT-287D61)](LICENSE)

**ReflexLearn 是一款多智能体个性化学习平台。** 学习者设定目标、每周可用时间和知识基础，系统将目标拆成阶段任务，匹配资料，并把练习、错题和复盘记录关联到学习路径。

## 产品预览

点击首页截图观看产品视频。

<p align="center">
  <a href="assets/ReflexLearn-index.mp4">
    <img src="assets/screenshots/ReflexLearn-index.png" alt="ReflexLearn 首页，展示学习工作台入口" width="100%">
  </a>
</p>

| 学习路径 | 目标详情 |
| --- | --- |
| <img src="assets/screenshots/ReflexLearn-plan.png" alt="学习路径阶段与学习资料" width="100%"> | <img src="assets/screenshots/ReflexLearn-space.png" alt="目标详情与阶段进度" width="100%"> |

| 学习空间 | 今日学习 |
| --- | --- |
| <img src="assets/screenshots/ReflexLearn-spaces.png" alt="学习空间列表" width="100%"> | <img src="assets/screenshots/ReflexLearn-today.png" alt="今日学习任务" width="100%"> |

| 资源库 | 错题复盘 |
| --- | --- |
| <img src="assets/screenshots/ReflexLearn-resources.png" alt="学习资源列表" width="100%"> | <img src="assets/screenshots/ReflexLearn-mistakes.png" alt="错题复盘与错因分析" width="100%"> |

| 学习画像 | 成长档案 |
| --- | --- |
| <img src="assets/screenshots/ReflexLearn-profile.png" alt="学习画像与学习偏好" width="100%"> | <img src="assets/screenshots/ReflexLearn-growth.png" alt="成长档案与学习记录" width="100%"> |

| AI 导师 |
| --- |
| <img src="assets/screenshots/ReflexLearn-chat.png" alt="AI 导师对话界面" width="100%"> |

[本地启动](#本地启动) · [系统架构](#系统架构) · [评测与复现](docs/评测与复现.md) · [参与贡献](CONTRIBUTING.md)

## 学习流程

假设你每周有 10 小时，想用 Python 写一个文件统计工具。你可以从分支和循环开始，逐步练习集合、文件读写和异常处理。遇到编码错误时，可以在当前任务里请导师讲解，记录出错的输入，再用同一组文件验证修正结果。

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

- **任务编排** · LangGraph 组织规划、生成、检查与重规划。生成结果未通过检查时，系统保留反馈供下一轮调整。
- **资料检索** · 关键词检索用于定位术语和函数名，向量检索用于匹配语义相关的资料。启用 Neo4j 后还可以利用概念间的先修关系。
- **学习记录** · 目标、学习画像、阶段进度与错题由学习服务管理，前端通过同源 API 访问。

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

## 参与贡献

欢迎提交可复现的检索案例、学习路径反馈或界面改进。提交前请阅读[贡献指南](CONTRIBUTING.md)。已有评测的样本、命令与适用范围见[评测与复现](docs/评测与复现.md)。

## 许可

原创代码采用 [MIT License](LICENSE)，版权归 ReflexLearn contributors 所有。第三方组件、品牌素材及站外内容的许可范围见[第三方声明](docs/third-party.md)。
