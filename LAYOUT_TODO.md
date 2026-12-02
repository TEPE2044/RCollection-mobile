# RCollection-mobile 布局问题清单与改造计划

> 记录时间：2026-12-02
> 依据：静态读码评估（对照 vercel-react-native-skills 规则 + 现代 App 布局范式），以及用户已定决策。
> 约定：测试工作由用户负责，Agent 交付前仅做静态检查。

## 一、用户已定决策（优先执行）

### 1. 全面 NativeWind，消灭所有 `style` 写法
- 全仓改用 Tailwind className 写样式，页面里不再出现 `style={{ }}` / `StyleSheet.create`。
- 涉及 `app/` 全部 11 个屏幕 + `components/` 全部组件 + 主题色。
- 改造要点：
  - 安装 `nativewind` + `tailwindcss`，配置 metro/babel 与类型声明；
  - 颜色收敛进 tailwind 配置（design token），`constants/theme.ts` 中的色值迁移后删除；
  - 暗色主题用 `dark:` 变体表达，顺带修复暗色背景色系断裂（见 2.2）；
  - 底部安全区用 NativeWind 的 safe-area 方案补齐（见 2.1）。
- 注：原独立待办「颜色 token 收敛 theme.ts」「dark 背景统一紫色系」并入本项一次完成，不再单独做。

### 2. 人物列表顶部作品筛选 tab 删除
- 现象：顶部横滑筛选行每次都被下方人物列表压扁。
- 决策：整行删除，不做修复保留。
- 范围：`app/(tabs)/characters.tsx` 中作品筛选 chips 的 UI、`selectedProject` 筛选状态及相关逻辑一并移除；`listProjectOptions` 若无其他调用方则连同清理。

## 二、评估发现的问题

### 2.1 Android 边缘到边缘底部安全区缺失（高优先级）
- `app.json` 已开启 `edgeToEdgeEnabled: true`，但详情页与搜索页未处理 `insets.bottom`：
  - `app/goods/[id].tsx`：内容尾部（管理卡、错误文案）顶进手势条区域
  - `app/c/[id].tsx`、`app/p/[id].tsx`：同样缺失
  - `app/search.tsx`：仅 paddingBottom 10，无 insets 处理
- 仅 `app/(tabs)/profile.tsx` 做了顶部避让。
- 处理：并入 NativeWind 改造，用 safe-area padding 类补齐。

### 2.2 暗色主题色系断裂（高优先级，并入 NativeWind）
- `constants/theme.ts` dark 背景为中性灰黑 `#151718`，但各屏幕硬编码卡片/搜索条/Tab 栏为深紫黑 `#1E1B2E` / `#17141F`，页底与卡片色相脱节。
- light 模式紫调背景 + 白卡一致；dark 模式需统一进紫色系。

### 2.3 网格骨架屏（中优先级）
- 列表页首载目前是全屏 ActivityIndicator，观感老式；改为骨架占位（2 列网格 skeleton），更符合现代 App 观感。
- 涉及：周边 / 人物 / 作品三个列表页的首载态。

### 2.4 列表性能预留（低优先级，暂不动）
- renderItem 内联组件未抽 memo、样式数组内联、FlatList 而非 FlashList。
- 当前分页 100 条规模无问题；数据量增长后再考虑。

## 三、符合现代布局、无需改动的部分

- 底部 4 Tab 导航（周边/人物/作品/我的）
- 顶部搜索条 + 独立搜索页（自动聚焦 + 400ms 防抖）
- 2 列卡片网格 + 3:4 肖像，onLayout 实测宽度保证末行不占满整行
- 详情页 edge-to-edge：周边满铺画廊 + 页码点；人物/作品 HeroHeader 满铺 + 渐变压暗
- 原生 Stack + 原生 Tabs、expo-image 全覆盖、Pressable、React Compiler 已启用
- 短路径别名 `/c` `/p` 隐藏实体类型

## 四、执行顺序

1. NativeWind 接入 + 全量样式改造（顺带完成 2.1、2.2）
2. 人物页筛选 tab 删除（1.2）
3. 网格骨架屏（2.3）

## 五、执行状态（2026-12-02 完成）

- [x] 1. NativeWind 4.2.7 + tailwindcss 3.4.19 精确锁版接入；全部屏幕/组件改 className，
      全仓仅剩 goods 详情画廊页宽一处 `vars()` 动态值（NativeWind 官方动态值机制）。
      颜色令牌集中于 global.css（明暗随系统切换）；constants/theme.ts 仅保留原生 prop
      （RefreshControl / Switch / Ionicons / placeholderTextColor / tabBarStyle）所需色值。
      详情页与搜索页补底部安全区；暗色页底统一为深紫黑 #17141F。
- [x] 2. 人物页作品筛选行删除，listCharacters 的 projectId 参数与 listProjectOptions 一并清理。
- [x] 3. 三个列表页首载改为 GridSkeleton 骨架屏（与内容网格同构，animate-pulse 呼吸）。
- 网格末行不占满的新实现：格子 w-1/2（或 1/3）+ 5px 内距组成 10px 网格间隙，
  替代原先 onLayout 实测宽度方案，无测量、无动态样式。
- 待用户真机验证：NativeWind 与 Expo 54 / Reanimated 4.1 / React Compiler 的运行时兼容性。
