# QQ 群 AI 机器人

模块化 QQ 群机器人项目，包含 AI 问答、关键词回复、新人欢迎和娱乐指令。

## 当前接入方式

项目采用 **OneBot v11 适配层**：机器人业务代码与 QQ 协议桥接端分离。需要一个兼容 OneBot v11 的 QQ 连接端，并配置反向 WebSocket 连接到：

`ws://你的服务地址/onebot/v11/ws`

OneBot 连接端的 API 地址填写在 `ONEBOT_API_URL`。反向 WebSocket 和 HTTP API 使用同一个 `ONEBOT_ACCESS_TOKEN`。

> 注意：这不是腾讯官方 QQ 机器人 SDK。部署前必须确认所用 QQ 接入端符合腾讯平台规则及当地适用规定；不要使用来历不明的客户端或绕过平台限制的方式。

## 功能

- `/help`：帮助
- `/ai 问题`：AI 智能问答
- 群内 @机器人：AI 问答
- `/roll [最大值]`：掷骰子
- `/coin`：抛硬币
- `/8ball 问题`：趣味回答
- `/ping`：健康检查
- 新成员入群欢迎
- 关键词自动回复
- 管理员欢迎语测试指令 `/welcome [内容]`

## 本地运行

1. 安装 Node.js 20 或更高版本。
2. 复制 `.env.example` 为 `.env` 并填写配置。
3. `npm install`
4. `npm start`
5. 将 OneBot 端配置为反向 WebSocket：`ws://主机:3000/onebot/v11/ws`。
6. OneBot HTTP API 必须能从本服务访问。

健康检查：`GET /health`。

## Railway 部署

将 GitHub 仓库连接到 Railway，使用 Dockerfile 构建。设置环境变量后部署。请注意：Railway 只运行本项目服务；OneBot QQ 接入端需要单独部署在可互相访问的环境中，或改用官方 QQ Bot API 适配器。

## 必需配置

- `ONEBOT_API_URL`
- `ONEBOT_ACCESS_TOKEN`（建议使用高强度随机值）
- `AI_API_KEY`（启用 AI 功能时）
- `AI_BASE_URL`、`AI_MODEL`
- `ADMIN_QQ`（管理员 QQ 号，多个用逗号分隔）

不要把真实密钥提交到 GitHub。
