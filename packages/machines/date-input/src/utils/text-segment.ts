import type { DateSegment } from "../date-input.types"

/** Segments filled by typing letters instead of digits. */
export const isTextSegment = (segment: DateSegment): boolean => segment.type === "dayPeriod" || segment.type === "era"

export interface TextSegmentMatch {
  /** Index of the matching label */
  index: number
  /** Keys typed so far that lead to this match */
  keys: string
  /** Whether more typing could still lead to a different label */
  isPartial: boolean
}

const normalize = (text: string) => text.normalize("NFC").toLowerCase()

/**
 * Finds the label that the typed text leads to, e.g. "p" in ["AM", "PM"].
 *
 * Labels can share their first letters ("ÖÖ" and "ÖS" in Turkish), so the keys typed so far are matched together.
 * When they lead nowhere, the latest input starts over.
 */
export function matchTextSegment(labels: string[], enteredKeys: string, input: string): TextSegmentMatch | undefined {
  const normalizedLabels = labels.map(normalize)

  for (const keys of new Set([enteredKeys + input, input])) {
    const query = normalize(keys)
    const matches = normalizedLabels.filter((label) => label.startsWith(query))
    if (matches.length === 0) continue

    const exact = matches.find((label) => label === query)
    return {
      index: normalizedLabels.indexOf(exact ?? matches[0]),
      keys,
      isPartial: exact == null && new Set(matches).size > 1,
    }
  }
}
