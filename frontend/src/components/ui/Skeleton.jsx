import { cx } from "../../lib/utils"

// Shape-matched loading placeholder.
export function Skeleton({ className, ...rest }) {
  return (
    <div
      className={cx(
        "animate-pulse rounded-md bg-elevated",
        className
      )}
      {...rest}
    />
  )
}
