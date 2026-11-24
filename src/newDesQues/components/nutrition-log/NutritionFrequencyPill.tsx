import {
  MCQ_PILL_BORDER_IDLE,
  MCQ_PILL_BORDER_SELECTED,
  MCQ_PILL_HEIGHT_CLASS,
} from '../mcq/mcqLayout'
import { NUTRITION_PILL_GRADIENT } from './nutritionLogConfig'

export function NutritionFrequencyPill({
  label,
  selected,
  fullWidth,
  compact,
  className = '',
  onClick,
}: {
  label: string
  selected: boolean
  fullWidth?: boolean
  compact?: boolean
  className?: string
  onClick: () => void
}) {
  const widthClass = fullWidth ? 'w-full' : compact ? 'w-full' : 'w-[154px] lg:w-[calc(50%-8px)]'

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex ${MCQ_PILL_HEIGHT_CLASS} items-center justify-center overflow-hidden rounded-[24px] border border-solid px-[10px] text-center text-[12px] leading-4 text-white ${widthClass} ${className} ${
        selected ? 'font-semibold' : 'font-normal'
      }`}
      style={
        selected
          ? {
              // Keep one consistent selected glow across nutrition options.
              backgroundImage: NUTRITION_PILL_GRADIENT,
              borderColor: MCQ_PILL_BORDER_SELECTED,
            }
          : {
              borderColor: MCQ_PILL_BORDER_IDLE,
            }
      }
    >
      <span className="block w-full truncate">{label}</span>
    </button>
  )
}
