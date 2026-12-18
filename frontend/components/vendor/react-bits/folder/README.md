# React Bits Folder

引入日期：2026-11-07。来源为 DavidHDev/react-bits 的 src/ts-default/Components/Folder，使用官方 TypeScript + CSS 版本，与用户提供的 JavaScript 组件使用相同的动画、布局和玻璃渲染实现。许可全文随 LICENSE.md 保留。

原始来源：

- https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/Folder
- https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md

Folder.tsx 与 Folder.css 保留上游内容，不修改纸张形状、弹簧参数、着色器或默认样式。颜色、尺寸、点击行为通过原有props传入；资源业务位于 components/resource/topics。

文件行数例外：上游组件含完整动画引擎与WebGL实现，Folder.tsx超过项目通常的300行约束。根据本次“尽量还原、只换颜色”的要求保留原文件，避免为拆分第三方源码改变行为。该例外仅限此第三方目录，项目业务文件继续保持模块化。

引入时SHA-256：

- Folder.tsx：6A70C34634BA8BE2FA4A5C6ABDDA10072A4F67ED05D5D13733C07614EEC19FA0
- Folder.css：74A8F213AD51CB946FFA66C48B9C157AD96F9E6E8A8AE78DC9B0056576FC44D6

本次不新增依赖。专题入口使用玻璃材质、浅色主题与原版flap开合，保留原版拖拽和点击放大。纸张选中后通过外部链接进入资料详情，避免点击放大时跳页。资料夹按单行横向滚动排列，颜色从预设低饱和配色中随机分配且同次挂载稳定。外层FolderStage使用react-dom Portal保留原组件状态，展开或存在外部纸张时移出滚动容器的裁切范围。每个专题最多预览3份实际资料；空专题不渲染Folder，避免出现组件自带的英文示例资料。
