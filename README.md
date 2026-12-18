# 8810558ygh.github.io

Baixuan Yang（8810558ygh）的个人主页与作品下载页，使用纯 HTML、CSS 和 JavaScript
编写，通过 GitHub Pages 发布。

访问地址：<https://8810558ygh.github.io/>

## 更新 ygh启动器与游戏

1. 在独立启动器工作区构建 `ygh启动器`；游戏本体包继续在独立游戏仓库构建。
2. 将启动器放入 `downloads/launcher/`。
3. 将签名目录、版本清单和游戏 ZIP 放入 `downloads/` 对应目录。
4. 更新 `index.html` 中启动器版本、下载路径、文件大小和 SHA-256。
5. 提交并推送本仓库，由 GitHub Pages 直接提供下载。

启动器默认读取：

```text
https://8810558ygh.github.io/downloads/catalog.json
```

以后普通游戏更新只需要上传：

```text
downloads/catalog.json
downloads/catalog.json.sig
downloads/games/<game-id>/releases.json
downloads/games/<game-id>/releases.json.sig
downloads/games/<game-id>/game-<version>.zip
```
