// @vitest-environment jsdom

import { CalendarDate, CalendarDateTime, DateFormatter, type DateValue } from "@internationalized/date"
import { afterEach, describe, expect, test } from "vitest"
import { normalizeProps, spreadProps, VanillaMachine } from "@zag-js/vanilla"
import { connect } from "../src/date-input.connect"
import { machine } from "../src/date-input.machine"
import { matchTextSegment } from "../src/utils/text-segment"

let service: VanillaMachine<any> | undefined

afterEach(() => {
  service?.stop()
  service = undefined
  document.body.innerHTML = ""
})

function render(locale: string, value: DateValue, type: "dayPeriod" | "era") {
  const changes: string[] = []
  service = new VanillaMachine(machine, {
    id: "d",
    locale,
    defaultValue: [value],
    granularity: "hour" in value ? "minute" : "day",
    formatter:
      "hour" in value
        ? new DateFormatter(locale, {
            year: "numeric",
            month: "numeric",
            day: "numeric",
            hour: "numeric",
            minute: "numeric",
            hour12: true,
          })
        : undefined,
    onValueChange: (details: { value: DateValue[] }) => changes.push(details.value.join()),
  })
  const getApi = () => connect(service!.service, normalizeProps)
  const control = document.createElement("div")
  spreadProps(control, getApi().getControlProps())
  const segments = getApi().getSegments()
  const els = segments.map((segment) => {
    const el = document.createElement("span")
    spreadProps(el, getApi().getSegmentProps({ segment }))
    return el
  })
  control.append(...els)
  document.body.append(control)
  service.start()

  const el = els[segments.findIndex((segment) => segment.type === type)]
  const flush = () => new Promise((resolve) => setTimeout(resolve))
  return {
    changes,
    el,
    text: () =>
      getApi()
        .getSegments()
        .find((segment) => segment.type === type)?.text,
    async focus() {
      el.focus()
      await flush()
    },
    async blur() {
      el.blur()
      await flush()
    },
    async type(...inputs: string[]) {
      for (const data of inputs) {
        el.dispatchEvent(
          new InputEvent("beforeinput", { data, inputType: "insertText", bubbles: true, cancelable: true }),
        )
        await flush()
      }
    },
    async press(key: string) {
      el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }))
      await flush()
    },
  }
}

const morning = new CalendarDateTime(2025, 1, 15, 9, 30)
const evening = new CalendarDateTime(2025, 1, 15, 21, 30)

describe("date-input / typing AM or PM", () => {
  test.each([
    ["en-US", ["p"], "PM"],
    ["tr-TR", ["ö", "s"], "ÖS"],
    ["tr-TR", ["Ö", "S"], "ÖS"],
    ["hu-HU", ["d", "u"], "du."],
    ["ms-MY", ["p", "t"], "PTG"],
    ["lt-LT", ["p", "o"], "popiet"],
    ["ko-KR", ["오", "후"], "오후"],
    ["ko-KR", ["오후"], "오후"],
    ["ja-JP", ["午", "後"], "午後"],
    ["ja-JP", ["午", "午後"], "午後"],
  ])("%s: typing %j selects %s", async (locale, inputs, text) => {
    const field = render(locale, morning, "dayPeriod")
    await field.focus()
    await field.type(...inputs)
    expect(field.text()).toBe(text)
    expect(field.changes).toEqual(["2025-01-15T21:30:00"])
  })

  test.each([
    ["en-US", ["a"], "AM"],
    ["tr-TR", ["ö", "ö"], "ÖÖ"],
    ["ko-KR", ["오", "전"], "오전"],
  ])("%s: typing %j selects %s", async (locale, inputs, text) => {
    const field = render(locale, evening, "dayPeriod")
    await field.focus()
    await field.type(...inputs)
    expect(field.text()).toBe(text)
    expect(field.changes).toEqual(["2025-01-15T09:30:00"])
  })

  test("shows the first match for a shared letter and keeps it on blur", async () => {
    const field = render("tr-TR", evening, "dayPeriod")
    await field.focus()
    await field.type("ö")
    expect(field.text()).toBe("ÖÖ")
    expect(field.changes).toEqual([])

    await field.blur()
    expect(field.changes).toEqual(["2025-01-15T09:30:00"])
  })

  test("ignores a letter that does not continue the typed ones", async () => {
    const field = render("tr-TR", morning, "dayPeriod")
    await field.focus()
    await field.type("ö", "x", "s")
    expect(field.text()).toBe("ÖS")
  })

  test("starts over after Backspace", async () => {
    const field = render("tr-TR", morning, "dayPeriod")
    await field.focus()
    await field.type("ö")
    await field.press("Backspace")
    await field.type("s")
    expect(field.text()).not.toBe("ÖS")
    await field.type("ö", "s")
    expect(field.text()).toBe("ÖS")
  })
})

describe("date-input / typing the era", () => {
  test("tr-TR: typing MS selects AD", async () => {
    const field = render("tr-TR", new CalendarDate("BC", 1, 1, 1), "era")
    expect(field.text()).toBe("MÖ")
    await field.focus()
    await field.type("m")
    expect(field.text()).toBe("MÖ")
    await field.type("s")
    expect(field.text()).toBeUndefined()
    expect(field.changes).toEqual(["0001-01-01"])
  })

  test("hu-HU: Backspace drops the typed letters and keeps the era", async () => {
    const field = render("hu-HU", new CalendarDate("BC", 1, 1, 1), "era")
    await field.focus()
    await field.type("i", ".")
    await field.press("Backspace")
    expect(field.text()).toBe("i. e.")
    await field.type("i", ".", " ", "s")
    expect(field.changes).toEqual(["0001-01-01"])
  })
})

describe("matchTextSegment", () => {
  test("prefers an exact label over a longer one", () => {
    expect(matchTextSegment(["民国前", "民国"], "", "民国")).toEqual({ index: 1, keys: "民国", isPartial: false })
  })

  test("does not wait for more keys when the labels are the same", () => {
    expect(matchTextSegment(["x.", "x."], "", "x")).toEqual({ index: 0, keys: "x", isPartial: false })
  })

  test("returns nothing when no label matches", () => {
    expect(matchTextSegment(["AM", "PM"], "", "x")).toBeUndefined()
  })
})
