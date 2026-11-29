# ClearCanvas

一个采用 Next.js App Router、TypeScript、Tailwind CSS 和原生 Canvas 的图片修复工作台。白色与浅灰界面，Google 蓝主操作，支持桌面和移动端布局。

## 启动

需要 Node.js 20.9 或更新版本。

```bash
npm ci
npm run dev
```

打开 http://localhost:3000。默认使用离线邻域采样修复，图片不离开浏览器，无需配置密钥。

生产运行：

```bash
npm run build
npm start
```

## 使用流程

1. 点击上传、拖拽到上传区，或按 Ctrl+V / Cmd+V 粘贴 PNG、JPG、WEBP 图片。
2. 选择画笔，完整覆盖水印并略微覆盖边缘。支持画笔大小、撤销、重做、滚轮缩放和手形平移。
3. 点击“修复选中区域”。拖动结果滑块查看原图和修复后图片。
4. 下载无损 PNG 或质量参数 0.96 的 JPG。两种格式保持导入后解码图片的像素宽高；JPG 为有损格式，透明区域以白色合成。
5. “重新调整”返回原图和原蒙版，可继续涂抹后重新处理。

快捷键：B 画笔、H 平移、Ctrl/Cmd+Z 撤销、Ctrl/Cmd+Shift+Z 或 Ctrl/Cmd+Y 重做。画笔大小单位为原图像素。

限制为单图 25 MB、2000 万像素。上传的静态图片以浏览器解码方向显示，导出不保留 EXIF 等元数据。动图不在支持范围内。

## 引擎配置

将 `.env.example` 复制为 `.env.local`，修改后重启 Next.js。设置弹窗可选择离线、IOPaint 或 Replicate；密钥始终只从服务端环境变量读取，不会传入客户端。

### IOPaint / LaMa

建议在独立的 Python 环境安装。CPU 也可运行，但较慢。首次启动需要下载模型。

```bash
pip install iopaint
iopaint start --model=lama --device=cpu --port=8080
```

有受支持的 NVIDIA CUDA 环境可将 `--device=cpu` 改为 `--device=cuda`。

```dotenv
ENGINE_PROVIDER=iopaint
IOPAINT_URL=http://127.0.0.1:8080
```

适配器向 `/api/v1/inpaint` POST JSON，传入 base64 PNG 原图、黑白蒙版和 `hd_strategy: Original`。服务必须与运行 Next.js 的主机可互通；部署到远程主机时，127.0.0.1 指向远程主机自身。

### Replicate

```dotenv
ENGINE_PROVIDER=replicate
REPLICATE_API_TOKEN=your_server_side_token
REPLICATE_MODEL_VERSION=cdac78a1bec5b23c07fd29692fb70baa513ea403a39e643c48ec5edadb15fe72
```

默认接入 `allenhooo/lama`，输入键为 `image`、`mask`，支持轮询状态、超时及失败提示。此服务可能产生第三方费用。需要账号有模型使用权限。支持替换为输入/输出契约相同的模型版本。

### 自动识别的实际边界

离线模式内置浏览器内检测（`lib/auto-detect-core.ts`），不需要服务器：它分析文字边缘、近中性色与同行字符的高度/间距一致性，把疑似文字水印聚成候选区域并自动生成蒙版。

检测分两档：首次点击“自动识别”使用精确模式；没有结果时再次点击，提示会引导尝试宽松模式（适合白字叠在深色背景等高对比水印）。宽松模式可能选中树枝、纹理等非水印内容，界面会提示检查。整体仍属实验功能：单字母标记、图形 Logo、极低对比度水印可能漏检，结果需要人工确认后再修复。

静态站点（GitHub Pages）使用这一浏览器内检测。运行带服务端的 Next.js 时，也可以通过 `MASK_DETECTOR_URL` 接入自己的检测服务；配置 API Key 本身不会启用服务器检测。

```dotenv
MASK_DETECTOR_URL=https://your-trusted-detector.example/detect
```

检测器接受 `POST`、`Content-Type: image/png` 的原图二进制请求，返回与原图尺寸相同的黑白 PNG 蒙版，白色表示需要修复区域。它属于单独部署的服务，本项目不包含检测模型。检测器及引擎地址只由服务端环境配置，浏览器无法指定任意 URL。

## API 与适配结构

