import { motion } from 'motion/react'

// Twelve short, asymmetric arcs anchored to the confirmation check.
const paths = [
  [-35, -22, -85], [-25, -31, 65], [-14, -23, -100],
  [-39, -7, 120], [-30, 8, -50], [-17, 15, 85],
  [15, -29, 80], [25, -24, -120], [38, -17, 95],
  [40, 0, -55], [31, 11, 120], [19, 17, -80],
] as const

export function SettlementConfetti({ colors }: { colors: string[] }) {
  const palette = colors.length > 0 ? colors : ['#059669', '#34d399', '#d97706']

  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 motion-reduce:hidden">
      {paths.map(([x, y, rotate], index) => (
        <motion.span
          key={x}
          className="absolute left-1/2 top-1/2 h-1 w-1.5 rounded-[1px]"
          style={{ backgroundColor: palette[index % palette.length] }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: [0, x * 0.8, x], y: [0, y, y + 9], rotate: [0, rotate / 2, rotate], opacity: [1, 1, 0] }}
          transition={{ duration: 0.48 + (index % 3) * 0.025, times: [0, 0.56, 1], ease: 'easeOut' }}
        />
      ))}
    </span>
  )
}
