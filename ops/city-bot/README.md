# 深圳街景常驻巡检

在一台单独的 Linux 云主机上用 Docker Engine 和 Compose V2 或更新版本运行。每个实例只开一个 Chromium 页面，轮换步行和驾驶，巡检路沿、中央带、路口和广场。软件渲染的帧率只用于判断画面是否还在更新，无法代表玩家显卡的 4K 表现。

## 选择干净的构建目录

从已审查的公开提交构建。推荐使用干净的检出目录并保留根目录的 `.dockerignore`。请勿上传本地模组、账号、环境文件、现有浏览器配置或历史测试资料。

下列命令都在**公开快照根目录**执行。Compose 以这个目录为构建上下文。旧快照如果缺少 `tools/city-bot.mjs`、`src/sz3/cityQa.js`、`ops/city-bot` 或 Playwright 的锁文件记录，请检出包含这些文件的完整版本。

```sh
docker compose -f ops/city-bot/compose.yaml config --quiet
docker compose -f ops/city-bot/compose.yaml build --pull
docker compose -f ops/city-bot/compose.yaml up -d
docker compose -f ops/city-bot/compose.yaml ps
docker compose -f ops/city-bot/compose.yaml logs --tail 20 city-bot
```

构建阶段需联网以获取基础镜像、npm 依赖、系统库及 Chromium。镜像校验公开包名和锁中两个 Playwright 包的版本，运行 `npm ci` 后由同一份 CLI [安装匹配的 Chromium Headless Shell](https://playwright.dev/docs/browsers#chromium-headless-shell)。本轮基线为 Playwright 1.66.0。更新锁文件后重新构建，检查镜像内浏览器路径校验是否仍适用。

## 运行和恢复

- 运行期使用非 root 的 `node` 用户、只读根目录、容器内临时目录及私有证据卷。网络设为 `none`，没有端口映射。不要开启主机网络或挂载 Docker 套接字。
- 入口以 `VITE_PUBLIC_GAME=1` 在 `127.0.0.1:5173` 启动 Vite 开发服务器。只加载前端 React 插件，关闭热更新和文件监听。机器人使用独立的 `qa-bot` 档及 `?map=sz&qa=1&perf=1&profile=qa-bot`。线上生产构建不会开放这组巡检接口。
- 容器限制为 1.5 个 CPU 核、3 GiB 内存、256 个进程或线程。共享内存和临时目录各限 512 MiB，使用量计入内存预算。主机还要为操作系统及其他服务留余量。
- 单轮预算 60 秒。只有结构有效且轮次递增的结果才刷新心跳。180 秒没有进展、连续 6 轮未进入输入阶段、Vite 或机器人意外退出，监护进程会停止子进程并退出。已进入输入阶段的碰撞或卡住错误会留证并继续跑。健康检查只负责显示状态。
- 主机需启用 Docker 开机启动。Compose 使用 [unless-stopped 重启策略](https://docs.docker.com/engine/containers/start-containers-automatically/)，手动停机后用 `up -d` 恢复。
- 环境变量 `CITY_PAUSE_MS` 默认 5000，范围 0–60000。`CITY_CPU` 是浏览器主线程减速倍数，默认 1，范围 1–20。`CITY_ROTATE` 默认每 24 轮更换浏览器，范围 1–1000。`CITY_SEED` 留空则随机，指定 0–4294967295 可复现首轮。更改后重跑 `up -d`。

## 读取证据

只在维护机上取回需要的证据。结果日志包含种子、输入序列、模式、位置和故障签名。失败图与对应 JSON 可能包含测试角色及画面，公开前请检查。常用操作如下。

```sh
docker compose -f ops/city-bot/compose.yaml exec -T city-bot tail -n 5 inbox/logs/rounds.jsonl
docker compose -f ops/city-bot/compose.yaml cp city-bot:/opt/city/inbox ./city-bot-evidence
docker compose -f ops/city-bot/compose.yaml stop
```

[命名卷](https://docs.docker.com/engine/storage/volumes/)保留跨重启及重建的证据。日志最多 4 份，每份约 4 MiB。容器控制台另限 3 份、每份 8 MiB。截图目录 `city-bot-shots` 循环覆盖 64 组文件，同类错误在一个进程内每小时最多截图一次。重启后截图槽从 0 开始，重要证据请及时拷贝。避免使用会移除卷的 `down -v`。

如果连续出现 `qa-missing`，先检查公开快照是否包含 QA 模块、地图样式及所有前端依赖。持续出现 `not-rendered` 时先看容器日志、CPU 节流、内存和软件渲染能力。不要靠开放公网端口或放宽权限排查。
