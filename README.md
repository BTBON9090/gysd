# 万联易达 · 供应商端

本仓库是供货侧前端，使用 Vue 3、TypeScript、Vite、Vue Router、Pinia 和 Element Plus。企业服务商在这里入驻、管理服务与经营记录，集采供应商在这里入驻、申请园区、发布商品和发货。采购客户在政企园区客户端浏览商品、下单和签收，平台管理员从运营端处理审核。[政企园区客户端仓库](https://github.com/BTBON9090/wlyd-zqyq)

## 运行模式

| 模式 | 启用方式 | 数据与入口 |
| --- | --- | --- |
| 独立原型 | 默认 `npm run dev` 或 `npm run build` | 各主体的入驻、商品、订单和经营数据存于当前浏览器。右侧「验收」可填入样例、模拟审核、切换加载状态。园区客户入口打开仓库内的 `#/customer-demo`。 |
| 共享演示 | 构建时设置 `VITE_SHARED_API=1`，并提供同源 `/api/shared` | 商品、集采订单和园区使用共享演示接口。入驻和身份仍走本地演示，已核验、获批的主体才能进入经营页面。客户端须单独启用共享演示。 |
| UAT 联调 | 构建时设置 `VITE_UAT_API=1`，同时启用共享接口 | 供应商端、客户端、运营端通过同源 `/api/shared` 使用服务端会话和有关联的数据。供应商端隐藏验收工具，采购订单和商品读取服务端结果。企业服务经营页继续使用浏览器演示数据。 |

两个独立原型使用各自的浏览器存储和样例。即使商品名称、SKU 或样例编号相同，供应商原型里的发布、发货也只影响自己的原型状态。跨端验收在配置好共享服务的 UAT 环境执行。

## 本地运行与部署

```bash
npm ci
npm run dev
npm run typecheck
npm run build
```

本地入口为 `http://127.0.0.1:5175/#/workspace`。未入驻时从工作台进入入驻流程，左侧保留工作台和基础设置。Netlify 按 [netlify.toml](netlify.toml) 执行 `npm run build` 并发布 `dist/`。供应商使用 Hash 路由，从部署地址打开 `/#/workspace` 即可。独立原型发布和 UI 基线记录见 [UI 同步说明](docs/UI-SYNC.md)。

UAT 由联调环境托管供应商端、`/client/` 和 `/operations/`，并转发同源 `/api/shared`。本仓库的 [Vite 配置](vite.config.ts) 只设置开发端口和路径别名，单独启动开发服务器时需要另行提供 API 代理或联调网关。构建环境变量如下。

| 变量 | 用途 |
| --- | --- |
| `VITE_UAT_API` | 值为 `1` 时启用 UAT 登录、主体权限和共享接口。 |
| `VITE_SHARED_API` | 值为 `1` 时启用共享演示。 |
| `VITE_CLIENT_URL` | 共享模式下的客户端跳转地址。UAT 未配置时默认进入 `/client/`。 |
| `VITE_WALLET_EMBED_URL` | 可选钱包内嵌页地址。供应商侧钱包状态仍按演示逻辑处理。 |

## 供应商端怎么串到客户端

涉及共享接口的路径以下均省略 `/api/shared` 前缀。

### 1. 账号、入驻与供应商主体

1. [应用入口](src/main.ts) 初始化 Pinia 和路由。[路由守卫](src/router/index.ts) 在 UAT 先通过 `GET /auth/session` 读取身份，未登录进入 `#/login`。登录、退出分别走 `POST /auth/login` 和 `POST /auth/logout`。
2. 从工作台选择企业服务商或集采供应商，核验经营主体，接着依次填写入驻信息、资质与账户、产品服务、入驻协议和确认提交。[入驻 Store](src/stores/onboarding.ts) 在 UAT 通过 `/me/applications` 管理多份申请，通过 `PUT /me/applications/:id/draft` 保存分步草稿，通过 `POST /me/application` 提交，并在进度页读取结果。审核状态为草稿、审核中、驳回或通过。管理员从供应商端进入 `/operations/#/applications` 查看入驻审核。
3. 顶栏可在入驻申请和已有经营主体之间切换。前者使用 `POST /me/application/select`，后者使用 `POST /me/supplier-context`。经营页按 `canManageSupplier` 和当前 `supplierId` 放行，菜单按 `supplierType` 显示商品与集采订单，或服务与服务订单。平台管理员与供应商成员角色分别判断。独立原型按申请 ID 保存主体和经营状态。[会话 Store](src/stores/session.ts) · [侧栏](src/components/layout/SideNav.vue)
4. 供应商上下文的请求按需携带 `X-Supplier-Id`，UAT 写请求使用会话返回的 `X-CSRF-Token`。商品、店铺、订单等加载结果会核对发出请求时的供应商上下文，避免切换主体后套用上一主体的结果。会话过期或权限变化会清理或重新读取身份。[请求封装](src/api/shared.ts) · [UAT 请求头](src/api/uat.ts)

### 2. 园区归属与客户端跳转

- 供应商从「我的园区」读取已加入园区、可申请园区和申请记录。UAT 下负责人或管理员用 `POST /supplier/park-applications` 提交，运营审核通过后该园区进入供应商可供货范围。页面使用 `GET /parks`、`GET /supplier/parks` 和 `GET /supplier/park-applications` 刷新状态。[我的园区](src/views/commerce/ParkView.vue)
- 顶栏「切换园区客户」或园区卡片「查看园区客户端」走同一个跳转工具。UAT 下，如果当前个人账号尚未加入目标园区，先调用 `POST /me/parks/:parkId/join`，再按版本读写 `/me/state/preferences` 的 `currentParkId`，最后进入 `/client/?park=<parkId>` 或配置地址。客户端 UAT 从同一会话恢复当前园区，再按园区请求商品和订单。个人账号入园与供应商申请供货园区分别记录。[客户端跳转](src/utils/clientNavigation.ts)

### 3. 商品发布、审核与客户端可见性

- 集采供应商在 `#/product` 新建或编辑商品，配置 SKU、品牌、详情和各园区的供货参数。园区数据包含起订量、递增量、库存、货期、税率、原价和促销方式。品牌输入可使用 `GET /brands` 的已通过品牌，品牌新申请走 `/supplier/brand-applications`。[商品编辑](src/views/procurement/ProductEditorView.vue) · [商品 Store](src/stores/products.ts)
- UAT 从 `GET /supplier/products?scope=current` 加载当前主体商品，使用 `PUT /supplier/products/:id` 保存。上架审核按园区记录，资料变更和调价保留 `pendingEdit`、`pendingPrice` 和审批记录。在售园区用已生效版本展示，待审价格保留在供应商侧。园区可单独下架，库存调整也按园区提交。[商品列表与审核操作](src/views/procurement/ProductListView.vue)
- 园区客户端 UAT 从 `GET /products?parkId=<园区ID>` 读取该园区的公开目录。公开模型使用商品 ID、供应商 ID 和园区 ID，展示生效报价、税率、数量限制、库存和货期。成本、毛利、待审内容和审批日志属于供应商侧数据，公开集采接口需按园区和上架状态过滤。

### 4. 买家下单、供应商发货、买家签收

| 阶段 | 政企园区客户端 | 供应商端或共享接口 |
| --- | --- | --- |
| 确认采购 | 买家在商城选择商品，加入购物车或直接采购。购物车按园区保存，按 `supplierId` 分组。确认页面一次结算一家供应商，检查地址、起订量、递增量和库存。 | 商品与供应商归属通过商品 ID 关联，成交归属、金额和库存以共享服务校验结果为准。 |
| 下单 | UAT 通过带 `Idempotency-Key` 的 `POST /orders` 提交，成功后进入客户个人中心的集采订单。 | 供应商从 `GET /supplier/orders?scope=current` 读取本主体订单，工作台和「我的园区」的订单统计也读这批数据。 |
| 支付与发货 | UAT 的支付按钮提交 `simulatePayment` 动作，订单进入待发货。 | 供应商在 `#/procurement/orders` 按订单行填写物流和本次发货数量，调用 `POST /supplier/orders/:id/ship`。可分批发货，未发完时前端显示「部分发货」。 |
| 签收 | 客户通过 `GET /orders` 读取发货记录，通过 `POST /orders/action` 签收发货批次，也可对待支付订单发起取消。 | 供应商刷新订单后读取共享服务返回的结果，按订单 ID 跟踪同一笔采购。 |

供应商的订单列表和详情页可按园区或商品定位订单，订单行携带商品 ID 时可回到商品详情。订单展示使用订单里的商品和价格快照，商品页使用当前资料。[集采订单页](src/views/commerce/ProcurementOrdersView.vue) · [工作台订单数据](src/stores/supplierOverview.ts)

### 5. 其他模块的数据归属

| 模块 | 当前实现 |
| --- | --- |
| 个人资料、成员、邀请 | UAT 个人资料通过 `/me/state/profile` 读写。经营成员和邀请使用 `/supplier/team`、`/me/supplier-invitations` 等接口，邀请由接收账号确认。独立原型使用本地适配。 |
| 商户档案与入驻变更 | UAT 从 `/supplier/application` 读取当前主体的入驻资料，通过 `/supplier/archive-change` 保存带版本的变更草稿，再提交审核。原型模拟通过后才回写档案。 |
| 店铺与附件 | UAT 店铺资料用 `/supplier/shop` 读写，上传走 `/media`，按用途区分头像、入驻资料和经营素材。版本冲突时提示重新读取。 |
| 企业服务、案例与服务交易 | `#/service` 的发布、各园区上下架、`#/order` 的合同、付款、分期交付和验收，以及售后、发票、钱包状态和评价均使用浏览器演示数据。UAT 也保留这些页面供查看。客户端企业服务 UAT 使用目录示例，服务需求与供应商服务订单之间没有线上转换接口。 |

服务发布与交易演示由 [经营 Store](src/stores/commerce.ts) 管理。独立原型的资料、品牌、成员等共享界面调用 [本地适配器](src/dev/reviewedUiApi.ts)。供应商界面的主体查询、二要素、OCR 等演示动作，以及 UAT 的模拟付款均以本地或联调数据为验证对象。服务端代码、数据库和真实支付、合同签署、结算等生产能力由外部联调或业务系统提供。

## 验证方式

```bash
npm run ui:check
node scripts/check-preview-adapters.mjs
node scripts/check-merchant-changes.mjs
node scripts/check-order-flows.mjs
npm run build
```

- **独立原型** 从工作台走完一次入驻，在「验收」模拟审核通过，再切换集采主体、提交商品、打开订单并录入一次发货。客户端独立预览使用自己的样例完成选品和下单。
- **UAT 双端** 使用供应商和采购账号，选同一园区。用运营身份审核入驻、园区与商品，回到采购端核对可见商品和生效价格。客户下单并模拟支付，供应商打开同一订单号分批发货，客户按批签收，两端刷新核对状态。再切换园区和供应商，检查可见范围及订单归属。
- **UI 同步** 两个原型的 `public/ui-version.json` 标明所用基线，`docs/ui-baseline.json` 登记从联调工程同步的文件和本地适配。回归脚本验证当前源码及本地流程，线上 UAT 数据与环境需要单独验收。[UI 同步说明](docs/UI-SYNC.md)

## 业务资料

- [双端资料索引](docs/双端项目资料/README.md) · [入驻设计对照](docs/onboarding-design-review.md)
- [供应商入驻 PRD](万联易达ZQ供应商端-供应商入驻-PRD.md) · [服务上下架 PRD](万联易达ZQ供应商端-服务上下架管理-PRD.md) · [完整交易流程 PRD](万联易达ZQ供应商端-完整交易流程-PRD.md)
