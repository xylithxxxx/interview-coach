import type { DomainId, DomainMeta } from '../types'

export const DOMAINS: DomainMeta[] = [
  { id: 'js-core', name: 'JS 核心机制', shortName: 'JS', description: '闭包、原型、this、事件循环与异步' },
  { id: 'browser', name: '浏览器原理', shortName: '浏览器', description: '渲染、事件、存储与安全' },
  { id: 'html-css', name: 'HTML & CSS', shortName: 'CSS', description: '盒模型、层叠、布局与响应式' },
  { id: 'network', name: '网络与协议', shortName: '网络', description: 'HTTP、缓存、CORS 与实时通信' },
  { id: 'framework', name: '框架原理', shortName: '框架', description: 'React、Vue、响应式与状态管理' },
  { id: 'engineering', name: '工程化', shortName: '工程化', description: '构建、模块化、包管理与 CI' },
  { id: 'performance', name: '性能与监控', shortName: '性能', description: '性能指标、加载优化与错误监控' },
  { id: 'coding', name: '手写题 & 数据结构', shortName: '手写', description: '防抖节流、Promise、深拷贝与 LRU' },
  { id: 'project', name: '项目 & 系统设计', shortName: '项目', description: '项目亮点、取舍与前端系统设计' },
  { id: 'soft', name: '软素质 / HR', shortName: 'HR', description: '自我介绍、规划、协作与反问' }
]

export const DOMAIN_MAP = Object.fromEntries(DOMAINS.map((domain) => [domain.id, domain])) as Record<
  DomainId,
  DomainMeta
>

export const TRACK_META = [
  { key: 'content', name: '内容 · 知识点', weight: 40, description: '该说清的要点是否讲到、讲对、讲透。' },
  { key: 'structure', name: '结构 · 逻辑', weight: 25, description: '是否结论先行、层次清楚、少重复。' },
  { key: 'clarity', name: '表达 · 清晰度', weight: 20, description: '句子是否完整易懂，口头禅和节奏是否影响理解。' },
  { key: 'impact', name: '亮点 · 说服力', weight: 15, description: '是否有例子、数字、个人贡献和复盘。' }
] as const

export const TYPE_LABEL: Record<string, string> = {
  technical: '原理题',
  coding: '手写题',
  project: '项目题',
  behavioral: '行为题'
}

export const STATUS_META = {
  correct: { label: '讲对了', icon: '✓', className: 'ok' },
  partial: { label: '没讲透', icon: '⚠', className: 'warn' },
  missing: { label: '没讲到', icon: '×', className: 'miss' },
  wrong: { label: '讲错了', icon: '!', className: 'bad' },
  follow_up: { label: '追问后补上', icon: '↳', className: 'follow' }
} as const
