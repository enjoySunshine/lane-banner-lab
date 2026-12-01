// Provides the paper scope to the Node tests. The project's own test
// infrastructure (test/vite-plugin-paper.mjs) builds the library from the
// sources and exposes `paper` as a global. When that plugin is absent, this
// helper loads a built bundle under jsdom + node-canvas instead, so the test
// stays runnable on its own.

let paper = globalThis.paper

if (!paper) {
  const { JSDOM } = require('jsdom')

  const dom = new JSDOM('<html><body></body></html>', {
    url: 'file://' + process.cwd() + '/',
    resources: 'usable'
  })
  const self = dom.window

  const { Canvas } = require('canvas')
  let idlUtils
  try {
    idlUtils = require('jsdom/lib/generated/idl/utils')
  } catch {
    idlUtils = require('jsdom/lib/jsdom/living/generated/utils')
  }
  self.HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const impl = idlUtils.implForWrapper(this)
    if (!impl._canvas) impl._canvas = new Canvas(impl.width, impl.height)
    return impl._canvas.getContext(type, ...args)
  }

  globalThis.self = self
  globalThis.window = self
  globalThis.document = self.document

  paper = require('../../dist/paper-full.js')
}

module.exports = paper
module.exports.default = paper
