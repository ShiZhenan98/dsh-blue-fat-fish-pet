/**
 * Desktop pet settings page, browser half.
 *
 * Binds the host-side `desktop-pet` settings namespace through the settings
 * scope and registers one dedicated top-level settings section
 * (`settings.section`). The section hosts the pet card, whose show/hide
 * toggle controls the host-side pet window.
 */

import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: the settings shell's SlotMap merge (`settings.section`) and
// the ctx.settingsScope Context merge.
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { DesktopPetCardController, DESKTOP_PET_NS, type DesktopPetSettings } from './desktop-pet-controller'
import { DesktopPetSection } from './DesktopPetSection'
import { en, zh, type DesktopPetKey } from './locales'

export type { DesktopPetCardProps } from './DesktopPetCard'
export type { DesktopPetSectionProps } from './DesktopPetSection'
export type { AvailablePet, DesktopPetCardFace, DesktopPetCardState, DesktopPetSettings } from './desktop-pet-controller'
export type { DesktopPetKey } from './locales'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** The desktop pet page's copy. */
    'settings.desktopPet': DesktopPetKey
  }
}

/** Dictionary namespace owned by this plugin. */
export const NS = 'settings.desktopPet'

/** Services required by the Settings registration and Remote face. */
export const inject = ['slots', 'locale', 'settingsScope']

/**
 * Mount the desktop pet page into the settings shell.
 * @param ctx - browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-desktop-pet: dictionaries')
  const t = ctx.locale.bind(NS)

  const scope = ctx.settingsScope.bind<DesktopPetSettings>({ namespace: DESKTOP_PET_NS })
  const controller = new DesktopPetCardController(scope)

  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'desktop-pet',
    order: 30,
    label: () => t('desktopPet.tab'),
    locale: NS,
    inject: () => controller.inject(),
  }, DesktopPetSection))
}
