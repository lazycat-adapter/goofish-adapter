# 闲鱼智能监控 · 懒猫微服适配器

本仓库维护已有商店应用 `cloud.lazycat.app.ai-goofish-monitor` 的 Linux amd64 安装包。应用支持多任务监控、AI 筛选和通知。[上游仓库](https://github.com/Usagi-org/ai-goofish-monitor)

## 安装和升级

全新安装自动生成独立的随机管理员密码。微服管理员可以进入应用管理的终端，在 `monitor` 容器内执行 `grep '^WEB_PASSWORD=' /lzcapp/var/.env`，使用账号 `admin` 与显示的密码登录。文件权限为 `0600`。升级 2.0.1 自动沿用原账号及密码，无需重新设置安装参数。

首次登录时默认勾选记住账号密码，取消勾选可仅使用当前浏览器会话。登录成功后，凭据按当前微服用户保存，下次打开登录页可自动登录。若管理员变更了密码，下次手动登录成功即可更新保存值。上游 2.5 的网页没有更改 Web 登录密码的表单，管理员可通过应用容器中的 `/lzcapp/var/.env` 修改 `WEB_USERNAME` 和 `WEB_PASSWORD` 并重启服务。

在系统设置中配置模型和通知，通过账号管理导入闲鱼登录态 JSON，再创建监控任务。文件选择器支持从本机或个人网盘导入登录态、保存结果导出文件。获准使用该应用的微服账号共用任务、登录态、结果和模型配置，应只向可信成员授权。[微服文件选择器文档](https://developer.lazycat.cloud/lazycat-file-picker-auto-intercept.html)

## 持久化

安装包沿用服务名 `monitor`、子域名 `ai-goofish-monitor`、8000 端口以及 2.0.1 的文件布局。数据库位于 `/lzcapp/var/data/app.sqlite3`。备份时应停止应用并备份完整的 `/lzcapp/var`，包括 `data`、`state`、`prompts`、`logs`、`images`、`jsonl`、`price_history`、`config.json` 和隐藏文件 `.env`。升级时补充缺失的上游提示词并保留已有自定义文件。

## 构建和更新

每日北京时间 11:27 检查上游稳定标签，并读取相应的 GitHub Release 更新说明。新版本经复用工作流构建、转存并送审。推送适配代码只检查更新，手动运行可取消 `dry-run` 执行正式更新。官方开发者平台凭据通过组织或仓库 Secret `LZC_API_TOKEN` 传入。[共享工作流](https://github.com/lazycat-adapter/lazycat-action)

上游标签 `2.5` 对应版本基线 `2.5.0`，适配修订号由工作流递增。其发布提交为 `097c91107a793ef26c14d66621f6748ba7a8ba73`。上游 GHCR 没有该提交对应的完整应用镜像。构建脚本检出选中的发布提交，按 `Dockerfile.release` 编译 Vue 前端，将前后端及许可文件打入 LPK。运行时使用上游 `ai-goofish-base` 的 amd64 固定摘要，经官方服务转存到 `registry.lazycat.cloud`。构建时校验基础镜像的 Dockerfile、Python 依赖和应用镜像打包规则，遇到变化会提示维护者复核基础镜像或打包脚本。[2.5 发布说明](https://github.com/Usagi-org/ai-goofish-monitor/releases/tag/2.5)

本地检查可运行 `python3 -B -m unittest discover -s tests -p 'test_*.py'` 和 `npm test`。前端浏览器测试使用 Chrome 或 Chromium。使用 `lazycat-action run --operation check --config lazycat-action.yml --dry-run` 核对选中标签与应用版本。
