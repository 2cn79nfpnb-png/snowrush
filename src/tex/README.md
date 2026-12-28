# 贴图并非本项目授权范围

`snow.jpg`、`rock.jpg`、`cliff.jpg`、`wood.jpg`、`pine.png` 是开发期从网上找的**占位素材**，仅用于把画面调到一个可用的写实基准，方便验证 PBR 材质、法线扰动、雾与后期在真实照片纹理上的表现。

因此：

- 这些图片**不适用**仓库根目录的 MIT License。
- 想公开发布商业版本、或再分发打包产物之前，请替换成自己拍摄/绘制、或 CC0（如 Poly Haven、ambientCG）的纹理。
- 替换方式：保持文件名与格式不变（`snow.jpg` `rock.jpg` `cliff.jpg` `wood.jpg` `pine.png`），然后重新跑 `python3 build.py` —— 脚本会自动重新生成 `src/06_embed.js` 并把新贴图 base64 内嵌进单文件。
- 程序化兜底：若不提供贴图，`src/08_tex.js` 仍会生成程序化纹理，游戏可正常运行，只是雪面/岩石更“卡通”一些。

代码、着色器、地形与模型（`src/*.js`）是项目自己写的，按 MIT 授权，与本目录的图片无关。
