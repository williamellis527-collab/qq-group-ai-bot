# QQ 群 AI 机器人（QQ 官方开放平台）

基于腾讯 QQ 开放平台官方 Node.js SDK `@tencent-connect/qqbot-nodejs`，通过官方 Gateway WebSocket 接收事件，并通过官方 OpenAPI 被动回复。

## 功能

- 官方 QQ 机器人身份与 Gateway 连接
- 群聊消息关键词自动回复
- C2C 私聊 AI 问答
- 群聊 @机器人消息处理（以平台实际推送的事件为准）
- `/help`、`/ai`、`/roll`、`/coin`、`/8ball`、`/ping`
- 群聊娱乐：@机器人发送「每日老婆」，从机器人在该群已收到过消息的群友中随机抽选
- 碧蓝航线资料查询：`/舰船 舰船名`、`/装备 装备名`
- 碧蓝航线配队分析：`/配队 用途 | 舰船1、舰船2、舰船3...`
- 碧蓝航线配装分析：`/配装 舰船名 | 用途`
- HTTP 健康检查、Docker 与 Railway 配置

## 每日老婆

在群里 @机器人发送「每日老婆」，机器人会从**它已经在当前群收到过消息的群友**中随机抽选；不同群分别记录。没有被机器人见过的群友不会进入候选名单，因此这不是完整群成员名单。

当前版本把候选记录保存在进程内存中。机器人重启或重新部署后，记录会清空，群友再次发言后才会重新进入候选名单。此功能不调用 QQ「获取群成员列表」接口，也不需要该接口的 11253 白名单权限。

## 碧蓝航线资料

机器人按需从 AzurAPI 社区维护的数据仓库读取舰船与装备 JSON，并在进程内缓存 24 小时；不会在每条消息时重复下载。首次查询需要网络连接。资料源：
- [AzurAPI 项目文档](https://azurapi.github.io/v2/)
- [AzurAPI 数据仓库](https://github.com/AzurAPI/azurapi-js-setup)

当前数据库适合查询舰船基础属性、技能描述、装备槽位、装备类别和适用舰种。配队与配装分析会把查到的数据交给现有 AI 模型进行分析；模型输出属于战术建议，不是官方结论。装备候选列表并非强度榜，具体选择仍需结合最新中文攻略、关卡护甲、战斗轴和玩家库存核验。

示例：
```
/舰船 企业
/装备 双联装406mm主炮
/配队 14图道中 | 独角兽、海伦娜、能代、企业、君主、长门
/配装 企业 | Boss战
```

## 平台能力边界

QQ 官方平台对机器人可接收的群消息事件、主动推送和消息回复有权限及频率限制。此项目优先使用收到用户消息后的被动回复，不尝试绕过限制。群聊自动回复仅处理平台实际推送给机器人的事件；如平台只推送 @机器人消息，则不会读取未 @ 机器人的普通群消息。

官方消息文档说明：群聊被动回复需在收到消息后 5 分钟内完成；主动推送能力自 2025-04-21 起调整，不能假设机器人可以任意向群推送消息。新人入群欢迎也取决于官方是否向该应用开放并推送对应成员事件；当前代码不伪装支持普通成员入群事件。

## 开发环境

- Node.js 20+
- QQ 开放平台创建的机器人
- AppID、AppSecret
- 配置 `AI_API_KEY`（不配置时娱乐指令与资料查询仍可运行；配队和配装分析需要 AI API）

## 本地运行

1. 复制 `.env.example` 为 `.env`。
2. 填写 `QQ_APP_ID` 与 `QQ_APP_SECRET`。
3. 配置 `AI_API_KEY`（不配置时娱乐指令与资料查询仍可运行）。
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
