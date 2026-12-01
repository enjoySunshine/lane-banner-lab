// Regression tests for PathText riding its textPath, including the save /
// reopen round-trip that must keep each letter's center and rotation pinned.
//
// Letter centers are geometry and therefore font-independent. Rotations carry
// the platform font-metric delta, so the task's exact numbers are matched with
// a tolerance. The strict assertions pin the live layout to the reopened one
// and to the curve tangent at each letter's middle.

import { describe, it, expect } from 'vitest'
import paper from '../../helper/paper.js'

const { Path, PathText, PointText, Color, Project } = paper

const POS_TOL = 3
const ANG_TOL = 4
const EPS = 1e-6

function buildScene(start) {
  const project = new Project()
  // The black curve runs from (20,100) to (220,100), with the single
  // control point at (120,20). A segment's handleOut is that control point
  // as a vector: (120,20) - (20,100) = (100,-80).
  const curve = new Path({
    segments: [[20, 100], [220, 100]],
    strokeColor: 'black'
  })
  curve.segments[0].handleOut = [100, -80]

  const text = new PathText(curve)
  text.content = 'Go'
  text.fontSize = 28
  text.fontFamily = 'sans-serif'
  text.fillColor = new Color('red')
  text.startOffset = start

  // The blue Hi stays put, anchored at its baseline point (40,30).
  const hi = new PointText([40, 30])
  hi.content = 'Hi'
  hi.fontSize = 20
  hi.fillColor = new Color('blue')

  return { project, curve, text, hi }
}

const letters = (text) =>
  text._getLayout()[0].pieces.map((piece) => ({
    ch: piece.content,
    x: piece.x,
    y: piece.y,
    angle: piece.rotation
  }))

const reopen = (project) => {
  const copy = new Project()
  copy.importJSON(project.exportJSON())
  return copy.activeLayer.children.find(
    (child) => child._class === 'PathText'
  )
}

const EXPECTED = {
  0: [
    { ch: 'G', x: 28.71, y: 93.33, angle: -36.14 },
    { ch: 'o', x: 44.19, y: 82.99, angle: -31.24 }
  ],
  40: [
    { ch: 'G', x: 63.06, y: 72.97, angle: -24.49 },
    { ch: 'o', x: 80.44, y: 66.26, angle: -17.56 }
  ]
}

describe('PathText on a curve', () => {
  for (const start of [0, 40]) {
    describe(`startOffset ${start}`, () => {
      it('places both letters at the task centers and angles', () => {
        const { text } = buildScene(start)
        const pieces = letters(text)
        expect(pieces).toHaveLength(2)
        pieces.forEach((piece, i) => {
          const want = EXPECTED[start][i]
          expect(piece.ch).toBe(want.ch)
          expect(Math.abs(piece.x - want.x)).toBeLessThanOrEqual(
            POS_TOL
          )
          expect(Math.abs(piece.y - want.y)).toBeLessThanOrEqual(
            POS_TOL
          )
          expect(
            Math.abs(piece.angle - want.angle)
          ).toBeLessThanOrEqual(ANG_TOL)
        })
      })

      it('turns each letter to the tangent at its own middle', () => {
        const { text, curve } = buildScene(start)
        const measured = text._measure(0, 2, 'ltr', true)
        const [g, o] = measured.pieces
        // Each letter's middle as an arc length, as #_layOut() uses it.
        const middles = [
          start + g.width / 2,
          start + g.width + o.width / 2
        ]
        letters(text).forEach((piece, i) => {
          const tangent = curve.getTangentAt(middles[i]).getAngle()
          expect(piece.angle).toBeCloseTo(tangent, 1)
        })
      })

      it('pins centers and angles across save and reopen', () => {
        const { project, text } = buildScene(start)
        const before = letters(text)
        const after = letters(reopen(project))
        expect(after).toHaveLength(before.length)
        after.forEach((piece, i) => {
          expect(piece.x).toBeCloseTo(before[i].x, 6)
          expect(piece.y).toBeCloseTo(before[i].y, 6)
          expect(piece.angle).toBeCloseTo(before[i].angle, 6)
        })
      })

      it('round-trips startOffset and still re-flows on reopen', () => {
        const { project } = buildScene(start)
        const reopened = reopen(project)
        expect(reopened.startOffset).toBe(start)
        reopened.startOffset = 0
        const pieces = letters(reopened)
        expect(pieces).toHaveLength(2)
        expect(
          Math.abs(pieces[0].x - EXPECTED[0][0].x)
        ).toBeLessThanOrEqual(POS_TOL)
        expect(
          Math.abs(pieces[0].y - EXPECTED[0][0].y)
        ).toBeLessThanOrEqual(POS_TOL)
      })

      it('never applies the head translation or tangent twice', () => {
        const { project, text } = buildScene(start)
        const before = letters(text)[0]
        const after = letters(reopen(project))[0]
        // Doubling would add the head (20,100) and another tangent.
        expect(Math.abs(after.x - (before.x + 20))).toBeGreaterThan(1)
        expect(Math.abs(after.y - (before.y + 100))).toBeGreaterThan(1)
        expect(Math.abs(after.angle - before.angle)).toBeLessThan(1)
      })
    })
  }

  describe('startOffset 200', () => {
    it('shows no red letters and empty bounds, before and after', () => {
      const { project, text } = buildScene(200)
      expect(letters(text)).toHaveLength(0)
      expect(text.getBounds().isEmpty()).toBe(true)
      const reopened = reopen(project)
      expect(letters(reopened)).toHaveLength(0)
      expect(reopened.getBounds().isEmpty()).toBe(true)
    })
  })

  describe('the surrounding items', () => {
    it('keeps the blue Hi anchored at (40,30) with its box', () => {
      const { project, hi } = buildScene(0)
      expect(hi.point.x).toBeCloseTo(40, EPS)
      expect(hi.point.y).toBeCloseTo(30, EPS)
      const before = hi.getBounds()
      const copy = new Project()
      copy.importJSON(project.exportJSON())
      const reopenedHi = copy.activeLayer.children.find(
        (child) => child._class === 'PointText'
      )
      const after = reopenedHi.getBounds()
      for (const key of ['x', 'y', 'width', 'height']) {
        expect(after[key]).toBeCloseTo(before[key], 6)
      }
    })

    it('keeps the black curve in its x20-220, y60-100 box', () => {
      const { curve } = buildScene(0)
      const box = curve.getBounds()
      expect(box.x).toBeCloseTo(20, EPS)
      expect(box.right).toBeCloseTo(220, EPS)
      expect(box.bottom).toBeCloseTo(100, EPS)
      expect(box.top).toBeGreaterThanOrEqual(60)
      expect(box.top).toBeLessThanOrEqual(65)
    })

    it('leaves the curve box untouched across the round-trip', () => {
      const { project, curve } = buildScene(0)
      const before = curve.getBounds()
      const reopened = reopen(project)
      const after = reopened.getTextPath().getBounds()
      for (const key of ['x', 'y', 'width', 'height']) {
        expect(after[key]).toBeCloseTo(before[key], 6)
      }
    })
  })
})
