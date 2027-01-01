'use client'

/**
 * ADR-0043 option A: v2 site-details editor. What you edit is what publishes.
 * The Puck block canvas stays a labelled sample and cannot publish.
 */
import { useQuery } from '@tanstack/react-query'
import { Card } from '../../components/legacy-website-ui/card'
import { BuildStatus, HistoryError, NoHistory, SiteStatus, usePublicationHistory } from '../sites/publication'
import { useScopedKey } from '../../lib/queries/keys'
import { formatDateTime } from '../../lib/format'
import type { SiteSummary } from '../../lib/api/sites'
import { Button, ButtonLink } from '../../components/legacy-website-ui/button'
import { FieldLabel } from '../../components/legacy-website-ui/field'
import { Input } from '../../components/legacy-website-ui/input'
import { NativeSelect } from '../../components/legacy-website-ui/native-select'
import { Checkbox } from '../../components/legacy-website-ui/checkbox'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../../components/legacy-website-ui/table'
import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense, type FormEvent, type ReactNode } from 'react'
import { DashboardPage } from '@tradiemate/ui'
import { meResponseSchema, siteSlugSchema } from '@tradiemate/contracts/panel'
import { parseSiteDocument, type SiteDocument } from '@tradiemate/site-schema'
import { renderSite } from '@tradiemate/site-sections'
import { ConfirmDialog } from '../../components/confirm'
import { ErrorState, LoadingState, PlanMissingState, SampleDataTag } from '../../components/states'
import { PanelApiError, request } from '../../lib/api'
import { brandFailsButtonContrast } from '../../lib/contrast'
import { useTemplates } from '../../lib/queries/website'
import {
  useCreateSite,
  usePublishSite,
  useRollbackSite,
  useSaveDraft,
  useSite,
  useSites,
  useSwitchTemplate,
} from '../../lib/queries/sites'
import { usePanelSession } from '../panel-session'

const SampleCanvas = lazy(() => import('./SampleCanvas').then(module => ({ default: module.SampleCanvas })))

const editorControl = 'min-h-11 w-full min-w-0 text-base! sm:text-sm!'

type FormState = {
  headline: string
  subline: string
  showCallButton: boolean
  brandColor: string
  buttonShape: 'square' | 'rounded' | 'pill'
  templateId: string
}

type SaveStatus = 'clean' | 'unsaved' | 'saving' | 'saved' | 'failed' | 'conflict'

function documentToForm(doc: SiteDocument): FormState {
  return {
    headline: doc.content.hero?.headline ?? '',
    subline: doc.content.hero?.subline ?? '',
    showCallButton: doc.content.hero?.showCallButton ?? true,
    brandColor: doc.themeOverrides.brandColor ?? '#1f6feb',
    buttonShape: doc.themeOverrides.buttonShape ?? 'rounded',
    templateId: doc.templateId,
  }
}

function applyForm(doc: SiteDocument, form: FormState): SiteDocument {
  return parseSiteDocument({
    ...doc,
    templateId: form.templateId,
    themeOverrides: {
      ...doc.themeOverrides,
      brandColor: form.brandColor,
      buttonShape: form.buttonShape,
    },
    content: {
      ...doc.content,
      hero: {
        headline: form.headline,
        ...(form.subline.trim() ? { subline: form.subline.trim() } : {}),
        showCallButton: form.showCallButton,
      },
    },
  })
}

/** Warn for Next.js navigation as well as closing or reloading the editor tab. */
function useDraftGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    function onLinkClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || link.hasAttribute('download')) return
      if (link.origin !== location.origin || link.pathname === location.pathname) return
      if (!window.confirm('Leave the editor and discard unsaved changes?')) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onLinkClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onLinkClick, true)
    }
  }, [dirty])
}

