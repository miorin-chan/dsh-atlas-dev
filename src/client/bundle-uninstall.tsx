import type { TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import { Button, IconTrashOutlineRegular, Modal, Toast, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ChangeResult, ManagementError } from '@deepseek-ai/dsh-plugin-manager/types'
import { useState } from 'react'
import type { LocalDevResponse } from '../lib/local-dev-types.js'
import { localDevErrorKey } from './labels.js'
import { requestLocalDev } from './local-dev-api.js'
import type { TranslateFn } from './local-dev-detail.js'

type ManagerText = TranslateNS<'pluginManager'>

function removalReason(error: ManagementError | undefined, managerText: ManagerText): string {
  switch (error?.code) {
    case 'management-required': return managerText('reasonManagementRequired')
    case 'not-removable': return managerText('reasonNotRemovable')
    case 'stop-profile': return managerText('reasonStopProfile')
    case 'bundle-in-use': return managerText('reasonBundleInUse')
    default: return error?.diagnostic || managerText('reasonOperationError')
  }
}

function uninstallNotice(
  response: LocalDevResponse<ChangeResult>,
  title: string,
  t: TranslateFn,
  managerText: ManagerText,
): string | undefined {
  const failure = (reason: string) => `${title} · ${managerText('failedUninstall', { reason })}`
  if (!response.ok) {
    // `switch-failed` is the transport's fallback for a lost or unexpected answer, so only its detail applies here.
    return failure(response.error === 'switch-failed'
      ? response.detail || managerText('reasonOperationError')
      : t(localDevErrorKey(response.error)))
  }
  switch (response.value.application) {
    case 'applied': return undefined
    case 'restart-required': return `${title} · ${managerText('restartNotice', { reason: '' }).trim()}`
    case 'overridden': return managerText('overriddenNotice', { name: title })
    default: return failure(removalReason(response.value.error, managerText))
  }
}

export function useBundleUninstall({ t, managerText, refresh }: {
  readonly t: TranslateFn
  readonly managerText: ManagerText
  readonly refresh: () => void
}) {
  const [pending, setPending] = useState<string>()
  const [notice, setNotice] = useState<string>()
  return {
    pending,
    notice: notice
      ? <Toast text={notice} holdMs={Math.min(8000, Math.max(3000, notice.length * 80))} onDone={() => setNotice(undefined)} />
      : null,
    async uninstall(packageName: string, title: string): Promise<void> {
      setPending(packageName)
      setNotice(undefined)
      const response = await requestLocalDev<ChangeResult>({ action: 'uninstall', packageName })
      setNotice(uninstallNotice(response, title, t, managerText))
      setPending(undefined)
      // A refused or lost answer can still leave the list out of date.
      refresh()
    },
  }
}

/** The native detail page's trash button and confirmation, sized for a list row. */
export function UninstallButton({ packageName, title, disabled, t, managerText, onConfirm }: {
  readonly packageName: string
  readonly title: string
  readonly disabled: boolean
  readonly t: TranslateFn
  readonly managerText: ManagerText
  readonly onConfirm: () => void
}) {
  const [open, setOpen] = useState(false)
  const label = managerText('uninstallLabel', { name: title })
  const close = () => setOpen(false)
  return (
    <>
      <Tooltip label={label} side="top" portal delayMs={200}>
        <Button
          variant="outline"
          size="sm"
          className="dsh-atlas-dev-danger dsh-atlas-dev-uninstall"
          data-atlas-dev-uninstall={packageName}
          aria-haspopup="dialog"
          aria-label={label}
          disabled={disabled}
          icon={<IconTrashOutlineRegular size={13} aria-hidden />}
          onClick={() => setOpen(true)}
        />
      </Tooltip>
      <Modal
        open={open}
        onClose={close}
        title={managerText('confirmUninstallTitle', { name: title })}
        closeLabel={managerText('close')}
        description={t('uninstallDescription')}
        footer={(
          <>
            <Button variant="outline" onClick={close}>{managerText('cancel')}</Button>
            <Button
              variant="primary"
              className="dsh-atlas-dev-danger-fill"
              data-atlas-dev-uninstall-confirm=""
              disabled={disabled}
              onClick={() => {
                close()
                onConfirm()
              }}
            >
              {managerText('confirmUninstall')}
            </Button>
          </>
        )}
      />
    </>
  )
}
