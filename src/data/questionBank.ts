import type { InterviewQuestion, KeyPoint } from '../types'

const kp = (
  id: string,
  label: string,
  keywords: string[],
  explanation: string,
  followUp: string,
  minHits?: number,
  importance: 1 | 2 | 3 = 2
): KeyPoint => ({ id, label, keywords, explanation, followUp, minHits, importance })

export const QUESTION_BANK: InterviewQuestion[] = [
  // ── 1. JS 核心机制 ─────────────────────────────────────────────
  {
    id: 'js-closure',
    domain: 'js-core',
    type: 'technical',
    difficulty: '进阶',
    prompt: '请解释闭包，并说明它在实际开发中的作用和风险。',
    keyPoints: [
      kp('closure-scope', '函数引用外层作用域变量', ['闭包', '外层作用域|外层变量|外部变量', '引用|访问'], '闭包是函数与其词法作用域的组合：函数在定义时记住了外部变量，即使外层函数已返回仍可访问。', '你说闭包引用了哪里的变量？', 2, 3),
      kp('closure-lifecycle', '变量生命周期被延长', ['生命周期', '常驻|不会回收|一直保留', '内存'], '被闭包引用的变量不会随外层函数执行结束而销毁，会一直留在内存中。', '这些变量执行完后会怎样？', 2, 2),
      kp('closure-use', '封装状态 / 回调 / 模块化', ['私有|封装', '防抖|节流|回调|事件', '模块|缓存|柯里化'], '常见用途包括隐藏私有状态、保存回调上下文、实现防抖节流与模块化单例。', '你在项目里哪里用过闭包？', 2, 2),
      kp('closure-risk', '内存泄漏与释放方式', ['内存泄漏|泄露', '置空|null|解除引用|手动释放'], '长期存活的闭包可能持有大对象，造成内存泄漏；应在不需要时解除引用或缩小闭包捕获范围。', '闭包一定会内存泄漏吗？', 2, 2)
    ],
    skeleton: ['先给定义：函数 + 词法作用域', '讲清变量为何不会被回收', '举一个项目里的使用场景', '补一句风险与规避方式']
  },
  {
    id: 'js-event-loop',
    domain: 'js-core',
    type: 'technical',
    difficulty: '进阶',
    prompt: '说说浏览器的事件循环，宏任务和微任务是如何调度的？',
    keyPoints: [
      kp('loop-stack-queue', '调用栈与任务队列协作', ['调用栈|执行栈', '任务队列', '事件循环|Event Loop'], '同步代码先在调用栈执行，结束后事件循环从任务队列取任务继续执行。', '同步代码和队列是什么关系？', 2, 3),
      kp('microtask-priority', '一轮宏任务后清空微任务', ['微任务', '清空|全部执行|优先级', '宏任务'], '每执行完一个宏任务，会清空当前产生的所有微任务，再进入下一个宏任务与渲染。', '一个宏任务结束后先做什么？', 2, 3),
      kp('task-examples', '宏任务 / 微任务常见类型', ['setTimeout|setInterval|MessageChannel', 'Promise|queueMicrotask|MutationObserver'], '常见宏任务有 setTimeout、MessageChannel，微任务有 Promise.then、queueMicrotask、MutationObserver。', 'Promise.then 属于哪一类？', 2, 2),
      kp('loop-render', '渲染时机与阻塞', ['渲染|绘制', 'requestAnimationFrame|帧', '阻塞|卡顿'], '事件循环会在合适的时机进行样式计算、布局与绘制；长任务或微任务过多会阻塞渲染。', '长任务为什么会卡住页面？', 2, 2)
    ],
    skeleton: ['先列角色：调用栈、任务队列、事件循环', '按顺序讲一轮调度', '区分宏微任务并举例子', '补充渲染与阻塞边界']
  },
  {
    id: 'js-prototype-this',
    domain: 'js-core',
    type: 'technical',
    difficulty: '进阶',
    prompt: '原型链是什么？this 的指向又该如何确定？',
    keyPoints: [
      kp('proto-object', '每个对象有原型对象', ['原型对象|prototype', '__proto__', '构造函数|constructor'], '对象通过 [[Prototype]]（访问器 __proto__，函数有 prototype）关联到原型对象，属性查找沿原型逐级向上。', 'prototype 和 __proto__ 有什么区别？', 2, 3),
      kp('proto-chain-end', '沿原型链查找直至 null', ['原型链', '向上查找|逐级查找|继承', 'Object.prototype|null'], '访问属性时会沿原型链查找，直到 Object.prototype 或其原型 null；这实现了继承。', '找不到属性时查到哪为止？', 2, 2),
      kp('this-rules', 'this 由调用方式决定', ['调用方式|调用位置|运行时', '普通调用|隐式调用|显式调用|new', '箭头函数|词法作用域'], 'this 在非箭头函数中由调用方式决定：默认绑定、隐式绑定、显式绑定、new 绑定；箭头函数捕获外层词法 this。', '箭头函数的 this 能改吗？', 2, 3),
      kp('this-binding', 'bind / call / apply 与丢失', ['bind|call|apply', '丢失|回调|解构', '优先级'], 'call/apply 立即改变 this，bind 返回永久绑定的新函数；回调传方法时容易丢失 this。', '回调里为什么 this 变了？', 2, 2)
    ],
    skeleton: ['先讲原型关系与三个对象', '说明属性查找链与终点', '列 this 绑定规则及优先级', '补箭头函数与常见坑']
  },
  {
    id: 'js-promise-async',
    domain: 'js-core',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'Promise 解决了什么问题？async/await 和它是什么关系？',
    keyPoints: [
      kp('promise-state', 'Promise 三种状态且结果不可变', ['Pending|等待|进行中', 'Fulfilled|Resolved|成功', 'Rejected|失败', '不可变|落定|resolve'], 'Promise 把异步结果收敛为 pending / fulfilled / rejected 三态，落定后状态不可再变，解决了回调地狱与信任问题。', 'Promise 一旦成功还能变失败吗？', 2, 2),
      kp('promise-chain', '链式调用与错误冒泡', ['then', 'catch|错误|异常', '链式|返回新的 Promise|传递'], 'then 返回新 Promise，值会传递，异常会沿链路冒泡到最近的 catch。', 'catch 之后还能继续 then 吗？', 2, 2),
      kp('async-sugar', 'async 返回 Promise，await 等待结果', ['async', '返回 Promise|包装成 Promise', 'await', '暂停|等待|恢复'], 'async 函数总是返回 Promise，await 等待 Promise 落定并恢复执行，本质是 Promise + 生成器的语法糖。', 'await 会阻塞整个线程吗？', 3, 3),
      kp('async-error', 'try/catch 与并发配合', ['try\\s*\\/?\\s*catch|try catch', 'Promise.all|allSettled|race', '并发|串行'], 'async/await 可以用 try/catch 统一处理错误；互不依赖的请求应用 Promise.all 并发，避免串行等待。', '多个请求怎么并发还拿结果？', 2, 2)
    ],
    skeleton: ['先说回调时代的问题', '讲三态、链式调用与异常传递', '说明 async/await 是语法糖', '补充错误处理与并发边界']
  },

  // ── 2. 浏览器原理 ─────────────────────────────────────────────
  {
    id: 'browser-render-pipeline',
    domain: 'browser',
    type: 'technical',
    difficulty: '进阶',
    prompt: '浏览器从拿到 HTML 到把页面画出来，大致经历哪些步骤？',
    keyPoints: [
      kp('render-dom-cssom', '解析 HTML / CSS 生成 DOM 与 CSSOM', ['HTML', 'DOM', 'CSSOM|CSS', '解析'], '解析 HTML 构建 DOM，解析 CSS 构建 CSSOM；遇到脚本可能阻塞解析，样式会阻塞渲染。', 'DOM 和 CSSOM 怎么来的？', 3, 2),
      kp('render-tree', '合成渲染树与布局绘制', ['渲染树|Render Tree', '布局|Layout|回流|reflow', '绘制|Paint'], '浏览器合并 DOM 与 CSSOM 形成渲染树，计算节点几何位置（布局），再生成绘制指令（绘制）。', '渲染树和 DOM 树一样吗？', 3, 3),
      kp('composite-layer', '分层与合成', ['分层|合成层|compositing', '合成|composite', 'GPU|transform|opacity'], '现代浏览器会把页面分层并在合成线程合成；transform/opacity 动画通常可避开重排重绘。', '哪些动画更不容易卡？', 2, 2),
      kp('reflow-repaint', '重排、重绘与优化', ['重排|回流|reflow', '重绘|repaint', '批量|读写分离|DocumentFragment'], '改几何属性触发重排，改颜色等触发重绘；应批量修改 DOM、读写分离以减少布局抖动。', '怎么减少布局抖动？', 2, 2)
    ],
    skeleton: ['解析：DOM + CSSOM', '渲染树 → 布局 → 绘制', '分层与合成', '重排/重绘及优化手段']
  },
  {
    id: 'browser-events',
    domain: 'browser',
    type: 'technical',
    difficulty: '入门',
    prompt: '事件捕获、冒泡是什么？事件委托为什么有效？',
    keyPoints: [
      kp('event-flow', '捕获 → 目标 → 冒泡', ['捕获|capture', '目标|target', '冒泡|bubble'], '事件流分为捕获、目标、冒泡三个阶段；addEventListener 第三个参数可指定在捕获或冒泡阶段监听。', '事件传播要经过哪几个阶段？', 2, 3),
      kp('event-delegation', '利用冒泡在父节点统一监听', ['事件委托|委托|delegation', '父节点|父元素|容器', 'event.target|target|e.target'], '事件委托把监听器挂在父节点，利用冒泡统一处理子元素事件，减少监听器数量并支持动态节点。', '动态新增的节点怎么也能响应？', 3, 3),
      kp('event-control', '阻止传播与默认行为', ['stopPropagation|阻止冒泡|stopImmediatePropagation', 'preventDefault|默认行为', 'passive'], 'stopPropagation 阻止继续传播，preventDefault 阻止默认行为；滚动监听可用 passive 提升性能。', '阻止冒泡和默认行为是一回事吗？', 2, 2),
      kp('event-boundary', '委托的边界与失效场景', ['不冒泡|focus|blur|mouseenter', 'target|closest|匹配'], 'focus/blur 等事件不冒泡，需要用 focusin/focusout 或在捕获阶段监听；委托时要用 closest 精确匹配。', '哪些事件不适合直接委托？', 2, 1)
    ],
    skeleton: ['先讲三阶段事件流', '解释委托的机制与收益', '区分阻止传播/默认行为', '补充不冒泡等边界']
  },
  {
    id: 'browser-security',
    domain: 'browser',
    type: 'technical',
    difficulty: '进阶',
    prompt: '说说 XSS 和 CSRF 的区别与防御方式，Cookie、localStorage、sessionStorage 又该怎么选？',
    keyPoints: [
      kp('xss', 'XSS：注入脚本执行', ['XSS|跨站脚本', '注入|脚本', '转义|过滤|CSP|HttpOnly'], 'XSS 是把恶意脚本注入页面执行；防御靠输入校验、输出转义、CSP，敏感 Cookie 加 HttpOnly。', 'XSS 最核心的防线是什么？', 2, 3),
      kp('csrf', 'CSRF：借用已登录凭证发请求', ['CSRF|跨站请求伪造', '凭证|Cookie|已登录', 'SameSite|CSRF Token|Referer|Origin'], 'CSRF 利用浏览器自动携带登录凭证发起跨站请求；防御用 SameSite Cookie、CSRF Token、Origin/Referer 校验。', 'CSRF 要偷到 Cookie 吗？', 2, 3),
      kp('storage-choice', '存储方式与生命周期', ['localStorage', 'sessionStorage', 'Cookie', '持久|会话|过期|大小'], 'Cookie 会随请求发送且可设过期/HttpOnly；localStorage 持久但易被 XSS 读取；sessionStorage 仅当前标签页会话有效。', '登录态为什么不建议放 localStorage？', 3, 2),
      kp('cookie-flags', 'Cookie 安全属性', ['HttpOnly', 'Secure', 'SameSite'], '敏感 Cookie 应使用 HttpOnly、Secure、SameSite 降低 XSS 窃取与 CSRF 风险。', 'SameSite 解决了哪类问题？', 2, 2)
    ],
    skeleton: ['先区分攻击目标与入口', 'XSS 的注入与防御', 'CSRF 的凭证借用与防御', '对比三种存储与 Cookie 属性']
  },

  // ── 3. HTML & CSS ──────────────────────────────────────────────
  {
    id: 'css-box-bfc',
    domain: 'html-css',
    type: 'technical',
    difficulty: '进阶',
    prompt: '说说盒模型和 BFC：BFC 是什么，它能解决哪些问题？',
    keyPoints: [
      kp('box-model', '四层盒模型与 box-sizing', ['content|内容', 'padding|内边距', 'border|边框', 'margin|外边距', 'box-sizing|border-box|content-box'], '标准盒模型宽高只含 content，border-box 则包含 padding 与 border；理解它与 margin 折叠是布局基础。', 'border-box 改了宽度的哪部分？', 3, 3),
      kp('bfc-definition', 'BFC 是独立渲染区域', ['BFC|块级格式化上下文', '独立', '布局|计算|不影响'], 'BFC 是一块独立的块级渲染区域，内部布局不影响外部，外部也不会影响内部。', '用一句话说 BFC 是什么？', 2, 3),
      kp('bfc-trigger', '常用触发方式', ['overflow|hidden|auto', 'display:\\s*flow-root|flow-root', 'float|position:\\s*(absolute|fixed)|flex|grid|inline-block'], '常用触发方式有 display: flow-root、overflow 非 visible、float、绝对定位、flex/grid 子项等。', '现在最推荐怎么触发 BFC？', 2, 2),
      kp('bfc-use', '清除浮动 / 阻止 margin 折叠 / 防文字环绕', ['清除浮动|包含浮动|高度塌陷', 'margin|外边距|折叠', '环绕|自适应|两栏'], 'BFC 可包含浮动子元素、阻止相邻 margin 折叠，并隔离浮动与文字环绕。', 'BFC 怎么解决外边距折叠？', 2, 2)
    ],
    skeleton: ['盒模型：content/padding/border/margin', 'BFC 定义：独立布局区域', '给 3 种触发方式', '对应 3 个典型用途']
  },
  {
    id: 'css-layout-responsive',
    domain: 'html-css',
    type: 'project',
    difficulty: '进阶',
    prompt: 'Flex、Grid 分别适合什么场景？你如何做一套响应式布局？',
    keyPoints: [
      kp('flex-scene', 'Flex 适合一维排列与对齐', ['Flex|弹性布局', '一维|一行|一列', '对齐|分配|剩余空间'], 'Flex 面向一维布局，擅长一行/一列内的对齐、分布与弹性伸缩。', '导航栏一排怎么排最稳？', 2, 2),
      kp('grid-scene', 'Grid 适合二维网格与整体区域', ['Grid|网格布局', '二维|行列', '区域|模板|gap'], 'Grid 面向二维，擅长同时控制行列、页面区域与复杂卡片栅格。', '后台首页大框架用什么更合适？', 2, 2),
      kp('responsive-strategy', '断点、流式与移动优先', ['媒体查询|media|断点', '移动优先|min-width', 'rem|vw|clamp|百分比|弹性'], '响应式通常采用移动优先、流式尺寸和少量断点；字号/间距可用 clamp、rem 和 CSS 变量统一管理。', '移动端优先怎么写断点？', 3, 3),
      kp('responsive-detail', '容器适配与可访问性', ['viewport|meta', 'container|容器查询', '图片|srcset|可访问|触控|44'], '还要处理 viewport、触控热区、图片 srcset，以及组件级的容器查询，避免只按屏幕宽度判断。', '卡片放进侧栏时怎么适配？', 2, 1)
    ],
    skeleton: ['先讲 Flex 的一维场景', '再讲 Grid 的二维场景', '给出移动优先与断点策略', '补图片、容器查询与可访问性']
  },
  {
    id: 'css-stacking',
    domain: 'html-css',
    type: 'technical',
    difficulty: '进阶',
    prompt: '为什么有时 z-index 设得很大还是盖不住？说说层叠上下文。',
    keyPoints: [
      kp('stacking-definition', '层叠上下文是三维层级环境', ['层叠上下文|stacking context', '层级', 'z-index|绘制顺序'], '层叠上下文决定元素在 Z 轴上的绘制顺序；子元素再高的 z-index 也出不了父级上下文。', 'z-index 为什么在父级里失效？', 2, 3),
      kp('stacking-trigger', '创建层叠上下文的常见条件', ['position.*z-index|定位.*z-index|z-index', 'opacity|transform|filter', 'isolation|will-change|contain|flex|grid'], 'position 非 static 且 z-index 非 auto、opacity<1、transform、filter、isolation 等都会创建新的层叠上下文。', 'transform 为什么会改变层级？', 2, 2),
      kp('stacking-order', '同级上下文按层叠顺序比较', ['层叠顺序|绘制顺序', '负 z-index|背景|块级|浮动|行内|正 z-index', '同级|父级'], '同一层叠上下文内按背景/边框、负 z-index、块级、浮动、行内、z-index 0、正 z-index 的顺序绘制。', '两个同层元素谁先被画？', 2, 3),
      kp('stacking-debug', '定位与工程化规避', ['isolation|隔离', 'Portal|传送门|顶层|modal', '调试|DevTools|Layers'], '复杂浮层可用 Portal 挂到 body 或使用 isolation 隔离，结合 DevTools Layers 排查层级问题。', '弹窗被遮挡时怎么定位？', 2, 1)
    ],
    skeleton: ['先解释层叠上下文', '列触发条件', '讲同层叠上下文的绘制顺序', '给出弹窗/调试方案']
  },

  // ── 4. 网络与协议 ──────────────────────────────────────────────
  {
    id: 'network-http-cache',
    domain: 'network',
    type: 'technical',
    difficulty: '进阶',
    prompt: '浏览器 HTTP 缓存是怎么工作的？强缓存和协商缓存有什么区别？',
    keyPoints: [
      kp('strong-cache', '强缓存直接使用本地副本', ['强缓存|Cache-Control|Expires', 'max-age', '200|from disk|不发请求|不请求'], '强缓存由 Cache-Control / Expires 控制，命中时直接使用本地副本，不向服务器发请求。', '强缓存命中还会发请求吗？', 2, 3),
      kp('negotiate-cache', '协商缓存用校验器确认', ['协商缓存|ETag|Last-Modified', 'If-None-Match|If-Modified-Since', '304'], '协商缓存通过 ETag/Last-Modified 与 If-None-Match/If-Modified-Since 校验，未变化返回 304 且不传正文。', '304 响应带不带响应体？', 3, 3),
      kp('cache-strategy', 'HTML 与静态资源的不同策略', ['HTML.*no-cache|no-cache|no-store', 'hash|指纹|immutable|长期缓存', 'max-age'], 'HTML 通常 no-cache 或短缓存，带内容 hash 的静态资源可设 long max-age + immutable，实现“发布即更新”。', '为什么 HTML 不能长缓存？', 3, 3),
      kp('cache-revalidate', '失效与校验过程', ['过期|stale', '重新验证|revalidate|请求服务器', 'CDN|缓存层'], '缓存过期后浏览器带上校验头向源站/CDN 验证，过程要注意多级缓存与 CDN 刷新。', '过期后浏览器下一步做什么？', 2, 2)
    ],
    skeleton: ['先分强缓存与协商缓存', '强缓存：响应头 + 命中行为', '协商缓存：校验头 + 304', '落到 HTML/静态资源实战策略']
  },
  {
    id: 'network-http-versions',
    domain: 'network',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'HTTP/1.1、HTTP/2、HTTP/3 的主要差异是什么？',
    keyPoints: [
      kp('http11', '1.1 长连接与队头阻塞', ['长连接|keep-alive|持久连接', '管道化|队头阻塞|head-of-line', '文本|Header|重复'], 'HTTP/1.1 引入持久连接与管道化，但同一连接仍有队头阻塞，头部重复且是文本协议。', '1.1 同一连接能并行几个请求？', 2, 2),
      kp('http2', '2 二进制分帧与多路复用', ['二进制|分帧', '多路复用|multiplexing|Stream', 'HPACK|头部压缩', 'Server Push|服务端推送'], 'HTTP/2 用二进制分帧在一个 TCP 连接上多路复用，HPACK 压缩头部；但 TCP 层队头阻塞仍在。', '2 解决了 1.1 的哪些问题？', 3, 3),
      kp('http3', '3 基于 QUIC / UDP 消除 TCP 队头阻塞', ['QUIC', 'UDP', '0-RTT|0RTT|连接迁移|TLS'], 'HTTP/3 基于 QUIC 跑在 UDP 上，内置 TLS 1.3，流独立避免 TCP 层队头阻塞，并支持 0-RTT 与连接迁移。', '为什么 3 要换到 UDP？', 3, 3),
      kp('choice-scene', '协议选择与部署约束', ['CDN|兼容|网络环境', '丢包|弱网|移动', 'UDP|防火墙|性能'], '实际选择受 CDN 支持、弱网丢包与网络设备对 UDP 的限制影响，并非版本越高越无脑。', '什么时候 3 的收益最明显？', 2, 1)
    ],
    skeleton: ['1.1：长连接 + 队头阻塞', '2：二进制分帧 + 多路复用 + HPACK', '3：QUIC/UDP + 独立流 + 0-RTT', '补部署与弱网场景判断']
  },
  {
    id: 'network-cors',
    domain: 'network',
    type: 'technical',
    difficulty: '进阶',
    prompt: '什么是同源策略和 CORS？哪些请求会触发预检？',
    keyPoints: [
      kp('same-origin', '同源：协议 + 域名 + 端口', ['同源策略', '协议', '域名|host|hostname', '端口|port'], '同源要求协议、域名、端口完全一致；同源策略限制脚本读取跨源响应，但不是阻止请求发出。', '请求发出去了为什么读不到？', 3, 3),
      kp('cors-mechanism', '服务端响应头决定是否放行', ['Access-Control-Allow-Origin', '响应头|CORS', '简单请求|实际请求'], 'CORS 是浏览器与服务端的放行协议，服务端通过 Access-Control-Allow-Origin 等响应头声明允许的来源与方法。', '前端能单方面解决 CORS 吗？', 2, 3),
      kp('preflight', '非简单请求先发 OPTIONS 预检', ['OPTIONS|预检|preflight', 'Content-Type.*application/json|自定义请求头|Authorization|PUT|DELETE', 'Access-Control-Allow-Methods|Allow-Headers'], '非简单请求（如 JSON、Authorization、PUT/DELETE）会先发 OPTIONS 预检，服务端返回允许的方法和头部。', '带 Authorization 会触发预检吗？', 3, 3),
      kp('cors-credentials', '携带凭证与通配符限制', ['credentials|withCredentials|Cookie', 'Allow-Credentials|精确来源|不能.*\\*|不能是.*星'], '携带 Cookie 时前端要设 credentials，服务端必须 Allow-Credentials: true 且 Allow-Origin 不能是 *。', '带 Cookie 时 Origin 能写星号吗？', 2, 2)
    ],
    skeleton: ['同源的定义与限制', 'CORS 是服务端放行机制', '简单请求 vs 预检', '带凭证时的特殊规则']
  },
  {
    id: 'network-realtime',
    domain: 'network',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'WebSocket 和 SSE 有什么区别？实时消息场景怎么选？',
    keyPoints: [
      kp('ws-bidirectional', 'WebSocket 全双工长连接', ['WebSocket', '全双工|双向', 'Upgrade|握手|101|ws://|wss://'], 'WebSocket 通过 HTTP Upgrade 握手建立全双工长连接，双方都能主动推送消息。', 'WebSocket 握手靠什么完成？', 2, 3),
      kp('sse-oneway', 'SSE 服务器单向推送', ['SSE|EventSource|Server-Sent Events', '单向|服务端推送', 'HTTP|text/event-stream'], 'SSE 基于普通 HTTP，服务端以 text/event-stream 持续单向推送，浏览器原生支持自动重连。', '只需要服务端推送还要 WebSocket 吗？', 2, 3),
      kp('realtime-ops', '重连、心跳与状态补偿', ['重连|reconnect|Last-Event-ID', '心跳|ping|pong', '消息序号|幂等|补偿|轮询'], '长连接都要考虑重连、心跳、消息序号与幂等补偿，断线后通过游标补拉避免丢消息。', '断线期间的消息怎么补回来？', 3, 3),
      kp('realtime-choice', '按方向、频率与基础设施选型', ['聊天|协同|双向|高频', '通知|行情|日志|大屏|单向', '代理|网关|WebSocket|兼容'], '需要双向高频交互选 WebSocket；只做通知/流式输出且希望实现简单可选 SSE；还要评估网关与长连接运维。', '普通消息通知你会选哪个？', 2, 2)
    ],
    skeleton: ['先比较通信方向与底层', 'WebSocket：Upgrade + 全双工', 'SSE：HTTP 流 + 自动重连', '补心跳、重连、补偿与选型']
  },

  // ── 5. 框架原理 ────────────────────────────────────────────────
  {
    id: 'framework-react-render',
    domain: 'framework',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'React 是如何渲染和更新页面的？key 在列表 diff 中起什么作用？',
    keyPoints: [
      kp('react-element-fiber', 'JSX 到元素再到 Fiber', ['JSX', 'React Element|虚拟 DOM|VNode', 'Fiber|工作单元|协调'], 'JSX 编译成 React Element 描述，渲染时 React 构建/更新 Fiber 树，用协调过程计算变化。', 'JSX 最后变成了什么？', 2, 3),
      kp('react-reconcile', '同级比较与最小更新', ['协调|reconcile|diff', '同层|同级|类型', '复用|更新|卸载'], 'React 协调主要同层比较：类型相同则复用并更新，类型不同则卸载重建，从而把 diff 复杂度控制在可接受范围。', '跨层级移动节点会怎样？', 2, 3),
      kp('react-key', 'key 标识列表项身份', ['key', '稳定|唯一|身份', 'index|复用|错位|状态'], 'key 帮 React 识别节点身份，稳定唯一 key 能正确复用；用 index 在插入/排序时容易造成状态错位和多余更新。', '为什么列表 key 不建议用 index？', 2, 3),
      kp('react-batch', '批处理、提交与并发', ['批处理|batch|自动批处理', '提交|commit|渲染', '并发|concurrent|优先级|可中断'], 'React 会把多次状态更新批处理并分渲染/提交阶段，并发模式还可中断低优先级渲染以保持交互流畅。', '多次 setState 为什么只渲染一次？', 3, 2)
    ],
    skeleton: ['JSX → Element → Fiber', '协调如何比较和复用', 'key 的作用与 index 风险', '补批处理与提交阶段']
  },
  {
    id: 'framework-react-hooks',
    domain: 'framework',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'React Hooks 的使用规则背后是什么？useEffect 的依赖和闭包陷阱怎么处理？',
    keyPoints: [
      kp('hooks-rules', 'Hooks 依赖调用顺序稳定', ['调用顺序|顺序|链表', '不能在条件|不能.*循环|顶层|每次渲染'], 'Hooks 在 Fiber 上按调用顺序存成链表，所以必须在组件顶层固定调用，不能放进条件或循环。', '为什么 Hook 不能写在 if 里？', 2, 3),
      kp('effect-deps', '依赖数组决定 effect 是否重跑', ['依赖|deps', '变化|浅比较|Object.is', 'cleanup|清理函数|卸载'], 'useEffect 在依赖浅比较变化后重跑，并在下一次执行前调用清理函数；卸载时也会清理。', '依赖数组为空表示什么？', 2, 3),
      kp('stale-closure', '闭包捕获当次渲染的值', ['闭包|stale|旧值|过期', '依赖|ref|useRef', '函数式更新|setState.*prev|setState.*函数'], '每个渲染有自己的闭包；异步回调可能读到旧 state，可通过完整依赖、useRef 或函数式 setState 解决。', '定时器里为什么读到旧 state？', 3, 3),
      kp('custom-hook', '抽离逻辑而非 UI', ['自定义 Hook|use[A-Z]|自定义', '复用|逻辑', '状态|副作用'], '自定义 Hook 用 use 开头，用来复用有状态逻辑，但不会共享状态实例，每次调用都是独立的。', '两个组件会共享 Hook 状态吗？', 2, 2)
    ],
    skeleton: ['先讲 Hooks 的存储模型', '依赖数组与清理', '闭包陷阱与解决方式', '自定义 Hook 的边界']
  },
  {
    id: 'framework-vue-reactivity',
    domain: 'framework',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'Vue 的响应式原理是什么？它和 React 的更新思路有什么不同？',
    keyPoints: [
      kp('vue-track-trigger', '依赖收集与派发更新', ['依赖收集|track|收集依赖', '触发|trigger|派发更新', '副作用|effect|Watcher'], 'Vue 在读取时 track 收集依赖，赋值时 trigger 通知相关副作用更新，实现细粒度响应。', 'Vue 怎么知道谁依赖了数据？', 2, 3),
      kp('vue-proxy', 'Vue 3 用 Proxy 拦截读写', ['Proxy', 'Reflect', 'Vue 2|defineProperty|数组|新增属性'], 'Vue 3 用 Proxy 拦截 get/set，支持新增属性、数组索引与 Map/Set；Vue 2 用 defineProperty 需要递归且有限制。', 'Vue 3 为什么改用 Proxy？', 2, 3),
      kp('vue-react-diff', '细粒度依赖 vs 组件调度', ['细粒度|精确更新|组件级', 'setState|调度|不可变|重新渲染', '虚拟 DOM|diff'], 'Vue 依赖粒度更细，变更通常精确到组件/副作用；React 强调不可变数据 + 组件级重新渲染与调度。', 'React 改一个字段为什么整组件重跑？', 2, 2),
      kp('vue-primitives', 'ref / reactive 与解构细节', ['ref', 'reactive', 'Proxy|响应式对象|解构|toRefs'], 'ref 用 .value 包装基本类型，reactive 用 Proxy 包装对象；直接解构 reactive 会丢响应性，应使用 toRefs 或保留属性访问。', '解构 reactive 为什么会失效？', 2, 2)
    ],
    skeleton: ['Vue：track / trigger', 'Proxy vs defineProperty', '与 React 更新粒度的差异', 'ref/reactive 的细节']
  },
  {
    id: 'framework-state-management',
    domain: 'framework',
    type: 'project',
    difficulty: '进阶',
    prompt: '前端项目如何做状态管理选型？什么时候需要全局状态，什么时候不需要？',
    keyPoints: [
      kp('state-classification', '先区分状态类型', ['本地状态|组件状态|UI 状态', '服务端状态|请求缓存|server state', '全局状态|共享状态|URL'], '先区分组件本地状态、服务端数据和跨页面共享状态；URL 可表达的状态放 URL，服务端数据交给请求缓存。', '什么状态不该塞进全局 store？', 3, 3),
      kp('global-when', '全局状态只放真正跨域共享的数据', ['登录用户|用户信息|权限', '主题|语言|布局', '跨页面|跨模块|共享'], '全局 store 适合用户、权限、主题、跨页面草稿等真正共享的状态；避免把表单和弹窗都全局化。', '弹窗开关需要放全局吗？', 2, 3),
      kp('solution-compare', 'Context / Redux / Zustand 等按复杂度选', ['Context', 'Redux|Zustand|Pinia|MobX', '复杂度|团队|调试|中间件'], 'Context 适合低频注入；Zustand/Pinia 轻量；Redux 适合强约束、复杂事件与时间旅行调试；按团队与复杂度选择。', '小项目用 Redux 会不会过重？', 3, 2),
      kp('derived-async', '派生状态与异步状态', ['派生|computed|selector|不要重复存', 'loading|error|请求状态', 'React Query|SWR|缓存'], '可由已有状态计算的值不要重复存；请求状态用 React Query/SWR 管理缓存、重试与失效更合适。', '列表筛选结果要单独存吗？', 2, 2)
    ],
    skeleton: ['先给状态分类', '定义全局状态边界', '对比常见方案与成本', '补派生状态/服务端状态']
  },

  // ── 6. 工程化 ──────────────────────────────────────────────────
  {
    id: 'engineering-vite-webpack',
    domain: 'engineering',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'Vite 为什么启动快？它和 Webpack 的构建思路有什么不同？',
    keyPoints: [
      kp('vite-dev', '开发态利用浏览器原生 ESM', ['原生 ESM|原生模块|ESM|esbuild', '按需|按请求|不打包|no-bundle|依赖预构建'], 'Vite 开发态不先全量打包，依赖用 esbuild 预构建，源码按浏览器请求以原生 ESM 提供，按需编译。', 'Vite 开发时会先打包整个项目吗？', 3, 3),
      kp('vite-hmr', '基于模块图的 HMR', ['HMR|热更新', '模块图|依赖图|失效边界', '按需|局部'], 'Vite 根据模块图确定失效边界，只让受影响的模块热更新，因此启动和热更都快。', '改一个文件为什么要整页刷新？', 2, 2),
      kp('vite-prod', '生产构建仍使用打包器', ['Rollup|生产构建|bundle', 'tree.?shaking|代码分割|压缩', '构建'], 'Vite 生产构建使用 Rollup（新版可用 Rolldown），做 tree-shaking、代码分割与压缩，并非始终不打包。', 'Vite 生产环境也不打包吗？', 3, 3),
      kp('webpack-model', 'Webpack 的 Chunk 与 Loader/Plugin', ['Webpack', 'Chunk|依赖图|打包', 'Loader|Plugin|babel|ts-loader'], 'Webpack 先构建完整依赖图并打包成 chunk，用 loader 转换资源、plugin 扩展构建流程，生态成熟但大项目冷启动较重。', 'Loader 和 Plugin 各管什么？', 3, 2)
    ],
    skeleton: ['先答 Vite 快的根因', '开发态：ESM + 预构建 + 模块图 HMR', '生产态仍然打包', '对比 Webpack 的依赖图与 Loader/Plugin']
  },
  {
    id: 'engineering-modules-packages',
    domain: 'engineering',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'ESM 和 CommonJS 有什么区别？package.json 里的 exports、main、module、type 各有什么作用？',
    keyPoints: [
      kp('esm-cjs', '静态与动态模块体系', ['ESM|ES Module', 'CommonJS|CJS|require', '静态|编译时|动态|运行时|异步'], 'ESM 是静态模块体系，导入导出在编译时可分析，支持 tree-shaking 与异步加载；CJS 基于 require 运行时同步加载。', '为什么 CJS 不容易 tree-shaking？', 3, 3),
      kp('pkg-fields', '入口字段与条件导出', ['main', 'module', 'exports|条件导出|import|require'], 'main 给 Node/旧工具，module 给打包器参考 ESM 入口，exports 是现代条件导出入口，优先级最高且会封装未暴露路径。', 'exports 和 main 冲突时听谁的？', 3, 3),
      kp('pkg-type', 'type 决定 .js 的解释方式', ['type.*module|type', 'mjs|cjs|\\.js', '作用域|package'], 'type: module 让包内 .js 按 ESM 解析；.mjs/.cjs 可显式指定格式；缺少 type 时 .js 默认按 CJS。', '加了 type: module 后老配置会怎样？', 2, 2),
      kp('lockfile', '锁文件与依赖一致性', ['lockfile|package-lock|pnpm-lock|yarn.lock', '版本|锁定|确定|一致', 'semver|\\^|~|peer'], '锁文件固定依赖解析结果，保证 CI 与团队一致；semver 的 ^/~ 控制升级范围，peerDependencies 表达宿主约束。', '为什么 CI 要用锁文件？', 3, 2)
    ],
    skeleton: ['ESM vs CJS 的加载与可分析性', '讲 main / module / exports', 'type 与文件后缀规则', '补锁文件与 semver']
  },
  {
    id: 'engineering-git-ci',
    domain: 'engineering',
    type: 'project',
    difficulty: '进阶',
    prompt: '你如何设计一个前端项目的 Git 协作和 CI/CD 流程？',
    keyPoints: [
      kp('git-flow', '分支策略与代码评审', ['main|master|主干', 'feature|分支|PR|MR|合并请求', 'review|评审|保护分支'], '以受保护主干 + 短生命周期功能分支协作，通过 PR/MR 评审与小步提交降低合并风险。', '为什么功能分支要短？', 3, 2),
      kp('ci-gates', 'CI 质量门禁', ['lint|eslint|typecheck|类型检查', 'test|测试|coverage', 'build|构建|preview'], 'CI 至少跑 lint、类型检查、单测与构建，并产出可访问的预览环境，卡住不合规代码。', '合并前最少要跑哪几步？', 3, 3),
      kp('cd-release', '部署、缓存与回滚', ['部署|发布|CD|灰度|蓝绿', '缓存|产物|版本', '回滚|rollback|监控'], 'CD 发布带版本与内容 hash 的产物，配合缓存策略、灰度或快速回滚，发布后接监控与告警。', '线上发布出错怎么最快回退？', 3, 2),
      kp('repo-quality', '提交规范与自动化', ['commit|提交规范|commitlint|husky', 'changelog|版本|semver', '流水线|自动化|模板'], '用 commitlint/Husky、changeset 或 semantic-release 自动生成版本与变更记录，PR 模板统一检查项。', '版本号怎么自动生成？', 2, 1)
    ],
    skeleton: ['主干 + 短分支 + PR 评审', 'CI 门禁：lint/type/test/build', '预览、部署、缓存与回滚', '提交规范与自动化']
  },

  // ── 7. 性能优化与监控 ──────────────────────────────────────────
  {
    id: 'performance-cwv',
    domain: 'performance',
    type: 'technical',
    difficulty: '进阶',
    prompt: 'Core Web Vitals 包含哪些指标？分别如何优化？',
    keyPoints: [
      kp('cwv-lcp', 'LCP 最大内容绘制', ['LCP|最大内容绘制', '2\\.5|2.5', '图片|首屏|压缩|CDN|预加载|服务端渲染'], 'LCP 衡量首屏最大内容出现时间，好的阈值 ≤2.5s；可优化首屏图片、关键 CSS、CDN、预加载与服务端渲染。', '首屏大图慢会影响哪个指标？', 3, 3),
      kp('cwv-inp', 'INP 交互到下一次绘制', ['INP|交互延迟|首次输入延迟|FID', '200|主线程|长任务|阻塞', '事件处理|拆分任务|Web Worker'], 'INP 衡量交互响应，好的阈值 ≤200ms；重点减少主线程长任务、拆分计算、避免大同步渲染。', '点击后半天没反应看哪个指标？', 3, 3),
      kp('cwv-cls', 'CLS 累积布局偏移', ['CLS|布局偏移', '0\\.1|0.1', '尺寸|宽高|占位|字体|动画'], 'CLS 衡量视觉稳定性，好的阈值 ≤0.1；要预留图片/广告尺寸、避免无尺寸插入与用 transform 做动画。', '图片加载完页面一跳看什么？', 3, 3),
      kp('field-lab', '真实用户与实验室数据结合', ['真实用户|field|RUM', '实验室|lab|Lighthouse|Performance', '分位数|P75|75'], 'Lighthouse 等实验室数据用于定位，RUM 真实用户 P75 用于验收；两者结合避免只优化实验室分数。', '线上验收看 Lighthouse 还是 RUM？', 3, 2)
    ],
    skeleton: ['LCP / INP / CLS 分别是什么', '各自阈值与核心优化手段', '真实用户数据 vs 实验室数据', '给一个优先级排序思路']
  },
  {
    id: 'performance-loading',
    domain: 'performance',
    type: 'project',
    difficulty: '进阶',
    prompt: '一个首屏很慢的 React 项目，你会按什么顺序做加载优化？',
    keyPoints: [
      kp('perf-measure', '先测量再优化', ['测量|度量|Lighthouse|Performance|profile', '瓶颈|定位|长任务|包体积|bundle', '指标|基线|P75'], '先用 Lighthouse/Performance/构建分析定位瓶颈，建立基线，避免凭感觉优化。', '你会先改代码还是先测量？', 2, 3),
      kp('code-split', '路由与组件级代码分割', ['路由.*懒加载|React.lazy|动态 import|code.?split|代码分割', '按需|首屏|chunk|骨架屏'], '路由和低频大组件用动态 import/React.lazy 拆包，首屏只加载关键 chunk，并配 Suspense 骨架。', '重型图表组件怎么不拖首屏？', 3, 3),
      kp('asset-opt', '图片、字体与静态资源优化', ['图片|WebP|AVIF|压缩|srcset', '字体|font-display|子集化', 'CDN|gzip|brotli|HTTP\\/2|HTTP2'], '图片按尺寸与格式优化并使用懒加载，字体子集化/font-display，静态资源上 CDN、Brotli 与长缓存。', '首屏图片怎么既清晰又不拖慢？', 3, 2),
      kp('runtime-opt', '运行时、缓存与预取', ['preload|prefetch|预加载', '缓存|CDN|Service Worker', '长任务|虚拟列表|debounce|memo'], '关键资源 preload、下一跳 prefetch；运行时减少长任务、虚拟列表、memo 与合理缓存，区分网络与计算瓶颈。', '接口不慢但页面还是卡怎么办？', 3, 2)
    ],
    skeleton: ['先测量并定基线', '网络/包体积：分割 + 资源优化', '渲染：长任务与虚拟列表', '缓存、预加载与上线监控']
  },
  {
    id: 'performance-monitoring',
    domain: 'performance',
    type: 'project',
    difficulty: '进阶',
    prompt: '线上前端错误和性能问题，你会怎么监控与定位？',
    keyPoints: [
      kp('error-capture', '全局错误与资源错误采集', ['window.onerror|error 事件|全局错误', 'unhandledrejection|Promise.*异常', '资源错误|捕获阶段|addEventListener'], '用 window error（捕获阶段可收资源错误）和 unhandledrejection 捕获脚本、Promise 与资源错误。', 'Promise 未捕获异常怎么收？', 3, 3),
      kp('framework-boundary', '框架错误边界与关键链路埋点', ['Error Boundary|错误边界|errorBoundary', '白屏|降级|兜底', '埋点|业务错误|接口错误'], 'React 用 Error Boundary 捕获渲染错误并降级，关键流程记录业务与接口失败，避免只盯 JS 报错。', '组件渲染崩了怎么避免白屏？', 2, 3),
      kp('monitor-context', '上报上下文与 Source Map', ['sourcemap|Source Map|堆栈|stack', '用户|版本|路由|环境|设备|用户行为', '采样|上报|脱敏'], '上报要带版本、路由、环境、设备和操作路径；Source Map 用于还原堆栈，同时注意采样、体积与隐私脱敏。', '混淆后的堆栈怎么还原？', 3, 3),
      kp('monitor-alert', '聚合、告警与闭环', ['聚合|去重|分组', '告警|阈值|趋势|突增', '复现|回归|修复|验证'], '监控平台按指纹聚合去重，设置错误率/影响用户数告警，并形成定位、修复、回归和效果验证的闭环。', '怎样避免告警风暴？', 3, 2)
    ],
    skeleton: ['采集：脚本 / Promise / 资源 / 框架错误', '上下文：版本、路由、设备和行为', '定位：Source Map 与聚合', '告警、降级与修复闭环']
  },

  // ── 8. 手写题 & 数据结构 ────────────────────────────────────────
  {
    id: 'coding-debounce-throttle',
    domain: 'coding',
    type: 'coding',
    difficulty: '进阶',
    prompt: '手写防抖和节流，并说说它们的区别与使用场景。',
    keyPoints: [
      kp('debounce-concept', '防抖：停止触发后再执行', ['防抖|debounce', '最后一次|停止|等待', 'clearTimeout|setTimeout'], '防抖在事件停止触发一段时间后才执行，重复触发会重置计时器，适合搜索输入、窗口 resize 结束后处理。', '搜索框应该用防抖还是节流？', 2, 3),
      kp('throttle-concept', '节流：固定周期内最多一次', ['节流|throttle', '固定|间隔|周期|频率', '首次|最后一次|时间戳|定时器'], '节流保证固定时间窗口内最多执行一次，适合滚动、拖拽、鼠标移动等高频连续事件。', '滚动监听为什么常用节流？', 2, 3),
      kp('closure-implementation', '闭包保存 timer 与 this/args', ['闭包|timer|定时器', 'this|apply|call', '参数|args|剩余参数'], '实现时用闭包保存 timer，执行时保留原 this 与参数；返回的函数通常还要支持 cancel/flush。', '怎么让返回函数还保留 this？', 3, 3),
      kp('leading-trailing', 'leading / trailing 边界', ['leading|立即执行|首次', 'trailing|最后一次|尾部', 'cancel|flush|取消'], '要明确 leading/trailing 语义，避免最后一次输入没触发或 stop 后无法取消，并考虑 cancel/flush。', '页面卸载时 timer 怎么清？', 2, 2)
    ],
    skeleton: ['先区分触发模式', '写闭包保存 timer', '保留 this 与参数', '补充 leading/trailing/cancel']
  },
  {
    id: 'coding-promise-all',
    domain: 'coding',
    type: 'coding',
    difficulty: '进阶',
    prompt: '手写 Promise.all，并说明它和 Promise.allSettled 的区别。',
    keyPoints: [
      kp('promise-all-order', '结果顺序与输入一致', ['顺序|result.*index|索引', '数组|结果', 'Promise.all'], '返回结果数组的顺序必须与输入顺序一致，不能按完成先后 push。', '先完成的 Promise 会排前面吗？', 2, 3),
      kp('promise-all-reject', '任一失败立即 reject', ['reject|失败|异常', '立即|短路|第一个', 'Promise.allSettled'], 'Promise.all 在任一输入 reject 时立即 reject；allSettled 则等待全部落定并返回状态与原因。', '一个请求失败其余结果还要吗？', 2, 3),
      kp('promise-all-implementation', 'new Promise + 计数器 + 空数组', ['new Promise', 'count|计数|length', 'resolve|resolveAll|空数组'], '手写时 new Promise 包装，处理空数组 resolve([])，用计数器记录完成数，用索引写入结果。', '空数组应该返回什么？', 3, 3),
      kp('promise-all-iterable', '支持可迭代对象与 thenable', ['iterable|可迭代|Array.from|Symbol.iterator', 'Promise.resolve|thenable|包装', '类数组'], '更完整的实现用 Array.from 支持可迭代对象，并用 Promise.resolve 包装每一项以兼容 thenable。', '传入 Set 或普通值怎么处理？', 2, 2)
    ],
    skeleton: ['先讲返回顺序与失败语义', 'new Promise + 计数 + 结果数组', '处理空数组', '用 Promise.resolve 包装每个输入']
  },
  {
    id: 'coding-deep-clone',
    domain: 'coding',
    type: 'coding',
    difficulty: '进阶',
    prompt: '手写深拷贝，需要考虑哪些边界？',
    keyPoints: [
      kp('clone-types', '区分基础类型与引用类型', ['typeof', 'Array|数组', 'Object|Date|RegExp|Map|Set'], '基础类型直接返回；数组、对象及 Date/RegExp/Map/Set 要分别创建并递归复制。', 'Date 和普通对象怎么区分？', 3, 3),
      kp('clone-circle', '循环引用用 WeakMap 处理', ['循环引用|环|circular', 'WeakMap|Map', '已拷贝|缓存|返回'], '用 WeakMap 记录原对象到新对象的映射，遇到循环引用直接返回缓存，避免栈溢出。', '对象引用自己时怎么处理？', 2, 3),
      kp('clone-property', '属性描述符与不可枚举边界', ['Object.keys|for.*in|Reflect.ownKeys', 'Symbol', '不可枚举|getOwnPropertyDescriptor|原型'], '用 Reflect.ownKeys 可覆盖 Symbol，Object.keys 只看可枚举自有属性；是否复制原型、描述符、函数要明确约定。', 'Symbol 属性会丢吗？', 3, 2),
      kp('clone-function', '函数、不可克隆值与 structuredClone', ['函数|function', 'structuredClone', '不可克隆|DataCloneError|递归|深拷贝'], '普通函数通常直接复用或抛错，现代浏览器可用 structuredClone 处理多数内置类型和循环引用，但不能克隆函数/DOM。', '为什么不用 JSON 一把梭？', 2, 2)
    ],
    skeleton: ['基础类型直接返回', '按类型创建容器', 'WeakMap 处理循环引用', '补 Symbol / 原型 / 函数与 structuredClone 边界']
  },
  {
    id: 'coding-lru',
    domain: 'coding',
    type: 'coding',
    difficulty: '进阶',
    prompt: '实现一个 LRU 缓存，要求 get 和 put 都是 O(1)。',
    keyPoints: [
      kp('lru-map-list', '哈希表 + 双向链表', ['哈希表|Map|字典', '双向链表|链表', 'O\\(1\\)|O\\(1\\)|常数'], 'LRU 用哈希表做 O(1) 定位，双向链表维护访问顺序，两个操作都可在常数时间完成。', '为什么单用数组不行？', 2, 3),
      kp('lru-get', 'get 命中后移动到最新端', ['get', '命中|不存在|返回', '移动|头部|最新|尾部'], 'get 命中后把节点移动到最新端并返回值；未命中返回 -1 或 undefined。', 'get 为什么也会改变顺序？', 2, 3),
      kp('lru-put', 'put 更新/插入并淘汰最旧项', ['put', '更新|覆盖|已存在', '淘汰|删除|最旧|尾部|capacity'], 'put 时若 key 存在则更新并移到最新端；达到容量后淘汰最久未使用节点，并同步删除哈希表项。', '插入新 key 超容量时先做什么？', 3, 3),
      kp('lru-js-map', 'JavaScript Map 的插入顺序简化实现', ['Map', '删除.*重插|delete.*set|插入顺序', 'O\\(1\\)|keys\\(\\)\\.next|第一个'], 'JS Map 保留插入顺序，get 命中时 delete 再 set 即可移到末尾，超出容量时删除 Map.keys().next().value。', '用 Map 怎么三行实现核心？', 2, 2)
    ],
    skeleton: ['选择数据结构并解释原因', '定义节点与两端', 'get / put 的步骤', '同步哈希表与淘汰策略']
  },

  // ── 9. 项目深挖 & 前端系统设计 ─────────────────────────────────
  {
    id: 'project-star-highlight',
    domain: 'project',
    type: 'project',
    difficulty: '进阶',
    prompt: '挑一个你最有成就感的项目，讲讲它的背景、你的贡献和结果。',
    keyPoints: [
      kp('project-context', '背景、目标与约束', ['背景|业务|场景', '目标|问题|痛点', '约束|时间|资源|规模'], '先用一两句话交代业务背景、要解决的问题和关键约束，让面试官快速进入上下文。', '这个项目为什么必须做？', 2, 3),
      kp('project-action', '个人动作与关键决策', ['我负责|我主导|我设计|我实现|我推动', '方案|决策|取舍|架构', '拆解|落地|协作'], '重点说“我”做了什么、做了哪些关键取舍，而不是只描述团队或项目功能。', '哪一部分是你亲自做的？', 2, 3),
      kp('project-result', '可量化结果与影响', ['\\d+[%％万千百倍]|提升|降低|缩短|增长', '指标|性能|转化|效率|稳定性', '上线|结果|影响'], '用前后对比数据说清结果，如加载时间降低、转化提升、故障减少；没有数据也要说明可验证的变化。', '结果怎么证明是你带来的？', 2, 3),
      kp('project-reflection', '复盘与可迁移经验', ['复盘|反思|如果重来|教训', '收获|经验|方法', '改进|迭代'], '最后补一条复盘：如果重来会改什么，以及这套方法如何迁移到新岗位。', '如果重来你会改哪一点？', 2, 2)
    ],
    skeleton: ['背景与目标', '关键约束', '我的动作与取舍', '量化结果', '复盘收获']
  },
  {
    id: 'project-tradeoff',
    domain: 'project',
    type: 'project',
    difficulty: '进阶',
    prompt: '讲一个你做过技术取舍的例子：有哪些方案，为什么最后选了它？',
    keyPoints: [
      kp('tradeoff-options', '至少比较两个可选方案', ['方案 A|方案一|方案1', '方案 B|方案二|方案2|对比|比较', '自研|开源|改造'], '不要只讲最终方案，要给出至少两个可行选项，说明各自代价。', '当时还有别的方案吗？', 2, 3),
      kp('tradeoff-constraints', '约束驱动决策', ['成本|工期|人力|时间', '团队|技术栈|维护|风险', '业务|规模|性能|需求'], '决策要回到业务目标、工期、团队能力和维护成本等约束，体现工程判断而非技术偏好。', '最大的约束是哪一个？', 3, 3),
      kp('tradeoff-result', '验证、回滚与结果', ['验证|压测|试点|灰度|指标', '回滚|兜底|降级', '结果|效果|收益'], '选择后用试点/指标验证，并提前设计兜底和回滚，最后回看结果是否达到预期。', '怎么证明这个取舍是对的？', 2, 3),
      kp('tradeoff-reflection', '边界与复盘', ['边界|不适用|牺牲', '复盘|教训|反思', '现在|重来|下一次'], '补充这个方案的代价和适用边界，说明现在会怎么做得更好。', '这个方案的代价是什么？', 2, 2)
    ],
    skeleton: ['问题与约束', '两个方案及代价', '决策依据', '验证、回滚与结果', '边界与复盘']
  },
  {
    id: 'project-component-library',
    domain: 'project',
    type: 'project',
    difficulty: '压力',
    prompt: '如果让你从零设计一个公司级组件库，你会怎么规划？',
    keyPoints: [
      kp('component-foundation', '设计令牌与主题体系', ['design token|设计令牌|CSS 变量|变量', '主题|暗色|品牌', '规范|一致性'], '先用设计令牌统一颜色、间距、字体与圆角，再映射主题，保证视觉一致与可切换。', '颜色规范怎么落到代码里？', 2, 3),
      kp('component-api', '组件 API 与可访问性', ['API|受控|非受控|props|插槽', '可访问|a11y|键盘|ARIA|焦点', '组合|扩展|插槽'], '组件 API 要稳定、可组合，支持受控/非受控，并把键盘、焦点、ARIA 等可访问性作为硬要求。', '弹窗组件的焦点怎么管？', 3, 3),
      kp('component-quality', '文档、测试与发布', ['文档|Storybook|示例', '测试|单测|视觉回归|交互测试', '版本|semver|变更日志|发布'], '用 Storybook 做文档和示例，补单测/交互/视觉回归，按 semver 发布变更日志。', '改了样式怎么防回归？', 3, 3),
      kp('component-adoption', '接入成本与治理', ['按需|tree.?shaking|包体积', '升级|迁移|破坏性变更|codemod', '治理|规范|反馈|维护'], '要控制包体积、支持按需加载，处理破坏性变更与迁移工具，并建立维护和反馈机制。', '老项目怎么低成本接入？', 3, 2)
    ],
    skeleton: ['目标与边界', '设计令牌和主题', 'API 与可访问性', '文档/测试/发布', '接入与治理']
  },
  {
    id: 'project-system-design',
    domain: 'project',
    type: 'project',
    difficulty: '压力',
    prompt: '设计一个面向运营的 B 端活动配置平台，你会怎么拆解前端系统？',
    keyPoints: [
      kp('b-end-requirements', '先澄清角色、流程与约束', ['角色|运营|权限', '流程|发布|审核|回滚', '规模|并发|数据量|约束'], '先问清角色权限、配置到发布的流程、数据规模与审计等约束，再谈页面。', '这个平台最关键的用户是谁？', 3, 3),
      kp('b-end-schema', 'schema 驱动与表单/表格抽象', ['schema|配置协议|JSON', '表单|动态表单', '表格|列表|筛选|分页'], '用 schema 描述字段、校验和联动，抽象动态表单与表格，避免每个活动复制一套页面。', '活动规则变化怎么不改代码？', 3, 3),
      kp('b-end-risk', '权限、审计与发布兜底', ['RBAC|权限|角色', '审计|日志|操作记录', '发布|审核|灰度|回滚|草稿'], '把 RBAC、操作审计、草稿/审核/版本回滚作为一等能力，避免运营误操作直接影响线上。', '运营误发布怎么恢复？', 3, 3),
      kp('b-end-performance', '性能与可扩展性', ['虚拟列表|分页', '懒加载|按需', '插件|低代码|扩展|模块'], '大数据用分页/虚拟列表，模块按需加载，扩展点采用插件或配置协议，避免核心越来越臃肿。', '上万条配置怎么不卡？', 3, 2)
    ],
    skeleton: ['澄清角色/流程/约束', '信息架构与页面分层', 'schema 驱动与复用', '权限/审计/发布/回滚', '性能与扩展']
  },

  // ── 10. 软素质 / HR 面 ────────────────────────────────────────
  {
    id: 'soft-self-intro',
    domain: 'soft',
    type: 'behavioral',
    difficulty: '入门',
    prompt: '请做一个 90 秒左右的自我介绍。',
    keyPoints: [
      kp('intro-identity', '身份与经验概览', ['我是|姓名|目前', '\\d+年|经验|前端|工程师', '负责|主要|方向'], '先交代姓名/角色、年限和主攻方向，让面试官快速建立画像。', '用一句话介绍你的定位。', 3, 3),
      kp('intro-strength', '2-3 个匹配岗位的优势', ['优势|擅长|强项', '性能|工程化|架构|业务|协作', '匹配|岗位|团队'], '围绕目标岗位挑 2-3 个优势，不要把所有技能都念一遍。', '哪两点最匹配这个岗位？', 2, 3),
      kp('intro-evidence', '用案例或数据支撑', ['项目|案例|负责|主导', '\\d+[%％万倍]|提升|降低|从.*到', '结果|上线|交付'], '每个优势后面带一句证据：做过什么、结果如何。', '哪个项目最能证明这一点？', 2, 3),
      kp('intro-close', '结尾落到岗位匹配', ['希望|期待|加入|匹配', '贡献|价值|一起', '岗位|团队|机会'], '结尾说明为什么是这个岗位，并留一个自然的话头给面试官追问。', '为什么想加入这个团队？', 2, 2)
    ],
    skeleton: ['一句话身份定位', '2 个核心优势', '每个优势配一条证据', '落到岗位匹配与结尾']
  },
  {
    id: 'soft-leave-career',
    domain: 'soft',
    type: 'behavioral',
    difficulty: '进阶',
    prompt: '你为什么看新机会？未来 1–3 年的职业规划是什么？',
    keyPoints: [
      kp('leave-fact', '客观陈述现在与期待', ['发展|成长|业务|技术', '匹配|瓶颈|阶段', '看机会|新机会|调整'], '讲客观的发展诉求与匹配问题，不抱怨前公司或领导。', '为什么是现在看机会？', 2, 3),
      kp('leave-target', '目标岗位与能力方向', ['前端|技术|架构|工程化', '目标|方向|深耕', '岗位|团队|业务'], '说明你希望深耕的方向和目标团队类型，让面试官知道你是有选择而非逃离。', '你想找什么样的团队？', 2, 3),
      kp('plan-1y', '1 年：快速产出与融入', ['一年|1 年|短期', '融入|交付|熟悉|上手', '目标|结果'], '1 年内快速理解业务并稳定交付，补齐团队上下文。', '第一年你希望完成什么？', 2, 2),
      kp('plan-3y', '3 年：能力深化与影响范围', ['三年|3 年|长期', '架构|专项|负责人|影响', '沉淀|体系建设|带人'], '3 年内在关键方向形成体系化能力，扩大技术或业务影响范围。', '三年后你想成为什么样的人？', 2, 2)
    ],
    skeleton: ['客观的离开原因', '为什么这个岗位', '1 年目标：融入 + 交付', '3 年目标：深化 + 影响']
  },
  {
    id: 'soft-conflict',
    domain: 'soft',
    type: 'behavioral',
    difficulty: '进阶',
    prompt: '讲一次你和同事意见不一致的经历，你是怎么处理的？',
    keyPoints: [
      kp('conflict-context', '事实与共同目标', ['背景|项目|需求', '分歧|不一致|冲突', '目标|影响|用户'], '先还原事实和共同目标，避免把同事描述成反派。', '当时真正的分歧是什么？', 3, 3),
      kp('conflict-action', '先倾听并用事实对齐', ['倾听|了解|询问|对方的考虑', '事实|数据|方案对比|验证', '对齐|拆解|讨论'], '先理解对方诉求，再用数据、原型或小范围验证对齐，而不是用职位压人。', '你怎么让对方愿意继续聊？', 3, 3),
      kp('conflict-solution', '可执行的共同方案', ['方案|折中|取舍|分阶段', '试验|原型|灰度', '达成一致|共识|推进'], '把争论转成可验证的选项，明确取舍、负责人和下一步。', '最后怎么达成一致的？', 2, 3),
      kp('conflict-result', '结果与关系复盘', ['结果|上线|效果|按时', '关系|合作|信任', '反思|复盘|下次|改进'], '说明结果、合作关系是否受损，以及你下次会怎样更早对齐。', '这段经历教会你什么？', 2, 2)
    ],
    skeleton: ['背景与共同目标', '分歧是什么', '倾听 + 事实/验证', '共同方案与结果', '复盘']
  },
  {
    id: 'soft-reverse-questions',
    domain: 'soft',
    type: 'behavioral',
    difficulty: '进阶',
    prompt: '面试最后，你有什么想问我的？',
    keyPoints: [
      kp('reverse-role', '岗位目标与成功标准', ['成功|期望|目标', '入职.*半年|90 天|前三个月|阶段', '职责|范围|重点'], '优先问岗位期待和成功标准，显示你在关心如何创造价值。', '这个岗位半年内最重要的事？', 2, 3),
      kp('reverse-team', '团队协作与决策方式', ['团队|协作|分工', '决策|沟通|评审|节奏', '挑战|瓶颈|现状'], '了解团队协作、技术决策与当前瓶颈，判断匹配度和真实工作方式。', '团队现在最大的挑战是什么？', 2, 2),
      kp('reverse-growth', '技术方向与成长反馈', ['技术|架构|技术栈|路线', '成长|反馈|mentor|培养|评审', '迭代|规划'], '询问技术路线、反馈机制和成长路径，体现长期主义。', '团队怎么给工程师反馈？', 2, 2),
      kp('reverse-question-quality', '问题有选择且聚焦', ['业务|产品|用户', '面试官|您|视角', '2-3|两个|三个|最关心'], '挑 2-3 个最关心的问题，基于面试官角色发问，不把薪资福利放在第一问。', '你会先问哪个问题？', 2, 2)
    ],
    skeleton: ['先问岗位成功标准', '再问团队挑战与协作', '最后问技术方向/反馈', '控制在 2-3 个并说明理由']
  }
]


export const QUESTION_MAP = Object.fromEntries(QUESTION_BANK.map((q) => [q.id, q])) as Record<
  string,
  InterviewQuestion
>

export const getQuestionById = (id: string): InterviewQuestion | undefined => QUESTION_MAP[id]

export function getQuestionsByDomains(domains: string[]): InterviewQuestion[] {
  if (!domains.length) return QUESTION_BANK
  return QUESTION_BANK.filter((question) => domains.includes(question.domain))
}