function SetupSite({ errors, stale }: { errors: ReactNode; stale: boolean }) {
  const templates = useTemplates()
  const createSite = useCreateSite()
  const [slug, setSlug] = useState('')
  const [chosen, setChosen] = useState('')
  const [invalid, setInvalid] = useState(false)
  const available = templates.data?.templates ?? []
  const selected = available.find(t => t.id === chosen)
    ?? available.find(t => t.id === 'clean' && t.tier === 'free')
    ?? available.find(t => t.tier === 'free')
  useDraftGuard(!createSite.isSuccess && !!(slug || chosen))

  function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = siteSlugSchema.safeParse(slug.trim())
    if (!parsed.success) {
      setInvalid(true)
      event.currentTarget.querySelector('input')?.focus()
      return
    }
    if (stale || !selected || templates.isError || createSite.isPending || createSite.isSuccess) return
    createSite.mutate({ slug: parsed.data, templateId: selected.id })
  }

  return (
    <DashboardPage title="Set up your website">
      {errors}
      <Card className="max-w-xl space-y-4 p-4! sm:p-6!">
        <p className="text-sm text-tm-muted">Choose an address and a starting template. Your site stays in draft until you publish it.</p>
        <form className="space-y-4" onSubmit={onCreate} noValidate>
          <div>
            <FieldLabel htmlFor="setup-slug">Website address</FieldLabel>
            <Input id="setup-slug" className={editorControl} autoCapitalize="none" spellCheck={false}
              value={slug} onChange={e => { setSlug(e.target.value.toLowerCase()); setInvalid(false) }}
              aria-invalid={invalid} aria-describedby="setup-slug-hint" required />
            <p id="setup-slug-hint" role={invalid ? 'alert' : undefined}
              className={`mt-1.5 text-[13px] ${invalid ? 'text-tm-danger-text' : 'text-tm-muted'}`}>
              Use 3 to 63 letters, numbers or hyphens. Start and end with a letter or number.
            </p>
          </div>
          {templates.isLoading ? <LoadingState label="Loading templates" rows={1} />
            : templates.error ? <ErrorState message="Couldn’t load templates." onRetry={() => void templates.refetch()} />
            : !available.length ? <p role="status">No templates available. Check back later to create your site.</p>
            : <div>
              <FieldLabel htmlFor="setup-template">Template</FieldLabel>
              <NativeSelect id="setup-template" className={editorControl} value={selected?.id ?? ''}
                onChange={e => setChosen(e.target.value)}>
                {!selected && <option value="" disabled>Choose a template</option>}
                {available.map(t => <option key={t.id} value={t.id}>{t.name}{t.owned ? '' : ' (purchase needed to publish)'}</option>)}
              </NativeSelect>
            </div>}
          {createSite.error && <ErrorState message={createSite.error.message} />}
          <Button type="submit" disabled={stale || !selected || templates.isError || createSite.isPending || createSite.isSuccess} className="min-h-12!">
            {createSite.isPending || createSite.isSuccess ? 'Creating…' : 'Create website'}
          </Button>
        </form>
      </Card>
    </DashboardPage>
  )
}

function readDraft(draft: unknown) {
  try { return parseSiteDocument(draft) } catch { return null }
}

export function Editor() {
  const { role } = usePanelSession()
  const me = useQuery({
    queryKey: useScopedKey('editor-plan'),
    queryFn: () => request('/v1/me', undefined, { schema: meResponseSchema }),
    retry: false,
  })
  const sites = useSites()
  const site = sites.data?.sites[0]
  const siteQuery = useSite(site?.id)
  const draft = useMemo(() => readDraft(siteQuery.data?.draft), [siteQuery.data?.draft])

  if (me.isLoading || sites.isLoading || (site && siteQuery.isLoading)) {
    return <DashboardPage title="Edit your site"><LoadingState label="Loading your website editor" rows={6} /></DashboardPage>
  }
  if (me.data && !me.data.plan.website) {
    return <DashboardPage title="Edit your site"><PlanMissingState plan="website" role={role} /></DashboardPage>
  }
  const errors = (
    <>
      {me.error && <ErrorState message="Couldn’t check your website plan." onRetry={() => void me.refetch()} />}
      {sites.error && <ErrorState message="Couldn’t load your sites." onRetry={() => void sites.refetch()} />}
      {site && (siteQuery.error || !draft) && (
        <ErrorState message="The draft could not be opened." onRetry={() => void siteQuery.refetch()} />
      )}
    </>
  )
  if (!me.data || !sites.data) {
    return <DashboardPage title="Edit your site">{errors}</DashboardPage>
  }
  if (!site) return <SetupSite errors={errors} stale={sites.isError || me.isError} />
  if (!draft || !siteQuery.data) return <DashboardPage title="Edit your site">{errors}</DashboardPage>
  // Only changing sites or an explicit reload may replace the working copy.
  return <SiteEditor key={site.id} site={site} initialDraft={draft} initialRevision={siteQuery.data.draftRevision}
    reload={siteQuery.refetch} errors={errors} />
}

