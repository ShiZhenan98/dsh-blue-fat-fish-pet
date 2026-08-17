/**
 * Dedicated top-level settings section for the desktop pet.
 *
 * The section owns its own heading and description, then wraps the existing
 * desktop-pet card in one list, so show/hide, size, and pet selection live
 * under their own settings nav entry.
 */

import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { DesktopPetCardFace } from './desktop-pet-controller'
import { DesktopPetCard } from './DesktopPetCard'
import css from './DesktopPetCard.module.css'

/** Props the renderer binds for the desktop pet settings section. */
export type DesktopPetSectionProps =
  PropsRuntime<'settings.section'>
  & PropsLocale<'settings.desktopPet'>
  & InjectFace<DesktopPetCardFace>

/**
 * Render the desktop pet settings section.
 * @param props - section owner share, locale copy, and the card form actions.
 * @returns the section heading plus the desktop pet card.
 */
export function DesktopPetSection(props: DesktopPetSectionProps) {
  const { t } = props
  return (
    <div className={css.section}>
      <h2 className={css.sectionTitle}>{t('desktopPet.title')}</h2>
      <p className={css.sectionDescription}>{t('desktopPet.description')}</p>
      <ul className={css.tabList}>
        <DesktopPetCard {...props} />
      </ul>
    </div>
  )
}
