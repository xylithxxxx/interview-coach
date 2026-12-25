import { useRef, useState } from 'react'
import {
  ChevronDown,
  Database,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wifi
} from 'lucide-react'
import { Modal } from '../components/Modal'
import { TRACK_META } from '../data/domains'
import { QUESTION_BANK } from '../data/questionBank'
import { useAppStore } from '../store/appStore'
import type { AIConfig } from '../types'
import { cx, downloadText } from '../lib/format'

export function SettingsPage() {
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const exportBackupText = useAppStore((state) => state.exportBackupText)
  const importBackup = useAppStore((state) => state.importBackup)
  const clearAllData = useAppStore((state) => state.clearAllData)
  const syncState = useAppStore((state) => state.syncState)
  const syncError = useAppStore((state) => state.syncError)
  const syncNow = useAppStore((state) => state.syncNow)
  const showToast = useAppStore((state) => state.showToast)

  const [aiForm, setAiForm] = useState<AIConfig>(settings.ai)
  const [showKey, setShowKey] = useState(false)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  function patchSettings(patch: Partial<typeof settings>) {
    const next = { ...settings, ...patch }
    updateSettings(next)
  }

  function saveAIConfig() {
    const cleaned: AIConfig = {
      ...aiForm,
      baseUrl: aiForm.baseUrl.trim(),
      model: aiForm.model.trim(),
      apiKey: aiForm.apiKey.trim()
    }
    if (cleaned.provider === 'openai-compatible') {
      if (!/^https?:\/\//i.test(cleaned.baseUrl)) {
        showToast('接口地址需要以 http:// 或 https:// 开头。', 'warning')
        return
      }
      if (!cleaned.model) {
        showToast('请填写模型名称。', 'warning')
        return
      }
    }
    updateSettings({ ...settings, ai: cleaned })
    setAiForm(cleaned)
    showToast(
      cleaned.provider === 'openai-compatible'
        ? '模型配置已保存。下一场交卷后会使用它生成点评。'
        : '已切换为本地规则引擎，离线也能使用。',
      'success'
    )
  }

  function handleExportBackup() {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    downloadText(
      `面试教练-备份-${stamp}.json`,
      exportBackupText(),
      'application/json;charset=utf-8'
    )
    showToast('全量备份已导出（不包含模型 API Key）。', 'success')
  }

  async function handleImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const count = await importBackup(text)
      showToast(`备份已合并，共读取 ${count} 场练习。`, 'success')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '导入失败。', 'error')
    }
  }

  async function handleClearAll() {
    await clearAllData()
    setClearModalOpen(false)
    showToast('所有练习记录和本机录音已清空。', 'success')
  }

  const syncLabel =
    syncState === 'syncing'
      ? '正在同步…'
      : syncState === 'synced'
        ? '已和本机同步服务对齐'
        : syncState === 'offline'
          ? '同步服务不可用，当前按本机模式运行'
          : '等待首次同步'

  return (
    <div className="page settings-page">
      <header className="page-header">
        <span className="eyebrow">把尺子调稳，把数据拿在自己手里</span>
        <h1>设置</h1>
        <p>
          评分标准固定不变；你可以在这里管理录音留存、模型接口、数据备份与同步。
        </p>
      </header>

      <div className="settings-layout">
        <div className="settings-main">
          <section className="card settings-section">
            <div className="settings-section__heading">
              <span className="settings-icon"><SlidersHorizontal size={19} /></span>
              <div>
                <h2>练习偏好</h2>
                <p>控制默认追问强度与是否保存录音。</p>
              </div>
            </div>

            <div className="setting-row">
              <div>
                <strong>默认每题追问上限</strong>
                <p>整场追问总预算仍不超过题数；选择后下一场默认生效。</p>
              </div>
              <div className="segmented">
                {[0, 1, 2].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={cx(settings.defaultFollowUpLimit === value && 'is-active')}
                    onClick={() => patchSettings({ defaultFollowUpLimit: value as 0 | 1 | 2 })}
                  >
                    {value === 0 ? '不追问' : `${value} 次`}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div>
                <strong>保留录音</strong>
                <p>开启后，语音作答的录音保存在本机 IndexedDB；关闭后只保留文字转写。</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.retainAudio}
                className={cx('switch', settings.retainAudio && 'is-on')}
                onClick={() => patchSettings({ retainAudio: !settings.retainAudio })}
              >
                <span />
              </button>
            </div>
          </section>

          <section className="card settings-section">
            <div className="settings-section__heading">
              <span className="settings-icon settings-icon--amber"><Sparkles size={19} /></span>
              <div>
                <h2>诊断引擎与模型接口</h2>
                <p>默认使用离线规则引擎；接入 OpenAI 兼容接口后可获得更细的内容诊断。</p>
              </div>
            </div>

            <div className="provider-toggle">
              <button
                type="button"
                className={cx(aiForm.provider === 'local' && 'is-active')}
                onClick={() => setAiForm({ ...aiForm, provider: 'local' })}
              >
                <span className="provider-toggle__icon"><HardDrive size={18} /></span>
                <span>
                  <strong>本地规则引擎</strong>
                  <small>离线可用 · 不发送回答 · 结构/表达稳定</small>
                </span>
              </button>
              <button
                type="button"
                className={cx(aiForm.provider === 'openai-compatible' && 'is-active')}
                onClick={() => setAiForm({ ...aiForm, provider: 'openai-compatible' })}
              >
                <span className="provider-toggle__icon"><Sparkles size={18} /></span>
                <span>
                  <strong>OpenAI 兼容接口</strong>
                  <small>更细内容诊断 · 需要本机 API 服务转发</small>
                </span>
              </button>
            </div>

            {aiForm.provider === 'openai-compatible' && (
              <div className="ai-form">
                <label>
                  <span>Base URL</span>
                  <input
                    type="url"
                    value={aiForm.baseUrl}
                    onChange={(event) => setAiForm({ ...aiForm, baseUrl: event.target.value })}
                    placeholder="https://api.openai.com/v1"
                  />
                  <small>会自动拼接 /chat/completions。</small>
                </label>
                <label>
                  <span>模型名称</span>
                  <input
                    type="text"
                    value={aiForm.model}
                    onChange={(event) => setAiForm({ ...aiForm, model: event.target.value })}
                    placeholder="gpt-4o-mini"
                  />
                </label>
                <label className="ai-form__key">
                  <span>API Key</span>
                  <div>
                    <KeyRound size={16} />
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={aiForm.apiKey}
                      onChange={(event) => setAiForm({ ...aiForm, apiKey: event.target.value })}
                      placeholder="sk-..."
                      autoComplete="off"
                    />
                    <button onClick={() => setShowKey((value) => !value)} type="button" aria-label={showKey ? '隐藏密钥' : '显示密钥'}>
                      {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <small>密钥只保存在当前浏览器，本地存储，不写入备份文件。</small>
                </label>
              </div>
            )}

            <div className="ai-privacy-note">
              <ShieldCheck size={16} />
              <p>
                选择模型接口后，回答转写会经由本机 Node 服务转发给你填写的模型提供方；不配置时，所有评分与点评都在浏览器本地完成。
              </p>
            </div>

            <div className="settings-actions">
              <button className="button button--primary" onClick={saveAIConfig} type="button">
                <Save size={16} />
                保存引擎配置
              </button>
            </div>
          </section>

          <section className="card settings-section">
            <div className="settings-section__heading">
              <span className="settings-icon settings-icon--blue"><Database size={19} /></span>
              <div>
                <h2>数据备份与迁移</h2>
                <p>把练习记录带着走，或从另一台设备合并回来。</p>
              </div>
            </div>

            <div className="data-actions">
              <button className="data-action" onClick={handleExportBackup} type="button">
                <Download size={20} />
                <span>
                  <strong>导出全量备份</strong>
                  <small>JSON 文件 · 含练习、报告与设置（不含 API Key）</small>
                </span>
              </button>
              <button className="data-action" onClick={() => fileInputRef.current?.click()} type="button">
                <Upload size={20} />
                <span>
                  <strong>导入并合并备份</strong>
                  <small>按更新时间和 ID 合并，不覆盖更新的记录</small>
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(event) => void handleImportFile(event)}
                hidden
              />
            </div>

            <div className="danger-zone">
              <div>
                <strong>清空全部练习</strong>
                <p>删除所有场次、报告和本机录音，并通知同步服务一并删除。</p>
              </div>
              <button className="button button--danger-ghost" onClick={() => setClearModalOpen(true)} type="button">
                <Trash2 size={16} />
                清空数据
              </button>
            </div>
          </section>

          <details className="card scoring-details">
            <summary>
              <div>
                <span className="settings-icon settings-icon--green"><SlidersHorizontal size={19} /></span>
                <span>
                  <strong>评分说明（折叠）</strong>
                  <small>只解释四条分轨看什么，不展示 0–5 档具体锚点。</small>
                </span>
              </div>
              <ChevronDown size={18} />
            </summary>
            <div className="scoring-details__body">
              {TRACK_META.map((track) => (
                <div key={track.key} className={`scoring-track scoring-track--${track.key}`}>
                  <span>{track.weight}%</span>
                  <div>
                    <strong>{track.name}</strong>
                    <p>{track.description}</p>
                  </div>
                </div>
              ))}
              <p className="scoring-note">
                评分标准 v1.0 长期冻结。每条评分先引原话证据，再定档；同一段回答重复评估，每轨分差应不超过 0.3 分。
              </p>
            </div>
          </details>
        </div>

        <aside className="settings-side">
          <section className="card sync-card">
            <div className="settings-section__heading">
              <span className="settings-icon"><Wifi size={19} /></span>
              <div>
                <h2>跨设备同步</h2>
                <p>{syncLabel}</p>
              </div>
            </div>
            <p className="sync-card__copy">
              网页和本地同步服务一起运行时，练习记录会先写本机，再后台同步到同一服务的其他设备。同步服务不可用时，本机仍可完整练习。
            </p>
            {syncError && <code className="sync-error">{syncError}</code>}
            <button className="button button--ghost" onClick={() => void syncNow()} type="button">
              <RefreshCw size={16} className={syncState === 'syncing' ? 'spin' : ''} />
              立即同步
            </button>
          </section>

          <section className="card about-card">
            <span className="eyebrow">当前版本</span>
            <h2>面试教练 <em>MVP</em></h2>
            <ul>
              <li><span>产品版本</span><b>v0.1.0</b></li>
              <li><span>评分标准</span><b>四轨 v1.0</b></li>
              <li><span>种子大纲</span><b>Web 前端 · {QUESTION_BANK.length} 题</b></li>
              <li><span>数据位置</span><b>本机优先</b></li>
              <li><span>离线能力</span><b>练习 / 点评 / 存档</b></li>
            </ul>
          </section>
        </aside>
      </div>

      <Modal
        open={clearModalOpen}
        title="清空全部练习数据？"
        description="所有场次、原话、评分、点评和本机录音都会删除，且无法恢复。其他设备同步后也会清空。"
        confirmLabel="确认清空全部数据"
        cancelLabel="取消"
        danger
        onConfirm={() => void handleClearAll()}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  )
}