- `GET /api/engine`：返回默认引擎与检测器配置状态，不返回密钥。
- `POST /api/remove-watermark`：multipart/form-data，字段 `image`（PNG）、`mask`（PNG）、`mode`（manual/auto）、可选 `provider`（local/iopaint/replicate）。客户端先把 JPG/WEBP 解码为原尺寸 PNG。
- 返回原尺寸 PNG；引擎输出尺寸改变时返回错误，不做静默拉伸。
- `lib/watermark-engine/index.ts`：统一 `removeWatermark(imageBuffer, maskBuffer?, mode)` 接口及服务端分发。
- `lib/inpaint-core.ts`：边界传播与调和松弛，只修改蒙版选中像素。
- `lib/local-inpaint.ts`：Web Worker 封装，避免离线计算阻塞主线程。
- `components/CanvasEditor.tsx`：画布编辑与蒙版渲染。
- `components/CompareSlider.tsx`：鼠标、触摸和键盘可操作的对比滑块。

离线采样适合平坦或缓慢变化背景。它无法推断真实被遮挡的内容，纹理复杂时可能模糊；PNG 无损表示导出编码无损，并不表示可恢复原始被遮挡细节。IOPaint 与 Replicate 的实际效果取决于模型。模型也可能改变蒙版边缘像素。

当前后端适合个人本机或受访问控制的部署。如需多人公开服务，应由部署平台增加身份验证、限流和请求体大小限制；不要向公网开放无鉴权的 IOPaint 服务。

## 验证

```bash
npm run typecheck
npm test
npm run build
```

已通过 TypeScript、10 项测试及生产构建。测试覆盖蒙版区域修复、未选中像素保持、透明像素、空/全图蒙版拒绝、API 非法文件拒绝、未配置检测器的自动模式拒绝，以及浏览器内文字检测的曲线排除、宽条排除与同行文字聚合。

浏览器已验证：示例导入、手动涂抹、撤销/重做、离线 Worker 修复、对比页面和 1200 × 800 原尺寸 PNG 导出。移动端已有响应式 CSS，但本次未单独在手机视口验收；文件选择、拖拽与剪贴板导入已实现，未逐一做浏览器实测。IOPaint、Replicate 与检测服务均未连接真实实例，接口代码未完成真实模型联调。

## 静态离线预览

源码附带可选导出脚本，在 `npm run build` 后执行：

```bash
npm run build:preview
python3 -m http.server 8081 --directory dist
```

打开 http://localhost:8081。静态预览提供浏览器离线修复与实验性自动识别，不提供 Next.js API。需要后端引擎时使用 `npm run dev` 或 `npm start`。

## GitHub Pages 部署

线上地址：https://yanminfu.github.io/ClearCanvas/

站点通过 `gh-pages` 分支发布：`npm run deploy` 会先做静态导出，再把 `out/` 推送到该分支。页面位于仓库子路径 `/ClearCanvas/`，脚本会按仓库名自动设置 `NEXT_PUBLIC_BASE_PATH`。

```bash
npm run deploy
```

本地验证：

```bash
# Windows Git Bash 需要 MSYS_NO_PATHCONV=1，避免 /ClearCanvas 被转成路径
MSYS_NO_PATHCONV=1 NEXT_PUBLIC_BASE_PATH=/ClearCanvas npm run build:static
MSYS_NO_PATHCONV=1 NEXT_PUBLIC_BASE_PATH=/ClearCanvas npm run serve:static
```

`build:static` 会在导出期间临时移走 `app/api`（GitHub Pages 无法运行服务端接口），完成后恢复。如需推送后自动部署，可给 `gh` 授权 `workflow` 权限后改用 GitHub Actions：`gh auth refresh -s workflow`。静态站点仅提供浏览器内的离线修复；IOPaint、Replicate 与自动识别需要运行 `npm run dev` 或 `npm start`。

## 参考接口

- IOPaint 官方源码：https://github.com/Sanster/IOPaint
- IOPaint 模型文档：https://www.iopaint.com/models
- Replicate HTTP API：https://replicate.com/docs/reference/http/
- LaMa 模型：https://replicate.com/allenhooo/lama

内置示例为项目自行绘制的 SVG，包含模拟 SAMPLE 水印和预选蒙版。两张示例都经同一修复算法处理，没有内置无水印答案。仅处理拥有版权或获授权的图片。
