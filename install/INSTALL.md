# 安装说明

dsh-enhance-workspace 以**标准 Cordis 插件（npm 包）**形式分发，可通过 `dsh plugin add` 一键安装，重启后依然生效。

## 安装

### 从 GitHub 安装（推荐）

```bash
dsh plugin --profile web add git@github.com:yangshen830-eng/dsh-enhance-workspace.git
```

### 从 npm 安装（发布后）

```bash
dsh plugin --profile web add dsh-enhance-workspace
```

### 从本地目录安装

```bash
dsh plugin --profile web add file:/path/to/dsh-enhance-workspace
```

安装后**重启 DSH**（`dsh web --profile web`）即可在会话主区看到「工作区」标签页。

## 说明

`dsh plugin add` 会把包加入 `dsh.profile.bundles`，profile 启动时依据本包的 `dsh.bundle.patch`（`cordis.patch.yml`）挂载 Host 端，并依据 `dsh.client` 声明加载浏览器端。客户端模块表的扫描结果在进程内缓存，因此**插件集变化需重启 DSH 生效**。

## 卸载

```bash
dsh plugin --profile web remove dsh-enhance-workspace
```

卸载后重启 DSH 生效。工作区数据文件 `~/.dsh/enhance-workspace.json` 不会被自动删除。
