import { useEffect, useState } from "react"
import { Settings as SettingsIcon, RefreshCw, Save, Check } from "lucide-react"
import { useStore } from "../../store/useStore"
import { api } from "../../lib/api"
import { Card, Button, ErrorBanner } from "../ui/Primitives"
import { EmptyState } from "../ui/EmptyState"
import { PageHeader } from "../ui/PageHeader"
import { Skeleton } from "../ui/Skeleton"
import { cx } from "../../lib/utils"

const TABS = [
  { id: "llm", label: "LLM" },
  { id: "workspace", label: "Workspace" },
  { id: "prompt", label: "System Prompt" },
  { id: "ollama", label: "Ollama" },
  { id: "general", label: "General" },
]

const EDITABLE = [
  "llm_provider",
  "llm_model",
  "ollama_url",
  "system_prompt",
  "workspace_dir",
  "max_steps_per_task",
]

export function Settings({ bootLoading }) {
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const availableModels = useStore((s) => s.availableModels)
  const setAvailableModels = useStore((s) => s.setAvailableModels)
  const theme = useStore((s) => s.theme)
  const toggleTheme = useStore((s) => s.toggleTheme)

  const [tab, setTab] = useState("llm")
  const [form, setForm] = useState({})
  const [error, setError] = useState(null)
  const [modelsError, setModelsError] = useState(null)
  const [loadingModels, setLoadingModels] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Initialise the form from the store whenever settings load/change.
  useEffect(() => {
    const next = {}
    for (const k of EDITABLE) next[k] = settings?.[k] ?? ""
    setForm(next)
  }, [settings])

  const loadModels = async () => {
    setModelsError(null)
    setLoadingModels(true)
    try {
      const res = await api.getModels()
      setAvailableModels(res?.models ?? [])
    } catch (err) {
      setModelsError(err.message)
    } finally {
      setLoadingModels(false)
    }
  }

  useEffect(() => {
    loadModels()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const update = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    setSaved(false)
  }

  const save = async () => {
    setError(null)
    setSaving(true)
    try {
      const payload = {}
      for (const k of EDITABLE) {
        let v = form[k]
        if (k === "max_steps_per_task") v = v === "" ? undefined : Number(v)
        if (v !== undefined && v !== "") payload[k] = v
      }
      const updated = await api.updateSettings(payload)
      setSettings(updated)
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const loading = bootLoading?.settings

  return (
    <div>
      <PageHeader
        icon={SettingsIcon}
        title="Settings"
        subtitle="Configure system preferences and workspace"
        actions={
          <Button variant="primary" icon={saved ? Check : Save} onClick={save} disabled={saving || loading}>
            {saving ? "Saving…" : saved ? "Saved" : "Save Changes"}
          </Button>
        }
      />

      {error ? <ErrorBanner message={error} className="mb-4" /> : null}

      <div className="mb-5 flex flex-wrap items-center gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cx(
              "-mb-px px-3 py-2 text-sm font-medium transition-colors",
              tab === t.id
                ? "border-b-2 border-accent text-text-primary"
                : "text-text-secondary hover:text-text-primary"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card className="p-5">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : tab === "llm" ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="Provider">
              <select
                value={form.llm_provider || ""}
                onChange={(e) => update("llm_provider", e.target.value)}
                className={inputCls}
              >
                {/* Render current value plus the known backend provider. */}
                {[form.llm_provider, "ollama"]
                  .filter((v, i, a) => v && a.indexOf(v) === i)
                  .map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
              </select>
            </Field>

            <Field
              label="Model"
              action={
                <button
                  type="button"
                  onClick={loadModels}
                  className="inline-flex items-center gap-1 text-xs text-accent hover:opacity-80"
                >
                  <RefreshCw className={cx("h-3 w-3", loadingModels && "animate-spin")} />
                  Refresh
                </button>
              }
            >
              <select
                value={form.llm_model || ""}
                onChange={(e) => update("llm_model", e.target.value)}
                className={inputCls}
                disabled={loadingModels}
              >
                {form.llm_model && !availableModels.includes(form.llm_model) ? (
                  <option value={form.llm_model}>{form.llm_model}</option>
                ) : null}
                {availableModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>

            <div className="sm:col-span-2">
              {modelsError ? (
                <ErrorBanner message={`Could not load models: ${modelsError}`} />
              ) : availableModels.length === 0 && !loadingModels ? (
                <EmptyState message="No models available." />
              ) : null}
            </div>
          </div>
        ) : tab === "workspace" ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="Workspace Directory">
              <input
                value={form.workspace_dir || ""}
                onChange={(e) => update("workspace_dir", e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Max Steps Per Task" hint="Maximum number of steps the agent can execute per task.">
              <input
                type="number"
                min={1}
                value={form.max_steps_per_task ?? ""}
                onChange={(e) => update("max_steps_per_task", e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
        ) : tab === "prompt" ? (
          <Field label="System Prompt">
            <textarea
              rows={12}
              value={form.system_prompt || ""}
              onChange={(e) => update("system_prompt", e.target.value)}
              className={cx(inputCls, "resize-y font-mono text-xs leading-relaxed")}
            />
          </Field>
        ) : tab === "ollama" ? (
          <Field label="Ollama URL" hint="Base URL of your local Ollama server.">
            <input
              value={form.ollama_url || ""}
              onChange={(e) => update("ollama_url", e.target.value)}
              className={inputCls}
              placeholder="http://localhost:11434"
            />
          </Field>
        ) : (
          <div className="space-y-4">
            <Field label="Appearance" hint="Choose between light and dark themes.">
              <div className="flex gap-2">
                <ThemeOption active={theme === "dark"} label="Dark" onClick={() => theme !== "dark" && toggleTheme()} />
                <ThemeOption active={theme === "light"} label="Light" onClick={() => theme !== "light" && toggleTheme()} />
              </div>
            </Field>
          </div>
        )}
      </Card>
    </div>
  )
}

const inputCls =
  "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"

function Field({ label, hint, action, children }) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-medium text-text-primary">{label}</span>
        {action}
      </div>
      {children}
      {hint ? <p className="mt-1.5 text-xs text-text-muted">{hint}</p> : null}
    </label>
  )
}

function ThemeOption({ active, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
        active
          ? "border-accent bg-accent/12 text-accent"
          : "border-line bg-elevated text-text-secondary hover:text-text-primary"
      )}
    >
      {label}
    </button>
  )
}
