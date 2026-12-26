import * as matchers from '@testing-library/jest-dom/matchers'

expect.extend(matchers)

if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = HTMLCanvasElement.prototype.getContext || (() => null)
}