function SiteEditor({ site, initialDraft, initialRevision, reload, errors }: {
  site: SiteSummary
  initialDraft: SiteDocument
  initialRevision: number
  reload: ReturnType<typeof useSite>['refetch']
  errors: ReactNode
}) {
  const { orgName, timezone } = usePanelSession()
  const siteId = site.id
  const templates = useTemplates()
  const { history: versions, latest: latestBuild, publishing } = usePublicationHistory(siteId)
  const saveDraft = useSaveDraft()
  const switchTemplate = useSwitchTemplate()
  const publish = usePublishSite()
  const rollback = useRollbackSite()

  const [revision, setRevision] = useState(initialRevision)
  const [baseDoc, setBaseDoc] = useState(initialDraft)
  const [form, setForm] = useState(() => documentToForm(initialDraft))
  const [status, setStatus] = useState<SaveStatus>('clean')
  const [conflictRevision, setConflictRevision] = useState<number | null>(null)
  const [publishOpen, setPublishOpen] = useState(false)
  const [reloadOpen, setReloadOpen] = useState(false)
  const [restoreId, setRestoreId] = useState<{ id: string; number: number } | null>(null)
  const [canvasOpen, setCanvasOpen] = useState(false)
  const [reloadFailed, setReloadFailed] = useState(false)
  const [changingTemplate, setChangingTemplate] = useState(false)
  const intentKey = useRef('')
  const restoreKey = useRef('')
  const saveQueued = useRef(false)
  const savingRef = useRef(false)
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const formRef = useRef(form)
  const revisionRef = useRef(revision)
  const baseRef = useRef(baseDoc)
  const statusRef = useRef(status)
  const runSaveRef = useRef<() => Promise<void>>(async () => {})
  const dirty = status !== 'clean' && status !== 'saved'
  useDraftGuard(dirty)

  useEffect(() => { formRef.current = form }, [form])
  useEffect(() => { revisionRef.current = revision }, [revision])
  useEffect(() => { baseRef.current = baseDoc }, [baseDoc])
  useEffect(() => { statusRef.current = status }, [status])

  const previewDoc = useMemo(() => {
    try { return applyForm(baseDoc, form) } catch { return baseDoc }
  }, [baseDoc, form])
  const contrastWarn = brandFailsButtonContrast(form.brandColor)
  const template = templates.data?.templates.find(t => t.id === form.templateId)
  const templateRequired = template?.owned === false ||
    (publish.error instanceof PanelApiError && publish.error.code === 'TEMPLATE_REQUIRED')

  const runSave = useCallback(async () => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    if (statusRef.current === 'conflict') return
    if (savingRef.current) {
      saveQueued.current = true
      return
    }
    const submitted = formRef.current
    let doc: SiteDocument
    try {
      doc = applyForm(baseRef.current, submitted)
    } catch {
      setStatus('failed')
      return
    }
    savingRef.current = true
    setStatus('saving')
    let conflicted = false
    try {
      const result = await saveDraft.mutateAsync({
        id: siteId, draft: doc, revision: revisionRef.current,
      })
      baseRef.current = doc
      revisionRef.current = result.draftRevision
      setBaseDoc(doc)
      setRevision(result.draftRevision)
      setStatus(formRef.current === submitted ? 'saved' : 'unsaved')
    } catch (err) {
      if (err instanceof PanelApiError && err.status === 409) {
        const details = err.details as { draftRevision?: number } | undefined
        setConflictRevision(typeof details?.draftRevision === 'number' ? details.draftRevision : null)
        setStatus('conflict')
        conflicted = true
        if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
        saveQueued.current = false
      } else {
        if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
        setStatus('failed')
        saveQueued.current = false
      }
    } finally {
      savingRef.current = false
      if (saveQueued.current && !conflicted) {
        saveQueued.current = false
        void runSaveRef.current()
      }
    }
  }, [saveDraft, siteId])

  useEffect(() => { runSaveRef.current = runSave }, [runSave])

  const markUnsaved = useCallback((patch: Partial<FormState>) => {
    setForm(current => ({ ...current, ...patch }))
    setStatus((s) => (s === 'conflict' ? s : 'unsaved'))
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    autosaveTimer.current = setTimeout(() => { void runSaveRef.current() }, 2000)
  }, [])

  useEffect(() => () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current) }, [])

  async function loadLatestDraft() {
    setReloadOpen(false)
    const result = await reload()
    // React Query retains the last successful data on an error. Never replace
    // unsaved text with that stale copy, even after the user chose to reload.
    const doc = result.isSuccess && readDraft(result.data.draft)
    if (!doc || !result.data) {
      setStatus('conflict')
      setReloadFailed(true)
      return
    }
    setBaseDoc(doc)
    setForm(documentToForm(doc))
    setRevision(result.data.draftRevision)
    setStatus('clean')
    setConflictRevision(null)
    setReloadFailed(false)
    switchTemplate.reset()
    publish.reset()
  }

  async function onTemplateChange(templateId: string) {
    if (dirty || changingTemplate) return
    // The server replaces the layout. Re-read that document instead of autosaving
    // the previous layout with the new template id.
    setChangingTemplate(true)
    setStatus('saving')
    try {
      await switchTemplate.mutateAsync({ id: siteId, templateId, revision: revisionRef.current })
      await loadLatestDraft()
    } catch (err) {
      if (err instanceof PanelApiError && err.status === 409) {
        const details = err.details as { draftRevision?: number } | undefined
        setConflictRevision(details?.draftRevision ?? null)
        setStatus('conflict')
      } else {
        setStatus('clean')
      }
    } finally {
      setChangingTemplate(false)
    }
  }

  function openPublish() {
    publish.reset()
    intentKey.current = crypto.randomUUID()
    setPublishOpen(true)
  }

  function openRestore(id: string, number: number) {
    rollback.reset()
    restoreKey.current = crypto.randomUUID()
    setRestoreId({ id, number })
  }

  const statusLabel = {
    clean: 'All changes saved',
    unsaved: 'Unsaved changes',
    saving: 'Saving…',
    saved: 'Saved',
    failed: 'Save failed',
    conflict: 'This draft was changed somewhere else',
  }[status]

  const radius = form.buttonShape === 'pill' ? '999px' : form.buttonShape === 'square' ? '4px' : '12px'

  return (
    <DashboardPage
      title="Edit your site"
      lead={<span className="flex flex-wrap items-center gap-2"><span className="wrap-anywhere">{site.slug}</span><SiteStatus status={site.status} /></span>}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span aria-live="polite" className="text-[13px] text-tm-muted">{statusLabel}</span>
          <Button type="button" variant="secondary" className="min-h-11!" disabled={status === 'saving' || status === 'conflict'} onClick={() => void runSave()}>
            Save
          </Button>
          <Button type="button" className="min-h-12!" disabled={dirty || templateRequired || publishing || publish.isPending} onClick={openPublish}>
            Publish
          </Button>
        </div>
      }
    >
      {errors}
      {status === 'conflict' ? (
        <div role="alert" className="mb-4 rounded-tm-os-card border border-tm-danger-text/40 bg-tm-danger-tint px-4 py-3 text-[13px]">
          <p className="m-0 font-medium">This draft was changed somewhere else{conflictRevision != null ? ` (revision ${conflictRevision})` : ''}.</p>
          <p className="mt-1 m-0">Your text is still here. Loading the latest draft will discard your local changes.</p>
          {reloadFailed && <p className="mt-1">Couldn’t reload your draft. Try again when you’re connected.</p>}
          <Button type="button" size="sm" variant="secondary" className="mt-3 min-h-11!" onClick={() => setReloadOpen(true)}>
            Load the latest draft
          </Button>
        </div>
      ) : null}

      {status === 'failed' ? (
        <ErrorState message="Couldn’t save. Your text is still here." onRetry={() => void runSave()} />
      ) : null}

      {templateRequired && (
        <p role="status" className="mb-4 text-sm text-tm-warn-text">
          This template needs a purchase before you can publish. You can keep editing or switch to a template you own.
        </p>
      )}
      {!versions.error && latestBuild?.status === 'failed' && (
        <p role="alert" className="mb-4 text-sm text-tm-danger-text">
          Version {latestBuild.number} could not be built. Check your draft before publishing again.
        </p>
      )}
      {!versions.error && publishing && <p role="status" className="mb-4 text-sm text-tm-muted">
        {latestBuild?.status === 'queued' ? 'Publication queued…' : 'Building your site…'}
      </p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form onSubmit={e => { e.preventDefault(); if (status === 'unsaved') void runSave() }}
          className="min-w-0 rounded-tm-os-card border border-tm-hairline bg-tm-surface p-4 sm:p-5">
          <fieldset disabled={changingTemplate} className="flex min-w-0 flex-col gap-3">
            <legend className="mb-3 text-base font-semibold">Site details</legend>

            <FieldLabel unstyled className="text-[13px] font-medium" htmlFor="hero-headline">
              Hero headline
            </FieldLabel>
            <p id="hero-headline-hint" className="-mt-2 text-[13px] text-tm-muted">Shown at the top of your home page.</p>
            <Input
              id="hero-headline"
              className={editorControl}
              value={form.headline}
              onChange={(e) => markUnsaved({ headline: e.target.value })}
              aria-describedby="hero-headline-hint"
              disabled={status === 'conflict'}
            />

            <FieldLabel unstyled className="text-[13px] font-medium" htmlFor="hero-subline">
              Subline
            </FieldLabel>
            <p id="hero-subline-hint" className="-mt-2 text-[13px] text-tm-muted">Optional sentence under the headline.</p>
            <Input
              id="hero-subline"
              className={editorControl}
              value={form.subline}
              onChange={(e) => markUnsaved({ subline: e.target.value })}
              aria-describedby="hero-subline-hint"
              disabled={status === 'conflict'}
            />

            <FieldLabel unstyled className="flex min-h-11 items-center gap-2 text-[13px] font-medium">
              <Checkbox
                checked={form.showCallButton}
                onCheckedChange={(value) => markUnsaved({ showCallButton: value === true })}
                disabled={status === 'conflict'}
              />
              Show call button
            </FieldLabel>

            <FieldLabel unstyled className="text-[13px] font-medium" htmlFor="brand-color">
              Brand colour
            </FieldLabel>
            <p id="brand-color-hint" className="-mt-2 text-[13px] text-tm-muted">Choose a colour that keeps white button text readable.</p>
            <Input unstyled
              id="brand-color"
              type="color"
              className="h-11 w-20 cursor-pointer rounded-lg border border-tm-hairline bg-tm-surface p-1"
              value={form.brandColor}
              onChange={(e) => markUnsaved({ brandColor: e.target.value })}
              aria-describedby="brand-color-hint brand-contrast-warn"
              disabled={status === 'conflict'}
            />
            {contrastWarn ? (
              <p id="brand-contrast-warn" className="text-[13px] text-tm-warn-text">
                This colour may be hard to read on white button text (needs 4.5:1 contrast).
              </p>
            ) : <span id="brand-contrast-warn" className="sr-only">Contrast looks ok.</span>}

            <fieldset className="border-0 p-0">
              <legend className="text-[13px] font-medium">Button shape</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {(['square', 'rounded', 'pill'] as const).map((shape) => (
                  <FieldLabel unstyled key={shape} className="flex min-h-11 items-center gap-2 rounded-lg border border-tm-hairline px-3 text-[13px] capitalize has-checked:border-tm-cta has-checked:bg-tm-cta-tint">
                    <Input unstyled
                      type="radio"
                      name="button-shape"
                      className="accent-tm-cta"
                      checked={form.buttonShape === shape}
                      onChange={() => markUnsaved({ buttonShape: shape })}
                      disabled={status === 'conflict'}
                    />
                    {shape}
                  </FieldLabel>
                ))}
              </div>
            </fieldset>

            <FieldLabel unstyled className="text-[13px] font-medium" htmlFor="template-id">Template</FieldLabel>
            <NativeSelect
              id="template-id"
              className={editorControl}
              value={form.templateId}
              onChange={(e) => void onTemplateChange(e.target.value)}
              disabled={dirty || templates.isLoading || templates.isError}
            >
              {!template && <option value={form.templateId}>{form.templateId}</option>}
              {(templates.data?.templates ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}{t.owned ? '' : ' (buy to publish)'}
                </option>
              ))}
            </NativeSelect>
            {templates.error && <ErrorState message="Couldn’t load templates." onRetry={() => void templates.refetch()} />}
            {switchTemplate.error && status !== 'conflict' && <ErrorState message="Couldn’t change the template. Check your connection and choose it again." />}
          </fieldset>
        </form>

        <section aria-label="Hero preview" className="min-w-0 rounded-tm-os-card border border-tm-hairline bg-tm-surface p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="m-0 text-[15px] font-semibold">Draft preview</h2>
          </div>
          <div
            className="overflow-hidden rounded-xl border border-tm-hairline"
            style={{
              // Match published hero chrome (business/sites inline styles).
              ['--brand' as string]: form.brandColor,
              ['--accent' as string]: form.brandColor,
            }}
          >
            <style>{`
              .tm-editor-preview .tm-hero { border-top: 4px solid var(--accent); padding: 48px 20px; text-align: center; }
              .tm-editor-preview .tm-hero__title { font-size: clamp(20px, 3vw, 28px) !important; margin: 0 0 12px; }
              .tm-editor-preview .tm-hero__subline { color: #605e58; margin: 0 0 20px; }
              .tm-editor-preview .tm-hero__call { display: inline-flex; min-height: 44px; align-items: center; padding: 12px 20px; border-radius: ${radius}; background: var(--brand); color: #fff; text-decoration: none; }
            `}</style>
            <div className="tm-editor-preview wrap-anywhere">
              {renderSite(previewDoc, {
                coreData: { name: orgName ?? undefined, phone: null },
                headingLevel: 2,
              })}
            </div>
          </div>
          <p className="mt-2 text-[13px] text-tm-muted">Your headline and colours update here as you edit. The call button needs a business phone number.</p>
        </section>
      </div>

      <section className="mt-6" aria-labelledby="versions-heading">
        <h2 id="versions-heading" className="text-[15px] font-semibold">Publication history</h2>
        {versions.isLoading ? <LoadingState label="Loading versions" rows={3} /> : null}
        {versions.error && <HistoryError onRetry={() => void versions.refetch()} />}
        {!versions.error && versions.data && versions.data.items.length === 0 ? (
          <NoHistory site={site} />
        ) : null}
        {!versions.error && versions.data && versions.data.items.length > 0 ? (
          <div className="mt-3 overflow-x-auto">
            <Table className="panel-table max-sm:block">
              <TableCaption className="sr-only">Published and queued versions</TableCaption>
              <TableHeader className="max-sm:sr-only">
                <TableRow>
                  <TableHead scope="col">Version</TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col">Queued</TableHead>
                  <TableHead scope="col">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="max-sm:block">
                {versions.data.items.map((v) => (
                  <TableRow key={v.id} className="max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-2 max-sm:border-b max-sm:border-tm-hairline max-sm:p-3 max-sm:[&>td]:border-none! max-sm:[&>td]:p-0!">
                    <TableCell><span className="sm:sr-only">Version </span>{v.number}</TableCell>
                    <TableCell><BuildStatus status={v.status} /></TableCell>
                    <TableCell className="max-sm:basis-full"><time dateTime={v.createdAt}>{formatDateTime(v.createdAt, timezone ?? undefined)}</time></TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="min-h-11!"
                        disabled={v.status !== 'succeeded' || rollback.isPending || publishing}
                        onClick={() => openRestore(v.id, v.number)}
                      >
                        {`Restore version ${v.number}`}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </section>

      <section className="mt-10" aria-labelledby="sample-canvas-heading">
        <h2 id="sample-canvas-heading" className="text-[15px] font-semibold">Design preview (Sample data)</h2>
        <p className="text-[13px] text-tm-muted">
          Explore example layouts separately. Changes here won’t affect your draft or live site.
        </p>
        <Button type="button" variant="secondary" size="sm" className="mt-2 min-h-11!" onClick={() => setCanvasOpen((o) => !o)}>
          {canvasOpen ? 'Hide design preview' : 'Show design preview'}
        </Button>
        {canvasOpen ? (
          <div className="mt-4">
            <SampleDataTag />
            <Suspense fallback={<LoadingState label="Loading design preview" />}><SampleCanvas /></Suspense>
          </div>
        ) : null}
      </section>

      <p className="mt-8">
        <ButtonLink href="/sites" variant="secondary" size="sm">Back to sites</ButtonLink>
      </p>

      <ConfirmDialog
        open={publishOpen}
        title="Publish this website?"
        confirmLabel="Publish"
        pending={publish.isPending}
        disabled={publishing || dirty || templateRequired}
        onCancel={() => setPublishOpen(false)}
        onConfirm={() => {
          if (dirty || templateRequired || publishing || publish.isPending) return
          publish.mutate(
            { id: siteId, idempotencyKey: intentKey.current, draftRevision: revision },
            {
              onSuccess: () => setPublishOpen(false),
              onError: (err) => {
                if (err instanceof PanelApiError && err.code === 'TEMPLATE_REQUIRED') setPublishOpen(false)
              },
            },
          )
        }}
      >
        This queues the saved draft for <strong className="wrap-anywhere">{site.slug}</strong>. Visitors will see the new version once it goes live.
        {publish.error ? <p role="alert" className="mt-2 text-tm-danger-text">{publish.error.message}</p> : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={reloadOpen}
        title="Load the latest draft?"
        confirmLabel="Load latest draft"
        onCancel={() => setReloadOpen(false)}
        onConfirm={() => { void loadLatestDraft() }}
      >
        This discards the text you have typed in this tab and loads what is saved on the server.
      </ConfirmDialog>

      <ConfirmDialog
        open={!!restoreId}
        title={restoreId ? `Restore version ${restoreId.number}?` : 'Restore version'}
        confirmLabel={restoreId ? `Restore version ${restoreId.number}` : 'Restore'}
        pending={rollback.isPending}
        disabled={publishing}
        onCancel={() => setRestoreId(null)}
        onConfirm={() => {
          if (!restoreId || publishing || rollback.isPending) return
          rollback.mutate(
            { id: siteId, versionId: restoreId.id, idempotencyKey: restoreKey.current },
            { onSuccess: () => setRestoreId(null) },
          )
        }}
      >
        This queues a new publication from version {restoreId?.number}. Your draft stays as it is.
        {rollback.error && <p role="alert" className="mt-2 text-tm-danger-text">{rollback.error.message}</p>}
      </ConfirmDialog>
    </DashboardPage>
  )
}
