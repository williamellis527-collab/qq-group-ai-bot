# QQ 群 AI 机器人（QQ 官方开放平台）

基于腾讯 QQ 开放平台官方 Node.js SDK `@tencent-connect/qqbot-nodejs`，通过官方 Gateway WebSocket 接收事件，并通过官方 OpenAPI 被动回复。

## 功能

- 官方 QQ 机器人身份与 Gateway 连接
- 群聊消息关键词自动回复
- C2C 私聊 AI 问答
- 群聊 @机器人消息处理（以平台实际推送的事件为准）
- `/help`、`/ai`、`/roll`、`/coin`、`/8ball`、`/ping`
- 管理员欢迎语测试指令
- HTTP 健康检查、Docker 与 Railway 配置

## 平台能力边界

QQ 官方平台对机器人可接收的群消息事件、主动推送和消息回复有权限及频率限制。此项目优先使用收到用户消息后的被动回复，不尝试绕过限制。群聊自动回复仅处理平台实际推送给机器人的事件；如平台只推送 @机器人消息，则不会读取未 @ 机器人的普通群消息。

官方消息文档说明：群聊被动回复需在收到消息后 5 分钟内完成；主动推送能力自 2025-04-21 起调整，不能假设机器人可以任意向群推送消息。新人入群欢迎也取决于官方是否向该应用开放并推送对应成员事件；当前代码不伪装支持普通成员入群事件。

## 开发环境

- Node.js 20+
- QQ 开放平台创建的机器人
- AppID、AppSecret
- 已在开放平台配置并获批所需群聊 / C2C 事件权限

## 本地运行

1. 复制 `.env.example` 为 `.env`。
2. 填写 `QQ_APP_ID` 与 `QQ_APP_SECRET`。
3. 配置 `AI_API_KEY`（不配置时娱乐指令与关键词回复仍可运行）。
4. `npm install`
5. `npm start`

健康检查：`GET /health`。

## Railway 部署

连接 GitHub 仓库，使用 Dockerfile 构建并设置环境变量：
- `QQ_APP_ID`
- `QQ_APP_SECRET`
- `AI_API_KEY`
- 可选 `AI_BASE_URL`、`AI_MODEL`、`ADMIN_OPENID`

请不要把真实 AppSecret 或 AI API Key 提交到 GitHub。若凭证曾经公开，请立即在平台轮换。

## 官方资料

- QQ 开放平台文档：https://bot.q.qq.com/wiki/
- 腾讯 Node.js SDK：https://github.com/tencent-connect/qqbot-nodejs
- SDK 使用指南：https://github.com/tencent-connect/qqbot-nodejs/blob/main/USAGE.md
