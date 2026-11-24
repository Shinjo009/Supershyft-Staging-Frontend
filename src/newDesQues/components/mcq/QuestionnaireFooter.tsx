import nextChevronIcon from '../../assets/family-history/next-chevron.svg'
import { MCQ_SHELL_FOOTER_CLASS, MCQ_SHELL_FOOTER_INNER_CLASS } from './mcqLayout'

const NAV_BUTTON_CLASS =
  'flex size-10 shrink-0 items-center justify-center rounded-full border border-solid border-[#969696] p-px disabled:cursor-not-allowed disabled:opacity-40'

type QuestionnaireFooterProps = {
  onBack?: () => void
  onNext?: () => void
  backDisabled?: boolean
  nextDisabled?: boolean
  nextAriaLabel?: string
  /** Pre-formatted / truncated next-question preview (empty on last question). */
  preview?: string
  buttonGradient: string
  buttonShadowClass: string
}

export function QuestionnaireFooter({
  onBack,
  onNext,
  backDisabled = false,
  nextDisabled = false,
  nextAriaLabel = 'Next question',
  preview = '',
  buttonGradient,
  buttonShadowClass,
}: QuestionnaireFooterProps) {
  const previewText = preview.replace(/\s+/g, ' ').trim()
  const isLast = !previewText

  return (
    <footer className={MCQ_SHELL_FOOTER_CLASS}>
      <div className={MCQ_SHELL_FOOTER_INNER_CLASS}>
        <div className="min-w-0 max-w-[200px] flex-1">
          {!isLast ? (
            <>
              <p className="text-[10px] font-medium uppercase tracking-[1.1px] leading-[14px] text-[rgba(255,255,255,0.4)]">
                NEXT QUESTION
              </p>
              <p className="mt-0.5 overflow-hidden whitespace-nowrap text-[13px] font-medium leading-[18px] text-[rgba(255,255,255,0.6)]">
                {previewText}
              </p>
            </>
          ) : null}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            disabled={backDisabled}
            className={`${NAV_BUTTON_CLASS} ${buttonShadowClass}`}
            style={{ backgroundImage: buttonGradient }}
            aria-label="Previous question"
          >
            <img src={nextChevronIcon} alt="" className="size-4 scale-x-[-1]" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={nextDisabled}
            className={`${NAV_BUTTON_CLASS} ${buttonShadowClass}`}
            style={{ backgroundImage: buttonGradient }}
            aria-label={nextAriaLabel}
          >
            <img src={nextChevronIcon} alt="" className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    </footer>
  )
}
